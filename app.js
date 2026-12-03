import { SEOUL, forecastAt, meters, pointAt, seoulTime } from './course.js';
import { findLandmarks, findLocation, findStations, loadGoogle, point, routeBetween } from './services.js';

import { districts, planDate } from './planner.js';
import { closestRouteDistance, headingBetween, linkInDirection, offsetPosition, StreetScene } from './street.js';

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
for (const district of districts) {
  $('district').add(new Option(district.name + ' · ' + district.area, district.name));
}
let api, map, lead, scene, stationCenter;
let landmarkCenter, walkPosition, heading = 0, lastStep = 0;
let landmarks = [];
let departure = now, hourly, effect, weatherText;
let legs = [], legIndex = 0, distance = 0, stations = [], station;
let mode = 'paused', lastFrame = 0, lastCamera = 0;
const movement = new Map();
const walkButtons = new Map([['forward', [0, 1]], ['back', [0, -1]], ['left', [-1, 0]], ['right', [1, 0]]]);
let busy = false, arrived = false, detailRequest = 0, resumeWalking = false;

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
  $('manual').disabled = !leg || busy || Boolean(leg.transit && !arrived);
  $('play').textContent = mode === 'auto' ? '일시정지' : walkPosition && !arrived ? '코스 복귀 · 재생' : '코스 재생';
  for (const id of walkButtons.keys()) $(id).disabled = mode !== 'manual' || busy;
  $('manual').setAttribute('aria-pressed', String(mode === 'manual'));
}

function setMode(next) {
  mode = next;
  movement.clear();
  sceneStatus('');
  updateControls();
  if (next !== 'manual') scene.stopWalking();
}

function moveCharacters(syncCamera = false) {
  const leg = legs[legIndex];
  if (!leg || (leg.transit && !arrived)) return;
  const position = walkPosition || pointAt(leg.path, distance);
  if (!walkPosition) {
    heading = headingBetween(pointAt(leg.path, Math.max(0, distance - 4)),
      pointAt(leg.path, Math.min(leg.path.length, distance + 4)));
  }
  const target = [leg, ...legs].find((item) => meters(position, point(item.place.location)) <= 55) ||
    landmarks.find((item) => meters(position, point(item.place.location)) <= 55);
  $('near-place').hidden = !target || Boolean(leg.transit && !arrived);
  if (target && !$('near-place').hidden) {
    const name = target.place.displayName + ' · 장소 정보';
    if ($('near-place').textContent !== name) $('near-place').textContent = name;
    $('near-place').onclick = () => {
      void showPlace(target, target === leg && arrived);
      $('arrival').scrollIntoView({ block: 'nearest' });
    };
  }
  station = null;
  let stationDistance = 75;
  if (!leg.transit || arrived) {
    for (const candidate of stations) {
      const separation = meters(position, point(candidate.location));
      if (separation > stationDistance) continue;
      station = candidate;
      stationDistance = separation;
    }
  }
  $('board').hidden = !station;
  if (station) {
    const label = station.displayName + (mode === 'manual' ? ' · 입장 [E]' : ' · 입장');
    if ($('board').textContent !== label) $('board').textContent = label;
  }
  if ((!leg.transit || arrived) && (!stationCenter || meters(position, stationCenter) > 650)) {
    void refreshStations(position);
  }
  if ((!leg.transit || arrived) && (!landmarkCenter || meters(position, landmarkCenter) > 185)) {
    void refreshLandmarks(position);
  }
  const elapsed = leg.startMinute + leg.minutes * (leg.path.length ? distance / leg.path.length : 1);
  displayWeather(new Date(+departure + elapsed * 60000));
  const progress = mode === 'manual' ?
    (scene.isStreetView ? '↑↓ 이동 · ←→ 둘러보기' : '위성 보기 · 방향키로 위치 탐색') :
    `구간 ${legIndex + 1}/${legs.length} · ${Math.round(distance)} / ${Math.round(leg.path.length)} m`;
  if ($('progress').textContent !== progress) $('progress').textContent = progress;
  if (syncCamera || performance.now() - lastCamera > 100) {
    lead.setCenter(position);
    map.setCenter(position);
    scene.update(position, heading, mode === 'manual');
    lastCamera = performance.now();
  }
}

function drawCourse(nextLegs, origin, reason) {
  legs = nextLegs;
  stations = [];
  stationCenter = null;
  landmarkCenter = null;
  landmarks = [];
  $('experience').hidden = false;
  $('travel').hidden = true;
  legIndex = 0;
  walkPosition = null;
  distance = 0;
  arrived = false;
  detailRequest++;
  $('arrival').hidden = true;
  for (const overlay of overlays.splice(0)) overlay.setMap(null);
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
    overlays.push(new api.Polyline({
      map, path: leg.path.points, strokeColor: leg.transit ? '#527adb' : '#754fb7', strokeWeight: 4,
    }), new api.Circle({
      map, center: point(leg.place.location), radius: 12, fillColor: '#754fb7',
      fillOpacity: 1, strokeColor: '#ffffff', strokeWeight: 1,
    }));
    const item = document.createElement('li');
    const button = textElement('button', `${arrivalTime} · ${leg.place.displayName} · ${leg.transit || leg.stay + '분 체류'}`);
    button.type = 'button';
    button.onclick = () => showPlace(leg, false);
    item.append(button);
    for (const warning of leg.warnings) item.append(textElement('small', warning));
    list.append(item);
  }
  lead.setCenter(legs[0].path.points[0]);
  map.setCenter(legs[0].path.points[0]);
  moveCharacters(true);
}

async function showPlace(leg, reached) {
  const request = ++detailRequest;
  const card = $('arrival');
  const place = leg.place;
  card.hidden = false;
  card.replaceChildren(textElement('h2', (reached ? '도착 · ' : '') + place.displayName),
    textElement('p', leg.stay ? `예상 체류 ${leg.stay}분 · ${place.formattedAddress || ''}` : place.formattedAddress || ''));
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
  stationCenter = center;
  return findStations(api.Place, center).then((results) => {
    if (legs !== course || stationCenter !== center) return;
    stations = results;
    moveCharacters();
  }).catch(() => {
    // Walking remains available if nearby station lookup fails.
  });
}

async function refreshLandmarks(center) {
  const course = legs;
  landmarkCenter = center;
  try {
    const results = await findLandmarks(api.Place, center);
    if (legs !== course || landmarkCenter !== center) return;
    landmarks = results.map((place) => ({ place }));
    moveCharacters();
  } catch {
    // Course stops remain available if the optional landmark lookup fails.
  }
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
    const district = districts.find((entry) => entry.name === input.get('district'));
    const next = await planDate(api, input, district, time, recommendActivity);
    departure = time;
    hourly = next.weather;
    $('scene-district').textContent = district.name;
    const planned = next.legs.filter((leg) => !leg.transit).length;
    drawCourse(next.legs, next.origin.displayName,
      `${district.name} · ${planned}곳 · 이동·체류 약 ${next.elapsed}분`);
    status(next.elapsed > Number(input.get('duration'))
      ? '이동 시간을 포함해 선택한 예산을 넘습니다. 출발지나 총 시간을 조정할 수 있습니다.'
      : '코스 준비 완료 · 재생하거나 직접 걸어보세요.');
    $('experience').scrollIntoView({ block: 'start' });
    if (legs[0].transit) beginTransit();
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
    moveCharacters(true);
  }
}

$('play').onclick = () => {
  if (mode === 'auto') return setMode('paused');
  if (walkPosition && !arrived) distance = closestRouteDistance(legs[legIndex].path, walkPosition);
  walkPosition = null;
  prepareNextLeg();
  if (legs[legIndex].transit) beginTransit();
  else {
    setMode('auto');
    moveCharacters(true);
  }
};
$('manual').onclick = () => {
  const entering = !walkPosition;
  walkPosition ||= scene.isStreetView ? scene.capture : pointAt(legs[legIndex].path, distance);
  setMode('manual');
  if (entering && scene.isStreetView) {
    const view = scene.currentHeading();
    heading = linkInDirection(scene.availableLinks(), view, 181)?.heading ?? view;
    scene.look(heading);
  }
  moveCharacters(true);
};
function sceneStatus(message) {
  $('walk-status').textContent = message;
}
$('satellite-toggle').onclick = (event) => {
  const button = event.currentTarget;
  const enabled = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(enabled));
  scene.setSatellitePreference(enabled);
  moveCharacters(true);
};

const keys = new Map([
  ['ArrowUp', 'forward'], ['w', 'forward'], ['ArrowDown', 'back'], ['s', 'back'],
  ['ArrowLeft', 'left'], ['a', 'left'], ['ArrowRight', 'right'], ['d', 'right'],
]);
window.addEventListener('keydown', (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (mode !== 'manual' || event.target.closest('input, select, textarea, dialog, [contenteditable]')) return;
  if (key === 'e' && station && !event.repeat) {
    event.preventDefault();
    $('board').click();
    return;
  }
  if (!keys.has(key)) return;
  event.preventDefault();
  const vector = walkButtons.get(keys.get(key));
  if (!event.repeat) {
    lastStep = -Infinity;
    if (scene.isStreetView) walk(vector[0], vector[1], .12, performance.now(), true);
  }
  movement.set(key, vector);
});
window.addEventListener('keyup', (event) => {
  movement.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  if (!movement.size && walkPosition) moveCharacters(true);
});
window.addEventListener('blur', () => {
  movement.clear();
  if (walkPosition) moveCharacters(true);
});
for (const [id, vector] of walkButtons) {
  const button = $(id);
  button.addEventListener('pointerdown', (event) => {
    button.setPointerCapture(event.pointerId);
    lastStep = -Infinity;
    if (scene.isStreetView) walk(vector[0], vector[1], .12, performance.now(), true);
    movement.set(event.pointerId, vector);
  });
  button.addEventListener('lostpointercapture', (event) => {
    movement.delete(event.pointerId);
    if (!movement.size && walkPosition) moveCharacters(true);
  });
  button.addEventListener('click', (event) => {
    if (event.detail === 0 && mode === 'manual') walk(vector[0], vector[1], .25, performance.now(), true);
  });
}

function setWalkingLocation(position, view) {
  if (mode !== 'manual') return;
  walkPosition = position;
  heading = view;
  sceneStatus('');
  moveCharacters(true);
}

function walk(east, north, dt, time, tap = false) {
  if (scene.isStreetView) {
    if (east) {
      heading = (scene.currentHeading() + east * 104 * dt + 360) % 360;
      scene.look(heading);
      sceneStatus('');
    }
    if (north && (tap || time - lastStep >= 650)) {
      lastStep = time;
      void scene.step(north, setWalkingLocation).then((moved) => {
        if (moved === false && mode === 'manual') sceneStatus('이 방향에 연결된 촬영 지점이 없습니다. 좌우로 둘러보세요.');
      });
    }
    return;
  }
  const magnitude = Math.hypot(east, north);
  if (!magnitude) return;
  const next = offsetPosition(walkPosition, east / magnitude * dt * 4, north / magnitude * dt * 4);
  heading = headingBetween(walkPosition, next);
  walkPosition = next;
  moveCharacters(tap);
}

function beginTransit() {
  const leg = legs[legIndex];
  $('travel-label').textContent = `${leg.transit} 이동 중 · ${leg.place.displayName}`;
  $('travel').hidden = false;
  setMode('auto');
}

$('board').onclick = () => {
  if (!station || busy) return;
  $('station').textContent = station.displayName + '에서 출발합니다. 내릴 역이나 목적지를 입력하세요.';
  ride.reset();
  $('ride-status').textContent = '';
  resumeWalking = mode === 'manual';
  setMode('paused');
  $('subway').showModal();
};

$('skip').onclick = () => { if (!busy) $('subway').close(); };
$('subway').addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
$('subway').addEventListener('close', () => {
  if (resumeWalking) $('manual').click();
  resumeWalking = false;
});

ride.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  busy = startButton.disabled = $('skip').disabled = rideButton.disabled = true;
  $('ride-status').textContent = '지하철 경로를 찾는 중…';
  const boardingStation = station;
  try {
    const place = await findLocation(api.Place, ride.elements.destination.value.trim());
    const from = point(boardingStation.location);
    const current = legs[legIndex];
    const elapsed = current.startMinute + current.minutes * distance / Math.max(1, current.path.length);
    const time = new Date(+departure + elapsed * 60000);
    const route = await routeBetween(api.Route, from, point(place.location), 'subway', time);
    departure = new Date(Math.max(Date.now(), +time));
    $('scene-district').textContent = place.displayName;
    drawCourse([{ ...route, place, stay: 0 }], boardingStation.displayName, '지하철 이동 · 약 ' + route.minutes + '분');
    resumeWalking = false;
    $('subway').close();
    beginTransit();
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
  if (distance >= leg.path.length) {
    arrived = true;
    $('travel').hidden = true;
    setMode('paused');
    moveCharacters(true);
    void showPlace(leg, true);
    if (leg.transit) status(legIndex < legs.length - 1 ? '하차 완료 · 재생 또는 직접 걷기로 동네를 둘러보세요.' : '하차 완료 · 목적지에 도착했습니다.');
    else if (legIndex < legs.length - 1) status('장소 도착 · 재생 또는 직접 걷기를 누르면 다음 구간으로 이동한다.');
    else status('데이트 코스의 마지막 장소에 도착했습니다.');
  } else {
    moveCharacters();
  }
}

function animate(time) {
  const dt = Math.min((time - lastFrame) / 1000, .1);
  lastFrame = time;
  if (mode === 'auto') advance((legs[legIndex].transit ? Math.max(1, legs[legIndex].path.length / 4) : 34) * dt);
  if (mode === 'manual' && movement.size && dt > 0) {
    let east = 0, north = 0;
    for (const vector of new Set(movement.values())) {
      east += vector[0];
      north += vector[1];
    }
    walk(east, north, dt, time);
  }
  requestAnimationFrame(animate);
}

try {
  const response = await fetch('/config.json');
  api = await loadGoogle((await response.json()).googleMapsKey);
  map = new api.Map($('map'), {
    center: SEOUL, zoom: 16, gestureHandling: 'none', keyboardShortcuts: false,
    disableDefaultUI: true, clickableIcons: false,
  });
  lead = new api.Circle({
    map, center: SEOUL, radius: 10, fillColor: '#e05b88', fillOpacity: 1,
    strokeColor: '#ffffff', strokeWeight: 2, zIndex: 5,
  });
  scene = new StreetScene(api, $('satellite'), $('panorama'), $('scene-source'));
  scene.onManualCapture = setWalkingLocation;
  startButton.disabled = false;
  status('서울 내 출발지를 입력해 주세요.');
  requestAnimationFrame(animate);
} catch (error) {
  status(error.message || '앱을 시작할 수 없다.');
}
