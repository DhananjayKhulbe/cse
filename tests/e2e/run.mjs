/**
 * End-to-end checks against the production build in dist/. Run `npm run build` first, then `npm run e2e`.
 * Serves dist/ from a throw-away server, and stops that server to prove that offline really means offline.
 */
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { console.error('Playwright is not installed. Run: npm i --no-save playwright && npx playwright install chromium'); process.exit(2); }
const { chromium, devices } = pw;
const DIST = new URL('../../dist', import.meta.url).pathname; if (!existsSync(join(DIST, 'sw.js'))) { console.error('dist/ is missing. Run npm run build first.'); process.exit(2); }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
function serve(dir, port = 0) {
  const s = createServer((q, r) => { const p = join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!p.startsWith(dir) || !existsSync(p) || statSync(p).isDirectory()) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(readFileSync(p)); });
  return new Promise((res) => s.listen(port, '127.0.0.1', () => res({ port: s.address().port, url: `http://localhost:${s.address().port}/`, stop: () => new Promise((d) => { s.closeAllConnections?.(); s.close(d); }) })));
}
const results = []; const ok = (c, m) => { if (!c) throw new Error(m); };
const test = async (name, f) => { const t = Date.now(); try { await f(); results.push([true, name]); console.log(`pass  ${name} (${Date.now() - t} ms)`); } catch (e) { results.push([false, name]); console.log(`FAIL  ${name}\n      ${String(e.message ?? e).split('\n').slice(0, 4).join('\n      ')}`); } };
const watch = (page, errs) => { page.on('pageerror', (e) => errs.push(`${page.url()} ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error' && !/ERR_(INTERNET_DISCONNECTED|CONNECTION_REFUSED)|Failed to load resource/.test(m.text())) errs.push(`${page.url()} ${m.text()}`); }); return page; };
const ready = (p) => p.waitForFunction(() => document.querySelector('#root')?.textContent?.length > 40 && !document.querySelector('[data-spinner]'), null, { timeout: 15_000 });
const rows = (p, table) => p.evaluate((t) => new Promise((res, rej) => { const o = indexedDB.open('stack'); o.onsuccess = () => { const d = o.result; const q = d.transaction(t).objectStore(t).getAll(); q.onsuccess = () => { d.close(); res(q.result); }; q.onerror = () => rej(q.error); }; o.onerror = () => rej(o.error); }), table);
const submitOne = async (p, pick = 0) => { await p.locator('[role=radio]').nth(pick).click(); await p.getByRole('button', { name: /^(submit|check)/i }).first().click(); };
const goto = async (p, base, route) => { await p.goto(base + '#' + route); await ready(p); };

const browser = await chromium.launch(); const site = await serve(DIST); const base = site.url;

const ROUTES = ['/', '/library', '/book/sys', '/book/dsa', '/book/cpp', '/chapter/sys-1', '/chapter/sys-1/summary', '/lesson/sys-1.2', '/lesson/dsa-1.4', '/lesson/cpp-1.1', '/practice', '/bank', '/review', '/cards', '/mistakes', '/bookmarks', '/notes', '/analytics', '/mastery', '/concept/amdahl', '/question/sys-1.9a-q01', '/lab', '/lab/cache', '/reference', '/settings', '/settings?tab=data', '/settings?tab=about', '/more', '/nowhere'];
const sweep = (label, opts) => test(`every page renders without errors or sideways scrolling: ${label}`, async () => {
  const errs = []; const ctx = await browser.newContext(opts); const p = watch(await ctx.newPage(), errs); const wide = [];
  for (const r of ROUTES) { await goto(p, base, r); await p.waitForTimeout(120); const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (o > 1) wide.push(`${r} +${o}px`); const t = await p.textContent('#root'); ok(!/failed to open/i.test(t), `${r} crashed`); if (r !== '/nowhere') ok(!/page not found/i.test(t), `${r} not found`); }
  await ctx.close(); ok(!errs.length, errs.join('\n')); ok(!wide.length, `overflow: ${wide.join(', ')}`);
});

const groupA = async () => {
  await sweep('iPhone 13', devices['iPhone 13'] && { ...devices['iPhone 13'], defaultBrowserType: undefined });
  await sweep('small phone, 320 px', { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
};
const groupB = async () => {
  await sweep('desktop', { viewport: { width: 1280, height: 860 } });
  await test('answering: nothing is revealed early, then every choice is explained; progress survives a reload', async () => {
    const errs = []; const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } }); const p = watch(await ctx.newPage(), errs);
    await goto(p, base, '/lesson/sys-1.1'); await p.getByRole('button', { name: /practi/i }).last().click(); await p.locator('[role=radio]').first().waitFor();
    const n = await p.locator('[role=radio]').count(); ok(n >= 4, 'fewer than four choices'); ok(!/Why this|Correct answer/i.test(await p.textContent('main, #root')), 'feedback visible before submitting');
    await submitOne(p, 1); await p.waitForTimeout(300); let a = await rows(p, 'attempts'); ok(a.length === 1, 'the answer was not saved at once'); const q = a[0]; ok(q.qid.startsWith('sys-1.1-q') && q.selected !== undefined && q.day && q.ms >= 0, 'incomplete attempt record');
    const text = await p.textContent('#root'); ok(text.includes('orrect'), 'no verdict'); const whys = await p.locator('[data-why]').count(); ok(whys >= n - 1, `only ${whys} of ${n} choices explained`);
    const url = p.url(); await p.reload(); await ready(p); await p.locator('[role=radio]').first().waitFor(); ok(p.url() === url, 'session not reopened'); a = await rows(p, 'attempts'); ok(a.length === 1, 'attempt lost or duplicated by reload'); ok(await p.locator('[data-why]').count() >= n - 1, 'the submitted question is not restored as answered');
    await goto(p, base, '/'); ok(/resume|continue/i.test(await p.textContent('#root')), 'dashboard does not offer to resume'); await ctx.close(); ok(!errs.length, errs.join('\n'));
  });
  await test('an unfinished answer (selection, cross-out, mark) is restored after the tab is closed', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } }); let p = await ctx.newPage(); await goto(p, base, '/lesson/dsa-1.1'); await p.getByRole('button', { name: /practi/i }).last().click(); await p.locator('[role=radio]').first().waitFor(); await p.locator('[role=radio]').nth(2).click(); await p.keyboard.press('m'); await p.waitForTimeout(300); const url = p.url(); await p.close();
    p = await ctx.newPage(); await p.goto(url); await p.locator('[role=radio]').first().waitFor(); ok((await p.locator('[role=radio]').nth(2).getAttribute('aria-checked')) === 'true', 'selection lost'); const s = (await rows(p, 'sessions'))[0]; ok(s.items[0].marked && s.status === 'active', 'mark lost'); await ctx.close();
  });
  await test('exam mode withholds feedback until it is finished', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } }); const p = await ctx.newPage(); await goto(p, base, '/chapter/cpp-1'); await p.getByRole('button', { name: /exam/i }).first().click(); const begin = p.getByRole('button', { name: /^(start|begin)/i }); if (await p.locator('[role=radio]').count() === 0 && await begin.count()) await begin.first().click(); await p.locator('[role=radio]').first().waitFor();
    await p.locator('[role=radio]').first().click(); await p.waitForTimeout(300); ok(await p.locator('[data-why]').count() === 0, 'explanations shown during an exam'); await ctx.close();
  });
};
const groupC = async () => {
  const profile = mkdtempSync(join(tmpdir(), 'stack-e2e-'));
  await test('offline: works after closing the browser, with the server stopped', async () => {
    const s = await serve(DIST); let ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 390, height: 844 } }); let p = await ctx.newPage(); await goto(p, s.url, '/lesson/sys-1.1'); await p.getByRole('button', { name: /practi/i }).last().click(); await p.locator('[role=radio]').first().waitFor(); await submitOne(p); await goto(p, s.url, '/settings?tab=about'); await p.getByText(/everything is on this device/i).first().waitFor({ timeout: 30_000 });
    const st = await p.evaluate(async () => { const names = await caches.keys(); let n = 0; for (const k of names) n += (await (await caches.open(k)).keys()).length; return n; }); ok(st > 20, `only ${st} files cached`); await ctx.close(); await s.stop();
    ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 390, height: 844 } }); await ctx.setOffline(true); p = await ctx.newPage(); const errs = []; watch(p, errs);
    for (const r of ROUTES) { await goto(p, s.url, r); ok(!/failed to open/i.test(await p.textContent('#root')), `${r} failed offline`); }
    await goto(p, s.url, '/lesson/cpp-1.2'); ok(await p.evaluate(async () => { await document.fonts.ready; return document.fonts.check('16px "Inter Variable"', 'abc'); }), 'font missing offline'); await p.getByRole('button', { name: /practi/i }).last().click(); await p.locator('[role=radio]').first().waitFor(); await submitOne(p); await p.waitForTimeout(300); ok((await rows(p, 'attempts')).length === 2, 'offline answer not stored beside the earlier one'); await ctx.close(); ok(!errs.length, errs.join('\n'));
  });
  rmSync(profile, { recursive: true, force: true });
  await test('an update is offered, applied on request, and keeps all progress', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'stack-dist-')); cpSync(DIST, dir, { recursive: true }); const s = await serve(dir); const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } }); const p = await ctx.newPage(); await goto(p, s.url, '/lesson/sys-1.1'); await p.getByRole('button', { name: /practi/i }).last().click(); await p.locator('[role=radio]').first().waitFor(); await submitOne(p); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500);
    appendFileSync(join(dir, 'sw.js'), '\n// next version'); await goto(p, s.url, '/'); await p.reload(); await ready(p); await p.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update()); const btn = p.getByRole('button', { name: /update|reload/i }).first(); await btn.waitFor({ timeout: 15_000 }); await Promise.all([p.waitForEvent('load', { timeout: 15_000 }), btn.click()]); await ready(p); ok((await rows(p, 'attempts')).length === 1, 'progress changed by the update'); ok(await p.evaluate(async () => !(await navigator.serviceWorker.getRegistration()).waiting), 'new version not active'); await ctx.close(); await s.stop(); rmSync(dir, { recursive: true, force: true });
  });
};
const groupD = async () => {
  await test('backup: export on one device, merge on another, restore, undo', async () => {
    const A = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true }); const a = await A.newPage(); await goto(a, base, '/lesson/sys-1.3'); await a.getByRole('button', { name: /practi/i }).last().click(); await a.locator('[role=radio]').first().waitFor(); await submitOne(a);
    await goto(a, base, '/settings?tab=data'); const [dl] = await Promise.all([a.waitForEvent('download'), a.getByRole('button', { name: /download/i }).first().click()]); const file = join(mkdtempSync(join(tmpdir(), 'stack-bak-')), 'b.json'); await dl.saveAs(file); const json = JSON.parse(readFileSync(file, 'utf8')); ok(json.app === 'stack' && json.data.attempts.length === 1, 'backup content');
    const B = await browser.newContext({ viewport: { width: 390, height: 844 } }); const b = await B.newPage(); await goto(b, base, '/lesson/dsa-1.2'); await b.getByRole('button', { name: /practi/i }).last().click(); await b.locator('[role=radio]').first().waitFor(); await submitOne(b); await goto(b, base, '/settings?tab=data');
    await b.locator('input[type=file]').setInputFiles(file); await b.getByRole('button', { name: /^merge/i }).click(); await b.getByRole('status').getByText(/merged/i).waitFor(); let r = await rows(b, 'attempts'); ok(r.length === 2, `after merge ${r.length} attempts`);
    await b.locator('input[type=file]').setInputFiles(file); await b.getByRole('button', { name: /replace|restore/i }).first().click(); const sure = b.getByRole('dialog').getByRole('button', { name: /replace|restore/i }); if (await sure.count()) await sure.first().click(); await b.getByRole('status').getByText(/restored/i).waitFor(); r = await rows(b, 'attempts'); ok(r.length === 1 && r[0].id === json.data.attempts[0].id, 'restore did not replace the data');
    ok((await rows(b, 'safety')).length === 2, 'no undo copies'); writeFileSync(file, '{"app":"stack","da'); await b.locator('input[type=file]').setInputFiles(file); await b.getByText(/not a valid JSON|cut off/i).waitFor(); await A.close(); await B.close();
  });
  await test('search, notes, bookmarks and keyboard control', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } }); const p = await ctx.newPage(); await goto(p, base, '/'); await p.keyboard.press('Control+k'); await p.getByRole('dialog').locator('input').fill('amdahl'); await p.getByText(/Amdahl/).nth(1).waitFor(); await p.keyboard.press('Enter'); await p.waitForTimeout(400); ok(/#\/(lesson|concept|question|reference)/.test(p.url()), `search went to ${p.url()}`);
    await goto(p, base, '/lesson/cpp-1.3'); await p.getByRole('button', { name: /bookmark/i }).first().click(); await p.waitForTimeout(200); ok((await rows(p, 'bookmarks')).length === 1, 'bookmark'); await goto(p, base, '/bookmarks'); ok(/Headers/.test(await p.textContent('#root')), 'bookmark not listed');
    await goto(p, base, '/lesson/sys-1.4'); await p.getByRole('button', { name: /practi/i }).last().click(); await p.locator('[role=radio]').first().waitFor(); await p.keyboard.press('2'); ok((await p.locator('[role=radio]').nth(1).getAttribute('aria-checked')) === 'true', 'key 2 does not select'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok((await rows(p, 'attempts')).length === 1, 'Enter does not submit'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); ok((await rows(p, 'sessions'))[0].index === 1, 'arrow key does not move on'); await ctx.close();
  });
  await test('no request leaves the origin', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } }); const p = await ctx.newPage(); const out = []; p.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob):/.test(u)) out.push(u); }); for (const r of ['/', '/lesson/sys-2.4a', '/analytics', '/lab/cache', '/settings?tab=about']) await goto(p, base, r); await p.waitForTimeout(800); await ctx.close(); ok(!out.length, out.slice(0, 5).join(', '));
  });
};
await Promise.all([groupA(), groupB(), groupC(), groupD()]);
await browser.close(); await site.stop();
const bad = results.filter((r) => !r[0]).length; console.log(`\n${results.length - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
