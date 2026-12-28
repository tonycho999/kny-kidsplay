// functions/api/admin/refunds/[[path]].js — 환불 대기 관리 (KCP 수동 환불)
//   GET  /api/admin/refunds/list?tab=pending|done
//   POST /api/admin/refunds/done   { code }  → KCP 취소 완료로 기록
//   POST /api/admin/refunds/undo   { code }  → 실수로 완료 처리한 건을 대기로 되돌림
// 헤더(선택): x-admin (처리자 이름)

const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' },
});
const CODE_RE = /^KY\d{6}[A-Z0-9]{6}$/;
const PENDING = `status='cancelled' AND COALESCE(amount,0)>0
  AND (cancel_reason LIKE '%환불 대기%' OR cancel_reason LIKE '%처리 중%' OR cancel_reason LIKE '%확인 필요%')`;
const DONE = `status='cancelled' AND COALESCE(amount,0)>0 AND cancel_reason LIKE '%환불 완료%'`;
const nowKST = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hour12: false,
}).format(new Date());

// 기존 cancel_reason에서 뒤쪽 환불 상태 문구만 떼어내어 원본 주체·사유 보존
function basePendingReason(cur) {
  const stripped = String(cur.cancel_reason || '')
    .replace(/\s*\((환불 대기|환불 처리 중|환불 확인 필요[^)]*)\)\s*$/, '')
    .trim();
  if (!stripped || /환불 대기|처리 중|확인 필요/.test(stripped)) {
    return cur.cancelled_by === 'admin' ? '관리자 취소' : '고객 취소';
  }
  return stripped;
}

function baseDoneReason(cur) {
  const stripped = String(cur.cancel_reason || '')
    .replace(/\s*\(KCP 수동 환불 완료.*\)\s*$/, '')
    .trim();
  if (!stripped || /환불 완료/.test(stripped)) {
    return cur.cancelled_by === 'admin' ? '관리자 취소' : '고객 취소';
  }
  return stripped;
}

async function summary(db) {
  const p = await db.prepare(`SELECT COUNT(*) AS cnt, COALESCE(SUM(amount),0) AS amt FROM reservations WHERE ${PENDING}`).first();
  return { pending_count: p.cnt || 0, pending_total: p.amt || 0 };
}

async function list(db, tab) {
  const done = tab === 'done';
  const { results } = await db.prepare(
    `SELECT reservation_code AS code, name, phone, location, time_slot, date, date_end,
            start_time, end_time, people, student_name, amount, pay_tno, paid_at,
            cancelled_at, cancel_reason
     FROM reservations WHERE ${done ? DONE : PENDING}
     ORDER BY cancelled_at ${done ? 'DESC' : 'ASC'} LIMIT 300`
  ).all();
  return { tab: done ? 'done' : 'pending', items: results, ...(await summary(db)) };
}

async function readCode(request) {
  try {
    const b = await request.json();
    const code = String((b && b.code) || '').trim().toUpperCase();
    return CODE_RE.test(code) ? code : null;
  } catch { return null; }
}

export async function onRequest({ request, env, params }) {
  const db = env.DB;
  if (!db) return json({ error: 'DB 연결(DB 바인딩)이 설정되지 않았습니다.' }, 500);
  const path = [].concat(params.path || []).join('/');
  const m = request.method;
  let who = '';
  try { who = decodeURIComponent(request.headers.get('x-admin') || '').trim().slice(0, 20); } catch {}

  try {
    if (m === 'GET' && path === 'list') {
      const tab = new URL(request.url).searchParams.get('tab');
      return json(await list(db, tab));
    }

    if (m === 'POST' && path === 'done') {
      const code = await readCode(request);
      if (!code) return json({ error: '예약번호가 올바르지 않습니다.' }, 400);
      const cur = await db.prepare(
        `SELECT cancel_reason, cancelled_by FROM reservations WHERE reservation_code=? AND ${PENDING}`
      ).bind(code).first();
      if (!cur) return json({ error: '이미 처리되었거나 환불 대기 건이 아닙니다. 새로고침해 주세요.' }, 409);

      const reason = `${basePendingReason(cur)} (KCP 수동 환불 완료 ${nowKST()}${who ? ' · ' + who : ''})`;
      const r = await db.prepare(`UPDATE reservations SET cancel_reason=? WHERE reservation_code=? AND ${PENDING}`)
        .bind(reason, code).run();
      if (!r.meta.changes) return json({ error: '이미 처리되었거나 환불 대기 건이 아닙니다. 새로고침해 주세요.' }, 409);
      return json({ ok: true, ...(await summary(db)) });
    }

    if (m === 'POST' && path === 'undo') {
      const code = await readCode(request);
      if (!code) return json({ error: '예약번호가 올바르지 않습니다.' }, 400);
      const cur = await db.prepare(
        `SELECT cancel_reason, cancelled_by FROM reservations
         WHERE reservation_code=? AND status='cancelled' AND cancel_reason LIKE '%수동 환불 완료%'`
      ).bind(code).first();
      if (!cur) return json({ error: '되돌릴 수 없는 건입니다. (자동 환불 완료 건은 되돌릴 수 없어요)' }, 409);

      const reason = `${baseDoneReason(cur)} (환불 대기)`;
      const r = await db.prepare(
        `UPDATE reservations SET cancel_reason=?
         WHERE reservation_code=? AND status='cancelled' AND cancel_reason LIKE '%수동 환불 완료%'`
      ).bind(reason, code).run();
      if (!r.meta.changes) return json({ error: '되돌릴 수 없는 건입니다. (자동 환불 완료 건은 되돌릴 수 없어요)' }, 409);
      return json({ ok: true, ...(await summary(db)) });
    }

    return json({ error: 'Not found' }, 404);
  } catch (e) {
    console.error('refund admin error', e);
    return json({ error: '서버 오류가 발생했습니다.' }, 500);
  }
}
