import { existsSync } from 'node:fs';
import upstream from '../website/astro.config.mjs';
import { chinese } from './zh-CN/plugin.mjs';
import { cachePath, cdn, folders, mapFiles, readIndex } from './sounds.mjs';

function localEditor() {
  return {
    name: 'strubling-defaults',
    enforce: 'pre',
    transform(code, id) {
      const file = id.replaceAll('\\', '/');
      if (file.endsWith('/website/src/jsDocsUtils.mts')) {
        const fixes = "import { completeManual } from '../../local/manual.mjs';\ncompleteManual(docs);";
        return { code: code + '\n' + fixes, map: null };
      }
      if (!file.endsWith('/website/src/settings.mjs')) return null;
      const anchor = 'export const settingsMap = persistentMap(settings_key, defaultSettings);';
      if (!code.includes(anchor)) throw new Error('Review local editor defaults after upstream change.');
      const setup = "import defaults from '../../local/editor.mjs';\nObject.assign(defaultSettings, defaults);\n";
      return { code: code.replace(anchor, setup + anchor), map: null };
    },
  };
}

// Only patch the REPL's stock sound declarations in memory. Custom samples()
// calls, the synth engine and the upstream checkout keep their normal behavior.
function localBanks() {
  return {
    name: 'strubling-local-banks',
    enforce: 'pre',
    transform(code, id) {
      if (!id.replaceAll('\\', '/').endsWith('/src/repl/prebake.mjs')) return null;
      const replace = (from, to) => {
        if (!code.includes(from)) throw new Error('Check local bank mapping after upstream change: ' + from);
        code = code.replace(from, () => to);
      };
      const base = '`' + '${baseCDN}/';
      for (const [name, folder] of Object.entries(folders)) {
        const bank = mapFiles(readIndex(name), (file) => {
          const path = folder + '/' + file;
          return existsSync(cachePath(path)) ? '/local-audio/' + path : cdn + '/' + path;
        });
        replace(base + name + '.json`, ' + base + folder + '/`', JSON.stringify(bank) + ", ''");
      }
      replace(
        'aliasBank(' + base + 'tidal-drum-machines-alias.json`)',
        'await aliasBank(' + JSON.stringify(readIndex('tidal-drum-machines-alias')) + ')',
      );
      return { code, map: null };
    },
  };
}

export default {
  ...upstream,
  site: 'http://127.0.0.1:4321',
  base: '/',
  devToolbar: { enabled: false },
  server: { ...upstream.server, host: '127.0.0.1', port: 4321 },
  vite: {
    ...upstream.vite,
    // Building while the editor is open must not invalidate its optimized dependencies.
    cacheDir: 'node_modules/.vite-strubling-' + (process.env.STRUBLING_MODE || 'dev'),
    optimizeDeps: {
      ...upstream.vite.optimizeDeps,
      include: [...(upstream.vite.optimizeDeps?.include ?? []), '@heroicons/react/24/outline/MagnifyingGlassIcon'],
    },
    server: { ...upstream.vite.server, strictPort: true },
    plugins: [
      ...upstream.vite.plugins,
      localEditor(),
      localBanks(),
      (process.env.STRUBLING_LANG ?? process.env.CODINGMUSIC_LANG) !== 'en' && chinese(),
    ],
  },
};
