import { forecastAt, meters, pointAt, seoulTime } from './course.js';
import { findLandmarks, findLocation, findStations, loadGoogle, point, routeBetween } from './services.js';

import { districts, planDate } from './planner.js';
import { closestRouteDistance, headingBetween, offsetPosition } from './street.js';
import { CityScene } from './city.js';
import { gajwa, hongik, localDate, localRide, localStations } from './local-course.js';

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
let api, scene, stationCenter, demoMode = true;
let landmarkCenter, walkPosition, heading = 0;
let landmarks = [], benches = [], nearbyBench, seatedBench;
let departure = now, hourly, effect, weatherText;
let legs = [], legIndex = 0, distance = 0, stations = [], station;
let mode = 'paused', lastFrame = 0, lastCamera = 0;
const movement = new Map();
const walkButtons = new Map([['forward', [0, 1]], ['back', [0, -1]], ['left', [-1, 0]], ['right', [1, 0]]]);
let busy = false, arrived = false, detailRequest = 0, resumeWalking = false;

const demoButton = $('demo');
function setBusy(value) {
  busy = demoButton.disabled = value;
  startButton.disabled = value || !api;
}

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
  if (next !== 'manual') seatedBench = null;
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
  let stationDistance = 30;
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
  nearbyBench = benches.find(bench => meters(position, bench.location) <= 7);
  $('rest').hidden = !nearbyBench && !seatedBench;
  if (!$('rest').hidden) $('rest').textContent = seatedBench ? '일어나기 [E]' : '벤치에 앉기 [E]';
  if (!demoMode && (!stationCenter || meters(position, stationCenter) > 650)) {
    void refreshStations(position);
  }
  if (!demoMode && (!landmarkCenter || meters(position, landmarkCenter) > 185)) {
    void refreshLandmarks(position);
  }
  const elapsed = leg.startMinute + leg.minutes * (leg.path.length ? distance / leg.path.length : 1);
  displayWeather(new Date(+departure + elapsed * 60000));
  const progress = mode === 'manual' ? '방향키 / WASD · E 상호작용' :
    `구간 ${legIndex + 1}/${legs.length} · ${Math.round(distance)} / ${Math.round(leg.path.length)} m`;
  if ($('progress').textContent !== progress) $('progress').textContent = progress;
  scene.update(position, heading, (mode === 'auto' || movement.size > 0) && !seatedBench, seatedBench);
  if (syncCamera || performance.now() - lastCamera > 170) {
    scene.drawMinimap();
    lastCamera = performance.now();
  }
}

function drawCourse(nextLegs, origin, reason, originPlace) {
  legs = nextLegs;
  stations = demoMode ? localStations : [];
  seatedBench = nearbyBench = null;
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
  const benchSites = legs.map(leg => ({
    place: leg.place, location: leg.path.points.at(-1),
    approach: pointAt(leg.path, Math.max(0, leg.path.length - 4)), transit: leg.transit,
  }));
  if (originPlace && !legs[0].transit) benchSites.unshift({
    place: originPlace, location: legs[0].path.points[0], approach: pointAt(legs[0].path, 4),
  });
  benches = benchSites.filter(site => !site.transit &&
    (site.place.types?.includes('park') || /공원|숲길/.test(site.place.displayName))).map(site => {
    const end = site.location;
    const direction = headingBetween(site.approach, end);
    const angle = direction * Math.PI / 180;
    const sides = [2.6, -2.6, 1.5, -1.5].map(width => ({
      location: offsetPosition(end, Math.cos(angle) * width, -Math.sin(angle) * width),
      heading: (direction - Math.sign(width) * 90 + 360) % 360,
    })).filter(candidate => !scene.blocked(candidate.location, false));
    return sides.find(candidate => scene.inPark(candidate.location)) || sides[0] || { location: end, heading: direction };
  });
  scene.setCourse(legs);
  scene.setGuide(legs[0]);
  scene.setProps(stations.map(station => ({ location: point(station.location) })), benches);
  const list = $('stops');
  list.replaceChildren(textElement('li', origin));
  $('reason').textContent = reason;
  let elapsed = 0;
  for (const [index, leg] of legs.entries()) {
    leg.startMinute = elapsed;
    elapsed += leg.minutes;
    const arrivalTime = seoulTime(new Date(+departure + elapsed * 60000)).slice(11);
    elapsed += leg.stay;
    const item = document.createElement('li');
    const button = textElement('button', `${arrivalTime} · ${leg.place.displayName} · ${leg.transit || leg.stay + '분 체류'}`);
    button.type = 'button';
    button.onclick = () => showPlace(leg, false);
    item.append(button);
    for (const warning of leg.warnings) item.append(textElement('small', warning));
    list.append(item);
  }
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
  if (!place.fetchFields) return;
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
    scene.setProps(stations.map(station => ({ location: point(station.location) })), benches);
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

async function openCourse(next, name, time, offline, budget) {
  const first = next.legs[0];
  const position = first.transit ? first.path.points.at(-1) : first.path.points[0];
  await scene.prepare(position, offline ? 'mapo' : undefined);
  demoMode = offline;
  departure = time;
  hourly = next.weather;
  $('scene-district').textContent = name;
  drawCourse(next.legs, next.origin.displayName,
    `${next.legs.filter(leg => !leg.transit).length}곳 · 이동·체류 약 ${next.elapsed}분`, next.origin);
  $('experience').scrollIntoView({ block: 'start' });
  status(next.elapsed > budget ? '이동·체류 시간이 선택한 예산을 넘습니다.' : '코스 준비 완료 · 직접 걷거나 코스를 재생할 수 있습니다.');
  if (first.transit) beginTransit();
  else $('manual').focus({ preventScroll: true });
}

search.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy || !api || $('subway').open) return;
  const input = new FormData(search);
  const time = new Date(input.get('departure') + ':00+09:00');
  setBusy(true);
  setMode('paused');
  status('서울 장소와 3D 지도를 준비하는 중…');
  try {
    const district = districts.find(entry => entry.name === input.get('district'));
    const next = await planDate(api, input, district, time, recommendActivity);
    await openCourse(next, district.name, time, false, Number(input.get('duration')));
  } catch (error) {
    status(error.message || '추천을 불러오지 못했습니다.');
  } finally {
    setBusy(false);
    updateControls();
  }
});

demoButton.onclick = async () => {
  if (busy || $('subway').open) return;
  const input = new FormData(search);
  const budget = Number(input.get('duration'));
  setBusy(true);
  setMode('paused');
  status('연남동 보행로와 공원 지도를 불러오는 중…');
  try {
    const next = await localDate(budget, /숲길|연남동/.test(input.get('start')), budget >= 240);
    await openCourse(next, '연남동 · 경의선숲길', new Date(), true, budget);
    walkPosition = pointAt(legs[0].path, 0);
    setMode('manual');
    moveCharacters(true);
  } catch (error) {
    status(error.message || '연남동 체험을 시작하지 못했습니다.');
  } finally {
    setBusy(false);
    updateControls();
  }
};

function prepareNextLeg() {
  if (arrived && legIndex < legs.length - 1) {
    legIndex++;
    distance = 0;
    arrived = false;
    scene.setGuide(legs[legIndex]);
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
  walkPosition ||= pointAt(legs[legIndex].path, distance);
  setMode('manual');
  moveCharacters(true);
};
function sceneStatus(message) {
  if ($('walk-status').textContent !== message) $('walk-status').textContent = message;
}

$('rest').onclick = () => {
  if (busy || (!nearbyBench && !seatedBench)) return;
  if (seatedBench) seatedBench = null;
  else {
    walkPosition ||= pointAt(legs[legIndex].path, distance);
    setMode('manual');
    seatedBench = nearbyBench;
  }
  moveCharacters(true);
};

const keys = new Map([
  ['ArrowUp', 'forward'], ['w', 'forward'], ['ArrowDown', 'back'], ['s', 'back'],
  ['ArrowLeft', 'left'], ['a', 'left'], ['ArrowRight', 'right'], ['d', 'right'],
]);
window.addEventListener('keydown', (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (mode !== 'manual' || event.target.closest('input, select, textarea, dialog, [contenteditable]')) return;
  if (key === 'e' && (seatedBench || nearbyBench || station) && !event.repeat) {
    event.preventDefault();
    $(seatedBench || nearbyBench ? 'rest' : 'board').click();
    return;
  }
  if (!keys.has(key)) return;
  event.preventDefault();
  const vector = walkButtons.get(keys.get(key));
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
    movement.set(event.pointerId, vector);
  });
  button.addEventListener('lostpointercapture', (event) => {
    movement.delete(event.pointerId);
    if (!movement.size && walkPosition) moveCharacters(true);
  });
  button.addEventListener('click', (event) => {
    if (event.detail === 0 && mode === 'manual') walk(vector[0], vector[1], .25);
  });
}

function walk(east, north, dt) {
  const magnitude = Math.hypot(east, north);
  if (!magnitude || seatedBench) return;
  const step = dt * 3.3 / magnitude;
  const next = offsetPosition(walkPosition, east * step, north * step);
  if (scene.blocked(next)) {
    sceneStatus('길이나 공원 쪽으로 이동하세요.');
    scene.update(walkPosition, heading, false, seatedBench);
    return;
  }
  sceneStatus('');
  heading = headingBetween(walkPosition, next);
  walkPosition = next;
  moveCharacters();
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
  ride.elements.destination.placeholder = demoMode
    ? (station.id === hongik.id ? gajwa.displayName : hongik.displayName)
    : '예: 서울역';
  if (demoMode) ride.elements.destination.value = ride.elements.destination.placeholder;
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
  setBusy(true);
  $('skip').disabled = rideButton.disabled = true;
  $('ride-status').textContent = '지하철 경로를 찾는 중…';
  const boardingStation = station;
  try {
    const query = ride.elements.destination.value.trim();
    const current = legs[legIndex];
    const elapsed = current.startMinute + current.minutes * distance / Math.max(1, current.path.length);
    const time = new Date(+departure + elapsed * 60000);
    let leg;
    if (demoMode) leg = localRide(boardingStation, query);
    else {
      const place = await findLocation(api.Place, query);
      const route = await routeBetween(api.Route, point(boardingStation.location), point(place.location), 'subway', time);
      leg = { ...route, place, stay: 0 };
    }
    await scene.prepare(leg.path.points.at(-1), demoMode ? 'mapo' : undefined);
    departure = new Date(Math.max(Date.now(), +time));
    $('scene-district').textContent = leg.place.displayName;
    drawCourse([leg], boardingStation.displayName, '지하철 이동 · 약 ' + leg.minutes + '분');
    resumeWalking = false;
    $('subway').close();
    beginTransit();
    status('지하철 경로를 재생하는 중…');
  } catch (error) {
    $('ride-status').textContent = error.message || '지하철 경로 검색에 실패했다.';
  } finally {
    $('skip').disabled = rideButton.disabled = false;
    setBusy(false);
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
  const dt = lastFrame ? Math.min((time - lastFrame) / 1000, .065) : 0;
  lastFrame = time;
  if (mode === 'auto') advance((legs[legIndex].transit ? Math.max(1, legs[legIndex].path.length / 4) : 11) * dt);
  if (mode === 'manual' && movement.size && dt > 0) {
    let east = 0, north = 0;
    for (const vector of new Set(movement.values())) {
      east += vector[0];
      north += vector[1];
    }
    walk(east, north, dt);
  }
  if (mode !== 'auto' && !movement.size && scene.position && legs.length) {
    scene.update(scene.position, heading, false, seatedBench);
  }
  if (!$('experience').hidden && $('travel').hidden) scene.render(dt);
  requestAnimationFrame(animate);
}

try {
  scene = new CityScene($('city'), $('map'), $('scene-source'));
  demoButton.disabled = false;
  status('연남동 3D 체험을 바로 시작할 수 있습니다.');
  requestAnimationFrame(animate);
  const response = await fetch('/config.json');
  const { googleMapsKey } = await response.json();
  if (googleMapsKey) {
    api = await loadGoogle(googleMapsKey);
    startButton.disabled = busy;
    if (!busy && !legs.length) status('서울 출발지와 데이트할 동네를 선택하세요.');
  } else {
    startButton.title = '맞춤 코스에는 Google Maps 키가 필요합니다.';
    status('연남동 3D 체험은 바로 시작할 수 있습니다. 맞춤 장소 검색에는 Google Maps 키가 필요합니다.');
  }
} catch (error) {
  status(scene ? '맞춤 장소 검색을 연결하지 못했습니다. 연남동 3D 체험은 이용할 수 있습니다.' : '3D 체험에는 WebGL2를 사용할 수 있는 브라우저가 필요합니다.');
}
