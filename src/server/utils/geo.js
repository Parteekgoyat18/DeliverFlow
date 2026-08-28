const EARTH_RADIUS_METERS = 6371000;

/**
 * Great-circle distance between two {latitude, longitude} points, in
 * meters. Used to sanity-check a captured GPS reading against a delivery
 * address's known coordinates — plain math, no external API needed.
 */
export function haversineDistanceMeters(a, b) {
  const toRad = (degrees) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);

  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}
