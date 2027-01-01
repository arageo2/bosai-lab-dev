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
const day = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const num = v => typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN;
/** 証跡の URL。https、有効なホスト名（1つずつの区切りが英数字で始まり終わる。最後は英字）、中身のあるパス。数字だけの番地、試験用に予約された名前（RFC 2606）は受け付けない */
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/, RESERVED = /(^|\.)(invalid|example|test|localhost|local|example\.(com|net|org))$/;
export function goodUrl(v) {
  const m = typeof v === 'string' && /^https:\/\/([A-Za-z0-9.-]+)\/\S+$/.exec(v); if (!m) return false; const h = m[1].toLowerCase(), a = h.split('.'); let u; try { u = new URL(v); } catch { return false; }
  return h.length <= 253 && a.length >= 2 && a.every(l => LABEL.test(l)) && /^([a-z]{2,}|xn--[a-z0-9-]+)$/.test(a[a.length - 1]) && !RESERVED.test(h) && u.hostname === h;
}
/** 「未確認」「仮」「TBD」など、確かめていないことを表す言葉が入っていないか。全角と半角は区別しない。迷うときは止める */
const VAGUE = /未(確認|定|確定|詳|記入|入力|調査|承認|決定|回答|公表|発表)|不明|不詳|暫定|(確認|調査|照会|作成|検討|準備)中|要確認|あとで|後日|仮(?![屋名谷宿又])|素案|原案|草案|下書き|ダミー|サンプル|[?]|(^|[^a-z])(tbd|tbc|tba|todo|fixme|unknown|unverified|unconfirmed|undefined|null|none|nan|pending|provisional|tentative|temporary|draft|dummy|placeholder|sample|n\/a|xxx+)([^a-z]|$)/;
export const clear = v => { if (!str(v)) return false; const t = v.normalize('NFKC').trim().toLowerCase(); return /[\p{L}\p{N}]/u.test(t) && !VAGUE.test(t) && !/^(なし|無し|無|na|最新版?|現行版?|同上)$/.test(t); };
/** 版は、どの版かを後から特定できること。数字（漢数字、元年もよい）か「初版」がいる */
const edition = v => clear(v) && /\p{Nd}|[〇一二三四五六七八九十]|元年|初版/u.test(v.normalize('NFKC'));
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
  const ap = L.approval; if (!obj(ap) || ap.approved !== true || !clear(ap.by) || !past(ap.date) || !goodUrl(ap.record)) p.push('総監督の公開承認（approved、by、date、record）がそろっていません');
  const early = d => day(d) && day(ap?.date) && d <= ap.date; // 確認日は、総監督の承認日と同じか、それより前
  /** 根拠：資料名、版、確認日、確認者、証跡、承認 */
  const proof = (e, at) => { if (!obj(e)) { p.push(`${at}：根拠がありません`); return; } if (!clear(e.source)) p.push(`${at}：source がないか、未確認を表す言葉が入っています`); if (!edition(e.edition)) p.push(`${at}：edition がないか、どの版か分かりません（未確認、仮などは不可。年か版の番号が必要）`); if (!past(e.checked)) p.push(`${at}：確認日が正しくありません`); else if (!early(e.checked)) p.push(`${at}：確認日が総監督の承認日より後です`); if (!team?.has(e.reviewer)) p.push(`${at}：確認者が一覧にありません`); if (!goodUrl(e.proof)) p.push(`${at}：証跡のURLが正しくありません`); if (e.approved !== true) p.push(`${at}：承認されていません`); };
  const lay = obj(L.layers) ? L.layers : {}; for (const k of LAYERS) { proof(own(lay, k) ? lay[k] : null, `資料 ${k}`); if (own(lay, k) && obj(lay[k])) { if (lay[k].legend !== 'confirmed') p.push(`資料 ${k}：公式の凡例を確かめていません`); if (lay[k].terms !== 'approved') p.push(`資料 ${k}：利用条件が承認されていません`); } }
  // S2 の正式出力
  const s2 = readS2(data.csv), byKey = new Map(); p.push(...s2.bad);
  if (!obj(L.s2) || !hex(L.s2.sha256) || L.s2.sha256 !== data.sha) p.push('S2 の正式出力が、台帳に書いた SHA-256 と一致しません'); const use = obj(L.s2) ? L.s2.use : ''; if (!['embed', 'redistribute'].includes(use)) p.push('S2 の利用形態は embed か redistribute だけです');
  for (const r of s2.rows) {
    const at = `S2 ${r.site}`; if (byKey.has(keyOf(r)) || [...byKey.values()].some(q => q.site === r.site)) p.push(`${at}：同じ校地が2回あります`); byKey.set(keyOf(r), r);
    if (![r.site, r.revision, r.point, r.source].every(token)) p.push(`${at}：IDの形がちがいます`); if (!clear(r.source)) p.push(`${at}：資料のIDが未確認を表しています`); if (r.revision !== L.revision) p.push(`${at}：版が台帳とちがいます`); if (r.use !== use) p.push(`${at}：利用形態が台帳とちがいます`);
    if (!(r.lon > 122 && r.lon < 154 && r.lat > 20 && r.lat < 46)) p.push(`${at}：座標が正しくありません`); if (!team?.has(r.reviewer)) p.push(`${at}：確認者が一覧にありません`); if (!past(r.date) || !early(r.date)) p.push(`${at}：確認日が正しくありません`); if (!goodUrl(r.proof)) p.push(`${at}：証跡のURLが正しくありません`);
    if ((data.provisional || []).some(q => Math.abs(q.lon - r.lon) < 1e-6 && Math.abs(q.lat - r.lat) < 1e-6)) p.push(`${at}：開発用の仮の点と同じ座標です`);
  }
  // 学校
  const S = Array.isArray(L.schools) ? L.schools : [], used = new Set(), ids = new Set(); if (!S.length) p.push('学校が1校もありません');
  for (const s of S) {
    if (!obj(s) || !token(s.id)) { p.push('学校のIDの形がちがいます'); continue; } const at = s.id; if (ids.has(at)) p.push(`${at}：同じ学校が2回あります`); ids.add(at);
    if (!clear(s.name)) p.push(`${at}：学校名がないか、未確認を表す言葉が入っています`); if (s.status !== 'confirmed') p.push(`${at}：位置が未確認です（status=${s.status}）`); if (own(s, 'lon') || own(s, 'lat')) p.push(`${at}：台帳に座標を書かないでください（S2 の正式出力だけを使います）`);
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
