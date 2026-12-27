import { existsSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createConnection, createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const command = process.argv[2] || 'dev';
if (!['dev', 'build', 'preview', 'ide', 'stop'].includes(command)) throw new Error('Use dev, build, preview, ide or stop');
const root = fileURLToPath(new URL('../', import.meta.url));
const site = fileURLToPath(new URL('../website/', import.meta.url));
const requireSite = createRequire(new URL('../website/package.json', import.meta.url));
const port = command === 'ide' ? 4322 : command === 'preview' ? 3009 : 4321;
const url = 'http://127.0.0.1:' + port + '/';

// Scope shutdown to this checkout, even if other Node apps reuse the port.
function channel(mode) {
  if (process.platform === 'win32') {
    return '\\\\.\\pipe\\codingmusic-' + root.toLowerCase().replace(/[\\/:]/g, '-') + mode;
  }
  return join(root, 'local', mode + '.sock');
}

function stop(mode) {
  return new Promise((resolve, reject) => {
    const socket = createConnection(channel(mode));
    socket.setTimeout(10000, () => socket.destroy(new Error('Shutdown timed out.')));
    socket.on('connect', () => socket.write('stop\n'));
    socket.on('data', (message) => console.log(mode, message.toString().trim()));
    socket.on('end', resolve);
    socket.on('error', (error) => {
      if (['ENOENT', 'ECONNREFUSED'].includes(error.code)) {
        console.log(mode, 'is not running.');
        resolve();
      } else reject(error);
    });
  });
}

function listenForStop(instance) {
  const control = createServer((socket) => {
    socket.on('error', () => {});
    socket.setTimeout(5000, () => socket.destroy());
    socket.once('data', async (message) => {
      if (message.toString() !== 'stop\n') {
        socket.destroy();
        return;
      }
      control.close();
      await instance.stop();
      socket.end('stopped\n');
    });
  });
  control.listen(channel(command));
  control.unref();
}

function openBrowser() {
  console.log('Strubling  ' + url);
  if (!process.argv.includes('--open')) return;
  const app = { win32: 'explorer.exe', darwin: 'open' }[process.platform] || 'xdg-open';
  const browser = spawn(app, [url], { detached: true, stdio: 'ignore', windowsHide: true });
  browser.on('error', () => console.warn('Open the address above in your browser.'));
  browser.unref();
}

async function start() {
  process.chdir(root);
  if (command === 'stop') {
    const modes = process.argv.slice(3);
    if (modes.some((mode) => !['dev', 'preview', 'ide'].includes(mode))) throw new Error('Use stop [dev|preview|ide]');
    for (const mode of modes.length ? modes : ['dev', 'preview', 'ide']) await stop(mode);
    return;
  }
  if (command !== 'build') {
    const existing = await fetch(url, {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(2500),
    }).catch(() => null);
    if (existing) {
      if ((existing.headers.get('X-Strubling') ?? existing.headers.get('X-CodingMusic')) !== command) {
        throw new Error('Port ' + port + ' is occupied by another service.');
      }
      openBrowser();
      return;
    }
  }
  if (!existsSync('website/node_modules/astro') || !existsSync('node_modules/jsdoc')) {
    throw new Error('Install the workspace first: pnpm install --frozen-lockfile');
  }
  if (command === 'preview' && !existsSync('website/dist/index.html')) {
    throw new Error('Build the website first: node local/run.mjs build');
  }
  if (command === 'ide') {
    const ide = await import('./ide/build.mjs');
    await ide.build();
    listenForStop(await ide.serve(port));
    openBrowser();
    return;
  }
  if (command !== 'preview') {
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
      { stdio: 'inherit' },
    );
  }
  process.chdir(site);
  process.env.ASTRO_TELEMETRY_DISABLED = '1';
  process.env.ASTRO_DISABLE_UPDATE_CHECK = 'true';
  process.env.STRUBLING_MODE = command;
  process.env.STRUDEL_SITE = url;
  process.env.STRUDEL_BASE = '/';
  const astro = await import(pathToFileURL(requireSite.resolve('astro')));
  const server = { host: '127.0.0.1', port, headers: { 'X-Strubling': command } };
  const instance = await astro[command]({ configFile: '../local/astro.config.mjs', server });
  if (command !== 'build') {
    listenForStop(instance);
    openBrowser();
  }
}

await start();
