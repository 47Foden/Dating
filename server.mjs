import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const files = new Map([
  ['/', ['index.html','text/html']],
  ['/vendor/mediabunny.mjs',['node_modules/mediabunny/dist/bundles/mediabunny.min.mjs','text/javascript']],
  ['/style.css', ['style.css','text/css']],
  ...['app','film','journal','landmarks','map','models','winter-village'].map(name=>['/'+name+'.js',[name+'.js','text/javascript']]),
  ['/assets/seoul-map.json',['public/assets/seoul-map.json','application/json']],
  ['/assets/DancingScript.ttf',['public/assets/DancingScript.ttf','font/ttf']],
  ['/assets/DancingScript-OFL.txt',['public/assets/DancingScript-OFL.txt','text/plain']],
  ['/assets/ODbL-1.0.txt',['public/assets/ODbL-1.0.txt','text/plain']],
]);

createServer(async (request, response)=>{
  response.setHeader('X-Content-Type-Options','nosniff');
  if (!['GET','HEAD'].includes(request.method)) {
    response.writeHead(405,{Allow:'GET, HEAD'}).end();
    return;
  }
  const file=files.get(request.url.split('?')[0]);
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body=await readFile(new URL(file[0],import.meta.url));
    response.writeHead(200,{
      'Content-Type':file[1]+'; charset=utf-8',
      'Content-Length':body.length,
      'Cache-Control':'no-cache',
    }).end(request.method==='HEAD'?undefined:body);
  } catch {
    response.writeHead(500).end();
  }
}).listen(Number(process.env.PORT || 3000),process.env.DATING_HOST || '127.0.0.1',()=>{
  console.log('우리의 서울 · http://localhost:'+(process.env.PORT || 3000));
});
