import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve, extname } from 'node:path';
import { readFileSync, existsSync, copyFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cachePath, cdn, folders, mapFiles, readIndex } from '../sounds.mjs';
import { chinese } from '../zh-CN/plugin.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const project = resolve(root, '../..');
const site = join(project, 'website');
const web = createRequire(join(site, 'package.json'));
const cm = createRequire(web.resolve('@strudel/codemirror'));
const vite = await import(pathToFileURL(cm.resolve('vite')));
const { default: worklets } = await import(pathToFileURL(web.resolve('vite-plugin-bundle-audioworklet')));
export const outputDir = resolve(root, '../dist/ide');

// Resolve the local overlay against the website's existing pnpm workspace.
function workspace() {
  return {
    name: 'codingmusic-workspace',
    enforce: 'pre',
    resolveId(name, importer) {
      if (!importer || !importer.startsWith(vite.normalizePath(root) + '/')) return;
      if (!/^(react|react-dom|@heroicons|@headlessui|@strudel|@codemirror|@lezer|worker-timers)(\/|$)/.test(name))
        return;
      const source =
        name.startsWith('@codemirror/') || name.startsWith('@lezer/')
          ? web.resolve('@strudel/codemirror')
          : join(site, 'src/repl/Repl.jsx');
      return this.resolve(name, vite.normalizePath(source), { skipSelf: true });
    },
  };
}

// Keep Strudel's sample order and bank aliases. Only replace the built-in URLs.
function banks() {
  const media = new Map();
  function asset(file) {
    if (!existsSync(file)) return;
    if (!media.has(file)) {
      const hash = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16);
      media.set(file, 'audio/' + hash + extname(file).toLowerCase());
    }
    return './' + media.get(file);
  }
  return {
    name: 'codingmusic-portable-banks',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/website/src/repl/prebake.mjs')) return;
      const base = '`' + '${baseCDN}/';
      const replace = (from, to) => {
        if (!code.includes(from)) throw Error('Missing sample declaration ' + from);
        code = code.replace(from, () => to);
      };
      for (const [name, folder] of Object.entries(folders)) {
        const bank = mapFiles(readIndex(name), (key) => {
          const path = folder + '/' + key;
          return asset(cachePath(path)) || cdn + '/' + path;
        });
        // The VCSL index spells the two dynamics of the same pitch B2 and b2.
        // Strudel resolves both to B2, so keep the second recording as variant 1.
        if (name === 'vcsl' && bank.dantranh?.B2 && bank.dantranh.b2) {
          bank.dantranh.B2 = [bank.dantranh.B2, bank.dantranh.b2].flat();
          delete bank.dantranh.b2;
        }
        replace(base + name + '.json`, ' + base + folder + '/`', JSON.stringify(bank) + ", ''");
      }
      replace(
        'aliasBank(' + base + 'tidal-drum-machines-alias.json`)',
        'await aliasBank(' + JSON.stringify(readIndex('tidal-drum-machines-alias')) + ')',
      );
      return { code, map: null };
    },
    writeBundle({ dir }) {
      mkdirSync(join(dir, 'audio'), { recursive: true });
      for (const [file, name] of media) copyFileSync(file, join(dir, name));
      copyFileSync(join(project, 'LICENSE'), join(dir, 'LICENSE.txt'));
      copyFileSync(join(site, 'public/fonts/JetBrains/license.txt'), join(dir, 'JetBrainsMono-license.txt'));
      console.log('本地采样', media.size);
    },
  };
}

export async function build() {
  if (!existsSync(join(project, 'doc.json'))) {
    execFileSync(
      process.execPath,
      [
        'node_modules/jsdoc/jsdoc.js',
        'packages/',
        '--template',
        './node_modules/jsdoc-json',
        '--destination',
        'doc.json',
        '-c',
        'jsdoc/jsdoc.config.json',
      ],
      { cwd: project, stdio: 'inherit' },
    );
  }
  return vite.build({
    root,
    configFile: false,
    publicDir: false,
    base: './',
    logLevel: 'warn',
    resolve: { alias: { '@src': join(site, 'src'), '@components': join(site, 'src/components') } },
    plugins: [workspace(), worklets(), banks(), chinese()],
    build: {
      target: 'es2022',
      outDir: outputDir,
      emptyOutDir: true,
      modulePreload: { polyfill: false },
      chunkSizeWarningLimit: 4300,
    },
  });
}
export async function serve(port) {
  const server = await vite.preview({
    root,
    configFile: false,
    publicDir: false,
    build: { outDir: outputDir },
    preview: {
      port,
      host: '127.0.0.1',
      strictPort: true,
      headers: {
        'X-CodingMusic': 'ide',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'credentialless',
        'Cache-Control': 'no-cache',
      },
    },
  });
  return {
    stop: () =>
      new Promise((done) => {
        server.httpServer.close(done);
        server.httpServer.closeAllConnections();
      }),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await build();
