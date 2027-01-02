/** Viết đơn, thư: chọn mẫu, điền vài ô, app dựng lời văn từ hồ sơ. Đơn thì in hoặc tải Word, thư thì chép hoặc mở hộp thư. */
import { deleteItem, getAll, getById, getCurrentSemester, getProfile, putItem, uid } from '../db.js';
import { confirmDialog, esc, icon, renderIcons, toast } from '../ui.js';
import { localIso, vnDate } from './agenda.js';
import { semesterCourses } from './courses.js';
import { printPaper } from './data.js';
import { copyText, saveWord } from './doc-out.js';
import { LETTERS, letterOf, mailOf, missing } from './letters-core.js';

/** Việc đã có mẫu của Trường thì phải dùng mẫu đó. */
const OFFICIAL = [['hoan-thi', 'Hoãn thi'], ['phuc-khao', 'Phúc khảo bài thi'], ['nghi-tam-thoi', 'Bảo lưu'], ['tro-lai-hoc', 'Trở lại học'], ['thoi-hoc', 'Thôi học'], ['chuyen-truong', 'Chuyển trường']];
const paras = (text) => esc(text).split('\n').filter(Boolean).map((p) => `<p>${p}</p>`).join('');

export const letterPaper = (l, v, me, body) => {
    const [y, m, d] = localIso().split('-');
    return `<div class="lt-paper"><p class="lt-c"><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br><b><u>Độc lập - Tự do - Hạnh phúc</u></b></p>
        <h1>${esc(l.name)}</h1><p class="lt-c"><b>Kính gửi:</b> ${esc(l.dear(v))}</p>
        <p>Em tên là: <b>${esc(me.fullName || '………………………')}</b></p><p>Mã sinh viên: ${esc(me.studentId || '………………')}${me.className ? `, lớp: ${esc(me.className)}` : ', lớp: ………………'}${me.major ? `, ngành: ${esc(me.major)}` : ''}</p>${me.phone ? `<p>Điện thoại: ${esc(me.phone)}</p>` : ''}
        ${paras(body)}<p>Em xin trân trọng cảm ơn.</p>
        <table class="lt-sign"><tr><td></td><td><i>Đà Nẵng, ngày ${d} tháng ${m} năm ${y}</i><br><b>Người làm đơn</b><br><br><br><br>${esc(me.fullName || '')}</td></tr></table></div>`;
};
const WORD = '.lt-c{text-align:center}.lt-paper p{margin:6pt 0;text-align:justify}.lt-c,.lt-paper .lt-c{text-align:center}.lt-sign{width:100%}.lt-sign td{width:50%;text-align:center}';

export async function renderLetters(root, navigate, params = {}) {
    if (params.id) {
        const row = await getById('letters', params.id);
        if (row && letterOf(row.kind)) return edit(root, navigate, row);
    }
    if (letterOf(params.new)) return edit(root, navigate, { letterId: uid('lt'), kind: params.new, v: { ...(params.course ? { course: params.course } : {}) }, body: '', fresh: true });
    const rows = (await getAll('letters')).filter((r) => letterOf(r.kind)).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    const group = (kind) => LETTERS.filter((l) => l.kind === kind).map((l) => `<button class="quick-btn" data-new="${l.id}"><span class="quick-icon ${kind === 'don' ? '' : 'green'}">${icon(l.icon)}</span>${esc(l.title)}</button>`).join('');
    root.innerHTML = `<section class="hero-blue"><h1 class="hero-title">Viết đơn, thư</h1><p class="small" style="margin:6px 0 0;opacity:.92;">Chọn mẫu, điền vài ô. Tên, mã sinh viên, lớp có sẵn từ hồ sơ của bạn.</p></section>
        <section class="card"><div class="card-title"><span>Đơn in ra ký tên</span></div><div class="quick-grid lt-grid">${group('don')}</div></section>
        <section class="card" style="margin-top:14px;"><div class="card-title"><span>Thư gửi qua email</span></div><div class="quick-grid lt-grid">${group('thu')}</div></section>
        ${rows.length ? `<section class="card" style="margin-top:14px;"><div class="card-title"><span>Đã viết</span></div>${rows.map((r) => `<div class="rv-row lt-row"><span class="ag-icon">${icon(letterOf(r.kind).icon)}</span><a href="#letters?id=${esc(r.letterId)}">${esc(letterOf(r.kind).title)}${r.v.course || r.v.what ? `<small class="muted">${esc(r.v.course || r.v.what)}</small>` : ''}</a><span class="small muted">${esc(vnDate(localIso(new Date(r.updatedAt))))}</span><button class="btn btn-outline btn-icon btn-sm" data-del="${esc(r.letterId)}" aria-label="Xóa ${esc(letterOf(r.kind).title)}">${icon('trash-2')}</button></div>`).join('')}</section>` : ''}
        <section class="card" style="margin-top:14px;"><div class="card-title"><span>Việc đã có mẫu của Trường</span></div><p class="small muted" style="margin:0 0 10px;">Những việc này phải dùng mẫu của Trường. Mở để tải mẫu và xem nơi nộp.</p><div class="row" style="gap:8px;">${OFFICIAL.map(([id, name]) => `<button class="chip" data-proc="${id}">${icon('download')} ${name}</button>`).join('')}</div></section>`;
    renderIcons(root);
    root.querySelectorAll('[data-new]').forEach((b) => { b.onclick = () => navigate('letters', { new: b.dataset.new }); });
    root.querySelectorAll('[data-proc]').forEach((b) => { b.onclick = () => navigate('procedures', { id: b.dataset.proc }); });
    root.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { if (await confirmDialog('Xóa đơn, thư này', 'Nội dung đã viết sẽ bị xóa khỏi máy.', 'Xóa', true)) { await deleteItem('letters', b.dataset.del); renderLetters(root, navigate); } }; });
    return undefined;
}

async function edit(root, navigate, row) {
    const l = letterOf(row.kind);
    const [profile, classes, marks, sem] = await Promise.all([getProfile(), getAll('timetables'), getAll('student_courses'), getCurrentSemester()]);
    let me = { ...profile };
    const v = { ...row.v };
    let own = row.body || ''; // lời văn tự sửa, trống thì dựng từ các ô
    const courses = semesterCourses(classes, marks, sem?.semesterId);
    const teacherOf = (name) => classes.find((c) => c.courseName === name && c.lecturer)?.lecturer || '';
    const box = (f) => {
        const attrs = `class="${f.type === 'area' ? 'textarea' : 'input'}" data-f="${f.k}" maxlength="${f.type === 'area' ? 1500 : 160}" placeholder="${esc(f.ph || '')}"`;
        if (f.type === 'area') return `<textarea ${attrs} rows="3">${esc(v[f.k] || '')}</textarea>`;
        if (f.type === 'date') return `<input ${attrs} type="date" value="${esc(v[f.k] || '')}">`;
        return `<input ${attrs} value="${esc(v[f.k] || '')}" ${f.type === 'course' ? 'list="ltCourses" autocomplete="off"' : ''}>`;
    };
    root.innerHTML = `<div class="row-between" style="margin-bottom:12px;"><button class="btn btn-outline btn-sm" id="ltBack">${icon('arrow-left')} Các mẫu</button><span class="small muted" id="ltSaved" role="status"></span></div>
        <h1 class="hero-title" style="margin:0 0 12px;">${esc(l.title)}</h1>
        <div class="grid grid-2 lt-two"><section class="card stack"><datalist id="ltCourses">${courses.map((c) => `<option value="${esc(c.name)}">`).join('')}</datalist>
            <div class="form-grid">${l.fields.map((f) => `<div class="field" ${f.type === 'date' ? '' : 'style="grid-column:1/-1;"'}><label>${esc(f.label)}${f.need ? ' *' : ''}</label>${box(f)}</div>`).join('')}</div>
            <details ${me.fullName && me.className ? '' : 'open'}><summary>Thông tin của em</summary><div class="form-grid" style="margin-top:10px;">${[['fullName', 'Họ và tên'], ['studentId', 'Mã sinh viên'], ['className', 'Lớp'], ['phone', 'Điện thoại']].map(([k, n]) => `<div class="field"><label>${n}</label><input class="input" data-me="${k}" maxlength="80" value="${esc(me[k] || '')}"></div>`).join('')}</div></details>
            <details id="ltOwnBox" ${own ? 'open' : ''}><summary>Sửa lời văn</summary><textarea class="textarea" id="ltOwn" rows="9" maxlength="6000" style="margin-top:10px;" aria-label="Lời văn"></textarea><button class="btn btn-outline btn-sm" id="ltReset" style="margin-top:8px;">${icon('rotate-ccw')} Viết lại theo các ô trên</button></details></section>
        <section class="card"><div class="card-title"><span>Xem trước</span></div><div id="ltView" class="lt-view"></div>
            <div class="row" style="margin-top:14px;">${l.kind === 'don' ? `<button class="btn btn-primary" id="ltPrint">${icon('printer')} In, lưu PDF</button><button class="btn btn-soft" id="ltWord">${icon('download')} Tệp Word</button>` : `<button class="btn btn-primary" id="ltCopy">${icon('copy')} Chép thư</button><button class="btn btn-soft" id="ltMail">${icon('mail')} Mở hộp thư</button>`}</div>
            <p class="small muted" style="margin:10px 0 0;">${l.kind === 'don' ? 'Khoa hoặc giảng viên có mẫu riêng thì dùng mẫu đó.' : 'Đọc lại một lượt trước khi gửi. App không tự gửi thư.'}</p></section></div>`;
    const $ = (s) => root.querySelector(s);
    const text = () => own || l.body(v, me);
    const draw = () => {
        if (!own) $('#ltOwn').value = l.body(v, me);
        if (l.kind === 'don') $('#ltView').innerHTML = letterPaper(l, v, me, text());
        else { const m = mailOf(l, v, me, own); $('#ltView').innerHTML = `<p class="small muted" style="margin:0;">Tiêu đề</p><p style="margin:2px 0 12px;"><b>${esc(m.subject)}</b></p><div class="lt-mail">${esc(m.text)}</div>`; }
    };
    if (own) $('#ltOwn').value = own;
    let timer = null;
    let saving = Promise.resolve();
    const flush = () => {
        clearTimeout(timer); timer = null;
        const { fresh, ...rest } = row;
        saving = saving.then(() => putItem('letters', { ...rest, v: { ...v }, body: own }, true)).then(() => { if (root.isConnected) $('#ltSaved').textContent = 'Đã lưu trên máy'; });
        return saving;
    };
    const save = () => { clearTimeout(timer); timer = setTimeout(flush, 500); };
    root.querySelectorAll('[data-f]').forEach((el) => {
        el.oninput = () => {
            v[el.dataset.f] = el.value;
            if (el.dataset.f === 'course') { const t = teacherOf(el.value); const to = root.querySelector('[data-f=to]'); if (t && to && (!to.value || to.dataset.auto)) { to.value = v.to = t; to.dataset.auto = 1; } }
            if (el.dataset.f === 'to') delete el.dataset.auto;
            draw(); save();
        };
        el.onchange = () => { if (timer) flush(); };
    });
    root.querySelectorAll('[data-me]').forEach((el) => {
        el.oninput = () => { me = { ...me, [el.dataset.me]: el.value.trim() }; draw(); };
        el.onchange = async () => putItem('student_profile', { ...await getProfile(), [el.dataset.me]: el.value.trim() }, true);
    });
    $('#ltOwn').oninput = (e) => { own = e.target.value.trim() === l.body(v, me).trim() ? '' : e.target.value; draw(); save(); };
    $('#ltReset').onclick = () => { own = ''; draw(); save(); };
    $('#ltBack').onclick = async () => { if (timer) await flush(); navigate('letters'); };
    /** Còn ô bắt buộc trống thì nói rõ ô nào, không in ra tờ đơn thiếu. */
    const ready = async () => {
        const gaps = own ? [] : missing(l, v);
        if (gaps.length) { toast(`Còn thiếu: ${gaps.join(', ').toLowerCase()}.`, 'warning'); root.querySelector(`[data-f="${l.fields.find((f) => f.label === gaps[0]).k}"]`).focus(); return false; }
        await flush();
        return true;
    };
    $('#ltPrint')?.addEventListener('click', async () => { if (await ready()) printPaper(letterPaper(l, v, me, text()), l.title); });
    $('#ltWord')?.addEventListener('click', async () => { if (await ready()) saveWord(letterPaper(l, v, me, text()), `${l.title} ${me.fullName || ''}`, WORD); });
    $('#ltCopy')?.addEventListener('click', async () => { if (await ready()) { const m = mailOf(l, v, me, own); copyText(`${m.subject}\n\n${m.text}`, 'Đã chép tiêu đề và nội dung thư.'); } });
    $('#ltMail')?.addEventListener('click', async () => { if (await ready()) { const m = mailOf(l, v, me, own); location.href = `mailto:?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.text)}`; } });
    draw();
    renderIcons(root);
}
