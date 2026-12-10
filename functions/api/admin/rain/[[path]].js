// functions/api/admin/rain/[[path]].js — 우천·긴급 예약 차단
//   GET  /api/admin/rain/get?date=YYYY-MM-DD&location=slug
//   GET  /api/admin/rain/list            오늘 이후 차단 목록
//   POST /api/admin/rain/save            { date, location: slug | '*', slots: ['all'] 또는 회차 이름 }
// 저장 형식은 예약 API(closedSlots)와 입장 스캔 API가 읽는 형식과 같음
//   daily_settings.target_date / location(=slug) / closed_slots(JSON 배열)

const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-robots-tag': 'noindex, nofollow',
  },
});

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const todayKST = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

function parseSlots(v) {
  if (!v) return [];
  let list;
  try { list = JSON.parse(v); } catch { list = String(v).split(','); }
  return [].concat(list).map((x) => String(x).trim()).filter(Boolean);
}

// 회차가 있는 장소만 (아이스링크·튜브·일일 자유이용권)
async function rainLocations(db) {
  let rows;
  try {
    ({ results: rows } = await db.prepare(
      'SELECT id, slug, name, COALESCE(ptype, kind) AS kind FROM locations ORDER BY sort, id').all());
  } catch (e) {
    ({ results: rows } = await db.prepare(
      'SELECT id, slug, name, kind FROM locations ORDER BY sort, id').all());
  }
  return rows.filter((l) => l.kind === 'daily' || l.kind === 'pass');
}

async function tableCols(db) {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS daily_settings (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       target_date TEXT NOT NULL,
       location TEXT,
       closed_slots TEXT,
       updated_at TEXT)`).run();
  const { results } = await db.prepare('PRAGMA table_info(daily_settings)').all();
  return results;
}

const matchLoc = 'target_date=?1 AND (location=?2 OR location=?3 OR location=?4)';

async function handleGet(db, url) {
  const date = url.searchParams.get('date');
  const key = url.searchParams.get('location');
  if (!isDate(date)) return json({ error: '날짜를 확인해 주세요.' }, 400);
  const loc = (await rainLocations(db)).find((l) => l.slug === key);
  if (!loc) return json({ error: '장소를 찾을 수 없습니다.' }, 404);
  await tableCols(db);
  const { results } = await db.prepare(`SELECT closed_slots FROM daily_settings WHERE ${matchLoc}`)
    .bind(date, loc.name, String(loc.id), loc.slug).all();
  const set = new Set();
  results.forEach((r) => parseSlots(r.closed_slots).forEach((s) => set.add(s)));
  return json({ slots: [...set] });
}

async function handleList(db) {
  await tableCols(db);
  const locs = await rainLocations(db);
  const { results } = await db.prepare(
    'SELECT target_date, location, closed_slots FROM daily_settings WHERE target_date >= ? ORDER BY target_date, location LIMIT 300'
  ).bind(todayKST()).all();
  const items = results.map((r) => {
    const loc = locs.find((l) => [l.slug, l.name, String(l.id)].includes(String(r.location)));
    return {
      date: r.target_date,
      location: loc ? loc.slug : String(r.location || ''),
      location_name: loc ? loc.name : String(r.location || '-'),
      slots: parseSlots(r.closed_slots),
    };
  }).filter((x) => x.slots.length);
  return json({ items });
}

async function handleSave(db, request) {
  let b;
  try { b = await request.json(); } catch { return json({ error: '잘못된 요청입니다.' }, 400); }
  const date = String(b.date || '');
  if (!isDate(date)) return json({ error: '날짜를 확인해 주세요.' }, 400);
  if (date < todayKST()) return json({ error: '지난 날짜는 바꿀 수 없습니다.' }, 400);

  const req = [].concat(b.slots || []).map((s) => String(s).trim()).filter(Boolean).slice(0, 50);
  const all = await rainLocations(db);
  const targets = b.location === '*' ? all : all.filter((l) => l.slug === b.location);
  if (!targets.length) return json({ error: '장소를 찾을 수 없습니다.' }, 404);

  const cols = await tableCols(db);
  const names = new Set(cols.map((c) => c.name));
  if (!['target_date', 'location', 'closed_slots'].every((n) => names.has(n)))
    return json({ error: 'daily_settings 테이블 구조가 달라 저장할 수 없습니다.' }, 500);

  const saved = [];
  let count = 0, people = 0;

  for (const loc of targets) {
    const { results: sl } = await db.prepare('SELECT DISTINCT slot_name FROM time_slots WHERE location_id=?')
      .bind(loc.id).all();
    const valid = new Set(sl.map((s) => s.slot_name));
    const slots = req.includes('all') ? ['all'] : req.filter((s) => valid.has(s));

    // 이 날짜·장소의 기존 설정을 지우고 새로 저장 (빈 목록이면 차단 해제)
    await db.prepare(`DELETE FROM daily_settings WHERE ${matchLoc}`)
      .bind(date, loc.name, String(loc.id), loc.slug).run();
    if (!slots.length) continue;

    const row = { target_date: date, location: loc.slug, closed_slots: JSON.stringify(slots) };
    if (names.has('updated_at')) row.updated_at = new Date().toISOString();
    // 예전 테이블에 기본값 없는 필수 칸이 있으면 빈 값으로 채움
    for (const c of cols) {
      if (c.notnull && !c.pk && c.dflt_value == null && !(c.name in row))
        row[c.name] = /int|real|num|bool/i.test(c.type || '') ? 0 : '';
    }
    const keys = Object.keys(row);
    await db.prepare(`INSERT INTO daily_settings (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`)
      .bind(...keys.map((k) => row[k])).run();
    saved.push({ location: loc.name, slots });

    // 이미 확정된 예약 (환불·안내 대상)
    let sql = `SELECT COUNT(*) AS cnt, COALESCE(SUM(people),0) AS ppl FROM reservations
               WHERE location_id=? AND date=? AND status='confirmed'`;
    const args = [loc.id, date];
    if (!slots.includes('all')) {
      sql += ` AND time_slot IN (${slots.map(() => '?').join(',')})`;
      args.push(...slots);
    }
    const r = await db.prepare(sql).bind(...args).first();
    count += Number(r && r.cnt) || 0;
    people += Number(r && r.ppl) || 0;
  }
  return json({ ok: true, saved, booked: { count, people } });
}

export async function onRequest({ request, env, params }) {
  const db = env.DB;
  if (!db) return json({ error: 'DB 연결(DB 바인딩)이 설정되지 않았습니다.' }, 500);
  const url = new URL(request.url);
  const path = [].concat(params.path || []).join('/');
  try {
    if (request.method === 'GET' && path === 'get') return await handleGet(db, url);
    if (request.method === 'GET' && path === 'list') return await handleList(db);
    if (request.method === 'POST' && path === 'save') return await handleSave(db, request);
    return json({ error: 'Not found' }, 404);
  } catch (e) {
    console.error('admin rain error', e);
    return json({ error: '서버 오류가 발생했습니다. (' + String(e && e.message || e).slice(0, 120) + ')' }, 500);
  }
}
