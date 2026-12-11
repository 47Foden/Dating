import { landmarks, landmarkById } from './landmarks.js';
import { chronological, cleanVisits, moveVisit, seoulToday, storageKey, toggleVisit, validDate } from './journal.js';
import { landmarkImage } from './models.js';
import { SeoulMap } from './map.js';
import { filmPlan, recordFilm, SeoulFilm } from './film.js';

const $=id=>document.getElementById(id);
const dateField=$('visit-date');
dateField.value=seoulToday();
let visits=[];
let selected=landmarks[0].id;
let messageTimer, film, controller, objectURL;
const images=new Map();
const rows=new Map();
const dialog=$('film-dialog');

function notice(message) {
  $('notice').textContent=message;
  clearTimeout(messageTimer);
  messageTimer=setTimeout(()=>$('notice').textContent='',4500);
}
try {
  visits=cleanVisits(JSON.parse(localStorage.getItem(storageKey) || '[]'));
} catch {
  notice('저장한 방문 기록을 읽지 못했습니다.');
}

function element(tag, text, className) {
  const node=document.createElement(tag);
  if (text) node.textContent=text;
  if (className) node.className=className;
  return node;
}

function imageFor(place, className) {
  if (!images.has(place.id)) images.set(place.id,landmarkImage(place,144));
  const image=element('img','',className);
  image.src=images.get(place.id);
  image.alt='';
  image.draggable=false;
  return image;
}

const map=new SeoulMap($('map'),$('basemap'),$('markers'),selectPlace,notice);
$('zoom-in').onclick=()=>map.zoom(1.35);
$('zoom-out').onclick=()=>map.zoom(1/1.35);
$('reset-map').onclick=()=>map.reset();

function selectedDay() {
  return visits.filter(visit=>visit.date===dateField.value);
}

function selectPlace(id, fromPin=false) {
  selected=id;
  if (!fromPin) map.focus(landmarkById.get(id));
  refresh();
}

function setVisits(next) {
  try {
    localStorage.setItem(storageKey,JSON.stringify(next));
  } catch {
    notice('이 브라우저에 저장할 수 없습니다. 저장 공간과 브라우저 설정을 확인해 주세요.');
    return false;
  }
  visits=next;
  refresh();
  return true;
}

function recordPlace(place) {
  const checked=selectedDay().some(visit=>visit.id===place.id);
  if (!validDate(dateField.value)) {
    dateField.reportValidity();
    dateField.focus();
    return;
  }
  selected=place.id;
  if (setVisits(toggleVisit(visits,place.id,dateField.value))) {
    notice(checked ? '방문 기록을 해제했습니다.' : '방문 기록을 저장했습니다.');
  }
}

for (const place of landmarks) {
  const item=element('li','','place-row');
  const select=element('button','','place-select');
  select.type='button';
  select.addEventListener('click',()=>selectPlace(place.id));
  const heading=element('span');
  heading.append(element('b',place.name),element('small',place.district+' · '+place.category));
  select.append(imageFor(place,'thumb'),heading);
  const check=element('button','','visit-button');
  check.type='button';
  check.addEventListener('click',()=>recordPlace(place));
  item.append(select,check);
  $('place-list').append(item);
  rows.set(place.id,{item,check});
}
$('catalog-count').textContent='서울의 랜드마크 '+landmarks.length+'곳';

function checkLabel(button, place, checked) {
  button.textContent=checked?'✓ 방문함':'+ 방문';
  button.setAttribute('aria-label',place.name+(checked?' 방문 해제':' 방문 기록'));
  button.setAttribute('aria-pressed',String(checked));
}

function focusCard(place, checked) {
  const panel=$('map-focus');
  const stillFocused=panel.contains(document.activeElement);
  const heading=element('div');
  heading.append(element('h3',place.name),element('p',place.district+' · '+place.category));
  const check=element('button','','visit-button');
  check.type='button';
  checkLabel(check,place,checked);
  check.onclick=()=>recordPlace(place);
  panel.replaceChildren(imageFor(place,'thumb'),heading,check);
  if (stillFocused) check.focus({preventScroll:true});
}

function renderTimeline(days) {
  const container=$('timeline');
  container.replaceChildren();
  if (!days.length) {
    container.append(element('p','방문한 날짜를 고르고 랜드마크에 첫 체크를 남겨보세요.','empty'));
    return;
  }
  for (const { date, places } of days) {
    const section=element('section','','timeline-group');
    const time=element('time',date.replaceAll('-','.'));
    time.dateTime=date;
    const list=element('ol','','day-places');
    for (const [i,place] of places.entries()) {
      const item=element('li');
      item.append(element('span',`${i+1}. ${place.name}`));
      for (const [sign, label, direction, disabled] of [
        ['←','앞으로',-1,i===0],['→','뒤로',1,i===places.length-1],
      ]) {
        const button=element('button',sign);
        button.type='button';
        button.disabled=disabled;
        button.setAttribute('aria-label',`${date} ${place.name} 순서 ${label}`);
        button.onclick=()=>{
          setVisits(moveVisit(visits,place.id,date,direction));
          const controls=[...container.querySelectorAll('button')];
          controls.find(control=>!control.disabled && control.getAttribute('aria-label')===button.getAttribute('aria-label'))?.focus();
        };
        item.append(button);
      }
      list.append(item);
    }
    section.append(time,list);
    container.append(section);
  }
}

function updateCount(id, count, unit) {
  $(id).replaceChildren(String(count),element('span',unit));
}

function refresh() {
  const day=selectedDay();
  const checked=new Set(day.map(visit=>visit.id));
  const all=new Set(visits.map(visit=>visit.id));
  map.setState(selected,all,day.map(visit=>landmarkById.get(visit.id)));
  focusCard(landmarkById.get(selected),checked.has(selected));
  const query=$('search-place').value.toLowerCase().trim();
  for (const place of landmarks) {
    const {item,check}=rows.get(place.id);
    item.hidden=!([place.name,place.en,place.district,place.category].join(' ').toLowerCase().includes(query));
    item.classList.toggle('selected',selected===place.id);
    checkLabel(check,place,checked.has(place.id));
  }
  const days=chronological(visits);
  renderTimeline(days);
  updateCount('place-count',all.size,'곳');
  updateCount('date-count',days.length,'일');
  $('open-export').disabled=!visits.length;
}

dateField.addEventListener('input',refresh);
$('search-place').addEventListener('input',refresh);
refresh();

function clearFilm() {
  $('film-video').pause();
  $('film-video').removeAttribute('src');
  $('film-video').load();
  if (objectURL) URL.revokeObjectURL(objectURL);
  objectURL=null;
}

$('open-export').onclick=()=>{
  const plan=filmPlan(chronological(visits));
  if (!plan.clips.length) return;
  clearFilm();
  film=new SeoulFilm($('film-canvas'),plan);
  film.draw(0);
  $('film-description').textContent=`랜드마크 ${plan.clips.length}곳 · 약 ${Math.ceil(plan.duration)}초 · 1080×1920`;
  $('film-status').textContent='영상이 만들어질 때까지 이 탭을 열어두세요.';
  $('film-canvas').hidden=false;
  $('film-video').hidden=true;
  $('download-film').hidden=true;
  $('render-film').hidden=false;
  $('film-progress').hidden=true;
  dialog.showModal();
  $('render-film').click();
};

$('render-film').onclick=async()=>{
  if (controller) return;
  controller=new AbortController();
  const active=controller;
  $('render-film').disabled=true;
  $('cancel-film').hidden=false;
  $('film-progress').hidden=false;
  $('film-progress').value=0;
  $('film-status').textContent='날짜순으로 3D ASCII 장면을 렌더링하고 있습니다.';
  try {
    const result=await recordFilm(film,active.signal,value=>$('film-progress').value=value);
    objectURL=URL.createObjectURL(result.blob);
    $('film-video').src=objectURL;
    $('film-video').hidden=false;
    $('film-canvas').hidden=true;
    $('download-film').href=objectURL;
    $('download-film').download='우리의-서울-데이트-타임라인.'+result.extension;
    $('download-film').textContent=result.extension.toUpperCase()+' 다운로드';
    $('download-film').hidden=false;
    $('render-film').hidden=true;
    $('film-status').textContent='영상이 완성됐어요. 재생하거나 파일로 저장할 수 있습니다.';
  } catch (error) {
    $('film-status').textContent=active.signal.aborted ? '영상 제작을 중단했습니다.' : error.message;
  } finally {
    controller=null;
    $('render-film').disabled=false;
    $('cancel-film').hidden=true;
    $('film-progress').hidden=true;
  }
};

$('cancel-film').onclick=()=>controller?.abort();
$('close-film').onclick=()=>dialog.close();
dialog.addEventListener('close',()=>{
  controller?.abort();
  clearFilm();
});
