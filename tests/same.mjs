/* 2つの HTML の中身をくらべる（取得日・作成日・画像を入れる順番のちがいは除く）。 node tests/same.mjs A.html B.html */
import fs from 'node:fs';
const rd = f => { const s = fs.readFileSync(f, 'utf8'), m = s.match(/<script type="application\/json" id="tiles">([^<]*)<\/script>/), t = m && m[1] ? JSON.parse(m[1]) : { t: {} };
  return { date: t.date, t: t.t, rest: s.replace(m ? m[1] : '', '').replace(/"built":"[\d-]+"/, '') }; };
const [a, b] = process.argv.slice(2).map(rd), keys = [...new Set([...Object.keys(a.t), ...Object.keys(b.t)])], diff = keys.filter(k => a.t[k] !== b.t[k]);
console.log(`画像 ${keys.length}枚のうち、ちがうもの ${diff.length}枚　取得日 ${a.date} と ${b.date}`); diff.slice(0, 20).forEach(k => console.log('  ' + k));
console.log(`画像以外：${a.rest === b.rest ? '同じ' : 'ちがう'}`); process.exit(diff.length || a.rest !== b.rest ? 1 : 0);
