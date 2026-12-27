import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { cachePath, cdn, starterFiles } from './sounds.mjs';

function validAudio(path, bytes) {
  if (bytes.length < 44) return false;
  if (/\.mp3$/i.test(path)) return bytes.toString('ascii', 0, 3) === 'ID3' || (bytes[0] === 255 && bytes[1] >= 224);
  return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE';
}

const queue = starterFiles();
const total = queue.length;
let restored = 0;
let reused = 0;
let failed = 0;
let size = 0;

async function download(path) {
  const dest = cachePath(path);
  const existing = await readFile(dest).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (existing && validAudio(path, existing)) {
    reused++;
    return existing.length;
  }
  if (process.argv.includes('--check')) throw new Error('Missing or unreadable audio');
  const url = cdn + '/' + path.split('/').map(encodeURIComponent).join('/');
  await mkdir(dirname(dest), { recursive: true });
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(25000) });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!validAudio(path, bytes)) throw new Error('Invalid audio file');
      const temp = dest + '.' + process.pid + '.part';
      try {
        await writeFile(temp, bytes);
        await rename(temp, dest);
      } finally {
        await rm(temp, { force: true });
      }
      restored++;
      return bytes.length;
    } catch (error) {
      if (attempt >= 3) throw error;
      await delay(800 * attempt);
    }
  }
}

async function worker() {
  while (queue.length) {
    const path = queue.shift();
    try {
      const bytes = await download(path);
      size += bytes;
    } catch (error) {
      failed++;
      console.error(path, error.cause?.message || error.message);
    }
    const done = restored + reused + failed;
    if (done % 50 === 0) console.log(`${done}/${total}`);
  }
}

await Promise.all(Array.from({ length: 5 }, worker));
console.log({ total, restored, reused, failed, bytes: size });
if (failed) process.exitCode = 1;
