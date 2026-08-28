// Consumer GPS typically resolves to 5-50m outdoors, degrading to
// 100-200m indoors/urban-canyon. 100m is generous but still rejects
// near-worthless fixes.
export const GPS_MAX_ACCURACY_METERS = 100;
// Covers imprecise address geocoding and parking near-but-not-at the
// address, while still catching "different city" style spoofing.
export const GPS_MAX_DISTANCE_METERS = 3000;
// Generous headroom over a properly client-resized (~1600px, JPEG q0.8)
// photo, which typically lands in the 150-400KB range.
export const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
// Signature canvases are line-art PNGs, typically tens of KB.
export const SIGNATURE_MAX_BYTES = 512 * 1024;
