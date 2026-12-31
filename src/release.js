/** 組み立ての前の点検。public では、1つでも未確認があれば理由の一覧を返す（＝組み立て失敗） */
export function releaseProblems(release, data) {
  if (release !== 'dev' && release !== 'public') return [`release は dev か public だけです：${release}`];
  const p = [];
  if (!data.schools?.length) p.push('学校が1校もありません');
  if (release === 'dev') return p;
  if (data.release !== 'public') p.push(`学校データが公開用ではありません：release=${data.release}`);
  for (const s of data.schools || []) {
    if (s.status !== 'confirmed') p.push(`${s.id}：位置が未確認です（status=${s.status}）`);
    const cov = Object.entries(s.coverage || {});
    if (!cov.length) p.push(`${s.id}：対象範囲の記録がありません`);
    for (const [k, v] of cov) if (!['inside', 'outside', 'none', 'link_only'].includes(v)) p.push(`${s.id}：${k} の対象範囲が未確認です（${v}）`);
  }
  return p;
}
