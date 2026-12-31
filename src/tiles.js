/* タイルの取得。ok=読めた／absent=配信元に画像がない(404)／fail=通信などの失敗 を必ず区別する */
/* 配信元ごとに同時10本まで。写真と洪水は配信元がちがうので並んで進む */
const HOSTS = {};
const enqueue = (url, job) => { const h = HOSTS[new URL(url).host] ??= { q: [], busy: 0 }; h.q.push(job); pump(h); };
const pump = h => { while (h.busy < 10 && h.q.length) { h.busy++; h.q.shift()().finally(() => { h.busy--; pump(h); }); } };
const memo = new Map();
export const tileUrl = (layer, z, x, y) => { const s = CFG.sources[layer]; return s.url.replace('{z}', z).replace('{x}', x).replace('{y}', s.tms ? 2 ** z - 1 - y : y); };
/* HTML に内蔵したタイル。t['層/z/x/y'] = base64、0 = 配信元に画像がない。アドレスに ?net を付けると使わない */
const EMB = (() => { const e = document.getElementById('tiles'); return e && e.textContent.trim() ? JSON.parse(e.textContent) : null; })(), NET = new URLSearchParams(location.search).has('net');
const BMP = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
async function inner(b64) {
  if (b64 === 0) return { state: 'absent' };
  const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i);
  return { state: 'ok', img: await createImageBitmap(new Blob([u]), BMP) };
}
export function tile(layer, z, x, y) {
  const url = tileUrl(layer, z, x, y);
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
/** 航空写真の中の、写真がない所（真っ黒にぬってある。海など）を、灰色のななめ線にかえる。16画素の区画が全部ほぼ0のときだけ。影とまちがえないよう、まず荒く見てから細かく確かめる */
const chk = document.createElement('canvas'); chk.width = chk.height = 16; const chx = chk.getContext('2d', { willReadFrequently: true });
function noPhoto(img, x, X, Y) {
  chx.drawImage(img, 0, 0, 16, 16); const s = chx.getImageData(0, 0, 16, 16).data, q = []; for (let i = 0; i < 256; i++) if (s[i * 4] < 5 && s[i * 4 + 1] < 5 && s[i * 4 + 2] < 5) q.push(i); if (!q.length) return 0;
  const d = pixels(img); let n = 0; for (const i of q) { const a = i % 16 * 16, b = (i >> 4) * 16; let dark = true; for (let v = b; v < b + 16 && dark; v++) for (let u = a; u < a + 16; u++) { const k = (v * 256 + u) * 4; if (d[k] > 6 || d[k + 1] > 6 || d[k + 2] > 6) { dark = false; break; } } if (dark) { hatch(x, X + a, Y + b, 16, 16); n++; } } return n;
}
/** km の四角形にタイルを並べた1枚の絵。取得できない所は灰色のななめ線 */
export async function mosaic(layer, area, z, box, tick, smooth, onPart) {
  const [l, t] = area.px(box[0], box[1], z), [r, b] = area.px(box[2], box[3], z), c = document.createElement('canvas');
  c.width = Math.round(r - l); c.height = Math.round(b - t); const x = c.getContext('2d'); x.imageSmoothingEnabled = smooth; const base = layer === 'photo' || CFG.sources[layer].kind === 'base', st = new Map(); let blank = 0; if (base) { x.fillStyle = '#d3dcd6'; x.fillRect(0, 0, c.width, c.height); }
  onPart?.(c); const L = Math.round(l), T = Math.round(t), list = area.tiles(z, ...box);
  const got = await Promise.all(list.map(async ([, i, j]) => {
    const g = await tile(layer, z, i, j), X = i * 256 - L, Y = j * 256 - T;
    if (g.state === 'ok') { x.drawImage(g.img, X, Y, 256, 256); if (layer === 'photo') blank += noPhoto(g.img, x, X, Y); } else if (g.state === 'fail' || base) hatch(x, X, Y, 256, 256);
    st.set(i + '_' + j, g.state); tick(); onPart?.(c); return g;
  }));
  const n = tally(got); // 全部とどいたら、もとの画像は手放す（端末のメモリを節約）
  if (!n.fail) list.forEach(([, i, j], k) => { memo.delete(tileUrl(layer, z, i, j)); got[k].img?.close(); });
  /** 画素（ズーム z の世界座標）を読む。[r,g,b,a]／'absent'／'fail' */
  const px = (i, j) => { const s = st.get((i >> 8) + '_' + (j >> 8)); return s !== 'ok' ? s || 'fail' : [...x.getImageData(i - L, j - T, 1, 1).data]; };
  return { canvas: c, n, px, z, blank, at: (kx, ky) => px(...area.px(kx, ky, z).map(Math.floor)) };
}
