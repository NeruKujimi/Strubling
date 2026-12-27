import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const cdn = 'https://strudel.b-cdn.net';
export const cache = fileURLToPath(new URL('../website/public/local-audio/', import.meta.url));
export const folders = {
  piano: 'piano',
  vcsl: 'VCSL',
  'tidal-drum-machines': 'tidal-drum-machines/machines',
  'uzu-drumkit': 'uzu-drumkit',
  'uzu-wavetables': 'uzu-wavetables',
  mridangam: 'mrid',
};

export function readIndex(name) {
  return JSON.parse(readFileSync(new URL(`../website/public/${name}.json`, import.meta.url), 'utf8'));
}

// Keep each sound's order and pitch map intact, including multi-sample notes.
export function mapFiles(value, resolve) {
  if (typeof value === 'string') return resolve(value);
  if (Array.isArray(value)) return value.map((entry) => mapFiles(entry, resolve));
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !key.startsWith('_'))
      .map(([key, entry]) => [key, mapFiles(entry, resolve)]),
  );
}

export function cachePath(path) {
  if (path.includes('\\') || path.includes(':') || path.split('/').some((part) => !part || part === '..')) {
    throw new Error('Unexpected sample path: ' + path);
  }
  return join(cache, path);
}

export function starterFiles() {
  const paths = new Set();
  for (const name of ['tidal-drum-machines', 'uzu-drumkit', 'piano', 'uzu-wavetables']) {
    for (const [key, sounds] of Object.entries(readIndex(name))) {
      if (key.startsWith('_') || key === 'brk') continue;
      if (name === 'tidal-drum-machines' && !/^RolandTR(808|909)_/.test(key)) continue;
      mapFiles(sounds, (file) => paths.add(folders[name] + '/' + file));
    }
  }
  return [...paths];
}
