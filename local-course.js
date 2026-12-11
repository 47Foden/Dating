import { meters, preparePath } from './course.js';
import { loadWorld, walkingPath } from './world-data.js';

function place(displayName, address, lat, lng) {
  return { id: displayName, displayName, formattedAddress: '서울 마포구 ' + address, location: { lat, lng } };
}

export const hongik = place('홍대입구역 3번 출구', '동교동', 37.55810, 126.92501);
export const gajwa = place('가좌역', '성산동', 37.56867, 126.91550);
export const localStations = [hongik, gajwa];

const park = place('경의선숲길 연남동 구간', '연남동', 37.558857, 126.925199);
const walk = place('연남동 경의선숲길 산책로', '연남동', 37.562158, 126.922628);
const green = place('연남동 경의선숲길 북쪽 산책로', '연남동', 37.564184, 126.920877);

export async function localDate(minutes, startAtPark = false, extended = false) {
  const features = await loadWorld('mapo');
  const origin = startAtPark ? park : hongik;
  const stops = [...(startAtPark ? [] : [park]), walk, ...(extended ? [green] : [])];
  let current = origin;
  const legs = stops.map((target, index) => {
    const path = walkingPath(features, current.location, target.location);
    if (!path) throw Error('연남동 보행로를 연결하지 못했습니다.');
    current = target;
    return {
      path, place: target, source: 'osm', warnings: [],
      minutes: Math.max(1, Math.ceil(path.length / 68)), stay: index === 0 ? 20 : Math.min(30, minutes / 6),
    };
  });
  return { origin, legs, elapsed: legs.reduce((sum, leg) => sum + leg.minutes + leg.stay, 0) };
}

export function localRide(origin, query) {
  const destination = origin.id === hongik.id ? gajwa : hongik;
  if (!query || !destination.displayName.startsWith(query)) {
    throw Error('이 체험에서 연결되는 역은 ' + destination.displayName + '입니다.');
  }
  const path = preparePath([origin.location, destination.location]);
  return {
    path, place: destination, stay: 0, minutes: Math.max(2, Math.round(meters(origin.location, destination.location) / 550)),
    transit: '경의·중앙선', warnings: [], source: 'local',
  };
}
