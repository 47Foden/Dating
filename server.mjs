import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/services.js', ['services.js', 'text/javascript']],
  ['/course.js', ['course.js', 'text/javascript']],
]);

createServer(async (request, response) => {
  const path = request.url.split('?')[0];
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET' }).end();
    return;
  }
  if (path === '/config.json') {
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify({ googleMapsKey: process.env.GOOGLE_MAPS_BROWSER_KEY || '' }));
    return;
  }
  const asset = assets.get(path);
  if (!asset) {
    response.writeHead(404).end();
    return;
  }
  try {
    const contents = await readFile(new URL(asset[0], import.meta.url));
    response.writeHead(200, { 'Content-Type': asset[1] + '; charset=utf-8' }).end(contents);
  } catch {
    response.writeHead(500).end();
  }
}).listen(Number(process.env.PORT || 3000), () => {
  console.log('서울 데이트 지도 · http://localhost:' + (process.env.PORT || 3000));
});
