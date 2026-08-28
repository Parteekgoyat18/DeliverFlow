/**
 * Resizes/compresses an image File down to a JPEG data URI, client-side,
 * before it's sent to the server as proof-of-delivery evidence. Keeps
 * upload payloads small (this app sends images as base64 JSON, not
 * multipart — see PROGRESS.md) without needing a presigned direct-to-
 * storage upload path.
 */
export async function resizeImageFile(file, { maxDimension = 1600, quality = 0.8 } = {}) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  return canvas.toDataURL("image/jpeg", quality);
}
