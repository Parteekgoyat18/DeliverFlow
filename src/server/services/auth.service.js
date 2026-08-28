import bcrypt from "bcryptjs";
import { connectToDatabase, withOptionalTransaction } from "@/server/config/db";
import { Business, User, Customer } from "@/server/models";
import { ROLES } from "@/server/constants/roles";
import { hashPassword, comparePassword } from "@/server/utils/password";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "@/server/utils/jwt";
import {
  setAuthCookies,
  clearAuthCookies,
  getRefreshTokenFromCookies,
} from "@/server/utils/authCookies";
import {
  ConflictError,
  UnauthorizedError,
  TooManyRequestsError,
  NotFoundError,
} from "@/server/errors/AppError";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "@/server/constants/auditLog";
import { recordAuditEvent, anonymousActor } from "@/server/services/auditLog.service";
import {
  MAX_FAILED_LOGIN_ATTEMPTS,
  LOGIN_LOCKOUT_MINUTES,
} from "@/server/constants/auth";

// Hash of a fixed dummy password, computed once at module load, compared
// against on a no-such-email login attempt so failure takes roughly the
// same time as a real password check — avoids leaking account existence
// via response timing.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync("no-such-account-timing-guard", 10);

function slugify(name) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

async function generateUniqueSlug(name, session) {
  const base = slugify(name) || "business";
  let slug = base;
  let suffix = 1;
  while (await Business.exists({ slug }).session(session)) {
    suffix += 1;
    slug = `${base}-${suffix}`;
  }
  return slug;
}

function sanitizeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    businessId: user.businessId ? String(user.businessId) : null,
  };
}

function sanitizeBusiness(business) {
  return {
    id: String(business._id),
    name: business.name,
    slug: business.slug,
    businessType: business.businessType,
  };
}

async function issueSession(user) {
  const accessToken = await signAccessToken({
    sub: user._id,
    role: user.role,
    businessId: user.businessId,
  });
  const refreshToken = await signRefreshToken({
    sub: user._id,
    tokenVersion: user.refreshTokenVersion,
  });
  await setAuthCookies({ accessToken, refreshToken });
}

async function loadBusinessFor(user) {
  if (!user.businessId) return null;
  const business = await Business.findById(user.businessId).select(
    "name slug businessType"
  );
  return business ? sanitizeBusiness(business) : null;
}

export async function registerBusinessOwner(
  { businessName, businessType, name, email, password, phone },
  meta
) {
  const passwordHash = await hashPassword(password);

  const { user, business } = await withOptionalTransaction(async (session) => {
    const slug = await generateUniqueSlug(businessName, session);

    const [createdBusiness] = await Business.create(
      [
        {
          name: businessName,
          slug,
          businessType,
          contactEmail: email,
          contactPhone: phone,
        },
      ],
      { session }
    );

    let createdUser;
    try {
      [createdUser] = await User.create(
        [
          {
            businessId: createdBusiness._id,
            role: ROLES.BUSINESS_OWNER,
            name,
            email,
            passwordHash,
            phone,
          },
        ],
        { session }
      );
    } catch (error) {
      // No transaction available (standalone Mongo) — clean up manually so
      // a failed registration doesn't leave an ownerless Business behind.
      if (!session) {
        await Business.deleteOne({ _id: createdBusiness._id });
      }
      throw error;
    }

    createdBusiness.ownerUserId = createdUser._id;
    await createdBusiness.save({ session });

    // Written inside the same transaction as the mutations they document —
    // same "atomic with the write" posture orderStateMachine.service.js
    // uses for OrderStatusHistory.
    await recordAuditEvent({
      actor: createdUser,
      action: AUDIT_ACTION.BUSINESS_CREATED,
      entityType: AUDIT_ENTITY_TYPE.BUSINESS,
      entityId: createdBusiness._id,
      entityLabel: createdBusiness.name,
      businessId: createdBusiness._id,
      newState: {
        name: createdBusiness.name,
        slug: createdBusiness.slug,
        businessType: createdBusiness.businessType,
      },
      meta,
      session,
    });
    await recordAuditEvent({
      actor: createdUser,
      action: AUDIT_ACTION.USER_CREATED,
      entityType: AUDIT_ENTITY_TYPE.USER,
      entityId: createdUser._id,
      entityLabel: createdUser.email,
      businessId: createdBusiness._id,
      newState: {
        name: createdUser.name,
        email: createdUser.email,
        role: createdUser.role,
      },
      meta,
      session,
    });

    return { user: createdUser, business: createdBusiness };
  });

  await issueSession(user);
  return { user: sanitizeUser(user), business: sanitizeBusiness(business) };
}

export async function registerCustomer(
  { businessSlug, name, email, password, phone },
  meta
) {
  await connectToDatabase();
  const business = await Business.findOne({ slug: businessSlug, isActive: true });
  if (!business) {
    throw new NotFoundError("Business not found");
  }

  const passwordHash = await hashPassword(password);

  const { user } = await withOptionalTransaction(async (session) => {
    let createdUser;
    try {
      [createdUser] = await User.create(
        [
          {
            businessId: business._id,
            role: ROLES.CUSTOMER,
            name,
            email,
            passwordHash,
            phone,
          },
        ],
        { session }
      );
    } catch (error) {
      if (error?.code === 11000) {
        throw new ConflictError(
          "An account with this email already exists for this business"
        );
      }
      throw error;
    }

    let createdCustomer;
    try {
      [createdCustomer] = await Customer.create(
        [{ businessId: business._id, name, phone, email, linkedUserId: createdUser._id }],
        { session }
      );
    } catch (error) {
      if (!session) {
        await User.deleteOne({ _id: createdUser._id });
      }
      if (error?.code === 11000) {
        throw new ConflictError(
          "A customer with this phone number already exists for this business"
        );
      }
      throw error;
    }

    await recordAuditEvent({
      actor: createdUser,
      action: AUDIT_ACTION.USER_CREATED,
      entityType: AUDIT_ENTITY_TYPE.USER,
      entityId: createdUser._id,
      entityLabel: createdUser.email,
      businessId: business._id,
      newState: {
        name: createdUser.name,
        email: createdUser.email,
        role: createdUser.role,
      },
      meta,
      session,
    });
    await recordAuditEvent({
      actor: createdUser,
      action: AUDIT_ACTION.CUSTOMER_CREATED,
      entityType: AUDIT_ENTITY_TYPE.CUSTOMER,
      entityId: createdCustomer._id,
      entityLabel: createdCustomer.name,
      businessId: business._id,
      newState: { name, phone, email },
      meta,
      session,
    });

    return { user: createdUser };
  });

  await issueSession(user);
  return { user: sanitizeUser(user), business: sanitizeBusiness(business) };
}

function logFailedLogin({ email, businessId = null, entityId = null, reason, meta }) {
  return recordAuditEvent({
    actor: anonymousActor(email),
    action: AUDIT_ACTION.USER_LOGIN_FAILED,
    entityType: AUDIT_ENTITY_TYPE.USER,
    entityId,
    entityLabel: email,
    businessId,
    metadata: { email, reason },
    meta,
  });
}

export async function login({ email, password, businessId }, meta) {
  await connectToDatabase();
  const candidates = await User.find({ email, isActive: true }).select("+passwordHash");

  if (candidates.length === 0) {
    await comparePassword(password, DUMMY_PASSWORD_HASH);
    await logFailedLogin({ email, reason: "no_such_account", meta });
    throw new UnauthorizedError("Invalid email or password");
  }

  const now = new Date();
  const lockedOut = candidates.filter(
    (candidate) => candidate.lockedUntil && candidate.lockedUntil > now
  );
  const attemptable = candidates.filter((candidate) => !lockedOut.includes(candidate));

  if (attemptable.length === 0) {
    // Every candidate account for this email is currently locked out from
    // repeated failed attempts. Telling the user why (rather than the
    // generic invalid-credentials message) is standard lockout UX — it does
    // confirm *an* account exists, an accepted trade-off for a clear,
    // actionable message, and doesn't reveal which business it belongs to.
    await logFailedLogin({ email, reason: "account_locked", meta });
    throw new TooManyRequestsError(
      `Too many failed login attempts. Try again in ${LOGIN_LOCKOUT_MINUTES} minutes.`
    );
  }

  const authenticated = [];
  for (const candidate of attemptable) {
    if (await comparePassword(password, candidate.passwordHash)) {
      authenticated.push(candidate);
    }
  }

  if (authenticated.length === 0) {
    // The entered password matched none of the attemptable candidate
    // accounts for this email — logged once per candidate (not once
    // overall) so each affected business sees the attempted intrusion
    // against its own account in its own tenant audit log, not just a
    // business-less global entry. Each candidate's own failure counter is
    // bumped and, past the threshold, locks that specific account for
    // LOGIN_LOCKOUT_MINUTES — a captured/guessed password can't be brute-
    // forced indefinitely even though this app has no separate IP-based
    // rate limiting.
    await Promise.all(
      attemptable.map(async (candidate) => {
        candidate.failedLoginAttempts += 1;
        if (candidate.failedLoginAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
          candidate.lockedUntil = new Date(now.getTime() + LOGIN_LOCKOUT_MINUTES * 60 * 1000);
          candidate.failedLoginAttempts = 0;
        }
        await candidate.save();
        await logFailedLogin({
          email,
          businessId: candidate.businessId ?? null,
          entityId: candidate._id,
          reason: "invalid_password",
          meta,
        });
      })
    );
    throw new UnauthorizedError("Invalid email or password");
  }

  let user = authenticated[0];

  if (authenticated.length > 1) {
    if (!businessId) {
      const businesses = await Business.find({
        _id: { $in: authenticated.map((candidate) => candidate.businessId) },
      }).select("name slug");

      return {
        disambiguationRequired: true,
        businesses: businesses.map((b) => ({
          id: String(b._id),
          name: b.name,
          slug: b.slug,
        })),
      };
    }

    const match = authenticated.find(
      (candidate) => String(candidate.businessId) === String(businessId)
    );
    if (!match) {
      await logFailedLogin({ email, reason: "business_mismatch", meta });
      throw new UnauthorizedError("Invalid email or password");
    }
    user = match;
  }

  if (user.businessId) {
    const business = await Business.findById(user.businessId).select("isActive");
    if (!business || !business.isActive) {
      await logFailedLogin({
        email,
        businessId: user.businessId,
        entityId: user._id,
        reason: "business_suspended",
        meta,
      });
      throw new UnauthorizedError(
        "This business account has been suspended. Contact support."
      );
    }
  }

  // Clear any residual failure count/lockout below the threshold now that
  // the password has actually been verified correct.
  user.failedLoginAttempts = 0;
  user.lockedUntil = null;
  user.lastLoginAt = new Date();
  await user.save();

  await issueSession(user);
  const business = await loadBusinessFor(user);

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTION.USER_LOGIN,
    entityType: AUDIT_ENTITY_TYPE.USER,
    entityId: user._id,
    entityLabel: user.email,
    businessId: user.businessId ?? null,
    meta,
  });

  return { disambiguationRequired: false, user: sanitizeUser(user), business };
}

export async function refreshSession() {
  const token = await getRefreshTokenFromCookies();
  if (!token) {
    throw new UnauthorizedError("Session expired, please log in again");
  }

  let payload;
  try {
    payload = await verifyRefreshToken(token);
  } catch {
    throw new UnauthorizedError("Session expired, please log in again");
  }

  await connectToDatabase();
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive || user.refreshTokenVersion !== payload.tokenVersion) {
    throw new UnauthorizedError("Session expired, please log in again");
  }

  // Rotate: bump the version so this exact refresh token can never be used
  // again — issueSession() below signs the new refresh token with the
  // post-bump version, and any later replay of the just-used token fails
  // the version check above. Makes a captured refresh token single-use
  // instead of valid for its full remaining lifetime.
  user.refreshTokenVersion += 1;
  await user.save();

  await issueSession(user);
  const business = await loadBusinessFor(user);

  return { user: sanitizeUser(user), business };
}

export async function logout(meta) {
  const token = await getRefreshTokenFromCookies();
  if (token) {
    try {
      const payload = await verifyRefreshToken(token);
      await connectToDatabase();
      const user = await User.findById(payload.sub);
      if (user) {
        user.refreshTokenVersion += 1;
        await user.save();
        await recordAuditEvent({
          actor: user,
          action: AUDIT_ACTION.USER_LOGOUT,
          entityType: AUDIT_ENTITY_TYPE.USER,
          entityId: user._id,
          entityLabel: user.email,
          businessId: user.businessId ?? null,
          meta,
        });
      }
    } catch {
      // Token already invalid/expired — nothing to invalidate.
    }
  }
  await clearAuthCookies();
}

export async function getCurrentSession(user) {
  await connectToDatabase();
  const business = await loadBusinessFor(user);
  return { user: sanitizeUser(user), business };
}
