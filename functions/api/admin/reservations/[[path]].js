// functions/api/admin/reservations/[[path]].js — 관리자 예약자 리스트
//   GET  /api/admin/reservations/options
//   GET  /api/admin/reservations/list?location_id=&date=&slot_id=&status=&q=
//   POST /api/admin/reservations/cancel  { code, reason }
// ⚠️ 개인정보를 돌려주므로 Cloudflare Access로 /api/admin/* 보호 필수

const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-robots-tag': 'noindex, nofollow',
  },
});

const LIMIT = 1000;

// ptype 칸이 아직 없어도 동작하도록
async function getLocations(db) {
  try {
    const { results } = await db.prepare(
      'SELECT id, slug, name, COALESCE(ptype, kind) AS kind, is_active FROM locations ORDER BY sort, id').all();
    return results;
  } catch (e) {
    const { results } = await db.prepare(
      'SELECT id, slug, name, kind, is_active FROM locations ORDER BY sort, id').all();
    return results;
  }
}

async function handleOptions(db) {
  const locations = await getLocations(db);
  const { results: slots } = await db.prepare(
    `SELECT id, location_id, slot_name, start_time, end_time, term_no, is_active
     FROM time_slots ORDER BY location_id, term_no, start_time`).all();
  return json({ locations, slots });
}

// 결제 미완료로 시스템이 정리한 신청, 만료된 결제대기는 목록에서 제외
function buildWhere(p) {
  const where = [
    "NOT (r.status='cancelled' AND r.cancelled_by='system')",
    "NOT (r.status='pending' AND COALESCE(r.pay_expires_at,0) <= ?)",
  ];
  const args = [Date.now()];

  const loc = Number(p.get('location_id')) || 0;
  if (loc) { where.push('r.location_id = ?'); args.push(loc); }

  const slot = Number(p.get('slot_id')) || 0;
  if (slot) { where.push('r.slot_id = ?'); args.push(slot); }

  // 강습·시즌권처럼 기간이 있는 예약은 그 기간 안의 날짜면 포함
  const date = String(p.get('date') || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    where.push('r.date <= ? AND COALESCE(r.date_end, r.date) >= ?');
    args.push(date, date);
  }

  const status = String(p.get('status') || '');
  if (['confirmed', 'pending', 'cancelled'].includes(status)) { where.push('r.status = ?'); args.push(status); }

  const q = String(p.get('q') || '').trim().slice(0, 30);
  if (q) {
    const parts = ['r.name LIKE ?', 'r.student_name LIKE ?', 'r.reservation_code LIKE ?'];
    args.push(`%${q}%`, `%${q}%`, `%${q.toUpperCase()}%`);
    const digits = q.replace(/\D/g, '');
    if (digits.length >= 4) { parts.push('r.phone LIKE ?'); args.push(`%${digits}%`); }
    where.push('(' + parts.join(' OR ') + ')');
  }
  return { sql: where.join(' AND '), args };
}

async function handleList(db, url) {
  const { sql, args } = buildWhere(url.searchParams);

  const { results } = await db.prepare(
    `SELECT r.id, r.reservation_code, r.location_id, r.location, r.time_slot,
            r.date, r.date_end, r.start_time, r.end_time,
            r.name, r.phone, r.email, r.birthdate, r.address, r.people,
            r.student_name, r.student_birth, r.student_note,
            r.status, r.amount, r.pay_tno, r.paid_at,
            r.cancelled_at, r.cancelled_by, r.cancel_reason,
            (SELECT COUNT(*) FROM checkins c WHERE c.reservation_id = r.id) AS checkin_days,
            (SELECT MAX(c.checked_at) FROM checkins c WHERE c.reservation_id = r.id) AS last_checkin
     FROM reservations r
     WHERE ${sql}
     ORDER BY r.date, r.start_time, r.id
     LIMIT ${LIMIT + 1}`).bind(...args).all();

  const summary = await db.prepare(
    `SELECT COUNT(*) AS rows_total,
            COALESCE(SUM(CASE WHEN r.status='confirmed' THEN r.people END), 0) AS confirmed_people,
            COALESCE(SUM(CASE WHEN r.status='cancelled' THEN r.people END), 0) AS cancelled_people,
            COALESCE(SUM(CASE WHEN r.status='pending' THEN 1 END), 0) AS pending_count,
            COALESCE(SUM(CASE WHEN r.status='confirmed' THEN r.amount END), 0) AS paid_amount
     FROM reservations r WHERE ${sql}`).bind(...args).first();

  return json({ items: results.slice(0, LIMIT), truncated: results.length > LIMIT, summary });
}

// 관리자 강제 취소 (강습·당일·입장 기록 제한 없음)
async function handleCancel(db, request) {
  let b;
  try { b = await request.json(); } catch { return json({ error: '잘못된 요청입니다.' }, 400); }

  const code = String((b && b.code) || '').trim().toUpperCase();
  const memo = String((b && b.reason) || '').trim().slice(0, 80);
  if (!code || code.length > 30) return json({ error: '예약번호가 올바르지 않습니다.' }, 400);

  let admin = '';
  try { admin = decodeURIComponent(request.headers.get('x-admin') || '').trim().slice(0, 20); } catch {}

  const r = await db.prepare(
    'SELECT id, status, amount FROM reservations WHERE reservation_code = ?'
  ).bind(code).first();
  if (!r) return json({ error: '예약을 찾을 수 없습니다.' }, 404);
  if (r.status === 'cancelled') return json({ error: '이미 취소된 예약입니다.' }, 409);

  const paid = r.status === 'confirmed' && Number(r.amount) > 0;
  const tag = admin ? `관리자(${admin}) 취소` : '관리자 취소';
  const base = memo ? `${tag}: ${memo}` : tag;
  const cancelReason = paid ? `${base} (환불 대기)` : base;
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

  const upd = await db.prepare(
    `UPDATE reservations
     SET status = 'cancelled', cancelled_at = ?, cancelled_by = 'admin', cancel_reason = ?
     WHERE id = ? AND status = ?`
  ).bind(nowIso, cancelReason, r.id, r.status).run();

  if (!upd.meta.changes) {
    return json({ error: '이미 상태가 변경된 예약입니다. 새로고침해 주세요.' }, 409);
  }

  return json({
    ok: true,
    refund_pending: paid ? Number(r.amount) : 0,
    cancel_reason: cancelReason,
  });
}

export async function onRequest({ request, env, params }) {
  const db = env.DB;
  if (!db) return json({ error: 'DB 연결(DB 바인딩)이 설정되지 않았습니다.' }, 500);
  const url = new URL(request.url);
  const path = [].concat(params.path || []).join('/');
  const m = request.method;
  try {
    if (m === 'GET'  && path === 'options') return await handleOptions(db);
    if (m === 'GET'  && path === 'list')    return await handleList(db, url);
    if (m === 'POST' && path === 'cancel')  return await handleCancel(db, request);
    return json({ error: 'Not found' }, 404);
  } catch (e) {
    console.error('admin reservations error', e);
    return json({ error: '서버 오류가 발생했습니다.' }, 500);
  }
}
