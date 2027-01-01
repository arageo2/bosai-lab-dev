/* 指示書 第6章の試験（通信なし）。画像は v0.5.0 に内蔵されていたズーム14のもの */
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import pngjs from 'pngjs';
import { tileXY, metersPerPixel, demValue, survey, depthClass, DEPTH, landClass, LAND, elevClass, elevName, ELEV, sectionRange, riverMarks, niceKm, legendFor } from '../src/geo.js';
import { AX, judge, zoneState, zoneSum, zonePixel } from '../src/judge.js'; import { releaseProblems, publicSchools } from '../src/release.js'; import { pack, buildPub, csvOf, KEYS } from './pub.mjs';
const root = new URL('..', import.meta.url), data = JSON.parse(fs.readFileSync(new URL('data/schools.dev.json', root)));
const SRC = JSON.parse(fs.readFileSync(new URL('data/sources.json', root))).layers;
const cache = {};
const px = k => (i, j) => {
  const key = `${k}-14-${i >> 8}-${j >> 8}`, f = new URL(`tests/fixtures/${key}.png`, root);
  const im = cache[key] ??= fs.existsSync(f) ? pngjs.PNG.sync.read(fs.readFileSync(f)) : 'absent';
  if (im === 'absent') return 'absent';
  const n = ((j & 255) * 256 + (i & 255)) * 4; return [...im.data.subarray(n, n + 4)];
};
const want = { 'atsugi-seinan': [18.0, '0.5〜3 m', 96.6], atsugi: [47.1, null, 22.6], seisho: [10.9, null, 21.2] };
for (const s of data.schools) test(`第6章の値：${s.name}`, () => {
  const [x, y] = tileXY(s.lon, s.lat, 14).map(v => v * 256), [e, d, r] = want[s.id];
  const h = demValue(...px('dem')(Math.floor(x), Math.floor(y))), o = survey(px('flood'), x, y, metersPerPixel(s.lat, 14));
  const pc = o.colored / o.total * 100;
  console.log(`  ${s.id}: 標高 ${h} m／位置 ${o.point?.name ?? '色なし'}（${o.read}）／500 m ${pc.toFixed(1)}%／最大 ${o.max?.name}／凡例と一致しない画素 ${o.unknown}／画像なし ${o.absent}`);
  assert.ok(Math.abs(h - e) <= .1); assert.equal(o.point?.name ?? null, d); assert.ok(Math.abs(pc - r) <= 1); assert.equal(o.absent, 0);
});
test('64通り：public で判定が出るのは2通りだけ', () => {
  const ok = []; for (const c of AX.cov) for (const g of AX.get) for (const r of AX.read) if (!judge(c, g, r, 'public').hold) ok.push([c, g, r].join());
  assert.deepEqual(ok, ['範囲内,成功,着色あり', '範囲内,成功,着色なし']);
});
test('dev：範囲が未確認なら「仮」付きで読む。欠けや失敗は読まない', () => {
  assert.equal(judge('不明', '成功', '着色あり', 'dev').prov, true);
  assert.equal(judge('不明', '部分欠損', '着色あり', 'dev').row, 7); assert.equal(judge('不明', '失敗', '着色あり', 'dev').row, 2);
  assert.equal(judge('範囲外', '成功', '着色あり', 'dev').row, 3);
});
test('標高の欠測は 0 m にしない', () => { assert.ok(Number.isNaN(demValue(128, 0, 0))); assert.equal(demValue(0, 0, 0), 0); assert.equal(demValue(255, 255, 255), -.01); });
test('凡例にない色は推定しない', () => { assert.equal(depthClass(255, 216, 193, 255).hold, true); assert.equal(depthClass(1, 2, 3, 0), null); assert.equal(DEPTH.length, 8); });
test('public の組み立ては、承認台帳がなければ失敗する（仮のデータで代用しない）', () => {
  assert.ok(releaseProblems('public', data).length >= 1); assert.deepEqual(releaseProblems('dev', data), []);
  const r = spawnSync(process.execPath, ['build.mjs', '--release', 'public'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 1); assert.match(r.stderr, /公開承認の台帳/); assert.ok(!fs.existsSync(new URL('dist/public', root))); assert.ok(!fs.existsSync(new URL('data/public', root)));
});
/* ----- S7 G02：公開ゲート。架空の2校の正しい一式から、1か所だけこわす ----- */
const no = (n, f, re) => test(`G02 拒否：${n}`, () => { const p = releaseProblems('public', pack(f)); assert.ok(p.length > 0, '通ってしまった'); if (re) assert.match(p.join('\n'), re); });
test('G02 正例：架空の正しい一式は通り、本物の build.mjs でも組み立てられる', () => {
  assert.deepEqual(releaseProblems('public', pack()), []); assert.deepEqual(publicSchools(pack()).map(s => [s.id, s.lon, s.lat]), [['kaku1', 139.123456, 35.654321], ['kaku2', 139.223456, 35.754321]]);
  const b = buildPub(); try { assert.equal(b.status, 0, b.err); const h = fs.readFileSync(b.html, 'utf8'); assert.ok(h.includes('139.123456') && !data.schools.some(s => h.includes(String(s.lon)) || h.includes(s.name)) && /<title>防災ラボ<\/title>/.test(h)); } finally { b.clean(); }
});
for (const k of KEYS) { // 2校目だけをこわす（S5 の反例と同じ）
  no(`${k} の範囲を消す`, g => { delete g.ledger.schools[1].coverage[k]; }, new RegExp(`kaku2：${k} の対象範囲の記録がありません`)); no(`${k} の範囲が null`, g => { g.ledger.schools[1].coverage[k] = null; }, /正しくありません/); no(`${k} の範囲が unverified`, g => { g.ledger.schools[1].coverage[k] = 'unverified'; }, /正しくありません/);
  no(`${k} の範囲が知らない値`, g => { g.ledger.schools[1].coverage[k] = 'ok'; }, /正しくありません/); no(`${k} の根拠を消す`, g => { delete g.ledger.schools[1].evidence[k]; }, /根拠がありません/); no(`${k} の根拠が未承認`, g => { g.ledger.schools[1].evidence[k].approved = 'true'; }, /承認されていません/);
  if (k !== 'shake') no(`${k} に link_only`, g => { g.ledger.schools[1].coverage[k] = 'link_only'; }, /正しくありません/); else no('shake に inside', g => { g.ledger.schools[1].coverage.shake = 'inside'; }, /正しくありません/);
}
no('範囲をまるごと消す', g => { delete g.ledger.schools[1].coverage; }); no('範囲が空', g => { g.ledger.schools[1].coverage = {}; }); no('範囲が配列', g => { g.ledger.schools[1].coverage = KEYS; }); no('根拠をまるごと消す', g => { delete g.ledger.schools[1].evidence; });
no('知らない災害の項目', g => { g.ledger.schools[0].coverage.volcano = 'none'; }, /知らない災害/); no('継承した値でごまかす', g => { g.ledger.schools[1].coverage = Object.create(g.ledger.schools[0].coverage); }, /記録がありません/);
no('位置が仮', g => { g.ledger.schools[1].status = 'provisional'; }, /位置が未確認/); no('仮の点と同じ座標', g => { g.rows[1][3] = String(data.schools[0].lon); g.rows[1][4] = String(data.schools[0].lat); }, /仮の点と同じ/); no('台帳に座標を書く', g => { g.ledger.schools[0].lon = 139.1; }, /座標を書かないで/);
for (const v of ['', 'NaN', 'Infinity', '1e2', '39.1', '0x8b']) no(`座標が「${v}」`, g => { g.rows[0][3] = v; }, /座標が正しくありません/);
no('S2 の出力がない', g => { g.csv = ''; }); no('S2 の見出しがちがう', g => { g.csv = csvOf(g.rows).replace('point', 'pt'); }); no('S2 の出力を書きかえた（SHA-256 不一致）', g => { g.badSha = true; g.ledger.s2.sha256 = 'a'.repeat(64); }, /SHA-256/); no('S2 に点がない', g => { g.rows = []; });
no('台帳にない点が S2 にある', g => { g.ledger.schools.pop(); }, /対応しません/); no('S2 にない点を台帳に書く', g => { g.rows.pop(); }, /対応する校地と点がありません/); no('版がちがう', g => { g.rows[0][1] = 'X0'; }); no('同じ校地が2回', g => { g.rows[1][0] = 'A'; }, /2回/); no('確認者が一覧にない', g => { g.rows[0][7] = 'T999'; }, /確認者/); no('承認より後の確認日', g => { g.rows[0][8] = '2026-10-03'; }, /確認日/); no('ありえない日付', g => { g.rows[0][8] = '2026-02-30'; }, /確認日/); no('証跡が http', g => { g.rows[0][6] = 'http://audit.invalid/a'; }, /証跡/); no('利用形態がちがう', g => { g.rows[0][9] = 'presentation'; }, /利用形態/);
no('台帳がない', g => { g.ledger = null; }, /台帳/); no('公開承認がない', g => { delete g.ledger.approval; }, /公開承認/); no('公開承認が文字の true', g => { g.ledger.approval.approved = 'true'; }, /公開承認/); no('未来の承認', g => { g.ledger.approval.date = '2099-01-01'; }, /公開承認/); no('資料の記録が1つ欠ける', g => { delete g.ledger.layers.surge; }, /資料 surge/); no('凡例が未確認', g => { g.ledger.layers.inland.legend = 'assumed'; }, /凡例/); no('利用条件が未承認', g => { g.ledger.layers.slide1.terms = 'unknown'; }, /利用条件/); no('学校が0校', g => { g.ledger.schools = []; g.rows = []; }); no('見せる範囲がない', g => { delete g.areas.areas.kaku2; }, /見せる範囲/);
/* ----- S7-2：再試験報告 F1〜F3 の反例と、その仲間 ----- */
const gPts = { '資料 flood': g => g.ledger.layers.flood, '資料 slide3': g => g.ledger.layers.slide3, 'kaku2 の洪水': g => g.ledger.schools[1].evidence.flood, 'kaku1 のゆれ': g => g.ledger.schools[0].evidence.shake };
for (const [w, at] of Object.entries(gPts)) {
  for (const v of ['未確認', ' 未確認 ', '第2版（未確認）', '不明', '仮', '第1版（仮）', '暫定 2026年', '確認中', '要確認 2026', 'TBD', 'ｔｂｄ', 'tbd 2026', 'unknown', 'N/A', 'なし', '－', '???', '…', '最新版', 'あとで書く']) no(`F1 ${w}の版が「${v}」`, g => { at(g).edition = v; }, /edition/);
  for (const v of ['未確認', '（仮）', 'TBD', 'unknown', '---', '不明な資料']) no(`F1 ${w}の資料名が「${v}」`, g => { at(g).source = v; }, /source/);
  no(`F2 ${w}の確認日が承認日より後`, g => { at(g).checked = '2026-12-20'; }, /承認日より後/); no(`F2 ${w}の確認日が承認日の翌日`, g => { at(g).checked = '2026-10-03'; }, /承認日より後/);
  no(`F3 ${w}の証跡が無効なホスト`, g => { at(g).proof = 'https://../x'; }, /証跡/);
}
for (const v of ['https://../approval', 'https://./a', 'https://-/a', 'https://a/b', 'https://localhost/a', 'https://-a.go.jp/x', 'https://a-.go.jp/x', 'https://a..jp/x', 'https://.go.jp/x', 'https://go.jp./x', 'https://192.168.0.1/x', 'https://1.2/x', 'https://a.b1/x', 'https://www.gsi.go.jp/', 'https://www.gsi.go.jp', 'https://u@www.gsi.go.jp/x', `https://${'a'.repeat(64)}.jp/x`, 'https://audit.invalid/x', 'https://a.example/x', 'https://a.test/x', 'https://example.com/x', 'https://www.example.org/x', 'http://www.gsi.go.jp/x', 'javascript:alert(1)']) {
  no(`F3 承認の記録が ${v.slice(0, 40)}`, g => { g.ledger.approval.record = v; }, /公開承認/); no(`F3 S2 の証跡が ${v.slice(0, 40)}`, g => { g.rows[1][6] = v; }, /証跡/);
}
for (const v of ['未定', '仮', 'TBD']) no(`F1 承認した人が「${v}」`, g => { g.ledger.approval.by = v; }, /公開承認/); no('F1 S2 の資料が unknown', g => { g.rows[1][5] = 'unknown'; }, /資料/);
test('S7-2 正例：まぎらわしくても正しい値は通る', () => {
  const pass = f => assert.deepEqual(releaseProblems('public', pack(f)), []);
  for (const v of ['令和5年3月', '2026年版', '第１版', '初版', '令和元年', '平成二十九年']) pass(g => { g.ledger.layers.flood.edition = v; g.ledger.schools[1].evidence.flood.edition = v; });
  for (const v of ['仮屋湾 高潮浸水想定区域図', '不老川 洪水浸水想定区域図', 'Canada 1']) pass(g => { g.ledger.layers.flood.source = v; });
  for (const v of ['https://www.gsi.go.jp/a', 'https://disaportal.gsi.go.jp/hazardmapportal/hazardmap/copyright/opendata.html', 'https://xn--wgv71a119e.jp/a']) pass(g => { g.ledger.approval.record = v; });
  pass(g => { for (const e of [...Object.values(g.ledger.layers), ...g.ledger.schools.flatMap(s => Object.values(s.evidence))]) e.checked = g.ledger.approval.date; }); // 承認と同じ日
});
test('S7-2 本物の build.mjs：F1〜F3 の反例はどれも終了コード1で、HTML を作らない', () => { for (const f of [g => { g.ledger.schools[1].evidence.flood.edition = '未確認'; }, g => { g.ledger.layers.flood.checked = '2026-12-20'; }, g => { g.ledger.approval.record = 'https://../approval'; }]) { const b = buildPub(f); try { assert.equal(b.status, 1); assert.equal(b.html, null); } finally { b.clean(); } } });
test('G02 本物の build.mjs：2校目の洪水の欄だけ消すと、終了コード1で HTML を作らない（S5 C5 の反例）', () => { const b = buildPub(g => { delete g.ledger.schools[1].coverage.flood; }); try { assert.equal(b.status, 1); assert.equal(b.html, null); assert.match(b.err, /kaku2：flood/); } finally { b.clean(); } });
/* ----- S7 G03：土砂災害。3種類の欠けを消さない ----- */
const Z = SRC.slide1, zl = legendFor(Z), Y = [230, 200, 50, 255], RD = [165, 0, 33, 255], T0 = [0, 0, 0, 0], ODD = [7, 8, 9, 255];
const at = (f, far = f) => zoneState(survey((i, j) => (i === 100 && j === 100 || Math.abs(i - 100) + Math.abs(j - 100) === 1) ? f : far, 100.5, 100.5, 8, zl));
test('G03 1種類の状態：色、境目、色なし、知らない色、一部欠け、図なし、失敗', () => {
  assert.equal(at(Y), 'color'); assert.equal(at(T0), 'none'); assert.equal(at(ODD), 'unknown'); assert.equal(at([...Y.slice(0, 3), 204]), 'unknown'); assert.equal(at('absent'), 'absent'); assert.equal(at('fail'), 'fail'); assert.equal(at(T0, 'absent'), 'part'); assert.equal(at(T0, 'fail'), 'part'); assert.equal(at(Y, 'fail'), 'color'); assert.equal(zoneState(null), 'load');
  assert.equal(zoneState(survey(i => i <= 100 ? Y : T0, 100.5, 100.5, 8, zl)), 'edge'); assert.equal(zoneState(survey(i => i <= 100 ? T0 : Y, 100.5, 100.5, 8, zl)), 'edge');
});
test('G03 まとめ：全部の組合せ（8×8×8＝512通り）で、「色なし」は3種類すべて有効で着色なしのときだけ', () => {
  const K = ['color', 'edge', 'none', 'unknown', 'part', 'absent', 'fail', 'load']; let blank = 0, n = 0;
  for (const a of K) for (const b of K) for (const c of K) { n++; const r = zoneSum([a, b, c]), s = [a, b, c]; if (r.v === '色なし') { blank++; assert.deepEqual(s, ['none', 'none', 'none']); } if (/着色あり|区域の色あり/.test(r.v)) assert.ok(s.includes('color')); if (r.v === '区域の色あり') assert.ok(s.every(q => q === 'color' || q === 'none')); if (s.includes('color') && !s.includes('load') && s.some(q => q !== 'color' && q !== 'none')) assert.equal(r.v, '着色あり（ほかの区分は未確認）'); }
  assert.equal(n, 512); assert.equal(blank, 1); assert.equal(zoneSum(['none', 'none']).v, '一部保留'); assert.equal(zoneSum([]).hold, true);
  assert.equal(zoneSum(['none', 'none', 'absent']).v, '一部保留'); assert.equal(zoneSum(['none', 'none', 'part']).v, '一部保留'); assert.equal(zoneSum(['none', 'none', 'unknown']).v, '一部保留');
});
test('G03 1点の読取り：知らない色、すきとおった色を区域と言わない', () => { assert.deepEqual(zonePixel(Y, zl), { s: 'color', name: '土石流（警戒区域）' }); assert.deepEqual(zonePixel(RD, zl), { s: 'color', name: '土石流（特別警戒区域）' }); assert.equal(zonePixel(ODD, zl).s, 'unknown'); assert.equal(zonePixel([230, 200, 50, 204], zl).s, 'unknown'); assert.equal(zonePixel([250, 230, 0, 255], zl).s, 'unknown'); assert.equal(zonePixel(T0, zl).s, 'none'); assert.equal(zonePixel('absent', zl).s, 'absent'); assert.equal(zonePixel(undefined, zl).s, 'fail'); });
/* ----- S7 G06：図ごとの凡例。値は公式の凡例画像から読んだもの（2026-12-31） ----- */
test('G06 図ごとの凡例：公式の色と深さ。雨水の浸水だけ 0.1 m から', () => {
  const official = { '255,255,179': '0.3 m未満', '247,245,169': '0.5 m未満', '248,225,166': '0.5〜1 m', '255,216,192': '0.5〜3 m', '255,183,183': '3〜5 m', '255,145,145': '5〜10 m', '242,133,201': '10〜20 m', '220,122,220': '20 m以上' };
  for (const k of ['flood', 'surge', 'tsunami', 'inland']) for (const [c, n] of Object.entries(official)) { const q = depthClass(...c.split(',').map(Number), 255, legendFor(SRC[k])); assert.equal(q.name, k !== 'inland' ? n : { '0.3 m未満': '0.1〜0.3 m', '0.5 m未満': '0.1〜0.5 m' }[n] || n); }
  assert.equal(depthClass(255, 216, 192, 128).hold, true); assert.equal(legendFor({ kind: 'depth', legend: 'assumed' }), null); assert.equal(depthClass(255, 216, 192, 255, legendFor({ kind: 'depth' })).hold, true);
});
/* ----- S7 G01：断面の川 ----- */
test('G01 断面の川：学校と同じ緯度で測った記録だけを出す', () => {
  const A = JSON.parse(fs.readFileSync(new URL('data/areas.dev.json', root))).areas; for (const s of data.schools) { const m = riverMarks(A[s.id].section, s.lat); assert.equal(m.length, 1); assert.equal(riverMarks(A[s.id].section, s.lat + 1e-4).length, 0); for (const k of ['source', 'read', 'toleranceM', 'west', 'lat']) assert.equal(riverMarks([{ ...A[s.id].section[0], [k]: undefined }], s.lat).length, 0, k); }
  const w = A['atsugi-seinan'].section[0]; assert.ok(!(139.3703 >= w.west && 139.3703 <= w.east), 'S5 C2 の古い印は水面の外'); assert.deepEqual(riverMarks(undefined, 35), []);
});
test('G07 断面の高さ：低い所と全部', () => { assert.deepEqual(sectionRange([12, 188], 18), { lo: 10, hi: 40, cut: true }); assert.deepEqual(sectionRange([12, 188], 18, true), { lo: 10, hi: 190, cut: false }); assert.deepEqual([4, .7, .06].map(niceKm), [2, .5, .05]); });
test('G04 近い写真の読み方：範囲の外で座標を固定しない。範囲の外では混ぜない', () => { const s = fs.readFileSync(new URL('src/scene.js', root), 'utf8'); assert.ok(!/texture2D\(nearMap,\s*clamp/.test(s)); assert.match(s, /if\(nw>0\.\)bs\.rgb=mix/); });
test('土地の成り立ち：明るさが変わっても読め、しま模様・境目・知らない色は答えない', () => {
  for (const c of LAND) for (const k of [0, -30]) assert.equal(landClass(() => c.rgb.map(v => v + k).concat(255), 9, 9)?.name, c.name);
  assert.equal(landClass((i, j) => j % 4 < 2 ? [91, 141, 219, 255] : [255, 255, 255, 255], 9, 9), null);
  assert.equal(landClass(i => (i < 9 ? LAND[0] : LAND[4]).rgb.concat(255), 9, 9), null); assert.equal(landClass(() => [255, 255, 255, 255], 9, 9), null);
  assert.equal(landClass(() => 'absent', 9, 9), 'absent'); assert.equal(landClass(() => 'fail', 9, 9), 'fail');
});
test('標高の色分けと断面の目もり', () => {
  assert.equal(elevName(elevClass(18)), '18〜20 m'); assert.equal(elevName(elevClass(-1)), '5 m未満'); assert.equal(elevName(elevClass(500)), '200 m以上'); assert.equal(new Set(ELEV.map(c => c[1].join())).size, ELEV.length);
  assert.deepEqual(sectionRange([12.4, NaN, 60]), { lo: 10, hi: 40, cut: true }); assert.equal(sectionRange([NaN]), null);
});
