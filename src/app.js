/* ===== 画面。3校、4つの画面、予想から始める、地点を選ぶ ===== */
const $ = i => document.getElementById(i), mix = (a, b, t) => a + (b - a) * t, cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = t => (t = cl(t), t * t * (3 - 2 * t));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const DEV = CFG.release === 'dev', KARI = DEV ? '<span class="kari">仮</span>' : '', SRC = CFG.sources, cv = $('gl'), fl = $('fl'), app = $('app');
/* 学校ごとの入れ物。地図、標高、読取り、立体をまとめて持つ。C＝いま見ている学校、O＝くらべる相手 */
const half = SRC.photo.nearKm / 2, places = new Map();
function place(id) {
  if (places.has(id)) return places.get(id); const sch = CFG.schools.find(s => s.id === id), A = makeArea(sch, sch.area), N = A.N, P = A.school, ovC = document.createElement('canvas'); ovC.width = ovC.height = 1800;
  const c = { sch, A, N, P, short: sch.name.replace(/^神奈川県立|高等学校$/g, ''), near: [cl(P.x - half, 0, N), cl(P.y - half, 0, N), cl(P.x + half, 0, N), cl(P.y + half, 0, N)], ovC, L: {}, n: {}, res: {}, t: {}, ele: NaN, dem: null, HG: null, nearC: null, g: null, busy: null, holes: 0, sea: false };
  places.set(id, c); return c;
}
let C = place(CFG.schools[0].id), O = null; const shown = () => S.v === 'cmp' && O ? [C, O] : [C], me = () => S.pt || C.P;
/* 書いた文と見た地図は学校ごとに分ける。選んだ地点の分は、終わると消す */
const notes = {}, nt = () => notes[S.pt || S.pick ? 'pt' : C.sch.id] ??= { txt: '', lim: '', used: [], saved: true };
const S = { v: 'home', base: 'photo', era: 0, ov: { flood: .72 }, hz: 'flood', mag: 5, names: true, fold: false, view: 'all', probe: null, hint: 0, veil: false, start: false, pick: false, pt: null,
  get used() { return nt().used; }, get txt() { return nt().txt; }, set txt(v) { nt().txt = v; }, get lim() { return nt().lim; }, set lim(v) { nt().lim = v; }, get n() { return C.n; }, get res() { return C.res; }, get ele() { return C.ele; }, get t() { return C.t; }, get holes() { return C.holes; } };
const at = k => {
  if (k === 'cmp') return { th: .42, ph: 1, d: 4.2, x: C.P.x, y: C.P.y }; const v = C.sch.area.views[k], o = v.offsetKm || { east: 0, north: 0 }, w = k === 'all' || k === 'top', p = k === 'sch' ? me() : C.P;
  return { th: v.th, ph: v.ph, d: v.d, x: w ? C.N / 2 : p.x + o.east, y: w ? C.N / 2 : p.y - o.north };
};
const cam = at('all'), FULL = [0, 0, C.N, C.N];
let R = null, noGL = new URLSearchParams(location.search).has('flat'); const flatNow = () => noGL || shown().some(c => c.dem && !c.dem.n.ok);
const lonlat = (c, lon, lat) => { const [i, j] = tileXY(lon, lat, 14), [l, t] = c.A.px(0, 0), k = 1000 / c.A.mpp; return [(i * 256 - l) / k, (j * 256 - t) / k]; };

/* ----- 標高 ----- */
/** 標高の表 { l, t, w, h, d, f }。f＝読みこみに失敗した画素。欠測（海など）は NaN のまま持ち、0 m と区別する */
function heights(c) {
  const [a, b] = c.A.px(0, 0), [e, g] = c.A.px(c.N, c.N), l = Math.floor(a) - 1, t = Math.floor(b) - 1, w = Math.ceil(e) + 2 - l, h = Math.ceil(g) + 2 - t, d = new Float32Array(w * h), f = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = c.dem.px(l + i, t + j), k = j * w + i; d[k] = typeof p === 'string' ? NaN : demValue(...p); if (p === 'fail') f[k] = 1; } c.HG = { l, t, w, h, d, f };
}
const cellOf = (c, x, y) => { let [a, b] = c.A.px(cl(x, 0, c.N), cl(y, 0, c.N)); a -= .5 + c.HG.l; b -= .5 + c.HG.t; const i = Math.floor(a), j = Math.floor(b); return [j * c.HG.w + i, a - i, b - j]; };
function H(x, y, c = C) { // なめらかに読む（立体用）。欠測は NaN
  if (!c.HG) return 0; const [k, u, v] = cellOf(c, x, y), { w, d } = c.HG; return mix(mix(d[k], d[k + 1], u), mix(d[k + w], d[k + w + 1], u), v);
}
/** 標高のデータがない所（海など）。読みこみに失敗した所は含めない */
const isSea = (x, y, c = C) => { if (!c.HG || Number.isFinite(H(x, y, c))) return false; const [k] = cellOf(c, x, y), { w, f } = c.HG; return !(f[k] || f[k + 1] || f[k + w] || f[k + w + 1]); };
const h0 = (x, y, c = C) => { const h = H(x, y, c); return Number.isFinite(h) ? h : 0; }, SEA = [176, 205, 220], LOST = [207, 213, 209];
function elevCanvas(c) {
  const n = 1400, e = document.createElement('canvas'); e.width = e.height = n; const x = e.getContext('2d'), im = x.createImageData(n, n), D = im.data, seen = new Set();
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) { const X = (i + .5) / n * c.N, Z = (j + .5) / n * c.N, h = H(X, Z, c); let q; if (Number.isFinite(h)) { const m = elevClass(h); seen.add(m); q = ELEV[m][1]; } else if (isSea(X, Z, c)) { seen.add(-1); q = SEA; } else { seen.add(-2); q = LOST; } D[k] = q[0]; D[k + 1] = q[1]; D[k + 2] = q[2]; D[k + 3] = 255; }
  x.putImageData(im, 0, 0); return { st: 'ok', c: e, seen };
}

/* ----- 地図の層。使うときに読みこむ ----- */
const SL = ['slide1', 'slide2', 'slide3'], BN = { photo: '航空写真', now: '今の地図', elev: '標高の色', old: '昔の地図' };
const ON = { land: '土地の成り立ち', flood: '川の洪水', slide: '土砂災害', inland: '雨水の浸水', surge: '高潮', tsunami: '津波' }, ORDER = ['land', 'inland', 'surge', 'tsunami', 'slide', 'flood'];
const ERAS = [...['old0', 'old1', 'old2', 'old3'].map(k => [k, SRC[k].years]), ['pale', '今']];
const baseKey = () => S.base === 'old' ? ERAS[S.era][0] : S.base === 'now' ? 'pale' : S.base, isOld = () => S.base === 'old' && S.era < 4;
const usable = o => o && (o.st === 'ok' || o.st === 'part');
function need(k, tick = () => {}, c = C) {
  const L = c.L; if (L[k] && L[k].st !== 'fail') return L[k].p; const o = L[k] = { st: 'load', c: null, seen: new Set(), odd: 0 }, keys = k === 'slide' ? SL : [k], base = !(k in ON);
  let t = 0; const part = q => { if (keys.length > 1) return; o.c = q; if (!t) t = setTimeout(() => { t = 0; tex(); draw(); }, 300); };
  return o.p = Promise.all(keys.map(q => mosaic(q, c.A, SRC[q].zShow || SRC[q].z, FULL, tick, base, part))).then(r => {
    o.m = r; o.c = r[0].canvas; if (r.length > 1) { const a = o.c, m = o.c = document.createElement('canvas'); m.width = a.width; m.height = a.height; r.forEach(q => m.getContext('2d').drawImage(q.canvas, 0, 0)); }
    const n = c.n[k] = r.reduce((s, q) => ({ ok: s.ok + q.n.ok, absent: s.absent + q.n.absent, fail: s.fail + q.n.fail }), { ok: 0, absent: 0, fail: 0 }); o.st = n.fail ? n.ok ? 'part' : 'fail' : n.ok ? 'ok' : 'none';
    if (!base) legendOf(k, o); prune(); note(); tex(); all();
  });
}
/** 表示中のどの学校にも図がない層は、重ねない */
const noMap = k => shown().every(c => c.L[k]?.st === 'none'), prune = () => { for (const k in S.ov) if (noMap(k)) delete S.ov[k]; };
/** 表示中の図にある色だけを凡例に出す。土砂災害は、ふちのにじみを別の種類と取りちがえないよう、図ごとに、すきとおっていない画素だけを数える */
function legendOf(k, o) {
  const seen = new Map();
  o.m.forEach((m, a) => {
    const d = m.canvas.getContext('2d').getImageData(0, 0, m.canvas.width, m.canvas.height).data, cache = new Map(), zone = k === 'slide' ? zones(SL[a]) : null;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3] || zone && d[i + 3] < 255) continue; const key = d[i] << 16 | d[i + 1] << 8 | d[i + 2]; let c = cache.get(key);
      if (c === undefined) { c = k === 'land' ? landColor(d[i], d[i + 1], d[i + 2]) : zone ? zone.find(z => z.rgb.every((v, n) => v === d[i + n])) || null : depthClass(d[i], d[i + 1], d[i + 2], 255); cache.set(key, c); }
      if (!c) continue; if (c.hold) o.odd++; else seen.set(c, (seen.get(c) || 0) + 1);
    }
  });
  o.seen = new Set([...seen].filter(([, n]) => n > (k === 'land' ? 400 : 0)).map(([c]) => c)); if (o.m.some(q => q.n.fail)) o.odd = 0;
}
const zoneMemo = {}, zones = q => zoneMemo[q] ??= SRC[q].colors.map((rgb, i) => ({ rgb, name: SRC[q].name + (i ? '（特別警戒区域）' : '（警戒区域）') }));
/** 見た地図の記録。実際に画面に出た地図だけを入れる */
function note() {
  if (S.v === 'home' || S.pick) return; const add = t => { if (!S.used.includes(t)) S.used.push(t); }, b = baseKey(), L = C.L;
  if (b === 'elev' ? L.elev : usable(L[b])) add(S.base === 'old' ? S.era < 4 ? `昔の地図（${ERAS[S.era][1]}）` : BN.now : BN[S.base]);
  for (const k of ORDER) if (S.ov[k] && usable(L[k])) add(ON[k]); if (S.v === 'cmp' && O?.HG) add(`${O.short}とくらべた`);
}
function want() { prune(); for (const c of shown()) { const b = baseKey(); if (b === 'elev') { if (c.HG) c.L.elev ??= elevCanvas(c); } else need(b, undefined, c); for (const k in S.ov) need(k, undefined, c); } note(); }
/** 入口と、地点を選んでいる間は、災害の色を出さない */
const ovOn = k => S.ov[k] && S.v !== 'home' && !S.pick;
function tex() {
  for (const c of shown()) {
    const x = c.ovC.getContext('2d'); x.clearRect(0, 0, 1800, 1800); x.imageSmoothingEnabled = false;
    for (const k of ORDER) if (ovOn(k) && c.L[k]?.c && c.L[k].st !== 'none') { x.globalAlpha = S.ov[k]; x.drawImage(c.L[k].c, 0, 0, 1800, 1800); } x.globalAlpha = 1;
    const g = c.g; if (!g) continue; const b = c.L[baseKey()]?.c; if (b) g.setTex('map', b); g.setTex('hazMap', c.ovC, true); g.U.hazA.value = 1;
    if (c.nearC) g.setTex('nearMap', c.nearC); g.U.nearOn.value = c.nearC && S.base === 'photo' ? 1 : 0;
  }
}

/* ----- 災害リスク一覧と問い ----- */
const water = { flood: '川の洪水', inland: '雨水の浸水', tsunami: '津波', surge: '高潮' }, R_ELEV = ['base', 'elev', '標高の色'], R_OLD = ['base', 'old', '昔の地図'], R_LAND = ['ov', 'land', '土地の成り立ち'], R_NOW = ['base', 'now', '今の地図'];
const Q = {
  flood: { w: '川から離れているのに、なぜ浸水が想定される？', h: ['昔の地図で、川はどこを流れていた？', '標高の色で、学校と川の岸をくらべると？'], r: [R_ELEV, R_OLD, R_LAND], src: '洪水浸水想定区域（想定最大規模）' },
  slide: { w: '区域の色は、どんな地形のところに集まっている？', h: ['山と平地の境目を、近くで見てみよう。', '斜面の下には何がある？'], r: [R_ELEV, ['base', 'photo', '航空写真']], src: '土砂災害警戒区域（国土数値情報 令和7年度をもとに国土地理院が加工）' },
  inland: { w: 'データがないとき、何を手がかりにする？', h: ['まわりより低い所をさがしてみよう。', '市町村のハザードマップにはあるかもしれない。'], r: [R_ELEV, R_LAND], src: '内水（雨水出水）浸水想定区域' },
  tsunami: { w: '「データなし」と「危険がない」は、何がちがう？', h: ['この地図は、どこの海岸を調べたもの？', '修学旅行先の学校でも調べてみよう。'], r: [R_NOW], src: '津波浸水想定' },
  surge: { w: '「データなし」と「危険がない」は、何がちがう？', h: ['この地図は、どこの海岸を調べたもの？', '修学旅行先の学校でも調べてみよう。'], r: [R_NOW], src: '高潮浸水想定区域' },
  shake: { w: '台地と低地で、ゆれやすさがちがうのはなぜ？', h: ['公式サイトで、ゆれやすい所はどんな土地？', '昔、川や湿地だった所をさがしてみよう。'], r: [R_LAND, R_OLD], src: 'J-SHIS（公式サイトで見る）' }
};
/** 学校の様子に合わせて問いを変える（S3設計書 第1稿 第3章） */
function ask() {
  const q = Q[S.hz], k = S.hz, o = C.res[k]; if (S.veil) return { ...q, w: 'どんな災害が、どこで起こりそう？', h: ['水は、どこに集まりそう？', '急な斜面の下はどこ？'], r: [R_ELEV, R_OLD] };
  if (S.pt) return { ...q, w: '地図の色は、土地のどんな特徴と重なっている？' };
  if (k === 'flood' && o && o.pointState === 'ok' && !o.point) return { ...q, w: '近くの色がある場所と、土地の何がちがう？', h: ['標高の色で、学校と色のある所をくらべると？', '昔の地図で、色のある所は何に使われていた？'] };
  if ((k === 'tsunami' || k === 'surge') && o && o.pointState === 'ok') return { ...q, w: '海からの水は、どんな土地まで来ると想定されている？', h: ['標高の色で、海岸から順に見てみよう。', '川ぞいでは、色はどこまでのびている？'], r: [R_ELEV, R_OLD] };
  return q;
}
const getState = o => o.pointState === 'fail' ? '失敗' : o.fail || o.absent ? '部分欠損' : '成功';
function cardDepth(k, p) {
  const SCH = p.sch, o = p.res[k], c = { k, n: water[k] }, city = SCH.city?.[k], link = city ? `<a href="${city}" target="_blank" rel="noopener">${SCH.city.name}の公式図</a>` : '';
  if (!o) return { ...c, v: '読みこみ中', d: '', hold: true };
  if (o.pointState === 'absent' && !o.fail) return { ...c, v: 'データなし', d: `この場所の図は、配信元にありません。${link ? link + 'で確かめよう。' : '安全という意味ではありません。'}`, hold: true };
  const j = judge(COV[SCH.coverage[k]] || '不明', getState(o), o.read, CFG.release, c.n);
  const known = SRC[k].legend === 'confirmed', max = !known ? (o.colored ? '色あり' : '色なし') : o.unknown ? '読み取れない色あり' : o.max ? o.max.name : '色なし';
  if (j.hold) return { ...c, v: { 2: '読みこめません', 5: '対象の外', 6: '範囲を未確認', 7: '一部が欠けています', 8: '色の境目', 9: '読み取れません' }[j.row] || '判断しません', d: j.t + '。' + j.b, hold: true };
  if (j.row === 11) return { ...c, v: '色なし', kari: j.prov, d: `500 m以内の最大　${max}。安全という意味ではありません。${link}` };
  return { ...c, v: o.point.name, rgb: o.point.rgb, kari: j.prov, d: `500 m以内の最大　${max}<br>${link}` };
}
function cardSlide(p) {
  const SCH = p.sch, c = { k: 'slide', n: '土砂災害' }, a = SL.map(k => p.res[k]), nm = k => SRC[k].name, link = SCH.city?.slide ? `<a href="${SCH.city.slide}" target="_blank" rel="noopener">${SCH.city.name}の公式図</a>` : '';
  if (a.some(o => !o)) return { ...c, v: '読みこみ中', d: '', hold: true };
  if (a.some(o => o.pointState === 'fail')) return { ...c, v: '読みこめません', d: judge('不明', '失敗', '判定保留', CFG.release, c.n, false).b, hold: true };
  const none = SL.filter((k, i) => a[i].pointState === 'absent'), part = SL.filter((k, i) => a[i].pointState !== 'absent' && (a[i].fail || a[i].absent)), inn = SL.filter((k, i) => a[i].pointState === 'ok' && a[i].point), near = SL.filter((k, i) => a[i].colored);
  const tail = (none.length ? `${none.map(nm).join('・')}は図がありません。` : '') + (part.length ? `一部の画像がない図：${part.map(nm).join('、')}。` : '');
  if (none.length === 3) return { ...c, v: 'データなし', d: `この場所の図は、配信元にありません。${link}で確かめよう。`, hold: true };
  if (!DEV && SCH.coverage.landslide !== 'inside') return { ...c, v: SCH.coverage.landslide === 'outside' ? '対象の外' : '範囲を未確認', d: '色があってもなくても、この地図だけでは判断しません。', hold: true };
  return { ...c, v: inn.length ? '区域の色あり' : '色なし', kari: DEV, d: (near.length ? `500 m以内に区域の色あり（${near.map(nm).join('、')}）。` : '500 m以内にも区域の色なし。') + tail + (inn.length ? '' : '安全という意味ではありません。') + ' ' + link };
}
const shake = { k: 'shake', n: '地震のゆれやすさ', v: '公式サイトで調べる', d: '<a href="https://www.j-shis.bosai.go.jp/" target="_blank" rel="noopener">J-SHIS（防災科学技術研究所）</a>', hold: true };
const cards = (p = C) => [cardDepth('flood', p), cardSlide(p), cardDepth('inland', p), cardDepth('tsunami', p), cardDepth('surge', p), shake];
/** 自分で選んだ地点は、調べた範囲に入るか分からないので判定しない */
const ptCards = () => ['flood', 'slide', 'inland', 'tsunami', 'surge'].map(k => { const no = C.L[k]?.st === 'none', u = C.sch.city?.[k]; return { k, n: ON[k], v: no ? 'データなし' : '範囲を未確認', d: (no ? 'この範囲の図は、配信元にありません。' : '地図の色を見て、まわりの土地とくらべよう。') + (u ? `<a href="${u}" target="_blank" rel="noopener">${C.sch.city.name}の公式図</a>` : ''), hold: true }; }).concat(shake);
function hz(k) { S.hz = k; S.hint = 0; S.ov = {}; S.veil = false; if (k in ON && !noMap(k)) S.ov[k] = k === 'slide' ? .95 : .72; want(); }

/* ----- 凡例。表示中の地図と必ず同じにする ----- */
const chip = (bg, t) => `<span><i style="background:${bg}"></i>${t}</span>`, rgb = c => `rgb(${c})`, stripe = (a, b) => `repeating-linear-gradient(${a} 0 2px,${b} 2px 5px)`;
function legends(baseToo) {
  const o = [], ps = shown(), on = k => ovOn(k) && ps.some(c => c.L[k]?.c && c.L[k].st !== 'none'), un = k => new Set(ps.flatMap(c => [...(c.L[k]?.seen || [])])), dep = ORDER.filter(k => k in water && on(k)), g = (t, c) => o.push(`<div class="lg"><b>${t}</b>${c}</div>`);
  if (baseToo && S.base === 'elev' && un('elev').size) g('標高', [...un('elev')].sort((a, b) => a - b).map(i => i === -1 ? chip(rgb(SEA), 'データなし（海など）') : i === -2 ? chip(rgb(LOST), '読みこめない所') : chip(rgb(ELEV[i][1]), elevName(i))).join(''));
  if (dep.length) { const seen = new Set(dep.flatMap(k => [...un(k)])), c = DEPTH.filter(q => seen.has(q)); g(`水の深さ（${dep.map(k => ON[k]).join('、')}）`, (c.map(q => chip(rgb(q.rgb), q.name)).join('') || '<span>この範囲に色はありません</span>') + (dep.some(k => ps.some(c => c.L[k]?.odd)) ? '<span>（凡例と一致しない色もあります）</span>' : '')); }
  if (on('slide')) g('土砂災害', [...un('slide')].map(q => chip(rgb(q.rgb), q.name)).join('') || '<span>この範囲に色はありません</span>');
  if (on('land')) g('土地の成り立ち', LAND.filter(q => un('land').has(q)).map(q => chip(rgb(q.rgb), q.name)).join('') + chip(stripe('#5b8ddb', '#fff'), '旧河道・旧流路（昔の川）') + chip(stripe('#d06a30', '#ffff66'), '盛土地・埋立地') + `<a href="${SRC.land.legendUrl}" target="_blank" rel="noopener">公式の凡例</a>`);
  return o.join('');
}

/* ----- 部品 ----- */
const TB = [['risk', '災害リスク'], ['lay', '重ねて調べる'], ['sum', '説明する'], ['cmp', 'くらべる']];
function warn() {
  const word = { near: '航空写真（学校のまわり）', c_slide: '土砂災害', pale: '今の地図' }, nm = k => word[k] || ON[k] || ON[k.replace('c_', '')] || SRC[k]?.name || k, b = baseKey(), ps = shown(), who = c => ps.length > 1 ? c.short + '：' : '', bad = [], gone = []; let any = false;
  for (const c of ps) {
    const show = k => k === 'dem' || k.startsWith('c_') && !S.veil && !S.pt && !(S.ov[k.slice(2)] && c.n[k.slice(2)]?.fail) || k === b || k === 'near' && b === 'photo' || S.ov[k];
    for (const [k, n] of Object.entries(c.n)) { if (n.ok) any = true; if (n.fail && show(k)) bad.push([k, n, who(c)]); }
    for (const k of ['dem', b, ...Object.keys(S.ov)]) if (c.n[k]?.absent) gone.push(who(c) + (k === 'slide' && c.L.slide?.m ? `土砂災害${SL.some((q, i) => !c.L.slide.m[i].n.ok) ? `（${SL.filter((q, i) => !c.L.slide.m[i].n.ok).map(q => SRC[q].name).join('・')}は図なし）` : ''}` : c.L[k]?.st === 'none' ? `${nm(k)}（図なし）` : `${nm(k)} ${c.n[k].absent}枚`));
  }
  const t = !bad.length ? '' : `<div class="note"><span><b>${bad.some(([, n]) => n.ok) ? '地図の一部が欠けています' : any ? '一部の地図を読みこめませんでした' : '地図を読みこめませんでした'}</b>　${bad.map(([k, n, w]) => `${w}${nm(k)} ${n.fail}枚`).join('、')}。${bad.some(([k]) => !k.startsWith('c_')) ? '灰色のななめ線は、データがない部分です。' : ''}災害が起きないという意味ではありません。</span><button class="go" data-a="retry">もう一度読みこむ</button></div>`;
  return [t, (ps.some(c => c.sea) ? '　／　標高のデータがない所（海など）は、高さをつけずに平らにかいています' + (S.base === 'photo' ? '。海の黒い所は、航空写真がない所です' : '') : '') + (!bad.length && gone.length ? `　／　配信元に画像がない部分：${gone.join('、')}` : '')];
}
const cell = r => `<span class="v ${r.hold ? 'q' : ''}">${r.rgb ? `<i style="background:rgb(${r.rgb})"></i>` : ''}${r.v}${r.kari ? KARI : ''}</span>`;
const eraUI = () => S.base !== 'old' ? '' : `<label class="s" for="era">年代　<b id="eraN">${ERAS[S.era][1]}</b></label><input type="range" id="era" min="0" max="4" step="1" value="${S.era}" aria-valuetext="${ERAS[S.era][1]}">`;
function pickPan() {
  return `<h2>地図をタップして、調べる地点を選ぼう</h2><p class="note"><span><b>自分の家は選ばないでください。</b>学校や公民館など、みんなが使う場所を選びます。</span></p><div class="chips" role="group" aria-label="さがす範囲">${CFG.schools.map(s => place0(s)).join('')}</div><div class="why"><button class="go" data-a="ok" ${S.pt ? '' : 'disabled'}>この地点で調べる</button><button class="sub" data-a="home">やめて消す</button><span class="s">印は置きなおせます。地点は保存も送信もしません。${warn()[1].replace('　／　', '')}</span></div>`;
}
const place0 = s => `<button data-r="${s.id}" aria-pressed="${s.id === C.sch.id}">${s.name.replace(/^神奈川県立|高等学校$/g, '')}のまわり</button>`;
function cmpPan() {
  const A = cards(C), B = O ? cards(O) : A, el = c => Number.isFinite(c.ele) ? `<span class="v">${c.ele.toFixed(1)} m${KARI}</span>` : !c.dem ? '読みこみ中' : `<span class="v q">${noEle(c)}</span>`, has = k => ORDER.includes(k) && !noMap(k);
  return `<div class="cmp"><div><div class="chips">${CFG.schools.filter(s => s.id !== C.sch.id).map(s => `<button data-c="${s.id}" aria-pressed="${O?.sch.id === s.id}">${s.name.replace(/^神奈川県立|高等学校$/g, '')}とくらべる</button>`).join('')}</div><h3 class="g">下にしく地図</h3><div class="chips">${Object.entries(BN).map(([k, t]) => `<button data-b="${k}" aria-pressed="${S.base === k}">${t}</button>`).join('')}</div>${eraUI()}<h3 class="g">上に重ねる地図</h3><div class="chips"><button data-o="land" aria-pressed="${!!S.ov.land}" ${has('land') ? '' : 'disabled'}>土地の成り立ち</button></div><div id="lgs">${legends(true)}</div>${Object.keys(S.ov).length > 1 || Object.keys(S.ov).length && S.base === 'elev' ? '<p class="s">重ねると色がまざります。「ハザード」を押すと、災害の色を消せます。</p>' : ''}</div>
<div><table><tr><th>災害をえらぶ</th><th>${C.short}</th><th>${O ? O.short : ''}</th></tr><tr><td class="el">学校の標高</td><td>${el(C)}</td><td>${O ? el(O) : ''}</td></tr>${A.slice(0, 5).map((r, i) => `<tr><td><button data-h="${r.k}" aria-pressed="${S.hz === r.k}">${r.n}</button></td><td>${cell(r)}</td><td>${O ? cell(B[i]) : ''}</td></tr>`).join('')}</table></div></div>`;
}
function pan() {
  const p = $('pan'), y = p.scrollTop, q = ask(), L = C.L; p.hidden = S.v === 'home'; if (p.hidden) return; if (S.pick) { p.innerHTML = pickPan(); return; } const [bad, miss] = warn();
  const bar = `<div class="bar" role="tablist">${TB.map(([k, t]) => `<button role="tab" data-v="${k}" aria-selected="${k === S.v}" ${k === 'cmp' && (S.pt || CFG.schools.length < 2) ? 'disabled title="選んだ地点は、学校どうしの比較に使えません"' : ''}>${t}</button>`).join('')}<button class="x" data-a="fold" aria-expanded="${!S.fold}">${S.fold ? '開く' : 'たたむ'}</button></div>`;
  let b = '';
  if (S.v === 'risk') b = S.veil ? `<div class="why"><h2>ハザードマップをかくしています。どんな災害が起こりそう？</h2><button class="go" data-a="unveil">ハザードマップを重ねる</button></div><p class="s">地形をぐるっと見て、水や土砂が来そうな場所を予想しよう。予想は「説明する」に書けます。</p>${bad}<p class="s">高さは${S.mag}倍に強調${miss}</p>` : `<div class="risk">${(S.pt ? ptCards() : cards()).map(r => `<div class="${r.k === S.hz ? 'on' : ''}" data-card="${r.k}"><button data-h="${r.k}" aria-pressed="${r.k === S.hz}"><span class="n">${r.n}</span>${cell(r)}</button><span class="d">${r.d}</span></div>`).join('')}</div>
<div class="why"><h2>${q.w}</h2>${legends()}<button class="go" data-v="lay">地図を重ねて調べる</button></div>${bad}<p class="s">「色なし」は安全の意味ではありません。避難の判断は市町村の最新のハザードマップで。資料：${q.src}${S.hz in ON && L[S.hz]?.st === 'none' ? '。この7 km四方には、配信元に図がありません' : ''}　／　高さは${S.mag}倍に強調　／　白い輪は${S.pt ? '地点' : '学校'}から500 m${EMB && !NET ? `　／　標高・写真・洪水などは${EMB.date}に取得し、内蔵した画像` : ''}${DEV ? '　／　「仮」は位置と対象範囲が未確認の値' : ''}${miss}</p>`;
  if (S.v === 'lay') {
    const none = Object.keys(ON).filter(k => L[k]?.st === 'none'), act = Object.keys(ON).filter(k => S.ov[k]), mixd = act.length > 1 || act.length && S.base === 'elev';
    const ov = `<div class="chips">${Object.keys(ON).map(k => `<button data-o="${k}" aria-pressed="${!!S.ov[k]}" ${none.includes(k) ? 'disabled' : ''}>${ON[k]}</button>`).join('')}</div>${none.length ? `<p class="s">${none.filter(k => k !== 'land').map(k => ON[k]).join('・')}${none.some(k => k !== 'land') ? '：この範囲の図は、配信元にありません。' : ''}${none.includes('land') ? '土地の成り立ち：この場所の図はありません。' : ''}</p>` : ''}${act.map(k => `<div class="ov"><label for="op-${k}">${ON[k]}のこさ</label><input type="range" id="op-${k}" data-p="${k}" min="20" max="100" value="${Math.round(S.ov[k] * 100)}"><span id="pc-${k}">${L[k]?.st === 'load' ? '…' : Math.round(S.ov[k] * 100) + '%'}</span></div>`).join('')}`;
    b = `<div class="lay"><div><h3>下にしく地図（1つ）</h3><div class="chips">${Object.entries(BN).map(([k, t]) => `<button data-b="${k}" aria-pressed="${S.base === k}">${t}</button>`).join('')}</div>${eraUI()}${S.base === 'old' ? `${isOld() ? '<p class="s">土地の高さは今の地形です。年代は図によって少しちがいます。</p>' : ''}` : ''}<h3 class="g">高さの強調</h3><div class="chips">${[1, 3, 5, 10].map(m => `<button data-g="${m}" aria-pressed="${S.mag === m}">${m}倍</button>`).join('')}</div></div>
<div><h3>上に重ねる地図（いくつでも）</h3>${ov}<div id="lgs">${legends(true)}</div>${mixd ? '<p class="s">重ねると色がまざります。こさを変えて、凡例と見くらべよう。</p>' : ''}</div>
<div><h3>${q.w}</h3><div class="chips">${q.r.filter(([a, k]) => L[k]?.st !== 'none').map(([a, k, t]) => `<button data-t="${a},${k}">${t}で見る</button>`).join('')}<button data-a="hint">ヒント</button></div>${S.hint ? `<p class="note">${q.h[(S.hint - 1) % q.h.length]}</p>` : ''}<svg id="prof" role="img" aria-label="${S.pt ? '地点' : '学校'}を通る東西の断面図"></svg><p class="s" id="profN"></p></div></div>
${bad}<p class="s">地形をタップすると、その場所の高さと土地の種類が出ます。資料：${[S.base === 'photo' ? '航空写真（撮影年は場所でちがう）' : S.base === 'now' || S.base === 'old' && !isOld() ? '地理院タイル 淡色地図' : isOld() ? `今昔マップ on the web（${ERAS[S.era][1]}）` : '標高タイル', ...ORDER.filter(k => S.ov[k]).map(k => k === 'land' ? '治水地形分類図' : Q[k].src)].join('、')}　／　高さは${S.mag}倍に強調${miss}</p>`;
  }
  if (S.v === 'cmp') b = bad + cmpPan() + `<p class="s">左右は、同じ向き、同じ縮尺、同じ高さの強調（${S.mag}倍）、同じ地図です。学校に順位や点数はつけません。「色なし」は安全の意味ではありません。${miss}</p>`;
  if (S.v === 'sum') b = `<div class="why"><h2>${q.w}</h2></div><p class="s">見た地図：${S.used.join('、')}</p><div class="two"><label for="txt">地図から分かったことと、その理由<textarea id="txt" placeholder="昔の地図と標高を重ねると…">${esc(S.txt)}</textarea></label><label for="lim">この地図だけでは分からないこと<textarea id="lim">${esc(S.lim)}</textarea></label></div><div class="why"><button class="go" data-a="copy">まとめをコピー</button><span class="s" id="cp" role="status">書いた文は、この端末の中だけにあります。${S.pt ? '「終わって消す」かページを閉じると、地点といっしょに消えます。' : 'ページを閉じると消えます。'}コピーしてプリントに貼ろう。</span></div>`;
  p.innerHTML = bar + (S.fold ? '' : b); p.scrollTop = y; prof();
}
/** 学校を通る東西の断面 */
function prof() {
  const s = $('prof'); if (!s) return; const w = s.clientWidth, h = 104, n = 280, P = me(), N = C.N, hs = Array.from({ length: n + 1 }, (_, i) => H(i / n * N, P.y)), r = C.HG && sectionRange(hs, H(P.x, P.y)), what = S.pt ? '地点' : '学校'; if (!r || !w) { $('profN').textContent = '標高を読みこめないため、断面図は出せません。'; s.innerHTML = ''; return; }
  const X = i => 28 + i / n * (w - 36), V = v => h - 18 - (cl(v, r.lo, r.hi) - r.lo) / (r.hi - r.lo) * (h - 34), t = (x, y, m, a = 'middle') => `<text x="${x}" y="${y}" font-size="12" text-anchor="${a}">${m}</text>`, sx = X(P.x / N * n); let d = '', a = '', run = [];
  const flush = () => { if (run.length > 1) { const l = run.map((i, q) => (q ? 'L' : 'M') + X(i).toFixed(1) + ' ' + V(hs[i]).toFixed(1)).join(''); d += l; a += `${l}L${X(run[run.length - 1]).toFixed(1)} ${h - 18}L${X(run[0]).toFixed(1)} ${h - 18}Z`; } run = []; };
  hs.forEach((v, i) => Number.isFinite(v) ? run.push(i) : flush()); flush();
  const marks = S.pt ? [] : (C.sch.area.section || []).map(m => [m.name, X(lonlat(C, m.lon, C.sch.lat)[0] / N * n)]);
  s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.innerHTML = `<path d="${a}" fill="#cfe2d5"/><path d="${d}" fill="none" stroke="#0b5d3b" stroke-width="2"/><path d="M${sx} 14V${h - 18}" stroke="#d13a08" stroke-width="2"/>${t(sx, 11, isOld() && !S.pt ? '今の学校' : what)}${marks.map(([m, x]) => t(x, h - 4, m)).join('')}${t(28, h - 4, '西', 'start')}${t(w - 6, h - 4, '東', 'end')}${t(24, V(r.hi) + 4, r.hi, 'end')}${t(24, V(r.lo) + 4, r.lo, 'end')}`;
  $('profN').textContent = `${what}を通る東西の断面（7 km、たての数字は標高 m）。高さは横の約${Math.round((h - 34) / (r.hi - r.lo) / ((w - 36) / (N * 1000)) / 5) * 5}倍に強調${r.cut ? `。${r.hi} mより高い所は省略` : ''}`;
}
/* ----- タップした場所 ----- */
const readAt = (k, q) => { const o = C.L[k]; if (!o || o.st === 'load') return '読みこみ中'; if (o.st === 'none') return '図がない'; if (o.st === 'fail') return '読みこめません'; return k === 'slide' ? zoneAt(o, q) : k === 'land' ? landAt(o, q) : depthAt(o, q); };
function depthAt(o, q) { if (!DEV) return '範囲を未確認'; const p = o.m[0].at(q.x, q.y); if (typeof p === 'string') return p === 'absent' ? '図がない所' : '読みこめません'; const c = depthClass(...p); return c ? (c.hold ? '読み取れない色' : c.name) + KARI : 'なし' + KARI; }
function landAt(o, q) { const [i, j] = C.A.px(q.x, q.y, o.m[0].z).map(Math.floor), c = landClass(o.m[0].px, i, j); return c === 'absent' ? '図がない所' : c === 'fail' ? '読みこめません' : c ? c.name : '境目か模様の所。凡例と見くらべよう'; }
function zoneAt(o, q) {
  if (!DEV) return '範囲を未確認'; const p = o.m.map(m => m.at(q.x, q.y)), hit = p.map((v, i) => typeof v === 'string' || !v[3] ? '' : zones(SL[i]).find(c => v[3] === 255 && c.rgb.every((x, n) => x === v[n]))?.name || SRC[SL[i]].name + '（区域のふち）').filter(Boolean);
  return hit.length ? hit.join('、') + KARI : p.includes('fail') ? '一部を読みこめません' : p.every(v => v === 'absent') ? '図がない所' : 'なし' + KARI;
}
function pop() {
  const o = $('pop'), q = S.probe; o.hidden = !q || S.v === 'home' || S.v === 'cmp' || S.pick; if (o.hidden) return; const h = H(q.x, q.y), z = h - (S.pt ? H(S.pt.x, S.pt.y) : C.ele), k = !S.veil && S.hz !== 'flood' && S.hz in ON ? S.hz : null;
  o.innerHTML = `<button data-a="unprobe" aria-label="調べた場所を消す">×</button><b>調べた場所</b><br>${Number.isFinite(h) ? `標高 約${h.toFixed(1)} m${Number.isFinite(z) ? `<br>${S.pt ? '選んだ地点' : '学校'}より${Math.abs(z) < .15 ? 'ほぼ同じ高さ' : Math.abs(z).toFixed(1) + ' m ' + (z > 0 ? '高い' : '低い')}${KARI}` : ''}` : '標高のデータなし'}<br>土地：${readAt('land', q)}${S.veil ? '' : `<br>洪水の色：${readAt('flood', q)}`}${k ? `<br>${ON[k]}の色：${readAt(k, q)}` : ''}`;
}
function head() {
  const on = S.v !== 'home', old = isOld(), two = S.v === 'cmp' && O; $('nav').hidden = !on; $('split').hidden = !two; app.classList.toggle('two', !!two); $('ttl').className = S.pt || S.pick ? 'pt' : '';
  $('ttl').innerHTML = on ? `<button data-a="home">${S.pt || S.pick ? '終わって消す' : '‹ 学校をさがす'}</button><h1>${S.pick && !S.pt ? '地点を選ぶ' : S.pt ? '自分で選んだ地点' : two ? `${C.short}と${O.short}` : C.sch.name}</h1>${S.pt ? '<span class="dev vi">学校の位置としては未確認</span><br>' : ''}${DEV ? '<span class="dev">開発版・位置は仮</span>' : ''}${old && !S.pick ? `<br><a class="dev kj" href="https://ktgis.net/kjmapw/" target="_blank" rel="noopener">${ERAS[S.era][1]}　今昔マップ on the web</a>` : ''}` : '';
  const has = S.hz in ON && !noMap(S.hz);
  $('ctl').innerHTML = !on || S.pick ? '' : `${two ? '' : `<div class="seg" role="group" aria-label="見る場所">${[['all', '全体'], ['sch', S.pt ? '地点' : '学校'], ['riv', '川ぞい'], ['top', '真上']].map(([k, t]) => `<button data-w="${k}" aria-pressed="${S.view === k}">${t}</button>`).join('')}</div>`}<div class="seg"><button data-a="haz" aria-pressed="${has && !!S.ov[S.hz]}" ${has ? '' : 'disabled'}>ハザード</button><button data-a="names" aria-pressed="${S.names && !old}" ${old ? 'disabled title="今の地名なので、昔の地図では出しません"' : ''}>名前</button>${DEV ? '<button data-b2="open">端末の試験</button>' : ''}</div>`;
  pop();
}
function home() {
  const h = $('home'); h.hidden = S.v !== 'home'; if (h.hidden) { h.innerHTML = ''; return; } if (h.innerHTML) return; // 学校名を入力している途中で書きかえない
  h.innerHTML = `<div><h1>学校の土地を、<br>立体で見わたそう</h1><input type="text" id="q" placeholder="学校名を入力　例　西湘" aria-label="学校名" autocomplete="off"><div id="res"></div><button data-a="point">地図で地点を選ぶ</button><label class="c"><input type="checkbox" id="vs" ${S.start ? 'checked' : ''}>ハザードマップをかくして、予想から始める</label>${DEV ? '<div><span class="dev">開発版・位置は仮</span></div>' : ''}</div>`; found('');
}
const found = v => { $('res').innerHTML = CFG.schools.filter(s => s.name.includes(v.trim())).map(s => `<button data-a="open" data-s="${s.id}">${s.name}<span>地図を見られます</span></button>`).join('') || '<p role="status">見つかりません。学校名の一部でさがすか、地図で地点を選んでください。</p>'; };
function all() { home(); pan(); head(); draw(); }

/* ----- 描く ----- */
let W = 0, HH = 0, rq = 0, tw = 0; const draw = () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; paint(); }); };
const Y = (x, y, c = C) => h0(x, y, c) * .001 * S.mag, offY = () => { const p = $('pan'); return p.hidden ? 0 : (p.offsetHeight + 10 - (W < 760 ? 230 : 0)) / 2; };
/** くらべる画面では、両方の学校から同じだけずらした所を見る。向き、距離、高さの強調は共通 */
const aim = c => c === C ? cam : { x: cl(c.P.x + cam.x - C.P.x, 0, c.N), y: cl(c.P.y + cam.y - C.P.y, 0, c.N) };
const spans = () => { const a = shown(); return a.map((c, i) => [c, W / a.length * i, W / a.length]); };
function setCam(p, w) {
  const c = p.g.cam, h = HH, N = p.N, o = aim(p), t = [o.x - N / 2, Y(o.x, o.y, p), o.y - N / 2], d = cam.d * (w / h < 1 ? 1.35 : 1); c.aspect = w / h;
  c.position.set(t[0] + d * Math.sin(cam.ph) * Math.sin(cam.th), t[1] + d * Math.cos(cam.ph), t[2] + d * Math.sin(cam.ph) * Math.cos(cam.th));
  const gx = c.position.x + N / 2, gy = c.position.z + N / 2, g = gx > 0 && gy > 0 && gx < N && gy < N ? Y(gx, gy, p) + .05 : .02; if (c.position.y < g) c.position.y = g;
  c.up.set(0, 1, 0); c.lookAt(...t); c.setViewOffset(w, h, 0, offY(), w, h); c.updateProjectionMatrix(); c.updateMatrixWorld();
}
let RW = 0, RH = 0;
function paint() {
  W = app.clientWidth; HH = app.clientHeight; if (!W) return; $('tags').textContent = '';
  $('nav').querySelector('[data-z=n]').style.transform = `rotate(${cam.th}rad)`; const f = flatNow() || !R; fl.hidden = !f; if (f) { if (R) { R.setScissorTest(false); R.setViewport(0, 0, W, HH); R.clear(); } if (flatNow()) flat(); return; } // 平面にするときは、立体の古い絵を消す
  if (RW !== W || RH !== HH) R.setSize(RW = W, RH = HH, false); R.setScissorTest(true); R.setViewport(0, 0, W, HH); R.setScissor(0, 0, W, HH); R.clear();
  for (const [c, x, w] of spans()) {
    if (!c.g) continue; c.g.grp.scale.y = S.mag; c.g.setRing(S.v === 'home' || S.pick && !S.pt ? null : c === C ? me() : c.P); setCam(c, w); R.setViewport(x, 0, w, HH); R.setScissor(x, 0, w, HH); R.render(c.g.sc, c.g.cam);
    if (S.v !== 'home') labels(c, x, w, (a, b) => { const v = new THREE.Vector3(a - c.N / 2, Y(a, b, c) + .02, b - c.N / 2).project(c.g.cam); return v.z > 1 ? null : [x + (v.x + 1) / 2 * w, (1 - v.y) / 2 * HH]; });
  }
}
const noEle = c => c.n.dem?.fail ? '読みこめません' : 'データなし';
const schTag = c => isOld() ? `今の${c.short}の場所${DEV ? '（仮）' : ''}` : `${c.short}　${S.v === 'cmp' ? '' : '標高 '}<b>${Number.isFinite(c.ele) ? c.ele.toFixed(1) : ''}</b>${Number.isFinite(c.ele) ? ' m' : !c.dem ? '読みこみ中' : noEle(c)}${DEV ? '（仮）' : ''}`;
function labels(c, vx, vw, pos) {
  const mine = [], ban = $('ttl').getBoundingClientRect(), put = (html, x, y, cls, lift) => {
    const q = pos(x, y); if (!q || q[0] < vx || q[0] > vx + vw || q[1] < 0 || q[1] > HH) return; const e = document.createElement('div'); e.className = 'tag ' + cls; e.innerHTML = html; $('tags').append(e);
    const hw = e.offsetWidth / 2, sc = !!cls, top = q[1] - e.offsetHeight - lift, X = cl(q[0] - hw, vx + 4, Math.max(vx + 4, vx + vw - hw * 2 - 4)); if (!sc && (q[0] - hw < vx + 4 || q[0] + hw > vx + vw - 4 || top < (W < 760 ? 210 : 8))) { e.remove(); return; }
    e.style.transform = `translate(${X}px,${top}px)`; const r = e.getBoundingClientRect(), hit = m => r.right > m.left - 4 && r.left < m.right + 4 && r.bottom + (sc ? 0 : 16) > m.top - (sc ? 4 : 0) && r.top < m.bottom + 4;
    if (cls === 'pt' && mine.some(hit)) { e.classList.add('dn'); e.style.transform = `translate(${X}px,${q[1] + 16}px)`; } // 学校の札と重なるときは下に出す
    else if (!sc && mine.some(hit)) { e.remove(); return; } if (!sc && hit(ban)) { e.remove(); return; } if (sc) mine.push(e.getBoundingClientRect());
  };
  if (S.pt) put('選んだ地点', S.pt.x, S.pt.y, 'pt', 26); else if (!S.pick) put(schTag(c), c.P.x, c.P.y, 'sc', 26); if (S.probe && S.v !== 'cmp') { put('調べた場所', S.probe.x, S.probe.y, 'pt', 16); const q = pos(S.probe.x, S.probe.y); $('pop').classList.toggle('hi', !!q && q[1] > (222 + $('pan').offsetTop) / 2); }
  if (S.names && !isOld()) for (const n of c.sch.area.names) { const [x, y] = lonlat(c, n.lon, n.lat); if (x > 0 && y > 0 && x < c.N && y < c.N) put(n.name, x, y, '', 16); }
}
/* 立体を出せない端末では、同じ地図を平面で見せる */
const flatK = w => Math.max(60, w / cam.d * 1.2);
function flat() {
  const r = Math.min(devicePixelRatio || 1, 2); fl.width = W * r; fl.height = HH * r; const c = fl.getContext('2d'); if (!c) return; c.scale(r, r); c.fillStyle = '#d5e2d9'; c.fillRect(0, 0, W, HH);
  for (const [p, vx, vw] of spans()) {
    const o = aim(p), k = flatK(vw), q = k * p.N, l = vx + vw / 2 - o.x * k, t = HH / 2 - offY() - o.y * k, b = p.L[baseKey()]?.c, B = p.near, m = p === C ? me() : p.P;
    c.save(); c.beginPath(); c.rect(vx, 0, vw, HH); c.clip(); c.imageSmoothingEnabled = true;
    if (b) c.drawImage(b, l, t, q, q); if (p.nearC && S.base === 'photo') c.drawImage(p.nearC, l + B[0] * k, t + B[1] * k, (B[2] - B[0]) * k, (B[3] - B[1]) * k);
    c.imageSmoothingEnabled = false; c.drawImage(p.ovC, l, t, q, q);
    if (S.v !== 'home' && (!S.pick || S.pt)) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(l + m.x * k, t + m.y * k, .5 * k, 0, 7); c.stroke(); c.fillStyle = S.pt ? '#5b3fa0' : '#12261d'; c.beginPath(); c.arc(l + m.x * k, t + m.y * k, 7, 0, 7); c.fill(); }
    c.restore(); if (S.v !== 'home') labels(p, vx, vw, (x, y) => [l + x * k, t + y * k]);
  }
}
/** 画面の点 → 地面（km）。地形の外は null */
function pick(px, py) {
  const N = C.N, G = C.g; if (S.v === 'cmp') return null; const inn = (x, y) => x >= 0 && y >= 0 && x <= N && y <= N;
  if (flatNow() || !G) { const k = flatK(W), x = cam.x + (px - W / 2) / k, y = cam.y + (py - (HH / 2 - offY())) / k; return inn(x, y) ? { x, y } : null; }
  setCam(C, W); const a = new THREE.Vector3(px / W * 2 - 1, 1 - py / HH * 2, .5).unproject(G.cam), o = G.cam.position, d = a.sub(o).normalize(); let was = 0;
  for (let t = .02; t < 40; t += .01) { const x = o.x + d.x * t + N / 2, y = o.z + d.z * t + N / 2; if (!inn(x, y)) { was = t; continue; } if (o.y + d.y * t < Y(x, y)) { let p = was, q = t; for (let i = 0; i < 12; i++) { const m = (p + q) / 2, mx = o.x + d.x * m + N / 2, my = o.z + d.z * m + N / 2; if (inn(mx, my) && o.y + d.y * m < Y(mx, my)) q = m; else p = m; } return { x: o.x + d.x * q + N / 2, y: o.z + d.z * q + N / 2 }; } was = t; }
  return null;
}
function probe(q) { S.probe = q; need('land'); if (!S.veil) { need('flood'); if (S.hz in ON) need(S.hz); } head(); draw(); }

/* ----- 読みこむ ----- */
const frame = () => Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), new Promise(r => setTimeout(r, 400))]); // 画面に出るまで待つ
let done = 0, total = 0; const tick = () => { done++; const p = $('load').querySelector('progress'); if (p) { p.max = total; p.value = done; } };
function loading(t) { const e = $('load'); e.hidden = !t; if (t) e.innerHTML = `${t}<progress max="${total}" value="${done}"></progress>`; }
let running = 0;
/** 1校ぶんを読みこむ。同じ学校は1回だけ */
const load = c => c.busy ??= loadNow(c);
async function loadNow(c) {
  const T0 = performance.now(), { A, P, N } = c, c500 = [P.x - .5, P.y - .5, P.x + .5, P.y + .5], mark = k => c.t[k] = Math.round(performance.now() - T0), b0 = baseKey(); running++; delete document.documentElement.dataset.ready;
  for (const k in c.L) if (c.n[k]?.fail) { delete c.L[k]; delete c.n[k]; } for (const k in c.n) if (k.startsWith('c_') || k === 'near' || k === 'dem') delete c.n[k];
  done = 0; const m = A.mpp * .0015, dl = A.tiles(14, -m, -m, N + m, N + m); total = dl.length + A.tiles(SRC.photo.z).length + A.tiles(SRC.flood.zShow).length;
  loading(`${c.short}の地形と地図を読みこんでいます`);
  // 立体は標高がそろってから作る。写真と洪水は届いた分から重ねる
  const demP = raster('dem', 14, dl, tick).then(d => {
    c.dem = d; c.n.dem = d.n; const [x, y] = A.px(P.x, P.y), p = d.px(Math.floor(x), Math.floor(y)); c.ele = typeof p === 'string' ? NaN : demValue(...p); if (d.n.ok) heights(c); delete c.L.elev; c.sea = false; if (c.HG) for (let j = 0; j <= 70 && !c.sea; j++) for (let i = 0; i <= 70; i++) if (isSea(i / 70 * N, j / 70 * N, c)) { c.sea = true; break; } mark('dem');
    if (!noGL && d.n.ok) { try { R ??= makeRenderer(cv); c.g?.free(); c.g = makeScene(R, A, (x, y) => H(x, y, c), c.near, (x, y) => isSea(x, y, c)); c.holes = c.g.holes; } catch (e) { R = null; noGL = true; console.warn('立体を出せないため平面にします', e.message); } }
    if (S.base === 'elev') want(); tex(); all(); frame().then(() => mark('scene'));
  });
  const phP = b0 === 'elev' ? null : need(b0, tick, c).then(() => mark('photo')), ovP = need('flood', tick, c).then(() => mark('flood'));
  // 一覧の読取り。学校の印と半径500 mにかかる画像だけ
  const rd = ['flood', 'inland', 'tsunami', 'surge', ...SL].map(async k => {
    const g = await raster(k, 14, A.tiles(14, ...c500)), [x, y] = A.px(P.x, P.y); c.res[k] = survey(g.px, x, y, A.mpp, SRC[k].legend === 'confirmed' ? DEPTH : null);
    if (k !== 'flood' && g.n.fail) { const q = SL.includes(k) ? 'c_slide' : 'c_' + k, o = c.n[q]; c.n[q] = o ? { ok: o.ok + g.n.ok, absent: o.absent + g.n.absent, fail: o.fail + g.n.fail } : g.n; } if (S.v === 'risk' || S.v === 'cmp') pan(); draw();
  });
  await Promise.all([demP, phP, ovP]); if (running === 1) loading(''); await frame(); mark('shown');
  await Promise.all([...rd, mosaic('photo', A, SRC.photo.zNear, c.near, () => {}, true).then(r => { c.n.near = r.n; if (!r.n.fail) { c.nearC = r.canvas; tex(); } })]);
  await frame(); mark('all'); S.first ??= Object.assign(Object.fromEntries(Object.entries(c.t).map(([k, v]) => [k, v + T0])), { hidden: S.hid }); want(); tex(); all(); benchPanel(); if (!--running) { loading(''); document.documentElement.dataset.ready = '1'; }
}
/** 端末のメモリを節約するため、見ている2校のほかは手放す */
function trim() { for (const [id, c] of places) if (c !== C && c !== O && c.t.all) { c.g?.free(); places.delete(id); } }
/** 学校を開く。地図の設定は最初にもどし、書いた文は残す */
function openSchool(id) { C = place(id); if (O === C) O = null; Object.assign(S, { v: 'risk', base: 'photo', era: 0, probe: null, pt: null, pick: false, fold: false, view: 'all' }); Object.assign(cam, at('all')); if (S.start) { Object.assign(S, { veil: true, hz: 'flood', hint: 0, ov: {} }); want(); } else hz('flood'); trim(); load(C); tex(); all(); $('pan').scrollTop = 0; }
function openPick(id) { C = place(id); O = null; delete notes.pt; Object.assign(S, { v: 'risk', base: 'photo', era: 0, probe: null, pt: null, pick: true, veil: false, fold: false, view: 'top', hz: 'flood', ov: {}, hint: 0 }); Object.assign(cam, at('top')); trim(); load(C); tex(); all(); }
function goHome() { delete notes.pt; Object.assign(S, { v: 'home', pt: null, pick: false, probe: null, veil: false, base: 'photo', era: 0, view: 'all' }); Object.assign(cam, at('all')); want(); tex(); all(); }
function compare(id) { O = place(id); trim(); if (S.veil) hz(S.hz); S.probe = null; load(O); want(); tex(); all(); }
function goTab(v) {
  const was = S.v; S.v = v; S.fold = false; if (v === was) { all(); return; }
  if (v === 'cmp') { compare((O || place(CFG.schools.find(s => s.id !== C.sch.id).id)).sch.id); fly('cmp'); } else { if (was === 'cmp') { prune(); fly('all'); } note(); tex(); all(); }
}

/* ----- 操作 ----- */
function fly(k, t = at(k)) {
  S.view = k; cancelAnimationFrame(tw); const f = { ...cam }; f.th = Math.atan2(Math.sin(f.th - t.th), Math.cos(f.th - t.th)) + t.th;
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { Object.assign(cam, t); draw(); return; }
  const s = performance.now(), go = n => { const q = ss((n - s) / 900); for (const i in t) cam[i] = mix(f[i], t[i], q); paint(); if (q < 1) tw = requestAnimationFrame(go); }; tw = requestAnimationFrame(go);
}
const zoom = f => { cam.d = cl(cam.d * f, .7, 16); draw(); }, show = () => { want(); tex(); all(); };
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} a.remove(); return ok; } }
const report = () => ['【問い】' + ask().w, '【見た地図】' + S.used.join('、'), '【分かったこと】' + S.txt, '【分からないこと】' + S.lim, '【出典】地理院タイル、ハザードマップポータルサイト' + (S.used.some(t => t.startsWith('昔の地図')) ? '、今昔マップ on the web' : '') + 'を加工して作成'].join('\n');
app.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) { const c = e.target.closest('[data-card]'); if (c && !e.target.closest('a')) c.querySelector('button').click(); return; } if (b.disabled) return; const d = b.dataset; let f = '';
  if (d.v) { goTab(d.v); f = `[data-v="${d.v}"]`; $('pan').scrollTop = 0; }
  else if (d.r) { if (d.r !== C.sch.id) openPick(d.r); f = `[data-r="${d.r}"]`; }
  else if (d.c) { compare(d.c); f = `[data-c="${d.c}"]`; }
  else if (d.h) { hz(d.h); f = `[data-h="${d.h}"]`; tex(); all(); }
  else if (d.b) { S.base = d.b; f = `[data-b="${d.b}"]`; show(); }
  else if (d.o) { if (S.ov[d.o]) delete S.ov[d.o]; else { if (S.veil && d.o !== 'land') { S.veil = false; S.hz = d.o; } S.ov[d.o] = .72; } f = `[data-o="${d.o}"]`; show(); }
  else if (d.t) { const [a, k] = d.t.split(','); if (S.ov[S.hz]) S.ov[S.hz] = .36; if (a === 'base') { S.base = k; delete S.ov.land; } else S.ov[k] = .8; f = `[data-t="${d.t}"]`; show(); }
  else if (d.g) { S.mag = +d.g; f = `[data-g="${d.g}"]`; all(); }
  else if (d.w) { fly(d.w); head(); f = `[data-w="${d.w}"]`; }
  else if (d.z) { if (d.z === 'n') { fly('', { ...cam, th: 0 }); head(); } else if (d.z === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); else zoom(d.z === '+' ? .8 : 1.25); }
  else if (d.a === 'home') { goHome(); f = '#q'; }
  else if (d.a === 'open') openSchool(d.s);
  else if (d.a === 'point') openPick(C.sch.id);
  else if (d.a === 'ok') { S.pick = false; hz('flood'); fly('sch'); tex(); all(); }
  else if (d.a === 'unveil') { hz(S.hz); tex(); all(); }
  else if (d.a === 'fold') { S.fold = !S.fold; pan(); draw(); f = '[data-a=fold]'; }
  else if (d.a === 'haz') { if (S.veil) hz(S.hz); else if (S.ov[S.hz]) delete S.ov[S.hz]; else S.ov[S.hz] = S.hz === 'slide' ? .95 : .72; show(); f = '[data-a=haz]'; }
  else if (d.a === 'names') { S.names = !S.names; head(); draw(); f = '[data-a=names]'; }
  else if (d.a === 'hint') { S.hint++; pan(); f = '[data-a=hint]'; }
  else if (d.a === 'unprobe') { S.probe = null; head(); draw(); }
  else if (d.a === 'copy') copyText(report()).then(ok => { if (ok) nt().saved = true; $('cp').textContent = ok ? 'コピーしました。プリントに貼りつけられます。' : 'コピーできませんでした。文を選んでコピーしてください。'; });
  else if (d.a === 'retry') { if (!R) noGL = new URLSearchParams(location.search).has('flat'); for (const c of shown()) if (Object.values(c.n).some(n => n.fail)) { c.res = {}; c.busy = null; load(c); } want(); }
  if (f) app.querySelector(f)?.focus({ preventScroll: true });
});
app.addEventListener('input', e => {
  const i = e.target; if (i.id === 'txt') { S.txt = i.value; nt().saved = false; } if (i.id === 'lim') { S.lim = i.value; nt().saved = false; }
  if (i.dataset.p && S.ov[i.dataset.p]) { S.ov[i.dataset.p] = i.value / 100; $('pc-' + i.dataset.p).textContent = i.value + '%'; tex(); draw(); }
  if (i.id === 'q') found(i.value); if (i.id === 'vs') S.start = i.checked;
  if (i.id === 'era') { S.era = +i.value; show(); $('era').focus(); }
});
addEventListener('beforeunload', e => { if (Object.values(notes).some(n => !n.saved && (n.txt || n.lim))) { e.preventDefault(); e.returnValue = ''; } });
const pt = new Map(); let gap = 0, mv = 0;
cv.addEventListener('pointerdown', e => { cancelAnimationFrame(tw); try { cv.setPointerCapture(e.pointerId); } catch {} if (!pt.size) mv = 0; pt.set(e.pointerId, [e.clientX, e.clientY]); if (pt.size > 1) mv = 99; gap = 0; });
cv.addEventListener('pointermove', e => {
  const a = pt.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; if (!dx && !dy) return; mv += Math.abs(dx) + Math.abs(dy); pt.set(e.pointerId, [e.clientX, e.clientY]);
  if (pt.size === 2) { const [p, q] = [...pt.values()], l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (gap) cam.d = cl(cam.d * gap / l, .7, 16); gap = l; move(dx / 2, dy / 2); }
  else if (e.buttons === 2 || e.shiftKey || flatNow()) move(dx, dy); else { cam.th -= dx * .006; cam.ph = cl(cam.ph - dy * .005, .02, 1.42); } S.view = ''; draw();
});
function move(dx, dy) { const g = !flatNow(), N = C.N, k = g ? cam.d * .0011 : 1 / flatK(W / shown().length), s = g ? Math.sin(cam.th) : 0, c = g ? Math.cos(cam.th) : 1; cam.x = cl(cam.x - (dx * c + dy * s) * k, .2, N - .2); cam.y = cl(cam.y - (dy * c - dx * s) * k, .2, N - .2); }
const up = e => {
  if (!pt.delete(e.pointerId)) return; if (e.type === 'pointerup' && mv < 7 && !pt.size && e.button === 0 && S.v !== 'home') { const r = cv.getBoundingClientRect(), q = pick(e.clientX - r.left, e.clientY - r.top); if (q && S.pick) { S.pt = q; pan(); head(); draw(); return; } if (q) return probe(q); } if (!S.view) head();
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .001)); }, { passive: false });
cv.addEventListener('keydown', e => { const k = { ArrowLeft: [.1, 0], ArrowRight: [-.1, 0], ArrowUp: [0, -.08], ArrowDown: [0, .08] }[e.key]; if (k) { cam.th += k[0]; cam.ph = cl(cam.ph + k[1], .02, 1.42); e.preventDefault(); draw(); } else if (e.key === '+' || e.key === '-') zoom(e.key === '+' ? .85 : 1.18); else if (e.key === 'Enter') { const q = pick(W / 2, HH / 2 - offY()); if (q && S.pick) { S.pt = q; pan(); head(); draw(); } else if (q) probe(q); } });
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); });
const ro = new ResizeObserver(() => { prof(); draw(); }); ro.observe(app); ro.observe($('pan'));
$('rel').textContent = DEV ? `開発版・位置は仮　${CFG.stage}` : '防災ラボ'; $('cred').innerHTML = '出典（加工して作成）：' + CFG.credits.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join('、');
globalThis.BL = { S, cam, paint, get R() { return R; }, H, pick, report, notes, aim, get L() { return C.L; }, get C() { return C; }, get O() { return O; }, get gl() { return !!C.g && !flatNow(); }, get kept() { return places.size; }, survey: k => C.res[k] };
S.hid = document.hidden; document.addEventListener('visibilitychange', () => { if (document.hidden) S.hid = true; });
