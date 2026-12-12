export const files = new Map([
  ['/', ['index.html','text/html']],
  ['/vendor/mediabunny.mjs',['node_modules/mediabunny/dist/bundles/mediabunny.min.mjs','text/javascript']],
  ['/style.css', ['style.css','text/css']],
  ...['app','film','journal','landmarks','map','models','soundtrack','winter-village'].map(name=>['/'+name+'.js',[name+'.js','text/javascript']]),
  ['/assets/seoul-map.json',['public/assets/seoul-map.json','application/json']],
  ['/assets/DancingScript.ttf',['public/assets/DancingScript.ttf','font/ttf']],
  ['/assets/DancingScript-OFL.txt',['public/assets/DancingScript-OFL.txt','text/plain']],
  ['/assets/ODbL-1.0.txt',['public/assets/ODbL-1.0.txt','text/plain']],
]);
