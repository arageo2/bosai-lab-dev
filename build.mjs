/* src と data を1つの HTML にまとめる。 node build.mjs --release dev|public */
import fs from 'node:fs'; import { createHash } from 'node:crypto'; import { execFile } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { makeArea, neededTiles } from './src/geo.js'; import { releaseProblems, publicSchools } from './src/release.js';
const root = new URL('.', import.meta.url), rd = p => fs.readFileSync(new URL(p, root), 'utf8');
const i = process.argv.indexOf('--release'), release = i > 0 ? process.argv[i + 1] : 'dev';
const pub = release === 'public', has = p => fs.existsSync(new URL(p, root)), dev = JSON.parse(rd('data/schools.dev.json')), src = JSON.parse(rd('data/sources.json'));
// public は data/public/ の3つのファイルだけを使う。なければ失敗する（dev のデータで代用しない）
const js1 = p => { try { return JSON.parse(rd(p)); } catch { return null; } }, area = pub ? js1('data/public/areas.json') : JSON.parse(rd('data/areas.dev.json')), raw = pub && has('data/public/s2_current.csv') ? fs.readFileSync(new URL('data/public/s2_current.csv', root)) : null;
const data = pub ? { ledger: js1('data/public/release.json'), csv: raw?.toString('utf8'), sha: raw && createHash('sha256').update(raw).digest('hex'), areas: area, provisional: dev.schools } : dev;
const bad = releaseProblems(release, data);
if (bad.length) { console.error(`組み立てを中止しました（release=${release}）\n- ` + bad.join('\n- ')); process.exit(1); }
const list0 = pub ? publicSchools(data) : dev.schools, use = pub ? list0.map(s => s.id) : area.schools;
// この段階で使う学校だけを入れる。ほかの学校の座標は HTML に入れない
const cfg = {
  release, stage: area.stage, built: new Date().toISOString().slice(0, 10),
  schools: list0.filter(s => use.includes(s.id)).map(s => ({ id: s.id, name: s.name, lon: s.lon, lat: s.lat, status: s.status, coverage: s.coverage, evidence: s.evidence, area: area.areas[s.id], city: src.cities[s.id] })),
  later: list0.filter(s => !use.includes(s.id)).map(s => s.name), sources: src.layers, ledger: pub ? { approval: data.ledger.approval, revision: data.ledger.revision, layers: data.ledger.layers } : null, credits: src.credits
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
const put = { '/*TITLE*/': pub ? '防災ラボ' : '防災ラボ（開発版・位置は仮）', '/*TILES*/': tiles, '/*CSS*/': rd('src/style.css'), '/*THREE*/': rd('vendor/three-0.128.0/three.min.js'), '/*CFG*/': 'const CFG=' + JSON.stringify(cfg).replace(/</g, '\\u003c') + ';', '/*JS*/': js };
let html = rd('src/index.html'); for (const k in put) html = html.replace(k, () => put[k]);
if (pub) { const leak = dev.schools.filter(s => html.includes(String(s.lon)) || html.includes(String(s.lat))); if (leak.length) { console.error('組み立てを中止しました：公開版に、開発用の仮の座標が入っています（' + leak.map(s => s.id).join('、') + '）'); process.exit(1); } }
fs.mkdirSync(new URL(`dist/${release}/`, root), { recursive: true });
const out = `dist/${release}/BosaiLab_${area.stage}_${release}.html`; fs.writeFileSync(new URL(out, root), html);
console.log(`${out}  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB  学校 ${cfg.schools.map(s => s.name).join('、')}`);
