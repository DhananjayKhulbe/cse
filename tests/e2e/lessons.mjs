/**
 * Opens every lesson, chapter, simulation and reference sheet of the production build on a phone-size screen and reports
 * script errors, broken figures or formulas, and pages that scroll sideways. Run `npm run build` first.
 * `node tests/e2e/lessons.mjs [width] [--shots dir] [route …]`
 */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../..', import.meta.url).pathname; const DIST = join(root, 'dist'); const args = process.argv.slice(2); const si = args.indexOf('--shots'); const shots = si >= 0 ? args.splice(si, 2)[1] : ''; if (shots) mkdirSync(shots, { recursive: true });
const width = Number(args.find((a) => /^\d+$/.test(a)) ?? 390); const only = args.filter((a) => a.startsWith('/'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = createServer((q, r) => { const p = join(DIST, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!p.startsWith(DIST) || !existsSync(p) || statSync(p).isDirectory()) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }).end(readFileSync(p)); });
await new Promise((res) => server.listen(0, '127.0.0.1', res)); const base = `http://localhost:${server.address().port}/`;
const gen = join(root, 'src/generated/chapters'); const chapters = readdirSync(gen).map((f) => JSON.parse(readFileSync(join(gen, f), 'utf8')));
const sims = [...readFileSync(join(root, 'src/pages/lab.tsx'), 'utf8').matchAll(/x\('([\w-]+)', 'viz-/g)].map((m) => m[1]); const sheets = readdirSync(join(root, 'content/reference')).map((f) => f.replace(/^\d+-|\.md$/g, ''));
const routes = only.length ? only : [...chapters.flatMap((c) => [`/chapter/${c.id}`, `/chapter/${c.id}/summary`, ...c.lessons.map((l) => `/lesson/${l.id}`)]), ...sims.map((s) => `/lab/${s}`), ...sheets.map((s) => `/reference/${s}`)];
const browser = await chromium.launch(); const bad = []; let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' }); const p = await ctx.newPage(); let errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); await p.goto(base);
  while (next < routes.length) {
    const r = routes[next++]; errs = [];  await p.evaluate((h) => { location.hash = h; }, r);
    try {
      await p.waitForFunction((h) => location.hash === `#${h}` && document.querySelector('#root h1') && !document.querySelector('[data-spinner]'), r, { timeout: 4_000 }); await p.waitForTimeout(80);
      const o = await p.evaluate(() => { const de = document.documentElement; const w = de.clientWidth; const over = de.scrollWidth - w; const who = over > 1 ? [...document.querySelectorAll('#root *')].filter((e) => { if (e.getBoundingClientRect().right <= w + 1) return false; for (let a = e.parentElement; a; a = a.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(a).overflowX)) return false; return true; }).slice(0, 2).map((e) => `${e.tagName}.${String(e.className).slice(0, 60)}`) : []; const text = document.querySelector('#root').textContent; return { over, who, katex: document.querySelectorAll('.katex-error').length, broken: /could not be drawn|This page failed to open|No such (lesson|chapter|simulation|sheet|page)/i.test(text) }; });
      if (o.over > 1) bad.push(`${r}: ${o.over}px too wide (${o.who.join('; ')})`); if (o.katex) bad.push(`${r}: ${o.katex} broken formula(s)`); if (o.broken) bad.push(`${r}: shows an error`);
    } catch (e) { bad.push(`${r}: ${e.message.split('\n')[0]}`); }
    if (errs.length) bad.push(`${r}: ${errs[0].slice(0, 200)}`); if (shots) await p.screenshot({ path: join(shots, `${r.replace(/\W+/g, '_')}.png`), fullPage: true });
  }
  await ctx.close();
})).catch((e) => bad.push(String(e)));
await browser.close(); server.close(); bad.forEach((b) => console.log('FAIL ', b)); console.log(`${routes.length} pages at ${width}px, ${bad.length} problem(s)`); process.exit(bad.length ? 1 : 0);
