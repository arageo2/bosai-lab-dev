/* 資料の状態 → 表示文。S3設計書 第1稿 第5章の順序 */
export const AX = {
  cov: ['範囲内', '範囲外', '未整備', '不明'], get: ['成功', '部分欠損', '失敗', '未試行'],
  read: ['着色あり', '着色なし', '境界', '判定保留']
};
export const COV = { inside: '範囲内', outside: '範囲外', none: '未整備', unverified: '不明' };
/**
 * release=public … 11行の順序どおり。判定を出すのは「範囲内・成功」の着色あり／なしの2通りだけ
 * release=dev    … 対象範囲が「不明」のときだけ保留せずに読み、prov（仮）を付ける
 */
export function judge(cov, get, read, release = 'public', name = '洪水', water = true) {
  const hold = (row, t, b) => ({ hold: true, row, t, b }), no = water ? '浸水しない' : '災害が起きない';
  if (get === '未試行') return hold(1, `${name}の地図を、まだ開いていません`, '開くと、この場所の想定を調べられます。');
  if (get === '失敗') return hold(2, '地図を読みこめませんでした', `通信がうまくいっていません。${no}という意味ではありません。`);
  if ((cov === '範囲外' || cov === '未整備') && read === '着色あり') return hold(3, '資料の情報が合っていません', '地図の色と、調べた範囲の記録がくいちがっています。ここでは判断しません。');
  if (cov === '未整備') return hold(4, `${name}の想定図が、まだ見られません`, `図が作られていないか、このサイトに届いていません。${no}という意味ではありません。`);
  if (cov === '範囲外') return hold(5, 'この地図が調べた範囲の外です', 'ほかの川や、ほかの災害の地図も確かめよう。');
  const prov = cov === '不明';
  if (prov && release !== 'dev') return hold(6, 'ここが調べられた場所か、分かりません', '色があってもなくても、この地図だけでは判断しません。');
  if (get === '部分欠損') return hold(7, '地図の一部が欠けています', '灰色のななめ線は、データがない部分です。見えている部分だけで決めないようにしよう。');
  if (read === '境界') return hold(8, '色の境目にあります', '少しずれるだけで色が変わります。まわりもふくめて見よう。');
  if (read === '判定保留') return hold(9, '色を読み取れませんでした', '地図を大きくして、自分の目で確かめよう。');
  if (read === '着色あり') return { hold: false, prov, row: 10, t: water ? '浸水が想定されています' : '区域の色がついています', b: water ? '色は、地面からの水の深さの想定です。建物の中の被害までは分かりません。' : '想定された区域に入っています。建物の中の被害までは分かりません。' };
  return { hold: false, prov, row: 11, t: 'この想定では、色がついていません', b: '安全という意味ではありません。小さな川や、雨水がたまる水害は、別の地図で確かめよう。' };
}

/* ----- 土砂災害。3種類（土石流、急傾斜地の崩壊、地すべり）を1つずつ読み、欠けを消さない ----- */
export const ZONE = { color: '区域の色あり', edge: '色の境目', none: '色なし', unknown: '凡例にない色', part: '一部の画像がない', absent: '図がない', fail: '読みこめません', load: '読みこみ中', off: '対象の外', notyet: '範囲を未確認' };
/** 1種類の状態。o は survey() の結果。学校の画素に色がなくても、500 m以内の画像が欠けていれば「一部の画像がない」 */
export function zoneState(o) {
  if (!o) return 'load'; if (o.pointState === 'fail') return 'fail'; if (o.pointState === 'absent') return 'absent'; if (o.pointState !== 'ok') return 'fail';
  if (o.read === '境界') return 'edge'; if (o.point) return o.point.hold || !o.point.name ? 'unknown' : 'color'; if (o.fail || o.absent) return 'part'; return 'none';
}
/** 3種類をまとめた見出し。「色なし」は、3種類すべてを読めて、どれにも色がないときだけ */
export function zoneSum(st) {
  const all = k => st.length > 0 && st.every(s => s === k), has = k => st.includes(k), whole = st.length === 3 && st.every(s => s === 'color' || s === 'none');
  if (!st.length || has('load')) return { v: '読みこみ中', hold: true };
  if (all('fail')) return { v: '読みこめません', hold: true }; if (all('absent')) return { v: 'データなし', hold: true };
  if (all('off')) return { v: '対象の外', hold: true }; if (all('notyet')) return { v: '範囲を未確認', hold: true };
  if (has('color')) return whole ? { v: '区域の色あり', hold: false } : { v: '着色あり（ほかの区分は未確認）', hold: false, part: true };
  if (whole) return { v: '色なし', hold: false };
  if (has('edge') && st.length === 3 && st.every(s => s === 'edge' || s === 'none')) return { v: '色の境目', hold: true };
  return { v: '一部保留', hold: true, part: true };
}
/** 1点の画素（[r,g,b,a]／'absent'／'fail'）を、その図の凡例だけで読む。一致しない色を区域とは言わない */
export function zonePixel(p, legend) {
  if (p === 'absent' || p === 'fail') return { s: p }; if (!Array.isArray(p)) return { s: 'fail' }; if (!p[3]) return { s: 'none' };
  const c = p[3] === 255 && legend.find(z => z.rgb.every((v, n) => v === p[n])); return c ? { s: 'color', name: c.name } : { s: 'unknown' };
}
