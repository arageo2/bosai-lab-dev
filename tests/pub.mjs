/* 架空の学校で公開版を組み立てる。実在の学校、確認者、承認ではない。一時フォルダーの中だけで使い、data/public/ には置かない */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)); export const KEYS = ['flood', 'landslide', 'inland', 'tsunami', 'surge', 'shake'], TODAY = '2030-05-05';
/* 証跡の代わりに、このファイル自身を指す。架空だと書いてある実在のページなので、URL の点検だけが通る */
const REC = 'https://github.com/arageo2/bosai-lab-dev/blob/main/tests/pub.mjs';
const ev = k => ({ source: `架空の資料 ${k}`, edition: '架空 第1版', checked: '2026-10-01', reviewer: 'T927', proof: `${REC}#${k}`, approved: true });
/** 正しい一式（架空の2校）。毎回あたらしく作る */
export function good() {
  const school = (id, name, site, point) => ({ id, name, site, point, status: 'confirmed', coverage: { flood: 'inside', landslide: 'inside', inland: 'none', tsunami: 'outside', surge: 'outside', shake: 'link_only' }, evidence: Object.fromEntries(KEYS.map(k => [k, ev(k)])) });
  const rows = [['A', 'X1', 'pa', '139.123456', '35.654321', 'SRC', REC + '#pa', 'T927', '2026-10-01', 'embed'], ['B', 'X1', 'pb', '139.223456', '35.754321', 'SRC', REC + '#pb', 'T927', '2026-10-01', 'embed']];
  const one = { sizeKm: 7, offsetKm: { east: 0, north: 0 }, views: { all: { th: .5, ph: .93, d: 10.9 }, sch: { th: .5, ph: 1.02, d: 1.9 }, riv: { th: 1.15, ph: 1.13, d: 3.1 }, top: { th: 0, ph: .02, d: 11.5 } }, names: [], section: [] };
  return { rows, areas: { stage: 'TEST', areas: { kaku1: one, kaku2: one } }, ledger: { release: 'public', revision: 'X1', reviewers: ['T927'], approval: { approved: true, by: '架空の承認者', date: '2026-10-02', record: REC + '#approval' }, s2: { sha256: '', use: 'embed' }, layers: Object.fromEntries(['flood', 'slide1', 'slide2', 'slide3', 'inland', 'tsunami', 'surge'].map(k => [k, { ...ev(k), legend: 'confirmed', terms: 'approved' }])), schools: [school('kaku1', '架空第一高等学校', 'A', 'pa'), school('kaku2', '架空第二高等学校', 'B', 'pb')] } };
}
export const csvOf = rows => '\ufeffsite,revision,point,lon,lat,source,proof,reviewer,date,use\r\n' + rows.map(r => r.join(',') + '\r\n').join('');
/** releaseProblems に渡す形にする。S2 のファイルの SHA-256 は、change のあとで計算する */
export function pack(change = () => {}) { const g = good(); change(g); const csv = g.csv ?? csvOf(g.rows), sha = createHash('sha256').update(csv).digest('hex'); if (!g.badSha && g.ledger?.s2) g.ledger.s2.sha256 = sha; return { ledger: g.ledger, csv, sha, areas: g.areas, provisional: JSON.parse(fs.readFileSync(root + 'data/schools.dev.json')).schools, today: TODAY }; }
/** 一時フォルダーに写して、本物の build.mjs で組み立てる */
export function buildPub(change) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bosai-pub-')), p = pack(change); for (const f of ['src', 'vendor', 'data', 'build.mjs', 'package.json']) fs.cpSync(root + f, path.join(d, f), { recursive: true });
  fs.mkdirSync(d + '/data/public', { recursive: true }); if (p.ledger) fs.writeFileSync(d + '/data/public/release.json', JSON.stringify(p.ledger)); fs.writeFileSync(d + '/data/public/areas.json', JSON.stringify(p.areas)); fs.writeFileSync(d + '/data/public/s2_current.csv', p.csv);
  const r = spawnSync(process.execPath, ['build.mjs', '--release', 'public'], { cwd: d, encoding: 'utf8' }), html = d + '/dist/public/BosaiLab_TEST_public.html'; return { status: r.status, err: r.stderr, html: fs.existsSync(html) ? html : null, clean: () => fs.rmSync(d, { recursive: true, force: true }) };
}
