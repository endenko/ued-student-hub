/** Cổng Giảng viên: tổng quan lớp, danh sách sinh viên, trao đổi và lịch hẹn, phiếu rèn luyện, thông báo. */
import { formatVnNumber } from '../calc-engine.js';
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { downloadCsv, scoreInput } from './conduct.js';
import { bulkForm, lateTasks, planBlock, printCase, slotsTab, templateField, wirePlan, wireTemplates } from './advising.js';
import { hubApi } from './data.js';
import { bandOf, DISCIPLINES, RUBRICS, rubricItems, scoreForm } from './drl-rubric.js';
import { eventsTab } from './events-admin.js';
import { reportTab } from './advisor-report.js';
import { surveysTab } from './surveys-admin.js';
import { thesesTab } from './theses-admin.js';
import { barRows, card, empty, errorCard, kpi, LEVELS, levelBadge, levelRows, meetingLine, meetingLive, noticeLine, SHEET, sheetBadge, thread, untilField, whenVn } from './portal-ui.js';
import { rollTab } from './rollcall.js';
import { getSession } from './session.js';

const TABS = [['home', 'Tổng quan'], ['class', 'Sinh viên'], ['cases', 'Tư vấn'], ['theses', 'Khóa luận'], ['slots', 'Giờ tiếp'], ['rollcall', 'Điểm danh'], ['events', 'Hoạt động'], ['conduct', 'Rèn luyện'], ['notices', 'Thông báo'], ['surveys', 'Khảo sát'], ['report', 'Báo cáo']];

export async function renderAdvisor(root, navigate, params = {}) {
    const session = getSession();
    if (session?.account.role !== 'lecturer') { navigate('login', { role: 'lecturer' }); return; }
    const tab = TABS.some(([k]) => k === params.tab) ? params.tab : 'home';
    root.innerHTML = '<div class="card" role="status">Đang tải dữ liệu lớp…</div>';
    let data;
    try {
        const [cls, cases, notices, topics] = await Promise.all([hubApi('class'), hubApi('cases'), hubApi('notices'), hubApi('theses').catch(() => ({ theses: [] }))]);
        data = { ...cls, ...cases, ...notices, ...topics };
    } catch (e) { errorCard(root, e); return; }
    const go = (t, more = {}) => navigate('advisor', { tab: t, ...more });
    const cutoff = Date.now() - data.contactDays * 864e5;
    const contacted = (s) => Boolean(s.contactedAt) && Date.parse(s.contactedAt) > cutoff;
    const waiting = data.cases.filter((c) => c.status === 'open' && c.waiting === 'lecturer');
    root.innerHTML = `<div class="pt-head"><div><h1>${{ home: `Chào ${esc(session.account.name)}`, class: 'Sinh viên của tôi', cases: 'Tư vấn và hỗ trợ', theses: 'Khóa luận, đề tài', slots: 'Giờ tiếp sinh viên', rollcall: 'Điểm danh sinh hoạt lớp', events: 'Hoạt động của lớp', conduct: 'Phiếu rèn luyện', notices: 'Thông báo cho lớp', surveys: 'Khảo sát lớp', report: 'Báo cáo cố vấn học tập' }[tab]}</h1><p class="muted">${tab === 'theses' ? 'Sinh viên lớp nào cũng gửi được đề tài cho thầy cô' : data.classes.length ? `Phụ trách ${data.classes.map(esc).join(', ')}` : 'Bạn chưa được phân lớp. Hãy nhờ quản trị Nhà trường phân lớp.'}</p></div>
        <div class="row pt-acts ${tab === 'home' ? '' : 'pt-acts-tab'}"><button class="btn btn-soft" data-head="theses">${icon('book-marked')} Khóa luận</button><button class="btn btn-soft" data-head="surveys">${icon('clipboard-list')} Khảo sát</button><button class="btn btn-soft" data-head="report">${icon('file-text')} Báo cáo</button><button class="btn btn-primary" id="newCase" ${data.students.length ? '' : 'disabled'}>${icon('message-square-plus')} Mở tư vấn</button></div></div><div id="ptBody"></div>`;
    const body = root.querySelector('#ptBody');
    root.querySelectorAll('[data-head]').forEach((b) => { b.onclick = () => go(b.dataset.head); });
    root.querySelector('#newCase').onclick = () => openCaseForm();
    ({ home, class: classTab, cases: casesTab, theses: () => thesesTab(body, go, params).catch((e) => errorCard(body, e)), slots: () => slotsTab(body, go), rollcall: () => rollTab(body, go, data, params), events: () => eventsTab(body, go, { classes: data.classes, params }).catch((e) => errorCard(body, e)), conduct: conductTab, notices: noticesTab, surveys: () => surveysTab(body, go, { classes: data.classes, params }).catch((e) => errorCard(body, e)), report: () => reportTab(body, go, data, session.account.name).catch((e) => errorCard(body, e)) })[tab]();
    renderIcons(root);

    function home() {
        const count = Object.fromEntries(Object.keys(LEVELS).map((k) => [k, data.students.filter((s) => s.level === k).length]));
        const rank = Object.keys(LEVELS);
        const worse = data.students.filter((s) => s.before && s.before !== 'unknown' && s.level !== 'unknown' && rank.indexOf(s.level) < rank.indexOf(s.before));
        const need = data.students.filter((s) => ['critical', 'high'].includes(s.level));
        const untouched = need.filter((s) => !contacted(s));
        const tasks = lateTasks(data.cases);
        const forMe = data.notices.filter((n) => n.to || n.forLecturers);
        const now = new Date();
        const meets = data.cases.filter((c) => meetingLive(c.meeting) && c.status === 'open' && new Date(c.meeting.at) >= now).sort((a, b) => a.meeting.at.localeCompare(b.meeting.at));
        const asks = data.theses.filter((t) => t.status === 'sent');
        const sheets = data.conduct.filter((c) => c.status === 'reviewed').length;
        const byTopic = Object.entries(data.topics).map(([k, label]) => ({ label, value: data.cases.filter((c) => c.topic === k).length })).filter((r) => r.value).sort((a, b) => b.value - a.value);
        body.innerHTML = `${forMe.slice(0, 2).map((n) => `<div class="warn-strip" style="margin-bottom:12px;">${icon('bell')}<span><strong>${esc(n.title)}.</strong> ${esc(n.text)} <span class="small">${esc(n.by)}, ${whenVn(n.createdAt)}</span></span></div>`).join('')}<div class="grid grid-4 kpi-pair" style="margin-bottom:16px;">${kpi('Sinh viên', data.students.length, `${data.classes.length} lớp`, 'users', 'data-go="class"')}${kpi('Cần quan tâm', need.length, need.length ? (untouched.length ? `${untouched.length} người chưa liên hệ` : 'Đã liên hệ hết') : 'Mức khẩn hoặc cao', 'shield-alert', 'data-go="class"')}${kpi('Chờ bạn trả lời', waiting.length, 'Cuộc trao đổi', 'message-circle', 'data-go="cases"')}${kpi('Lịch hẹn sắp tới', meets.length, meets[0] ? whenVn(meets[0].meeting.at) : 'Chưa có', 'calendar-clock', 'data-go="cases"')}</div>
            <div class="pt-dash">
            ${card('Mức học vụ của lớp', data.students.length ? levelRows(count) : empty('Chưa có dữ liệu', 'Nhà trường nhập dữ liệu học vụ thì biểu đồ sẽ hiện.'))}
            ${card('Cần liên hệ trước', untouched.length ? untouched.slice(0, 6).map((s) => row(s)).join('') : need.length ? empty('Đã liên hệ hết', `Mọi sinh viên mức khẩn và cao đều được nhắn hoặc gặp trong ${data.contactDays} ngày qua.`) : empty('Không có sinh viên ở mức cao', 'Danh sách tự cập nhật khi Nhà trường nhập dữ liệu mới.'), untouched.length ? `<button class="btn btn-sm btn-soft" id="msgAll">Nhắn ${untouched.length} người</button>` : '')}
            ${tasks.length ? card('Việc sinh viên quá hạn', tasks.slice(0, 6).map((t) => `<button class="pt-row" data-open="${t.caseId}"><span><strong>${esc(t.name)}</strong><br><span class="small muted">${esc(t.text)}, hạn ${t.due.split('-').reverse().join('/')}</span></span>${icon('chevron-right')}</button>`).join('')) : ''}
            ${card('Chờ bạn trả lời', waiting.length ? waiting.slice(0, 5).map((c) => `<button class="pt-row" data-open="${c.id}"><span><strong>${esc(c.studentName)}</strong><br><span class="small muted">${esc(data.topics[c.topic])}, ${whenVn(c.updatedAt)}</span></span>${icon('chevron-right')}</button>`).join('') : empty('Đã trả lời hết', 'Câu hỏi mới của sinh viên sẽ hiện ở đây.'))}
            ${asks.length ? card('Đề tài chờ trả lời', asks.slice(0, 5).map((t) => `<button class="pt-row" data-thesis="${t.id}"><span><strong>${esc(t.studentName)}</strong><br><span class="small muted">${esc(t.title)}</span></span>${icon('chevron-right')}</button>`).join('')) : ''}
            ${card('Lịch hẹn', meets.length ? meets.slice(0, 4).map((c) => `<button class="pt-row" data-open="${c.id}"><span style="width:100%;"><strong>${esc(c.studentName)}</strong>${meetingLine(c.meeting)}</span></button>`).join('') : empty('Chưa có lịch hẹn', 'Đặt lịch trong một cuộc tư vấn.'))}
            ${card('Phiếu rèn luyện chờ duyệt', sheets ? `<button class="pt-row" data-go="conduct"><span><strong>${sheets} phiếu lớp đã chấm xong</strong><br><span class="small muted">Duyệt để chốt điểm cho sinh viên</span></span>${icon('chevron-right')}</button>` : empty('Không có phiếu chờ', 'Phiếu lớp chấm xong sẽ hiện ở đây.'))}
            ${card('Trao đổi theo chủ đề', byTopic.length ? barRows(byTopic) : empty('Chưa có trao đổi', 'Mở tư vấn hoặc chờ sinh viên nhắn.'))}
            ${card('Nặng hơn lần nhập trước', worse.length ? worse.slice(0, 6).map((s) => row(s, `Trước đây: ${LEVELS[s.before][0]}`)).join('') : empty('Không có thay đổi xấu', 'So với lần nhập dữ liệu trước.'))}</div>`;
        body.querySelector('#msgAll')?.addEventListener('click', () => sendMany(untouched));
        wire();
    }

    function row(s, sub = '') {
        return `<button class="pt-row" data-student="${esc(s.id)}"><span><strong>${esc(s.name)}</strong> <span class="small muted tabular">${esc(s.id)}</span><br><span class="small muted">${esc(sub || s.reasons[0] || s.className)}</span></span>${levelBadge(s.level)}</button>`;
    }

    function wire() {
        body.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => go(b.dataset.go); });
        body.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => go('cases', { id: b.dataset.open }); });
        body.querySelectorAll('[data-thesis]').forEach((b) => { b.onclick = () => go('theses', { id: b.dataset.thesis }); });
        body.querySelectorAll('[data-student]').forEach((b) => { b.onclick = () => studentSheet(data.students.find((s) => s.id === b.dataset.student)); });
        renderIcons(body);
    }

    function classTab() {
        let level = '';
        let cls = '';
        let q = '';
        let fresh = false;
        const picked = new Set();
        body.innerHTML = `<section class="card"><div class="pt-filters"><input class="input" type="search" id="q" placeholder="Tìm tên hoặc mã sinh viên" aria-label="Tìm sinh viên">${data.classes.length > 1 ? `<select class="select" id="cls" aria-label="Lớp"><option value="">Tất cả lớp</option>${data.classes.map((c) => `<option>${esc(c)}</option>`).join('')}</select>` : ''}<select class="select" id="lv" aria-label="Mức"><option value="">Tất cả mức</option>${Object.entries(LEVELS).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join('')}</select><label class="row"><input type="checkbox" id="fresh"> Chưa liên hệ ${data.contactDays} ngày</label><button class="btn btn-soft" id="csv">${icon('download')} Tải danh sách</button><button class="btn btn-primary" id="many" disabled>${icon('send')} <span>Nhắn người đã chọn</span></button></div><div id="list"></div></section>`;
        const found = () => data.students.filter((s) => (!level || s.level === level) && (!cls || s.className === cls) && (!fresh || !contacted(s)) && (!q || `${s.name} ${s.id}`.toLowerCase().includes(q)));
        const draw = () => {
            const rows = found();
            body.querySelector('#list').innerHTML = rows.length ? `<div class="table-wrap"><table class="data-table pt-table"><thead><tr><th><input type="checkbox" id="all" aria-label="Chọn tất cả sinh viên đang hiện"></th><th>Mức</th><th>Sinh viên</th><th>Lớp</th><th>Tích lũy</th><th>Tín chỉ</th><th>Nợ</th><th>Liên hệ gần nhất</th><th>Lý do</th></tr></thead><tbody>${rows.map((s) => `<tr><td><input type="checkbox" data-pick="${esc(s.id)}" ${picked.has(s.id) ? 'checked' : ''} aria-label="Chọn ${esc(s.name)}"></td><td>${levelBadge(s.level)}</td><td><button class="pt-link" data-student="${esc(s.id)}">${esc(s.name)}</button><br><span class="xs muted tabular">${esc(s.id)}</span></td><td>${esc(s.className)}</td><td class="tabular">${s.cpa === null ? 'Chưa có' : formatVnNumber(s.cpa)}</td><td class="tabular">${s.credits}</td><td class="tabular">${s.debt}</td><td class="tabular">${s.contactedAt ? whenVn(s.contactedAt) : 'Chưa có'}</td><td>${esc(s.reasons.slice(0, 2).join('. ') || 'Không có')}</td></tr>`).join('')}</tbody></table></div>` : empty('Không có sinh viên khớp', 'Bỏ bớt điều kiện lọc.');
            const mark = () => { const b = body.querySelector('#many'); b.disabled = !picked.size; b.querySelector('span').textContent = picked.size ? `Nhắn ${picked.size} người đã chọn` : 'Nhắn người đã chọn'; };
            body.querySelectorAll('[data-pick]').forEach((c) => { c.onchange = () => { picked[c.checked ? 'add' : 'delete'](c.dataset.pick); mark(); }; });
            const all = body.querySelector('#all');
            if (all) { all.checked = rows.every((s) => picked.has(s.id)); all.onchange = () => { rows.forEach((s) => picked[all.checked ? 'add' : 'delete'](s.id)); draw(); }; }
            mark();
            wire();
        };
        body.querySelector('#fresh').onchange = (e) => { fresh = e.target.checked; draw(); };
        body.querySelector('#many').onclick = () => sendMany(data.students.filter((s) => picked.has(s.id)));
        body.querySelector('#q').oninput = (e) => { q = e.target.value.trim().toLowerCase(); draw(); };
        body.querySelector('#lv').onchange = (e) => { level = e.target.value; draw(); };
        body.querySelector('#cls')?.addEventListener('change', (e) => { cls = e.target.value; draw(); });
        body.querySelector('#csv').onclick = () => downloadCsv('sinh-vien-phu-trach.csv', [['Mức', 'Mã SV', 'Họ tên', 'Lớp', 'Điểm tích lũy', 'Tín chỉ', 'Tín chỉ nợ', 'Liên hệ gần nhất', 'Lý do'], ...found().map((s) => [LEVELS[s.level][0], s.id, s.name, s.className, s.cpa === null ? '' : formatVnNumber(s.cpa), s.credits, s.debt, s.contactedAt ? whenVn(s.contactedAt) : '', s.reasons.join(' | ')])]);
        draw();
    }

    const sendMany = (list) => bulkForm(list, data.topics, () => go('cases'));

    function studentSheet(s) {
        const mine = data.cases.filter((c) => c.studentId === s.id);
        const forms = data.conduct.filter((c) => c.studentId === s.id);
        openModal({ title: s.name, html: `<div class="stack"><div class="row">${levelBadge(s.level)}<span class="muted tabular">${esc(s.id)}, lớp ${esc(s.className)}</span></div>
            <div class="pt-tiles"><div><strong class="tabular">${s.cpa === null ? 'Chưa có' : formatVnNumber(s.cpa)}</strong><span>Tích lũy hệ 4</span></div><div><strong class="tabular">${s.credits}</strong><span>Tín chỉ đạt</span></div><div><strong class="tabular">${s.debt}</strong><span>Tín chỉ nợ</span></div></div>
            ${s.reasons.length ? `<div><strong>Lý do</strong><ul class="plain-list">${s.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
            ${forms[0] ? `<p style="margin:0;">Phiếu rèn luyện ${esc(forms[0].term)}: tự chấm ${forms[0].self}, lớp chấm ${forms[0].reviewed ?? 'chưa có'}, kết quả ${forms[0].final ?? 'chưa duyệt'}.</p>` : ''}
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
            ${templateField()}<div class="field"><label for="cx">Nội dung</label><textarea class="textarea" id="cx" name="text" rows="5" required maxlength="3000"></textarea></div>
            <label class="row"><input type="checkbox" name="private"> Chỉ là ghi chú riêng, không gửi sinh viên</label><button class="btn btn-primary">Lưu</button></form>`,
        onMount(m) {
            wireTemplates(m, () => data.students.find((s) => s.id === m.querySelector('#cs').value));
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
            <section class="card stack"><div class="row-between"><div><strong style="font-size:17px;">${esc(one.studentName)}</strong><div class="small muted">${esc(data.topics[one.topic])}, lớp ${esc(one.className)}</div></div><span class="row"><button class="btn btn-sm btn-outline" id="print">${icon('printer')} In biên bản</button><button class="btn btn-sm btn-outline" id="close">${one.status === 'open' ? 'Đánh dấu đã xong' : 'Mở lại'}</button></span></div>
            ${meetingLine(one.meeting)}${one.status === 'open' && meetingLive(one.meeting) ? (one.meetingPassed || new Date(one.meeting.at) < new Date() ? '<div class="row"><span class="small">Đã qua giờ hẹn, kết quả thế nào?</span><button class="btn btn-sm btn-primary" data-end="done">Đã gặp</button><button class="btn btn-sm btn-outline" data-end="missed">Sinh viên không đến</button></div>' : '<div class="row"><button class="btn btn-sm btn-outline" data-end="cancelled">Hủy lịch hẹn</button></div>') : ''}${planBlock(one, true)}${thread(one.messages, 'lecturer')}
            <form id="reply" class="stack"><textarea class="textarea" name="text" rows="3" required maxlength="3000" placeholder="Nhập nội dung" aria-label="Nội dung"></textarea><div class="row-between"><label class="row"><input type="checkbox" name="private"> Ghi chú riêng</label><button class="btn btn-primary">Gửi</button></div></form>
            <details><summary>${meetingLive(one.meeting) ? 'Đổi lịch hẹn' : 'Hẹn gặp'}</summary><form id="meet" class="pt-filters" style="margin-top:10px;"><input class="input" type="datetime-local" name="at" required aria-label="Ngày giờ"><input class="input" name="place" required maxlength="120" placeholder="Địa điểm, ví dụ A5-201" aria-label="Địa điểm"><button class="btn btn-soft">Gửi lịch hẹn</button></form></details></section></div>`;
        const update = async (payload, done) => { if (await save(`cases/${one.id}`, payload, done)) go('cases', { id: one.id }); };
        body.querySelector('#reply').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); update({ text: f.get('text'), private: f.has('private') }, f.has('private') ? 'Đã lưu ghi chú riêng.' : 'Đã gửi.'); };
        body.querySelector('#meet').onsubmit = (e) => { e.preventDefault(); update({ meeting: Object.fromEntries(new FormData(e.target)) }, 'Đã gửi lịch hẹn.'); };
        body.querySelectorAll('[data-end]').forEach((b) => { b.onclick = () => update({ meeting: b.dataset.end }, { done: 'Đã ghi là đã gặp.', missed: 'Đã ghi là sinh viên không đến.', cancelled: 'Đã hủy lịch hẹn.' }[b.dataset.end]); });
        wirePlan(body, () => go('cases', { id: one.id }));
        body.querySelector('#print').onclick = () => printCase(one, data.topics[one.topic], data.students.find((s) => s.id === one.studentId), session.account.name);
        body.querySelector('#close').onclick = () => update({ status: one.status === 'open' ? 'closed' : 'open' }, one.status === 'open' ? 'Đã đánh dấu xong.' : 'Đã mở lại.');
        wire();
    }

    function conductTab() {
        const terms = [...new Set(data.conduct.map((c) => c.term))];
        const term = terms.includes(params.term) ? params.term : terms[0];
        const rows = data.conduct.filter((c) => c.term === term);
        const ready = rows.filter((c) => c.status === 'reviewed' && c.verified);
        const sent = new Set(rows.map((c) => c.studentId));
        const missing = data.students.filter((s) => !sent.has(s.id)).sort((a, b) => a.className.localeCompare(b.className) || a.name.localeCompare(b.name, 'vi'));
        if (!rows.length) { body.innerHTML = `<section class="card">${empty('Chưa có phiếu nào', 'Phiếu sinh viên gửi cho lớp trưởng sẽ hiện ở đây.')}</section>`; return; }
        const n = (s) => rows.filter((c) => c.status === s).length;
        body.innerHTML = `<section class="card stack"><div class="pt-filters"><select class="select" id="term" aria-label="Học kỳ">${terms.map((t) => `<option ${t === term ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select><button class="btn btn-primary" id="bulk" ${ready.length ? '' : 'disabled'}>${icon('check-check')} ${ready.length ? `Duyệt ${ready.length} phiếu theo điểm lớp` : 'Không có phiếu chờ duyệt'}</button><button class="btn btn-soft" id="csv">${icon('download')} Tải bảng</button></div>
            <p class="small muted" style="margin:0;">${n('approved')} phiếu đã duyệt, ${n('reviewed')} chờ bạn duyệt, ${n('sent') + n('returned')} đang ở lớp, ${missing.length} sinh viên chưa gửi.</p>
            <div class="table-wrap"><table class="data-table pt-table"><thead><tr><th>Sinh viên</th><th>Lớp</th><th>Tự chấm</th><th>Lớp chấm</th><th>Kết quả</th><th>Trạng thái</th><th></th></tr></thead><tbody>${rows.map((c) => `<tr><td><strong>${esc(c.name)}</strong><br><span class="xs muted tabular">${esc(c.studentId)}</span></td><td>${esc(c.className)}</td><td class="tabular">${c.self}</td><td class="tabular">${c.reviewed ?? 'Chưa chấm'}</td><td class="tabular">${c.final === null ? 'Chưa có' : `<strong>${c.final}</strong>, ${bandOf(c.rubric, c.final, c.discipline)}`}</td><td>${sheetBadge(c)}</td><td><button class="btn btn-sm btn-soft" data-sheet="${c.id}">${c.status === 'approved' ? 'Xem' : 'Mở phiếu'}</button></td></tr>`).join('')}</tbody></table></div>
            ${missing.length ? `<details><summary>${missing.length} sinh viên chưa gửi phiếu</summary><ul class="plain-list" style="margin-top:8px;">${missing.map((s) => `<li>${esc(s.name)}, ${esc(s.id)}, lớp ${esc(s.className)}</li>`).join('')}</ul></details>` : ''}
            ${rows.some((c) => !c.verified) ? '<p class="small muted" style="margin:0;">Phiếu ghi "Tự khai" được gửi khi chưa đăng nhập, nên tên và mã sinh viên chưa chắc đúng. Nút duyệt nhiều phiếu bỏ qua các phiếu này, bạn mở từng phiếu để đối chiếu.</p>' : ''}</section>`;
        body.querySelector('#term').onchange = (e) => go('conduct', { term: e.target.value });
        body.querySelectorAll('[data-sheet]').forEach((b) => { b.onclick = () => openSheet(b.dataset.sheet, term); });
        body.querySelector('#bulk').onclick = async () => {
            if (!await confirmDialog(`Duyệt ${ready.length} phiếu?`, 'Kết quả lấy đúng điểm lớp đã chấm. Duyệt xong thì sinh viên và lớp trưởng không sửa được nữa.', 'Duyệt')) return;
            try {
                let done = 0;
                const failed = [];
                for (let i = 0; i < ready.length; i += 200) {
                    const r = await hubApi('class/conduct', { method: 'POST', body: { ids: ready.slice(i, i + 200).map((c) => c.id) } });
                    done += r.approved; failed.push(...r.failed);
                }
                toast(`Đã duyệt ${done} phiếu.${failed.length ? ` Còn ${failed.length} phiếu chưa duyệt được: ${failed[0]}` : ''}`, failed.length ? 'warning' : 'success', 7000);
            } catch (e) { toast(e.message, 'error'); }
            go('conduct', { term });
        };
        body.querySelector('#csv').onclick = () => downloadCsv('diem-ren-luyen.csv', sheetTable(rows));
    }

    async function openSheet(id, term) {
        let d;
        try { d = await hubApi(`class/conduct/${id}`); } catch (e) { toast(e.message, 'error'); return; }
        const locked = d.status === 'approved';
        const start = d.final?.scores || d.review?.scores || d.student;
        const done = () => { closeModal(); go('conduct', { term }); };
        openModal({ title: `${d.name}, ${d.term}`, wide: true, html: `<form class="stack" id="sheet"><div class="row">${sheetBadge(d)}<span class="muted tabular">${esc(d.studentId)}, lớp ${esc(d.className)}</span></div>
            ${d.returned ? `<div class="warn-strip">${esc(d.returned.by)} trả lại lúc ${whenVn(d.returned.at)}: ${esc(d.returned.note)}</div>` : ''}
            ${d.review ? `<p style="margin:0;">${esc(d.review.reviewer)} chấm lúc ${whenVn(d.review.at)}.${d.review.note ? ` Ghi chú: ${esc(d.review.note)}` : ''}</p>` : '<div class="warn-strip">Lớp chưa chấm phiếu này. Cột kết quả đang lấy điểm sinh viên tự chấm.</div>'}
            <p class="small muted" style="margin:0;">Minh chứng sinh viên khai: ${d.evidence.length ? d.evidence.map(esc).join(', ') : 'không có'}.</p>
            ${d.events.length ? `<div class="ok-strip">${icon('badge-check')}<span><strong>Hệ thống ghi nhận đã tham gia ${d.events.length} hoạt động trong học kỳ:</strong> ${d.events.map((x) => esc(x.title)).join(', ')}.</span></div>` : ''}
            <div class="table-wrap"><table class="data-table pt-table pt-sheet"><thead><tr><th>Nội dung</th><th>Tối đa</th><th>Tự chấm</th><th>Lớp</th><th>Kết quả</th></tr></thead><tbody>${RUBRICS[d.rubric].groups.map((g) => `<tr><th colspan="5">${esc(g.title)}</th></tr>${g.items.map((it) => `<tr><td>${esc(it.label)}</td><td class="tabular">${it.max}</td><td class="tabular">${d.student[it.id]}</td><td class="tabular ${d.review && d.review.scores[it.id] !== d.student[it.id] ? 'differs' : ''}">${d.review ? d.review.scores[it.id] : ''}</td><td>${scoreInput(it, it.id, start[it.id], d.rubric, locked)}</td></tr>`).join('')}`).join('')}</tbody></table></div>
            <div class="form-grid"><div class="field"><label for="sd">Kỷ luật trong học kỳ</label><select class="select" id="sd" name="discipline" ${locked ? 'disabled' : ''}>${DISCIPLINES.map((x, i) => `<option value="${i}" ${i === (d.final?.discipline ?? d.discipline) ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
            <div class="field"><label for="sn">${locked ? 'Lý do mở lại' : 'Ghi chú, bắt buộc khi trả lại'}</label><input class="input" id="sn" name="note" maxlength="300" value=""></div></div>
            ${locked ? `<p class="small muted" style="margin:0;">${esc(d.final.by)} duyệt lúc ${whenVn(d.final.at)}.${d.final.note ? ` ${esc(d.final.note)}` : ''}</p>` : ''}
            <div class="row-between"><strong id="st" aria-live="polite"></strong><span class="row">${locked ? '<button type="button" class="btn btn-outline" data-do="reopen">Mở lại phiếu</button>' : `<button type="button" class="btn btn-outline" data-do="return" ${d.review ? '' : 'hidden'}>Trả lại lớp</button><button class="btn btn-primary">Duyệt</button>`}</span></div></form>`,
        onMount(m) {
            const f = m.querySelector('#sheet');
            const read = () => Object.fromEntries(rubricItems(d.rubric).map((it) => [it.id, Number(f.elements[it.id].value) || 0]));
            const calc = () => { const s = scoreForm(d.rubric, read(), Number(f.elements.discipline.value)); m.querySelector('#st').textContent = `Kết quả ${s.total}/100, ${s.band}`; };
            const act = async (action, text) => { if (await save(`class/conduct/${id}`, { action, note: f.elements.note.value, scores: read(), discipline: Number(f.elements.discipline.value) }, text)) done(); };
            f.oninput = calc;
            calc();
            f.onsubmit = (e) => { e.preventDefault(); act('approve', 'Đã duyệt phiếu.'); };
            m.querySelectorAll('[data-do]').forEach((b) => { b.onclick = () => {
                if (!f.elements.note.value.trim()) { toast('Hãy ghi lý do trước.', 'warning'); f.elements.note.focus(); return; }
                act(b.dataset.do, b.dataset.do === 'return' ? 'Đã trả lại cho lớp.' : 'Đã mở lại phiếu.');
            }; });
        } });
    }

    function noticesTab() {
        body.innerHTML = `<div class="pt-split"><section class="card">${data.notices.map((n) => noticeLine(n, n.mine)).join('') || empty('Chưa có thông báo', 'Thông báo đăng ở đây sẽ hiện trên trang chính của sinh viên trong lớp.')}</section>
            <form class="card stack" id="note"><strong>Đăng thông báo</strong><div class="field"><label for="nc">Lớp</label><select class="select" id="nc" name="className">${data.classes.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div><div class="field"><label for="nt">Tiêu đề</label><input class="input" id="nt" name="title" required maxlength="140"></div><div class="field"><label for="nx">Nội dung</label><textarea class="textarea" id="nx" name="text" rows="4" maxlength="3000"></textarea></div>${untilField()}<button class="btn btn-primary" ${data.classes.length ? '' : 'disabled'}>Đăng</button></form></div>`;
        body.querySelector('#note').onsubmit = async (e) => { e.preventDefault(); if (await save('notices', Object.fromEntries(new FormData(e.target)), 'Đã đăng.')) go('notices'); };
        body.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { if (await save(`notices/${b.dataset.del}`, undefined, 'Đã xóa.', 'DELETE')) go('notices'); }; });
    }
}

/** Bảng điểm rèn luyện để mở bằng Excel, dùng chung cho giảng viên và phòng Công tác sinh viên. */
export function sheetTable(rows) {
    return [['Mã SV', 'Họ tên', 'Lớp', 'Khoa', 'Học kỳ', 'Tự chấm', 'Lớp chấm', 'Kết quả', 'Xếp loại', 'Kỷ luật', 'Trạng thái', 'Người duyệt', 'Danh tính'], ...rows.map((c) => [c.studentId, c.name, c.className, c.faculty, c.term, c.self, c.reviewed ?? '', c.final ?? '', c.final === null ? '' : bandOf(c.rubric, c.final, c.discipline), DISCIPLINES[c.discipline], SHEET[c.status][0], c.approver, c.verified ? 'Đã đăng nhập' : 'Tự khai'])];
}
