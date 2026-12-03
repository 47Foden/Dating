import { SEOUL, activityFor, forecastAt, meters, pointAt, seoulTime } from './course.js';
import { findLocation, findNearby, findStations, getForecast, loadGoogle, point, routeBetween } from './services.js';

const $ = (id) => document.getElementById(id);
const search = $('search');
const ride = $('ride');
const startButton = search.querySelector('button');
const rideButton = ride.querySelector('button[type="submit"], button.primary');
const status = (message) => { $('status').textContent = message; };
const now = new Date();
search.elements.departure.min = seoulTime(now);
search.elements.departure.value = seoulTime(now);
search.elements.departure.max = seoulTime(new Date(+now + 6 * 86400000));
let api, map, lead, follower, leadIcon, followerIcon;
let departure = now, hourly, effect, weatherText;
let legs = [], legIndex = 0, distance = 0, stations = [], station;
let mode = 'paused', direction = 0, lastFrame = 0, lastCamera = 0;
let busy = false, arrived = false, detailRequest = 0;
const offered = new Set();
const overlays = [];

function textElement(tag, value) {
  const element = document.createElement(tag);
  element.textContent = value;
  return element;
}

function link(label, url) {
  const parsed = new URL(url);
  if (!['https:', 'http:'].includes(parsed.protocol)) return textElement('span', label);
  const element = textElement('a', label);
  element.href = parsed.href;
  element.target = '_blank';
  element.rel = 'noopener noreferrer';
  return element;
}

function displayWeather(time) {
  const forecast = forecastAt(hourly, time);
  const label = forecast
    ? `${forecast.hour} 예보 · ${forecast.label}${forecast.temperature == null ? '' : ' · ' + forecast.temperature + '°C'}`
    : '이 시간대의 예보 없음';
  if (weatherText !== label) {
    $('forecast').textContent = label;
    weatherText = label;
  }
  const next = forecast?.effect || '';
  if (effect === next) return;
  effect = next;
  const overlay = $('weather-effect');
  overlay.className = effect;
  overlay.replaceChildren();
  if (effect === 'rain' || effect === 'snow') {
    for (let index = 0; index < 45; index++) {
      const drop = document.createElement('i');
      drop.className = 'drop';
      drop.style.left = (index * 37 % 101) + '%';
      drop.style.animationDelay = -(index % 16) / 4 + 's';
      drop.style.setProperty('--speed', (effect === 'snow' ? 3 + index % 4 : .6 + index % 7 / 10) + 's');
      drop.style.setProperty('--static-top', (index * 29 % 100) + '%');
      overlay.append(drop);
    }
  }
}

function updateControls() {
  const leg = legs[legIndex];
  const finished = arrived && legIndex === legs.length - 1;
  $('play').disabled = !leg || busy || finished;
  $('manual').disabled = !leg || busy || finished || leg.transit;
  $('play').textContent = mode === 'auto' ? '일시정지' : '코스 재생';
  $('forward').disabled = $('back').disabled = mode !== 'manual' || busy;
  $('manual').setAttribute('aria-pressed', String(mode === 'manual'));
}

function setMode(next) {
  mode = next;
  direction = 0;
  updateControls();
}

function moveCharacters() {
  const leg = legs[legIndex];
  if (!leg) return;
  const position = pointAt(leg.path, distance);
  lead.position = position;
  const tail = pointAt(leg.path, Math.max(0, distance - 6));
  follower.position = distance < 6 ? { lat: tail.lat, lng: tail.lng + .000035 } : tail;
  const elapsed = leg.startMinute + leg.minutes * (leg.path.length ? distance / leg.path.length : 1);
  displayWeather(new Date(+departure + elapsed * 60000));
  const progress = leg.transit ? '지하철 이동 중' : `구간 ${legIndex + 1}/${legs.length}`;
  $('progress').textContent = `${progress} · ${Math.round(distance)} / ${Math.round(leg.path.length)} m`;
  if (performance.now() - lastCamera > 100) {
    map.center = { ...position, altitude: 0 };
    lastCamera = performance.now();
  }
}

function selectAvatar() {
  const woman = $('player').value === 'woman';
  leadIcon.textContent = woman ? '👩' : '👨';
  followerIcon.textContent = woman ? '👨' : '👩';
  lead.title = woman ? '조작 캐릭터 · 여성' : '조작 캐릭터 · 남성';
  follower.title = '동행 캐릭터';
}

function drawCourse(nextLegs, origin, reason) {
  legs = nextLegs;
  legIndex = 0;
  distance = 0;
  arrived = false;
  detailRequest++;
  $('arrival').hidden = true;
  for (const overlay of overlays.splice(0)) overlay.remove();
  const list = $('stops');
  list.replaceChildren(textElement('li', origin));
  $('reason').textContent = reason;
  $('route-credit').hidden = !legs.some((leg) => leg.source === 'osm');
  let elapsed = 0;
  for (const [index, leg] of legs.entries()) {
    leg.startMinute = elapsed;
    elapsed += leg.minutes;
    const arrivalTime = seoulTime(new Date(+departure + elapsed * 60000)).slice(11);
    elapsed += leg.stay;
    const line = new api.Polyline3DElement({
      path: leg.path.points, strokeColor: leg.transit ? '#7cb5ff' : '#a6ffd4',
      strokeWidth: 7, drawsOccludedSegments: true,
    });
    const pin = new api.Marker3DElement({ position: point(leg.place.location), label: String(index + 1) });
    overlays.push(line, pin);
    map.append(line, pin);
    const item = document.createElement('li');
    const button = textElement('button', `${arrivalTime} · ${leg.place.displayName} · ${leg.stay}분 체류`);
    button.type = 'button';
    button.onclick = () => showPlace(leg, false);
    item.append(button);
    for (const warning of leg.warnings) item.append(textElement('small', warning));
    list.append(item);
  }
  map.center = { ...legs[0].path.points[0], altitude: 0 };
  map.range = 420;
  moveCharacters();
}

async function showPlace(leg, reached) {
  const request = ++detailRequest;
  const card = $('arrival');
  const place = leg.place;
  card.hidden = false;
  card.replaceChildren(textElement('h2', (reached ? '도착 · ' : '') + place.displayName),
    textElement('p', `예상 체류 ${leg.stay}분 · ${place.formattedAddress || ''}`));
  if (leg.menu) card.append(textElement('p', '선택한 메뉴 종류 · ' + leg.menu));
  const loading = textElement('small', '장소 정보 불러오는 중…');
  card.append(loading);
  try {
    await place.fetchFields({ fields: ['photos', 'websiteURI', 'googleMapsURI'] });
    if (request !== detailRequest) return;
    loading.remove();
    const photo = place.photos?.[0];
    if (photo) {
      const image = document.createElement('img');
      image.alt = place.displayName;
      image.src = photo.getURI({ maxWidth: 560 });
      image.onerror = () => {
        if (request === detailRequest) image.replaceWith(textElement('small', '장소 사진을 불러올 수 없다.'));
      };
      card.append(image);
      for (const author of photo.authorAttributions || []) {
        const credit = document.createElement('small');
        const name = author.displayName || '사진 출처';
        credit.append(author.uri ? link(name, author.uri) : name);
        card.append(credit);
      }
    } else card.append(textElement('small', '제공된 사진 없음'));
    if (place.websiteURI) {
      const info = document.createElement('p');
      info.append(link('공식 사이트에서 메뉴·이용 정보 확인', place.websiteURI));
      card.append(info);
    }
    if (place.googleMapsURI) card.append(link('Google 지도에서 메뉴·장소 정보 보기', place.googleMapsURI));
  } catch {
    if (request === detailRequest) loading.textContent = '장소 상세 정보를 불러오지 못했다.';
  }
}

function refreshStations(center) {
  const course = legs;
  return findStations(api.Place, center).then((results) => {
    if (legs !== course) return;
    stations = results;
  }).catch(() => {
    if (legs === course) status('코스 준비 완료 · 주변 지하철역을 불러오지 못했다.');
  });
}

async function recommendActivity(mood, menu, weather) {
  try {
    const response = await fetch('/api/recommend', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mood, menu, weather }), signal: AbortSignal.timeout(8500),
    });
    return response.ok ? (await response.json()).activity : null;
  } catch {
    return null;
  }
}

search.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy || !map || $('subway').open) return;
  const input = new FormData(search);
  const time = new Date(input.get('departure') + ':00+09:00');
  busy = startButton.disabled = true;
  setMode('paused');
  status('장소와 기상 예보를 검색하는 중…');
  try {
    const origin = await findLocation(api.Place, input.get('start').trim());
    const center = point(origin.location);
    const weather = await getForecast(center).catch(() => null);
    const examples = [0, 45, 90, 135].map((minute) => forecastAt(weather, new Date(+time + minute * 60000)));
    const wet = examples.some((entry) => entry?.wet);
    const fallback = activityFor(input.get('mood'), wet);
    const recommendation = await recommendActivity(input.get('mood'), input.get('menu'),
      wet ? 'wet' : examples.some(Boolean) ? 'dry' : 'unknown');
    let activity = recommendation || fallback;
    const meal = input.get('menu') || '식당';
    const first = await findNearby(api.Place, activity.query, center, origin.id).catch((error) => {
      if (activity.query === fallback.query) throw error;
      activity = fallback;
      return findNearby(api.Place, activity.query, center, origin.id);
    });
    const second = await findNearby(api.Place, meal, point(first.location), first.id);
    const paths = await Promise.all([
      routeBetween(api.Route, center, point(first.location)),
      routeBetween(api.Route, point(first.location), point(second.location)),
    ]);
    departure = time;
    hourly = weather;
    stations = [];
    offered.clear();
    drawCourse([
      { ...paths[0], place: first, stay: activity.minutes },
      { ...paths[1], place: second, stay: 60, menu: input.get('menu') },
    ], origin.displayName, `${activity === recommendation ? 'AI 추천' : '기본 추천'} · ${activity.query} → ${meal} · ${wet ? '강수 예보로 실내 활동 우선' : examples.some(Boolean) ? '출발 후 시간대별 예보 반영' : '예보 없음 · 선택한 취향으로 검색'}`);
    status('코스 준비 완료 · 재생하거나 직접 걸어보세요.');
    void refreshStations(center);
  } catch (error) {
    status(error.message || '추천을 불러오지 못했다.');
  } finally {
    busy = startButton.disabled = false;
    updateControls();
  }
});

function prepareNextLeg() {
  if (arrived && legIndex < legs.length - 1) {
    legIndex++;
    distance = 0;
    arrived = false;
    moveCharacters();
  }
}

$('play').onclick = () => {
  if (mode === 'auto') return setMode('paused');
  prepareNextLeg();
  setMode('auto');
};
$('manual').onclick = () => {
  prepareNextLeg();
  setMode('manual');
};
$('player').onchange = selectAvatar;

const keys = new Map([['ArrowUp', 1], ['w', 1], ['ArrowDown', -1], ['s', -1]]);
window.addEventListener('keydown', (event) => {
  if (mode !== 'manual' || !keys.has(event.key) || event.target.closest('input, select, textarea, dialog')) return;
  event.preventDefault();
  direction = keys.get(event.key);
});
window.addEventListener('keyup', (event) => {
  if (keys.get(event.key) === direction) direction = 0;
});
window.addEventListener('blur', () => { direction = 0; });
for (const [id, sign] of [['forward', 1], ['back', -1]]) {
  const button = $(id);
  button.addEventListener('pointerdown', (event) => {
    button.setPointerCapture(event.pointerId);
    direction = sign;
  });
  button.addEventListener('lostpointercapture', () => { direction = 0; });
  button.addEventListener('click', (event) => {
    if (event.detail === 0 && mode === 'manual') advance(sign * 8);
  });
}

function offerSubway(position) {
  const nearest = stations.find((item) => !offered.has(item.id) && meters(position, point(item.location)) <= 75);
  if (!nearest) return;
  station = nearest;
  offered.add(station.id);
  $('station').textContent = station.displayName + ' · 75m 이내';
  ride.reset();
  $('ride-status').textContent = '';
  setMode('paused');
  $('subway').showModal();
}

$('skip').onclick = () => { if (!busy) $('subway').close(); };
$('subway').addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });

ride.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  busy = startButton.disabled = $('skip').disabled = rideButton.disabled = true;
  $('ride-status').textContent = '지하철 경로를 찾는 중…';
  try {
    const place = await findLocation(api.Place, ride.elements.destination.value.trim());
    const from = point(station.location);
    const current = legs[legIndex];
    const elapsed = current.startMinute + current.minutes * distance / Math.max(1, current.path.length);
    const time = new Date(+departure + elapsed * 60000);
    const route = await routeBetween(api.Route, from, point(place.location), true, time);
    departure = new Date(Math.max(Date.now(), +time));
    stations = [];
    offered.clear();
    drawCourse([{ ...route, place, stay: 30, transit: true }], station.displayName, '지하철 이동 · 약 ' + route.minutes + '분');
    $('subway').close();
    setMode('auto');
    status('지하철 경로를 재생하는 중…');
  } catch (error) {
    $('ride-status').textContent = error.message || '지하철 경로 검색에 실패했다.';
  } finally {
    busy = startButton.disabled = $('skip').disabled = rideButton.disabled = false;
    updateControls();
  }
});

function advance(delta) {
  const leg = legs[legIndex];
  distance = Math.max(0, Math.min(leg.path.length, distance + delta));
  moveCharacters();
  if (distance >= leg.path.length) {
    arrived = true;
    setMode('paused');
    void showPlace(leg, true);
    if (leg.transit) status('목적지에 도착했다.');
    else if (legIndex < legs.length - 1) status('장소 도착 · 재생 또는 직접 걷기를 누르면 다음 구간으로 이동한다.');
    else status('데이트 코스의 마지막 장소에 도착했다.');
  } else if (!leg.transit) {
    offerSubway(pointAt(leg.path, distance));
  }
}

function animate(time) {
  const dt = Math.min((time - lastFrame) / 1000, .1);
  lastFrame = time;
  if (mode === 'auto') advance((legs[legIndex].transit ? Math.max(80, legs[legIndex].path.length / 12) : 34) * dt);
  if (mode === 'manual' && direction) advance(20 * direction * dt);
  requestAnimationFrame(animate);
}

try {
  const response = await fetch('/config.json');
  api = await loadGoogle((await response.json()).googleMapsKey);
  map = new api.Map3DElement({ center: { ...SEOUL, altitude: 0 }, range: 1600, tilt: 60, mode: 'HYBRID' });
  map.addEventListener('gmp-error', () => status('3D 지도를 표시할 수 없다. Google Maps 설정과 브라우저의 WebGL 지원을 확인해 주세요.'));
  $('map').append(map);
  lead = new api.MarkerElement({ position: SEOUL, collisionBehavior: 'REQUIRED_AND_HIDES_OPTIONAL' });
  follower = new api.MarkerElement({ position: SEOUL, collisionBehavior: 'REQUIRED_AND_HIDES_OPTIONAL' });
  leadIcon = textElement('span', '');
  followerIcon = textElement('span', '');
  leadIcon.className = 'avatar lead';
  followerIcon.className = 'avatar';
  lead.append(leadIcon);
  follower.append(followerIcon);
  map.append(lead, follower);
  selectAvatar();
  startButton.disabled = false;
  status('서울 내 출발지를 입력해 주세요.');
  requestAnimationFrame(animate);
} catch (error) {
  status(error.message || '앱을 시작할 수 없다.');
}
