/** Cổng Giảng viên: tổng quan lớp, danh sách sinh viên, trao đổi và lịch hẹn, phiếu rèn luyện, thông báo. */
import { formatVnNumber } from '../calc-engine.js';
import { closeModal, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { downloadCsv } from './conduct.js';
import { hubApi } from './data.js';
import { barRows, card, empty, errorCard, kpi, LEVELS, levelBadge, levelRows, meetingLine, thread, whenVn } from './portal-ui.js';
import { getSession } from './session.js';

const TABS = [['home', 'Tổng quan'], ['class', 'Sinh viên'], ['cases', 'Tư vấn'], ['conduct', 'Rèn luyện'], ['notices', 'Thông báo']];

export async function renderAdvisor(root, navigate, params = {}) {
    const session = getSession();
    if (session?.account.role !== 'lecturer') { navigate('login', { role: 'lecturer' }); return; }
    const tab = TABS.some(([k]) => k === params.tab) ? params.tab : 'home';
    root.innerHTML = '<div class="card" role="status">Đang tải dữ liệu lớp…</div>';
    let data;
    try {
        const [cls, cases, notices] = await Promise.all([hubApi('class'), hubApi('cases'), hubApi('notices')]);
        data = { ...cls, ...cases, ...notices };
    } catch (e) { errorCard(root, e); return; }
    const go = (t, more = {}) => navigate('advisor', { tab: t, ...more });
    const waiting = data.cases.filter((c) => c.status === 'open' && c.waiting === 'lecturer');
    root.innerHTML = `<div class="pt-head"><div><h1>${{ home: `Chào ${esc(session.account.name)}`, class: 'Sinh viên của tôi', cases: 'Tư vấn và hỗ trợ', conduct: 'Phiếu rèn luyện', notices: 'Thông báo cho lớp' }[tab]}</h1><p class="muted">${data.classes.length ? `Phụ trách ${data.classes.map(esc).join(', ')}` : 'Bạn chưa được phân lớp. Hãy nhờ quản trị Nhà trường phân lớp.'}</p></div>
        <button class="btn btn-primary" id="newCase" ${data.students.length ? '' : 'disabled'}>${icon('message-square-plus')} Mở tư vấn</button></div><div id="ptBody"></div>`;
    const body = root.querySelector('#ptBody');
    root.querySelector('#newCase').onclick = () => openCaseForm();
    ({ home, class: classTab, cases: casesTab, conduct: conductTab, notices: noticesTab })[tab]();
    renderIcons(root);

    function home() {
        const count = Object.fromEntries(Object.keys(LEVELS).map((k) => [k, data.students.filter((s) => s.level === k).length]));
        const rank = Object.keys(LEVELS);
        const worse = data.students.filter((s) => s.before && s.before !== 'unknown' && s.level !== 'unknown' && rank.indexOf(s.level) < rank.indexOf(s.before));
        const need = data.students.filter((s) => ['critical', 'high'].includes(s.level));
        const now = new Date();
        const meets = data.cases.filter((c) => c.meeting && c.status === 'open' && new Date(c.meeting.at) >= now).sort((a, b) => a.meeting.at.localeCompare(b.meeting.at));
        const byTopic = Object.entries(data.topics).map(([k, label]) => ({ label, value: data.cases.filter((c) => c.topic === k).length })).filter((r) => r.value).sort((a, b) => b.value - a.value);
        body.innerHTML = `<div class="grid grid-4" style="margin-bottom:16px;">${kpi('Sinh viên', data.students.length, `${data.classes.length} lớp`, 'users', 'data-go="class"')}${kpi('Cần quan tâm', need.length, 'Mức khẩn hoặc cao', 'shield-alert', 'data-go="class"')}${kpi('Chờ bạn trả lời', waiting.length, 'Cuộc trao đổi', 'message-circle', 'data-go="cases"')}${kpi('Lịch hẹn sắp tới', meets.length, meets[0] ? whenVn(meets[0].meeting.at) : 'Chưa có', 'calendar-clock', 'data-go="cases"')}</div>
            <div class="pt-dash">
            ${card('Mức học vụ của lớp', data.students.length ? levelRows(count) : empty('Chưa có dữ liệu', 'Nhà trường nhập dữ liệu học vụ thì biểu đồ sẽ hiện.'))}
            ${card('Cần liên hệ trước', need.length ? need.slice(0, 6).map((s) => row(s)).join('') : empty('Không có sinh viên ở mức cao', 'Danh sách tự cập nhật khi Nhà trường nhập dữ liệu mới.'), need.length > 6 ? '<button class="btn btn-sm btn-soft" data-go="class">Xem hết</button>' : '')}
            ${card('Chờ bạn trả lời', waiting.length ? waiting.slice(0, 5).map((c) => `<button class="pt-row" data-open="${c.id}"><span><strong>${esc(c.studentName)}</strong><br><span class="small muted">${esc(data.topics[c.topic])}, ${whenVn(c.updatedAt)}</span></span>${icon('chevron-right')}</button>`).join('') : empty('Đã trả lời hết', 'Câu hỏi mới của sinh viên sẽ hiện ở đây.'))}
            ${card('Lịch hẹn', meets.length ? meets.slice(0, 4).map((c) => `<button class="pt-row" data-open="${c.id}"><span style="width:100%;"><strong>${esc(c.studentName)}</strong>${meetingLine(c.meeting)}</span></button>`).join('') : empty('Chưa có lịch hẹn', 'Đặt lịch trong một cuộc tư vấn.'))}
            ${card('Trao đổi theo chủ đề', byTopic.length ? barRows(byTopic) : empty('Chưa có trao đổi', 'Mở tư vấn hoặc chờ sinh viên nhắn.'))}
            ${card('Nặng hơn lần nhập trước', worse.length ? worse.slice(0, 6).map((s) => row(s, `Trước đây: ${LEVELS[s.before][0]}`)).join('') : empty('Không có thay đổi xấu', 'So với lần nhập dữ liệu trước.'))}</div>`;
        wire();
    }

    function row(s, sub = '') {
        return `<button class="pt-row" data-student="${esc(s.id)}"><span><strong>${esc(s.name)}</strong> <span class="small muted tabular">${esc(s.id)}</span><br><span class="small muted">${esc(sub || s.reasons[0] || s.className)}</span></span>${levelBadge(s.level)}</button>`;
    }

    function wire() {
        body.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => go(b.dataset.go); });
        body.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => go('cases', { id: b.dataset.open }); });
        body.querySelectorAll('[data-student]').forEach((b) => { b.onclick = () => studentSheet(data.students.find((s) => s.id === b.dataset.student)); });
        renderIcons(body);
    }

    function classTab() {
        let level = '';
        let cls = '';
        let q = '';
        body.innerHTML = `<section class="card"><div class="pt-filters"><input class="input" type="search" id="q" placeholder="Tìm tên hoặc mã sinh viên" aria-label="Tìm sinh viên">${data.classes.length > 1 ? `<select class="select" id="cls" aria-label="Lớp"><option value="">Tất cả lớp</option>${data.classes.map((c) => `<option>${esc(c)}</option>`).join('')}</select>` : ''}<select class="select" id="lv" aria-label="Mức"><option value="">Tất cả mức</option>${Object.entries(LEVELS).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join('')}</select><button class="btn btn-soft" id="csv">${icon('download')} Tải danh sách</button></div><div id="list"></div></section>`;
        const found = () => data.students.filter((s) => (!level || s.level === level) && (!cls || s.className === cls) && (!q || `${s.name} ${s.id}`.toLowerCase().includes(q)));
        const draw = () => {
            const rows = found();
            body.querySelector('#list').innerHTML = rows.length ? `<div class="table-wrap"><table class="data-table pt-table"><thead><tr><th>Mức</th><th>Sinh viên</th><th>Lớp</th><th>Tích lũy</th><th>Tín chỉ</th><th>Nợ</th><th>Lý do</th></tr></thead><tbody>${rows.map((s) => `<tr><td>${levelBadge(s.level)}</td><td><button class="pt-link" data-student="${esc(s.id)}">${esc(s.name)}</button><br><span class="xs muted tabular">${esc(s.id)}</span></td><td>${esc(s.className)}</td><td class="tabular">${s.cpa === null ? 'Chưa có' : formatVnNumber(s.cpa)}</td><td class="tabular">${s.credits}</td><td class="tabular">${s.debt}</td><td>${esc(s.reasons.slice(0, 2).join('. ') || 'Không có')}</td></tr>`).join('')}</tbody></table></div>` : empty('Không có sinh viên khớp', 'Bỏ bớt điều kiện lọc.');
            wire();
        };
        body.querySelector('#q').oninput = (e) => { q = e.target.value.trim().toLowerCase(); draw(); };
        body.querySelector('#lv').onchange = (e) => { level = e.target.value; draw(); };
        body.querySelector('#cls')?.addEventListener('change', (e) => { cls = e.target.value; draw(); });
        body.querySelector('#csv').onclick = () => downloadCsv('sinh-vien-phu-trach.csv', [['Mức', 'Mã SV', 'Họ tên', 'Lớp', 'Điểm tích lũy', 'Tín chỉ', 'Tín chỉ nợ', 'Lý do'], ...found().map((s) => [LEVELS[s.level][0], s.id, s.name, s.className, s.cpa === null ? '' : formatVnNumber(s.cpa), s.credits, s.debt, s.reasons.join(' | ')])]);
        draw();
    }

    function studentSheet(s) {
        const mine = data.cases.filter((c) => c.studentId === s.id);
        const forms = data.conduct.filter((c) => c.studentId === s.id);
        openModal({ title: s.name, html: `<div class="stack"><div class="row">${levelBadge(s.level)}<span class="muted tabular">${esc(s.id)}, lớp ${esc(s.className)}</span></div>
            <div class="pt-tiles"><div><strong class="tabular">${s.cpa === null ? 'Chưa có' : formatVnNumber(s.cpa)}</strong><span>Tích lũy hệ 4</span></div><div><strong class="tabular">${s.credits}</strong><span>Tín chỉ đạt</span></div><div><strong class="tabular">${s.debt}</strong><span>Tín chỉ nợ</span></div></div>
            ${s.reasons.length ? `<div><strong>Lý do</strong><ul class="plain-list">${s.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
            ${forms[0] ? `<p style="margin:0;">Phiếu rèn luyện ${esc(forms[0].term)}: tự chấm ${forms[0].self}, lớp chấm ${forms[0].reviewed ?? 'chưa có'}.</p>` : ''}
            ${mine.map((c) => `<button class="pt-row" data-case="${c.id}"><span><strong>${esc(data.topics[c.topic])}</strong><br><span class="small muted">${whenVn(c.updatedAt)}</span></span>${icon('chevron-right')}</button>`).join('')}
            <button class="btn btn-primary" id="talk">Mở tư vấn mới</button><p class="xs muted" style="margin:0;">Số liệu Nhà trường nhập lúc ${whenVn(s.updatedAt)}. Hãy kiểm tra lại trên QLHT trước khi kết luận.</p></div>`,
        onMount(m) {
            m.querySelectorAll('[data-case]').forEach((b) => { b.onclick = () => { closeModal(); go('cases', { id: b.dataset.case }); }; });
            m.querySelector('#talk').onclick = () => { closeModal(); openCaseForm(s.id); };
        } });
    }

    function openCaseForm(id = '') {
        openModal({ title: 'Mở tư vấn', html: `<form class="stack" id="caseForm"><div class="field"><label for="cs">Sinh viên</label><select class="select" id="cs" name="studentId">${data.students.map((s) => `<option value="${esc(s.id)}" ${s.id === id ? 'selected' : ''}>${esc(s.name)}, ${esc(s.id)}</option>`).join('')}</select></div>
            <div class="field"><label for="ct">Chủ đề</label><select class="select" id="ct" name="topic">${Object.entries(data.topics).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
            <div class="field"><label for="cx">Nội dung</label><textarea class="textarea" id="cx" name="text" rows="5" required maxlength="3000"></textarea></div>
            <label class="row"><input type="checkbox" name="private"> Chỉ là ghi chú riêng, không gửi sinh viên</label><button class="btn btn-primary">Lưu</button></form>`,
        onMount(m) {
            m.querySelector('#caseForm').onsubmit = async (e) => {
                e.preventDefault();
                const f = new FormData(e.target);
                const made = await save('cases', { studentId: f.get('studentId'), topic: f.get('topic'), text: f.get('text'), private: f.has('private') }, f.has('private') ? 'Đã lưu ghi chú riêng.' : 'Đã gửi cho sinh viên.');
                if (made) { closeModal(); go('cases', { id: made.id }); }
            };
        } });
    }

    async function save(path, payload, done, method = 'POST') {
        try { const r = await hubApi(path, { method, body: payload }); toast(done, 'success'); return r; } catch (e) { toast(e.message, 'error'); return null; }
    }

    function casesTab() {
        const list = [...data.cases].sort((a, b) => Number(waiting.includes(b)) - Number(waiting.includes(a)));
        const one = list.find((c) => c.id === params.id) || list[0];
        if (!one) { body.innerHTML = `<section class="card">${empty('Chưa có cuộc tư vấn nào', 'Bấm Mở tư vấn để bắt đầu với một sinh viên.')}</section>`; return; }
        body.innerHTML = `<div class="pt-inbox"><section class="card pt-inbox-list">${list.map((c) => `<button class="pt-row ${c.id === one.id ? 'active' : ''}" data-open="${c.id}"><span><strong>${esc(c.studentName)}</strong><br><span class="small muted">${esc(data.topics[c.topic])}, ${esc(c.className)}</span></span><span class="badge badge-${c.status === 'closed' ? 'muted' : c.waiting === 'lecturer' ? 'orange' : 'blue'}">${c.status === 'closed' ? 'Đã xong' : c.waiting === 'lecturer' ? 'Cần trả lời' : c.waiting === 'meeting' ? 'Đã hẹn' : 'Chờ SV'}</span></button>`).join('')}</section>
            <section class="card stack"><div class="row-between"><div><strong style="font-size:17px;">${esc(one.studentName)}</strong><div class="small muted">${esc(data.topics[one.topic])}, lớp ${esc(one.className)}</div></div><button class="btn btn-sm btn-outline" id="close">${one.status === 'open' ? 'Đánh dấu đã xong' : 'Mở lại'}</button></div>
            ${meetingLine(one.meeting)}${thread(one.messages, 'lecturer')}
            <form id="reply" class="stack"><textarea class="textarea" name="text" rows="3" required maxlength="3000" placeholder="Nhập nội dung" aria-label="Nội dung"></textarea><div class="row-between"><label class="row"><input type="checkbox" name="private"> Ghi chú riêng</label><button class="btn btn-primary">Gửi</button></div></form>
            <details><summary>${one.meeting ? 'Đổi lịch hẹn' : 'Hẹn gặp'}</summary><form id="meet" class="pt-filters" style="margin-top:10px;"><input class="input" type="datetime-local" name="at" required aria-label="Ngày giờ"><input class="input" name="place" required maxlength="120" placeholder="Địa điểm, ví dụ A5-201" aria-label="Địa điểm"><button class="btn btn-soft">Gửi lịch hẹn</button></form></details></section></div>`;
        const update = async (payload, done) => { if (await save(`cases/${one.id}`, payload, done)) go('cases', { id: one.id }); };
        body.querySelector('#reply').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); update({ text: f.get('text'), private: f.has('private') }, f.has('private') ? 'Đã lưu ghi chú riêng.' : 'Đã gửi.'); };
        body.querySelector('#meet').onsubmit = (e) => { e.preventDefault(); update({ meeting: Object.fromEntries(new FormData(e.target)) }, 'Đã gửi lịch hẹn.'); };
        body.querySelector('#close').onclick = () => update({ status: one.status === 'open' ? 'closed' : 'open' }, one.status === 'open' ? 'Đã đánh dấu xong.' : 'Đã mở lại.');
        wire();
    }

    function conductTab() {
        body.innerHTML = `<section class="card">${data.conduct.length ? `<div class="table-wrap"><table class="data-table pt-table"><thead><tr><th>Sinh viên</th><th>Lớp</th><th>Học kỳ</th><th>Tự chấm</th><th>Lớp chấm</th><th>Người chấm</th></tr></thead><tbody>${data.conduct.map((c) => `<tr><td><strong>${esc(c.name)}</strong><br><span class="xs muted tabular">${esc(c.studentId)}</span></td><td>${esc(c.className)}</td><td>${esc(c.term)}</td><td class="tabular">${c.self}</td><td class="tabular">${c.reviewed ?? 'Chưa chấm'}</td><td>${esc(c.reviewer)}</td></tr>`).join('')}</tbody></table></div><p class="small muted">Tên và lớp do người gửi phiếu tự khai nếu họ chưa đăng nhập. Đối chiếu danh sách lớp trước khi chốt điểm.</p>` : empty('Chưa có phiếu nào', 'Phiếu sinh viên gửi cho lớp trưởng sẽ hiện ở đây.')}</section>`;
    }

    function noticesTab() {
        body.innerHTML = `<div class="pt-split"><section class="card">${data.notices.map((n) => `<article class="pt-notice"><div class="row-between"><strong>${esc(n.title)}</strong>${n.mine ? `<button class="btn btn-sm btn-outline" data-del="${n.id}">Xóa</button>` : ''}</div>${n.text ? `<p>${esc(n.text)}</p>` : ''}<span class="xs muted">${n.className ? `Lớp ${esc(n.className)}` : 'Toàn trường'}, ${esc(n.by)}, ${whenVn(n.createdAt)}</span></article>`).join('') || empty('Chưa có thông báo', 'Thông báo đăng ở đây sẽ hiện trên trang chính của sinh viên trong lớp.')}</section>
            <form class="card stack" id="note"><strong>Đăng thông báo</strong><div class="field"><label for="nc">Lớp</label><select class="select" id="nc" name="className">${data.classes.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div><div class="field"><label for="nt">Tiêu đề</label><input class="input" id="nt" name="title" required maxlength="140"></div><div class="field"><label for="nx">Nội dung</label><textarea class="textarea" id="nx" name="text" rows="4" maxlength="3000"></textarea></div><button class="btn btn-primary" ${data.classes.length ? '' : 'disabled'}>Đăng</button></form></div>`;
        body.querySelector('#note').onsubmit = async (e) => { e.preventDefault(); if (await save('notices', Object.fromEntries(new FormData(e.target)), 'Đã đăng.')) go('notices'); };
        body.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { if (await save(`notices/${b.dataset.del}`, undefined, 'Đã xóa.', 'DELETE')) go('notices'); }; });
    }
}
