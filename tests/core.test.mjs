/* 指示書 第6章の試験（通信なし）。画像は v0.5.0 に内蔵されていたズーム14のもの */
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import pngjs from 'pngjs';
import { tileXY, metersPerPixel, demValue, survey, depthClass, DEPTH } from '../src/geo.js';
import { AX, judge } from '../src/judge.js'; import { releaseProblems } from '../src/release.js';
const root = new URL('..', import.meta.url), data = JSON.parse(fs.readFileSync(new URL('data/schools.dev.json', root)));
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
test('public の組み立ては、仮の座標のままでは失敗する', () => {
  assert.ok(releaseProblems('public', data).length >= 3); assert.deepEqual(releaseProblems('dev', data), []);
  const r = spawnSync(process.execPath, ['build.mjs', '--release', 'public'], { cwd: root, encoding: 'utf8' });
  assert.notEqual(r.status, 0); assert.match(r.stderr, /位置が未確認/); assert.ok(!fs.existsSync(new URL('dist/public', root)));
});
test('public：1つだけ未確認でも失敗し、全部そろえば通る', () => {
  const good = { release: 'public', schools: [{ id: 'x', status: 'confirmed', coverage: { flood: 'inside', shake: 'link_only' } }] };
  assert.deepEqual(releaseProblems('public', good), []);
  good.schools[0].coverage.surge = 'unverified'; assert.equal(releaseProblems('public', good).length, 1);
});
