/** Hoạt động và sự kiện cho sinh viên: tìm, đăng ký, điểm danh, rồi tự vào Hồ sơ năng lực. */
import { deleteItem, getAll, getById, getCurrentSemester, getProfile, putItem } from '../db.js';
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { fromIso, localIso } from './agenda.js';
import { dateVn, hubApi, printPaper } from './data.js';
import { ACTIVITY_TYPES } from './drl-rubric.js';
import { clashes, planSync, timeText } from './events-core.js';
import { empty } from './portal-ui.js';
import { getSession, signedStudent } from './session.js';

const typeOf = (id) => ACTIVITY_TYPES.find((t) => t.id === id) || ACTIVITY_TYPES[0];
const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const WHEN = (at) => `${at.slice(11, 16)} ngày ${Number(at.slice(8, 10))}/${Number(at.slice(5, 7))}`;

/** Ghi lời nhắc và hồ sơ theo kết quả trên máy chủ. Máy dùng chung mang hồ sơ của người khác thì không ghi. Trả số mục vừa vào hồ sơ. */
export async function syncEvents(events) {
    const me = signedStudent();
    const profile = await getProfile();
    if (!me.studentId || (profile.studentId && profile.studentId.toUpperCase() !== me.studentId.toUpperCase())) return 0;
    events ||= (await hubApi('events')).events;
    const [reminders, activities, semesters, current, seen] = await Promise.all([getAll('reminders'), getAll('activities'), getAll('semesters'), getCurrentSemester(), getById('app_settings', 'events')]);
    const plan = planSync({ events, reminders, activities, semesters, current: current?.semesterId, seen: seen || {}, now: localNow() });
    for (const r of plan.put) await putItem('reminders', r);
    for (const id of plan.drop) await deleteItem('reminders', id);
    for (const a of plan.add) await putItem('activities', a);
    await putItem('app_settings', { settingId: 'events', ...plan.seen }, true);
    return plan.add.length;
}

function state(ev) {
    const m = ev.mine?.state;
    if (ev.status === 'cancelled') return ['Đã hủy', 'red'];
    if (m === 'present') return ['Đã tham gia', 'green'];
    if (m === 'waiting') return [`Chờ chỗ, thứ ${ev.mine.place}`, 'yellow'];
    if (m === 'joined') return ev.over ? ['Chưa ghi nhận tham gia', 'muted'] : ['Đã đăng ký', 'green'];
    if (!ev.canJoin) return ['Hết hạn đăng ký', 'muted'];
    return null;
}
const seats = (ev) => (ev.capacity ? (ev.joined < ev.capacity ? `Còn ${ev.capacity - ev.joined} trên ${ev.capacity} chỗ` : `Đã đủ ${ev.capacity} chỗ${ev.waiting ? `, ${ev.waiting} bạn đang chờ` : ''}`) : `${ev.joined} bạn đã đăng ký`);

function row(ev) {
    const d = fromIso(ev.start);
    const s = state(ev);
    return `<button class="ev-row" data-ev="${esc(ev.id)}"><span class="ev-date"><b class="tabular">${d.getDate()}</b><span>tháng ${d.getMonth() + 1}</span></span>
        <span class="ev-main"><strong>${esc(ev.title)}</strong><span class="small muted">${timeText(ev)}</span><span class="small muted">${esc(ev.place)}</span>
        <span class="ev-tags">${s ? `<span class="badge badge-${s[1]}">${s[0]}</span>` : ''}${ev.checking && ev.mine?.state !== 'present' ? '<span class="badge badge-orange">Đang điểm danh</span>' : ''}${ev.canJoin && !ev.mine ? `<span class="small muted">${seats(ev)}</span>` : ''}</span></span>${icon('chevron-right')}</button>`;
}

export async function renderEvents(root, navigate, params = {}) {
    const code = String(params.code || '').replace(/\D/g, '').slice(0, 6);
    if (location.hash.includes('code=')) history.replaceState(history.state, '', `#events?id=${encodeURIComponent(params.id || '')}`);
    const hero = (sub) => `<section class="hero-blue"><h1 class="hero-title">Hoạt động và sự kiện</h1><p class="small" style="margin:6px 0 0;opacity:.92;">${sub}</p></section>`;
    const student = getSession()?.account.role === 'student';
    let data;
    try { data = await hubApi('events'); } catch (e) { root.innerHTML = `${hero('Đăng ký, điểm danh, tự vào hồ sơ năng lực.')}<div class="card error-strip">${esc(e.message)}</div>`; return; }
    if (student) syncEvents(data.events).then((n) => { if (n) toast(`Đã thêm ${n} hoạt động vào Hồ sơ năng lực.`, 'success', 5000); }).catch((e) => console.warn('[events]', e));
    const [classes, exams, sem] = await Promise.all([getAll('timetables'), getAll('examinations'), getCurrentSemester()]);
    const busy = (ev) => clashes(ev, { classes, exams, sem });
    const LISTS = {
        next: ['Sắp tới', (e) => !e.over && e.status === 'open', 'Chưa có hoạt động nào sắp tới', 'Đơn vị tổ chức đăng thì hoạt động hiện ở đây, và bạn được báo ở mục Thông báo.'],
        mine: ['Tôi đăng ký', (e) => e.mine && e.mine.state !== 'present' && !e.over, 'Bạn chưa đăng ký hoạt động nào', 'Mở một hoạt động ở mục Sắp tới rồi bấm Đăng ký.'],
        past: ['Đã dự', (e) => e.mine && (e.mine.state === 'present' || e.over), 'Chưa có hoạt động đã dự', 'Điểm danh xong thì hoạt động nằm ở đây và tự vào Hồ sơ năng lực.'],
    };
    const view = { list: LISTS[params.tab] ? params.tab : 'next', type: '', q: '' };
    const soon = data.events.filter(LISTS.next[1]);
    const done = data.events.filter((e) => e.mine?.state === 'present');
    const types = ACTIVITY_TYPES.filter((t) => data.events.some((e) => e.type === t.id));

    root.innerHTML = `${hero(done.length ? `Bạn đã tham gia ${done.length} hoạt động. Có ${soon.length} hoạt động sắp tới.` : 'Đăng ký ở đây, điểm danh tại chỗ, hoạt động tự vào hồ sơ năng lực.')}
        ${data.signed ? '' : `<section class="card row-between" style="flex-wrap:wrap;gap:10px;"><span>Đăng nhập bằng tài khoản sinh viên để đăng ký và xem hoạt động riêng của lớp, khoa.</span><button class="btn btn-primary" id="evLogin">Đăng nhập</button></section>`}
        <section class="card"><div class="ev-bar">${data.signed ? `<div class="segmented" role="group" aria-label="Danh sách">${Object.entries(LISTS).map(([k, [n]]) => `<button class="seg-btn" data-list="${k}">${n}</button>`).join('')}</div>` : ''}
            <input class="input" type="search" id="evQ" placeholder="Tìm tên, nơi tổ chức" aria-label="Tìm hoạt động">${types.length > 1 ? `<select class="select" id="evType" aria-label="Loại hoạt động"><option value="">Mọi loại</option>${types.map((t) => `<option value="${t.id}">${t.label}</option>`).join('')}</select>` : ''}</div>
            <div id="evList"></div></section>`;
    const draw = () => {
        const [, test, title, text] = LISTS[view.list];
        root.querySelectorAll('[data-list]').forEach((b) => b.classList.toggle('active', b.dataset.list === view.list));
        let rows = data.events.filter(test).filter((e) => (!view.type || e.type === view.type) && (!view.q || fold(`${e.title} ${e.org} ${e.place}`).includes(fold(view.q))));
        if (view.list === 'past') rows = rows.sort((a, b) => b.start.localeCompare(a.start));
        const box = root.querySelector('#evList');
        const count = new Map();
        if (view.list === 'past') rows.filter((e) => e.mine.state === 'present').forEach((e) => count.set(e.term, (count.get(e.term) || 0) + 1));
        box.innerHTML = `${count.size ? `<div class="row-between" style="flex-wrap:wrap;gap:8px;margin:4px 0 8px;"><span class="small">${[...count].map(([t, n]) => `${esc(t)}: ${n} hoạt động`).join('. ')}</span><button class="btn btn-sm btn-soft" id="evPrint">${icon('printer')} In bảng tham gia</button></div>` : ''}${rows.map(row).join('') || (view.q || view.type ? empty('Không có hoạt động khớp', 'Thử bỏ bớt chữ hoặc chọn loại khác.') : empty(title, text))}`;
        renderIcons(box);
        box.querySelectorAll('[data-ev]').forEach((b) => { b.onclick = () => open(data.events.find((e) => e.id === b.dataset.ev)); });
        box.querySelector('#evPrint')?.addEventListener('click', () => printList(done));
    };
    root.querySelectorAll('[data-list]').forEach((b) => { b.onclick = () => { view.list = b.dataset.list; draw(); }; });
    root.querySelector('#evQ').oninput = (e) => { view.q = e.target.value.trim(); draw(); };
    root.querySelector('#evType')?.addEventListener('change', (e) => { view.type = e.target.value; draw(); });
    root.querySelector('#evLogin')?.addEventListener('click', () => navigate('login', { role: 'student' }));
    draw();
    renderIcons(root);

    /** Gọi máy chủ, thay bản mới vào danh sách, rồi cập nhật lời nhắc và hồ sơ. */
    async function act(ev, path, options) {
        const next = await hubApi(`events/${ev.id}/${path}`, options);
        data.events = data.events.map((e) => (e.id === ev.id ? next : e));
        const added = await syncEvents(data.events).catch(() => 0);
        if (root.isConnected) draw();
        return { next, added };
    }

    async function join(ev, btn) {
        const hit = busy(ev);
        if (hit.length && !await confirmDialog('Hoạt động trùng lịch của bạn', `${hit.slice(0, 3).map((h) => `${h.kind === 'exam' ? 'Thi' : 'Học'} ${h.name}, ${h.from}${h.to ? ` đến ${h.to}` : ''} ngày ${dateVn(h.date)}`).join('. ')}. Bạn vẫn muốn đăng ký?`, 'Vẫn đăng ký')) { open(ev); return; }
        if (btn) btn.disabled = true;
        try {
            const { next } = await act(ev, 'register', { method: 'POST', body: {} });
            closeModal();
            toast(next.mine.state === 'waiting' ? `Đã đủ chỗ. Bạn đứng thứ ${next.mine.place} trong danh sách chờ, có chỗ sẽ được báo.` : 'Đã đăng ký. Lời nhắc đã vào mục Nhắc nhở.', 'success', 5000);
        } catch (e) { toast(e.message, 'error', 5000); if (btn) btn.disabled = false; }
    }

    async function leave(ev) {
        if (!await confirmDialog('Hủy đăng ký?', ev.capacity && ev.waiting ? 'Chỗ của bạn chuyển ngay cho bạn đang chờ. Đăng ký lại thì phải xếp cuối.' : 'Bạn có thể đăng ký lại khi còn hạn.', 'Hủy đăng ký', true)) { open(ev); return; }
        try { await act(ev, 'register', { method: 'DELETE' }); closeModal(); toast('Đã hủy đăng ký.', 'info'); } catch (e) { toast(e.message, 'error', 5000); }
    }

    async function enter(ev, value, btn) {
        if (value.length !== 6) { toast('Mã có đủ 6 số.', 'warning'); return; }
        if (btn) btn.disabled = true;
        try {
            const { added } = await act(ev, 'checkin', { method: 'POST', body: { code: value } });
            closeModal();
            toast(`Đã ghi nhận bạn tham gia.${added ? ' Hoạt động đã vào Hồ sơ năng lực.' : ''}`, 'success', 5000);
        } catch (e) { toast(e.message, 'error', 5000); if (btn) btn.disabled = false; }
    }

    function open(ev) {
        const s = state(ev);
        const m = ev.mine?.state;
        const hit = ev.canJoin && m !== 'present' ? busy(ev) : [];
        const started = localNow() >= ev.start;
        openModal({
            title: ev.title,
            html: `<div class="stack">${s ? `<div><span class="badge badge-${s[1]}">${s[0]}</span></div>` : ''}
                ${ev.status === 'cancelled' ? `<div class="warn-strip">${icon('info')}<span>Ban tổ chức đã hủy: ${esc(ev.reason)}</span></div>` : ''}
                ${ev.checking && m !== 'present' && data.signed ? `<form id="evCode" class="stack ev-check"><strong>Ban tổ chức đang điểm danh</strong><input class="input rc-input tabular" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required placeholder="000000" aria-label="Mã điểm danh 6 số"><button class="btn btn-primary">Điểm danh</button></form>` : ''}
                <dl class="ev-facts"><div>${icon('calendar-clock')}<dd>${timeText(ev)}</dd></div><div>${icon('map-pin')}<dd>${esc(ev.place)}</dd></div><div>${icon('landmark')}<dd>${esc(ev.org)}</dd></div>
                <div>${icon(typeOf(ev.type).icon)}<dd>${typeOf(ev.type).label}, tính vào ${esc(ev.term.replace('Học', 'học'))}</dd></div><div>${icon('users')}<dd>${seats(ev)}${ev.classes.length ? `. Dành cho lớp ${esc(ev.classes.join(', '))}` : ev.faculty ? `. Dành cho khoa ${esc(ev.faculty)}` : ''}</dd></div>
                ${ev.deadline && ev.canJoin ? `<div>${icon('clock-alert')}<dd>Đăng ký trước ${WHEN(ev.deadline)}</dd></div>` : ''}</dl>
                ${ev.text ? `<p class="ev-text">${esc(ev.text)}</p>` : ''}
                ${hit.length ? `<div class="warn-strip">${icon('info')}<span>Trùng lịch của bạn: ${hit.slice(0, 3).map((h) => `${h.kind === 'exam' ? 'thi' : 'học'} ${esc(h.name)} lúc ${h.from}`).join(', ')}.</span></div>` : ''}
                ${m === 'joined' && ev.over ? '<p class="small muted" style="margin:0;">Bạn có đăng ký nhưng chưa được ghi nhận tham gia. Nếu bạn đã đi, hãy nhờ ban tổ chức ghi bổ sung.</p>' : ''}
                <div class="row" style="justify-content:flex-end;">${!data.signed ? '<button class="btn btn-primary" data-do="login">Đăng nhập để đăng ký</button>' : m === 'present' ? '<button class="btn btn-soft" data-do="cv">Mở Hồ sơ năng lực</button>' : ['joined', 'waiting'].includes(m) ? (started || ev.status !== 'open' ? '' : '<button class="btn btn-outline" data-do="leave">Hủy đăng ký</button>') : ev.canJoin ? `<button class="btn btn-primary" data-do="join">${ev.capacity && ev.joined >= ev.capacity ? 'Vào danh sách chờ' : 'Đăng ký'}</button>` : ''}</div></div>`,
            onMount(box) {
                renderIcons(box);
                const on = { login: () => { closeModal(); navigate('login', { role: 'student' }); }, cv: () => { closeModal(); navigate('portfolio'); }, leave: () => leave(ev), join: (b) => join(ev, b) };
                box.querySelectorAll('[data-do]').forEach((b) => { b.onclick = () => on[b.dataset.do](b); });
                const form = box.querySelector('#evCode');
                if (form) form.onsubmit = (e) => { e.preventDefault(); enter(ev, form.code.value.replace(/\D/g, ''), form.querySelector('button')); };
            },
        });
    }

    if (!params.id) return;
    const ev = data.events.find((e) => e.id === params.id);
    if (!ev) { toast(data.signed ? 'Không tìm thấy hoạt động này, hoặc hoạt động không mở cho lớp bạn.' : 'Đăng nhập để mở hoạt động này.', 'warning', 5000); return; }
    open(ev);
    if (code.length === 6 && data.signed && ev.mine?.state !== 'present') enter(ev, code);
}

const localNow = () => { const d = new Date(); return `${localIso(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

async function printList(done) {
    const me = signedStudent();
    const profile = await getProfile();
    const rows = [...done].sort((a, b) => a.start.localeCompare(b.start));
    printPaper(`<h1 style="font-size:20px;text-align:center;">Bảng hoạt động đã tham gia</h1><p>Họ tên: ${esc(me.name)}<br>Mã sinh viên: ${esc(me.studentId)}${profile.className ? `<br>Lớp: ${esc(profile.className)}` : ''}</p>
        <table class="print-table"><thead><tr><th>STT</th><th>Hoạt động</th><th>Đơn vị tổ chức</th><th>Ngày</th><th>Học kỳ</th></tr></thead><tbody>${rows.map((e, i) => `<tr><td>${i + 1}</td><td>${esc(e.title)}</td><td>${esc(e.org)}</td><td>${dateVn(e.start)}</td><td>${esc(e.term)}</td></tr>`).join('')}</tbody></table>
        <p style="font-size:12px;">In từ Student Hub ngày ${dateVn(localIso())}, theo kết quả điểm danh của ban tổ chức. Đây không phải giấy xác nhận của Trường. Cần xác nhận thì gửi ở mục Hồ sơ năng lực.</p>`, 'Hoạt động đã tham gia');
}
