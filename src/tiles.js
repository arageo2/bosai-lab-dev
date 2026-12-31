/* タイルの取得。ok=読めた／absent=配信元に画像がない(404)／fail=通信などの失敗 を必ず区別する */
/* 配信元ごとに同時10本まで。写真と洪水は配信元がちがうので並んで進む */
const HOSTS = {};
const enqueue = (url, job) => { const h = HOSTS[new URL(url).host] ??= { q: [], busy: 0 }; h.q.push(job); pump(h); };
const pump = h => { while (h.busy < 10 && h.q.length) { h.busy++; h.q.shift()().finally(() => { h.busy--; pump(h); }); } };
const memo = new Map();
/* HTML に内蔵したタイル。t['層/z/x/y'] = base64、0 = 配信元に画像がない。アドレスに ?net を付けると使わない */
const EMB = (() => { const e = document.getElementById('tiles'); return e && e.textContent.trim() ? JSON.parse(e.textContent) : null; })(), NET = new URLSearchParams(location.search).has('net');
const BMP = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
async function inner(b64) {
  if (b64 === 0) return { state: 'absent' };
  const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i);
  return { state: 'ok', img: await createImageBitmap(new Blob([u]), BMP) };
}
export function tile(layer, z, x, y) {
  const url = CFG.sources[layer].url.replace('{z}', z).replace('{x}', x).replace('{y}', y);
  if (memo.has(url)) return memo.get(url);
  const key = `${layer}/${z}/${x}/${y}`; if (EMB && !NET && key in EMB.t) { const p = inner(EMB.t[key]).catch(e => ({ state: 'fail', why: String(e.message || e) })); memo.set(url, p); return p; }
  const p = new Promise(done => {
    enqueue(url, async () => {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
      try {
        const r = await fetch(url, { mode: 'cors', credentials: 'omit', signal: c.signal });
        if (r.status === 404) return done({ state: 'absent' });
        if (!r.ok) throw Error(r.status);
        done({ state: 'ok', img: await createImageBitmap(await r.blob(), BMP) });
      } catch (e) { memo.delete(url); done({ state: 'fail', why: String(e.message || e) }); }
      finally { clearTimeout(t); }
    });
  });
  memo.set(url, p); return p;
}
export function pixels(img) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, 256, 256);
  return x.getImageData(0, 0, 256, 256).data;
}
export const tally = a => a.reduce((o, t) => (o[t.state]++, o), { ok: 0, absent: 0, fail: 0 });
/** 画素を読む入れ物。px(i,j) は [r,g,b,a]／'absent'／'fail' */
export async function raster(layer, z, list, tick = () => {}) {
  const m = new Map();
  const got = await Promise.all(list.map(async ([, x, y]) => { const t = await tile(layer, z, x, y); m.set(x + '_' + y, t.state === 'ok' ? pixels(t.img) : t.state); tick(); return t; }));
  return { n: tally(got), px(i, j) { const d = m.get((i >> 8) + '_' + (j >> 8)); if (!d || typeof d === 'string') return d || 'fail'; const k = ((j & 255) * 256 + (i & 255)) * 4; return [d[k], d[k + 1], d[k + 2], d[k + 3]]; } };
}
const hatch = (c, x, y, w, h) => {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#cfd5d1'; c.fillRect(x, y, w, h); c.strokeStyle = '#7f8a84'; c.lineWidth = 4;
  for (let i = -h; i < w; i += 20) { c.beginPath(); c.moveTo(x + i, y + h); c.lineTo(x + i + h, y); c.stroke(); } c.restore();
};
/** km の四角形にタイルを並べた1枚の絵。取得できない所は灰色のななめ線 */
export async function mosaic(layer, area, z, box, tick, smooth, onPart) {
  const [l, t] = area.px(box[0], box[1], z), [r, b] = area.px(box[2], box[3], z), c = document.createElement('canvas');
  c.width = Math.round(r - l); c.height = Math.round(b - t); const x = c.getContext('2d'); x.imageSmoothingEnabled = smooth;
  onPart?.(c); const L = Math.round(l), T = Math.round(t), list = area.tiles(z, ...box);
  const got = await Promise.all(list.map(async ([, i, j]) => {
    const g = await tile(layer, z, i, j), X = i * 256 - L, Y = j * 256 - T;
    if (g.state === 'ok') x.drawImage(g.img, X, Y, 256, 256); else if (g.state === 'fail' || layer === 'photo') hatch(x, X, Y, 256, 256);
    tick(); onPart?.(c); return g;
  }));
  return { canvas: c, n: tally(got) };
}
