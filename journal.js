import { landmarkById } from './landmarks.js';

export const storageKey = 'our-seoul-journal.v1';

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+time) && time.toISOString().slice(0, 10) === value;
}

export function seoulToday(now = new Date()) {
  const date = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Seoul',
  });
  const fields = Object.fromEntries(date.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

export function cleanVisits(input) {
  if (!Array.isArray(input)) return [];
  const keys = new Set();
  return input.flatMap(item => {
    if (!item || !validDate(item.date) || !landmarkById.has(item.id)) return [];
    const key = item.date + '/' + item.id;
    if (keys.has(key)) return [];
    keys.add(key);
    return [{ id: item.id, date: item.date }];
  });
}

export function readJournal(raw) {
  const parsed = JSON.parse(raw ?? 'null');
  if (Array.isArray(parsed)) {
    const temporaryDates = new Set(['2026-12-09', '2026-12-10', '2026-12-11']);
    return { visits: cleanVisits(parsed).filter(item => !temporaryDates.has(item.date)), migrate: true };
  }
  return { visits: cleanVisits(parsed?.visits), migrate: false };
}

export function writeJournal(visits) {
  return JSON.stringify({ version: 2, visits });
}

export function toggleVisit(visits, id, date) {
  if (!landmarkById.has(id) || !validDate(date)) throw new Error('방문한 곳과 날짜를 확인해 주세요.');
  const index = visits.findIndex(item => item.id === id && item.date === date);
  return index === -1 ? [...visits, { id, date }] : visits.filter((_, i) => i !== index);
}

export function removeVisit(visits, id, date) {
  return visits.filter(visit => visit.id !== id || visit.date !== date);
}

export function moveVisit(visits, id, date, direction) {
  const sameDay = visits.filter(visit => visit.date === date);
  const index = sameDay.findIndex(visit => visit.id === id);
  const neighbor = sameDay[index + direction];
  if (index < 0 || !neighbor) return visits;
  const from = visits.indexOf(sameDay[index]);
  const to = visits.indexOf(neighbor);
  return visits.map((visit, i) => i === from ? visits[to] : i === to ? visits[from] : visit);
}

export function chronological(visits) {
  const dates = new Map();
  for (const visit of cleanVisits(visits)) {
    if (!dates.has(visit.date)) dates.set(visit.date, []);
    dates.get(visit.date).push(landmarkById.get(visit.id));
  }
  return [...dates].sort(([a], [b]) => a.localeCompare(b))
    .map(([date, places]) => ({ date, places }));
}
