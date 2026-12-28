// =====================================================
// ⭐️ Blogger 설정값 (블로그/라벨이 바뀌면 여기만 수정)
// =====================================================
const BLOG_ID = '6550478255785327417';
const BLOG_URL = 'https://kny-company.blogspot.com';
const SITE_LABEL = 'kny-kidsplay';
const BLOGGER_CREATE_URL = `https://www.blogger.com/blog/post/create/${BLOG_ID}`;
const BLOGGER_LIST_URL = `https://www.blogger.com/blog/posts/${BLOG_ID}`;
const bloggerEditUrl = (postId) => `https://www.blogger.com/blog/post/edit/${BLOG_ID}/${postId}`;

// 고정 제목 글 목록
const PAGE_POSTS = [
    { title: '프로젝트명', where: '모든 페이지 상단 로고 / 브라우저 탭 제목', required: true },
    { title: '첫화면', where: '첫 화면 (index.html)' },
    { title: '운영기간안내', where: '운영기간안내 (period.html)' },
    { title: '이용안내', where: '이용안내 (guide.html)' },
    { title: '오시는길', where: '오시는길 (location.html)' }
];

// 팝업 노출위치로 쓸 수 있는 이름
const POPUP_PAGES = ['첫화면', '운영기간안내', '이용안내', '예약하기', '오시는길'];

// 전역 상태
let isSiteConfigured = false;
let projectName = '';
let projectLogo = '';
let bloggerPosts = [];
let rvOptions = { locations: [], slots: [] };   // 장소·회차 (예약자 리스트, 우천 차단용)
let rvItems = [];                               // 현재 조회된 예약 (CSV용)
let rvTimer = null;
let rvSeq = 0;

// =====================================================
// 공통 유틸
// =====================================================
function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function normalize(s) { return String(s || '').replace(/\s/g, ''); }
function formatDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return String(iso);
    return d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}
const rv$ = (id) => document.getElementById(id);
const won = (n) => Number(n || 0).toLocaleString('ko-KR');
const dotDate = (d) => String(d || '').replace(/-/g, '.');
const todayKST = () => new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function fmtPhone(p) {
    const d = String(p || '').replace(/\D/g, '');
    if (d.length === 11) return d.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3');
    if (d.length === 10) return d.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
    return d;
}

// HTML 본문 → 줄 단위 텍스트
function htmlToLines(html) {
    const withBreaks = String(html || '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n');
    const div = document.createElement('div');
    div.innerHTML = withBreaks;
    return (div.textContent || '').split('\n').map(l => l.replace(/\u00a0/g, ' ').trim()).filter(Boolean);
}

// 프로젝트명 글: 첫 번째 이미지 + 첫 줄 글자
function parseProject(html) {
    const div = document.createElement('div');
    div.innerHTML = String(html || '');
    const imgEl = div.querySelector('img');
    const img = imgEl ? imgEl.getAttribute('src') : '';
    const text = htmlToLines(html)[0] || '';
    return { text, img };
}

// =====================================================
// 1. 탭 파일 불러오기 + 초기화
// =====================================================
function runScripts(box) {
    box.querySelectorAll('script').forEach((old) => {
        const s = document.createElement('script');
        for (const attr of old.attributes) {
            s.setAttribute(attr.name, attr.value);
        }
        s.textContent = old.textContent;
        old.replaceWith(s);
    });
}

async function loadTabs() {
    const tabs = [
        { id: 'reservation-tab', file: 'tabs/reserve_list.html' },
        { id: 'refund-tab', file: 'tabs/refunds.html' },
        { id: 'homepage-tab', file: 'tabs/homepage_setting.html' },
        { id: 'popup-tab', file: 'tabs/popup_setting.html' }
    ];
    for (const tab of tabs) {
        const box = document.getElementById(tab.id);
        if (!box) continue;
        try {
            const res = await fetch(tab.file + '?v=' + Date.now());
            if (!res.ok) throw new Error('HTTP ' + res.status);
            box.innerHTML = await res.text();
            runScripts(box);
        } catch (e) { console.error('탭 로드 실패:', tab.file, e); }
    }

    // 장소·회차 정보 (예약자 리스트 필터 + 우천 차단 체크박스)
    await loadRvOptions();
    fillRainSlotCheckboxes();
    initReserveList();

    // 팝업·우천 저장 기능이 들어 있는 기존 스크립트
    loadAdminScript();

    // Blogger 글 불러오고 잠금 여부 결정
    await loadBloggerContents();
}

function loadAdminScript() {
    if (document.getElementById('admin-legacy-script')) return;
    const s = document.createElement('script');
    s.id = 'admin-legacy-script';
    s.src = '../js/admin.js?v=' + Date.now();
    document.body.appendChild(s);
}

// =====================================================
// 2. 탭 전환 + 잠금
// =====================================================
function switchTab(tabId, btnElement) {
    if (!isSiteConfigured && tabId !== 'homepage-tab') {
        alert("⚠️ 먼저 Blogger에 제목이 '프로젝트명'인 글을 작성해 주세요.\n(라벨: " + SITE_LABEL + ")\n\n작성 후 [🏠 홈페이지 콘텐츠] 탭에서 [🔄 새로고침]을 누르면 잠금이 풀립니다.");
        return;
    }
    forceSwitchTab(tabId, btnElement);
}

function forceSwitchTab(tabId, btnElement) {
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    const panel = document.getElementById(tabId);
    if (panel) panel.classList.add('active');
    if (btnElement) btnElement.classList.add('active');
}

// =====================================================
// 3. Blogger 연동
// =====================================================
function fetchBloggerFeed() {
    return new Promise((resolve, reject) => {
        const cb = '__bloggerCb_' + Date.now();
        const s = document.createElement('script');
        window[cb] = (data) => { resolve(data); delete window[cb]; s.remove(); };
        s.src = `${BLOG_URL}/feeds/posts/default/-/${encodeURIComponent(SITE_LABEL)}?alt=json-in-script&max-results=150&orderby=published&callback=${cb}&_=${Date.now()}`;
        s.onerror = () => { delete window[cb]; s.remove(); reject(new Error('Blogger 피드 로드 실패')); };
        document.body.appendChild(s);
    });
}

function parseEntries(data) {
    return ((data.feed && data.feed.entry) || [])
        // ⭐️ 2차 안전장치: 라벨이 정확히 kny-kidsplay인 글만
        .filter(e => (e.category || []).some(c => c.term === SITE_LABEL))
        .map(e => ({
            title: ((e.title && e.title.$t) || '').trim(),
            html: (e.content && e.content.$t) || (e.summary && e.summary.$t) || '',
            published: e.published.$t,
            updated: e.updated.$t,
            postId: e.id.$t.split('.post-')[1]
        }));
}

// 같은 제목의 글들 (최신순)
function findPosts(title) {
    return bloggerPosts.filter(p => normalize(p.title) === normalize(title));
}

// 팝업 첫 줄의 "노출위치 : ..." 해석
function parsePopup(html) {
    const lines = htmlToLines(html);
    const first = lines[0] || '';
    const m = first.match(/^노출위치\s*[:：]\s*(.+)$/);
    if (!m) return { targets: [], body: lines.join(' '), hasHeader: false };
    const targets = m[1].split(/[,，、]/).map(t => normalize(t)).filter(Boolean);
    return { targets, body: lines.slice(1).join(' '), hasHeader: true };
}

async function loadBloggerContents() {
    const pageTbody = document.getElementById('bl-page-tbody');
    const popupTbody = document.getElementById('bl-popup-tbody');
    if (pageTbody) pageTbody.innerHTML = '<tr><td colspan="5" style="padding:25px; color:#888;">Blogger에서 불러오는 중...</td></tr>';
    if (popupTbody) popupTbody.innerHTML = '<tr><td colspan="4" style="padding:25px; color:#888;">Blogger에서 불러오는 중...</td></tr>';

    try {
        const data = await fetchBloggerFeed();
        bloggerPosts = parseEntries(data);
    } catch (e) {
        bloggerPosts = [];
        if (pageTbody) pageTbody.innerHTML = `<tr><td colspan="5" class="bl-ng" style="padding:25px;">Blogger 연결에 실패했습니다. 블로그가 '공개' 상태인지 확인해 주세요.</td></tr>`;
        if (popupTbody) popupTbody.innerHTML = '';
    }

    // 프로젝트명 확인 → 잠금 여부
    const projectPost = findPosts('프로젝트명')[0];
    const info = projectPost ? parseProject(projectPost.html) : { text: '', img: '' };
    projectName = info.text;
    projectLogo = info.img;

    // ⭐️ 글자 또는 이미지 중 하나라도 있으면 설정 완료
    isSiteConfigured = !!(projectName || projectLogo);

    const nameEl = document.getElementById('admin-project-name');
    if (nameEl) {
        if (isSiteConfigured) {
            const logoHtml = projectLogo ? `<img src="${escapeHtml(projectLogo)}" alt="" style="max-height:36px; vertical-align:middle; margin-right:8px;">` : '';
            nameEl.innerHTML = `${logoHtml}${escapeHtml(projectName)} 예약관리 시스템`;
            document.title = `${projectName || '예약관리'} - 예약관리 시스템`;
        } else {
            nameEl.innerText = '예약관리 시스템';
        }
    }

    renderPagePosts();
    renderPopupPosts();

    if (!isSiteConfigured) {
        forceSwitchTab('homepage-tab', document.querySelector('.tab-btn[onclick*="homepage-tab"]'));
        alert("⚠️ 초기 설정이 필요합니다!\nBlogger에 제목이 '프로젝트명'인 글을 먼저 작성해 주세요.\n(라벨: " + SITE_LABEL + ")");
    }
}

function renderPagePosts() {
    const tbody = document.getElementById('bl-page-tbody');
    if (!tbody) return;

    tbody.innerHTML = PAGE_POSTS.map(item => {
        const posts = findPosts(item.title);
        const latest = posts[0];
        let status, date = '-', action;

        if (latest) {
            status = `<span class="bl-ok">✅ 작성됨</span>`;
            if (posts.length > 1) status += `<span class="bl-warn">⚠️ 같은 제목 글이 ${posts.length}개 있습니다 (최신 글만 사용)</span>`;

            if (item.title === '프로젝트명') {
                if (projectLogo) status += `<span style="display:block; margin-top:6px;"><img src="${escapeHtml(projectLogo)}" alt="" style="max-height:40px; background:#12b886; padding:4px; border-radius:4px;"></span>`;
                if (projectName) status += `<span style="display:block; margin-top:4px; color:#333;">"${escapeHtml(projectName)}"</span>`;
                if (!projectName && !projectLogo) status += `<span class="bl-warn">⚠️ 본문에 글자나 이미지가 없습니다</span>`;
            }
            if (item.title === '오시는길') {
                const hasAddr = htmlToLines(latest.html).some(l => /^주소\s*[:：]/.test(l));
                if (!hasAddr) status += `<span class="bl-warn">⚠️ '주소 : ...' 줄이 없습니다</span>`;
            }
            date = formatDate(latest.updated);
            action = `<a class="bl-btn edit" href="${bloggerEditUrl(latest.postId)}" target="_blank">✏️ 수정하기</a>`;
        } else {
            status = item.required ? `<span class="bl-ng">❌ 없음 (필수)</span>` : `<span class="bl-ng">❌ 없음</span>`;
            action = `<a class="bl-btn new" href="${BLOGGER_CREATE_URL}" target="_blank">📝 새로 작성</a>`;
        }

        return `
            <tr>
                <td style="font-weight:bold;">${escapeHtml(item.title)}</td>
                <td style="text-align:left;">${escapeHtml(item.where)}</td>
                <td>${status}</td>
                <td style="color:#555;">${date}</td>
                <td>${action}</td>
            </tr>`;
    }).join('');
}

function renderPopupPosts() {
    const tbody = document.getElementById('bl-popup-tbody');
    if (!tbody) return;

    const popups = findPosts('팝업');
    if (popups.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="padding:25px; color:#888;">게시된 팝업이 없습니다.</td></tr>`;
        return;
    }

    tbody.innerHTML = popups.map(p => {
        const { targets, body, hasHeader } = parsePopup(p.html);
        let targetHtml;
        if (!hasHeader) {
            targetHtml = `<span class="bl-ng">❌ 첫 줄에 '노출위치 : ...'가 없습니다</span>`;
        } else {
            targetHtml = targets.map(t => POPUP_PAGES.includes(t)
                ? `<span class="bl-tag">${escapeHtml(t)}</span>`
                : `<span class="bl-tag bad" title="인식할 수 없는 이름">⚠️ ${escapeHtml(t)}</span>`
            ).join('');
        }
        const preview = body.length > 60 ? body.substring(0, 60) + '...' : body;
        return `
            <tr>
                <td>${targetHtml}</td>
                <td style="text-align:left; color:#444;">${escapeHtml(preview) || '<span style="color:#aaa;">(내용 없음)</span>'}</td>
                <td style="color:#555;">${formatDate(p.updated)}</td>
                <td><a class="bl-btn edit" href="${bloggerEditUrl(p.postId)}" target="_blank">✏️ 수정하기</a></td>
            </tr>`;
    }).join('');
}

// =====================================================
// 4. 장소·회차 정보 / 우천 차단 체크박스
// =====================================================
async function loadRvOptions() {
    try {
        const res = await fetch('/api/admin/reservations/options', { cache: 'no-store' });
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('json')) throw new Error('관리자 API 응답이 JSON이 아닙니다.');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '옵션 조회 실패');
        rvOptions = { locations: data.locations || [], slots: data.slots || [] };
    } catch (e) {
        rvOptions = { locations: [], slots: [] };
        console.error('장소·회차 로드 오류:', e);
    }
}

// =====================================================
// 4-1. 우천·긴급 예약 차단 (함수 이름은 기존과 같게 유지)
// =====================================================
let rainReady = false;
const rainLocs = () => rvOptions.locations.filter(l => l.kind === 'daily' || l.kind === 'pass');

async function rainApi(path, body) {
    const res = await fetch('/api/admin/rain/' + path, body
        ? { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
        : { cache: 'no-store' });
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('json')) throw new Error('관리자 API에 연결하지 못했습니다. 페이지를 새로고침해 주세요.');
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || '처리에 실패했습니다.');
    return d;
}

function fillRainSlotCheckboxes() {
    const locSel = rv$('rain-location');
    if (!locSel) return;
    const keep = locSel.value;
    const locs = rainLocs();
    locSel.innerHTML = locs.length
        ? locs.map(l => `<option value="${escapeHtml(l.slug)}">${escapeHtml(l.name)}${l.is_active ? '' : ' (숨김)'}</option>`).join('')
          + '<option value="*">🌧️ 전체 장소 (한 번에 차단)</option>'
        : '<option value="">등록된 장소 없음</option>';
    if (keep && [...locSel.options].some(o => o.value === keep)) locSel.value = keep;

    if (!rainReady) {
        rainReady = true;
        rv$('rain-date').value = todayKST();
        rv$('rain-date').min = todayKST();
        rv$('rain-date').addEventListener('change', loadRainCurrent);
        locSel.addEventListener('change', () => { renderRainSlots(); loadRainCurrent(); });
        // [전체 회차 마감]과 개별 회차는 함께 선택되지 않게
        rv$('rain-slots').addEventListener('change', (e) => {
            const cb = e.target;
            if (!cb.classList.contains('rain-cb') || !cb.checked) return;
            if (cb.value === 'all') document.querySelectorAll('#rain-slots .rain-cb:not([value="all"])').forEach(c => { c.checked = false; });
            else { const a = document.querySelector('#rain-slots .rain-cb[value="all"]'); if (a) a.checked = false; }
        });
        rv$('rain-save').addEventListener('click', () => saveRain(false));
        rv$('rain-clear').addEventListener('click', () => saveRain(true));
        rv$('rain-reload').addEventListener('click', loadRainList);
        rv$('rain-list').addEventListener('click', (e) => {
            const b = e.target.closest('[data-rain-date]');
            if (!b) return;
            rv$('rain-date').value = b.dataset.rainDate;
            if ([...locSel.options].some(o => o.value === b.dataset.rainLoc)) locSel.value = b.dataset.rainLoc;
            renderRainSlots();
            loadRainCurrent();
            rv$('rain-date').scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
    }
    renderRainSlots();
    loadRainCurrent();
    loadRainList();
}

function renderRainSlots() {
    const area = rv$('rain-slots');
    const key = rv$('rain-location').value;
    const locs = key === '*' ? rainLocs() : rainLocs().filter(l => l.slug === key);
    if (!locs.length) { area.innerHTML = '<span style="font-size:0.85rem; color:#888;">등록된 장소가 없습니다.</span>'; return; }
    const ids = new Set(locs.map(l => l.id));
    const map = new Map();
    rvOptions.slots.filter(s => s.is_active && ids.has(s.location_id))
        .forEach(s => { if (!map.has(s.slot_name)) map.set(s.slot_name, `${s.start_time}~${s.end_time}`); });
    area.innerHTML =
        `<label style="color:#dc3545; font-weight:bold;"><input type="checkbox" class="rain-cb" value="all"> 전체 회차 마감</label> ` +
        [...map].map(([name, time]) =>
            `<label><input type="checkbox" class="rain-cb" value="${escapeHtml(name)}"> ${escapeHtml(name)} (${escapeHtml(time)})</label>`
        ).join(' ');
}

async function loadRainCurrent() {
    const box = rv$('rain-current');
    const date = rv$('rain-date').value, location = rv$('rain-location').value;
    document.querySelectorAll('#rain-slots .rain-cb').forEach(c => { c.checked = false; });
    if (!date || !location) { box.textContent = ''; return; }
    if (location === '*') { box.textContent = 'ℹ️ 장소별 현재 차단 상태는 아래 [예정된 차단] 목록에서 확인하세요.'; return; }
    box.textContent = '저장된 설정 확인 중...';
    try {
        const d = await rainApi('get?' + new URLSearchParams({ date, location }));
        if (rv$('rain-date').value !== date || rv$('rain-location').value !== location) return;
        const set = new Set(d.slots || []);
        document.querySelectorAll('#rain-slots .rain-cb').forEach(c => { c.checked = set.has(c.value); });
        box.textContent = set.size
            ? `🚫 현재 차단 중: ${set.has('all') || set.has('전체') ? '전체 회차' : [...set].join(', ')}`
            : '✅ 현재 차단된 회차가 없습니다.';
    } catch (e) { box.textContent = e.message; }
}

async function saveRain(clear) {
    const date = rv$('rain-date').value, location = rv$('rain-location').value;
    if (!date || !location) return alert('날짜와 장소를 선택해 주세요.');
    const slots = clear ? [] : [...document.querySelectorAll('#rain-slots .rain-cb:checked')].map(c => c.value);
    if (!clear && !slots.length) return alert('차단할 회차를 선택해 주세요.\n차단을 풀려면 [차단 해제]를 누르세요.');

    const locName = location === '*' ? '전체 장소' : ((rainLocs().find(l => l.slug === location) || {}).name || location);
    const what = slots.includes('all') ? '전체 회차' : slots.join(', ');
    const msg = clear
        ? `${dotDate(date)} ${locName}의 예약 차단을 해제할까요?`
        : `${dotDate(date)} ${locName}\n차단 회차: ${what}\n\n이 회차는 새 예약을 받지 않습니다. 저장할까요?`;
    if (!confirm(msg)) return;

    try {
        const d = await rainApi('save', { date, location, slots });
        if (clear) {
            alert('차단을 해제했습니다.');
        } else {
            const bk = d.booked || {};
            alert('저장했습니다.' + (bk.count
                ? `\n\n⚠️ 이 회차에 이미 확정된 예약이 ${bk.count}건(${bk.people}명) 있습니다.\n예약자 리스트에서 확인해 안내·환불을 따로 처리해 주세요.`
                : ''));
        }
        loadRainCurrent();
        loadRainList();
    } catch (e) { alert(e.message); }
}

async function loadRainList() {
    const tbody = rv$('rain-list');
    if (!tbody) return;
    try {
        const d = await rainApi('list');
        const items = d.items || [];
        tbody.innerHTML = items.length ? items.map(x => {
            const what = x.slots.includes('all') || x.slots.includes('전체') ? '<b style="color:#dc3545;">전체 회차</b>' : escapeHtml(x.slots.join(', '));
            return `<tr>
                <td>${escapeHtml(dotDate(x.date))}</td>
                <td>${escapeHtml(x.location_name)}</td>
                <td style="text-align:left;">${what}</td>
                <td><button type="button" data-rain-date="${escapeHtml(x.date)}" data-rain-loc="${escapeHtml(x.location)}" style="padding:4px 10px; cursor:pointer;">불러오기</button></td>
            </tr>`;
        }).join('') : '<tr><td colspan="4" style="padding:15px; color:#888;">예정된 차단이 없습니다.</td></tr>';
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="4" style="padding:15px; color:#dc3545;">${escapeHtml(e.message)}</td></tr>`;
    }
}

// =====================================================
// 5. 예약자 리스트
// =====================================================
const RV_STATUS = {
    confirmed: ['예약확정', '#28a745'],
    pending: ['결제대기', '#e0a800'],
    cancelled: ['취소', '#6c757d']
};

function fillRvLocations() {
    const sel = rv$('rv-location');
    if (!sel) return;
    sel.innerHTML = '<option value="">전체 장소</option>' + rvOptions.locations.map(l =>
        `<option value="${l.id}">${escapeHtml(l.name)}${l.is_active ? '' : ' (숨김)'}</option>`).join('');
}

function fillRvSlots() {
    const sel = rv$('rv-slot');
    if (!sel) return;
    const loc = Number(rv$('rv-location').value) || 0;
    const locName = (id) => (rvOptions.locations.find(l => l.id === id) || {}).name || '';
    const list = rvOptions.slots.filter(s => !loc || s.location_id === loc);
    sel.innerHTML = '<option value="">모든 회차</option>' + list.map(s => {
        const prefix = loc ? '' : `[${locName(s.location_id)}] `;
        const term = s.term_no ? `${s.term_no}기 ` : '';
        return `<option value="${s.id}">${escapeHtml(prefix + term + s.slot_name)} (${escapeHtml(s.start_time)}~${escapeHtml(s.end_time)})${s.is_active ? '' : ' - 숨김'}</option>`;
    }).join('');
}

function initReserveList() {
    if (!rv$('rv-list')) return;
    fillRvLocations();
    fillRvSlots();

    rv$('rv-location').addEventListener('change', () => { fillRvSlots(); loadReservationList(); });
    ['rv-date', 'rv-slot', 'rv-status'].forEach(id => rv$(id).addEventListener('change', loadReservationList));
    rv$('rv-search').addEventListener('input', () => { clearTimeout(rvTimer); rvTimer = setTimeout(loadReservationList, 300); });
    rv$('rv-today').addEventListener('click', () => { rv$('rv-date').value = todayKST(); loadReservationList(); });
    rv$('rv-refresh').addEventListener('click', async () => { await loadRvOptions(); fillRainSlotCheckboxes(); loadReservationList(); });
    rv$('rv-csv').addEventListener('click', downloadReservationCsv);
    rv$('rv-list').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-rv-cancel]');
        if (btn) adminCancelReservation(btn);
    });

    loadReservationList();
}

async function loadReservationList() {
    const tbody = rv$('rv-list');
    if (!tbody) return;
    const seq = ++rvSeq;

    const q = new URLSearchParams();
    const add = (key, id) => { const v = rv$(id).value.trim(); if (v) q.set(key, v); };
    add('location_id', 'rv-location');
    add('date', 'rv-date');
    add('slot_id', 'rv-slot');
    add('status', 'rv-status');
    add('q', 'rv-search');

    tbody.innerHTML = '<tr><td colspan="8" style="padding:20px;">불러오는 중...</td></tr>';
    try {
        const res = await fetch('/api/admin/reservations/list?' + q.toString(), { cache: 'no-store' });
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('json')) throw new Error('관리자 API에 연결하지 못했습니다. 페이지를 새로고침해 주세요. (로그인이 만료됐을 수 있어요)');
        const d = await res.json();
        if (seq !== rvSeq) return;   // 늦게 도착한 응답은 무시
        if (!res.ok) throw new Error(d.error || '조회에 실패했습니다.');

        rvItems = d.items || [];
        const s = d.summary || {};
        rv$('rv-confirmed').textContent = won(s.confirmed_people);
        rv$('rv-cancelled').textContent = won(s.cancelled_people);
        rv$('rv-pending').textContent = won(s.pending_count);
        rv$('rv-amount').textContent = won(s.paid_amount);
        rv$('rv-note').textContent = `조회 ${won(s.rows_total)}건` +
            (d.truncated ? ' · 화면에는 1,000건까지만 표시됩니다. 날짜나 장소로 범위를 좁혀 주세요.' : '');

        tbody.innerHTML = rvItems.length
            ? rvItems.map(rvRow).join('')
            : '<tr><td colspan="8" style="padding:25px; color:#888;">조회된 예약이 없습니다.</td></tr>';
    } catch (e) {
        if (seq !== rvSeq) return;
        rvItems = [];
        tbody.innerHTML = `<tr><td colspan="8" style="padding:20px; color:#dc3545;">${escapeHtml(e.message)}</td></tr>`;
    }
}

function rvDateText(x) {
    const end = x.date_end || x.date;
    return x.date === end ? dotDate(x.date) : `${dotDate(x.date)} ~ ${dotDate(end).slice(5)}`;
}

function rvRow(x) {
    const [stText, stColor] = RV_STATUS[x.status] || [x.status, '#999'];
    const course = !!x.student_name;

    let who = `<b>${escapeHtml(x.name)}</b>${course ? ' <span style="color:#888;">(보호자)</span>' : ''}<br>${escapeHtml(fmtPhone(x.phone))}`;
    if (x.email) who += `<br><span style="color:#666;">${escapeHtml(x.email)}</span>`;
    if (x.birthdate) who += `<br><span style="color:#666;">생년월일 ${escapeHtml(x.birthdate)}</span>`;
    if (course) {
        who += `<br>👦 수강생 <b>${escapeHtml(x.student_name)}</b> (${escapeHtml(x.student_birth || '-')})`;
        if (x.student_note) who += `<br><span style="color:#c0392b;">⚠️ ${escapeHtml(x.student_note)}</span>`;
    }

    const pay = Number(x.amount) > 0
        ? `${won(x.amount)}원${x.pay_tno ? `<br><span style="font-size:0.8rem; color:#888;">${escapeHtml(x.pay_tno)}</span>` : ''}`
        : '<span style="color:#888;">무료</span>';

    let status = `<span style="display:inline-block; padding:3px 8px; border-radius:4px; color:#fff; background:${stColor}; font-weight:bold;">${escapeHtml(stText)}</span>`;
    if (Number(x.checkin_days) > 0)
        status += `<br><span style="font-size:0.8rem; color:#0d6efd;">입장 ${escapeHtml(x.checkin_days)}회${x.last_checkin ? `<br>(최근 ${escapeHtml(formatDate(x.last_checkin))})` : ''}</span>`;
    if (x.status === 'cancelled')
        status += `<br><span style="font-size:0.8rem; color:#888;">${escapeHtml(x.cancel_reason || '')}${x.cancelled_at ? '<br>' + escapeHtml(formatDate(x.cancelled_at)) : ''}</span>`;

    const action = x.status === 'cancelled'
        ? '<span style="color:#aaa; font-size:0.85rem;">-</span>'
        : `<button type="button"
                data-rv-cancel="${escapeHtml(x.reservation_code)}"
                data-rv-name="${escapeHtml(x.name)}"
                data-rv-status="${escapeHtml(x.status)}"
                data-rv-amount="${Number(x.amount) || 0}"
                data-rv-checkin="${Number(x.checkin_days) || 0}"
                style="padding:5px 10px; border:0; border-radius:4px; background:#dc3545; color:#fff; font-size:0.82rem; font-weight:bold; cursor:pointer; white-space:nowrap;">강제 취소</button>`;

    return `
        <tr${x.status === 'cancelled' ? ' style="opacity:0.6;"' : ''}>
            <td>${escapeHtml(rvDateText(x))}<br><b>${escapeHtml(x.location)}</b><br>${escapeHtml(x.time_slot)} ${escapeHtml(x.start_time)}~${escapeHtml(x.end_time)}</td>
            <td style="font-family:monospace;">${escapeHtml(x.reservation_code)}</td>
            <td style="text-align:left;">${who}</td>
            <td style="text-align:left;">${escapeHtml(x.address || '-')}</td>
            <td>${course ? 1 : escapeHtml(x.people)}명</td>
            <td>${pay}</td>
            <td>${status}</td>
            <td>${action}</td>
        </tr>`;
}

async function adminCancelReservation(btn) {
    const code = btn.dataset.rvCancel;
    const name = btn.dataset.rvName || '';
    const status = btn.dataset.rvStatus || '';
    const amount = Number(btn.dataset.rvAmount) || 0;
    const checkins = Number(btn.dataset.rvCheckin) || 0;
    const isPaid = status === 'confirmed' && amount > 0;

    let head = `[강제 취소]\n예약번호: ${code}\n예약자: ${name}`;
    if (isPaid) head += `\n결제금액: ${won(amount)}원 (취소 시 '환불 대기'로 기록됨)`;
    if (checkins > 0) head += `\n⚠️ 이미 입장 기록이 ${checkins}회 있는 예약입니다.`;

    const rawReason = prompt(`${head}\n\n취소 사유를 입력하세요 (비워두면 '관리자 취소'로 저장):`, '');
    if (rawReason === null) return;
    const reason = rawReason.trim().slice(0, 80);

    let confirmMsg = `${code} (${name}) 예약을 강제 취소할까요?\n사유: ${reason || '관리자 취소'}`;
    if (isPaid) {
        confirmMsg += `\n\n⚠️ 이 버튼은 예약 기록만 취소합니다.\n카드 취소는 [환불 대기 관리] 탭에서 KCP로 직접 처리해 주세요.`;
    }
    if (!confirm(confirmMsg)) return;

    const adminName = (localStorage.getItem('kp_refund_admin') || '').trim().slice(0, 20);
    btn.disabled = true;
    btn.textContent = '처리 중...';
    try {
        const res = await fetch('/api/admin/reservations/cancel', {
            method: 'POST',
            cache: 'no-store',
            headers: {
                'content-type': 'application/json',
                'x-admin': encodeURIComponent(adminName),
            },
            body: JSON.stringify({ code, reason }),
        });
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('json')) {
            throw new Error('관리자 API에 연결하지 못했습니다. 페이지를 새로고침해 주세요.');
        }
        const d = await res.json();
        if (!res.ok) throw new Error(d.error || '취소 처리에 실패했습니다.');

        alert(d.refund_pending
            ? `강제 취소되었습니다.\n'환불 대기'로 등록되었으니 [환불 대기 관리] 탭에서 새로고침 후 KCP 카드 취소를 진행해 주세요.`
            : '강제 취소되었습니다.');
        await loadReservationList();
    } catch (e) {
        alert(e.message);
        btn.disabled = false;
        btn.textContent = '강제 취소';
    }
}

// 현재 화면에 조회된 예약을 엑셀(CSV)로 저장
function downloadReservationCsv() {
    if (!rvItems.length) return alert('다운로드할 예약이 없습니다. 먼저 조회해 주세요.');

    const head = ['예약번호', '상태', '구분', '이용일', '종료일', '회차', '시작', '종료', '예약자', '연락처', '이메일',
        '생년월일', '주소', '인원', '수강생', '수강생 생년월일', '특이사항', '결제금액', '거래번호', '결제일시',
        '입장횟수', '취소사유', '취소일시'];
    // 엑셀 수식 실행 방지 + 따옴표 처리
    const cell = (v) => {
        let s = String(v ?? '');
        if (/^[=+\-@]/.test(s)) s = "'" + s;
        return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = rvItems.map(x => [
        x.reservation_code, (RV_STATUS[x.status] || [x.status])[0], x.location,
        x.date, x.date_end || x.date, x.time_slot, x.start_time, x.end_time,
        x.name, fmtPhone(x.phone), x.email, x.birthdate, x.address,
        x.student_name ? 1 : x.people, x.student_name, x.student_birth, x.student_note,
        x.amount, x.pay_tno, formatDate(x.paid_at),
        x.checkin_days, x.cancel_reason, formatDate(x.cancelled_at)
    ]);

    const csv = '\uFEFF' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `예약자명단_${todayKST()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// 시작
document.addEventListener('DOMContentLoaded', loadTabs);
