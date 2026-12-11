import { SEOUL, meters, pointAt } from './course.js';

export function offsetPosition(position, east, north) {
  const metersPerDegree = 6371000 * Math.PI / 180;
  const lat = Math.max(-85, Math.min(85, position.lat + north / metersPerDegree));
  const lng = position.lng + east / (metersPerDegree * Math.cos(lat * Math.PI / 180));
  return { lat, lng: ((lng + 540) % 360) - 180 };
}

export function headingBetween(from, to) {
  const north = to.lat - from.lat;
  const east = (to.lng - from.lng) * Math.cos(from.lat * Math.PI / 180);
  return (Math.atan2(east, north) * 180 / Math.PI + 360) % 360;
}

export function closestRouteDistance(path, position) {
  const longitudeScale = Math.cos(position.lat * Math.PI / 180);
  let nearest = Infinity;
  let distance = 0;
  for (let index = 1; index < path.points.length; index++) {
    const a = path.points[index - 1];
    const b = path.points[index];
    const x = (b.lng - a.lng) * longitudeScale;
    const y = b.lat - a.lat;
    const lengthSquared = x * x + y * y;
    if (!lengthSquared) continue;
    const projection = ((position.lng - a.lng) * longitudeScale * x + (position.lat - a.lat) * y) / lengthSquared;
    const ratio = Math.min(1, Math.max(0, projection));
    const candidate = path.offsets[index - 1] + ratio * (path.offsets[index] - path.offsets[index - 1]);
    const separation = meters(position, pointAt(path, candidate));
    if (separation < nearest) {
      nearest = separation;
      distance = candidate;
    }
  }
  return distance;
}
