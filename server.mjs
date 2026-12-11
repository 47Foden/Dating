import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { recommendActivity } from './recommendation.mjs';
import { areas } from './world-data.js';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/services.js', ['services.js', 'text/javascript']],
  ['/software-city.js', ['software-city.js', 'text/javascript']],
  ['/city.js', ['city.js', 'text/javascript']],
  ['/world-data.js', ['world-data.js', 'text/javascript']],
  ['/local-course.js', ['local-course.js', 'text/javascript']],
  ['/three.module.js', ['node_modules/three/build/three.module.js', 'text/javascript']],
  ['/three.core.js', ['node_modules/three/build/three.core.js', 'text/javascript']],
  ['/BufferGeometryUtils.js', ['node_modules/three/examples/jsm/utils/BufferGeometryUtils.js', 'text/javascript']],
  ['/street.js', ['street.js', 'text/javascript']],
  ['/planner.js', ['planner.js', 'text/javascript']],
  ['/seoul-hero.webp', ['seoul-hero.webp', 'image/webp']],
  ['/course.js', ['course.js', 'text/javascript']],
]);

for (const [area] of areas) {
  assets.set('/world/' + area + '.bin', ['world/' + area + '.bin.gz', 'application/octet-stream', 'gzip']);
}

function json(response, code, value) {
  response.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}

async function handleRecommendation(request, response) {
  if (request.method !== 'POST') return response.writeHead(405, { Allow: 'POST' }).end();
  if (!process.env.OPENAI_API_KEY) return json(response, 200, { activity: null });
  if (request.headers['content-type'] !== 'application/json') return json(response, 415, {});
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 2048) return json(response, 413, {});
  }
  let preferences;
  try { preferences = JSON.parse(body); } catch { return json(response, 400, {}); }
  const { mood, menu, weather } = preferences || {};
  if (!['', 'active', 'calm'].includes(mood) ||
      !['', '한식', '일식', '양식', '중식', '채식'].includes(menu) ||
      !['wet', 'dry', 'unknown'].includes(weather)) return json(response, 400, {});
  try {
    const activity = await recommendActivity({ mood, menu, weather }, process.env.OPENAI_API_KEY);
    json(response, 200, { activity });
  } catch {
    json(response, 503, { activity: null });
  }
}

createServer(async (request, response) => {
  const path = request.url.split('?')[0];
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (path === '/api/recommend') return handleRecommendation(request, response);
  if (request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET' }).end();
    return;
  }
  if (path === '/config.json') {
    json(response, 200, { googleMapsKey: process.env.GOOGLE_MAPS_BROWSER_KEY || '' });
    return;
  }
  const asset = assets.get(path);
  if (!asset) {
    response.writeHead(404).end();
    return;
  }
  try {
    const contents = await readFile(new URL(asset[0], import.meta.url));
    const headers = { 'Content-Type': asset[1].startsWith('text/') ? asset[1] + '; charset=utf-8' : asset[1] };
    if (asset[2]) {
      headers['Content-Encoding'] = asset[2];
      headers['Cache-Control'] = 'public, max-age=3600';
    }
    response.writeHead(200, headers).end(contents);
  } catch {
    response.writeHead(500).end();
  }
}).listen(Number(process.env.PORT || 3000), process.env.DATING_HOST || '127.0.0.1', () => {
  console.log('서울 데이트 지도 · http://localhost:' + (process.env.PORT || 3000));
});
