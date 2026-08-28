import { ValidationError } from "@/server/errors/AppError";

// Shared by both the zod schemas (deliveryExecution.validation.js,
// order.validation.js) and the decode step below — one definition of what
// counts as an acceptable proof image data URI.
export const PROOF_IMAGE_DATA_URI_PATTERN =
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

const CONTENT_TYPE_PREFIX = "data:";
const BASE64_MARKER = ";base64,";

/**
 * Decodes a validated proof-image data URI (photo or signature) into a
 * Buffer + contentType, enforcing a byte-size cap server-side — the zod
 * layer already caps the string length, but this is the authoritative
 * check against the actual decoded size.
 */
export function decodeProofImage(dataUri, maxBytes) {
  const markerIndex = dataUri.indexOf(BASE64_MARKER);
  if (!PROOF_IMAGE_DATA_URI_PATTERN.test(dataUri) || markerIndex === -1) {
    throw new ValidationError("Must be a base64 JPEG/PNG/WebP data URI");
  }

  const contentType = dataUri.slice(CONTENT_TYPE_PREFIX.length, markerIndex);
  const buffer = Buffer.from(dataUri.slice(markerIndex + BASE64_MARKER.length), "base64");

  if (buffer.length > maxBytes) {
    throw new ValidationError(
      `Image is too large (${Math.ceil(buffer.length / 1024)}KB) — max ${Math.floor(maxBytes / 1024)}KB`
    );
  }

  return { contentType, buffer };
}
