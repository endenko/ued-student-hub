/** Ghi nhanh: gõ hoặc dán một câu, soát lại rồi lưu thành hạn nộp, lịch thi hay khoản chi. */
import { deleteItem, getAll, getCurrentSemester, putItem, uid } from '../db.js';
import { esc, icon, renderIcons, toast } from '../ui.js';
import { localIso, vnDate } from './agenda.js';
import { semesterCourses } from './courses.js';
import { CATS, parseMoney, vnd } from './money.js';
import { isPast, parseMany } from './quick-parse.js';
import { REPEATS, repeatPicker } from './tasks.js';

const KINDS = { task: ['Việc cần làm', 'list-checks'], exam: ['Lịch thi', 'file-clock'], money: ['Khoản chi', 'wallet'] };
const TRY = ['Nộp tiểu luận thứ 6 tuần sau lúc 17h', 'Thi Triết học 12/1 7h30 phòng A5-201', 'Họp nhóm tối mai 19h đến 21h', 'Đọc giáo trình mỗi chủ nhật', 'Cơm trưa 35k'];
const field = (label, html) => `<div class="field"><label>${label}</label>${html}</div>`;
const input = (key, value, more = '') => `<input class="input" data-f="${key}" value="${esc(value || '')}" ${more}>`;

function cardHtml(x, i, many, courses) {
    const body = x.kind === 'money' ? `${field('Số tiền', input('money', vnd(x.amount || 0).replace(' đ', ''), 'inputmode="text"'))}
            ${field('Khoản', `<select class="select" data-f="cat">${Object.entries(CATS).map(([k, [n]]) => `<option value="${k}" ${!x.income && x.cat === k ? 'selected' : ''}>${n}</option>`).join('')}<option value="in" ${x.income ? 'selected' : ''}>Tiền nhận được</option></select>`)}
            ${field('Ngày', input('date', x.date, `type="date" max="${localIso()}"`))}`
        : `${field(x.kind === 'exam' ? 'Ngày thi' : 'Ngày', input('date', x.date, 'type="date"'))}${field(x.kind === 'exam' ? 'Giờ bắt đầu' : 'Giờ', input('time', x.time, 'type="time"'))}
            ${x.kind === 'exam' ? field('Phòng thi', input('room', x.room, 'maxlength="30"')) : `${field('Môn', `<select class="select" data-f="course"><option value="">Không gắn môn</option>${courses.map((c) => `<option ${c.name === x.course ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`)}${field('Lặp lại', repeatPicker(x.repeat, 'data-f="repeat"'))}`}`;
    const warn = x.kind === 'money' ? '' : !x.date ? (x.kind === 'exam' ? 'Chưa thấy ngày thi trong câu. Bạn chọn ngày giúp app.' : 'Không thấy ngày trong câu. Để trống thì việc này không có hạn và không được nhắc.') : isPast(x.date) ? `${vnDate(x.date)} đã qua. Bạn xem lại ngày.` : '';
    return `<article class="card qk-card" data-i="${i}"><div class="qk-kinds" role="group" aria-label="Loại">${Object.entries(KINDS).map(([k, [n, ic]]) => `<button type="button" class="chip ${x.kind === k ? 'active' : ''}" data-kind="${k}" aria-pressed="${x.kind === k}">${icon(ic)} ${n}</button>`).join('')}
            ${many ? `<button type="button" class="btn btn-icon btn-sm btn-outline" data-skip="${i}" aria-label="Bỏ mục này">${icon('x')}</button>` : ''}</div>
        ${field(x.kind === 'exam' ? 'Môn thi' : x.kind === 'money' ? 'Ghi chú' : 'Việc', input('title', x.title, 'maxlength="120"'))}
        <div class="form-grid qk-grid">${body}</div>
        <p class="small qk-when">${warn ? `${icon('alert-triangle')} ${esc(warn)}` : x.kind === 'money' ? '' : `${icon('calendar-check')} ${esc([vnDate(x.date), x.time && (x.endTime > x.time ? `${x.time} đến ${x.endTime}` : x.time), x.repeat && REPEATS[x.repeat].toLowerCase()].filter(Boolean).join(', '))}`}</p></article>`;
}

/** Lưu một mục, trả về [kho, mã] để hoàn tác được. */
async function save(x, sem) {
    if (x.kind === 'money') {
        const id = uid('mn');
        await putItem('expenses', { expenseId: id, date: x.date || localIso(), amount: x.amount, kind: x.income ? 'in' : 'out', cat: x.income ? '' : x.cat || 'other', note: x.title.slice(0, 80) });
        return ['expenses', id];
    }
    if (x.kind === 'exam') {
        const id = uid('ex');
        await putItem('examinations', { examId: id, semesterId: sem?.semesterId || '', courseCode: x.code || '', courseName: x.title, examType: x.midterm ? 'Giữa kỳ' : 'Cuối kỳ', examDate: x.date, startTime: x.time || '', endTime: x.endTime > x.time ? x.endTime : '', classroom: x.room || '', sbd: '', examMethod: '', notes: x.detail || '', status: 'upcoming', reminderLeads: ['7d', '3d', '1d', '3h', '30m'] });
        return ['examinations', id];
    }
    const id = uid('rm');
    // Việc lặp lại mà câu không nói ngày thì bắt đầu từ hôm nay.
    const date = x.date || (x.repeat ? localIso() : '');
    await putItem('reminders', { reminderId: id, title: x.title, description: x.detail || '', subject: x.course || '', category: x.category || 'personal', dueDate: date ? `${date}T${x.time || '23:59'}` : '', endTime: x.endTime > x.time ? x.endTime : '', repeat: x.repeat || '', priority: 'medium', isCompleted: false, notificationSettings: { leads: ['1d', '3h'] } });
    return ['reminders', id];
}

export async function renderQuick(root, navigate, params = {}) {
    const [classes, marks, sem] = await Promise.all([getAll('timetables'), getAll('student_courses'), getCurrentSemester()]);
    const courses = semesterCourses(classes, marks, sem?.semesterId);
    // Nội dung chia sẻ từ app khác chỉ dùng một lần: tải lại trang không điền lại.
    if (params.text) history.replaceState(history.state, '', '#quick');
    // Bạn cùng nhóm gửi liên kết nhóm rồi chia sẻ thẳng vào app: mở nhóm luôn.
    const team = params.text?.match(/#team\?d=([\w-]+)/)?.[1];
    if (team) { navigate('team', { d: team }); return; }
    const quiz = params.text?.match(/#quiz\?d=([\w-]+)/)?.[1];
    if (quiz) { navigate('quiz', { d: quiz }); return; }
    let items = [];
    root.innerHTML = `<section class="hero-blue"><h1 class="hero-title">Ghi nhanh</h1><p class="small" style="margin:6px 0 0;opacity:.92;">Gõ như nói, hoặc dán tin nhắn của lớp. App tách việc, ngày giờ và môn học ngay trên máy bạn.</p></section>
        <form id="qkForm" class="stack"><section class="card stack"><textarea class="textarea" id="qkText" rows="3" maxlength="4000" aria-label="Nội dung ghi nhanh" placeholder="Nộp tiểu luận thứ 6 tuần sau lúc 17h">${esc(params.text || '')}</textarea>
            <div class="qk-try" id="qkTry"><span class="small muted">Thử một câu</span>${TRY.map((t) => `<button type="button" class="chip" data-try="${esc(t)}">${esc(t)}</button>`).join('')}</div></section>
            <div id="qkOut" class="stack" aria-live="polite"></div>
            <button class="btn btn-primary" id="qkSave" hidden></button></form><section id="qkDone" aria-live="polite"></section>`;
    const box = root.querySelector('#qkText');
    const out = root.querySelector('#qkOut');
    const button = root.querySelector('#qkSave');

    const draw = () => {
        out.innerHTML = items.map((x, i) => cardHtml(x, i, items.length > 1, courses)).join('');
        root.querySelector('#qkTry').hidden = Boolean(box.value.trim());
        button.hidden = !items.length;
        button.innerHTML = `${icon('check')} ${items.length > 1 ? `Lưu ${items.length} mục` : 'Lưu'}`;
        renderIcons(root);
    };
    let seen = '';
    const read = () => { seen = box.value; items = box.value.trim() ? parseMany(box.value, { courses }) : []; draw(); };
    let timer = null;
    box.oninput = () => { clearTimeout(timer); timer = setTimeout(read, 200); };
    box.onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); root.querySelector('#qkForm').requestSubmit(); } };
    root.querySelectorAll('[data-try]').forEach((b) => { b.onclick = () => { box.value = b.dataset.try; read(); box.focus(); }; });

    out.addEventListener('click', (e) => {
        const kind = e.target.closest('[data-kind]');
        const skip = e.target.closest('[data-skip]');
        if (skip) { items.splice(Number(skip.dataset.skip), 1); draw(); return; }
        if (!kind) return;
        const x = items[Number(kind.closest('[data-i]').dataset.i)];
        x.kind = kind.dataset.kind;
        if (x.kind === 'money' && (!x.date || x.date > localIso())) x.date = localIso();
        draw();
    });
    out.addEventListener('change', (e) => {
        const key = e.target.dataset.f;
        if (!key) return;
        const x = items[Number(e.target.closest('[data-i]').dataset.i)];
        const v = e.target.value.trim();
        if (key === 'money') { x.amount = parseMoney(v); e.target.value = vnd(x.amount).replace(' đ', ''); return; }
        if (key === 'cat') { x.income = v === 'in'; x.cat = x.income ? '' : v; return; }
        x[key] = v;
        if (key === 'time' && x.endTime <= v) x.endTime = '';
        if (['date', 'time', 'repeat'].includes(key)) draw();
    });
    root.querySelector('#qkForm').onsubmit = async (e) => {
        e.preventDefault();
        clearTimeout(timer);
        // Bấm Lưu ngay sau khi gõ: câu mới chưa kịp đọc. Đã đọc rồi thì giữ phần người dùng sửa tay.
        if (box.value !== seen) read();
        out.querySelectorAll('[data-f=title]').forEach((el) => { items[Number(el.closest('[data-i]').dataset.i)].title = el.value.trim(); });
        if (!items.length) return;
        if (items.some((x) => x.kind !== 'money' && !x.title)) return toast('Ghi tên cho từng mục.', 'warning');
        if (items.some((x) => x.kind === 'exam' && !x.date)) return toast('Chọn ngày thi trước khi lưu.', 'warning');
        if (items.some((x) => x.kind === 'money' && !(x.amount >= 500 && x.amount <= 1e9))) return toast('Số tiền chưa đúng. Gõ như 25k, 25.000 hoặc 1tr2.', 'warning');
        const saved = [];
        const names = items.map((x) => ({ ...x }));
        for (const x of items) saved.push(await save(x, sem));
        items = [];
        box.value = seen = '';
        draw();
        const done = root.querySelector('#qkDone');
        const where = { task: 'reminders', exam: 'exams', money: 'money' };
        done.innerHTML = `<div class="card stack qk-saved"><strong>${icon('circle-check')} Đã lưu ${saved.length} mục</strong>${names.map((x) => `<button type="button" class="rv-row qk-open" data-open="${where[x.kind]}"><span class="ag-icon">${icon(KINDS[x.kind][1])}</span><strong>${esc(x.title || KINDS[x.kind][0])}</strong><span class="tabular small">${x.kind === 'money' ? vnd(x.amount) : x.date ? esc(vnDate(x.date)) : 'Không hạn'}</span></button>`).join('')}
            <div class="row"><button type="button" class="btn btn-outline btn-sm" id="qkUndo">${icon('undo-2')} Hoàn tác</button></div></div>`;
        renderIcons(done);
        done.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => navigate(b.dataset.open); });
        done.querySelector('#qkUndo').onclick = async () => { for (const [store, id] of saved) await deleteItem(store, id); done.innerHTML = ''; toast('Đã bỏ các mục vừa lưu.', 'info'); };
        box.focus();
    };
    read();
    if (!params.text) box.focus({ preventScroll: true });
}
