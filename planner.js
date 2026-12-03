import { activityFor, forecastAt, meters } from './course.js';
import { findLocation, findNearby, getForecast, point, routeBetween } from './services.js';

export const districts = [
  { name: '연남동', area: '마포구', anchor: '연남동 경의선숲길' },
  { name: '서교동', area: '마포구', anchor: '홍대입구역' },
  { name: '성수동1가', area: '성동구', anchor: '뚝섬역' },
  { name: '성수동2가', area: '성동구', anchor: '성수역' },
  { name: '익선동', area: '종로구', anchor: '익선동 한옥거리' },
  { name: '삼청동', area: '종로구', anchor: '삼청공원' },
  { name: '이태원동', area: '용산구', anchor: '이태원역' },
  { name: '한남동', area: '용산구', anchor: '한강진역' },
  { name: '잠실동', area: '송파구', anchor: '잠실새내역' },
  { name: '여의도동', area: '영등포구', anchor: '여의도역' },
];

export async function planDate(api, input, district, time, recommendActivity) {
  const budget = Number(input.get('duration'));
  const [origin, anchor] = await Promise.all([
    findLocation(api.Place, input.get('start').trim()),
    findLocation(api.Place, district.anchor),
  ]);
  const start = point(origin.location);
  const center = point(anchor.location);
  const weather = await getForecast(center).catch(() => null);
  const forecasts = [0, 45, 90, 135].map((minute) => forecastAt(weather, new Date(+time + minute * 60000)));
  const wet = forecasts.some((entry) => entry?.wet);
  const mood = input.get('mood');
  const menu = input.get('menu');
  const fallback = activityFor(mood, wet);
  const ai = await recommendActivity(mood, menu, wet ? 'wet' : forecasts.some(Boolean) ? 'dry' : 'unknown');
  const activity = ai || fallback;
  const choices = [
    { ...activity, alternatives: [fallback.query, '카페'], minimum: 15 },
    { query: menu ? menu + ' 식당' : '식당', minutes: 60, minimum: 30, menu },
    { query: '디저트 카페', alternatives: ['베이커리'], minutes: 40, minimum: 15 },
    { query: wet ? '전시 갤러리' : '산책 공원', alternatives: ['서점', '카페'], minutes: 50, minimum: 15 },
    { query: '서점', alternatives: ['소품샵', '카페'], minutes: 45, minimum: 15 },
  ].slice(0, budget >= 360 ? 5 : budget >= 240 ? 4 : budget >= 180 ? 3 : 2);

  const excluded = new Set([origin.id, anchor.id]);
  const visits = [];
  let cursor = center;
  for (const choice of choices) {
    let place;
    for (const query of new Set([choice.query, ...(choice.alternatives || [])])) {
      try {
        place = await findNearby(api.Place, query, center, excluded, district.name);
        break;
      } catch (error) {
        if (choice === choices[1] && menu && query === choice.query) throw error;
      }
    }
    if (!place) continue;
    excluded.add(place.id);
    visits.push({ ...choice, place });
  }
  if (!visits.length) throw Error(district.name + '에서 추천 장소를 찾지 못했습니다.');
  const legs = [];
  const remote = meters(start, center) > 1200;
  if (remote) {
    const transfer = await routeBetween(api.Route, start, center, 'any', time);
    legs.push({ ...transfer, place: anchor, stay: 0 });
  } else {
    cursor = start;
  }
  let elapsed = legs.reduce((sum, leg) => sum + leg.minutes, 0);
  // Prioritize keeping the first activity and meal within the requested time.
  const walking = [];
  for (const visit of visits) {
    const next = point(visit.place.location);
    const route = await routeBetween(api.Route, cursor, next);
    walking.push({ ...visit, ...route, preferredStay: visit.minutes });
    cursor = next;
  }
  while (walking.length > 1 && elapsed + walking.reduce(
    (sum, leg) => sum + leg.minutes + leg.minimum, 0,
  ) > budget) walking.pop();
  for (const [index, leg] of walking.entries()) {
    const reserved = walking.slice(index + 1).reduce((sum, next) => sum + next.minutes + next.minimum, 0);
    const stay = Math.max(leg.minimum, Math.min(leg.preferredStay, budget - elapsed - leg.minutes - reserved));
    legs.push({ ...leg, stay });
    elapsed += leg.minutes + stay;
  }
  return { legs, weather, origin, elapsed };
}
