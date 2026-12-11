import { meters, preparePath } from './course.js';

export const areas = [
  ['mapo', 37.557, 126.925], ['seongdong', 37.546, 127.055],
  ['jongno', 37.581, 126.989], ['yongsan', 37.535, 126.992],
  ['songpa', 37.507, 127.098], ['yeongdeungpo', 37.525, 126.929],
  ['jung', 37.559, 126.978], ['dobong', 37.665, 127.037],
  ['dongdaemun', 37.583, 127.055], ['dongjak', 37.497, 126.950],
  ['eunpyeong', 37.619, 126.927], ['gangbuk', 37.639, 127.016],
  ['gangdong', 37.554, 127.145], ['gangnam', 37.502, 127.061],
  ['gangseo', 37.562, 126.833], ['geumcheon', 37.459, 126.903],
  ['guro', 37.495, 126.865], ['gwanak', 37.468, 126.947],
  ['gwangjin', 37.548, 127.087], ['jungnang', 37.597, 127.095],
  ['nowon', 37.653, 127.075], ['seocho', 37.472, 127.012],
  ['seodaemun', 37.579, 126.940], ['seongbuk', 37.602, 127.020],
  ['yangcheon', 37.522, 126.854],
];

export function areaFor(position) {
  return areas.reduce((best, area) => {
    const distance = meters(position, { lat: area[1], lng: area[2] });
    return distance < best.distance ? { name: area[0], distance } : best;
  }, { name: null, distance: Infinity }).name;
}

export function decodeWorld(buffer) {
  const view = new DataView(buffer);
  if (view.getUint32(0) !== 0x43454f4d || view.getUint8(4) !== 1) throw Error('서울 지도 데이터 형식을 읽을 수 없습니다.');
  const count = view.getUint32(21, true);
  let cursor = 25;
  let lat = 0;
  let lng = 0;
  const features = [];
  function integer() {
    let value = 0;
    let shift = 0;
    let digit;
    do {
      digit = view.getUint8(cursor++);
      value += (digit & 127) * 2 ** shift;
      shift += 7;
    } while (digit & 128);
    return value;
  }
  function delta() {
    const value = integer();
    return value % 2 ? -(value + 1) / 2 : value / 2;
  }
  for (let index = 0; index < count; index++) {
    const kind = view.getUint8(cursor++);
    const rank = view.getUint8(cursor++);
    const flags = view.getUint8(cursor++);
    const size = integer();
    const points = [];
    for (let i = 0; i < size; i++) {
      lng += delta();
      lat += delta();
      points.push({ lat: lat / 1e6, lng: lng / 1e6 });
    }
    if (points.length < 2 || (flags & 4)) continue;
    features.push({
      kind, rank, points, closed: Boolean(flags & 2),
      south: Math.min(...points.map(p => p.lat)), north: Math.max(...points.map(p => p.lat)),
      west: Math.min(...points.map(p => p.lng)), east: Math.max(...points.map(p => p.lng)),
    });
  }
  if (cursor !== buffer.byteLength) throw Error('서울 지도 데이터가 완전하지 않습니다.');
  return features;
}

const downloads = new Map();
export function loadWorld(area) {
  if (!downloads.has(area)) {
    const pending = fetch('/world/' + area + '.bin').then(async response => {
      if (!response.ok) throw Error('이 구역의 3D 지도를 불러올 수 없습니다.');
      return decodeWorld(await response.arrayBuffer());
    }).catch(error => {
      downloads.delete(area);
      throw error;
    });
    downloads.set(area, pending);
  }
  return downloads.get(area);
}

export function intersects(feature, position, latitude, longitude) {
  return feature.south <= position.lat + latitude && feature.north >= position.lat - latitude &&
    feature.west <= position.lng + longitude && feature.east >= position.lng - longitude;
}

// Snap both stops to actual mapped paths, then walk connected OSM segments.
export function walkingPath(features, start, end) {
  const center = { lat: (start.lat + end.lat) / 2, lng: (start.lng + end.lng) / 2 };
  const padding = meters(start, end) / 2 + 450;
  const nodes = new Map();
  const keyOf = p => p.lat + ',' + p.lng;
  let first, last, firstDistance = Infinity, lastDistance = Infinity;
  for (const feature of features) {
    if (feature.kind !== 1 || feature.rank >= 4 ||
        !intersects(feature, center, padding / 110000, padding / 87000)) continue;
    let previous;
    for (const position of feature.points) {
      const key = keyOf(position);
      let node = nodes.get(key);
      if (!node) {
        node = { position, neighbors: new Map() };
        nodes.set(key, node);
        const a = meters(position, start);
        const b = meters(position, end);
        if (a < firstDistance) { first = node; firstDistance = a; }
        if (b < lastDistance) { last = node; lastDistance = b; }
      }
      if (previous && previous !== node) {
        const length = meters(previous.position, position);
        const cost = length * (feature.rank ? 1.2 + .15 * feature.rank : 1);
        previous.neighbors.set(node, cost);
        node.neighbors.set(previous, cost);
      }
      previous = node;
    }
  }
  if (!first || !last || firstDistance > 160 || lastDistance > 160) return null;
  const frontier = [{ node: first, estimate: 0 }];
  const costs = new Map([[first, 0]]);
  const parents = new Map();
  while (frontier.length) {
    frontier.sort((a, b) => b.estimate - a.estimate);
    const { node } = frontier.pop();
    if (node === last) {
      const points = [node.position];
      for (let step = parents.get(node); step; step = parents.get(step)) points.push(step.position);
      return preparePath(points.reverse());
    }
    for (const [neighbor, cost] of node.neighbors) {
      const next = costs.get(node) + cost;
      if (next >= (costs.get(neighbor) ?? Infinity)) continue;
      parents.set(neighbor, node);
      costs.set(neighbor, next);
      frontier.push({ node: neighbor, estimate: next + meters(neighbor.position, last.position) });
    }
  }
  return null;
}
