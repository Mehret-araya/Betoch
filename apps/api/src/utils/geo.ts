const EARTH_RADIUS_KM = 6371;

export function haversineKm(a: [number, number], b: [number, number]): number {
  const toRadians = (degrees: number) => degrees * Math.PI / 180;
  const [lonA, latA] = a.map(toRadians);
  const [lonB, latB] = b.map(toRadians);
  const dLat = latB! - latA!;
  const dLon = lonB! - lonA!;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(latA!) * Math.cos(latB!) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}
