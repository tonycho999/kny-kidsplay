// functions/api/reserve/[[path]].js
// 예약 구분·회차·운영일은 모두 D1에서 읽음 (코드에 장소/시즌 문구 없음)
//   GET  /api/reserve/config
//   GET  /api/reserve/slots?program=rink&date=YYYY-MM-DD   (강습은 date 없이)
//   POST /api/reserve/submit
//   POST /api/reserve/lookup   { name, phone }

const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

// ---------- 시간 (표시·운영일은 KST, 비교는 절대시간) ----------
const kst = (date, time) => new Date(`${date}T${time}:00+09:00`).getTime();
const dow = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(Date.parse(s));
const todayKST = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());
const clip = (v, n = 100) => String(v ?? '').trim().slice(0, n);

// ---------- 랜덤 값 (Math.random 사용 금지) ----------
function randToken() {                       // 24바이트 → base64url 32자
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function makeCode() {                        // KY + 예약일(KST) 6자리 + 랜덤 6자
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const ymd = todayKST().replace(/-/g, '').slice(2);
  return 'KY' + ymd + Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => A[x % A.length]).join('');
}

// ---------- DB 조회 ----------
const getRule = (db) =>
  db.prepare('SELECT * FROM reservation_rules WHERE is_active=1 ORDER BY id DESC LIMIT 1').first();
const getLoc = (db, slug) =>
  db.prepare('SELECT * FROM locations WHERE slug=? AND is_active=1').bind(String(slug || '')).first();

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

// 관리자 [팝업 및 우천 관리]에서 막은 회차
// location: 이름/ID/slug 모두 허용, closed_slots: 쉼표 구분 또는 JSON 배열
async function closedSlots(db, loc, date) {
  const set = new Set();
  try {
    const { results } = await db.prepare(
      'SELECT closed_slots FROM daily_settings WHERE target_date=?1 AND (location=?2 OR location=?3 OR location=?4)')
      .bind(date, loc.name, String(loc.id), loc.slug).all();
    for (const row of results) {
      if (!row.closed_slots) continue;
      let list;
      try { list = JSON.parse(row.closed_slots); } catch { list = String(row.closed_slots).split(','); }
      [].concat(list).forEach((v) => { const s = String(v).trim(); if (s) set.add(s); });
    }
  } catch (e) { /* daily_settings 구조가 다르면 우천 차단 없이 진행 */ }
  return set;
}
const isClosed = (set, s) =>
  set.has('all') || set.has('전체') || set.has(s.slot_name) || set.has(String(s.id)) || set.has(s.start_time);

function slotState(s, date, rule, closed) {
  if (closed && isClosed(closed, s)) return 'closed';
  if (Date.now() >= kst(date, s.start_time) - (rule.book_cutoff_min || 0) * 60000) return 'past';
  if (s.remain <= 0) return 'full';
  return 'open';
}

// ---------- 회차 목록 ----------
async function dailySlots(db, rule, loc, date, info) {
  const { results } = await db.prepare(
    `SELECT s.id, s.slot_name, s.start_time, s.end_time, s.capacity,
       s.capacity - COALESCE((SELECT SUM(r.people) FROM reservations r
         WHERE r.slot_id=s.id AND r.date=?1 AND r.status!='cancelled'),0) AS remain
     FROM time_slots s
     WHERE s.location_id=?2 AND s.is_active=1 AND s.day_type IN ('all', ?3)
     ORDER BY s.start_time`).bind(date, loc.id, info.type).all();
  const closed = await closedSlots(db, loc, date);
  return results
    .filter((s) => !(info.openAfter && s.start_time < info.openAfter))
    .map((s) => ({
      id: s.id, round_label: s.slot_name, start_time: s.start_time, end_time: s.end_time,
      capacity: s.capacity, remain: Math.max(0, s.remain), state: slotState(s, date, rule, closed),
    }));
}

async function courseSlots(db, rule, loc) {
  const { results } = await db.prepare(
    `SELECT s.id, s.slot_name, s.start_time, s.end_time, s.capacity, s.term_no, s.term_start, s.term_end,
       s.capacity - COALESCE((SELECT SUM(r.people) FROM reservations r
         WHERE r.slot_id=s.id AND r.status!='cancelled'),0) AS remain
     FROM time_slots s WHERE s.location_id=? AND s.is_active=1
     ORDER BY s.term_no, s.start_time`).bind(loc.id).all();
  return results.map((s) => ({
    id: s.id, round_label: s.slot_name, start_time: s.start_time, end_time: s.end_time,
    capacity: s.capacity, term_no: s.term_no, term_start: s.term_start, term_end: s.term_end,
    remain: Math.max(0, s.remain), state: slotState(s, s.term_start, rule, null),
  }));
}

// ---------- 핸들러 ----------
async function handleConfig(db) {
  const rule = await getRule(db);
  if (!rule) return json({ error: '운영 설정이 없습니다.' }, 404);
  const { results: programs } = await db.prepare(
    `SELECT slug AS id, name, kind, max_people, people_note, notice,
            address_notice_text AS address_notice, privacy_items, open_at
     FROM locations WHERE is_active=1 ORDER BY sort, id`).all();
  const { results: days } = await db.prepare(
    'SELECT date, day_type, open_after, memo FROM calendar_days WHERE date BETWEEN ? AND ?')
    .bind(rule.start_date, rule.end_date).all();
  return json({
    rule: { start_date: rule.start_date, end_date: rule.end_date, closed_weekdays: rule.closed_weekdays },
    programs, days,
  });
}

async function handleSlots(db, url) {
  const rule = await getRule(db);
  const loc = await getLoc(db, url.searchParams.get('program'));
  if (!rule || !loc) return json({ error: '예약 항목을 찾을 수 없습니다.' }, 404);
  if (loc.kind === 'course')
    return json({ slots: await courseSlots(db, rule, loc), closedMsg: notOpenMsg(loc) });
  const date = url.searchParams.get('date');
  const info = await dayInfo(db, rule, date);
  if (!info.open) return json({ slots: [], reason: info.reason });
  return json({ slots: await dailySlots(db, rule, loc, date, info), memo: info.memo, closedMsg: notOpenMsg(loc) });
}

async function handleSubmit(db, request) {
  let b;
  try { b = await request.json(); } catch { return json({ error: '잘못된 요청입니다.' }, 400); }

  const rule = await getRule(db);
  const loc = await getLoc(db, b.program_id);
  if (!rule || !loc) return json({ error: '예약 항목을 찾을 수 없습니다.' }, 404);
  const om = notOpenMsg(loc);
  if (om) return json({ error: om }, 403);
  if (b.agree !== true) return json({ error: '개인정보 수집 및 이용에 동의해 주세요.' }, 400);

  const slot = await db.prepare('SELECT * FROM time_slots WHERE id=? AND location_id=? AND is_active=1')
    .bind(Number(b.slot_id) || 0, loc.id).first();
  if (!slot) return json({ error: '회차를 다시 선택해 주세요.' }, 400);

  const name = clip(b.name, 30);
  const phone = clip(b.phone, 20).replace(/\D/g, '');
  if (!name || !/^01\d{8,9}$/.test(phone)) return json({ error: '이름과 연락처를 확인해 주세요.' }, 400);

  let date, dateEnd, people, timeLabel, rec;

  if (loc.kind === 'course') {
    date = slot.term_start; dateEnd = slot.term_end || slot.term_start; people = 1;
    timeLabel = `${slot.term_no}기 ${slot.slot_name}`;
    const sName = clip(b.student_name, 30), sBirth = clip(b.student_birth, 10);
    if (!sName || !isDate(sBirth)) return json({ error: '수강생 이름과 생년월일을 확인해 주세요.' }, 400);
    rec = { email: null, birth: null, address: null, sName, sBirth, sNote: clip(b.student_note, 300) || null };
  } else {
    date = clip(b.date, 10); dateEnd = date;
    const info = await dayInfo(db, rule, date);
    if (!info.open) return json({ error: info.reason }, 400);
    if (!['all', info.type].includes(slot.day_type) || (info.openAfter && slot.start_time < info.openAfter))
      return json({ error: '선택한 날짜에 운영하지 않는 회차입니다.' }, 400);
    if (isClosed(await closedSlots(db, loc, date), slot))
      return json({ error: '운영이 중단된 회차입니다.' }, 409);

    people = Number(b.people);
    if (!Number.isInteger(people) || people < 1 || people > loc.max_people)
      return json({ error: `인원은 1~${loc.max_people}명까지 가능합니다.` }, 400);

    const email = clip(b.email, 100), birth = clip(b.birth, 10), a1 = clip(b.address1, 200);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !isDate(birth) || !a1)
      return json({ error: '이메일, 생년월일, 주소를 확인해 주세요.' }, 400);
    const pc = clip(b.postcode, 10);
    rec = {
      email, birth, address: [pc && `[${pc}]`, a1, clip(b.address2, 200)].filter(Boolean).join(' '),
      sName: null, sBirth: null, sNote: null,
    };
    timeLabel = slot.slot_name;
  }

  if (Date.now() >= kst(date, slot.start_time) - (rule.book_cutoff_min || 0) * 60000)
    return json({ error: '예약이 마감된 회차입니다.' }, 409);

  // 정원 검사를 INSERT 한 문장 안에서 처리 (동시 예약에도 초과되지 않음)
  for (let i = 0; i < 3; i++) {
    const code = makeCode();
    const token = randToken();
    try {
      const r = await db.prepare(
        `INSERT INTO reservations
           (reservation_code, qr_token, location_id, slot_id, location, time_slot,
            date, date_end, start_time, end_time, name, phone, email, birthdate, address,
            people, student_name, student_birth, student_note, status)
         SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,'confirmed'
         WHERE (SELECT COALESCE(SUM(people),0) FROM reservations
                WHERE slot_id=?4 AND date=?7 AND status!='cancelled') + ?16
               <= (SELECT capacity FROM time_slots WHERE id=?4)`)
        .bind(code, token, loc.id, slot.id, loc.name, timeLabel,
              date, dateEnd, slot.start_time, slot.end_time, name, phone,
              rec.email, rec.birth, rec.address, people, rec.sName, rec.sBirth, rec.sNote)
        .run();

      if (!r.meta.changes) return json({ error: '선택한 회차의 정원이 마감되었습니다.' }, 409);

      return json({
        ok: true,
        code,
        qr_token: token,
        ticket: {
          location: loc.name, time_slot: timeLabel,
          date, date_end: dateEnd, start_time: slot.start_time, end_time: slot.end_time,
          people, name, student_name: rec.sName,
        },
      });
    } catch (e) {
      const m = String(e && e.message || e);
      if (m.includes('reservation_code') || m.includes('qr_token')) continue;   // 랜덤값 겹침 → 다시 생성
      if (m.includes('UNIQUE')) return json({ error: '같은 회차에 이미 예약이 있습니다.' }, 409);
      console.error('submit error', m);
      return json({ error: '저장 중 오류가 발생했습니다.' }, 500);
    }
  }
  return json({ error: '잠시 후 다시 시도해 주세요.' }, 500);
}

// 예약확인: 이름 + 연락처 → 이용 예정 예약 (취소된 예약은 QR 없음)
async function handleLookup(db, request) {
  let b;
  try { b = await request.json(); } catch { return json({ error: '잘못된 요청입니다.' }, 400); }
  const name = clip(b.name, 30);
  const phone = clip(b.phone, 20).replace(/\D/g, '');
  if (!name || !/^01\d{8,9}$/.test(phone)) return json({ error: '이름과 연락처를 확인해 주세요.' }, 400);

  const rule = await getRule(db);
  const cut = (rule && Number(rule.cancel_cutoff_min)) || 0;
  const { results } = await db.prepare(
    `SELECT r.reservation_code AS code,
            CASE WHEN r.status='confirmed' THEN r.qr_token END AS qr_token,
            r.location, r.time_slot, r.date, r.date_end, r.start_time, r.end_time,
            r.people, r.name, r.student_name, r.status,
            (SELECT COUNT(*) FROM checkins c WHERE c.reservation_id = r.id) AS checkins
     FROM reservations r
     WHERE r.name=? AND r.phone=? AND r.date_end >= ?
     ORDER BY r.date, r.start_time LIMIT 20`).bind(name, phone, todayKST()).all();

  const now = Date.now();
  return json({
    items: results.map(({ checkins, ...x }) => ({
      ...x,
      checked_in: checkins > 0,
      can_cancel: x.status !== 'cancelled' && !checkins && now < kst(x.date, x.start_time) - cut * 60000,
    })),
  });
}

// 고객 취소: 예약번호 + 이름 + 연락처가 모두 맞아야 함
async function handleCancel(db, request) {
  let b;
  try { b = await request.json(); } catch { return json({ error: '잘못된 요청입니다.' }, 400); }
  const name = clip(b.name, 30);
  const phone = clip(b.phone, 20).replace(/\D/g, '');
  const code = clip(b.code, 20).toUpperCase();
  if (!name || !/^01\d{8,9}$/.test(phone) || !/^KY\d{6}[A-Z0-9]{6}$/.test(code))
    return json({ error: '예약 정보를 확인해 주세요.' }, 400);

  const r = await db.prepare(
    `SELECT r.id, r.status, r.date, r.start_time,
            (SELECT COUNT(*) FROM checkins c WHERE c.reservation_id = r.id) AS checkins
     FROM reservations r WHERE r.reservation_code=? AND r.name=? AND r.phone=?`)
    .bind(code, name, phone).first();
  if (!r) return json({ error: '예약을 찾을 수 없습니다.' }, 404);
  if (r.status === 'cancelled') return json({ error: '이미 취소된 예약입니다.' }, 409);
  if (r.checkins) return json({ error: '입장 기록이 있는 예약은 온라인으로 취소할 수 없습니다. 고객센터로 문의해 주세요.' }, 409);

  const rule = await getRule(db);
  const cut = (rule && Number(rule.cancel_cutoff_min)) || 0;
  if (Date.now() >= kst(r.date, r.start_time) - cut * 60000)
    return json({ error: '온라인 취소 가능 시간이 지났습니다. 고객센터로 문의해 주세요.' }, 409);

  const res = await db.prepare(
    `UPDATE reservations
     SET status='cancelled', cancelled_at=strftime('%Y-%m-%dT%H:%M:%SZ','now'),
         cancelled_by='customer', cancel_reason='고객 취소'
     WHERE id=? AND status!='cancelled'`).bind(r.id).run();
  if (!res.meta.changes) return json({ error: '이미 취소된 예약입니다.' }, 409);
  return json({ ok: true });
}

// ---------- 라우터 ----------
export async function onRequest({ request, env, params }) {
  const db = env.DB;
  if (!db) return json({ error: 'DB 연결(DB 바인딩)이 설정되지 않았습니다.' }, 500);
  const url = new URL(request.url);
  const path = [].concat(params.path || []).join('/');
  try {
    if (request.method === 'GET'  && path === 'config') return await handleConfig(db);
    if (request.method === 'GET'  && path === 'slots')  return await handleSlots(db, url);
    if (request.method === 'POST' && path === 'submit') return await handleSubmit(db, request);
    if (request.method === 'POST' && path === 'lookup') return await handleLookup(db, request);
    return json({ error: 'Not found' }, 404);
  } catch (e) {
    console.error('reserve api error', e);
    return json({ error: '서버 오류가 발생했습니다.' }, 500);
  }
}

    if (request.method === 'POST' && path === 'lookup') return await handleLookup(db, request);
    if (request.method === 'POST' && path === 'cancel') return await handleCancel(db, request);   // 🆕
