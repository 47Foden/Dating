import { SEOUL, meters, preparePath } from './course.js';

export const point = (value) => ({
  lat: typeof value.lat === 'function' ? value.lat() : value.lat,
  lng: typeof value.lng === 'function' ? value.lng() : value.lng,
});

export async function loadGoogle(key) {
  if (!key) throw Error('.env에 GOOGLE_MAPS_BROWSER_KEY를 설정하고 서버를 재시작해 주세요.');
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timeout = setTimeout(() => reject(Error('Google 지도 연결 시간이 초과됐다.')), 20000);
    const fail = () => { clearTimeout(timeout); reject(Error('Google 지도 API 키와 사용 설정을 확인해 주세요.')); };
    window.gm_authFailure = fail;
    window.initDatingMaps = () => { clearTimeout(timeout); resolve(); };
    script.onerror = fail;
    const query = new URLSearchParams({ key, v: 'beta', loading: 'async', callback: 'initDatingMaps', language: 'ko', region: 'KR' });
    script.src = 'https://maps.googleapis.com/maps/api/js?' + query;
    document.head.append(script);
  });
  const [maps, places, routes, streetView] = await Promise.all(
    ['maps', 'places', 'routes', 'streetView'].map((name) => google.maps.importLibrary(name)),
  );
  return { ...maps, ...places, ...routes, ...streetView, Circle: google.maps.Circle, Polyline: google.maps.Polyline };
}

export async function getForecast(location) {
  const query = new URLSearchParams({
    latitude: location.lat, longitude: location.lng,
    hourly: 'temperature_2m,weather_code,precipitation_probability',
    timezone: 'Asia/Seoul', forecast_days: '7',
  });
  const response = await fetch('https://api.open-meteo.com/v1/forecast?' + query, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw Error('기상 예보를 가져오지 못했다.');
  return (await response.json()).hourly;
}

const basicFields = ['id', 'displayName', 'formattedAddress', 'location', 'types'];
const isSeoul = (place) => place.location && /서울/.test(place.formattedAddress || '');

async function search(Place, textQuery, options) {
  const { places } = await Place.searchByText({
    textQuery, language: 'ko', region: 'kr', fields: basicFields, ...options,
  });
  return (places || []).filter(isSeoul);
}

export async function findLocation(Place, name) {
  const places = await search(Place, '서울 ' + name, { locationBias: SEOUL, maxResultCount: 8 });
  if (!places.length) throw Error('서울 안에 있는 역, 주소 또는 장소명을 입력해 주세요.');
  return places[0];
}

export async function findNearby(Place, query, center, excluded, district) {
  const nearby = await search(Place, district ? district + ' ' + query : query, {
    locationBias: { center, radius: 1400 }, maxResultCount: 12,
  });
  const place = nearby
    .filter((item) => !(excluded instanceof Set ? excluded.has(item.id) : item.id === excluded) &&
      (!district || item.formattedAddress.includes(district)) && meters(center, point(item.location)) <= 1800)
    .sort((a, b) => meters(center, point(a.location)) - meters(center, point(b.location)))[0];
  if (!place) throw Error('출발지 주변에서 “' + query + '” 검색 결과가 부족하다. 위치나 조건을 바꿔 주세요.');
  return place;
}

export async function findStations(Place, center) {
  const { places } = await Place.searchNearby({
    fields: basicFields, includedTypes: ['subway_station'], maxResultCount: 15,
    locationRestriction: { center, radius: 2200 }, language: 'ko', region: 'kr',
  });
  return (places || []).filter(isSeoul);
}

export async function findLandmarks(Place, center) {
  const { places } = await Place.searchNearby({
    fields: basicFields, includedTypes: ['museum', 'tourist_attraction', 'art_gallery', 'shopping_mall'],
    maxResultCount: 10, locationRestriction: { center, radius: 300 }, language: 'ko', region: 'kr',
  });
  return (places || []).filter(isSeoul);
}

let nextFootRequest = 0;
async function openStreetMapWalk(start, end) {
  const now = Date.now();
  const slot = Math.max(now, nextFootRequest);
  nextFootRequest = slot + 1100;
  await new Promise((resolve) => setTimeout(resolve, slot - now));
  const coordinates = [start, end].map(({ lat, lng }) => lng + ',' + lat).join(';');
  const response = await fetch('https://routing.openstreetmap.de/routed-foot/route/v1/driving/' +
    coordinates + '?overview=full&geometries=geojson', { signal: AbortSignal.timeout(15000) });
  if (response.ok) {
    const route = (await response.json()).routes?.[0];
    if (route?.geometry?.coordinates.length > 1) {
      return {
        path: preparePath(route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng }))),
        minutes: Math.max(1, Math.ceil(route.duration / 60)), source: 'osm', warnings: [],
      };
    }
  }
  throw Error('도보 경로를 가져오지 못했다. 가까운 출발지로 다시 검색해 주세요.');
}

export async function routeBetween(Route, start, end, transit = null, departure = new Date()) {
  const request = {
    origin: start, destination: end, travelMode: transit ? 'TRANSIT' : 'WALK',
    fields: ['path', 'durationMillis', 'warnings'], language: 'ko', region: 'kr',
  };
  if (transit) {
    request.departureTime = new Date(Math.max(Date.now() + 30000, departure.getTime()));
    request.transitPreference = { allowedTransitModes: transit === 'subway' ? ['SUBWAY'] : ['SUBWAY', 'BUS'] };
    request.fields.push('legs');
  }
  try {
    const { routes } = await Route.computeRoutes(request);
    for (const route of routes || []) {
      if ((route.path?.length ?? 0) < 2 || !Number.isFinite(route.durationMillis)) continue;
      const vehicles = (route.legs || []).flatMap((leg) => (leg.steps || []).map(
        (step) => step.transitDetails?.transitLine?.vehicle?.type ||
          step.transitDetails?.transitLine?.vehicle?.vehicleType,
      ));
      if (transit === 'subway' && !vehicles.some((type) => ['SUBWAY', 'METRO', 'HEAVY_RAIL', 'COMMUTER_TRAIN'].includes(type))) continue;
      const modes = [...new Set(vehicles.filter(Boolean).map((type) => type.includes('BUS') ? '버스' : '지하철'))];
      return {
        path: preparePath(route.path.map(point)),
        minutes: Math.max(1, Math.ceil(route.durationMillis / 60000)),
        source: 'google', warnings: route.warnings || [],
        transit: transit ? (modes.join('·') || '대중교통') : null,
      };
    }
  } catch {
    if (transit) throw Error('대중교통 경로를 가져오지 못했습니다. 출발지, 목적지와 Routes API 설정을 확인해 주세요.');
  }
  if (transit) throw Error(transit === 'subway'
    ? '이 목적지까지 제공되는 지하철 경로가 없습니다.'
    : '이 동네까지 제공되는 대중교통 경로가 없습니다.');
  return openStreetMapWalk(start, end);
}
