/* 位置の計算と、画素の読み方。画面を使わないので Node でそのまま試験できる */
export const EARTH = 40075016.686;
export const tileXY = (lon, lat, z) => {
  const n = 2 ** z, r = lat * Math.PI / 180;
  return [(lon + 180) / 360 * n, (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n];
};
/** ズーム z の1画素が地上で何mか（緯度 lat） */
export const metersPerPixel = (lat, z) => EARTH * Math.cos(lat * Math.PI / 180) / 2 ** z / 256;

/** 表示範囲。x,y は北西の角からの km（東・南が正） */
export function makeArea(school, a) {
  const Z = 14, mpp = metersPerPixel(school.lat, Z), [tx, ty] = tileXY(school.lon, school.lat, Z);
  const half = a.sizeKm / 2, k = 1000 / mpp; // 1 km = k 画素（ズーム14）
  const left = tx * 256 + (a.offsetKm.east - half) * k, top = ty * 256 - (a.offsetKm.north + half) * k;
  return {
    N: a.sizeKm, mpp, school: { x: half - a.offsetKm.east, y: half + a.offsetKm.north },
    /** km → ズーム z の画素座標 */
    px: (x, y, z = Z) => { const s = 2 ** (z - Z); return [(left + x * k) * s, (top + y * k) * s]; },
    /** ズーム z で必要なタイルの範囲（km の四角形） */
    tiles(z, x0 = 0, y0 = 0, x1 = a.sizeKm, y1 = a.sizeKm) {
      const [l, t] = this.px(x0, y0, z), [r, b] = this.px(x1, y1, z), o = [];
      for (let j = Math.floor(t / 256); j <= Math.floor((b - 1e-6) / 256); j++)
        for (let i = Math.floor(l / 256); i <= Math.floor((r - 1e-6) / 256); i++) o.push([z, i, j]);
      return o;
    }
  };
}
/** 1校の画面で使うタイルの一覧。[層, z, x, y]。組み立て（内蔵）と試験で使う */
export function neededTiles(area, src) {
  const N = area.N, P = area.school, m = area.mpp * .0015, h = src.photo.nearKm / 2, c = v => Math.min(N, Math.max(0, v)), o = new Map();
  const add = (k, z, b) => { for (const t of area.tiles(z, ...b)) o.set([k, ...t].join('/'), [k, ...t]); };
  add('dem', src.dem.z, [-m, -m, N + m, N + m]); add('photo', src.photo.z, [0, 0, N, N]); add('photo', src.photo.zNear, [c(P.x - h), c(P.y - h), c(P.x + h), c(P.y + h)]);
  for (const k in src) {
    if (k === 'dem' || k === 'photo' || src[k].kind === 'base') continue;
    if (src[k].kind !== 'land') add(k, src[k].z, [P.x - .5, P.y - .5, P.x + .5, P.y + .5]);
    add(k, src[k].zShow || src[k].z, [0, 0, N, N]);
  }
  return [...o.values()];
}
/** 地理院 標高タイル。欠測は NaN（0 m にしない） */
export function demValue(r, g, b, a = 255) {
  const n = r * 65536 + g * 256 + b;
  if (a === 0 || n === 8388608) return NaN;
  return (n > 8388608 ? n - 16777216 : n) / 100;
}
/** 浸水深の配信図の色。公式の凡例画像（shinsui_legend3.png：洪水・高潮・津波、naisui_legend.png：雨水の浸水）の画素で確認した値だけ。[下限, 上限, 色, 名前] */
export const DEPTH = [
  [0, .3, [255, 255, 179], '0.3 m未満'], [0, .5, [247, 245, 169], '0.5 m未満'], [.5, 1, [248, 225, 166], '0.5〜1 m'],
  [.5, 3, [255, 216, 192], '0.5〜3 m'], [3, 5, [255, 183, 183], '3〜5 m'], [5, 10, [255, 145, 145], '5〜10 m'],
  [10, 20, [242, 133, 201], '10〜20 m'], [20, 99, [220, 122, 220], '20 m以上']
].map(([lo, hi, rgb, name], id) => ({ lo, hi, rgb, name, id }));
/** 雨水の浸水だけは、公式の凡例の下の2段が 0.1 m から始まる（0.1 m 未満は色がつかない） */
export const DEPTH_INLAND = DEPTH.map(c => c.lo === 0 ? { ...c, lo: .1, name: `0.1〜${c.hi} m` } : c);
/** 図ごとの凡例。src は sources.json の1層。凡例を確かめていない層は null（色があることだけ分かる） */
export const legendFor = src => src.kind === 'zone' ? src.zones ??= src.colors.map((rgb, i) => ({ rgb, name: src.name + (i ? '（特別警戒区域）' : '（警戒区域）'), hi: i })) : src.legend !== 'confirmed' ? null : src.low ? DEPTH_INLAND : DEPTH;
/** 1画素を読む。返り値：null=色なし ／ {hold:true}=凡例と一致しない色、すきとおった色 ／ 区分 */
export function depthClass(r, g, b, a, legend = DEPTH) {
  if (a === 0) return null;
  if (a < 255) return { hold: true, rgb: [r, g, b] };
  return legend && legend.find(c => c.rgb[0] === r && c.rgb[1] === g && c.rgb[2] === b) || { hold: true, rgb: [r, g, b] };
}
/**
 * 学校の位置（1画素）と半径 500 m を読む。
 * px(i,j) は [r,g,b,a]、図の画像が無い所は 'absent'、取得に失敗した所は 'fail' を返す
 */
export function survey(px, cx, cy, mpp, legend = DEPTH, radius = 500) {
  const at = (i, j) => { const p = px(i, j); return typeof p === 'string' ? p : depthClass(...p, legend); };
  const X = Math.floor(cx), Y = Math.floor(cy), R = radius / mpp, o = { total: 0, colored: 0, unknown: 0, absent: 0, fail: 0, max: null };
  for (let j = Math.floor(cy - R); j <= cy + R; j++) for (let i = Math.floor(cx - R); i <= cx + R; i++) {
    if (Math.hypot(i + .5 - cx, j + .5 - cy) > R) continue;
    o.total++;
    const c = at(i, j);
    if (c === 'absent' || c === 'fail') { o[c]++; continue; }
    if (!c) continue;
    o.colored++;
    if (c.hold) o.unknown++; else if (!o.max || c.hi > o.max.hi) o.max = c;
  }
  const c = at(X, Y); o.point = c; o.pointState = typeof c === 'string' ? c : 'ok';
  const key = q => typeof q === 'string' ? q : !q ? '-' : q.hold ? '?' + q.rgb : q.name;
  let edge = false;
  if (o.pointState === 'ok') for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = at(X + i, Y + j); if (typeof n !== 'string' && key(n) !== key(c)) edge = true; }
  o.read = o.pointState !== 'ok' ? '判定保留' : c && c.hold ? '判定保留' : edge ? '境界' : c ? '着色あり' : '着色なし';
  return o;
}
/** 標高の色分け。[この高さ未満, 色]。どの学校でも同じ */
export const ELEV = [[5, [62, 88, 158]], [10, [72, 128, 188]], [14, [92, 168, 196]], [16, [120, 198, 176]], [18, [160, 218, 150]], [20, [206, 232, 136]], [25, [246, 232, 130]], [30, [246, 204, 110]], [50, [232, 166, 88]], [100, [200, 126, 74]], [200, [156, 90, 62]], [1e9, [112, 66, 52]]];
export const elevClass = h => ELEV.findIndex(c => h < c[0]);
export const elevName = i => i === 0 ? `${ELEV[0][0]} m未満` : i === ELEV.length - 1 ? `${ELEV[i - 1][0]} m以上` : `${ELEV[i - 1][0]}〜${ELEV[i][0]} m`;
/**
 * 治水地形分類図の色。地図は凡例の色に陰影を重ねてあり、画素の明るさは変わるが、赤−緑・緑−青の差は変わらない。
 * その差で読む。値は配信画像で測り、公式凡例と見くらべて確かめた。しま模様の区分（旧河道、盛土地など）は読まない
 */
export const LAND = [['山地', [255, 229, 178], 26, 51], ['段丘面', [255, 204, 102], 51, 102], ['崖（段丘崖）', [148, 102, 171], 46, -69], ['山麓堆積地形', [203, 169, 102], 34, 67], ['氾濫平野', [229, 255, 216], -26, 39], ['後背湿地', [121, 206, 188], -85, 18], ['微高地（自然堤防）', [255, 255, 102], 0, 153], ['川・水面', [182, 225, 247], -43, -22]]
  .map(([name, rgb, a, b]) => ({ name, rgb, a, b }));
export const landColor = (r, g, b) => LAND.find(c => Math.abs(r - g - c.a) <= 4 && Math.abs(g - b - c.b) <= 4) || null;
/** まわり 11×11 画素の8割以上が同じ区分のときだけ答える。境目、線、模様の所は null（推定しない） */
export function landClass(px, i, j) {
  const n = new Map(); let t = 0;
  for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const p = px(i + x, j + y); if (typeof p === 'string') return p; t++; const c = landColor(...p); if (c) n.set(c, (n.get(c) || 0) + 1); }
  for (const [c, v] of n) if (v / t >= .8) return c;
  return null;
}
/** 断面図の目もり。full＝いちばん高い所まで全部見せる。そうでなければ低い所が読めるよう、いちばん低い所から 30 m 分を見せ、学校（here）がそれより高いときは、学校が入る高さまで広げる */
export const sectionRange = (hs, here, full) => { const v = hs.filter(Number.isFinite); if (!v.length) return null; const lo = Math.floor(Math.min(...v) / 5) * 5, hi = Math.max(lo + 30, Number.isFinite(here) ? Math.ceil((here + 5) / 10) * 10 : 0, full ? Math.ceil((Math.max(...v) + 1) / 10) * 10 : 0); return { lo, hi, cut: Math.max(...v) > hi }; };
/** 断面に書いてよい川の印だけを返す。学校と同じ緯度で測った記録（出典、読んだ日、許す差）がそろわないもの、緯度がちがうものは出さない */
export const riverMarks = (list, lat) => (list || []).filter(m => m && m.name && m.source && m.read && m.toleranceM > 0 && Number.isFinite(m.west) && Number.isFinite(m.east) && m.west < m.east && Math.abs(m.lat - lat) < 1e-6);
/** きりのよい長さ（km）。max 以下でいちばん長いもの */
export const niceKm = max => [5, 2, 1, .5, .2, .1, .05].find(v => v <= max) || .02;
