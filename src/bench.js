/* ===== S4-2：学校の端末で試す。測った値は画面に出すだけで、どこにも送らない・保存しない ===== */
const B2 = { open: false, run: '', spin: {}, net: null };
const sec = ms => Number.isFinite(ms) ? (ms / 1000).toFixed(1) + '秒' : '—';
/** コマの間隔（ms）の列 → なめらかさ */
function spinStats(d) {
  if (d.length < 2) return null; const s = [...d].sort((a, b) => a - b), sum = d.reduce((a, b) => a + b, 0);
  return { fps: 1000 * d.length / sum, slow: s[Math.min(s.length - 1, Math.floor(s.length * .95))], max: s[s.length - 1], n: d.length };
}
const gpuName = () => { try { const g = G.R.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER); } catch { return '不明'; } };
function benchText() {
  const t = S.first, u = navigator.userAgent, br = (u.match(/Edg\/[\d]+/) || u.match(/Chrome\/[\d]+/) || u.match(/Version\/[\d.]+ .*Safari/) || u.match(/Firefox\/[\d]+/) || ['不明'])[0], os = (u.match(/\(([^;)]+)/) || [, '不明'])[1];
  const sp = (k, n) => { const r = B2.spin[k]; return `回転（${n}）：${!r ? 'まだ測っていません' : r.stop ? r.stop : `1秒に${r.fps.toFixed(0)}コマ／遅いコマ ${r.slow.toFixed(0)}ミリ秒／最長の止まり ${r.max.toFixed(0)}ミリ秒`}`; };
  const L = [`防災ラボ ${CFG.stage} 端末の試験　${new Date().toLocaleString('ja-JP')}`, `地図：${NET || !EMB ? '配信元から通信で読んだ' : 'HTMLに内蔵'}`,
    t ? `表示まで（開いてから）：立体の形 ${sec(t.scene)}／写真と洪水 ${sec(t.shown)}／すべて ${sec(t.all)}${t.hidden ? '（途中で画面がかくれたので参考値）' : ''}` : '表示まで：読みこみ中', sp('all', '全体'), sp('sch', '学校')];
  L.push(B2.net ? '通信：' + B2.net.map(r => `${r.n} ${r.ok ? '○ ' + sec(r.ms) : '×'}`).join('／') : '通信：まだ試していません');
  L.push(`画面：${innerWidth}×${innerHeight}　画素比 ${devicePixelRatio}`, `表示：${G ? '立体' : '平面'}　描画装置：${G ? gpuName() : '—'}`, `${os}　${br}　CPU ${navigator.hardwareConcurrency || '不明'}　メモリの目安 ${navigator.deviceMemory ? navigator.deviceMemory + 'GB' : '不明'}`);
  return L.join('\n');
}
function benchPanel(msg = '') {
  const e = $('bench'); e.hidden = !B2.open || !!B2.run; if (e.hidden) return;
  e.innerHTML = `<h2>端末の試験</h2><p class="s">「回転を試す」を押すと、地図が約12秒回ります。止まるまで画面にさわらないでください。結果はこの画面に出るだけで、送信も保存もしません。</p>
<div class="seg"><button class="go" data-b="spin" ${S.first && G ? '' : 'disabled'}>回転を試す</button><button data-b="net">通信を試す</button><button data-b="copy">結果をコピー</button><button data-b="close">とじる</button></div>
<textarea readonly rows="10" aria-label="試験の結果">${benchText().replace(/[<&]/g, c => c === '<' ? '&lt;' : '&amp;')}</textarea><p class="s" role="status">${msg}</p>
${EMB ? `<p class="s"><a href="${NET ? '?' : '?net'}">${NET ? 'HTMLに内蔵した地図で開き直す' : '地図をすべて通信で読む形で開き直す'}</a>（結果は消えるので、先にコピーしてください）</p>` : ''}`;
}
/** 1周を ms かけて回し、コマの間隔を集める */
const spin = (k, ms) => new Promise(done => {
  cancelAnimationFrame(tw); S.view = k; Object.assign(cam, at(k)); head(); const th = cam.th, d = []; let s = 0, last = 0;
  const go = n => {
    if (document.hidden) { cam.th = th; return done({ stop: '画面がかくれたので中止' }); }
    if (!s) s = n; else d.push(n - last); last = n; cam.th = th + (n - s) / ms * 2 * Math.PI; paint();
    if (n - s < ms) tw = requestAnimationFrame(go); else { cam.th = th; paint(); done(spinStats(d) || { stop: '測れませんでした' }); }
  };
  for (let i = 0; i < 2; i++) paint(); tw = requestAnimationFrame(go);
});
async function runSpin(ms = 6000) {
  if (B2.run || !G) return; B2.run = 'spin'; benchPanel(); app.inert = true;
  for (const k of ['all', 'sch']) B2.spin[k] = await spin(k, ms);
  app.inert = false; B2.run = ''; fly('all'); head(); benchPanel('回転の試験が終わりました。');
}
/** 配信元ごとに1枚だけ、ためておいた画像を使わずに読む */
async function runNet() {
  benchPanel('通信を試しています…'); const [x, y] = tileXY(SCH.lon, SCH.lat, 14).map(Math.floor), u = k => CFG.sources[k].url.replace('{z}', 14).replace('{x}', x).replace('{y}', y);
  B2.net = await Promise.all([['地理院タイル', u('photo')], ['ハザードマップ', u('flood')], ['今昔マップ', CFG.oldmap.replace('{x}', x).replace('{y}', 2 ** 14 - 1 - y)]].map(async ([n, url]) => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 15000), s = performance.now();
    try { const r = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: c.signal }); if (!r.ok) throw 0; await createImageBitmap(await r.blob()); return { n, ok: true, ms: performance.now() - s }; } catch { return { n, ok: false }; } finally { clearTimeout(t); }
  }));
  benchPanel('通信の試験が終わりました。');
}
app.addEventListener('click', async e => {
  const b = e.target.closest('[data-b]')?.dataset.b; if (!b) return;
  if (b === 'open') { B2.open = !B2.open; benchPanel(); } else if (b === 'close') { B2.open = false; benchPanel(); $('ctl').querySelector('[data-b=open]')?.focus(); }
  else if (b === 'spin') runSpin(); else if (b === 'net') runNet();
  else if (b === 'copy') { const t = $('bench').querySelector('textarea'); t.select(); let ok = false; try { await navigator.clipboard.writeText(t.value); ok = true; } catch { ok = document.execCommand('copy'); } benchPanel(ok ? 'コピーしました。' : 'コピーできませんでした。結果の文字を選んでコピーしてください。'); }
});
Object.assign(BL, { bench: B2, runSpin, spinStats, benchText });
all(); load();
