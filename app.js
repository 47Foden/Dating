import { landmarks, landmarkById } from './landmarks.js';
import { chronological, moveVisit, readJournal, removeVisit, seoulToday, storageKey, toggleVisit, validDate, writeJournal } from './journal.js';
import { landmarkImage } from './models.js';
import { SeoulMap } from './map.js';
import { filmPlan, recordFilm, SeoulFilm } from './film.js';

const $ = id => document.getElementById(id);
const dateField = $('visit-date');
const today = seoulToday();
const dialog = $('film-dialog');
const video = $('film-video');
const images = new Map();
let visits = [];
let selected = null;
let returnFocus, messageTimer, film, controller, objectURL;

function notice(message) {
  $('notice').textContent = message;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => $('notice').textContent = '', 4300);
}
try {
  const journal = readJournal(localStorage.getItem(storageKey));
  visits = journal.visits;
  if (journal.migrate) localStorage.setItem(storageKey, writeJournal(visits));
} catch {
  notice('저장한 방문 기록을 읽지 못했습니다.');
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function imageURL(place) {
  if (!images.has(place.id)) images.set(place.id, landmarkImage(place, 144));
  return images.get(place.id);
}

function thumbnail(place) {
  const image = element('img');
  image.src = imageURL(place);
  image.alt = '';
  image.draggable = false;
  return image;
}

for (let i = 0; i < 25; i++) {
  const flake = element('span', ['❄︎', '✦', '·', '⋆'][i % 4]);
  flake.style.setProperty('--x', (i * 43 % 101) + '%');
  flake.style.setProperty('--static-y', (i * 29 % 101) + '%');
  flake.style.setProperty('--size', (i % 5 === 0 ? 16 : i % 3 === 0 ? 11 : 8) + 'px');
  flake.style.setProperty('--opacity', String(.18 + i % 6 * .075));
  flake.style.setProperty('--speed', (9 + i * 7 % 13) + 's');
  flake.style.setProperty('--delay', -(i * 11 % 25) + 's');
  $('snow').append(flake);
}

dateField.value = today;
const map = new SeoulMap($('map'), $('basemap'), $('markers'), selectPlace, notice, thumbnail);
$('zoom-in').onclick = () => map.zoom(1.35);
$('zoom-out').onclick = () => map.zoom(1 / 1.35);
$('reset-map').onclick = () => map.reset();
$('map-search').addEventListener('toggle', () => map.render());

function selectPlace(id, fromPin = false, date) {
  selected = id;
  returnFocus = document.activeElement;
  const place = landmarkById.get(id);
  const last = visits.filter(visit => visit.id === id).map(visit => visit.date).sort().at(-1);
  dateField.value = date || last || today;
  $('visit-image').src = imageURL(place);
  $('visit-name').textContent = place.name;
  $('visit-district').textContent = place.district + ' · ' + place.category;
  $('map-focus').hidden = false;
  $('map-search').open = false;
  if (!fromPin) map.focus(place);
  refreshMap();
  dateField.focus({ preventScroll: true });
}

function closePlace() {
  selected = null;
  $('map-focus').hidden = true;
  refreshMap();
  if (returnFocus?.isConnected && !returnFocus.closest('details:not([open])')) returnFocus.focus({ preventScroll: true });
  else $('map-search').querySelector('summary').focus();
}

$('close-place').onclick = closePlace;
$('map-focus').addEventListener('keydown', event => {
  if (event.key === 'Escape') closePlace();
});

function setVisits(next) {
  try {
    localStorage.setItem(storageKey, writeJournal(next));
  } catch {
    notice('이 브라우저에 저장할 수 없습니다. 저장 공간과 브라우저 설정을 확인해 주세요.');
    return false;
  }
  visits = next;
  refresh();
  return true;
}

function isRecorded() {
  return visits.some(visit => visit.id === selected && visit.date === dateField.value);
}

$('visit-form').onsubmit = event => {
  event.preventDefault();
  if (!selected || !validDate(dateField.value) || isRecorded()) return;
  if (setVisits(toggleVisit(visits, selected, dateField.value))) {
    $('remove-visit').focus({ preventScroll: true });
  }
};
$('remove-visit').onclick = () => {
  if (selected && isRecorded()) setVisits(removeVisit(visits, selected, dateField.value));
  dateField.focus({ preventScroll: true });
};

const results = new Map();
for (const place of landmarks) {
  const item = element('li');
  const button = element('button', '', 'search-result');
  button.type = 'button';
  button.append(thumbnail(place), element('span', place.name));
  button.onclick = () => selectPlace(place.id);
  item.append(button);
  $('place-list').append(item);
  results.set(place.id, item);
}
const noResults = element('li', '검색 결과가 없습니다.', 'search-empty');
$('place-list').append(noResults);
function filterPlaces() {
  const query = $('search-place').value.toLowerCase().trim().replaceAll(' ', '');
  let count = 0;
  for (const place of landmarks) {
    const item = results.get(place.id);
    item.hidden = ![place.name, place.en, place.district, place.category]
      .join('/').toLowerCase().replaceAll(' ', '').includes(query);
    if (!item.hidden) count++;
  }
  noResults.hidden = count > 0;
}
$('search-place').addEventListener('input', filterPlaces);
filterPlaces();

function renderTimeline(days) {
  const container = $('timeline');
  container.replaceChildren();
  if (!days.length) {
    container.append(element('p', '아직 방문 기록이 없어요. 지도에서 다녀온 장소를 골라보세요.', 'empty'));
    return;
  }
  for (const { date, places } of days) {
    const section = element('section', '', 'timeline-group');
    const time = element('time', date.replaceAll('-', '.'));
    time.dateTime = date;
    const list = element('ol', '', 'day-places');
    for (const [i, place] of places.entries()) {
      const item = element('li');
      const location = element('button', '', 'day-location');
      location.type = 'button';
      location.append(thumbnail(place), element('span', `${i + 1}. ${place.name}`));
      location.onclick = () => selectPlace(place.id, false, date);
      const sequence = element('div', '', 'sequence');
      for (const [sign, label, direction, disabled] of [
        ['↑', '앞으로', -1, i === 0], ['↓', '뒤로', 1, i === places.length - 1],
      ]) {
        const button = element('button', sign);
        button.type = 'button';
        button.disabled = disabled;
        button.setAttribute('aria-label', `${date} ${place.name} 순서 ${label}`);
        button.onclick = () => {
          if (setVisits(moveVisit(visits, place.id, date, direction))) {
            const controls = [...container.querySelectorAll('.sequence button:not(:disabled)')];
            controls.find(control => control.getAttribute('aria-label') === button.getAttribute('aria-label'))?.focus();
          }
        };
        sequence.append(button);
      }
      const remove = element('button', '×', 'delete-visit');
      remove.type = 'button';
      remove.setAttribute('aria-label', `${date} ${place.name} 기록 삭제`);
      remove.onclick = () => {
        if (setVisits(removeVisit(visits, place.id, date))) {
          $('timeline-heading').focus({ preventScroll: true });
          notice(place.name + ' 방문 기록을 삭제했습니다.');
        }
      };
      sequence.append(remove);
      item.append(location, sequence);
      list.append(item);
    }
    section.append(time, list);
    container.append(section);
  }
}

function refreshMap() {
  const day = visits.filter(visit => visit.date === dateField.value);
  map.setState(selected, new Set(visits.map(visit => visit.id)), day.map(visit => landmarkById.get(visit.id)));
  const checked = Boolean(selected && isRecorded());
  $('visit-confirmation').hidden = !checked;
  $('save-visit').hidden = checked;
  dateField.max = '9999-12-31';
}

function refresh() {
  refreshMap();
  const days = chronological(visits);
  renderTimeline(days);
  $('place-count').replaceChildren(String(new Set(visits.map(visit => visit.id)).size), element('span', '곳'));
  $('date-count').replaceChildren(String(days.length), element('span', '일'));
  $('open-export').disabled = !visits.length;
}

dateField.addEventListener('input', refreshMap);
refresh();

function clearFilm() {
  video.pause();
  video.removeAttribute('src');
  video.load();
  if (objectURL) URL.revokeObjectURL(objectURL);
  objectURL = null;
  $('download-film').hidden = true;
  $('download-film').removeAttribute('href');
}

const musicFile = $('music-file');
const musicOffset = $('music-offset');
function updateMusicSelection() {
  const selected = Boolean(musicFile.files.length);
  $('music-options').hidden = !selected;
  $('music-selected').hidden = !selected;
  musicOffset.value = '0';
}
musicFile.onchange = updateMusicSelection;
$('clear-music').onclick = () => {
  musicFile.value = '';
  updateMusicSelection();
  musicFile.focus();
};

$('open-export').onclick = () => {
  if (controller || (musicFile.files.length && !musicOffset.reportValidity())) return;
  const plan = filmPlan(chronological(visits));
  if (!plan.clips.length) return;
  clearFilm();
  film = new SeoulFilm($('film-canvas'), plan);
  film.draw(0);
  $('film-description').textContent = `장소 ${plan.clips.length}곳 · ${plan.duration}초 · 1080×1920`;
  $('film-canvas').hidden = false;
  video.hidden = true;
  $('render-film').hidden = true;
  $('film-progress').hidden = true;
  dialog.showModal();
  $('render-film').click();
};

$('render-film').onclick = async () => {
  if (controller) return;
  controller = new AbortController();
  const active = controller;
  $('render-film').hidden = true;
  $('cancel-film').hidden = false;
  $('film-progress').hidden = false;
  $('film-progress').value = 0;
  $('film-status').textContent = '날짜순으로 ASCII 영상을 만들고 있어요. 이 탭을 열어 두세요.';
  try {
    const file = musicFile.files[0];
    const music = file ? { file, offset:musicOffset.valueAsNumber } : null;
    const result = await recordFilm(film, active.signal, value => $('film-progress').value = value, music);
    objectURL = URL.createObjectURL(result.blob);
    video.src = objectURL;
    video.hidden = false;
    $('film-canvas').hidden = true;
    $('download-film').href = objectURL;
    $('download-film').download = '우리의-서울-데이트-타임라인.' + result.extension;
    $('download-film').textContent = result.extension.toUpperCase() + ' 다운로드';
    $('film-status').textContent = '완성 영상을 재생하세요. 미리보기가 끝나면 다운로드할 수 있어요.';
    video.focus({ preventScroll: true });
  } catch (error) {
    $('film-status').textContent = active.signal.aborted ? '영상 제작을 중단했습니다.' : error.message;
    $('render-film').hidden = false;
  } finally {
    controller = null;
    $('cancel-film').hidden = true;
    $('film-progress').hidden = true;
  }
};

video.addEventListener('ended', () => {
  if (!objectURL || video.src !== objectURL) return;
  $('download-film').hidden = false;
  $('film-status').textContent = '미리보기가 끝났어요. 완성 영상을 저장할 수 있습니다.';
});
$('cancel-film').onclick = () => controller?.abort();
$('close-film').onclick = () => dialog.close();
dialog.addEventListener('close', () => {
  controller?.abort();
  clearFilm();
});
