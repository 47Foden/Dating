import assert from 'node:assert/strict';
import test from 'node:test';
import { chronological, cleanVisits, moveVisit, readJournal, removeVisit, seoulToday, toggleVisit, validDate, writeJournal } from './journal.js';
import { filmPlan, shotAt } from './film.js';

test('방문일은 서울 날짜를 기준으로 기본 설정되고 유효한 날짜만 인정한다', ()=>{
  assert.equal(seoulToday(new Date('2026-12-11T15:01:00Z')),'2026-12-12');
  assert.equal(validDate('2024-02-29'),true);
  assert.equal(validDate('2026-02-29'),false);
  assert.equal(validDate('2026-13-01'),false);
});

test('같은 장소를 다른 날에 남길 수 있고 해당 날짜의 체크만 해제한다', ()=>{
  const first=toggleVisit([],'namsan','2026-12-04');
  const visits=toggleVisit(first,'namsan','2026-12-07');
  assert.equal(visits.length,2);
  assert.deepEqual(toggleVisit(visits,'namsan','2026-12-07'),first);
  assert.deepEqual(cleanVisits([...visits,visits[0],{id:'unknown',date:'2026-12-04'}]),visits);
});

test('영상은 날짜순이며 같은 날의 사용자 지정 방문 순서를 따른다', ()=>{
  const visits=[
    {id:'ddp',date:'2026-12-10'},
    {id:'namsan',date:'2026-12-02'},
    {id:'gyeongbokgung',date:'2026-12-10'},
  ];
  const moved=moveVisit(visits,'gyeongbokgung','2026-12-10',-1);
  assert.deepEqual(filmPlan(chronological(moved)).clips.map(clip=>clip.place.id),
    ['namsan','gyeongbokgung','ddp']);
  assert.deepEqual(visits.map(visit=>visit.id),['ddp','namsan','gyeongbokgung']);
});

test('영상은 장소마다 6초이며 날짜가 사라진 뒤 랜드마크가 나타난다', () => {
  const plan = filmPlan(chronological([{ id: 'namsan', date: '2026-12-02' }, { id: 'ddp', date: '2026-12-02' }]));
  assert.equal(plan.duration, 12);
  assert.equal(shotAt(.9, 2).dateReveal, 1);
  assert.equal(shotAt(1, 2).dateOpacity, 1);
  assert.equal(shotAt(1.25, 2).reveal, 0);
  assert.equal(shotAt(1.34, 2).dateOpacity, 0);
  assert.ok(shotAt(1.5, 2).reveal > 0);
  assert.equal(shotAt(2.93, 2).reveal, 1);
  assert.ok(shotAt(5.95, 2).fade < .1);
  assert.equal(shotAt(6, 2).index, 1);
  assert.equal(shotAt(6, 2).reveal, 0);
});

test('이전 버전의 12월 9~11일 임시 기록을 한 번만 정리한다', () => {
  const legacy = [
    { id:'ddp', date:'2026-12-09' }, { id:'namsan', date:'2026-12-10' },
    { id:'forest', date:'2026-12-11' }, { id:'63', date:'2026-12-08' },
    { id:'museum', date:'2025-12-09' },
  ];
  const cleaned = readJournal(JSON.stringify(legacy));
  assert.equal(cleaned.migrate, true);
  assert.deepEqual(cleaned.visits, legacy.slice(3));
  const newVisit = toggleVisit(cleaned.visits, 'namsan', '2026-12-10');
  assert.deepEqual(readJournal(writeJournal(newVisit)), { visits:newVisit, migrate:false });
});

test('타임라인 삭제는 선택한 날짜와 장소의 기록만 지운다', () => {
  const visits = [{ id:'ddp', date:'2026-12-01' }, { id:'ddp', date:'2026-12-02' }, { id:'63', date:'2026-12-02' }];
  const next = removeVisit(visits, 'ddp', '2026-12-02');
  assert.deepEqual(next, [visits[0], visits[2]]);
  assert.deepEqual(removeVisit(next, 'ddp', '2026-12-02'), next);
});
