// functions/api/admin/checkin/[[path]].js — 관리자 QR 입장 확인
//   POST /api/admin/checkin/lookup   { qr } 또는 { code }
//   POST /api/admin/checkin/enter    { qr|code, people_in, force }
//   POST /api/admin/checkin/undo     { qr|code }   (실수로 입장 처리한 경우)
//   GET  /api/admin/checkin/summary  오늘 입장 현황
// 헤더: x-admin-key (환경변수 ADMIN_SCAN_KEY와 같아야 함), x-device (기기 이름)

const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});
const kst = (date, time) => new Date(`${date}T${time}:00+09:00`).getTime();
const todayKST = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const hmKST = (iso) => new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
const dot = (d) => String(d || '').replace(/-/g, '.');

function authed(request, env) {
  const key = env.ADMIN_SCAN_KEY || '';
  const got = request.headers.get('x-admin-key') || '';
  if (!key || got.length !== key.length) return false;
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

// QR 내용(KNY1:토큰) 또는 예약번호(KY + 6자리 + 6자)
function parseInput(b) {
  const raw = String((b && (b.qr || b.code)) || '').trim();
  if (raw.startsWith('KNY1:') && raw.length > 10) return { token: raw.slice(5) };
  const code = raw.toUpperCase().replace(/\s/g, '');
  if (/^KY\d{6}[A-Z0-9]{6}$/.test(code)) return { code };
  return null;
}

async function findRes(db, key, today) {
  const where = key.token ? 'r.qr_token = ?1' : 'r.reservation_code = ?1';
  return db.prepare(
    `SELECT r.id, r.reservation_code, r.location_id, r.slot_id, r.location, r.time_slot,
            r.date, r.date_end, r.start_time, r.end_time, r.people, r.name,
            substr(r.phone, -4) AS phone4, r.student_name, r.student_note,
            r.status, r.cancelled_at, r.cancel_reason,
            c.people_in, c.checked_at, c.forced, c.checked_by
     FROM reservations r
     LEFT JOIN checkins c ON c.reservation_id = r.id AND c.checkin_date = ?2
     WHERE ${where}`).bind(key.token || key.code, today).first();
}

// 관리자 [팝업 및 우천 관리]에서 막은 회차인지
async function slotClosed(db, r, today) {
  try {
    const loc = await db.prepare('SELECT id, name, slug FROM locations WHERE id = ?').bind(r.location_id).first();
    if (!loc) return false;
    const { results } = await db.prepare(
      'SELECT closed_slots FROM daily_settings WHERE target_date=?1 AND (location=?2 OR location=?3 OR location=?4)')
      .bind(today, loc.name, String(loc.id), loc.slug).all();
    const set = new Set();
    for (const row of results) {
      if (!row.closed_slots) continue;
      let list;
      try { list = JSON.parse(row.closed_slots); } catch { list = String(row.closed_slots).split(','); }
      [].concat(list).forEach((v) => { const s = String(v).trim(); if (s) set.add(s); });
    }
    return set.has('all') || set.has('전체') || set.has(r.time_slot) ||
           set.has(String(r.slot_id)) || set.has(r.start_time);
  } catch { return false; }
}

async function judge(db, r, today) {
  if (r.status === 'cancelled') return { level: 'red', reason: '취소된 예약입니다.' };
  if (r.status !== 'confirmed') return { level: 'red', reason: '결제가 완료되지 않은 예약입니다.' };
  if (today < r.date || today > r.date_end) {
    const range = r.date === r.date_end ? dot(r.date) : `${dot(r.date)} ~ ${dot(r.date_end)}`;
    return { level: 'red', reason: `오늘은 이용일이 아닙니다. (이용일 ${range})` };
  }
  if (r.checked_at) return { level: 'red', reason: `오늘 이미 입장했습니다. (${hmKST(r.checked_at)}, ${r.people_in}명)` };

  const rule = await db.prepare(
    'SELECT checkin_before_min FROM reservation_rules WHERE is_active=1 ORDER BY id DESC LIMIT 1').first();
  const before = rule ? Number(rule.checkin_before_min) || 0 : 30;
  const now = Date.now();
  const warns = [];
  if (now < kst(today, r.start_time) - before * 60000)
    warns.push(`입장 시간 전입니다. (${r.start_time} 시작, ${before}분 전부터 입장)`);
  if (now > kst(today, r.end_time)) warns.push(`회차가 끝났습니다. (${r.end_time} 종료)`);
  if (await slotClosed(db, r, today)) warns.push('운영 중단(우천 등)으로 막은 회차입니다.');
  return warns.length ? { level: 'yellow', reason: warns.join(' ') } : { level: 'green', reason: '입장 가능합니다.' };
}

async function summary(db, today) {
  const { results } = await db.prepare(
    `SELECT r.location, COUNT(*) AS cnt, COALESCE(SUM(c.people_in), 0) AS ppl
     FROM checkins c JOIN reservations r ON r.id = c.reservation_id
     WHERE c.checkin_date = ? GROUP BY r.location ORDER BY r.location`).bind(today).all();
  return { date: today, items: results, total: results.reduce((a, x) => a + (x.ppl || 0), 0) };
}

const pub = (r) => ({     // 화면에 보낼 값 (qr_token, 전체 연락처는 보내지 않음)
  reservation_code: r.reservation_code, location: r.location, time_slot: r.time_slot,
  date: r.date, date_end: r.date_end, start_time: r.start_time, end_time: r.end_time,
  people: r.people, name: r.name, phone4: r.phone4,
  student_name: r.student_name, student_note: r.student_note,
  status: r.status, cancelled_at: r.cancelled_at, cancel_reason: r.cancel_reason,
  checkin: r.checked_at ? { people_in: r.people_in, at: hmKST(r.checked_at), forced: !!r.forced, by: r.checked_by } : null,
});

async function readBody(request) { try { return await request.json(); } catch { return null; } }

async function handleLookup(db, b) {
  const key = parseInput(b);
  if (!key) return json({ error: '인식할 수 없는 QR코드 또는 예약번호입니다.' }, 400);
  const today = todayKST();
  const r = await findRes(db, key, today);
  if (!r) return json({ error: '등록되지 않은 QR코드입니다.' }, 404);
  return json({ reservation: pub(r), verdict: await judge(db, r, today) });
}

async function handleEnter(db, b, who) {
  const key = parseInput(b);
  if (!key) return json({ error: '인식할 수 없는 QR코드 또는 예약번호입니다.' }, 400);
  const today = todayKST();
  const r = await findRes(db, key, today);
  if (!r) return json({ error: '등록되지 않은 QR코드입니다.' }, 404);
  const v = await judge(db, r, today);
  if (v.level === 'red') return json({ error: v.reason, verdict: v, reservation: pub(r) }, 409);
  if (v.level === 'yellow' && b.force !== true)
    return json({ error: '확인이 필요한 예약입니다. [그래도 입장]을 눌러주세요.', verdict: v, reservation: pub(r) }, 409);

  const n = Number(b.people_in ?? r.people);
  if (!Number.isInteger(n) || n < 1 || n > r.people)
    return json({ error: `입장 인원은 1~${r.people}명까지 가능합니다.` }, 400);

  try {
    await db.prepare(
      'INSERT INTO checkins (reservation_id, checkin_date, people_in, forced, checked_by) VALUES (?, ?, ?, ?, ?)')
      .bind(r.id, today, n, v.level === 'yellow' ? 1 : 0, who || null).run();
  } catch (e) {
    if (String(e && e.message || e).includes('UNIQUE'))
      return json({ error: '방금 다른 기기에서 입장 처리되었습니다.' }, 409);
    throw e;
  }
  return json({ ok: true, people_in: n, forced: v.level === 'yellow', summary: await summary(db, today) });
}

async function handleUndo(db, b) {
  const key = parseInput(b);
  if (!key) return json({ error: '인식할 수 없는 QR코드 또는 예약번호입니다.' }, 400);
  const today = todayKST();
  const r = await findRes(db, key, today);
  if (!r) return json({ error: '등록되지 않은 QR코드입니다.' }, 404);
  const res = await db.prepare('DELETE FROM checkins WHERE reservation_id = ? AND checkin_date = ?')
    .bind(r.id, today).run();
  return json({ ok: true, removed: res.meta.changes, summary: await summary(db, today) });
}

export async function onRequest({ request, env, params }) {
  const db = env.DB;
  if (!db) return json({ error: 'DB 연결(DB 바인딩)이 설정되지 않았습니다.' }, 500);
  if (!env.ADMIN_SCAN_KEY) return json({ error: '서버에 관리자 키(ADMIN_SCAN_KEY)가 설정되지 않았습니다.' }, 500);
  if (!authed(request, env)) return json({ error: '관리자 키가 올바르지 않습니다.' }, 401);

  let who = '';
  try { who = decodeURIComponent(request.headers.get('x-device') || '').slice(0, 30); } catch {}
  const path = [].concat(params.path || []).join('/');
  try {
    if (request.method === 'GET' && path === 'summary') return json(await summary(db, todayKST()));
    if (request.method !== 'POST') return json({ error: 'Not found' }, 404);
    const b = await readBody(request);
    if (!b) return json({ error: '잘못된 요청입니다.' }, 400);
    if (path === 'lookup') return await handleLookup(db, b);
    if (path === 'enter')  return await handleEnter(db, b, who);
    if (path === 'undo')   return await handleUndo(db, b);
    return json({ error: 'Not found' }, 404);
  } catch (e) {
    console.error('checkin api error', e);
    return json({ error: '서버 오류가 발생했습니다.' }, 500);
  }
}
