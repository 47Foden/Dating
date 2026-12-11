import { copyFile, mkdir, rm } from 'node:fs/promises';
import { files } from './site-files.mjs';

const output = new URL('./dist/', import.meta.url);
await rm(output, { recursive: true, force: true });

for (const [route, [source]] of files) {
  const relativePath = route === '/' ? 'index.html' : route.slice(1);
  const destination = new URL(relativePath, output);
  await mkdir(new URL('.', destination), { recursive: true });
  await copyFile(new URL(source, import.meta.url), destination);
}

console.log(`Built ${files.size} static files in dist/`);
