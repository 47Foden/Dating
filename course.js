export const SEOUL = { lat: 37.5665, lng: 126.978 };

export function seoulTime(date) {
  return new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 16);
}

export function forecastAt(hourly, date) {
  const hour = seoulTime(date).slice(0, 13) + ':00';
  const index = hourly?.time.indexOf(hour) ?? -1;
  if (index < 0 || hourly.weather_code[index] == null) return null;
  const code = hourly.weather_code[index];
  const snow = [71, 73, 75, 77, 85, 86].includes(code);
  return {
    hour: hour.slice(11), temperature: hourly.temperature_2m[index],
    effect: snow ? 'snow' : code >= 51 ? 'rain' : code >= 45 ? 'fog' : '',
    label: snow ? '눈' : code >= 95 ? '뇌우' : code >= 51 ? '비' : code >= 45 ? '안개' : code >= 2 ? '흐림' : '맑음',
    wet: code >= 51 || hourly.precipitation_probability[index] >= 55,
  };
}

export function activityFor(mood, wet) {
  if (mood === 'active') return wet
    ? { query: '실내 볼링장', minutes: 60 }
    : { query: '산책 공원', minutes: 40 };
  return wet ? { query: '실내 미술관 전시', minutes: 50 } :
    { query: mood === 'calm' ? '조용한 카페' : '카페', minutes: 45 };
}

export function meters(a, b) {
  const radians = Math.PI / 180;
  const x = (b.lng - a.lng) * Math.cos((a.lat + b.lat) * radians / 2);
  return Math.hypot(b.lat - a.lat, x) * 6371000 * radians;
}

export function preparePath(points) {
  const offsets = [0];
  for (let i = 1; i < points.length; i++) {
    offsets.push(offsets[i - 1] + meters(points[i - 1], points[i]));
  }
  return { points, offsets, length: offsets.at(-1) };
}

export function pointAt(path, distance) {
  if (distance <= 0) return path.points[0];
  if (distance >= path.length) return path.points.at(-1);
  let left = 1;
  let right = path.offsets.length - 1;
  while (left < right) {
    const middle = Math.floor((left + right) / 2);
    if (path.offsets[middle] < distance) left = middle + 1;
    else right = middle;
  }
  const a = path.points[left - 1];
  const b = path.points[left];
  const ratio = (distance - path.offsets[left - 1]) / (path.offsets[left] - path.offsets[left - 1]);
  return { lat: a.lat + (b.lat - a.lat) * ratio, lng: a.lng + (b.lng - a.lng) * ratio };
}
