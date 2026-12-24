// functions/api/reserve/[[path]].js
//   GET  config | GET slots | POST submit | POST pay/approve | POST pay/return
//   POST ticket | POST lookup | POST cancel
// 취소 규정: 강습 불가 / 그 외 이용일 전날 23:59(KST)까지 / 결제대기는 언제든

const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

const HOLD_MIN = 15;
const PASS_CUTOFF_MIN = 60;
const CODE_RE = /^KY\d{6}[A-Z0-9]{6}$/;
const NO_CANCEL_KINDS = ['course'];

// ---------- 시간 ----------
const kst = (date, time) => new Date(`${date}T${time}:00+09:00`).getTime();
const dow = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(Date.parse(s));
const todayKST = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());
const clip = (v, n = 100) => String(v ?? '').trim().slice(0, n);
const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const isPassKind = (k) => k === 'pass' || k === 'season';

function courseDeadline(termStart) {
  const d = new Date(`${termStart}T00:00:00Z`);
  do { d.setUTCDate(d.getUTCDate() - 1); } while (d.getUTCDay() !== 5);
  return kst(d.toISOString().slice(0, 10), '18:00');
}

// 취소할 수 없는 이유 (가능하면 null)
function cancelBlock(r, kind, checkins, today) {
  if (r.status === 'cancelled') return '이미 취소된 예약입니다.';
  if (r.status === 'pending') return null;
  if (checkins) return '입장 기록이 있는 예약은 취소할 수 없습니다.';
  if (NO_CANCEL_KINDS.includes(kind)) return '강습은 신청 후 취소·환불이 불가합니다. (강습 문의 041-660-3980)';
  if (today >= r.date) return '이용일 당일(0시부터)에는 취소할 수 없습니다. 취소는 이용일 전날 23:59까지 가능합니다.';
  return null;
}

// ---------- 랜덤 ----------
function randToken() {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const ymd = todayKST().replace(/-/g, '').slice(2);
  return 'KY' + ymd + Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => A[x % A.length]).join('');
}

// ---------- KCP ----------
const kcpLive = (env) => String(env.KCP_MODE || 'test').toLowerCase() === 'live';
const kcpApi = (env) => (kcpLive(env) ? 'https://spl.kcp.co.kr' : 'https://stg-spl.kcp.co.kr');
const payEnabled = (env) => !!env.KCP_SITE_CD;
const retUrl = (origin) => `${origin}/api/reserve/pay/return`;

async function kcpRegister(env, origin, code, amount, goodName) {
  const resp = await fetch(`${kcpApi(env)}/std/tradeReg/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      site_cd: env.KCP_SITE_CD, kcp_cert_info: env.KCP_CERT_INFO,
      ordr_idxx: code, good_mny: String(amount), good_name: goodName,
      pay_method: 'CARD', Ret_URL: retUrl(origin), escw_used: 'N', user_agent: '',
    }),
  });
  const k = await resp.json().catch(() => null);
  if (!k || k.Code !== '0000' || !k.approvalKey || !k.PayUrl)
    throw new Error(`trade register fail [${k && k.Code}] ${k && k.Message}`);
  return { approval_key: k.approvalKey, pay_url: k.PayUrl, trace_no: k.traceNo || '' };
}

async function approvePay(db, env, code, enc) {
  const r = await db.prepare('SELECT * FROM reservations WHERE reservation_code=?').bind(code).first();
  if (!r) return { status: 404, error: '예약을 찾을 수 없습니다.' };
  if (r.status === 'confirmed') return { r };
  if (!(r.status === 'pending' || (r.status === 'cancelled' && r.cancelled_by === 'system')))
    return { status: 409, error: '결제할 수 없는 예약입니다.' };
  if (!env.KCP_SITE_CD || !env.KCP_CERT_INFO)
    return { status: 500, error: '결제 승인 설정이 완료되지 않았습니다. 고객센터로 문의해 주세요.' };
  if (!enc.enc_data || !enc.enc_info || !enc.tran_cd)
    return { status: 400, error: '결제 정보가 올바르지 않습니다.' };

  let k = null;
  try {
    const resp = await fetch(`${kcpApi(env)}/gw/enc/v1/payment`, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        tran_cd: String(enc.tran_cd), site_cd: env.KCP_SITE_CD, kcp_cert_info: env.KCP_CERT_INFO,
        enc_data: String(enc.enc_data), enc_info: String(enc.enc_info),
        ordr_mony: String(r.amount), pay_type: 'PACA', ordr_no: code,
      }),
    });
    k = await resp.json();
  } catch (e) {
    console.error('kcp approve fetch error', code, e);
    return { status: 502, error: '결제 승인 서버에 연결하지 못했습니다. 잠시 후 예약조회에서 상태를 확인해 주세요.' };
  }
  if (!k || k.res_cd !== '0000') {
    console.error('kcp approve fail', code, k && k.res_cd, k && k.res_msg);
    return { status: 402, error: `결제가 승인되지 않았습니다. [${(k && k.res_cd) || '-'}] ${(k && k.res_msg) || ''}` };
  }
  if (Number(k.amount) !== Number(r.amount)) {
    console.error('kcp amount mismatch', code, k.tno, k.amount, r.amount);
    return { status: 409, error: `결제 금액이 맞지 않습니다. 고객센터로 문의해 주세요. (거래번호 ${k.tno})` };
  }
  try {
    await db.prepare(
      `UPDATE reservations SET status='confirmed', pay_tno=?, pay_method='card', paid_at=?,
         cancelled_at=NULL, cancelled_by=NULL, cancel_reason=NULL
       WHERE id=? AND status!='confirmed'`
    ).bind(String(k.tno || ''), nowIso(), r.id).run();
  } catch (e) {
    console.error('confirm after pay error', code, k.tno, e);
    return { status: 500, error: `결제는 완료되었지만 예약 확정 중 문제가 생겼습니다. 고객센터로 문의해 주세요. (거래번호 ${k.tno})` };
  }
  return { r };
}

// KCP 카드 취소 서명 (site_cd^tno^STSC, SHA256withRSA)
// ---------- KCP 개인키 읽기 (암호화 PKCS#8 / PKCS#8 / PKCS#1 모두 지원) ----------
const derHex = (b, n) => Array.from(b.slice(n.start, n.end), (x) => x.toString(16).padStart(2, '0')).join('');
const derInt = (b, n) => { let v = 0; for (let i = n.start; i < n.end; i++) v = v * 256 + b[i]; return v; };
function derRead(b, pos) {
  let len = b[pos + 1], off = pos + 2;
  if (len & 0x80) {
    const cnt = len & 0x7f; len = 0;
    for (let i = 0; i < cnt; i++) len = len * 256 + b[off + i];
    off += cnt;
  }
  return { tag: b[pos], start: off, end: off + len };
}
function derKids(b, node) {
  const out = []; let p = node.start;
  while (p < node.end) { const c = derRead(b, p); out.push(c); p = c.end; }
  return out;
}
function derWrap(tag, bytes) {
  let n = bytes.length; const len = [];
  if (n < 128) len.push(n);
  else { const t = []; while (n) { t.unshift(n & 255); n = Math.floor(n / 256); } len.push(0x80 | t.length, ...t); }
  return Uint8Array.from([tag, ...len, ...bytes]);
}

// PKCS#1(RSA PRIVATE KEY) → PKCS#8
function pkcs1ToPkcs8(p1) {
  const ver = [0x02, 0x01, 0x00];
  const alg = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
  return derWrap(0x30, Uint8Array.from([...ver, ...alg, ...derWrap(0x04, p1)]));
}

// 암호화된 PKCS#8 (PBES2 + PBKDF2 + AES-CBC) 풀기
async function pbes2Decrypt(der, pw) {
  if (!pw) throw new Error('KCP_PRIVATE_KEY_PW(개인키 비밀번호)가 등록되지 않았습니다.');
  const top = derKids(der, derRead(der, 0));
  const alg = derKids(der, top[0]);
  if (derHex(der, alg[0]) !== '2a864886f70d01050d') throw new Error('지원하지 않는 암호화 형식입니다 (PBES2 아님).');
  const [kdf, enc] = derKids(der, alg[1]);
  const kdfP = derKids(der, kdf);
  if (derHex(der, kdfP[0]) !== '2a864886f70d01050c') throw new Error('지원하지 않는 키 유도 방식입니다 (PBKDF2 아님).');
  const kp = derKids(der, kdfP[1]);
  const salt = der.slice(kp[0].start, kp[0].end);
  const iterations = derInt(der, kp[1]);
  let hash = 'SHA-1';
  const prf = kp.slice(2).find((n) => n.tag === 0x30);
  if (prf) {
    const po = derHex(der, derKids(der, prf)[0]);
    if (po === '2a864886f70d0209') hash = 'SHA-256';
    else if (po !== '2a864886f70d0207') throw new Error('지원하지 않는 PRF 방식입니다: ' + po);
  }
  const encP = derKids(der, enc);
  const encOid = derHex(der, encP[0]);
  const klen = { '608648016503040102': 128, '608648016503040116': 192, '60864801650304012a': 256 }[encOid];
  if (!klen) throw new Error(encOid === '2a864886f70d0307'
    ? '3DES로 암호화된 키라서 지원하지 않습니다.' : '지원하지 않는 암호 방식입니다: ' + encOid);
  const iv = der.slice(encP[1].start, encP[1].end);
  const data = der.slice(top[1].start, top[1].end);
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  const aes = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash }, base,
    { name: 'AES-CBC', length: klen }, false, ['decrypt']);
  try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, aes, data)); }
  catch { throw new Error('개인키 비밀번호가 맞지 않습니다 (KCP_PRIVATE_KEY_PW 확인).'); }
}

let KCP_KEY_CACHE = null;
async function kcpKey(env) {
  if (KCP_KEY_CACHE) return KCP_KEY_CACHE;
  const raw = String(env.KCP_PRIVATE_KEY || '');
  if (!raw.trim()) throw new Error('KCP_PRIVATE_KEY가 등록되지 않았습니다.');
  if (/Proc-Type/i.test(raw)) throw new Error('예전 방식(Proc-Type)으로 암호화된 키는 지원하지 않습니다.');
  const head = (raw.match(/-----BEGIN ([^-]+)-----/) || [])[1] || 'PRIVATE KEY';
  if (head.includes('CERTIFICATE')) throw new Error('인증서가 등록되어 있습니다. PRIKEY 파일 내용을 넣어 주세요.');
  const b64 = raw.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  let der = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  if (head === 'ENCRYPTED PRIVATE KEY') der = await pbes2Decrypt(der, String(env.KCP_PRIVATE_KEY_PW || ''));
  else if (head === 'RSA PRIVATE KEY') der = pkcs1ToPkcs8(der);
  KCP_KEY_CACHE = await crypto.subtle.importKey('pkcs8', der,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  return KCP_KEY_CACHE;
}

// KCP 카드 취소 서명 (site_cd^tno^STSC, SHA256withRSA)
async function kcpSign(env, text) {
  const key = await kcpKey(env);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}

async function kcpCancel(env, tno, reason) {
  console.log('kcp cancel start', tno);
  const sign = await kcpSign(env, `${env.KCP_SITE_CD}^${tno}^STSC`);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const resp = await fetch(`${kcpApi(env)}/gw/mod/v1/cancel`, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        site_cd: env.KCP_SITE_CD, kcp_cert_info: env.KCP_CERT_INFO, kcp_sign_data: sign,
        tno: String(tno), mod_type: 'STSC', mod_desc: reason,
      }),
      signal: ctl.signal,
    });
    const text = await resp.text();
    console.log('kcp cancel resp', resp.status, text.slice(0, 500));
    try { return JSON.parse(text); }
    catch { throw new Error(`kcp non-json ${resp.status}: ${text.slice(0, 200)}`); }
  } finally {
    clearTimeout(timer);
  }
}

const cancelPending = (db, code, reason) => db.prepare(
  `UPDATE reservations SET status='cancelled', cancelled_at=?, cancelled_by='system', cancel_reason=?
   WHERE reservation_code=? AND status='pending'`
).bind(nowIso(), reason, code).run();

// ---------- DB ----------
const getRule = (db) =>
  db.prepare('SELECT * FROM reservation_rules WHERE is_active=1 ORDER BY id DESC LIMIT 1').first();

async function getLoc(db, slug) {
  const loc = await db.prepare('SELECT * FROM locations WHERE slug=? AND is_active=1')
    .bind(String(slug || '')).first();
  if (loc && loc.ptype) loc.kind = loc.ptype;
  return loc;
}

function notOpenMsg(loc) {
  if (!loc.open_at) return null;
  const [d, t] = String(loc.open_at).split(' ');
  if (isDate(d) && /^\d{2}:\d{2}$/.test(t || '') && Date.now() < kst(d, t))
    return `접수 시작: ${d.replace(/-/g, '.')} ${t}`;
  return null;
}

async function dayInfo(db, rule, date) {
  if (!isDate(date)) return { open: false, reason: '날짜 형식이 올바르지 않습니다.' };
  if (date < rule.start_date || date > rule.end_date) return { open: false, reason: '운영기간이 아닙니다.' };
  const ov = await db.prepare('SELECT * FROM calendar_days WHERE date=?').bind(date).first();
  let type;
  if (ov) type = ov.day_type;
  else {
    const d = dow(date);
    const closed = String(rule.closed_weekdays || '').split(',').filter(Boolean).map(Number);
    type = closed.includes(d) ? 'closed' : (d === 0 || d === 6 ? 'weekend' : 'weekday');
  }
  if (type === 'closed') return { open: false, reason: (ov && ov.memo) || '휴장일입니다.' };
  return { open: true, type, openAfter: ov ? ov.open_after : null, memo: ov ? (ov.memo || '') : '' };
}

async function closedSlots(db, loc, date) {
  const set = new Set();
  try {
    const { results } = await db.prepare(
      'SELECT closed_slots FROM daily_settings WHERE target_date=?1 AND (location=?2 OR location=?3 OR location=?4)'
    ).bind(date, loc.name, String(loc.id), loc.slug).all();
    for (const row of results) {
      if (!row.closed_slots) continue;
      let list;
      try { list = JSON.parse(row.closed_slots); } catch { list = String(row.closed_slots).split(','); }
      [].concat(list).forEach((v) => { const s = String(v).trim(); if (s) set.add(s); });
    }
  } catch (e) { /* 구조 차이 대응 */ }
  return set;
}
const isClosed = (set, s) =>
  set.has('all') || set.has('전체') || set.has(s.slot_name) || set.has(String(s.id)) || set.has(s.start_time);

function slotState(s, date, rule, closed, kind) {
  if (closed && isClosed(closed, s)) return 'closed';
  const lim = kind === 'course' ? courseDeadline(date)
    : isPassKind(kind) ? kst(date, s.end_time) - PASS_CUTOFF_MIN * 60000
    : kst(date, s.start_time) - (rule.book_cutoff_min || 0) * 60000;
  if (Date.now() >= lim) return 'past';
  if (s.remain <= 0) return 'full';
  return 'open';
}

async function dailySlots(db, rule, loc, date, info) {
  const { results } = await db.prepare(
    `SELECT s.id, s.slot_name, s.start_time, s.end_time, s.capacity,
       s.capacity - COALESCE((SELECT SUM(r.people) FROM reservations r
         WHERE r.slot_id=s.id AND r.date=?1
           AND (r.status='confirmed' OR (r.status='pending' AND r.pay_expires_at > ?4))),0) AS remain
     FROM time_slots s
     WHERE s.location_id=?2 AND s.is_active=1 AND s.day_type IN ('all', ?3)
     ORDER BY s.start_time`
  ).bind(date, loc.id, info.type, Date.now()).all();
  const closed = await closedSlots(db, loc, date);
  return results
    .filter((s) => !(info.openAfter && s.start_time < info.openAfter))
    .map((s) => ({
      id: s.id, round_label: s.slot_name, start_time: s.start_time, end_time: s.end_time,
      capacity: s.capacity, remain: Math.max(0, s.remain), state: slotState(s, date, rule, closed, loc.kind),
    }));
}

async function courseSlots(db, rule, loc) {
  const { results } = await db.prepare(
    `SELECT s.id, s.slot_name, s.start_time, s.end_time, s.capacity, s.term_no, s.term_start, s.term_end,
       s.capacity - COALESCE((SELECT SUM(r.people) FROM reservations r
         WHERE r.slot_id=s.id AND (r.status='confirmed' OR (r.status='pending' AND r.pay_expires_at > ?2))),0) AS remain
     FROM time_slots s WHERE s.location_id=?1 AND s.is_active=1
     ORDER BY s.term_no, s.start_time`
  ).bind(loc.id, Date.now()).all();
  return results.map((s) => ({
    id: s.id, round_label: s.slot_name, start_time: s.start_time, end_time: s.end_time,
    capacity: s.capacity, term_no: s.term_no, term_start: s.term_start, term_end: s.term_end,
    remain: Math.max(0, s.remain), state: slotState(s, s.term_start, rule, null, 'course'),
  }));
}

async function seasonSlots(db, rule, loc) {
  const { results } = await db.prepare(
    `SELECT s.id, s.slot_name, s.start_time, s.end_time, s.capacity,
       s.capacity - COALESCE((SELECT SUM(r.people) FROM reservations r
         WHERE r.slot_id=s.id AND (r.status='confirmed' OR (r.status='pending' AND r.pay_expires_at > ?2))),0) AS remain
     FROM time_slots s WHERE s.location_id=?1 AND s.is_active=1
     ORDER BY s.start_time`
  ).bind(loc.id, Date.now()).all();
  return results.map((s) => ({
    id: s.id, round_label: s.slot_name, start_time: s.start_time, end_time: s.end_time,
    capacity: s.capacity, remain: Math.max(0, s.remain),
    state: slotState(s, rule.end_date, rule, null, 'season'),
  }));
}

const ticketOf = (r) => ({
  location: r.location, time_slot: r.time_slot, date: r.date, date_end: r.date_end,
  start_time: r.start_time, end_time: r.end_time, people: r.people, name: r.name,
  student_name: r.student_name, amount: r.amount || 0,
});

// ---------- 핸들러 ----------
async function handleConfig(db, env) {
  const rule = await getRule(db);
  if (!rule) return json({ error: '운영 설정이 없습니다.' }, 404);
  const { results: programs } = await db.prepare(
    `SELECT slug AS id, name, COALESCE(ptype, kind) AS kind, max_people, people_note, notice,
            address_notice_text AS address_notice, privacy_items, open_at, price
     FROM locations WHERE is_active=1 ORDER BY sort, id`
  ).all();
  const { results: days } = await db.prepare(
    'SELECT date, day_type, open_after, memo FROM calendar_days WHERE date BETWEEN ? AND ?'
  ).bind(rule.start_date, rule.end_date).all();
  return json({
    rule: { start_date: rule.start_date, end_date: rule.end_date, closed_weekdays: rule.closed_weekdays },
    programs, days,
    pay: { enabled: payEnabled(env), mode: kcpLive(env) ? 'live' : 'test' },
  });
}

async function handleSlots(db, url) {
  const rule = await getRule(db);
  const loc = await getLoc(db, url.searchParams.get('program'));
  if (!rule || !loc) return json({ error: '예약 항목을 찾을 수 없습니다.' }, 404);
  if (loc.kind === 'course')
    return json({ slots: await courseSlots(db, rule, loc), closedMsg: notOpenMsg(loc) });
  if (loc.kind === 'season')
    return json({ slots: await seasonSlots(db, rule, loc), closedMsg: notOpenMsg(loc) });
  const date = url.searchParams.get('date');
  const info = await dayInfo(db, rule, date);
  if (!info.open) return json({ slots: [], reason: info.reason });
  return json({ slots: await dailySlots(db, rule, loc, date, info), memo: info.memo, closedMsg: notOpenMsg(loc) });
}

async function handleSubmit(db, env, request, url) {
  let b;
  try { b = await request.json(); } catch { return json({ error: '잘못된 요청입니다.' }, 400); }

  const rule = await getRule(db);
  const loc = await getLoc(db, b.program_id);
  if (!rule || !loc) return json({ error: '예약 항목을 찾을 수 없습니다.' }, 404);
  const om = notOpenMsg(loc);
  if (om) return json({ error: om }, 403);
  if (b.agree !== true) return json({ error: '개인정보 수집 및 이용에 동의해 주세요.' }, 400);
  if (loc.kind === 'course' && b.seosan_agree !== true)
    return json({ error: '서산시 관내 거주자 확인 사항에 동의해 주세요.' }, 400);

  const slot = await db.prepare('SELECT * FROM time_slots WHERE id=? AND location_id=? AND is_active=1')
    .bind(Number(b.slot_id) || 0, loc.id).first();
  if (!slot) return json({ error: '회차를 다시 선택해 주세요.' }, 400);

  const name = clip(b.name, 30);
  const phone = clip(b.phone, 20).replace(/\D/g, '');
  if (!name || !/^01\d{8,9}$/.test(phone)) return json({ error: '이름과 연락처를 확인해 주세요.' }, 400);

  let date, dateEnd, people, timeLabel, rec;

  if (loc.kind === 'course') {
    date = slot.term_start; dateEnd = slot.term_end || slot.term_start; people = 1;
    timeLabel = `${slot.term_no ? slot.term_no + '기 ' : ''}${slot.slot_name}`;
    const sName = clip(b.student_name, 30), sBirth = clip(b.student_birth, 10);
    if (!sName || !isDate(sBirth)) return json({ error: '수강생 이름과 생년월일을 확인해 주세요.' }, 400);
    if (sBirth < '2014-01-01' || sBirth > '2020-12-31')
      return json({ error: '강습 대상 연령(2014.01.01 ~ 2020.12.31 출생자)이 아닙니다.' }, 400);
    const ca1 = clip(b.address1, 200), ca2 = clip(b.address2, 200), cpc = clip(b.postcode, 10);
    if (!ca1 || !ca2) return json({ error: '주소와 상세주소를 입력해 주세요.' }, 400);
    if (!ca1.includes('서산')) return json({ error: '강습은 서산시 관내 거주자만 신청할 수 있습니다.' }, 400);
    rec = {
      email: null, birth: null,
      address: [cpc && `[${cpc}]`, ca1, ca2].filter(Boolean).join(' '),
      sName, sBirth, sNote: clip(b.student_note, 300) || null,
    };
  } else {
    if (loc.kind === 'season') {
      date = rule.start_date; dateEnd = rule.end_date;
    } else {
      date = clip(b.date, 10); dateEnd = date;
      const info = await dayInfo(db, rule, date);
      if (!info.open) return json({ error: info.reason }, 400);
      if (!['all', info.type].includes(slot.day_type) || (info.openAfter && slot.start_time < info.openAfter))
        return json({ error: '선택한 날짜에 운영하지 않는 회차입니다.' }, 400);
      if (isClosed(await closedSlots(db, loc, date), slot))
        return json({ error: '예약할 수 없는 회차입니다.' }, 409);
    }
    people = Number(b.people);
    if (!Number.isInteger(people) || people < 1 || people > loc.max_people)
      return json({ error: `인원은 1~${loc.max_people}명까지 가능합니다.` }, 400);
    const birth = clip(b.birth, 10);
    if (!isDate(birth) || birth > todayKST()) return json({ error: '생년월일을 확인해 주세요.' }, 400);
    rec = { email: null, birth, address: null, sName: null, sBirth: null, sNote: null };
    timeLabel = slot.slot_name;
  }

  const limit = loc.kind === 'course' ? courseDeadline(date)
    : isPassKind(loc.kind) ? kst(dateEnd, slot.end_time) - PASS_CUTOFF_MIN * 60000
    : kst(date, slot.start_time) - (rule.book_cutoff_min || 0) * 60000;
  if (Date.now() >= limit) return json({ error: '예약이 마감되었습니다.' }, 409);

  const price = Number(loc.price) || 0;
  const amount = loc.kind === 'course' ? price : price * people;
  const paid = amount > 0;
  const mobile = b.device === 'mobile';
  if (paid && !payEnabled(env)) return json({ error: '결제 준비 중입니다. 잠시 후 다시 시도해 주세요.' }, 503);
  if (paid && mobile && !env.KCP_CERT_INFO) return json({ error: '모바일 결제 준비 중입니다. PC에서 결제해 주세요.' }, 503);

  await db.prepare(
    `UPDATE reservations SET status='cancelled', cancelled_at=?, cancelled_by='system', cancel_reason='결제 미완료'
     WHERE slot_id=? AND date=? AND phone=? AND status='pending' AND COALESCE(student_name,'')=?`
  ).bind(nowIso(), slot.id, date, phone, rec.sName || '').run();

  const now = Date.now();
  const status = paid ? 'pending' : 'confirmed';
  const expires = paid ? now + HOLD_MIN * 60000 : null;

  let created = null;
  for (let i = 0; i < 3 && !created; i++) {
    const code = makeCode();
    const token = randToken();
    try {
      const r = await db.prepare(
        `INSERT INTO reservations
           (reservation_code, qr_token, location_id, slot_id, location, time_slot,
            date, date_end, start_time, end_time, name, phone, email, birthdate, address,
            people, student_name, student_birth, student_note, status, amount, pay_expires_at)
         SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22
         WHERE (SELECT COALESCE(SUM(people),0) FROM reservations
                WHERE slot_id=?4 AND date=?7
                  AND (status='confirmed' OR (status='pending' AND pay_expires_at > ?23))) + ?16
               <= (SELECT capacity FROM time_slots WHERE id=?4)`
      ).bind(code, token, loc.id, slot.id, loc.name, timeLabel,
             date, dateEnd, slot.start_time, slot.end_time, name, phone,
             rec.email, rec.birth, rec.address, people, rec.sName, rec.sBirth, rec.sNote,
             status, amount, expires, now).run();
      if (!r.meta.changes) return json({ error: '선택한 항목의 정원이 마감되었습니다.' }, 409);
      created = { code, token };
    } catch (e) {
      const m = String(e && e.message || e);
      if (m.includes('reservation_code') || m.includes('qr_token')) continue;
      if (m.includes('UNIQUE')) return json({ error: '같은 회차에 이미 예약이 있습니다.' }, 409);
      console.error('submit error', m);
      return json({ error: '저장 중 오류가 발생했습니다.' }, 500);
    }
  }
  if (!created) return json({ error: '잠시 후 다시 시도해 주세요.' }, 500);

  const { code, token } = created;
  const ticket = {
    location: loc.name, time_slot: timeLabel, date, date_end: dateEnd,
    start_time: slot.start_time, end_time: slot.end_time,
    people, name, student_name: rec.sName, amount,
  };
  if (!paid) return json({ ok: true, code, qr_token: token, ticket });

  const pay = {
    mode: kcpLive(env) ? 'live' : 'test',
    site_cd: env.KCP_SITE_CD,
    site_name: env.KCP_SITE_NAME || 'KNY KIDSPLAY',
    ordr_idxx: code,
    good_name: clip(`${loc.name} ${timeLabel}`, 40),
    good_mny: String(amount),
    buyr_name: name, buyr_tel2: phone, buyr_mail: '',
    hold_min: HOLD_MIN,
  };
  if (mobile) {
    try {
      Object.assign(pay, await kcpRegister(env, url.origin, code, amount, pay.good_name), { ret_url: retUrl(url.origin) });
    } catch (e) {
      console.error('kcp register error', code, e && e.message);
      await cancelPending(db, code, '결제 준비 실패');
      return json({ error: '결제창을 준비하지 못했습니다. 잠시 후 다시 시도해 주세요.' }, 502);
    }
  }
  return json({ ok: true, code, pay });
}

async function handleApprove(db, env, request) {
  let b;
  try { b = await request.json(); } catch { return json({ error: '잘못된 요청입니다.' }, 400); }
  const code = clip(b.code, 20).toUpperCase();
  if (!CODE_RE.test(code)) return json({ error: '결제 정보가 올바르지 않습니다.' }, 400);
  const a = await approvePay(db, env, code, { enc_data: b.enc_data, enc_info: b.enc_info, tran_cd: b.tran_cd });
  if (a.error) return json({ error: a.error }, a.status || 500);
  return json({ ok: true, code, qr_token: a.r.qr_token, ticket: ticketOf(a.r) });
}

async function handleReturn(db, env, request, url) {
  const back = (h) => Response.redirect(`${url.origin}/reserve#${h}`, 303);
  const fail = (m) => back('pay=fail&m=' + encodeURIComponent(m));
  try {
    const f = await request.formData();
    const g = (n) => String(f.get(n) || '');
    const code = (g('param_opt_1') || g('ordr_idxx')).trim().toUpperCase();
    if (!CODE_RE.test(code)) return fail('결제 정보가 올바르지 않습니다.');
    const resCd = g('res_cd');
    if (resCd !== '0000') {
      await cancelPending(db, code, '결제 미완료');
      return resCd === '3001' ? back('pay=cancel') : fail(`[${resCd || '-'}] ${g('res_msg')}`);
    }
    const a = await approvePay(db, env, code, { enc_data: g('enc_data'), enc_info: g('enc_info'), tran_cd: g('tran_cd') });
    if (a.error) return fail(a.error);
    return back(`pay=ok&c=${code}&t=${encodeURIComponent(a.r.qr_token)}`);
  } catch (e) {
    console.error('pay return error', e);
    return fail('결제 처리 중 오류가 발생했습니다. 예약조회에서 상태를 확인해 주세요.');
  }
}

async function handleTicket(db, request) {
  let b;
  try { b = await request.json(); } catch { return json({ error: '잘못된 요청입니다.' }, 400); }
  const code = clip(b.code, 20).toUpperCase();
  const token = clip(b.token, 64);
  if (!CODE_RE.test(code) || !token) return json({ error: '예약 정보를 확인해 주세요.' }, 400);
  const r = await db.prepare(
    "SELECT * FROM reservations WHERE reservation_code=? AND qr_token=? AND status='confirmed'"
  ).bind(code, token).first();
  if (!r) return json({ error: '예약을 찾을 수 없습니다. 예약조회에서 확인해 주세요.' }, 404);
  return json({ ok: true, code, qr_token: r.qr_token, ticket: ticketOf(r) });
}

// 예약조회
async function handleLookup(db, request) {
  let b;
  try { b = await request.json(); } catch { return json({ error: '잘못된 요청입니다.' }, 400); }
  const name = clip(b.name, 30);
  const phone = clip(b.phone, 20).replace(/\D/g, '');
  if (!name || !/^01\d{8,9}$/.test(phone)) return json({ error: '이름과 연락처를 확인해 주세요.' }, 400);

  const today = todayKST();
  const { results } = await db.prepare(
    `SELECT r.reservation_code AS code,
            CASE WHEN r.status='confirmed' THEN r.qr_token END AS qr_token,
            r.location, r.time_slot, r.date, r.date_end, r.start_time, r.end_time,
            r.people, r.name, r.student_name, r.status, r.amount, r.cancel_reason,
            COALESCE(l.ptype, l.kind) AS kind,
            (SELECT COUNT(*) FROM checkins c WHERE c.reservation_id = r.id) AS checkins
     FROM reservations r LEFT JOIN locations l ON l.id = r.location_id
     WHERE r.name=? AND r.phone=? AND r.date_end >= ?
       AND NOT (r.status='pending' AND COALESCE(r.pay_expires_at,0) <= ?)
       AND NOT (r.status='cancelled' AND r.cancelled_by='system')
     ORDER BY r.date, r.start_time LIMIT 20`
  ).bind(name, phone, today, Date.now()).all();

  return json({
    items: results.map(({ checkins, kind, ...x }) => {
      const block = cancelBlock(x, kind, checkins, today);
      return {
        ...x,
        amount: Number(x.amount) || 0,
        paid: x.status === 'confirmed' && Number(x.amount) > 0,
        can_cancel: x.status !== 'cancelled' && !block,
        cancel_block: x.status === 'cancelled' ? null : block,
      };
    }),
  });
}

// 고객 취소·환불: 먼저 취소로 잠근 뒤 KCP 카드 취소 → 거절되면 되돌림
async function handleCancel(db, env, request) {
  let b;
  try { b = await request.json(); } catch { return json({ error: '잘못된 요청입니다.' }, 400); }
  const name = clip(b.name, 30);
  const phone = clip(b.phone, 20).replace(/\D/g, '');
  const code = clip(b.code, 20).toUpperCase();
  if (!name || !/^01\d{8,9}$/.test(phone) || !CODE_RE.test(code))
    return json({ error: '예약 정보를 확인해 주세요.' }, 400);

  const r = await db.prepare(
    `SELECT r.id, r.status, r.date, r.amount, r.pay_tno,
            COALESCE(l.ptype, l.kind) AS kind,
            (SELECT COUNT(*) FROM checkins c WHERE c.reservation_id = r.id) AS checkins
     FROM reservations r LEFT JOIN locations l ON l.id = r.location_id
     WHERE r.reservation_code=? AND r.name=? AND r.phone=?`
  ).bind(code, name, phone).first();
  if (!r) return json({ error: '예약을 찾을 수 없습니다.' }, 404);

  const block = cancelBlock(r, r.kind, r.checkins, todayKST());
  if (block) return json({ error: block }, 409);

  const paid = r.status === 'confirmed' && Number(r.amount) > 0;
  if (paid && (!r.pay_tno || !env.KCP_PRIVATE_KEY || !env.KCP_CERT_INFO))
    return json({ error: '지금은 온라인 환불을 처리할 수 없습니다. 고객센터로 문의해 주세요.' }, 503);

  if (paid) {
    try { await kcpSign(env, 'check'); }
    catch (e) {
      console.error('kcp key error', e);
      return json({ error: '지금은 온라인 환불을 처리할 수 없습니다. 고객센터로 문의해 주세요.' }, 503);
    }
  }

  const reason = paid ? '고객 취소 (환불 처리 중)' : r.status === 'pending' ? '결제 전 고객 취소' : '고객 취소';
  const lock = await db.prepare(
    `UPDATE reservations SET status='cancelled', cancelled_at=?, cancelled_by='customer', cancel_reason=?
     WHERE id=? AND status=?`
  ).bind(nowIso(), reason, r.id, r.status).run();
  if (!lock.meta.changes) return json({ error: '이미 처리된 예약입니다. 다시 조회해 주세요.' }, 409);
  if (!paid) return json({ ok: true, refunded: 0 });

  let k = null;
  try {
    k = await kcpCancel(env, r.pay_tno, '고객 요청 취소');
  } catch (e) {
    console.error('kcp cancel unknown', code, r.pay_tno, e);
    await db.prepare('UPDATE reservations SET cancel_reason=? WHERE id=?')
      .bind(`고객 취소 (환불 확인 필요, 거래번호 ${r.pay_tno})`, r.id).run();
    return json({ error: `환불 결과를 확인하지 못했습니다. 고객센터로 문의해 주세요. (예약번호 ${code})` }, 500);
  }
  if (!k || k.res_cd !== '0000') {
    console.error('kcp cancel fail', code, r.pay_tno, k && k.res_cd, k && k.res_msg);
    await db.prepare(
      `UPDATE reservations SET status='confirmed', cancelled_at=NULL, cancelled_by=NULL, cancel_reason=NULL WHERE id=?`
    ).bind(r.id).run();
    return json({ error: `환불 처리에 실패했습니다. 고객센터로 문의해 주세요. [${(k && k.res_cd) || '-'}] ${(k && k.res_msg) || ''}` }, 502);
  }
  await db.prepare('UPDATE reservations SET cancel_reason=? WHERE id=?')
    .bind(`고객 취소 (카드 환불 완료${k.canc_time ? ' ' + k.canc_time : ''})`, r.id).run();
  return json({ ok: true, refunded: Number(r.amount) });
}

// ---------- 라우터 ----------
export async function onRequest({ request, env, params }) {
  const db = env.DB;
  if (!db) return json({ error: 'DB 연결(DB 바인딩)이 설정되지 않았습니다.' }, 500);
  const url = new URL(request.url);
  const path = [].concat(params.path || []).join('/');
  const m = request.method;
  try {
    if (m === 'GET'  && path === 'config')      return await handleConfig(db, env);
    if (m === 'GET'  && path === 'slots')       return await handleSlots(db, url);
    if (m === 'POST' && path === 'submit')      return await handleSubmit(db, env, request, url);
    if (m === 'POST' && path === 'pay/approve') return await handleApprove(db, env, request);
    if (m === 'POST' && path === 'pay/return')  return await handleReturn(db, env, request, url);
    if (m === 'POST' && path === 'ticket')      return await handleTicket(db, request);
    if (m === 'POST' && path === 'lookup')      return await handleLookup(db, request);
    if (m === 'POST' && path === 'cancel')      return await handleCancel(db, env, request);
        // ⚠️ 임시 점검용 (확인 후 바로 삭제)
    if (m === 'GET' && path === 'kcp-check') {
      const t0 = Date.now();
      try {
        await kcpSign(env, 'check');
        const k = await kcpCancel(env, '00000000000000', '연결 점검');
        return json({ step: 'kcp', ms: Date.now() - t0, res_cd: k.res_cd, res_msg: k.res_msg });
      } catch (e) {
        const head = (String(env.KCP_PRIVATE_KEY || '').match(/-----BEGIN ([^-]+)-----/) || [])[1] || '(없음)';
        return json({ step: 'error', ms: Date.now() - t0, key_head: head, error: String((e && e.message) || e) });
      }
    }

    return json({ error: 'Not found' }, 404);
  } catch (e) {
    console.error('reserve api error', e);
    return json({ error: '서버 오류가 발생했습니다.' }, 500);
  }
}

