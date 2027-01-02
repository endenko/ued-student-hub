/** Sổ môn học: mỗi môn một trang gom lịch, vắng, lịch thi, hạn nộp, ghi chú, ảnh bảng và tài liệu. */
import { deleteItem, getAll, getCurrentSemester, putItem, uid } from '../db.js';
import { shortDayLabel } from '../calc-engine.js';
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, semesterFullLabel, toast } from '../ui.js';
import { daysUntil, dayTitle, examDone, localIso, meetingsLeft, nextClass, vnDate } from './agenda.js';
import { attendanceOf } from './attendance.js';
import { isDue } from './srs.js';
import { doneText, finishTask } from './tasks.js';

export const courseKey = (c) => (c.courseCode || c.courseName || '').trim().toLowerCase();
const COLORS = ['#2455D6', '#0AAC23', '#E07B39', '#8E44AD', '#C0392B', '#148F77', '#B7950B', '#34495E'];
const MAX_PHOTOS = 60;

/** Môn của học kỳ, ghép từ thời khóa biểu và bảng điểm. */
export function semesterCourses(classes, courses, semId) {
    const map = new Map();
    const put = (c, credits) => {
        // Thời khóa biểu hay thiếu mã trong khi bảng điểm có: cùng tên thì là một môn.
        const same = [...map.values()].find((x) => (!x.code || !c.courseCode) && x.name.trim().toLowerCase() === String(c.courseName || '').trim().toLowerCase());
        const key = same?.key || courseKey(c);
        if (!key) return;
        const old = map.get(key) || { key, code: c.courseCode || '', name: c.courseName || c.courseCode, credits: null, lecturers: new Set() };
        if (credits) old.credits = Number(credits);
        if (c.lecturer) old.lecturers.add(c.lecturer);
        map.set(key, old);
    };
    classes.filter((c) => !semId || c.semesterId === semId).forEach((c) => put(c));
    courses.filter((c) => (!semId || c.semesterId === semId) && c.courseStatus !== 'planned').forEach((c) => put(c, c.credits));
    return [...map.values()].map((c) => ({ ...c, lecturer: [...c.lecturers].join(', ') })).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

/** Ảnh bảng thu còn tối đa 1400 px để không phình bản sao lưu. */
async function shrink(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.72);
}
const webLink = (v) => { try { const u = new URL(/^[a-z]+:/i.test(v) ? v : `https://${v}`); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : ''; } catch { return ''; } };

export async function renderCourses(root, navigate, params = {}) {
    const [classes, courses, exams, reminders, logs, sessions, cards, notes, sem] = await Promise.all([getAll('timetables'), getAll('student_courses'), getAll('examinations'), getAll('reminders'), getAll('attendance_logs'), getAll('study_sessions'), getAll('flashcards'), getAll('course_notes'), getCurrentSemester()]);
    const list = semesterCourses(classes, courses, sem?.semesterId);
    const now = new Date();
    const facts = (c) => {
        const mine = classes.filter((t) => t.semesterId === sem?.semesterId && courseKey(t) === c.key);
        const same = (x) => (x.courseCode && c.code ? x.courseCode === c.code : x.courseName === c.name);
        const log = logs.find((l) => l.semesterId === sem?.semesterId && l.courseKey === c.key);
        const att = attendanceOf(log, c.credits);
        return {
            mine, next: nextClass(mine, sem, now),
            left: meetingsLeft(mine, sem, now),
            exam: exams.filter((e) => same(e) && e.examDate && !examDone(e) && daysUntil(e.examDate, now) >= 0).sort((a, b) => a.examDate.localeCompare(b.examDate))[0],
            tasks: reminders.filter((r) => !r.isCompleted && r.category !== 'review' && r.subject === c.name).sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9')),
            absent: att.used, most: att.max, near: att.state !== 'ok',
            minutes: sessions.filter((s) => (c.code && s.courseCode === c.code) || s.courseName === c.name).reduce((n, s) => n + (Number(s.durationMin) || 0), 0),
            due: cards.filter((f) => f.courseKey === c.key && isDue(f)).length,
            notes: notes.filter((n) => n.courseKey === c.key && n.kind === 'note').sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt)),
            links: notes.filter((n) => n.courseKey === c.key && n.kind === 'link'),
            contact: notes.find((n) => n.noteId === `contact:${c.key}`)?.text || '',
        };
    };
    const picked = params.c && list.find((c) => c.key === params.c);
    if (picked) return detail(root, navigate, picked, facts(picked), { sem, again: () => renderCourses(root, navigate, params) });

    root.innerHTML = `<section class="hero-blue"><div class="hero-meta">${esc(semesterFullLabel(sem))}</div><h1 class="hero-title">Sổ môn học</h1><p class="small" style="margin:6px 0 0;opacity:.92;">Mỗi môn một trang: lịch, vắng, thi, hạn nộp, ghi chú và tài liệu.</p></section>
        ${list.length ? `<div class="cr-grid">${list.map((c, i) => { const f = facts(c); return `<button class="card cr-card" data-c="${esc(c.key)}" style="--c:${COLORS[i % COLORS.length]}"><strong>${esc(c.name)}</strong>
            <span class="small muted">${[c.credits && `${c.credits} tín chỉ`, c.lecturer].filter(Boolean).map(esc).join(', ')}</span>
            <span class="small">${f.next ? `${esc(dayTitle(f.next.date, now))} ${esc(f.next.startTime)}${f.next.classroom ? `, ${esc(f.next.classroom)}` : ''}` : 'Không còn buổi học'}</span>
            <span class="row">${f.exam ? `<span class="badge badge-red">Thi ${esc(dayTitle(f.exam.examDate, now).toLowerCase())}</span>` : ''}${f.tasks.length ? `<span class="badge badge-orange">${f.tasks.length} hạn nộp</span>` : ''}${f.absent ? `<span class="badge ${f.near ? 'badge-red' : 'badge-muted'}">Vắng ${f.absent}/${f.most} tiết</span>` : ''}${f.notes.length ? `<span class="badge badge-muted">${f.notes.length} ghi chú</span>` : ''}</span></button>`; }).join('')}</div>`
        : `<div class="card empty-state"><div class="empty-icon">${icon('notebook')}</div><h4>Học kỳ này chưa có môn nào</h4><p>Nhập thời khóa biểu, sổ của từng môn sẽ tự có.</p><button class="btn btn-primary" id="crScan">${icon('camera')} Nhập thời khóa biểu</button></div>`}`;
    renderIcons(root);
    root.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => navigate('courses', { c: b.dataset.c }); });
    root.querySelector('#crScan')?.addEventListener('click', () => navigate('ocr', { type: 'timetable' }));
}

function detail(root, navigate, c, f, { sem, again }) {
    const now = new Date();
    const days = [...f.mine].sort((a, b) => a.weekday - b.weekday).map((t) => `${shortDayLabel(t.weekday)} ${t.startTime}${t.classroom ? ` (${t.classroom})` : ''}`);
    root.innerHTML = `<section class="hero-blue"><button class="hero-pill-btn" id="crBack">${icon('arrow-left')} Mọi môn</button>
            <h1 class="hero-title" style="margin-top:12px;">${esc(c.name)}</h1><p class="small" style="margin:6px 0 0;opacity:.92;">${[c.code, c.credits && `${c.credits} tín chỉ`, c.lecturer].filter(Boolean).map(esc).join(', ')}</p></section>
        <div class="grid grid-4 kpi-pair" style="margin-bottom:14px;">
            <button class="kpi-card cr-kpi" data-go="timetable"><span class="kpi-label">Buổi tới</span><span class="kpi-val">${f.next ? esc(f.next.startTime) : 'Hết'}</span><span class="kpi-sub">${f.next ? `${esc(dayTitle(f.next.date, now))}${f.next.classroom ? `, ${esc(f.next.classroom)}` : ''}` : 'Không còn buổi học'}</span></button>
            <button class="kpi-card cr-kpi" data-go="study" data-tab2="attendance"><span class="kpi-label">Vắng</span><span class="kpi-val tabular">${f.absent}<span class="small muted"> / ${f.most} tiết</span></span><span class="kpi-sub">${f.absent > f.most ? 'Vượt mức 20%' : `Còn ${f.left} buổi trong kỳ`}</span></button>
            <button class="kpi-card cr-kpi" data-go="exams"><span class="kpi-label">Thi</span><span class="kpi-val">${f.exam ? esc(f.exam.examDate.slice(8, 10) + '/' + f.exam.examDate.slice(5, 7)) : 'Chưa có'}</span><span class="kpi-sub">${f.exam ? esc([f.exam.startTime, f.exam.classroom].filter(Boolean).join(', ') || f.exam.examType) : 'Thêm lịch thi'}</span></button>
            <button class="kpi-card cr-kpi" data-go="study" data-tab2="pomodoro"><span class="kpi-label">Đã tự học</span><span class="kpi-val tabular">${f.minutes >= 60 ? `${Math.floor(f.minutes / 60)} giờ` : `${f.minutes} phút`}</span><span class="kpi-sub">Bấm để bấm giờ</span></button>
        </div>
        <div class="row" style="margin-bottom:14px;"><button class="btn btn-soft btn-sm" data-go="targets">${icon('target')} Điểm thi cần đạt</button>${f.exam ? `<button class="btn btn-soft btn-sm" data-go="study" data-tab2="exam_prep">${icon('sparkles')} Xếp lịch ôn</button>` : ''}<button class="btn btn-soft btn-sm" data-go="study" data-tab2="flashcards">${icon('layers')} Thẻ nhớ${f.due ? ` (${f.due} đến hạn)` : ''}</button></div>
        <div class="grid grid-2">
            <section class="card stack"><div class="card-title"><span>Ghi chú buổi học</span><button class="btn btn-primary btn-sm" id="nNew">${icon('plus')} Ghi chú</button></div>
                ${f.notes.map((n) => `<article class="cr-note"><div class="row-between"><strong class="small">${esc(vnDate(n.date))}</strong><button class="btn btn-outline btn-sm" data-edit="${esc(n.noteId)}">Sửa</button></div>${n.text ? `<p>${esc(n.text)}</p>` : ''}${n.photo ? `<button class="cr-photo" data-photo="${esc(n.noteId)}" aria-label="Xem ảnh lớn"><img src="${esc(n.photo)}" alt="Ảnh ghi chú ${esc(vnDate(n.date))}" loading="lazy"></button>` : n.photoOn ? '<p class="xs muted" style="margin:0;">Có ảnh, xem ở máy đã chụp.</p>' : ''}</article>`).join('') || '<p class="small muted" style="margin:0;">Ghi ý chính, bài về nhà, hoặc chụp bảng sau mỗi buổi.</p>'}</section>
            <div class="stack">
                <section class="card stack"><div class="card-title"><span>Hạn nộp</span></div>${f.tasks.map((t) => `<div class="rv-row"><button class="btn btn-outline btn-icon btn-sm" data-done="${esc(t.reminderId)}" aria-label="Đánh dấu đã xong">${icon('square')}</button><strong>${esc(t.title)}</strong><span class="small muted">${t.dueDate ? esc(vnDate(t.dueDate)) : 'Chưa đặt hạn'}</span></div>`).join('') || '<p class="small muted" style="margin:0;">Không có hạn nộp nào.</p>'}
                    <form id="tForm" class="cr-add"><input class="input" name="title" required maxlength="120" placeholder="Bài tập, tiểu luận" aria-label="Việc cần nộp"><input class="input tabular" type="date" name="date" required min="${localIso(now)}" aria-label="Hạn nộp"><button class="btn btn-soft">Thêm</button></form></section>
                <section class="card stack"><div class="card-title"><span>Tài liệu</span></div>${f.links.map((l) => `<div class="rv-row"><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.text)}</a><button class="btn btn-outline btn-icon btn-sm" data-del="${esc(l.noteId)}" aria-label="Xóa ${esc(l.text)}">${icon('trash-2')}</button></div>`).join('') || '<p class="small muted" style="margin:0;">Lưu liên kết đề cương, slide, nhóm lớp.</p>'}
                    <form id="lForm" class="cr-add"><input class="input" name="text" required maxlength="80" placeholder="Tên tài liệu" aria-label="Tên tài liệu"><input class="input" name="url" required inputmode="url" placeholder="Liên kết" aria-label="Liên kết"><button class="btn btn-soft">Lưu</button></form></section>
                <section class="card stack"><div class="card-title"><span>Liên hệ giảng viên</span></div><textarea class="textarea" id="cText" rows="2" maxlength="300" aria-label="Liên hệ giảng viên" placeholder="Email, điện thoại, giờ tiếp sinh viên">${esc(f.contact)}</textarea>${days.length ? `<p class="small muted" style="margin:0;">Lịch: ${days.map(esc).join(', ')}</p>` : ''}</section>
            </div></div>`;
    renderIcons(root);
    root.querySelector('#crBack').onclick = () => navigate('courses');
    root.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => navigate(b.dataset.go, b.dataset.tab2 ? { tab: b.dataset.tab2, courseCode: c.code || c.key } : {}); });
    root.querySelectorAll('[data-done]').forEach((b) => { b.onclick = async () => { const t = f.tasks.find((x) => x.reminderId === b.dataset.done); toast(doneText(t, await finishTask(t)), 'success'); again(); }; });
    root.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { await deleteItem('course_notes', b.dataset.del); again(); }; });
    root.querySelector('#tForm').onsubmit = async (e) => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(e.target));
        await putItem('reminders', { title: v.title.trim(), description: '', subject: c.name, category: 'assignment', dueDate: `${v.date}T23:59`, priority: 'medium', isCompleted: false, notificationSettings: { leads: ['1d', '3h'] } });
        again();
    };
    root.querySelector('#lForm').onsubmit = async (e) => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(e.target));
        const url = webLink(v.url.trim());
        if (!url) return toast('Liên kết chưa đúng. Chép cả địa chỉ, ví dụ drive.google.com/…', 'warning');
        await putItem('course_notes', { noteId: uid('cn'), courseKey: c.key, kind: 'link', text: v.text.trim(), url });
        again();
    };
    root.querySelector('#cText').onchange = async (e) => { await putItem('course_notes', { noteId: `contact:${c.key}`, courseKey: c.key, kind: 'contact', text: e.target.value.trim() }); toast('Đã lưu.', 'success'); };
    root.querySelectorAll('[data-photo]').forEach((b) => { b.onclick = () => openModal({ title: 'Ảnh ghi chú', wide: true, html: `<div class="gd-zoom"><img style="max-width:100%;" src="${b.querySelector('img').src}" alt="Ảnh ghi chú"></div>` }); });

    const form = (n) => {
        let photo = n?.photo || '';
        openModal({
            title: n ? 'Sửa ghi chú' : 'Ghi chú mới',
            html: `<form id="nForm" class="stack"><div class="field"><label>Ngày học</label><input class="input tabular" type="date" name="date" required value="${esc(n?.date || localIso(now))}"></div>
                <div class="field"><label>Nội dung</label><textarea class="textarea" name="text" rows="6" maxlength="5000" placeholder="Ý chính, bài về nhà, điều cần hỏi lại">${esc(n?.text || '')}</textarea></div>
                <div id="nPhoto"></div><div class="row"><label class="btn btn-soft">${icon('camera')} Ảnh bảng<input type="file" accept="image/*" id="nFile" class="sr-only"></label></div>
                <div class="row-between">${n ? `<button type="button" class="btn btn-danger" id="nDel">${icon('trash-2')} Xóa</button>` : '<span></span>'}<button class="btn btn-primary">Lưu</button></div></form>`,
            onMount(m) {
                const show = () => {
                    const box = m.querySelector('#nPhoto');
                    box.innerHTML = photo ? `<img src="${photo}" alt="Ảnh đã chọn" style="max-width:100%;max-height:220px;border-radius:12px;"><br><button type="button" class="btn btn-outline btn-sm" id="nOff" style="margin-top:8px;">Bỏ ảnh</button>` : '';
                    box.querySelector('#nOff')?.addEventListener('click', () => { photo = ''; show(); });
                };
                show();
                m.querySelector('#nFile').onchange = async (e) => {
                    const file = e.target.files[0];
                    if (!file) return;
                    if (f.notes.filter((x) => x.photo).length >= MAX_PHOTOS && !n?.photo) return toast(`Mỗi môn giữ nhiều nhất ${MAX_PHOTOS} ảnh. Xóa bớt ảnh cũ.`, 'warning');
                    try { photo = await shrink(file); show(); } catch { toast('Không đọc được ảnh này.', 'error'); }
                };
                m.querySelector('#nDel')?.addEventListener('click', async () => { if (await confirmDialog('Xóa ghi chú', 'Ghi chú và ảnh của buổi này sẽ mất.', 'Xóa', true)) { await deleteItem('course_notes', n.noteId); again(); } });
                m.querySelector('#nForm').onsubmit = async (e) => {
                    e.preventDefault();
                    const v = Object.fromEntries(new FormData(e.target));
                    if (!v.text.trim() && !photo) return toast('Viết vài chữ hoặc thêm một ảnh.', 'warning');
                    try { await putItem('course_notes', { ...n, noteId: n?.noteId || uid('cn'), courseKey: c.key, kind: 'note', date: v.date, text: v.text.trim(), photo, photoOn: !photo && !n?.photo && n?.photoOn ? true : undefined }); } catch { return toast('Máy hết chỗ lưu. Xóa bớt ảnh rồi thử lại.', 'error'); }
                    closeModal();
                    again();
                };
            },
        });
    };
    root.querySelector('#nNew').onclick = () => form();
    root.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => form(f.notes.find((n) => n.noteId === b.dataset.edit)); });
}
