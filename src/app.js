/* ===== 画面。S4-3：1校で「災害リスク」「重ねて調べる」「説明する」 ===== */
const $ = i => document.getElementById(i), mix = (a, b, t) => a + (b - a) * t, cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = t => (t = cl(t), t * t * (3 - 2 * t));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const DEV = CFG.release === 'dev', KARI = DEV ? '<span class="kari">仮</span>' : '', SCH = CFG.schools[0], A = makeArea(SCH, SCH.area), N = A.N, P = A.school, SRC = CFG.sources;
const cv = $('gl'), fl = $('fl'), app = $('app'), short = SCH.name.replace(/^神奈川県立|高等学校$/g, '');
const S = { v: 'home', base: 'photo', era: 0, ov: { flood: .72 }, hz: 'flood', mag: 5, names: true, fold: false, view: 'all', probe: null, txt: '', lim: '', saved: true, used: [], hint: 0, n: {}, res: {}, ele: NaN, dem: null, t: {} };
const views = SCH.area.views, at = k => { const o = views[k].offsetKm || { east: 0, north: 0 }; return { th: views[k].th, ph: views[k].ph, d: views[k].d, x: k === 'all' || k === 'top' ? N / 2 : P.x + o.east, y: k === 'all' || k === 'top' ? N / 2 : P.y - o.north }; };
const cam = at('all'), half = SRC.photo.nearKm / 2, NEAR = [cl(P.x - half, 0, N), cl(P.y - half, 0, N), cl(P.x + half, 0, N), cl(P.y + half, 0, N)], FULL = [0, 0, N, N];
let G = null, nearC = null, noGL = new URLSearchParams(location.search).has('flat');
const lonlat = (lon, lat) => { const [i, j] = tileXY(lon, lat, 14), [l, t] = A.px(0, 0), k = 1000 / A.mpp; return [(i * 256 - l) / k, (j * 256 - t) / k]; };

/* ----- 標高 ----- */
let HG = null; // 標高の表 { l, t, w, h, d }
const demAt = (i, j) => { const p = S.dem.px(i, j); return typeof p === 'string' ? NaN : demValue(...p); };
function heights() {
  const [a, b] = A.px(0, 0), [c, e] = A.px(N, N), l = Math.floor(a) - 1, t = Math.floor(b) - 1, w = Math.ceil(c) + 2 - l, h = Math.ceil(e) + 2 - t, d = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d[j * w + i] = demAt(l + i, t + j); HG = { l, t, w, h, d };
}
function H(x, y) { // なめらかに読む（立体用）。欠測は NaN
  if (!HG) return 0; let [a, b] = A.px(cl(x, 0, N), cl(y, 0, N)); a -= .5 + HG.l; b -= .5 + HG.t; const i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, k = j * HG.w + i, d = HG.d;
  return mix(mix(d[k], d[k + 1], u), mix(d[k + HG.w], d[k + HG.w + 1], u), v);
}
const h0 = (x, y) => { const h = H(x, y); return Number.isFinite(h) ? h : 0; };
function elevCanvas() {
  const n = 1400, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), im = x.createImageData(n, n), D = im.data, seen = new Set();
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) { const h = H((i + .5) / n * N, (j + .5) / n * N); let q = [207, 213, 209]; if (Number.isFinite(h)) { const e = elevClass(h); seen.add(e); q = ELEV[e][1]; } D[k] = q[0]; D[k + 1] = q[1]; D[k + 2] = q[2]; D[k + 3] = 255; }
  x.putImageData(im, 0, 0); return { st: 'ok', c, seen };
}

/* ----- 地図の層。使うときに読みこむ ----- */
const SL = ['slide1', 'slide2', 'slide3'], BN = { photo: '航空写真', now: '今の地図', elev: '標高の色', old: '昔の地図' };
const ON = { land: '土地の成り立ち', flood: '川の洪水', slide: '土砂災害', inland: '雨水の浸水', surge: '高潮', tsunami: '津波' }, ORDER = ['land', 'inland', 'surge', 'tsunami', 'slide', 'flood'];
const ERAS = [...['old0', 'old1', 'old2', 'old3'].map(k => [k, SRC[k].years]), ['pale', '今']];
const L = {}, baseKey = () => S.base === 'old' ? ERAS[S.era][0] : S.base === 'now' ? 'pale' : S.base, isOld = () => S.base === 'old' && S.era < 4;
const usable = o => o && (o.st === 'ok' || o.st === 'part');
function need(k, tick = () => {}) {
  if (L[k] && L[k].st !== 'fail') return L[k].p; const o = L[k] = { st: 'load', c: null, seen: new Set(), odd: 0 }, keys = k === 'slide' ? SL : [k], base = !(k in ON);
  let t = 0; const part = c => { if (keys.length > 1) return; o.c = c; if (!t) t = setTimeout(() => { t = 0; tex(); draw(); }, 300); };
  return o.p = Promise.all(keys.map(q => mosaic(q, A, SRC[q].zShow || SRC[q].z, FULL, tick, base, part))).then(r => {
    o.m = r; o.c = r[0].canvas; if (r.length > 1) { const a = o.c, c = o.c = document.createElement('canvas'); c.width = a.width; c.height = a.height; r.forEach(q => c.getContext('2d').drawImage(q.canvas, 0, 0)); }
    const n = S.n[k] = r.reduce((s, q) => ({ ok: s.ok + q.n.ok, absent: s.absent + q.n.absent, fail: s.fail + q.n.fail }), { ok: 0, absent: 0, fail: 0 }); o.st = n.fail ? n.ok ? 'part' : 'fail' : n.ok ? 'ok' : 'none';
    if (!base) legendOf(k, o);
    if (o.st === 'none') delete S.ov[k]; note(); tex(); all();
  });
}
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
  const add = t => { if (!S.used.includes(t)) S.used.push(t); }, b = baseKey();
  if (b === 'elev' ? L.elev : usable(L[b])) add(S.base === 'old' ? S.era < 4 ? `昔の地図（${ERAS[S.era][1]}）` : BN.now : BN[S.base]);
  for (const k of ORDER) if (S.ov[k] && usable(L[k])) add(ON[k]);
}
function want() { const b = baseKey(); if (b === 'elev') { if (HG) L.elev ??= elevCanvas(); } else need(b); for (const k in S.ov) need(k); note(); }
const ovC = document.createElement('canvas'); ovC.width = ovC.height = 1800;
function tex() {
  const x = ovC.getContext('2d'); x.clearRect(0, 0, 1800, 1800); x.imageSmoothingEnabled = false;
  for (const k of ORDER) if (S.ov[k] && L[k]?.c && L[k].st !== 'none') { x.globalAlpha = S.ov[k]; x.drawImage(L[k].c, 0, 0, 1800, 1800); } x.globalAlpha = 1;
  if (!G) return; const b = L[baseKey()]?.c; if (b) G.setTex('map', b); G.setTex('hazMap', ovC, true); G.U.hazA.value = 1;
  if (nearC) G.setTex('nearMap', nearC); G.U.nearOn.value = nearC && S.base === 'photo' ? 1 : 0;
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
const getState = o => o.pointState === 'fail' ? '失敗' : o.fail || o.absent ? '部分欠損' : '成功';
function cardDepth(k) {
  const o = S.res[k], c = { k, n: water[k] }, city = SCH.city?.[k], link = city ? `<a href="${city}" target="_blank" rel="noopener">${SCH.city.name}の公式図</a>` : '';
  if (!o) return { ...c, v: '読みこみ中', d: '', hold: true };
  if (o.pointState === 'absent' && !o.fail) return { ...c, v: 'データなし', d: `この場所の図は、配信元にありません。${link ? link + 'で確かめよう。' : '安全という意味ではありません。'}`, hold: true };
  const j = judge(COV[SCH.coverage[k]] || '不明', getState(o), o.read, CFG.release, c.n);
  const known = SRC[k].legend === 'confirmed', max = !known ? (o.colored ? '色あり' : '色なし') : o.unknown ? '読み取れない色あり' : o.max ? o.max.name : '色なし';
  if (j.hold) return { ...c, v: { 2: '読みこめません', 5: '対象の外', 6: '範囲を未確認', 7: '一部が欠けています', 8: '色の境目', 9: '読み取れません' }[j.row] || '判断しません', d: j.t + '。' + j.b, hold: true };
  if (j.row === 11) return { ...c, v: '色なし', kari: j.prov, d: `500 m以内の最大　${max}。安全という意味ではありません。${link}` };
  return { ...c, v: o.point.name, rgb: o.point.rgb, kari: j.prov, d: `500 m以内の最大　${max}<br>${link}` };
}
function cardSlide() {
  const c = { k: 'slide', n: '土砂災害' }, a = SL.map(k => S.res[k]), nm = k => SRC[k].name, link = SCH.city?.slide ? `<a href="${SCH.city.slide}" target="_blank" rel="noopener">${SCH.city.name}の公式図</a>` : '';
  if (a.some(o => !o)) return { ...c, v: '読みこみ中', d: '', hold: true };
  if (a.some(o => o.pointState === 'fail')) return { ...c, v: '読みこめません', d: judge('不明', '失敗', '判定保留', CFG.release, c.n, false).b, hold: true };
  const none = SL.filter((k, i) => a[i].pointState === 'absent'), part = SL.filter((k, i) => a[i].pointState !== 'absent' && (a[i].fail || a[i].absent)), inn = SL.filter((k, i) => a[i].pointState === 'ok' && a[i].point), near = SL.filter((k, i) => a[i].colored);
  const tail = (none.length ? `${none.map(nm).join('・')}は図がありません。` : '') + (part.length ? `一部の画像がない図：${part.map(nm).join('、')}。` : '');
  if (none.length === 3) return { ...c, v: 'データなし', d: `この場所の図は、配信元にありません。${link}で確かめよう。`, hold: true };
  if (!DEV && SCH.coverage.landslide !== 'inside') return { ...c, v: SCH.coverage.landslide === 'outside' ? '対象の外' : '範囲を未確認', d: '色があってもなくても、この地図だけでは判断しません。', hold: true };
  return { ...c, v: inn.length ? '区域の色あり' : '色なし', kari: DEV, d: (near.length ? `500 m以内に区域の色あり（${near.map(nm).join('、')}）。` : '500 m以内にも区域の色なし。') + tail + (inn.length ? '' : '安全という意味ではありません。') + ' ' + link };
}
const cards = () => [cardDepth('flood'), cardSlide(), cardDepth('inland'), cardDepth('tsunami'), cardDepth('surge'),
  { k: 'shake', n: '地震のゆれやすさ', v: '公式サイトで調べる', d: '<a href="https://www.j-shis.bosai.go.jp/" target="_blank" rel="noopener">J-SHIS（防災科学技術研究所）</a>', hold: true }];
function hz(k) { S.hz = k; S.hint = 0; S.ov = {}; if (k in ON && L[k]?.st !== 'none') S.ov[k] = k === 'slide' ? .95 : .72; want(); }

/* ----- 凡例。表示中の地図と必ず同じにする ----- */
const chip = (bg, t) => `<span><i style="background:${bg}"></i>${t}</span>`, rgb = c => `rgb(${c})`, stripe = (a, b) => `repeating-linear-gradient(${a} 0 2px,${b} 2px 5px)`;
function legends(baseToo) {
  const o = [], on = k => S.ov[k] && L[k]?.c && L[k].st !== 'none', dep = ORDER.filter(k => k in water && on(k)), g = (t, c) => o.push(`<div class="lg"><b>${t}</b>${c}</div>`);
  if (baseToo && S.base === 'elev' && L.elev) g('標高', [...L.elev.seen].sort((a, b) => a - b).map(i => chip(rgb(ELEV[i][1]), elevName(i))).join(''));
  if (dep.length) { const seen = new Set(dep.flatMap(k => [...L[k].seen])), c = DEPTH.filter(q => seen.has(q)); g(`水の深さ（${dep.map(k => ON[k]).join('、')}）`, (c.map(q => chip(rgb(q.rgb), q.name)).join('') || '<span>この範囲に色はありません</span>') + (dep.some(k => L[k].odd) ? '<span>（凡例と一致しない色もあります）</span>' : '')); }
  if (on('slide')) g('土砂災害', [...L.slide.seen].map(q => chip(rgb(q.rgb), q.name)).join('') || '<span>この範囲に色はありません</span>');
  if (on('land')) g('土地の成り立ち', LAND.filter(q => L.land.seen.has(q)).map(q => chip(rgb(q.rgb), q.name)).join('') + chip(stripe('#5b8ddb', '#fff'), '旧河道・旧流路（昔の川）') + chip(stripe('#d06a30', '#ffff66'), '盛土地・埋立地') + `<a href="${SRC.land.legendUrl}" target="_blank" rel="noopener">公式の凡例</a>`);
  return o.join('');
}

/* ----- 部品 ----- */
const TB = [['risk', '災害リスク'], ['lay', '重ねて調べる'], ['sum', '説明する'], ['cmp', 'くらべる']];
function warn() {
  const word = { near: '航空写真（学校のまわり）', c_slide: '土砂災害', pale: '今の地図' }, nm = k => word[k] || ON[k] || ON[k.replace('c_', '')] || SRC[k]?.name || k, b = baseKey(), shown = k => k === 'dem' || k.startsWith('c_') && !(S.ov[k.slice(2)] && S.n[k.slice(2)]?.fail) || k === b || k === 'near' && b === 'photo' || S.ov[k];
  const bad = Object.entries(S.n).filter(([k, n]) => n.fail && shown(k)), gone = ['dem', b, ...Object.keys(S.ov)].filter(k => S.n[k]?.absent);
  const t = !bad.length ? '' : `<div class="note"><span><b>${bad.some(([, n]) => n.ok) ? '地図の一部が欠けています' : Object.values(S.n).some(n => n.ok) ? '一部の地図を読みこめませんでした' : '地図を読みこめませんでした'}</b>　${bad.map(([k, n]) => `${nm(k)} ${n.fail}枚`).join('、')}。${bad.some(([k]) => !k.startsWith('c_')) ? '灰色のななめ線は、データがない部分です。' : ''}災害が起きないという意味ではありません。</span><button class="go" data-a="retry">もう一度読みこむ</button></div>`;
  return [t, !bad.length && gone.length ? `　／　配信元に画像がない部分：${gone.map(k => k === 'slide' && L.slide?.m ? `土砂災害${SL.some((q, i) => !L.slide.m[i].n.ok) ? `（${SL.filter((q, i) => !L.slide.m[i].n.ok).map(q => SRC[q].name).join('・')}は図なし）` : ''}` : `${nm(k)} ${S.n[k].absent}枚`).join('、')}` : ''];
}
function pan() {
  const p = $('pan'), y = p.scrollTop, q = Q[S.hz]; p.hidden = S.v === 'home'; if (p.hidden) return; const [bad, miss] = warn();
  const bar = `<div class="bar" role="tablist">${TB.map(([k, t]) => `<button role="tab" data-v="${k}" aria-selected="${k === S.v}" ${k === 'cmp' ? 'disabled title="次の段階（S4-4）で作ります"' : ''}>${t}</button>`).join('')}<button class="x" data-a="fold" aria-expanded="${!S.fold}">${S.fold ? '開く' : 'たたむ'}</button></div>`;
  let b = '';
  if (S.v === 'risk') b = `<div class="risk">${cards().map(r => `<div class="${r.k === S.hz ? 'on' : ''}" data-card="${r.k}"><button data-h="${r.k}" aria-pressed="${r.k === S.hz}"><span class="n">${r.n}</span><span class="v ${r.hold ? 'q' : ''}">${r.rgb ? `<i style="background:rgb(${r.rgb})"></i>` : ''}${r.v}${r.kari ? KARI : ''}</span></button><span class="d">${r.d}</span></div>`).join('')}</div>
<div class="why"><h2>${q.w}</h2>${legends()}<button class="go" data-v="lay">地図を重ねて調べる</button></div>${bad}<p class="s">「色なし」は安全の意味ではありません。避難の判断は市町村の最新のハザードマップで。資料：${q.src}${S.hz in ON && L[S.hz]?.st === 'none' ? '。この7 km四方には、配信元に図がありません' : ''}　／　高さは${S.mag}倍に強調　／　白い輪は学校から500 m${EMB && !NET ? `　／　標高・写真・洪水などは${EMB.date}に取得し、内蔵した画像` : ''}${DEV ? '　／　「仮」は位置と対象範囲が未確認の値' : ''}${miss}</p>`;
  if (S.v === 'lay') {
    const none = Object.keys(ON).filter(k => L[k]?.st === 'none'), act = Object.keys(ON).filter(k => S.ov[k]), mixd = act.length > 1 || act.length && S.base === 'elev';
    const ov = `<div class="chips">${Object.keys(ON).map(k => `<button data-o="${k}" aria-pressed="${!!S.ov[k]}" ${none.includes(k) ? 'disabled' : ''}>${ON[k]}</button>`).join('')}</div>${none.length ? `<p class="s">${none.map(k => ON[k]).join('・')}：この範囲の図は、配信元にありません</p>` : ''}${act.map(k => `<div class="ov"><label for="op-${k}">${ON[k]}のこさ</label><input type="range" id="op-${k}" data-p="${k}" min="20" max="100" value="${Math.round(S.ov[k] * 100)}"><span id="pc-${k}">${L[k]?.st === 'load' ? '…' : Math.round(S.ov[k] * 100) + '%'}</span></div>`).join('')}`;
    b = `<div class="lay"><div><h3>下にしく地図（1つ）</h3><div class="chips">${Object.entries(BN).map(([k, t]) => `<button data-b="${k}" aria-pressed="${S.base === k}">${t}</button>`).join('')}</div>${S.base === 'old' ? `<label class="s" for="era">年代　<b id="eraN">${ERAS[S.era][1]}</b></label><input type="range" id="era" min="0" max="4" step="1" value="${S.era}" aria-valuetext="${ERAS[S.era][1]}">${isOld() ? '<p class="s">土地の高さは今の地形です。年代は図によって少しちがいます。</p>' : ''}` : ''}<h3 class="g">高さの強調</h3><div class="chips">${[1, 3, 5, 10].map(m => `<button data-g="${m}" aria-pressed="${S.mag === m}">${m}倍</button>`).join('')}</div></div>
<div><h3>上に重ねる地図（いくつでも）</h3>${ov}<div id="lgs">${legends(true)}</div>${mixd ? '<p class="s">重ねると色がまざります。こさを変えて、凡例と見くらべよう。</p>' : ''}</div>
<div><h3>${q.w}</h3><div class="chips">${q.r.map(([a, k, t]) => `<button data-t="${a},${k}">${t}で見る</button>`).join('')}<button data-a="hint">ヒント</button></div>${S.hint ? `<p class="note">${q.h[(S.hint - 1) % q.h.length]}</p>` : ''}<svg id="prof" role="img" aria-label="学校を通る東西の断面図"></svg><p class="s" id="profN"></p></div></div>
${bad}<p class="s">地形をタップすると、その場所の高さと土地の種類が出ます。資料：${[S.base === 'photo' ? '航空写真（撮影年は場所でちがう）' : S.base === 'now' || S.base === 'old' && !isOld() ? '地理院タイル 淡色地図' : isOld() ? `今昔マップ on the web（${ERAS[S.era][1]}）` : '標高タイル', ...ORDER.filter(k => S.ov[k]).map(k => k === 'land' ? '治水地形分類図' : Q[k].src)].join('、')}　／　高さは${S.mag}倍に強調${miss}</p>`;
  }
  if (S.v === 'sum') b = `<div class="why"><h2>${q.w}</h2></div><p class="s">見た地図：${S.used.join('、')}</p><div class="two"><label for="txt">地図から分かったことと、その理由<textarea id="txt" placeholder="昔の地図と標高を重ねると…">${esc(S.txt)}</textarea></label><label for="lim">この地図だけでは分からないこと<textarea id="lim">${esc(S.lim)}</textarea></label></div><div class="why"><button class="go" data-a="copy">まとめをコピー</button><span class="s" id="cp" role="status">書いた文は、この端末の中だけにあります。ページを閉じると消えるので、コピーしてプリントに貼ろう。</span></div>`;
  p.innerHTML = bar + (S.fold ? '' : b); p.scrollTop = y; prof();
}
/** 学校を通る東西の断面 */
function prof() {
  const s = $('prof'); if (!s) return; const w = s.clientWidth, h = 104, n = 280, hs = Array.from({ length: n + 1 }, (_, i) => H(i / n * N, P.y)), r = HG && sectionRange(hs); if (!r || !w) { $('profN').textContent = '標高を読みこめないため、断面図は出せません。'; s.innerHTML = ''; return; }
  const X = i => 28 + i / n * (w - 36), V = v => h - 18 - (cl(v, r.lo, r.hi) - r.lo) / 30 * (h - 34), t = (x, y, m, a = 'middle') => `<text x="${x}" y="${y}" font-size="12" text-anchor="${a}">${m}</text>`, sx = X(P.x / N * n); let d = '', a = '', run = [];
  const flush = () => { if (run.length > 1) { const l = run.map((i, q) => (q ? 'L' : 'M') + X(i).toFixed(1) + ' ' + V(hs[i]).toFixed(1)).join(''); d += l; a += `${l}L${X(run[run.length - 1]).toFixed(1)} ${h - 18}L${X(run[0]).toFixed(1)} ${h - 18}Z`; } run = []; };
  hs.forEach((v, i) => Number.isFinite(v) ? run.push(i) : flush()); flush();
  const marks = (SCH.area.section || []).map(m => [m.name, X(lonlat(m.lon, SCH.lat)[0] / N * n)]);
  s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.innerHTML = `<path d="${a}" fill="#cfe2d5"/><path d="${d}" fill="none" stroke="#0b5d3b" stroke-width="2"/><path d="M${sx} 14V${h - 18}" stroke="#d13a08" stroke-width="2"/>${t(sx, 11, isOld() ? '今の学校' : '学校')}${marks.map(([m, x]) => t(x, h - 4, m)).join('')}${t(28, h - 4, '西', 'start')}${t(w - 6, h - 4, '東', 'end')}${t(24, V(r.hi) + 4, r.hi, 'end')}${t(24, V(r.lo) + 4, r.lo, 'end')}`;
  $('profN').textContent = `学校を通る東西の断面（7 km、たての数字は標高 m）。高さは横の約${Math.round((h - 34) / 30 / ((w - 36) / (N * 1000)) / 5) * 5}倍に強調${r.cut ? `。${r.hi} mより高い所は省略` : ''}`;
}
/* ----- タップした場所 ----- */
const readAt = (k, q) => { const o = L[k]; if (!o || o.st === 'load') return '読みこみ中'; if (o.st === 'none') return '図がない'; if (o.st === 'fail') return '読みこめません'; return k === 'slide' ? zoneAt(o, q) : k === 'land' ? landAt(o, q) : depthAt(o, q); };
function depthAt(o, q) { if (!DEV) return '範囲を未確認'; const p = o.m[0].at(q.x, q.y); if (typeof p === 'string') return p === 'absent' ? '図がない所' : '読みこめません'; const c = depthClass(...p); return c ? (c.hold ? '読み取れない色' : c.name) + KARI : 'なし' + KARI; }
function landAt(o, q) { const [i, j] = A.px(q.x, q.y, o.m[0].z).map(Math.floor), c = landClass(o.m[0].px, i, j); return c === 'absent' ? '図がない所' : c === 'fail' ? '読みこめません' : c ? c.name : '境目か模様の所。凡例と見くらべよう'; }
function zoneAt(o, q) {
  if (!DEV) return '範囲を未確認'; const p = o.m.map(m => m.at(q.x, q.y)), hit = p.map((v, i) => typeof v === 'string' || !v[3] ? '' : zones(SL[i]).find(c => v[3] === 255 && c.rgb.every((x, n) => x === v[n]))?.name || SRC[SL[i]].name + '（区域のふち）').filter(Boolean);
  return hit.length ? hit.join('、') + KARI : p.includes('fail') ? '一部を読みこめません' : p.every(v => v === 'absent') ? '図がない所' : 'なし' + KARI;
}
function pop() {
  const o = $('pop'), q = S.probe; o.hidden = !q || S.v === 'home'; if (o.hidden) return; const h = H(q.x, q.y), z = h - S.ele, k = S.hz !== 'flood' && S.hz in ON ? S.hz : null;
  o.innerHTML = `<button data-a="unprobe" aria-label="調べた場所を消す">×</button><b>調べた場所</b><br>${Number.isFinite(h) ? `標高 約${h.toFixed(1)} m${Number.isFinite(z) ? `<br>学校より${Math.abs(z) < .15 ? 'ほぼ同じ高さ' : Math.abs(z).toFixed(1) + ' m ' + (z > 0 ? '高い' : '低い')}${KARI}` : ''}` : '標高のデータなし'}<br>土地：${readAt('land', q)}<br>洪水の色：${readAt('flood', q)}${k ? `<br>${ON[k]}の色：${readAt(k, q)}` : ''}`;
}
function head() {
  const on = S.v !== 'home', old = isOld(); $('nav').hidden = !on;
  $('ttl').innerHTML = on ? `<button data-a="home">‹ 学校をさがす</button><h1>${SCH.name}</h1>${DEV ? '<span class="dev">開発版・位置は仮</span>' : ''}${old ? `<br><a class="dev kj" href="https://ktgis.net/kjmapw/" target="_blank" rel="noopener">${ERAS[S.era][1]}　今昔マップ on the web</a>` : ''}` : '';
  const has = S.hz in ON && L[S.hz]?.st !== 'none';
  $('ctl').innerHTML = !on ? '' : `<div class="seg" role="group" aria-label="見る場所">${[['all', '全体'], ['sch', '学校'], ['riv', '川ぞい'], ['top', '真上']].map(([k, t]) => `<button data-w="${k}" aria-pressed="${S.view === k}">${t}</button>`).join('')}</div><div class="seg"><button data-a="haz" aria-pressed="${has && !!S.ov[S.hz]}" ${has ? '' : 'disabled'}>ハザード</button><button data-a="names" aria-pressed="${S.names && !old}" ${old ? 'disabled title="今の地名なので、昔の地図では出しません"' : ''}>名前</button>${DEV ? '<button data-b2="open">端末の試験</button>' : ''}</div>`;
  pop();
}
function home() {
  const h = $('home'); h.hidden = S.v !== 'home'; if (h.hidden) return;
  h.innerHTML = `<div><h1>学校の土地を、立体で見わたそう</h1><button data-a="open">${SCH.name}<span>地図を見られます</span></button>${CFG.later.map(n => `<button disabled>${n}<span>準備中（S4-4で追加）</span></button>`).join('')}${DEV ? '<div><span class="dev">開発版・位置は仮</span></div>' : ''}</div>`;
}
function all() { home(); pan(); head(); draw(); }

/* ----- 描く ----- */
let W = 0, HH = 0, rq = 0, tw = 0; const draw = () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; paint(); }); };
const Y = (x, y) => h0(x, y) * .001 * S.mag, offY = () => { const p = $('pan'); return p.hidden ? 0 : (p.offsetHeight + 10 - (W < 760 ? 230 : 0)) / 2; };
function setCam() {
  const c = G.cam, w = W, h = HH, t = [cam.x - N / 2, Y(cam.x, cam.y), cam.y - N / 2], d = cam.d * (w / h < 1 ? 1.35 : 1); c.aspect = w / h;
  c.position.set(t[0] + d * Math.sin(cam.ph) * Math.sin(cam.th), t[1] + d * Math.cos(cam.ph), t[2] + d * Math.sin(cam.ph) * Math.cos(cam.th));
  const gx = c.position.x + N / 2, gy = c.position.z + N / 2, g = gx > 0 && gy > 0 && gx < N && gy < N ? Y(gx, gy) + .05 : .02; if (c.position.y < g) c.position.y = g;
  c.up.set(0, 1, 0); c.lookAt(...t); c.setViewOffset(w, h, 0, offY(), w, h); c.updateProjectionMatrix(); c.updateMatrixWorld();
}
function paint() {
  W = app.clientWidth; HH = app.clientHeight; if (!W) return; $('tags').textContent = '';
  $('nav').querySelector('[data-z=n]').style.transform = `rotate(${cam.th}rad)`;
  fl.hidden = !!G; if (!G) { if (noGL) flat(); return; }
  G.grp.scale.y = S.mag; if (G.w !== W || G.h !== HH) G.R.setSize(G.w = W, G.h = HH, false); setCam(); G.R.render(G.sc, G.cam);
  if (S.v !== 'home') labels((x, y) => { const v = new THREE.Vector3(x - N / 2, Y(x, y) + .02, y - N / 2).project(G.cam); return v.z > 1 ? null : [(v.x + 1) / 2 * W, (1 - v.y) / 2 * HH]; });
}
const schTag = () => isOld() ? `今の${short}の場所${DEV ? '（仮）' : ''}` : `${short}　標高 <b>${Number.isFinite(S.ele) ? S.ele.toFixed(1) : '—'}</b> ${Number.isFinite(S.ele) ? 'm' : '（データなし）'}${DEV ? '（仮）' : ''}`;
function labels(pos) {
  const put = (html, x, y, cls, lift) => {
    const q = pos(x, y); if (!q || q[0] < 0 || q[0] > W || q[1] < 0 || q[1] > HH) return; const e = document.createElement('div'); e.className = 'tag ' + cls; e.innerHTML = html; $('tags').append(e);
    const hw = e.offsetWidth / 2, sc = !!cls, top = q[1] - e.offsetHeight - lift; if (!sc && (q[0] - hw < 4 || q[0] + hw > W - 4 || top < (W < 760 ? 210 : 8))) { e.remove(); return; }
    e.style.transform = `translate(${cl(q[0] - hw, 4, W - hw * 2 - 4)}px,${top}px)`;
    if (cls === 'pt') { const r = e.getBoundingClientRect(), m = $('tags').querySelector('.sc')?.getBoundingClientRect(); if (m && r.right > m.left - 4 && r.left < m.right + 4 && r.bottom > m.top - 4 && r.top < m.bottom + 4) { e.classList.add('dn'); e.style.transform = `translate(${cl(q[0] - hw, 4, W - hw * 2 - 4)}px,${q[1] + 16}px)`; } } // 学校の札と重なるときは下に出す
    if (!sc) { const r = e.getBoundingClientRect(); for (const k of $('tags').querySelectorAll('.sc,.pt')) { const m = k.getBoundingClientRect(); if (r.right > m.left - 4 && r.left < m.right + 4 && r.bottom + 16 > m.top && r.top < m.bottom + 4) { e.remove(); break; } } }
  };
  put(schTag(), P.x, P.y, 'sc', 26); if (S.probe) { put('調べた場所', S.probe.x, S.probe.y, 'pt', 16); const q = pos(S.probe.x, S.probe.y); $('pop').classList.toggle('hi', !!q && q[1] > (222 + $('pan').offsetTop) / 2); }
  if (S.names && !isOld()) for (const n of SCH.area.names) { const [x, y] = lonlat(n.lon, n.lat); if (x > 0 && y > 0 && x < N && y < N) put(n.name, x, y, '', 16); }
}
/* 立体を出せない端末では、同じ地図を平面で見せる */
const flatK = () => Math.max(60, W / cam.d * 1.2);
function flat() {
  const r = Math.min(devicePixelRatio || 1, 2); fl.width = W * r; fl.height = HH * r; const c = fl.getContext('2d'); if (!c) return; c.scale(r, r);
  const k = flatK(), q = k * N, l = W / 2 - cam.x * k, t = HH / 2 - offY() - cam.y * k, b = L[baseKey()]?.c; c.fillStyle = '#d5e2d9'; c.fillRect(0, 0, W, HH);
  if (b) c.drawImage(b, l, t, q, q); if (nearC && S.base === 'photo') c.drawImage(nearC, l + NEAR[0] * k, t + NEAR[1] * k, (NEAR[2] - NEAR[0]) * k, (NEAR[3] - NEAR[1]) * k);
  c.imageSmoothingEnabled = false; c.drawImage(ovC, l, t, q, q);
  c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(l + P.x * k, t + P.y * k, .5 * k, 0, 7); c.stroke(); c.fillStyle = '#12261d'; c.beginPath(); c.arc(l + P.x * k, t + P.y * k, 7, 0, 7); c.fill();
  if (S.v !== 'home') labels((x, y) => [l + x * k, t + y * k]);
}
/** 画面の点 → 地面（km）。地形の外は null */
function pick(px, py) {
  const inn = (x, y) => x >= 0 && y >= 0 && x <= N && y <= N;
  if (!G) { const k = flatK(), x = cam.x + (px - W / 2) / k, y = cam.y + (py - (HH / 2 - offY())) / k; return inn(x, y) ? { x, y } : null; }
  setCam(); const a = new THREE.Vector3(px / W * 2 - 1, 1 - py / HH * 2, .5).unproject(G.cam), o = G.cam.position, d = a.sub(o).normalize(); let was = 0;
  for (let t = .02; t < 40; t += .01) { const x = o.x + d.x * t + N / 2, y = o.z + d.z * t + N / 2; if (!inn(x, y)) { was = t; continue; } if (o.y + d.y * t < Y(x, y)) { let p = was, q = t; for (let i = 0; i < 12; i++) { const m = (p + q) / 2, mx = o.x + d.x * m + N / 2, my = o.z + d.z * m + N / 2; if (inn(mx, my) && o.y + d.y * m < Y(mx, my)) q = m; else p = m; } return { x: o.x + d.x * q + N / 2, y: o.z + d.z * q + N / 2 }; } was = t; }
  return null;
}
function probe(q) { S.probe = q; need('land'); need('flood'); if (S.hz in ON) need(S.hz); head(); draw(); }

/* ----- 読みこむ ----- */
const frame = () => Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), new Promise(r => setTimeout(r, 400))]); // 画面に出るまで待つ
let done = 0, total = 0; const tick = () => { done++; const p = $('load').querySelector('progress'); if (p) { p.max = total; p.value = done; } };
function loading(t) { const e = $('load'); e.hidden = !t; if (t) e.innerHTML = `${t}<progress max="${total}" value="${done}"></progress>`; }
async function load() {
  const T0 = performance.now(), c500 = [P.x - .5, P.y - .5, P.x + .5, P.y + .5], mark = k => S.t[k] = Math.round(performance.now() - T0), b0 = baseKey();
  for (const k in L) if (S.n[k]?.fail) { delete L[k]; delete S.n[k]; } for (const k in S.n) if (k.startsWith('c_') || k === 'near' || k === 'dem') delete S.n[k];
  done = 0; const m = A.mpp * .0015, dl = A.tiles(14, -m, -m, N + m, N + m); total = dl.length + A.tiles(SRC.photo.z).length + A.tiles(SRC.flood.zShow).length;
  loading('地形と地図を読みこんでいます');
  // 立体は標高がそろってから作る。写真と洪水は届いた分から重ねる
  const demP = raster('dem', 14, dl, tick).then(d => {
    S.dem = d; S.n.dem = d.n; const [x, y] = A.px(P.x, P.y); S.ele = demAt(Math.floor(x), Math.floor(y)); if (d.n.ok) heights(); delete L.elev; mark('dem');
    if (!noGL && !G && d.n.ok) { try { G = makeScene(cv, A, H, NEAR); S.holes = G.holes; } catch (e) { G = null; noGL = true; console.warn('立体を出せないため平面にします', e.message); } }
    if (!d.n.ok) noGL = true; if (S.base === 'elev') want(); tex(); all(); frame().then(() => mark('scene'));
  });
  const phP = b0 === 'elev' ? null : need(b0, tick).then(() => mark('photo')), ovP = Promise.all(Object.keys(S.ov).map(k => need(k, tick))).then(() => mark('flood'));
  // 一覧の読取り。学校の印と半径500 mにかかる画像だけ
  const rd = ['flood', 'inland', 'tsunami', 'surge', ...SL].map(async k => {
    const g = await raster(k, 14, A.tiles(14, ...c500)), [x, y] = A.px(P.x, P.y); S.res[k] = survey(g.px, x, y, A.mpp, SRC[k].legend === 'confirmed' ? DEPTH : null);
    if (k !== 'flood' && g.n.fail) { const q = SL.includes(k) ? 'c_slide' : 'c_' + k, o = S.n[q]; S.n[q] = o ? { ok: o.ok + g.n.ok, absent: o.absent + g.n.absent, fail: o.fail + g.n.fail } : g.n; } if (S.v === 'risk') pan(); draw();
  });
  await Promise.all([demP, phP, ovP]); loading(''); await frame(); mark('shown');
  await Promise.all([...rd, mosaic('photo', A, SRC.photo.zNear, NEAR, () => {}, true).then(r => { S.n.near = r.n; if (!r.n.fail) { nearC = r.canvas; tex(); } })]);
  await frame(); mark('all'); S.first ??= Object.assign(Object.fromEntries(Object.entries(S.t).map(([k, v]) => [k, v + T0])), { hidden: S.hid }); all(); benchPanel(); document.documentElement.dataset.ready = '1';
}

/* ----- 操作 ----- */
function fly(k, t = at(k)) {
  S.view = k; cancelAnimationFrame(tw); const f = { ...cam }; f.th = Math.atan2(Math.sin(f.th - t.th), Math.cos(f.th - t.th)) + t.th;
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { Object.assign(cam, t); draw(); return; }
  const s = performance.now(), go = n => { const q = ss((n - s) / 900); for (const i in t) cam[i] = mix(f[i], t[i], q); paint(); if (q < 1) tw = requestAnimationFrame(go); }; tw = requestAnimationFrame(go);
}
const zoom = f => { cam.d = cl(cam.d * f, .7, 16); draw(); }, show = () => { want(); tex(); all(); };
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} a.remove(); return ok; } }
const report = () => ['【問い】' + Q[S.hz].w, '【見た地図】' + S.used.join('、'), '【分かったこと】' + S.txt, '【分からないこと】' + S.lim, '【出典】地理院タイル、ハザードマップポータルサイト' + (S.used.some(t => t.startsWith('昔の地図')) ? '、今昔マップ on the web' : '') + 'を加工して作成'].join('\n');
app.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) { const c = e.target.closest('[data-card]'); if (c && !e.target.closest('a')) c.querySelector('button').click(); return; } if (b.disabled) return; const d = b.dataset; let f = '';
  if (d.v) { S.v = d.v; S.fold = false; f = `[data-v="${d.v}"]`; all(); $('pan').scrollTop = 0; }
  else if (d.h) { hz(d.h); f = `[data-h="${d.h}"]`; tex(); all(); }
  else if (d.b) { S.base = d.b; f = `[data-b="${d.b}"]`; show(); }
  else if (d.o) { if (S.ov[d.o]) delete S.ov[d.o]; else S.ov[d.o] = .72; f = `[data-o="${d.o}"]`; show(); }
  else if (d.t) { const [a, k] = d.t.split(','); if (S.ov[S.hz]) S.ov[S.hz] = .36; if (a === 'base') { S.base = k; delete S.ov.land; } else S.ov[k] = .8; f = `[data-t="${d.t}"]`; show(); }
  else if (d.g) { S.mag = +d.g; f = `[data-g="${d.g}"]`; all(); }
  else if (d.w) { fly(d.w); head(); f = `[data-w="${d.w}"]`; }
  else if (d.z) { if (d.z === 'n') { fly('', { ...cam, th: 0 }); head(); } else if (d.z === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); else zoom(d.z === '+' ? .8 : 1.25); }
  else if (d.a === 'home') { S.v = 'home'; Object.assign(cam, at('all')); S.view = 'all'; all(); }
  else if (d.a === 'open') { S.v = 'risk'; all(); }
  else if (d.a === 'fold') { S.fold = !S.fold; pan(); draw(); f = '[data-a=fold]'; }
  else if (d.a === 'haz') { if (S.ov[S.hz]) delete S.ov[S.hz]; else S.ov[S.hz] = S.hz === 'slide' ? .95 : .72; show(); f = '[data-a=haz]'; }
  else if (d.a === 'names') { S.names = !S.names; head(); draw(); f = '[data-a=names]'; }
  else if (d.a === 'hint') { S.hint++; pan(); f = '[data-a=hint]'; }
  else if (d.a === 'unprobe') { S.probe = null; head(); draw(); }
  else if (d.a === 'copy') copyText(report()).then(ok => { if (ok) S.saved = true; $('cp').textContent = ok ? 'コピーしました。プリントに貼りつけられます。' : 'コピーできませんでした。文を選んでコピーしてください。'; });
  else if (d.a === 'retry') { if (!G) noGL = new URLSearchParams(location.search).has('flat'); S.res = {}; load().then(() => { want(); tex(); all(); }); }
  if (f) app.querySelector(f)?.focus({ preventScroll: true });
});
app.addEventListener('input', e => {
  const i = e.target; if (i.id === 'txt') { S.txt = i.value; S.saved = false; } if (i.id === 'lim') { S.lim = i.value; S.saved = false; }
  if (i.dataset.p && S.ov[i.dataset.p]) { S.ov[i.dataset.p] = i.value / 100; $('pc-' + i.dataset.p).textContent = i.value + '%'; tex(); draw(); }
  if (i.id === 'era') { S.era = +i.value; show(); $('era').focus(); }
});
addEventListener('beforeunload', e => { if (!S.saved && (S.txt || S.lim)) { e.preventDefault(); e.returnValue = ''; } });
const pt = new Map(); let gap = 0, mv = 0;
cv.addEventListener('pointerdown', e => { cancelAnimationFrame(tw); try { cv.setPointerCapture(e.pointerId); } catch {} if (!pt.size) mv = 0; pt.set(e.pointerId, [e.clientX, e.clientY]); if (pt.size > 1) mv = 99; gap = 0; });
cv.addEventListener('pointermove', e => {
  const a = pt.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; if (!dx && !dy) return; mv += Math.abs(dx) + Math.abs(dy); pt.set(e.pointerId, [e.clientX, e.clientY]);
  if (pt.size === 2) { const [p, q] = [...pt.values()], l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (gap) cam.d = cl(cam.d * gap / l, .7, 16); gap = l; move(dx / 2, dy / 2); }
  else if (e.buttons === 2 || e.shiftKey || !G) move(dx, dy); else { cam.th -= dx * .006; cam.ph = cl(cam.ph - dy * .005, .02, 1.42); } S.view = ''; draw();
});
function move(dx, dy) { const k = G ? cam.d * .0011 : 1 / flatK(), s = G ? Math.sin(cam.th) : 0, c = G ? Math.cos(cam.th) : 1; cam.x = cl(cam.x - (dx * c + dy * s) * k, .2, N - .2); cam.y = cl(cam.y - (dy * c - dx * s) * k, .2, N - .2); }
const up = e => {
  if (!pt.delete(e.pointerId)) return; if (e.type === 'pointerup' && mv < 7 && !pt.size && e.button === 0 && S.v !== 'home') { const r = cv.getBoundingClientRect(), q = pick(e.clientX - r.left, e.clientY - r.top); if (q) return probe(q); } if (!S.view) head();
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .001)); }, { passive: false });
cv.addEventListener('keydown', e => { const k = { ArrowLeft: [.1, 0], ArrowRight: [-.1, 0], ArrowUp: [0, -.08], ArrowDown: [0, .08] }[e.key]; if (k) { cam.th += k[0]; cam.ph = cl(cam.ph + k[1], .02, 1.42); e.preventDefault(); draw(); } else if (e.key === '+' || e.key === '-') zoom(e.key === '+' ? .85 : 1.18); else if (e.key === 'Enter') { const q = pick(W / 2, HH / 2 - offY()); if (q) probe(q); } });
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); });
const ro = new ResizeObserver(() => { prof(); draw(); }); ro.observe(app); ro.observe($('pan'));
$('rel').textContent = DEV ? `開発版・位置は仮　${CFG.stage}` : '防災ラボ'; $('cred').innerHTML = '出典（加工して作成）：' + CFG.credits.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join('、');
globalThis.BL = { S, L, cam, H, pick, report, get gl() { return !!G; }, survey: k => S.res[k] };
S.hid = document.hidden; document.addEventListener('visibilitychange', () => { if (document.hidden) S.hid = true; });
S.v = 'risk';
