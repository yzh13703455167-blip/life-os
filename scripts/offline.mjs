import { readdir, writeFile, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const assets = (await readdir('dist/assets')).map((n) => '/assets/' + n)
const files = [
  '/index.html',
  '/manifest.webmanifest',
  '/icon-180.png',
  '/icon-192.png',
  '/icon-512.png',
  ...assets,
]
const hash = createHash('sha256')
  .update(await readFile('dist/index.html'))
  .update(files.join())
  .digest('hex')
  .slice(0, 12)
await writeFile(
  'dist/sw.js',
  `
const name = 'life-os-shell-${hash}';
const assets = ${JSON.stringify(files)};
self.addEventListener('install', e => e.waitUntil(caches.open(name).then(c => c.addAll(assets)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('life-os-shell-') && k !== name).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
 const url = new URL(e.request.url);
 if (url.origin !== location.origin || e.request.method !== 'GET' || url.pathname.startsWith('/api/') || url.pathname.startsWith('/.netlify/')) return;
 if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('/index.html')));
 else if (assets.includes(url.pathname)) e.respondWith(caches.match(url.pathname).then(r => r || fetch(e.request)));
});`,
)
