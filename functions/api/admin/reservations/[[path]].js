// functions/api/admin/reservations/[[path]].js — 관리자 예약자 리스트
//   GET /api/admin/reservations/options
//   GET /api/admin/reservations/list?location_id=&date=&slot_id=&status=&q=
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

export async function onRequest({ request, env, params }) {
  const db = env.DB;
  if (!db) return json({ error: 'DB 연결(DB 바인딩)이 설정되지 않았습니다.' }, 500);
  if (request.method !== 'GET') return json({ error: 'Not found' }, 404);
  const url = new URL(request.url);
  const path = [].concat(params.path || []).join('/');
  try {
    if (path === 'options') return await handleOptions(db);
    if (path === 'list') return await handleList(db, url);
    return json({ error: 'Not found' }, 404);
  } catch (e) {
    console.error('admin reservations error', e);
    return json({ error: '서버 오류가 발생했습니다.' }, 500);
  }
}
