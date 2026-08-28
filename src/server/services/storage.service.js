import path from "path";
import { promises as fs } from "fs";
import { randomUUID, createHmac, timingSafeEqual } from "crypto";
import { v2 as cloudinary } from "cloudinary";
import { env } from "@/server/config/env";

/**
 * Object storage for proof-of-delivery photos/signatures — never MongoDB
 * (PROGRESS.md architecture #10 flags binary blobs in Mongo as unsuitable).
 *
 * Two drivers behind one contract, picked once per process based on whether
 * a real Cloudinary account is configured:
 *   - Cloudinary (CLOUDINARY_URL set): the real, production-shaped driver.
 *     Uploads as `type: "authenticated"` (private) and reads via signed
 *     URLs generated fresh every time — never a permanently-public URL.
 *   - Local disk (CLOUDINARY_URL unset, e.g. this dev environment today):
 *     writes under a gitignored `.local-storage/` directory and reads
 *     through an HMAC-signed, short-lived-token route
 *     (src/app/api/v1/proof-assets/serve/route.js) rather than a static
 *     /public path, so "store securely" still holds even without a real
 *     provider. Files here don't survive a serverless/stateless deploy —
 *     dev-only, by design (see PROGRESS.md's existing note that local disk
 *     is unsuitable for production).
 *
 * Every upload mints a brand-new key (never overwrites) so a delivery
 * executive can re-capture photo/signature before completion without any
 * versioning/overwrite edge cases. Orphaned assets from abandoned
 * re-captures are an accepted, documented gap — no GC job exists.
 *
 * `kind` is also used for delivery-attempt evidence photos ("attempt") —
 * same storage contract as proof photos, just a different folder segment.
 */

const CLOUDINARY_CONFIGURED = Boolean(env.CLOUDINARY_URL);
if (CLOUDINARY_CONFIGURED) {
  cloudinary.config({ secure: true });
} else if (env.NODE_ENV === "production") {
  // Doesn't throw — this module is imported by request-time code paths, and
  // a boot-time crash here would take down the whole app over a
  // still-technically-functional (if wrong) fallback. Loud enough to show
  // up in Vercel's function logs: the local-disk driver below writes to
  // ephemeral filesystem that does not survive across serverless
  // invocations/deploys, so proof-of-delivery photos/signatures would
  // silently vanish in production without a real CLOUDINARY_URL.
  console.warn(
    "[storage.service] CLOUDINARY_URL is not set in production — proof-of-delivery photos/signatures will be written to ephemeral local disk and will NOT persist. Set CLOUDINARY_URL before going live (see .env.example)."
  );
}

const LOCAL_STORAGE_ROOT = path.join(process.cwd(), ".local-storage", "proof");
const LOCAL_STORAGE_TOKEN_TTL_SECONDS = 5 * 60;
const EXTENSION_BY_CONTENT_TYPE = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
// tenantId/deliveryId/kind-uuid.ext — every segment is server-generated,
// but this is still checked before any filesystem op (defense-in-depth).
const LOCAL_KEY_PATTERN =
  /^[a-f0-9]{24}\/[a-f0-9]{24}\/(photo|signature|attempt)-[0-9a-f-]{36}\.(jpg|png|webp)$/;

async function uploadToCloudinary({ tenantId, deliveryId, kind, buffer, contentType }) {
  const publicId = `${tenantId}/${deliveryId}/${kind}-${randomUUID()}`;
  const dataUri = `data:${contentType};base64,${buffer.toString("base64")}`;
  const result = await cloudinary.uploader.upload(dataUri, {
    public_id: publicId,
    folder: "deliverflow/proof",
    resource_type: "image",
    type: "authenticated",
    overwrite: false,
  });
  return { storageKey: result.public_id };
}

function signedCloudinaryUrl(storageKey) {
  return cloudinary.url(storageKey, {
    type: "authenticated",
    sign_url: true,
    secure: true,
    resource_type: "image",
  });
}

async function uploadToLocalDisk({ tenantId, deliveryId, kind, buffer, contentType }) {
  const extension = EXTENSION_BY_CONTENT_TYPE[contentType];
  const storageKey = `${tenantId}/${deliveryId}/${kind}-${randomUUID()}.${extension}`;
  const filePath = path.join(LOCAL_STORAGE_ROOT, storageKey);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, buffer);
  return { storageKey };
}

function signLocalKey(storageKey, expiresAt) {
  return createHmac("sha256", env.JWT_ACCESS_SECRET)
    .update(`${storageKey}:${expiresAt}`)
    .digest("hex");
}

function localDiskUrl(storageKey) {
  const expiresAt = Math.floor(Date.now() / 1000) + LOCAL_STORAGE_TOKEN_TTL_SECONDS;
  const signature = signLocalKey(storageKey, expiresAt);
  const params = new URLSearchParams({
    key: storageKey,
    exp: String(expiresAt),
    sig: signature,
  });
  return `/api/v1/proof-assets/serve?${params.toString()}`;
}

export async function uploadProofAsset({
  tenantId,
  deliveryId,
  kind,
  buffer,
  contentType,
}) {
  const input = {
    tenantId: String(tenantId),
    deliveryId: String(deliveryId),
    kind,
    buffer,
    contentType,
  };
  return CLOUDINARY_CONFIGURED ? uploadToCloudinary(input) : uploadToLocalDisk(input);
}

export function getSignedProofAssetUrl(storageKey) {
  if (!storageKey) return null;
  return CLOUDINARY_CONFIGURED
    ? signedCloudinaryUrl(storageKey)
    : localDiskUrl(storageKey);
}

/**
 * Used only by the local-disk serving route — verifies an exp/sig pair and
 * returns the absolute file path to stream, or null if invalid/expired/
 * malformed. Never called on the Cloudinary path (Cloudinary verifies its
 * own signed URLs).
 */
export function resolveLocalProofAsset(storageKey, expiresAtSeconds, signature) {
  if (!LOCAL_KEY_PATTERN.test(storageKey)) return null;

  const expiresAt = Number(expiresAtSeconds);
  if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000))
    return null;

  const expected = Buffer.from(signLocalKey(storageKey, expiresAt), "hex");
  const provided = Buffer.from(String(signature), "hex");
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided))
    return null;

  const extension = storageKey.slice(storageKey.lastIndexOf(".") + 1);
  const contentType = Object.entries(EXTENSION_BY_CONTENT_TYPE).find(
    ([, ext]) => ext === extension
  )?.[0];
  return { filePath: path.join(LOCAL_STORAGE_ROOT, storageKey), contentType };
}
