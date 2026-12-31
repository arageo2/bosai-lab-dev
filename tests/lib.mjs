import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
export const file = fileURLToPath(new URL('../dist/dev/BosaiLab_S7-1_dev.html', import.meta.url));
/** file:// で直接ひらく（先生の端末と同じ開き方） */
export async function open({ w = 1366, h = 768, route, flat, net, wait = true, dpr = 2, browser, school = 'atsugi-seinan', before, html = file } = {}) {
  const own = !browser; browser ??= await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, reducedMotion: 'reduce' }), page = await ctx.newPage(), log = [];
  page.on('pageerror', e => log.push('pageerror ' + e.message)); page.on('console', m => m.type() === 'error' && log.push(m.text().slice(0, 160)));
  if (route) await route(page);
  await page.goto('file://' + html + ('?' + [flat && 'flat', net && 'net'].filter(Boolean).join('&'))); if (wait) await page.waitForSelector('html[data-ready]', { timeout: 90000 });
  if (wait && school) { await before?.(page); await page.click(`[data-s=${school}]`); await page.waitForTimeout(300); await page.waitForSelector('html[data-ready]', { timeout: 90000 }); }
  return { page, log, browser, close: () => own ? browser.close() : ctx.close() };
}
export async function step(p, a) {
  if (/^(all|sch|riv|top)$/.test(a)) await p.click(`[data-w=${a}]`); else if (/^(haz|names|fold|home|open|retry)$/.test(a)) await p.click(`[data-a=${a}]`);
  else if (a.startsWith('cam:')) await p.evaluate(s => { const [th, ph, d, x, y] = s.split(':').map(Number); Object.assign(BL.cam, { th, ph, d, x, y }); dispatchEvent(new Event('resize')); document.querySelector('#gl').dispatchEvent(new WheelEvent('wheel', { deltaY: 0 })); }, a.slice(4));
  await p.waitForTimeout(500);
}
