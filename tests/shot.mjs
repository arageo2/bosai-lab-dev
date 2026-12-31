/* 画面を開いて写真をとる。 node tests/shot.mjs 出力先 [幅x高さ] [操作,…] */
import { open, step } from './lib.mjs';
const [, , out, size = '1366x768', acts = ''] = process.argv, [w, h] = size.split('x').map(Number);
const b = await open({ w, h }); for (const a of acts.split(',').filter(Boolean)) await step(b.page, a);
await b.page.screenshot({ path: out });
b.log = b.log.filter(s => !/404/.test(s)); console.log(JSON.stringify(await b.page.evaluate(() => ({ gl: BL.gl, t: BL.S.t, n: BL.S.n, ele: BL.S.ele, holes: BL.S.holes, odd: BL.S.odd, res: Object.fromEntries(Object.entries(BL.S.res).map(([k, o]) => [k, { p: o.point?.name || o.point?.rgb || o.pointState, max: o.max?.name, pc: +(o.colored / o.total * 100).toFixed(1), read: o.read, unk: o.unknown, abs: o.absent, fail: o.fail }])), over: document.documentElement.scrollWidth - innerWidth }))), b.log);
await b.close();
