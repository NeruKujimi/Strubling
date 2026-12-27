import { getAudioContext, registerSampleSource, soundMap } from '@strudel/webaudio';

// Keep the IDE's own imports separate from the upstream site's folder database.
const table = 'banks';
function transaction(mode, operation) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('codingmusic.samples', 1);
    open.onupgradeneeded = () => open.result.createObjectStore(table, { keyPath: 'name' });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction(table, mode);
        tx.onabort = () => reject(tx.error);
        const request = operation(tx.objectStore(table));
        tx.oncomplete = () => resolve(request?.result);
      } catch (err) {
        reject(err);
      } finally {
        db.close();
      }
    };
  });
}

function register({ name, files }) {
  const urls = files.map(({ blob }) => URL.createObjectURL(blob));
  registerSampleSource(name, urls, {
    prebake: false,
    imported: files.map(({ title, blob, duration }) => ({ title, size: blob.size, duration })),
  });
}

export async function restoreSamples() {
  const banks = await transaction('readonly', (store) => store.getAll());
  for (const bank of banks) register(bank);
}

function availableName(title, taken) {
  let base =
    title
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\u3400-\u4db5\u4e00-\u9fef]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 54) || 'sample';
  // wt_ is reserved for Strudel wavetables. Numeric tokens have a meaning in mini-notation.
  if (/^(?:wt_|\d|rest$)/.test(base)) base = 'sample_' + base;
  let name = base;
  for (let i = 2; taken.has(name); i++) name = base + '_' + i;
  taken.add(name);
  return name;
}

export async function importSamples(files, progress) {
  const groups = new Map();
  const skipped = [];
  const context = getAudioContext();
  for (const [index, file] of files.entries()) {
    progress(index + 1, files.length);
    if (
      !file.size ||
      !(/\.(wav|mp3|flac|ogg|m4a|aac|opus|aif|aiff|webm)$/i.test(file.name) || file.type.startsWith('audio/'))
    ) {
      skipped.push(file.name);
      continue;
    }
    try {
      // Store a snapshot, independent of the original file. Decode sequentially to
      // reject damaged files without keeping a whole folder of PCM in memory.
      const bytes = await file.arrayBuffer();
      const blob = new Blob([bytes], { type: file.type });
      const { duration } = await context.decodeAudioData(bytes);
      const folder = file.webkitRelativePath.split('/').slice(0, -1).join('/');
      const key = folder || file;
      const group = groups.get(key) ?? {
        title: folder ? folder.split('/').at(-1) : file.name.replace(/\.[^.]+$/, ''),
        files: [],
      };
      group.files.push({ title: file.name, blob, duration });
      groups.set(key, group);
    } catch {
      skipped.push(file.name);
    }
  }
  const taken = new Set([...Object.keys(soundMap.get()), ...Object.getOwnPropertyNames(Object.prototype)]);
  const banks = [...groups.values()].map(({ title, files }) => ({
    name: availableName(title, taken),
    files: files.sort((a, b) => a.title.localeCompare(b.title, 'en', { numeric: true })),
  }));
  if (banks.length) {
    await transaction('readwrite', (store) => {
      for (const bank of banks) store.add(bank);
    });
    for (const bank of banks) register(bank);
  }
  return { banks, skipped };
}

export async function deleteSample(name, source) {
  if (!source.data.imported) return;
  await transaction('readwrite', (store) => store.delete(name));
  // Remove only the import and its aliases, preserving unrelated samples registered by live code.
  const entries = Object.entries(soundMap.get()).filter(([, value]) => value !== source);
  soundMap.set(Object.fromEntries(entries));
  for (const url of source.data.samples) URL.revokeObjectURL(url);
}

export function storageError(error) {
  if (error?.name === 'QuotaExceededError') return '浏览器存储空间不足，未保存采样。';
  if (error?.name === 'ConstraintError') return '采样名已被占用，刷新页面后重试。';
  return '无法访问本地采样库，请检查浏览器的站点存储权限。';
}
