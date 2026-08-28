import { promises as fs } from "fs";
import { resolveLocalProofAsset } from "@/server/services/storage.service";

/**
 * Serves proof-of-delivery assets stored by storage.service.js's local-disk
 * dev fallback. Deliberately NOT wrapped in withAuth — the HMAC-signed,
 * short-lived key/exp/sig query params (minted by getSignedProofAssetUrl)
 * are the access control here, mirroring how the Cloudinary driver's signed
 * URLs also carry their own auth rather than a session. Only reachable at
 * all when CLOUDINARY_URL is unset (nothing links to this route otherwise).
 */
export async function GET(request) {
  const url = new URL(request.url);
  const key = url.searchParams.get("key");
  const exp = url.searchParams.get("exp");
  const sig = url.searchParams.get("sig");

  if (!key || !exp || !sig) {
    return new Response("Not found", { status: 404 });
  }

  const resolved = resolveLocalProofAsset(key, exp, sig);
  if (!resolved) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const buffer = await fs.readFile(resolved.filePath);
    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type": resolved.contentType ?? "application/octet-stream",
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
