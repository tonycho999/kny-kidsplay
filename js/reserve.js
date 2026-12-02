// js/reserve.js — 예약 구분·회차·안내 문구는 모두 /api/reserve/config 에서 받아옴 (고정 RULES 없음)
(function () {
  'use strict';
  const API = '/api/reserve';
  const QR_PREFIX = 'KNY1:';   // 🆕 QR 내용 = KNY1: + qr_token (개인정보 없음)
  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const todayKST = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const dot = (d) => String(d || '').replace(/-/g, '.');
  const WEEK = '일월화수목금토';
  const wd = (date) => WEEK[new Date(date + 'T00:00:00Z').getUTCDay()];
  const S = { cfg: null, prog: null, date: null, slot: null, slots: [], y: 0, m: 0, days: {}, courseLocked: null, busy: false };

  async function api(url, opt) {
    const r = await fetch(url, Object.assign({ cache: 'no-store' }, opt));
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || '서버 오류가 발생했습니다.');
    return d;
  }

  // ---------- 탭 ----------
  function renderTabs() {
    $('program-tabs').innerHTML = S.cfg.programs
      .map((p) => `<button type="button" class="kp-tab" data-id="${esc(p.id)}">${esc(p.name)}</button>`).join('');
    $('program-tabs').onclick = (e) => {
      const b = e.target.closest('.kp-tab');
      if (b) selectProgram(S.cfg.programs.find((p) => p.id === b.dataset.id));
    };
  }

  function selectProgram(p) {
    S.prog = p; S.date = null; S.slot = null; $('date').value = ''; $('slotId').value = '';
    document.querySelectorAll('.kp-tab').forEach((b) => b.classList.toggle('active', b.dataset.id === p.id));
    history.replaceState(null, '', '?p=' + encodeURIComponent(p.id));

    const n = $('program-notice');
    n.innerHTML = esc(p.notice || '').replace(/\n/g, '<br>');
    n.style.display = p.notice ? 'block' : 'none';
    const an = $('address-notice');
    an.textContent = p.address_notice || '';
    an.style.display = p.address_notice ? 'block' : 'none';
    $('privacyItems').textContent = p.privacy_items || '';
    $('peopleNote').textContent = p.people_note || '';

    const course = p.kind === 'course';
    document.querySelectorAll('fieldset[data-mode]').forEach((fs) => {
      const on = fs.dataset.mode === p.kind;
      fs.hidden = !on; fs.disabled = !on;
    });
    $('nameLabel').textContent = course ? '보호자 이름 *' : '이름 *';
    $('people').value = 1; $('people').max = p.max_people || 1;
    $('calendarWrap').style.display = course ? 'none' : '';
    $('termList').style.display = course ? '' : 'none';
    $('step1Title').textContent = course ? '기수 선택' : '날짜 선택';
    $('selectedDateDisplay').textContent = course ? '기수를 먼저 선택해주세요' : '날짜를 먼저 선택해주세요';
    $('timeList').innerHTML = '';

    if (course) loadCourse(); else initCalendar();
  }

  // ---------- 날짜 판정 (화면 표시용, 최종 검사는 서버에서) ----------
  function dayType(date) {
    const r = S.cfg.rule;
    if (date < r.start_date || date > r.end_date) return 'out';
    if (S.days[date]) return S.days[date].day_type;
    const d = new Date(date + 'T00:00:00Z').getUTCDay();
    const closed = String(r.closed_weekdays || '').split(',').filter(Boolean).map(Number);
    return closed.includes(d) ? 'closed' : 'open';
  }

  function initCalendar() {
    const start = [S.cfg.rule.start_date, todayKST()].sort().pop();
    const base = start > S.cfg.rule.end_date ? S.cfg.rule.end_date : start;
    S.y = +base.slice(0, 4); S.m = +base.slice(5, 7) - 1;
    renderCalendar();
  }

  function renderCalendar() {
    const { y, m } = S;
    $('currentMonth').textContent = `${y}년 ${m + 1}월`;
    const first = new Date(Date.UTC(y, m, 1)).getUTCDay();
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const today = todayKST();
    let html = '<tr>';
    for (let i = 0; i < first; i++) html += '<td></td>';
    for (let d = 1; d <= last; d++) {
      const date = ymd(y, m, d);
      const t = dayType(date);
      const ok = t !== 'out' && t !== 'closed' && date >= today;
      const cls = [ok ? 'kp-open' : 'kp-off', date === S.date ? 'kp-sel' : ''].join(' ');
      const memo = S.days[date] && S.days[date].memo ? ` title="${esc(S.days[date].memo)}"` : '';
      html += `<td class="${cls}" data-date="${ok ? date : ''}"${memo}>${d}</td>`;
      if ((first + d) % 7 === 0 && d !== last) html += '</tr><tr>';
    }
    $('calendarBody').innerHTML = html + '</tr>';
    const r = S.cfg.rule;
    const ym = `${y}-${pad(m + 1)}`;
    $('prevMonth').disabled = ym <= r.start_date.slice(0, 7);
    $('nextMonth').disabled = ym >= r.end_date.slice(0, 7);
  }

  async function selectDate(date) {
    S.date = date; S.slot = null; $('date').value = date; $('slotId').value = '';
    renderCalendar();
    $('selectedDateDisplay').textContent = `${dot(date)}(${wd(date)}) 회차 선택`;
    $('timeList').innerHTML = '<p class="kp-msg">불러오는 중...</p>';
    try {
      const d = await api(`${API}/slots?program=${encodeURIComponent(S.prog.id)}&date=${date}`);
      S.slots = d.slots;
      let top = d.closedMsg ? `<p class="kp-msg" style="color:#dc3545">${esc(d.closedMsg)}</p>` : '';
      if (d.memo) top += `<p class="kp-msg">${esc(d.memo)}</p>`;
      if (!d.slots.length) { $('timeList').innerHTML = top + `<p class="kp-msg">${esc(d.reason || '예약 가능한 회차가 없습니다.')}</p>`; return; }
      $('timeList').innerHTML = top + d.slots.map((s) => slotBtn(s, `${s.round_label} ${s.start_time} ~ ${s.end_time}`, !!d.closedMsg)).join('');
    } catch (e) { $('timeList').innerHTML = `<p class="kp-msg">${esc(e.message)}</p>`; }
  }

  function slotBtn(s, text, locked) {
    // 🆕 우천 등으로 막은 회차는 '운영 중단'으로 표시
    const tag = s.state === 'past' ? '마감' : s.state === 'full' ? '정원 마감'
              : s.state === 'closed' ? '운영 중단' : `잔여 ${s.remain}`;
    const dis = locked || s.state !== 'open' ? 'disabled' : '';
    return `<button type="button" class="kp-slot" data-id="${s.id}" ${dis}>${esc(text)}<small>${tag}</small></button>`;
  }

  // ---------- 강습 ----------
  async function loadCourse() {
    $('termList').innerHTML = '<p class="kp-msg">불러오는 중...</p>';
    try {
      const d = await api(`${API}/slots?program=${encodeURIComponent(S.prog.id)}`);
      S.slots = d.slots; S.courseLocked = d.closedMsg;
      const terms = [...new Map(d.slots.map((s) => [s.term_no, s])).values()];
      $('termList').innerHTML =
        (d.closedMsg ? `<p class="kp-msg" style="color:#dc3545">${esc(d.closedMsg)}</p>` : '') +
        terms.map((t) => {
          const left = d.slots.filter((s) => s.term_no === t.term_no && s.state === 'open').length;
          return `<button type="button" class="kp-slot" data-term="${t.term_no}" ${left ? '' : 'disabled'}>${t.term_no}기 ${dot(t.term_start)} ~ ${dot(t.term_end).slice(5)}<small>${left ? '접수중' : '마감'}</small></button>`;
        }).join('');
    } catch (e) { $('termList').innerHTML = `<p class="kp-msg">${esc(e.message)}</p>`; }
  }

  function selectTerm(no) {
    S.slot = null; $('slotId').value = '';
    document.querySelectorAll('#termList .kp-slot').forEach((b) => b.classList.toggle('selected', b.dataset.term === String(no)));
    $('selectedDateDisplay').textContent = `${no}기 교실 선택`;
    $('timeList').innerHTML = S.slots.filter((s) => s.term_no === no)
      .map((s) => slotBtn(s, `${s.round_label} ${s.start_time} ~ ${s.end_time}`, !!S.courseLocked)).join('');
  }

  // ---------- 🆕 예약증(QR) ----------
  function showTicket(d, body) {
    const t = d.ticket || {};
    const slot = S.slots.find((s) => s.id === S.slot) || {};
    const course = S.prog.kind === 'course';
    const code = d.code || d.reservation_code || d.id || '';
    const token = d.qr_token || t.qr_token || '';

    // 서버 값 우선, 없으면 화면에서 선택한 값 사용
    const info = {
      location: t.location || S.prog.name,
      date: t.date || (course ? slot.term_start : S.date),
      date_end: t.date_end || (course ? slot.term_end : S.date),
      time_slot: t.time_slot || slot.round_label || '',
      start: t.start_time || slot.start_time || '',
      end: t.end_time || slot.end_time || '',
      people: t.people || body.people || 1,
      name: t.name || body.name,
      student: t.student_name || body.student_name || '',
    };

    // QR 그리기
    const box = $('ticketQr'); const save = $('ticketSave');
    box.innerHTML = '';
    if (token && typeof window.qrcode === 'function') {
      const qr = window.qrcode(0, 'M');
      qr.addData(QR_PREFIX + token);
      qr.make();
      const url = qr.createDataURL(8, 4);
      box.innerHTML = `<img src="${url}" alt="입장 QR코드">`;
      save.href = url; save.download = `입장QR_${code}.gif`; save.style.display = '';
    } else {
      box.innerHTML = '<p class="kp-msg" style="color:#dc3545">QR코드를 표시하지 못했습니다.<br>입구에서 예약번호를 말씀해 주세요.</p>';
      save.style.display = 'none';
    }

    // 예약 정보
    const dateText = info.date === info.date_end
      ? `${dot(info.date)}(${wd(info.date)})`
      : `${dot(info.date)}(${wd(info.date)}) ~ ${dot(info.date_end).slice(5)}(${wd(info.date_end)})`;
    const rows = [
      ['구분', info.location],
      [course ? '기간' : '이용일', dateText],
      [course ? '교실' : '회차', `${info.time_slot} ${info.start} ~ ${info.end}`],
      course ? ['수강생', info.student] : ['인원', `${info.people}명`],
      [course ? '보호자' : '예약자', info.name],
    ];
    $('ticketCode').textContent = code;
    $('ticketInfo').innerHTML = rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('');

    $('ticketModal').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeTicket() {
    $('ticketModal').hidden = true;
    document.body.style.overflow = '';
    $('reserveForm').reset(); $('people').value = 1;
    selectProgram(S.prog);   // 잔여석 새로고침
  }

  // ---------- 이벤트 ----------
  function bind() {
    $('prevMonth').onclick = () => { if (--S.m < 0) { S.m = 11; S.y--; } renderCalendar(); };
    $('nextMonth').onclick = () => { if (++S.m > 11) { S.m = 0; S.y++; } renderCalendar(); };
    $('calendarBody').onclick = (e) => { const td = e.target.closest('td[data-date]'); if (td && td.dataset.date) selectDate(td.dataset.date); };
    $('termList').onclick = (e) => { const b = e.target.closest('[data-term]'); if (b && !b.disabled) selectTerm(+b.dataset.term); };
    $('timeList').onclick = (e) => {
      const b = e.target.closest('.kp-slot');
      if (!b || b.disabled) return;
      S.slot = +b.dataset.id; $('slotId').value = S.slot;
      document.querySelectorAll('#timeList .kp-slot').forEach((x) => x.classList.toggle('selected', x === b));
    };
    $('btnMinus').onclick = () => { $('people').value = Math.max(1, +$('people').value - 1); };
    $('btnPlus').onclick = () => { $('people').value = Math.min(S.prog.max_people || 1, +$('people').value + 1); };
    $('reserveForm').addEventListener('submit', submit);
    $('ticketClose').onclick = closeTicket;   // 🆕 바깥을 눌러도 닫히지 않게 함 (QR 보관 전에 실수로 닫는 것 방지)
  }

  const birthOf = (y, m, d) => {
    const v = `${$(y).value}-${pad($(m).value)}-${pad($(d).value)}`;
    return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) ? v : '';
  };

  async function submit(e) {
    e.preventDefault();
    if (S.busy) return;   // 🆕 두 번 눌러서 중복 예약되는 것 방지
    if (!S.slot) { alert(S.prog.kind === 'course' ? '기수와 교실을 선택해주세요.' : '날짜와 회차를 선택해주세요.'); return; }
    const f = $('reserveForm');
    if (!f.checkValidity()) { f.reportValidity(); return; }
    const course = S.prog.kind === 'course';
    const body = {
      program_id: S.prog.id, slot_id: S.slot, date: S.date, agree: $('privacyAgree').checked,
      name: $('name').value.trim(), phone: $('phone1').value + $('phone2').value + $('phone3').value,
    };
    if (course) {
      Object.assign(body, { student_name: $('studentName').value.trim(), student_birth: birthOf('sBirthYear', 'sBirthMonth', 'sBirthDay'), student_note: $('studentNote').value.trim() });
      if (!body.student_birth) { alert('수강생 생년월일을 확인해주세요.'); return; }
    } else {
      Object.assign(body, {
        email: `${$('email1').value.trim()}@${$('email2').value.trim()}`,
        birth: birthOf('birthYear', 'birthMonth', 'birthDay'),
        postcode: $('postcode').value, address1: $('address1').value, address2: $('address2').value.trim(),
        people: +$('people').value,
      });
      if (!body.birth) { alert('생년월일을 확인해주세요.'); return; }
    }
    const btn = $('submitBtn'); S.busy = true; btn.disabled = true; btn.textContent = '처리 중...';
    try {
      const d = await api(`${API}/submit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      showTicket(d, body);   // 🆕 alert 대신 QR 예약증 표시
    } catch (err) {
      alert(err.message);
      if (course) loadCourse(); else if (S.date) selectDate(S.date);
    } finally { S.busy = false; btn.disabled = false; btn.textContent = '예약 신청하기'; }
  }

  async function init() {
    try { S.cfg = await api(`${API}/config`); }
    catch (e) { $('timeList').innerHTML = `<p class="kp-msg">${esc(e.message)}</p>`; return; }
    if (!S.cfg.programs.length) { $('timeList').innerHTML = '<p class="kp-msg">현재 예약 가능한 항목이 없습니다.</p>'; return; }
    S.cfg.days.forEach((d) => { S.days[d.date] = d; });
    renderTabs(); bind();
    const want = new URLSearchParams(location.search).get('p');
    selectProgram(S.cfg.programs.find((p) => p.id === want) || S.cfg.programs[0]);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
