import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activityFor, forecastAt, pointAt, preparePath } from './course.js';

test('서울 시간 기준으로 강수 예보를 찾아 실내 활동을 검색한다', () => {
  const hour = new Date('2026-12-03T07:32:00Z');
  const hourly = {
    time: ['2026-12-03T16:00'], weather_code: [61],
    temperature_2m: [4], precipitation_probability: [70],
  };
  const forecast = forecastAt(hourly, hour);
  assert.equal(forecast.effect, 'rain');
  assert.equal(activityFor('active', forecast.wet).query, '실내 볼링장');
  assert.equal(forecastAt(hourly, new Date('2026-12-03T09:00:00Z')), null);
});

test('경로 보간이 중복 좌표와 시작·끝 범위를 처리한다', () => {
  const start = { lat: 37.55, lng: 127 };
  const end = { lat: 37.55, lng: 127.002 };
  const path = preparePath([start, start, end]);
  assert.deepEqual(pointAt(path, -1), start);
  assert.ok(Math.abs(pointAt(path, path.length / 2).lng - 127.001) < 1e-9);
  assert.deepEqual(pointAt(path, path.length + 1), end);
});
