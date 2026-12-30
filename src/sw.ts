/// <reference lib="webworker" />
/**
 * Offline worker. Every built file is precached with a revision, so after one successful install the whole
 * app — lessons, questions, fonts, figures — is served from the cache. It never touches IndexedDB.
 */
import { addPlugins, cleanupOutdatedCaches, createHandlerBoundToURL, getCacheKeyForURL, matchPrecache, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare let self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (PrecacheEntry | string)[] };
const manifest = self.__WB_MANIFEST; const urls = manifest.map((m) => (typeof m === 'string' ? m : m.url));

let fetched = 0;
const broadcast = async (msg: unknown) => { for (const c of await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })) c.postMessage(msg); };
addPlugins([{ cacheDidUpdate: async () => { fetched++; if (fetched % 4 === 0 || fetched === urls.length) await broadcast({ type: 'PRECACHE_PROGRESS', done: fetched, total: urls.length }); } }]);
precacheAndRoute(manifest, { ignoreURLParametersMatching: [/.*/] });
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim().then(() => broadcast({ type: 'ACTIVATED' }))); });
self.addEventListener('message', (e) => {
  // The page asks for this only after the learner accepts an update.
  if (e.data?.type === 'SKIP_WAITING') void self.skipWaiting();
  if (e.data?.type === 'STATUS') e.waitUntil((async () => {
    let cached = 0; let bytes = 0; const missing: string[] = [];
    for (const u of urls) { const r = await matchPrecache(u); if (r) { cached++; bytes += Number(r.headers.get('content-length') ?? 0); } else missing.push(getCacheKeyForURL(u) ?? u); }
    e.ports[0]?.postMessage({ total: urls.length, cached, bytes, missing: missing.slice(0, 5) });
  })());
});
