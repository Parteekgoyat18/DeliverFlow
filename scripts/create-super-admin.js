/**
 * One-time bootstrap for the very first SUPER_ADMIN account.
 *
 * There is deliberately no HTTP registration endpoint for SUPER_ADMIN (see
 * auth.service.js — registerBusinessOwner/registerCustomer are the only
 * self-service signup paths) — a self-service path to the platform's most
 * privileged role would be a standing attack surface. This script talks to
 * MongoDB directly instead, the same way a `createsuperuser`-style CLI
 * would, and is meant to be run once per environment by whoever has
 * operational access to it, not exposed over the network.
 *
 * Usage (from the project root):
 *   node scripts/create-super-admin.js --name="Ada Admin" --email=ada@deliverflow.example --password="a-strong-password"
 *
 * Reads MONGODB_URI (and optionally BCRYPT_SALT_ROUNDS) from the process
 * environment, falling back to .env.local if present — this project has no
 * `dotenv` dependency, so that fallback is a minimal inline parser, not a
 * new dependency.
 */
const fs = require("fs");
const path = require("path");
const readline = require("readline");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

function loadDotEnvLocal() {
  const envPath = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(envPath)) return;

  const contents = fs.readFileSync(envPath, "utf8");
  for (const line of contents.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function parseArgs(argv) {
  const args = {};
  for (const raw of argv) {
    const match = /^--([^=]+)=(.*)$/.exec(raw);
    if (match) args[match[1]] = match[2];
  }
  return args;
}

function prompt(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) =>
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    })
  );
}

// Deliberately minimal, hand-declared — not imported from
// src/server/models/User.model.js, since that module is written against
// this project's "@/*" path alias, which plain `node` (outside Next.js's
// bundler) can't resolve. Field shape is kept in sync by hand; it only
// needs to match closely enough to insert a valid SUPER_ADMIN row.
const userSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: "Business" },
    role: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true, select: false },
    phone: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
    refreshTokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date },
  },
  { timestamps: true, collection: "users" }
);
const User = mongoose.models.User || mongoose.model("User", userSchema);

async function main() {
  loadDotEnvLocal();

  const args = parseArgs(process.argv.slice(2));
  const name = args.name || process.env.SUPER_ADMIN_NAME;
  const email = (args.email || process.env.SUPER_ADMIN_EMAIL || "").trim().toLowerCase();
  let password = args.password || process.env.SUPER_ADMIN_PASSWORD;

  if (!name || !email) {
    console.error(
      'Usage: node scripts/create-super-admin.js --name="Full Name" --email=admin@example.com [--password=...]\n' +
        "(name/email/password can also come from SUPER_ADMIN_NAME / SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD env vars)"
    );
    process.exit(1);
  }

  if (!password) {
    password = await prompt("Password for the new Super Admin (min 8 characters): ");
  }
  if (!password || password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }

  const mongodbUri = process.env.MONGODB_URI;
  if (!mongodbUri) {
    console.error("MONGODB_URI is not set (checked process env and .env.local).");
    process.exit(1);
  }
  const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS) || 12;

  await mongoose.connect(mongodbUri, { bufferCommands: false });

  try {
    const existing = await User.findOne({ email, role: "SUPER_ADMIN" });
    if (existing) {
      console.error(`A Super Admin with email "${email}" already exists.`);
      process.exit(1);
    }

    const passwordHash = await bcrypt.hash(password, saltRounds);
    const created = await User.create({
      role: "SUPER_ADMIN",
      name,
      email,
      passwordHash,
      isActive: true,
    });

    console.log(`Super Admin created: ${created.email} (id ${created._id}).`);
    console.log("Log in at /login with this email and the password you provided.");
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error("Failed to create Super Admin:", error);
  process.exit(1);
});
