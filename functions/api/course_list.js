// functions/api/course_list.js
// 강습 신청자 명단 전용 API (기존 파일 수정 없음)
//   POST /api/course_list  { action: 'login', password } | { action: 'logout' }
//   GET  /api/course_list?location_id=&slot_id=&status=confirmed&sort=oldest&q=

const DEFAULT_PW = 'kny999***';
const COOKIE_NAME = 'kp_course_auth';
const SESSION_SEC = 12 * 60 * 60; // 12시간

const json = (d, s = 200, extraHeaders = {}) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extraHeaders,
  },
});

const getPw = (env) => String(env.COURSE_LIST_PASSWORD || DEFAULT_PW);

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return new Uint8Array(buf);
}

async function hmacSign(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

const makeCookie = (value, maxAge, isHttps) =>
  `${COOKIE_NAME}=${value}; Path=/api/course_list; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${isHttps ? '; Secure' : ''}`;

async function isAuthed(request, env) {
  const token = parseCookies(request.headers.get('cookie'))[COOKIE_NAME];
  if (!token) return false;
  const dot = token.indexOf('.');
  if (dot < 1) return false;
  const expStr = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Date.now()) return false;
  const expected = await hmacSign(getPw(env), `course-list:${expStr}`);
  const enc = new TextEncoder();
  return safeEqual(enc.encode(expected), enc.encode(sig));
}

async function handleLogin(env, request, url) {
  let b;
  try { b = await request.json(); } catch { return json({ error: '잘못된 요청입니다.' }, 400); }

  const inputHash = await sha256(b.password || '');
  const realHash = await sha256(getPw(env));
  if (!safeEqual(inputHash, realHash)) {
    await new Promise((r) => setTimeout(r, 400));
    return json({ error: '비밀번호가 올바르지 않습니다.' }, 401);
  }

  const expStr = String(Date.now() + SESSION_SEC * 1000);
  const sig = await hmacSign(getPw(env), `course-list:${expStr}`);
  const cookie = makeCookie(`${expStr}.${sig}`, SESSION_SEC, url.protocol === 'https:');
  return json({ ok: true }, 200, { 'set-cookie': cookie });
}

async function handleList(db, url) {
  const now = Date.now();
  const sp = url.searchParams;
  const locationId = Number(sp.get('location_id')) || 0;
  const slotId = Number(sp.get('slot_id')) || 0;
  const status = sp.get('status') || 'confirmed';
  const sort = sp.get('sort') || 'oldest';
  const q = String(sp.get('q') || '').trim().slice(0, 50);
  const qDigits = q.replace(/\D/g, '');

  const { results: locations } = await db.prepare(
    `SELECT id, slug, name, is_active
     FROM locations
     WHERE COALESCE(ptype, kind) = 'course'
     ORDER BY is_active DESC, sort, id`
  ).all();

  const { results: slots } = await db.prepare(
    `SELECT s.id, s.location_id, l.name AS location_name, s.slot_name,
            s.start_time, s.end_time, s.capacity, s.term_no, s.term_start, s.term_end, s.is_active,
            COALESCE((SELECT SUM(r.people) FROM reservations r
                      WHERE r.slot_id = s.id AND r.status = 'confirmed'), 0) AS confirmed_count,
            COALESCE((SELECT SUM(r.people) FROM reservations r
                      WHERE r.slot_id = s.id AND r.status = 'pending' AND COALESCE(r.pay_expires_at, 0) > ?1), 0) AS pending_count
     FROM time_slots s
     JOIN locations l ON l.id = s.location_id
     WHERE COALESCE(l.ptype, l.kind) = 'course'
     ORDER BY s.is_active DESC, l.sort, l.id, s.term_no, s.start_time, s.id`
  ).bind(now).all();

  const where = ["(COALESCE(l.ptype, l.kind) = 'course' OR (l.id IS NULL AND r.student_name IS NOT NULL))"];
  const binds = [];
  const add = (v) => { binds.push(v); return `?${binds.length}`; };

  if (locationId > 0) where.push(`r.location_id = ${add(locationId)}`);
  if (slotId > 0) where.push(`r.slot_id = ${add(slotId)}`);

  if (status === 'confirmed') {
    where.push("r.status = 'confirmed'");
  } else if (status === 'pending') {
    where.push(`(r.status = 'pending' AND COALESCE(r.pay_expires_at, 0) > ${add(now)})`);
  } else if (status === 'active') {
    where.push(`(r.status = 'confirmed' OR (r.status = 'pending' AND COALESCE(r.pay_expires_at, 0) > ${add(now)}))`);
  } else if (status === 'cancelled') {
    where.push("r.status = 'cancelled'");
  }

  if (q) {
    const like = add(`%${q}%`);
    const parts = [
      `COALESCE(r.student_name, '') LIKE ${like}`,
      `COALESCE(r.name, '') LIKE ${like}`,
      `COALESCE(r.reservation_code, '') LIKE ${like}`,
      `COALESCE(r.address, '') LIKE ${like}`,
      `COALESCE(r.student_note, '') LIKE ${like}`,
    ];
    if (qDigits.length >= 2) parts.push(`COALESCE(r.phone, '') LIKE ${add(`%${qDigits}%`)}`);
    where.push(`(${parts.join(' OR ')})`);
  }

  const orderBy = sort === 'name'
    ? 'r.date ASC, r.start_time ASC, r.student_name ASC, r.id ASC'
    : sort === 'recent'
    ? 'r.id DESC'
    : 'r.date ASC, r.start_time ASC, r.slot_id ASC, r.id ASC';

  const sql = `
    SELECT r.id, r.reservation_code, r.location_id, r.slot_id, r.location, r.time_slot,
           s.term_no, s.slot_name, r.date, r.date_end, r.start_time, r.end_time,
           r.name, r.phone, r.address, r.people,
           r.student_name, r.student_birth, r.student_note,
           r.status, r.amount, r.pay_tno, r.paid_at, r.pay_expires_at,
           r.cancelled_at, r.cancelled_by, r.cancel_reason,
           (SELECT COUNT(*) FROM checkins c WHERE c.reservation_id = r.id) AS checkin_count
    FROM reservations r
    LEFT JOIN locations l ON l.id = r.location_id
    LEFT JOIN time_slots s ON s.id = r.slot_id
    WHERE ${where.join(' AND ')}
    ORDER BY ${orderBy}
    LIMIT 2001`;

  const stmt = db.prepare(sql);
  const { results } = binds.length ? await stmt.bind(...binds).all() : await stmt.all();
  const truncated = results.length > 2000;
  const items = results.slice(0, 2000).map((r) => ({
    ...r,
    amount: Number(r.amount) || 0,
    people: Number(r.people) || 1,
    checkin_count: Number(r.checkin_count) || 0,
    is_expired: r.status === 'pending' && Number(r.pay_expires_at || 0) <= now,
  }));

  const summary = { total: items.length, confirmed: 0, pending: 0, cancelled: 0, paid_amount: 0 };
  for (const x of items) {
    if (x.status === 'confirmed') {
      summary.confirmed += x.people;
      summary.paid_amount += x.amount;
    } else if (x.status === 'pending' && !x.is_expired) {
      summary.pending += x.people;
    } else if (x.status === 'cancelled') {
      summary.cancelled += x.people;
    }
  }

  return json({
    ok: true,
    locations,
    slots,
    items,
    summary,
    truncated,
    generated_at: new Date().toISOString(),
  });
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const m = request.method;

  try {
    if (m === 'POST') {
      const b = await request.clone().json().catch(() => ({}));
      if (b.action === 'logout') {
        return json({ ok: true }, 200, { 'set-cookie': makeCookie('', 0, url.protocol === 'https:') });
      }
      return await handleLogin(env, request, url);
    }

    if (m === 'GET') {
      if (!(await isAuthed(request, env))) return json({ error: '인증이 필요합니다.' }, 401);
      if (!env.DB) return json({ error: 'DB 연결(DB 바인딩)이 설정되지 않았습니다.' }, 500);
      return await handleList(env.DB, url);
    }

    return json({ error: 'Method not allowed' }, 405);
  } catch (e) {
    console.error('course_list api error', e);
    return json({ error: '서버 오류가 발생했습니다.' }, 500);
  }
}
