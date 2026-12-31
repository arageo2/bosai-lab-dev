/* src と data を1つの HTML にまとめる。 node build.mjs --release dev|public */
import fs from 'node:fs'; import { releaseProblems } from './src/release.js';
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
const js = ['geo', 'judge', 'tiles', 'scene', 'app'].map(n => strip(rd(`src/${n}.js`))).join('\n');
const put = { '/*CSS*/': rd('src/style.css'), '/*THREE*/': rd('vendor/three-0.128.0/three.min.js'), '/*CFG*/': 'const CFG=' + JSON.stringify(cfg).replace(/</g, '\\u003c') + ';', '/*JS*/': js };
let html = rd('src/index.html'); for (const k in put) html = html.replace(k, () => put[k]);
fs.mkdirSync(new URL(`dist/${release}/`, root), { recursive: true });
const out = `dist/${release}/BosaiLab_${area.stage}_${release}.html`; fs.writeFileSync(new URL(out, root), html);
console.log(`${out}  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB  学校 ${cfg.schools.map(s => s.name).join('、')}`);
