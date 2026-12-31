/* ===== 画面。S4-1：厚木清南1校、全体をつかむ画面だけ ===== */
const $ = i => document.getElementById(i), mix = (a, b, t) => a + (b - a) * t, cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = t => (t = cl(t), t * t * (3 - 2 * t));
const DEV = CFG.release === 'dev', KARI = DEV ? '<span class="kari">仮</span>' : '', SCH = CFG.schools[0], A = makeArea(SCH, SCH.area), N = A.N, P = A.school, MAG = 5;
const cv = $('gl'), fl = $('fl'), app = $('app');
const S = { v: 'home', haz: true, names: true, fold: false, view: 'all', load: null, n: {}, res: {}, ele: NaN, dem: null, t: {} };
const views = SCH.area.views, at = k => { const o = views[k].offsetKm || { east: 0, north: 0 }; return { th: views[k].th, ph: views[k].ph, d: views[k].d, x: k === 'all' || k === 'top' ? N / 2 : P.x + o.east, y: k === 'all' || k === 'top' ? N / 2 : P.y - o.north }; };
const cam = at('all'), half = CFG.sources.photo.nearKm / 2, NEAR = [cl(P.x - half, 0, N), cl(P.y - half, 0, N), cl(P.x + half, 0, N), cl(P.y + half, 0, N)];
let G = null, baseC = null, hazC = null, nearC = null, noGL = new URLSearchParams(location.search).has('flat');

/* ----- 標高 ----- */
const demAt = (i, j) => { const p = S.dem.px(i, j); return typeof p === 'string' ? NaN : demValue(...p); };
function H(x, y) { // なめらかに読む（立体用）。欠測は NaN
  if (!S.dem) return 0; let [a, b] = A.px(cl(x, 0, N), cl(y, 0, N)); a -= .5; b -= .5; const i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j;
  return mix(mix(demAt(i, j), demAt(i + 1, j), u), mix(demAt(i, j + 1), demAt(i + 1, j + 1), u), v);
}
const h0 = (x, y) => { const h = H(x, y); return Number.isFinite(h) ? h : 0; };

/* ----- 災害リスク一覧 ----- */
const water = { flood: '川の洪水', inland: '雨水の浸水', tsunami: '津波', surge: '高潮' }, SL = ['slide1', 'slide2', 'slide3'];
const getState = o => o.pointState === 'fail' ? '失敗' : o.fail || o.absent ? '部分欠損' : '成功';
function cardDepth(k) {
  const o = S.res[k], c = { k, n: water[k] }, city = SCH.city?.[k], link = city ? `<a href="${city}" target="_blank" rel="noopener">${SCH.city.name}の公式図</a>` : '';
  if (!o) return { ...c, v: '読みこみ中', d: '', hold: true };
  if (o.pointState === 'absent' && !o.fail) return { ...c, v: 'データなし', d: `この場所の図は、配信元にありません。${link ? link + 'で確かめよう。' : '安全という意味ではありません。'}`, hold: true };
  const j = judge(COV[SCH.coverage[k]] || '不明', getState(o), o.read, CFG.release, c.n);
  const known = CFG.sources[k].legend === 'confirmed', max = !known ? (o.colored ? '色あり' : '色なし') : o.unknown ? '読み取れない色あり' : o.max ? o.max.name : '色なし';
  if (j.hold) return { ...c, v: { 2: '読みこめません', 5: '対象の外', 6: '範囲を未確認', 7: '一部が欠けています', 8: '色の境目', 9: '読み取れません' }[j.row] || '判断しません', d: j.t + '。' + j.b, hold: true };
  if (j.row === 11) return { ...c, v: '色なし', kari: j.prov, d: `500 m以内の最大　${max}。安全という意味ではありません。${link}` };
  return { ...c, v: o.point.name, rgb: o.point.rgb, kari: j.prov, d: `500 m以内の最大　${max}<br>${link}` };
}
function cardSlide() {
  const c = { k: 'slide', n: '土砂災害' }, a = SL.map(k => S.res[k]), nm = k => CFG.sources[k].name, link = SCH.city?.slide ? `<a href="${SCH.city.slide}" target="_blank" rel="noopener">${SCH.city.name}の公式図</a>` : '';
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

/* ----- 部品 ----- */
const TB = [['risk', '災害リスク'], ['lay', '重ねて調べる'], ['sum', '説明する'], ['cmp', 'くらべる']];
function pan() {
  const p = $('pan'), y = p.scrollTop; p.hidden = S.v === 'home'; if (p.hidden) return;
  const bar = `<div class="bar" role="tablist">${TB.map(([k, t]) => `<button role="tab" aria-selected="${k === 'risk'}" ${k === 'risk' ? '' : 'disabled title="次の段階（S4-3、S4-4）で作ります"'}>${t}</button>`).join('')}<button class="x" data-a="fold" aria-expanded="${!S.fold}">${S.fold ? '開く' : 'たたむ'}</button></div>`;
  const f = S.n.flood, bad = Object.entries(S.n).filter(([, n]) => n.fail), gone = ['dem', 'photo', 'flood'].filter(k => S.n[k]?.absent);
  const word = { near: '航空写真（学校のまわり）', slide: '土砂災害' }, nm = k => word[k] || CFG.sources[k]?.name || k;
  let note = '';
  if (bad.length) note = `<div class="note"><span><b>${bad.some(([, n]) => n.ok) ? '地図の一部が欠けています' : Object.values(S.n).some(n => n.ok) ? '一部の地図を読みこめませんでした' : '地図を読みこめませんでした'}</b>　${bad.map(([k, n]) => `${nm(k)} ${n.fail}枚`).join('、')}。${bad.some(([k]) => ['dem', 'photo', 'flood', 'near'].includes(k)) ? '灰色のななめ線は、データがない部分です。' : ''}災害が起きないという意味ではありません。</span><button class="go" data-a="retry">もう一度読みこむ</button></div>`;
  const miss = !bad.length && gone.length ? `　／　配信元に画像がない部分：${gone.map(k => `${nm(k)} ${S.n[k].absent}枚`).join('、')}` : '';
  const seen = new Set(S.show || []), lg = DEPTH.filter(c => seen.has(c.id)), odd = S.odd;
  const b = `<div class="risk">${cards().map(r => `<div class="${r.k === 'flood' && S.haz ? 'on' : ''}" data-card="${r.k}"><span class="n">${r.n}</span><span class="v ${r.hold ? 'q' : ''}">${r.rgb ? `<i style="background:rgb(${r.rgb})"></i>` : ''}${r.v}${r.kari ? KARI : ''}</span><span class="d">${r.d}</span></div>`).join('')}</div>
<div class="why"><h2>川から離れているのに、なぜ浸水が想定される？</h2>${S.haz && lg.length ? `<div class="lg" aria-label="洪水の凡例">${lg.map(c => `<span><i style="background:rgb(${c.rgb})"></i>${c.name}</span>`).join('')}${odd ? '<span>（凡例と一致しない色もあります）</span>' : ''}</div>` : ''}</div>
${note}<p class="s">「色なし」は安全の意味ではありません。避難の判断は市町村の最新のハザードマップで。資料：洪水浸水想定区域（想定最大規模）　／　高さは${MAG}倍に強調　／　白い輪は学校から500 m${EMB && !NET ? `　／　標高・写真・洪水は${EMB.date}に取得し、内蔵した画像` : ''}${DEV ? '　／　「仮」は位置と対象範囲が未確認の値' : ''}${miss}</p>`;
  p.innerHTML = bar + (S.fold ? '' : b); p.scrollTop = y;
}
function head() {
  const on = S.v !== 'home'; $('nav').hidden = !on;
  $('ttl').innerHTML = on ? `<button data-a="home">‹ 学校をさがす</button><h1>${SCH.name}</h1>${DEV ? '<span class="dev">開発版・位置は仮</span>' : ''}` : '';
  $('ctl').innerHTML = !on ? '' : `<div class="seg" role="group" aria-label="見る場所">${[['all', '全体'], ['sch', '学校'], ['riv', '川ぞい'], ['top', '真上']].map(([k, t]) => `<button data-w="${k}" aria-pressed="${S.view === k}">${t}</button>`).join('')}</div><div class="seg"><button data-a="haz" aria-pressed="${S.haz}">ハザード</button>${SCH.area.names.length ? `<button data-a="names" aria-pressed="${S.names}">名前</button>` : ''}${DEV ? '<button data-b="open">端末の試験</button>' : ''}</div>`;
}
function home() {
  const h = $('home'); h.hidden = S.v !== 'home'; if (h.hidden) return;
  h.innerHTML = `<div><h1>学校の土地を、立体で見わたそう</h1><button data-a="open">${SCH.name}<span>地図を見られます</span></button>${CFG.later.map(n => `<button disabled>${n}<span>準備中（S4-4で追加）</span></button>`).join('')}${DEV ? '<div><span class="dev">開発版・位置は仮</span></div>' : ''}</div>`;
}
function all() { home(); pan(); head(); draw(); }

/* ----- 描く ----- */
let W = 0, HH = 0, rq = 0, tw = 0; const draw = () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; paint(); }); };
const Y = (x, y) => h0(x, y) * .001 * MAG, offY = () => { const p = $('pan'); return p.hidden ? 0 : (p.offsetHeight + 10 - (W < 760 ? 230 : 0)) / 2; };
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
  G.grp.scale.y = MAG; G.U.hazA.value = S.haz ? .72 : 0; if (G.w !== W || G.h !== HH) G.R.setSize(G.w = W, G.h = HH, false); setCam(); G.R.render(G.sc, G.cam);
  if (S.v !== 'home') labels((x, y) => { const v = new THREE.Vector3(x - N / 2, Y(x, y) + .02, y - N / 2).project(G.cam); return v.z > 1 ? null : [(v.x + 1) / 2 * W, (1 - v.y) / 2 * HH]; });
}
const schTag = () => `${SCH.name.replace(/^神奈川県立|高等学校$/g, '')}　標高 <b>${Number.isFinite(S.ele) ? S.ele.toFixed(1) : '—'}</b> ${Number.isFinite(S.ele) ? 'm' : '（データなし）'}${DEV ? '（仮）' : ''}`;
function labels(pos) {
  const put = (html, x, y, cls, lift) => {
    const q = pos(x, y); if (!q || q[0] < 0 || q[0] > W || q[1] < 0 || q[1] > HH) return; const e = document.createElement('div'); e.className = 'tag ' + cls; e.innerHTML = html; $('tags').append(e);
    const hw = e.offsetWidth / 2, sc = cls === 'sc', top = q[1] - e.offsetHeight - lift; if (!sc && (q[0] - hw < 4 || q[0] + hw > W - 4 || top < (W < 760 ? 210 : 8))) { e.remove(); return; }
    e.style.transform = `translate(${cl(q[0] - hw, 4, W - hw * 2 - 4)}px,${top}px)`;
    if (!sc) { const m = $('tags').querySelector('.sc')?.getBoundingClientRect(), r = e.getBoundingClientRect(); if (m && r.right > m.left - 4 && r.left < m.right + 4 && r.bottom + 16 > m.top && r.top < m.bottom + 4) e.remove(); }
  };
  put(schTag(), P.x, P.y, 'sc', 26);
  if (S.names) for (const n of SCH.area.names) { const [i, j] = tileXY(n.lon, n.lat, 14), [l, t] = A.px(0, 0), k = 1000 / A.mpp, x = (i * 256 - l) / k, y = (j * 256 - t) / k; if (x > 0 && y > 0 && x < N && y < N) put(n.name, x, y, '', 16); }
}
/* 立体を出せない端末では、同じ地図を平面で見せる */
function flat() {
  const r = Math.min(devicePixelRatio || 1, 2); fl.width = W * r; fl.height = HH * r; const c = fl.getContext('2d'); if (!c) return; c.scale(r, r);
  const k = Math.max(60, W / cam.d * 1.2), q = k * N, l = W / 2 - cam.x * k, t = HH / 2 - offY() - cam.y * k; c.fillStyle = '#d5e2d9'; c.fillRect(0, 0, W, HH);
  if (baseC) c.drawImage(baseC, l, t, q, q); if (nearC) c.drawImage(nearC, l + NEAR[0] * k, t + NEAR[1] * k, (NEAR[2] - NEAR[0]) * k, (NEAR[3] - NEAR[1]) * k);
  if (hazC && S.haz) { c.imageSmoothingEnabled = false; c.globalAlpha = .72; c.drawImage(hazC, l, t, q, q); c.globalAlpha = 1; }
  c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(l + P.x * k, t + P.y * k, .5 * k, 0, 7); c.stroke(); c.fillStyle = '#12261d'; c.beginPath(); c.arc(l + P.x * k, t + P.y * k, 7, 0, 7); c.fill();
  if (S.v !== 'home') labels((x, y) => [l + x * k, t + y * k]);
}

/* ----- 読みこむ ----- */
const frame = () => Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), new Promise(r => setTimeout(r, 400))]); // 画面に出るまで待つ
let done = 0, need = 0; const tick = () => { done++; const p = $('load').querySelector('progress'); if (p) { p.max = need; p.value = done; } };
function loading(t) { const e = $('load'); e.hidden = !t; if (t) e.innerHTML = `${t}<progress max="${need}" value="${done}"></progress>`; }
async function load() {
  const T0 = performance.now(), src = CFG.sources, full = [0, 0, N, N], c500 = [P.x - .5, P.y - .5, P.x + .5, P.y + .5], mark = k => S.t[k] = Math.round(performance.now() - T0);
  done = 0; const count = (z, b) => A.tiles(z, ...b).length; need = count(14, full) + count(src.photo.z, full) + count(src.flood.zShow, full); S.n = {};
  loading('地形と地図を読みこんでいます');
  // 立体は標高がそろってから作る。写真と洪水は届いた分から重ねる
  const m = 1 / 1000 * A.mpp * 1.5, demP = raster('dem', 14, A.tiles(14, -m, -m, N + m, N + m), tick).then(d => {
    S.dem = d; S.n.dem = d.n; const [x, y] = A.px(P.x, P.y); S.ele = demAt(Math.floor(x), Math.floor(y)); mark('dem');
    if (!noGL && !G && d.n.ok) { try { G = makeScene(cv, A, H, NEAR); S.holes = G.holes; } catch (e) { G = null; noGL = true; console.warn('立体を出せないため平面にします', e.message); } }
    if (!d.n.ok) noGL = true; tex(); all(); frame().then(() => mark('scene'));
  });
  const lazy = set => { let t = 0; return c => { set(c); if (!t) t = setTimeout(() => { t = 0; tex(); draw(); }, 300); }; };
  const phP = mosaic('photo', A, src.photo.z, full, tick, true, lazy(c => baseC = c)).then(r => { baseC = r.canvas; S.n.photo = r.n; mark('photo'); tex(); all(); });
  const flP = mosaic('flood', A, src.flood.zShow, full, tick, false, lazy(c => hazC = c)).then(r => {
    hazC = r.canvas; S.n.flood = r.n; const d = hazC.getContext('2d').getImageData(0, 0, hazC.width, hazC.height).data, set = new Set(); S.odd = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const c = depthClass(d[i], d[i + 1], d[i + 2], d[i + 3]); if (c.hold) S.odd++; else set.add(c.id); }
    if (S.n.flood.fail) S.odd = 0; S.show = [...set]; mark('flood'); tex(); all();
  });
  // 一覧の読取り。学校の印と半径500 mにかかる画像だけ
  const rd = ['flood', 'inland', 'tsunami', 'surge', ...SL].map(async k => {
    const g = await raster(k, 14, A.tiles(14, ...c500)), [x, y] = A.px(P.x, P.y); S.res[k] = survey(g.px, x, y, A.mpp, src[k].legend === 'confirmed' ? DEPTH : null); if (k !== 'flood' && g.n.fail) { const q = SL.includes(k) ? 'slide' : k, o = S.n[q]; S.n[q] = o ? { ok: o.ok + g.n.ok, absent: o.absent + g.n.absent, fail: o.fail + g.n.fail } : g.n; } pan(); draw();
  });
  await Promise.all([demP, phP, flP]); loading(''); await frame(); mark('shown');
  await Promise.all([...rd, mosaic('photo', A, src.photo.zNear, NEAR, () => {}, true).then(r => { S.n.near = r.n; if (!r.n.fail) { nearC = r.canvas; if (G) { G.setTex('nearMap', nearC); G.U.nearOn.value = 1; } } })]);
  await frame(); mark('all'); S.first ??= Object.assign(Object.fromEntries(Object.entries(S.t).map(([k, v]) => [k, v + T0])), { hidden: S.hid }); all(); benchPanel(); document.documentElement.dataset.ready = '1';
}
function tex() { if (!G) return; if (baseC) G.setTex('map', baseC); if (hazC) G.setTex('hazMap', hazC, true); if (nearC) { G.setTex('nearMap', nearC); G.U.nearOn.value = 1; } }

/* ----- 操作 ----- */
function fly(k, t = at(k)) {
  S.view = k; cancelAnimationFrame(tw); const f = { ...cam }; f.th = Math.atan2(Math.sin(f.th - t.th), Math.cos(f.th - t.th)) + t.th;
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { Object.assign(cam, t); draw(); return; }
  const s = performance.now(), go = n => { const q = ss((n - s) / 900); for (const i in t) cam[i] = mix(f[i], t[i], q); paint(); if (q < 1) tw = requestAnimationFrame(go); }; tw = requestAnimationFrame(go);
}
const zoom = f => { cam.d = cl(cam.d * f, .7, 16); draw(); };
app.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset; let f = '';
  if (d.w) { fly(d.w); head(); f = `[data-w="${d.w}"]`; }
  else if (d.z) { if (d.z === 'n') { fly('', { ...cam, th: 0 }); head(); } else if (d.z === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); else zoom(d.z === '+' ? .8 : 1.25); }
  else if (d.a === 'home') { S.v = 'home'; Object.assign(cam, at('all')); S.view = 'all'; all(); }
  else if (d.a === 'open') { S.v = 'risk'; all(); }
  else if (d.a === 'fold') { S.fold = !S.fold; pan(); draw(); f = '[data-a=fold]'; }
  else if (d.a === 'haz') { S.haz = !S.haz; all(); f = '[data-a=haz]'; }
  else if (d.a === 'names') { S.names = !S.names; head(); draw(); f = '[data-a=names]'; }
  else if (d.a === 'retry') { if (!G) noGL = new URLSearchParams(location.search).has('flat'); S.res = {}; load(); }
  if (f) app.querySelector(f)?.focus({ preventScroll: true });
});
const pt = new Map(); let gap = 0;
cv.addEventListener('pointerdown', e => { cancelAnimationFrame(tw); try { cv.setPointerCapture(e.pointerId); } catch {} pt.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
cv.addEventListener('pointermove', e => {
  const a = pt.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; pt.set(e.pointerId, [e.clientX, e.clientY]);
  if (pt.size === 2) { const [p, q] = [...pt.values()], l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (gap) cam.d = cl(cam.d * gap / l, .7, 16); gap = l; move(dx / 2, dy / 2); }
  else if (e.buttons === 2 || e.shiftKey || !G) move(dx, dy); else { cam.th -= dx * .006; cam.ph = cl(cam.ph - dy * .005, .02, 1.42); } S.view = ''; draw();
});
function move(dx, dy) { const k = G ? cam.d * .0011 : 1 / Math.max(60, W / cam.d * 1.2), s = G ? Math.sin(cam.th) : 0, c = G ? Math.cos(cam.th) : 1; cam.x = cl(cam.x - (dx * c + dy * s) * k, .2, N - .2); cam.y = cl(cam.y - (dy * c - dx * s) * k, .2, N - .2); }
const up = e => { if (pt.delete(e.pointerId) && !S.view) head(); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .001)); }, { passive: false });
cv.addEventListener('keydown', e => { const k = { ArrowLeft: [.1, 0], ArrowRight: [-.1, 0], ArrowUp: [0, -.08], ArrowDown: [0, .08] }[e.key]; if (k) { cam.th += k[0]; cam.ph = cl(cam.ph + k[1], .02, 1.42); e.preventDefault(); draw(); } else if (e.key === '+' || e.key === '-') zoom(e.key === '+' ? .85 : 1.18); });
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); });
const ro = new ResizeObserver(draw); ro.observe(app); ro.observe($('pan'));
$('rel').textContent = DEV ? `開発版・位置は仮　${CFG.stage}` : '防災ラボ'; $('cred').innerHTML = '出典：' + CFG.credits.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join('、');
globalThis.BL = { S, cam, get gl() { return !!G; }, survey: k => S.res[k] };
S.hid = document.hidden; document.addEventListener('visibilitychange', () => { if (document.hidden) S.hid = true; });
S.v = 'risk';
