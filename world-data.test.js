import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { meters } from './course.js';
import { gajwa, hongik, localRide } from './local-course.js';
import { decodeWorld, walkingPath } from './world-data.js';

test('연남동 보행 코스가 실제 지도 피처의 연결된 점을 사용한다', () => {
  const bytes = gunzipSync(readFileSync(new URL('./world/mapo.bin.gz', import.meta.url)));
  const features = decodeWorld(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const park = { lat: 37.558857, lng: 126.925199 };
  const path = walkingPath(features, hongik.location, park);
  assert.ok(features.some(feature => feature.kind === 5 && feature.closed));
  assert.ok(path?.length > 40 && path.length < 250);
  assert.ok(meters(path.points[0], hongik.location) < 30);
  assert.ok(meters(path.points.at(-1), park) < 10);
});

test('로컬 지하철 체험은 반대편 역에서 하차하고 다른 목적지를 거절한다', () => {
  const outbound = localRide(hongik, '가좌역');
  assert.equal(outbound.transit, '경의·중앙선');
  assert.equal(outbound.path.points.at(-1), gajwa.location);
  assert.equal(localRide(gajwa, '홍대입구역').place, hongik);
  assert.throws(() => localRide(hongik, '서울역'), /가좌역/);
});
