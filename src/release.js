/* 公開前の点検。1つでも確かめられないことがあれば、理由の一覧を返す（＝組み立て失敗）。分からないときは必ず止める
   public の材料は3つだけ：
   ledger … data/public/release.json。公開承認の台帳（承認、確認者、資料ごとの版と利用条件、学校ごとの6つの災害の範囲と根拠）
   csv    … data/public/s2_current.csv。S2 の正式出力（policy.py の current() が返すファイルそのもの）
   sha    … そのファイルの SHA-256。学校の座標は、この CSV からだけ取る。台帳に座標を書いたら止める */
export const HAZARDS = { flood: ['inside', 'outside', 'none'], landslide: ['inside', 'outside', 'none'], inland: ['inside', 'outside', 'none'], tsunami: ['inside', 'outside', 'none'], surge: ['inside', 'outside', 'none'], shake: ['link_only'] };
export const LAYERS = ['flood', 'slide1', 'slide2', 'slide3', 'inland', 'tsunami', 'surge'];
export const S2_HEAD = 'site,revision,point,lon,lat,source,proof,reviewer,date,use';
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v), str = v => typeof v === 'string' && v.trim().length > 0, own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const token = v => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v), who = v => typeof v === 'string' && /^T[0-9]{2,8}$/.test(v), hex = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const url = v => typeof v === 'string' && /^https:\/\/[A-Za-z0-9.-]+\/\S+$/.test(v), day = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const num = v => typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN;
/** S2 の CSV を読む。引用符や列のずれは受け付けない */
export function readS2(csv) {
  if (!str(csv)) return { rows: [], bad: ['S2 の正式出力（s2_current.csv）がありません'] }; const bad = [], [head, ...lines] = csv.replace(/^\ufeff/, '').replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
  if (head !== S2_HEAD) return { rows: [], bad: ['S2 の正式出力の見出しがちがいます'] };
  const rows = lines.map((l, i) => { const c = l.split(','); if (c.length !== 10 || l.includes('"')) { bad.push(`S2 の正式出力 ${i + 2}行目：形がちがいます`); return null; } const [site, revision, point, lon, lat, source, proof, reviewer, date, use] = c; return { site, revision, point, lon: num(lon), lat: num(lat), source, proof, reviewer, date, use }; }).filter(Boolean);
  if (!lines.length) bad.push('S2 の正式出力に、公開できる点がありません'); return { rows, bad };
}
const keyOf = r => [r.site, r.revision, r.point].join('|');
/** dev … 学校が1校以上あること。public … data = { ledger, csv, sha, areas, provisional, today } */
export function releaseProblems(release, data) {
  if (release !== 'dev' && release !== 'public') return [`release は dev か public だけです：${release}`];
  if (!obj(data)) return ['データがありません'];
  if (release === 'dev') return Array.isArray(data.schools) && data.schools.length ? [] : ['学校が1校もありません'];
  const { ledger: L, areas } = data, p = [], today = data.today || new Date().toISOString().slice(0, 10), past = v => day(v) && v <= today;
  if (!obj(L)) return ['公開承認の台帳（data/public/release.json）がありません。仮の学校データからは公開版を作れません'];
  if (L.release !== 'public') p.push(`台帳が公開用ではありません：release=${L.release}`);
  if (!str(areas?.stage)) p.push('版の名前（data/public/areas.json の stage）がありません');
  if (!token(L.revision)) p.push('台帳の版（revision）がありません');
  const team = Array.isArray(L.reviewers) && L.reviewers.length && L.reviewers.every(who) ? new Set(L.reviewers) : null; if (!team) p.push('台帳の確認者の一覧が正しくありません');
  const ap = L.approval; if (!obj(ap) || ap.approved !== true || !str(ap.by) || !past(ap.date) || !url(ap.record)) p.push('総監督の公開承認（approved、by、date、record）がそろっていません');
  /** 根拠：資料名、版、確認日、確認者、証跡、承認 */
  const proof = (e, at) => { if (!obj(e)) { p.push(`${at}：根拠がありません`); return; } for (const k of ['source', 'edition']) if (!str(e[k])) p.push(`${at}：${k} がありません`); if (!past(e.checked)) p.push(`${at}：確認日が正しくありません`); if (!team?.has(e.reviewer)) p.push(`${at}：確認者が一覧にありません`); if (!url(e.proof)) p.push(`${at}：証跡のURLが正しくありません`); if (e.approved !== true) p.push(`${at}：承認されていません`); };
  const lay = obj(L.layers) ? L.layers : {}; for (const k of LAYERS) { proof(own(lay, k) ? lay[k] : null, `資料 ${k}`); if (own(lay, k) && obj(lay[k])) { if (lay[k].legend !== 'confirmed') p.push(`資料 ${k}：公式の凡例を確かめていません`); if (lay[k].terms !== 'approved') p.push(`資料 ${k}：利用条件が承認されていません`); } }
  // S2 の正式出力
  const s2 = readS2(data.csv), byKey = new Map(); p.push(...s2.bad);
  if (!obj(L.s2) || !hex(L.s2.sha256) || L.s2.sha256 !== data.sha) p.push('S2 の正式出力が、台帳に書いた SHA-256 と一致しません'); const use = obj(L.s2) ? L.s2.use : ''; if (!['embed', 'redistribute'].includes(use)) p.push('S2 の利用形態は embed か redistribute だけです');
  for (const r of s2.rows) {
    const at = `S2 ${r.site}`; if (byKey.has(keyOf(r)) || [...byKey.values()].some(q => q.site === r.site)) p.push(`${at}：同じ校地が2回あります`); byKey.set(keyOf(r), r);
    if (![r.site, r.revision, r.point, r.source].every(token)) p.push(`${at}：IDの形がちがいます`); if (r.revision !== L.revision) p.push(`${at}：版が台帳とちがいます`); if (r.use !== use) p.push(`${at}：利用形態が台帳とちがいます`);
    if (!(r.lon > 122 && r.lon < 154 && r.lat > 20 && r.lat < 46)) p.push(`${at}：座標が正しくありません`); if (!team?.has(r.reviewer)) p.push(`${at}：確認者が一覧にありません`); if (!past(r.date) || ap?.date && r.date > ap.date) p.push(`${at}：確認日が正しくありません`); if (!url(r.proof)) p.push(`${at}：証跡のURLが正しくありません`);
    if ((data.provisional || []).some(q => Math.abs(q.lon - r.lon) < 1e-6 && Math.abs(q.lat - r.lat) < 1e-6)) p.push(`${at}：開発用の仮の点と同じ座標です`);
  }
  // 学校
  const S = Array.isArray(L.schools) ? L.schools : [], used = new Set(), ids = new Set(); if (!S.length) p.push('学校が1校もありません');
  for (const s of S) {
    if (!obj(s) || !token(s.id)) { p.push('学校のIDの形がちがいます'); continue; } const at = s.id; if (ids.has(at)) p.push(`${at}：同じ学校が2回あります`); ids.add(at);
    if (!str(s.name)) p.push(`${at}：学校名がありません`); if (s.status !== 'confirmed') p.push(`${at}：位置が未確認です（status=${s.status}）`); if (own(s, 'lon') || own(s, 'lat')) p.push(`${at}：台帳に座標を書かないでください（S2 の正式出力だけを使います）`);
    const k = [s.site, L.revision, s.point].join('|'); if (!byKey.has(k)) p.push(`${at}：S2 の正式出力に、対応する校地と点がありません`); else used.add(k);
    const cov = obj(s.coverage) ? s.coverage : {}, ev = obj(s.evidence) ? s.evidence : {};
    for (const h in HAZARDS) { if (!own(cov, h)) p.push(`${at}：${h} の対象範囲の記録がありません`); else if (!HAZARDS[h].includes(cov[h])) p.push(`${at}：${h} の対象範囲が正しくありません（${cov[h]}）`); proof(own(ev, h) ? ev[h] : null, `${at}：${h}`); }
    for (const h of new Set([...Object.keys(cov), ...Object.keys(ev)])) if (!own(HAZARDS, h)) p.push(`${at}：知らない災害の項目があります（${h}）`);
    const a = obj(areas?.areas) && own(areas.areas, at) ? areas.areas[at] : null; if (!obj(a) || !(a.sizeKm > 0) || !obj(a.offsetKm) || !obj(a.views) || !Array.isArray(a.names)) p.push(`${at}：見せる範囲（data/public/areas.json）がありません`);
  }
  for (const [k, r] of byKey) if (!used.has(k)) p.push(`S2 ${r.site}：台帳のどの学校にも対応しません`);
  return p;
}
/** 点検に通ったデータから、画面で使う学校の一覧を作る。座標は S2 の正式出力の値 */
export function publicSchools({ ledger: L, csv }) { const { rows } = readS2(csv); return L.schools.map(s => { const r = rows.find(q => q.site === s.site && q.revision === L.revision && q.point === s.point); return { id: s.id, name: s.name, status: s.status, lon: r.lon, lat: r.lat, coverage: s.coverage, evidence: s.evidence }; }); }
