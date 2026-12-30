/**
 * UED Calculate Examination Management (Lịch thi & Hạn)
 * Matches Screenshot 5: Dotted blue hero with dot timeline, countdown cards,
 * overlap warnings against timetable, 4 views (list, countdown, week, month), and reminders.
 */
import { deleteItem, getAll, getCurrentSemester, putItem, uid } from '../db.js';
import { decodeUedRoom } from '../ued-campus.js';
import { detectExamConflictsWithTimetable } from '../calc-engine.js';
import { classesOn, daysUntil, examDone, fromIso, localIso, tightExams, vnDate } from '../hub/agenda.js';
import { exportIcsCalendar, googleCalendarLink } from '../backup.js';
import {
    attachCourseAutocomplete, closeModal, confirmDialog, esc,
    formatCountdown, icon, openModal, renderIcons, semesterShortLabel, toast,
} from '../ui.js';

const LEAD_OPTIONS = [
    ['7d', '7 ngày'],
    ['3d', '3 ngày'],
    ['1d', '1 ngày'],
    ['3h', '3 giờ'],
    ['30m', '30 phút'],
];

export async function renderExams(container, navigate, params = {}) {
    const semesters = await getAll('semesters');
    const curSem = await getCurrentSemester();
    const state = {
        semesterId: params.semesterId || curSem?.semesterId || semesters[0]?.semesterId || '',
        view: 'list', // list | month
        filter: 'all', // all | exam | task
        monthDate: new Date(),
    };

    function openExamModal(existing = null) {
        const sem = semesters.find((s) => s.semesterId === state.semesterId) || curSem;
        const item = existing || {
            semesterId: sem?.semesterId || '',
            courseCode: '',
            courseName: '',
            examDate: localIso(),
            startTime: '07:30',
            endTime: '09:00',
            classroom: '',
            sbd: '',
            examMethod: 'Tự luận',
            examType: 'Cuối kỳ',
            notes: '',
            status: 'upcoming',
            reminderLeads: ['7d', '3d', '1d', '3h', '30m'],
        };
        openModal({
            title: existing ? 'Chi tiết / Sửa lịch thi' : 'Thêm lịch thi mới',
            html: `
                <form id="examForm" class="stack">
                    ${existing ? (() => {
                        const cd = formatCountdown(item.examDate, item.startTime, item.endTime);
                        return `<div class="card-yellow row-between" style="padding:12px 16px;"><div><div class="xs fw-800">ĐẾM NGƯỢC</div><div class="fw-800">${esc(cd.sub || '—')}</div></div><span class="badge badge-muted">${esc(item.status === 'completed' ? 'Đã hoàn thành' : item.examType)}</span></div>`;
                    })() : ''}
                    <div class="form-grid">
                        <div class="field" style="grid-column:1/-1;"><label>Môn thi *</label><input class="input" id="exName" required value="${esc(item.courseName)}" placeholder="Gõ tên môn học..." /></div>
                        <div class="field"><label>Mã học phần</label><input class="input tabular" id="exCode" value="${esc(item.courseCode || '')}" /></div>
                        <div class="field"><label>Kỳ thi</label>
                            <select class="select" id="exType">
                                <option value="Giữa kỳ" ${item.examType === 'Giữa kỳ' ? 'selected' : ''}>Giữa kỳ</option>
                                <option value="Cuối kỳ" ${item.examType === 'Cuối kỳ' ? 'selected' : ''}>Cuối kỳ</option>
                            </select>
                        </div>
                        <div class="field"><label>Ngày thi *</label><input class="input tabular" type="date" id="exDate" required value="${esc(item.examDate || '')}" /></div>
                        <div class="field"><label>Giờ bắt đầu *</label><input class="input tabular" type="time" id="exTime" required value="${esc(item.startTime || '07:30')}" /></div>
                        <div class="field"><label>Giờ kết thúc</label><input class="input tabular" type="time" id="exEnd" value="${esc(item.endTime || '')}" /></div>
                        <div class="field"><label>Phòng thi ${item.classroom ? (() => { const d = decodeUedRoom(item.classroom); return d.matched ? `<span style="color:var(--accent-text);font-weight:600;">(${esc(d.buildingCode)}${d.floor ? ` · Tầng ${d.floor}` : ''})</span>` : ''; })() : ''}</label><div class="row" style="gap:6px;flex-wrap:nowrap;"><input class="input" id="exRoom" value="${esc(item.classroom || '')}" placeholder="D5-104" style="flex:1;" />${existing && item.classroom ? `<button type="button" class="btn btn-soft btn-sm" id="btnExMap" title="Xem trên bản đồ UED">${icon('map-pin')}</button>` : ''}</div></div>
                        <div class="field"><label>Nhóm HP</label><input class="input" id="courseGroup" value="${esc(item.courseGroup || '')}" /></div>
                        <div class="field"><label>Nhóm thi</label><input class="input" id="examGroup" value="${esc(item.examGroup || '')}" /></div>
                        <div class="field"><label>Buổi</label><input class="input" id="sessionLabel" value="${esc(item.sessionLabel || '')}" /></div>
                        <div class="field"><label>Ngày đăng ký hoãn</label><input class="input" id="deferDate" value="${esc(item.deferDate || '')}" /></div>
                        <div class="field"><label>Lý do</label><input class="input" id="deferReason" value="${esc(item.deferReason || '')}" /></div>
                        <div class="field"><label>Trạng thái duyệt</label><input class="input" id="approval" value="${esc(item.approval || '')}" /></div>
                        <div class="field"><label>Ngày duyệt</label><input class="input" id="approvalDate" value="${esc(item.approvalDate || '')}" /></div>
                        <div class="field"><label>Số báo danh (SBD)</label><input class="input tabular" id="exSbd" value="${esc(item.sbd || '')}" /></div>
                        <div class="field"><label>Hình thức thi</label><input class="input" id="exMethod" value="${esc(item.examMethod || '')}" placeholder="Trắc nghiệm / Tự luận / Thực hành" /></div>
                        <div class="field"><label>Trạng thái</label>
                            <select class="select" id="exStatus">
                                <option value="upcoming" ${!['completed', 'absent'].includes(item.status) ? 'selected' : ''}>Sắp thi</option>
                                <option value="completed" ${item.status === 'completed' ? 'selected' : ''}>Đã hoàn thành</option>
                                <option value="absent" ${item.status === 'absent' ? 'selected' : ''}>Vắng thi</option>
                            </select>
                        </div>
                        <div class="field" style="grid-column:1/-1;"><label>Ghi chú cá nhân</label><input class="input" id="exNotes" value="${esc(item.notes || '')}" placeholder="Mang theo thẻ SV, máy tính bỏ túi..." /></div>
                    </div>
                    <div class="field">
                        <label>Nhắc trước giờ thi</label>
                        <div class="row" style="gap:8px;">
                            ${LEAD_OPTIONS.map(([val, lbl]) => `
                                <label class="chip ${(item.reminderLeads || []).includes(val) ? 'active' : ''}" style="cursor:pointer;">
                                    <input type="checkbox" class="leadChk" value="${val}" ${(item.reminderLeads || []).includes(val) ? 'checked' : ''} hidden />
                                    ${lbl}
                                </label>
                            `).join('')}
                        </div>
                    </div>
                    <div class="row-between">
                        <div class="row">
                            ${existing ? `<button type="button" class="btn btn-danger btn-sm" id="btnDelEx">${icon('trash-2')} Xóa</button>` : ''}
                            ${existing?.examDate ? (() => {
                                const st = new Date(`${item.examDate}T${item.startTime || '07:30'}:00`);
                                const till = new Date(`${item.examDate}T${item.endTime || '00:00'}:00`);
                                const en = till > st ? till : new Date(st.getTime() + 90 * 60000);
                                return `<a class="btn btn-soft btn-sm" target="_blank" rel="noopener" href="${esc(googleCalendarLink(`Thi ${item.courseName}`, st, en, item.classroom, item.examMethod))}">${icon('external-link')} Google Calendar</a>`;
                            })() : ''}
                        </div>
                        <div class="row">
                            <button type="button" class="btn btn-outline" data-modal-close>Hủy</button>
                            <button type="submit" class="btn btn-primary">${icon('save')} Lưu lịch thi</button>
                        </div>
                    </div>
                </form>
            `,
            onMount: (root) => {
                attachCourseAutocomplete(root.querySelector('#exName'), (picked) => {
                    root.querySelector('#exName').value = picked.ten_mon;
                    root.querySelector('#exCode').value = picked.ma_hp || '';
                });
                root.querySelectorAll('.leadChk').forEach((chk) => {
                    chk.addEventListener('change', () => chk.parentElement.classList.toggle('active', chk.checked));
                });
                const mapExBtn = root.querySelector('#btnExMap');
                if (mapExBtn) {
                    mapExBtn.onclick = () => {
                        const roomVal = root.querySelector('#exRoom').value.trim() || item.classroom;
                        closeModal();
                        navigate('campus', { room: roomVal });
                    };
                }
                const del = root.querySelector('#btnDelEx');
                if (del) {
                    del.onclick = async () => {
                        const ok = await confirmDialog('Xóa lịch thi', `Xóa lịch thi "${item.courseName}"?`, 'Xóa', true);
                        if (!ok) return;
                        await deleteItem('examinations', item.examId);
                        closeModal();
                        toast('Đã xóa lịch thi', 'success');
                        paint();
                    };
                }
                root.querySelector('#examForm').onsubmit = async (ev) => {
                    ev.preventDefault();
                    const [from, to] = ['#exTime', '#exEnd'].map((s) => root.querySelector(s).value);
                    if (from && to && to <= from) return toast('Giờ kết thúc phải sau giờ bắt đầu.', 'warning');
                    const leads = Array.from(root.querySelectorAll('.leadChk:checked')).map((c) => c.value);
                    await putItem('examinations', {
                        ...item,
                        examId: existing ? existing.examId : uid('ex'),
                        semesterId: existing?.semesterId || sem?.semesterId || state.semesterId,
                        courseCode: root.querySelector('#exCode').value.trim(),
                        courseName: root.querySelector('#exName').value.trim(),
                        examType: root.querySelector('#exType').value,
                        examDate: root.querySelector('#exDate').value,
                        startTime: root.querySelector('#exTime').value,
                        endTime: root.querySelector('#exEnd').value,
                        classroom: root.querySelector('#exRoom').value.trim(),
                        courseGroup: root.querySelector('#courseGroup').value.trim(),
                        examGroup: root.querySelector('#examGroup').value.trim(),
                        sessionLabel: root.querySelector('#sessionLabel').value.trim(),
                        deferDate: root.querySelector('#deferDate').value.trim(),
                        deferReason: root.querySelector('#deferReason').value.trim(),
                        approval: root.querySelector('#approval').value.trim(),
                        approvalDate: root.querySelector('#approvalDate').value.trim(),
                        sbd: root.querySelector('#exSbd').value.trim(),
                        examMethod: root.querySelector('#exMethod').value.trim(),
                        status: root.querySelector('#exStatus').value,
                        notes: root.querySelector('#exNotes').value.trim(),
                        reminderLeads: leads,
                    });
                    closeModal();
                    toast(existing ? 'Đã cập nhật lịch thi' : 'Đã thêm lịch thi', 'success');
                    paint();
                };
            },
        });
    }

    const minutesBetween = (a, b) => { const m = (t) => { const [h, n] = String(t || '').split(':').map(Number); return h * 60 + n; }; return m(b) - m(a); };

    async function paint() {
        const [examsAll, classesAll, remindersAll] = await Promise.all([
            getAll('examinations'),
            getAll('timetables'),
            getAll('reminders'),
        ]);
        const sem = semesters.find((s) => s.semesterId === state.semesterId) || curSem;
        const exams = examsAll
            .filter((e) => !state.semesterId || e.semesterId === state.semesterId)
            .sort((a, b) => (a.examDate + (a.startTime || '')).localeCompare(b.examDate + (b.startTime || '')));
        const faculty = sem?.facultyCourses || [];
        const semClasses = classesAll.filter((c) => !state.semesterId || c.semesterId === state.semesterId);
        const conflictsMap = detectExamConflictsWithTimetable(exams, semClasses, sem?.weekStartDate || '', sem?.weekStartDate ? (iso) => classesOn(fromIso(iso), semClasses, sem) : null);
        const tasks = remindersAll.filter((r) => !r.isCompleted);

        // Unified timeline for hero header
        const upcomingExams = exams.filter((e) => !examDone(e)).map((e) => ({
            kind: 'exam', id: e.examId, title: e.courseName, date: e.examDate, time: e.startTime,
            room: e.classroom, cd: formatCountdown(e.examDate, e.startTime, e.endTime), raw: e,
        }));
        const upcomingTasks = tasks.filter((t) => t.dueDate).map((t) => {
            const [d, tm] = String(t.dueDate).split('T');
            return { kind: 'task', id: t.reminderId, title: t.title, date: d, time: (tm || '').slice(0, 5), cd: formatCountdown(d, (tm || '').slice(0, 5)), raw: t };
        });

        const merged = [
            ...(state.filter !== 'task' ? upcomingExams : []),
            ...(state.filter !== 'exam' ? upcomingTasks : []),
        ].filter((x) => !x.cd.past).sort((a, b) => ((a.date || '') + (a.time || '99')).localeCompare((b.date || '') + (b.time || '99')));

        const nextItem = merged[0] || null;
        const tlNodes = merged.slice(0, 4);

        container.innerHTML = `
            <section class="hero-blue">
                <div class="hero-top-row">
                    <div>
                        <div class="hero-meta">${esc(semesterShortLabel(sem))}</div>
                        <h1 class="hero-title">Lịch thi &amp; Hạn</h1>
                    </div>
                    <div class="row">
                        <button class="hero-pill-btn" id="btnOcrExam">${icon('camera')} Quét ảnh</button>
                        <button class="hero-pill-btn" id="btnExIcs">${icon('calendar-arrow-up')} Xuất .ics</button>
                    </div>
                </div>
                <div class="exam-timeline">
                    <div class="exam-tl-node"><div class="exam-tl-dot start"></div><span>Nay</span></div>
                    ${tlNodes.map((n) => `
                        <div class="exam-tl-node">
                            <div class="exam-tl-dot ${n.kind === 'exam' ? 'red' : ''}">${n.kind === 'exam' ? '!' : '✓'}</div>
                            <span class="tabular">${n.date ? `${Number(n.date.slice(8, 10))}/${Number(n.date.slice(5, 7))}` : ''}</span>
                        </div>
                    `).join('')}
                </div>
                ${nextItem ? `
                    <div style="margin-top:14px;background:rgba(255,255,255,0.16);border-radius:14px;padding:11px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
                        <div>
                            <div class="xs" style="opacity:0.85;">${nextItem.kind === 'exam' ? 'Môn thi' : 'Hạn nộp'} gần nhất, ${esc(vnDate(nextItem.date))}${nextItem.time ? ` lúc ${esc(nextItem.time)}` : ''}</div>
                            <div class="fw-800">${esc(nextItem.title)}</div>
                        </div>
                        <div style="text-align:right;" class="tabular">
                            <div style="font-size:22px;font-weight:800;line-height:1;">${esc(nextItem.cd.label)}</div>
                            <div class="xs fw-700">${esc(nextItem.cd.unit || '')}</div>
                        </div>
                    </div>
                ` : ''}
            </section>

            <div class="row-between" style="margin-bottom:14px;">
                <div class="row">
                    <select class="select" id="exSemSel" aria-label="Học kỳ" style="width:auto;min-width:136px;font-weight:700;">
                        ${semesters.map((s) => `<option value="${esc(s.semesterId)}" ${s.semesterId === state.semesterId ? 'selected' : ''}>${esc(semesterShortLabel(s))}</option>`).join('')}
                    </select>
                    <div class="segmented">
                        <button class="seg-btn ${state.filter === 'all' ? 'active' : ''}" data-flt="all">Tất cả ${upcomingExams.filter((x) => !x.cd.past).length + tasks.length}</button>
                        <button class="seg-btn ${state.filter === 'exam' ? 'active' : ''}" data-flt="exam">Lịch thi ${upcomingExams.filter((x) => !x.cd.past).length}</button>
                        <button class="seg-btn ${state.filter === 'task' ? 'active' : ''}" data-flt="task">Hạn nộp ${tasks.length}</button>
                    </div>
                </div>
                <div class="row">
                    <div class="segmented">
                        <button class="seg-btn ${state.view === 'list' ? 'active' : ''}" data-v="list">Danh sách</button>
                        <button class="seg-btn ${state.view === 'month' ? 'active' : ''}" data-v="month">Tháng</button>
                    </div>
                    <button class="btn btn-primary btn-sm" id="btnAddEx">${icon('plus')} Lịch thi</button>
                    <button class="btn btn-soft btn-sm" id="btnAddTask">${icon('plus')} Hạn nộp</button>
                </div>
            </div>

            <div id="exBody"></div>
        `;
        renderIcons(container);

        container.querySelector('#btnOcrExam').onclick = () => navigate('ocr', { type: 'exam' });
        container.querySelector('#btnExIcs').onclick = () => exportIcsCalendar(state.semesterId).then(() => toast('Đã xuất file lịch .ics!', 'success'));
        if (faculty.length) {
            const panel = document.createElement('details');
            panel.className = 'card';
            panel.innerHTML = `<summary>Khoa bố trí · ${faculty.length} học phần chưa có lịch</summary>
                ${faculty.map(c=>`<p>${esc(c.ma_hp)} · ${esc(c.ten_mon)} · Nhóm ${esc(c.nhom)} · ${esc(c.tin_chi)} TC · ${esc(c.hinh_thuc)}</p>`).join('')}`;
            container.prepend(panel);
        }
        container.querySelector('#btnAddEx').onclick = () => openExamModal(null);
        container.querySelector('#btnAddTask').onclick = () => navigate('reminders', { add: 'reminder' });
        container.querySelector('#exSemSel').onchange = (e) => { state.semesterId = e.target.value; paint(); };
        container.querySelectorAll('[data-flt]').forEach((b) => { b.onclick = () => { state.filter = b.dataset.flt; paint(); }; });
        container.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { state.view = b.dataset.v; paint(); }; });

        const body = container.querySelector('#exBody');

        if (!exams.length && !tasks.length) {
            body.innerHTML = `
                <div class="card empty-state">
                    <div class="empty-icon">${icon('clock-alert')}</div>
                    <h4>Chưa có lịch thi nào</h4>
                    <p>Chụp màn hình lịch thi trên QLHT, hoặc chép cả bảng rồi dán. Ứng dụng tự đọc môn, ngày, giờ và phòng thi.</p>
                    <div class="row" style="justify-content:center;">
                        <button class="btn btn-primary" id="empOcrEx">${icon('camera')} Quét ảnh lịch thi</button>
                        <button class="btn btn-soft" id="empPasteEx">${icon('clipboard-paste')} Dán từ QLHT</button>
                        <button class="btn btn-soft" id="empAddEx">${icon('plus')} Thêm thủ công</button>
                    </div>
                </div>
            `;
            renderIcons(body);
            body.querySelector('#empOcrEx').onclick = () => navigate('ocr', { type: 'exam' });
            body.querySelector('#empPasteEx').onclick = () => navigate('ocr', { type: 'exam', paste: true });
            body.querySelector('#empAddEx').onclick = () => openExamModal(null);
            return;
        }

        if (state.view === 'month') {
            const yr = state.monthDate.getFullYear();
            const mo = state.monthDate.getMonth();
            const first = new Date(yr, mo, 1);
            const startOffset = (first.getDay() + 6) % 7;
            const daysInMonth = new Date(yr, mo + 1, 0).getDate();
            const cells = [];
            for (let i = 0; i < startOffset; i++) cells.push('<div class="month-cell other"></div>');
            const todayStr = localIso();
            for (let d = 1; d <= daysInMonth; d++) {
                const iso = `${yr}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                const dayExams = state.filter === 'task' ? [] : exams.filter((e) => e.examDate === iso);
                const dayTasks = state.filter === 'exam' ? [] : tasks.filter((t) => String(t.dueDate || '').slice(0, 10) === iso);
                cells.push(`
                    <div class="month-cell ${iso === todayStr ? 'today' : ''}">
                        <div class="fw-700 tabular">${d}</div>
                        ${dayExams.map((e) => `<div class="month-dot ${e.status === 'completed' ? 'done' : ''}" data-ex="${esc(e.examId)}" title="${esc(e.courseName)}">${esc(e.startTime || '')} ${esc(e.courseName)}</div>`).join('')}
                        ${dayTasks.map((t) => `<div class="month-dot task" data-task="${esc(t.reminderId)}" title="${esc(t.title)}">${esc(t.title)}</div>`).join('')}
                    </div>
                `);
            }
            body.innerHTML = `
                <div class="card">
                    <div class="row-between" style="margin-bottom:12px;">
                        <button class="btn btn-outline btn-icon btn-sm" id="moPrev">${icon('chevron-left')}</button>
                        <strong>Tháng ${mo + 1}/${yr}</strong>
                        <button class="btn btn-outline btn-icon btn-sm" id="moNext">${icon('chevron-right')}</button>
                    </div>
                    <div class="month-grid">
                        ${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((h) => `<div class="month-head">${h}</div>`).join('')}
                        ${cells.join('')}
                    </div>
                </div>
            `;
            renderIcons(body);
            body.querySelectorAll('[data-task]').forEach((el) => { el.onclick = () => navigate('reminders', { open: el.dataset.task }); });
            body.querySelector('#moPrev').onclick = () => { state.monthDate = new Date(yr, mo - 1, 1); paint(); };
            body.querySelector('#moNext').onclick = () => { state.monthDate = new Date(yr, mo + 1, 1); paint(); };
            body.querySelectorAll('[data-ex]').forEach((el) => {
                el.onclick = () => openExamModal(exams.find((x) => x.examId === el.dataset.ex));
            });
            return;
        }

        // Danh sách chung: lịch thi và hạn nộp xếp theo ngày gần nhất.
        const rows = [
            ...(state.filter === 'task' ? [] : exams.map((e) => ({ kind: 'exam', e, date: e.examDate || '', time: e.startTime || '', cd: formatCountdown(e.examDate, e.startTime, e.endTime), done: examDone(e) }))),
            ...(state.filter === 'exam' ? [] : tasks.map((t) => {
                const date = String(t.dueDate || '').slice(0, 10);
                const time = String(t.dueDate || '').slice(11, 16);
                return { kind: 'task', t, date, time, cd: formatCountdown(date, time), done: false };
            })),
        ].sort((a, b) => ((a.date || '9999') + (a.time || '99')).localeCompare((b.date || '9999') + (b.time || '99')));
        const groups = [
            ['Quá hạn, chưa đánh dấu xong', rows.filter((x) => x.kind === 'task' && x.cd.past)],
            ['7 ngày tới', rows.filter((x) => !x.done && !x.cd.past && x.date && daysUntil(x.date) <= 7)],
            ['Sau đó', rows.filter((x) => !x.done && !x.cd.past && (!x.date || daysUntil(x.date) > 7))],
            ['Đã thi', rows.filter((x) => x.kind === 'exam' && (x.done || x.cd.past)).reverse()],
        ];
        const tight = state.filter === 'task' ? [] : tightExams(exams);

        const examCard = ({ e, cd, done }) => {
            const warns = [...new Set(conflictsMap[e.examId] || [])];
            const over = done || cd.past;
            const length = e.startTime && e.endTime ? minutesBetween(e.startTime, e.endTime) : 0;
            return `
                <article class="exam-card ${over ? 'is-over' : ''}">
                    <div class="exam-badge-box ${over ? 'green' : cd.urgency}"><strong>${e.status === 'absent' ? '–' : over ? '✓' : esc(cd.label)}</strong><span>${e.status === 'absent' ? 'VẮNG' : over ? 'ĐÃ THI' : esc(cd.unit || '')}</span></div>
                    <div class="exam-main">
                        <button class="exam-open" data-ex="${esc(e.examId)}"><strong>${esc(e.courseName)}</strong><span class="small">${esc(vnDate(e.examDate))}${e.startTime ? ` lúc ${esc(e.startTime)}` : ''}${length > 0 ? ` (${length} phút)` : ''}${e.classroom ? `, phòng ${esc(e.classroom)}` : ''}</span>
                        <span class="small muted">${[e.examType || 'Cuối kỳ', e.examMethod, e.sbd && `SBD ${e.sbd}`, e.examGroup && `nhóm thi ${e.examGroup}`, e.sessionLabel].filter(Boolean).map(esc).join(', ')}</span></button>
                        ${e.notes && !over ? `<p class="small exam-note">${esc(e.notes)}</p>` : ''}
                        ${over ? '' : warns.map((w) => `<div class="warn-strip small">${icon('alert-triangle')}<span>${esc(w)}</span></div>`).join('')}
                        ${over ? '' : `<div class="row exam-acts"><button class="btn btn-soft btn-sm" data-prep>${icon('sparkles')} Ôn thi</button><button class="btn btn-soft btn-sm" data-need>${icon('target')} Cần đạt</button>${e.classroom ? `<button class="btn btn-outline btn-sm" data-room="${esc(e.classroom)}" aria-label="Xem phòng ${esc(e.classroom)} trên bản đồ">${icon('map-pin')} Phòng</button>` : ''}</div>`}
                    </div>
                    ${cd.past && !done ? '' : `<button class="btn btn-outline btn-icon btn-sm" data-toggle-ex="${esc(e.examId)}" aria-label="${done ? 'Bỏ đánh dấu đã thi' : 'Đánh dấu đã thi'}">${icon(done ? 'check-square' : 'square')}</button>`}
                </article>`;
        };
        const taskCard = ({ t, cd }) => `
            <article class="exam-card">
                <div class="exam-badge-box ${cd.past ? 'red' : cd.urgency}"><strong>${cd.past ? '!' : esc(cd.label)}</strong><span>${cd.past ? 'TRỄ' : esc(cd.unit || '')}</span></div>
                <div class="exam-main"><button class="exam-open" data-task="${esc(t.reminderId)}"><strong>${esc(t.title)}</strong><span class="small">${t.dueDate ? `Hạn ${esc(vnDate(t.dueDate))}${t.dueDate.slice(11, 16) ? ` lúc ${esc(t.dueDate.slice(11, 16))}` : ''}` : 'Chưa đặt hạn'}</span>${t.subject ? `<span class="small muted">${esc(t.subject)}</span>` : ''}</button></div>
                <button class="btn btn-outline btn-icon btn-sm" data-done-rm="${esc(t.reminderId)}" aria-label="Đánh dấu đã xong">${icon('square')}</button>
            </article>`;

        body.innerHTML = `
            <div class="stack">
                ${tight.length ? `<div class="warn-strip small">${icon('alert-triangle')}<span>${tight.slice(0, 5).map((x) => `${esc(x.a.courseName)} và ${esc(x.b.courseName)} thi ${x.gap ? 'hai ngày liền nhau' : 'cùng một ngày'} (${esc(vnDate(x.b.examDate))})`).join('. ')}. Nên ôn trước môn thi sau.</span></div>` : ''}
                ${groups.filter(([, list]) => list.length).map(([title, list]) => `<h3 class="exam-group">${title}</h3>${list.map((x) => (x.kind === 'exam' ? examCard(x) : taskCard(x))).join('')}`).join('') || '<div class="card empty-state"><p>Không có mục nào ở đây.</p></div>'}
            </div>`;
        renderIcons(body);
        body.querySelectorAll('[data-prep]').forEach((el) => { el.onclick = () => navigate('study', { tab: 'exam_prep' }); });
        body.querySelectorAll('[data-need]').forEach((el) => { el.onclick = () => navigate('targets'); });
        body.querySelectorAll('[data-room]').forEach((el) => { el.onclick = () => navigate('campus', { room: el.dataset.room }); });
        body.querySelectorAll('[data-task]').forEach((el) => { el.onclick = () => navigate('reminders', { open: el.dataset.task }); });

        body.querySelectorAll('[data-toggle-ex]').forEach((btn) => {
            btn.onclick = async (ev) => {
                ev.stopPropagation();
                const ex = exams.find((x) => x.examId === btn.dataset.toggleEx);
                if (!ex) return;
                ex.status = ex.status === 'completed' ? 'upcoming' : 'completed';
                await putItem('examinations', ex);
                paint();
            };
        });
        body.querySelectorAll('[data-done-rm]').forEach((btn) => {
            btn.onclick = async () => {
                const rm = tasks.find((x) => x.reminderId === btn.dataset.doneRm);
                if (!rm) return;
                rm.isCompleted = true;
                await putItem('reminders', rm);
                toast('Đã đánh dấu hoàn thành!', 'success');
                paint();
            };
        });
        body.querySelectorAll('[data-ex]').forEach((el) => {
            el.onclick = () => openExamModal(exams.find((x) => x.examId === el.dataset.ex));
        });
    }

    await paint();
    if (params.add === 'exam') openExamModal(null);
    if (params.open) {
        const item = (await getAll('examinations')).find((x) => x.examId === params.open);
        if (item) openExamModal(item);
    }
}
