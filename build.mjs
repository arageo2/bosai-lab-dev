/* src と data を1つの HTML にまとめる。 node build.mjs --release dev|public */
import fs from 'node:fs'; import { execFile } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { makeArea, neededTiles } from './src/geo.js'; import { releaseProblems } from './src/release.js';
const root = new URL('.', import.meta.url), rd = p => fs.readFileSync(new URL(p, root), 'utf8');
const i = process.argv.indexOf('--release'), release = i > 0 ? process.argv[i + 1] : 'dev';
const file = `data/schools.${release === 'public' ? 'public' : 'dev'}.json`;
const data = JSON.parse(rd(fs.existsSync(new URL(file, root)) ? file : 'data/schools.dev.json'));
const bad = releaseProblems(release, data);
if (bad.length) { console.error(`組み立てを中止しました（release=${release}）\n- ` + bad.join('\n- ')); process.exit(1); }
const area = JSON.parse(rd('data/areas.dev.json')), src = JSON.parse(rd('data/sources.json'));
// この段階で使う学校だけを入れる。ほかの学校の座標は HTML に入れない
const cfg = {
  release, stage: area.stage, built: new Date().toISOString().slice(0, 10),
  schools: data.schools.filter(s => area.schools.includes(s.id)).map(s => ({ id: s.id, name: s.name, lon: s.lon, lat: s.lat, status: s.status, coverage: s.coverage, area: area.areas[s.id], city: src.cities[s.id] })),
  later: data.schools.filter(s => !area.schools.includes(s.id)).map(s => s.name), sources: src.layers, credits: src.credits
};
const strip = s => s.replace(/^import .*$/gm, '').replace(/^export (?=const|function|class|async)/gm, '');
const js = ['geo', 'judge', 'tiles', 'scene', 'app', 'bench'].map(n => strip(rd(`src/${n}.js`))).join('\n');
/* --embed：使う学校の画像を HTML に内蔵する。隣り合う学校で重なる画像は1回だけ入れる。利用条件への同意が要る土砂の図（noEmbed）は入れない。取得した画像は tiles-cache/ に置く */
let tiles = '';
if (process.argv.includes('--embed')) {
  const dir = new URL('tiles-cache/', root), t = {}, ages = [], list = [...new Map(cfg.schools.flatMap(s => neededTiles(makeArea(s, s.area), src.layers)).filter(([k]) => !src.layers[k].noEmbed).map(t => [t.join('/'), t])).values()]; fs.mkdirSync(dir, { recursive: true });
  const get = async ([k, z, x, y]) => {
    const key = `${k}/${z}/${x}/${y}`, f = new URL(key.replace(/\//g, '_'), dir), no = new URL(f.href + '.404'), url = src.layers[k].url.replace('{z}', z).replace('{x}', x).replace('{y}', y);
    if (!fs.existsSync(f) && !fs.existsSync(no)) {
      const tmp = new URL(f.href + '.tmp'), code = await new Promise(d => execFile('curl', ['-s', '-m', '30', '--retry', '2', '-o', fileURLToPath(tmp), '-w', '%{http_code}', url], (e, o) => d(String(o).trim())));
      if (code === '200') fs.renameSync(tmp, f); else { fs.rmSync(tmp, { force: true }); if (code !== '404') throw Error(`取得に失敗したため中止しました（${code}）：${url}`); fs.writeFileSync(no, ''); }
    }
    if (fs.existsSync(f)) { t[key] = fs.readFileSync(f).toString('base64'); ages.push(fs.statSync(f).mtimeMs); } else t[key] = 0;
  }, q = [...list]; await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) await get(q.shift()); }));
  tiles = JSON.stringify({ date: new Date(Math.min(...ages) + 9 * 36e5).toISOString().slice(0, 10), t }); console.log(`内蔵 ${list.length}枚（うち配信元に画像なし ${Object.values(t).filter(v => !v).length}枚）`);
}
const put = { '/*TILES*/': tiles, '/*CSS*/': rd('src/style.css'), '/*THREE*/': rd('vendor/three-0.128.0/three.min.js'), '/*CFG*/': 'const CFG=' + JSON.stringify(cfg).replace(/</g, '\\u003c') + ';', '/*JS*/': js };
let html = rd('src/index.html'); for (const k in put) html = html.replace(k, () => put[k]);
fs.mkdirSync(new URL(`dist/${release}/`, root), { recursive: true });
const out = `dist/${release}/BosaiLab_${area.stage}_${release}.html`; fs.writeFileSync(new URL(out, root), html);
console.log(`${out}  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB  学校 ${cfg.schools.map(s => s.name).join('、')}`);
