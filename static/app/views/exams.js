/**
 * UED Calculate Examination Management (Lịch thi & Hạn)
 * Matches Screenshot 5: Dotted blue hero with dot timeline, countdown cards,
 * overlap warnings against timetable, 4 views (list, countdown, week, month), and reminders.
 */
import { deleteItem, getAll, getCurrentSemester, putItem, uid } from '../db.js';
import { decodeUedRoom } from '../ued-campus.js';
import { detectExamConflictsWithTimetable, weekdayLabel } from '../calc-engine.js';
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
        view: 'list', // list | countdown | week | month
        filter: 'all', // all | exam | task
        monthDate: new Date(),
    };

    function openExamModal(existing = null) {
        const sem = semesters.find((s) => s.semesterId === state.semesterId) || curSem;
        const item = existing || {
            semesterId: sem?.semesterId || '',
            courseCode: '',
            courseName: '',
            examDate: new Date().toISOString().slice(0, 10),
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
                        const cd = formatCountdown(item.examDate, item.startTime);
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
                                const en = new Date(st.getTime() + 90 * 60000);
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
                    const leads = Array.from(root.querySelectorAll('.leadChk:checked')).map((c) => c.value);
                    await putItem('examinations', {
                        ...item,
                        examId: existing ? existing.examId : uid('ex'),
                        semesterId: sem?.semesterId || state.semesterId,
                        courseCode: root.querySelector('#exCode').value.trim(),
                        courseName: root.querySelector('#exName').value.trim(),
                        examType: root.querySelector('#exType').value,
                        examDate: root.querySelector('#exDate').value,
                        startTime: root.querySelector('#exTime').value,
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
        const conflictsMap = detectExamConflictsWithTimetable(exams, semClasses, sem?.weekStartDate || '');
        const tasks = remindersAll.filter((r) => !r.isCompleted);

        // Unified timeline for hero header
        const upcomingExams = exams.filter((e) => e.status !== 'completed' && e.status !== 'absent').map((e) => ({
            kind: 'exam', id: e.examId, title: e.courseName, date: e.examDate, time: e.startTime,
            room: e.classroom, cd: formatCountdown(e.examDate, e.startTime), raw: e,
        }));
        const upcomingTasks = tasks.filter((t) => t.dueDate).map((t) => {
            const [d, tm] = String(t.dueDate).split('T');
            return { kind: 'task', id: t.reminderId, title: t.title, date: d, time: (tm || '').slice(0, 5), cd: formatCountdown(d, (tm || '').slice(0, 5)), raw: t };
        });

        const merged = [
            ...(state.filter !== 'task' ? upcomingExams : []),
            ...(state.filter !== 'exam' ? upcomingTasks : []),
        ].filter((x) => !x.cd.past).sort((a, b) => (a.date || '').localeCompare(b.date || ''));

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
                        <button class="hero-pill-btn" id="btnOcrExam">${icon('camera')} OCR lịch thi</button>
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
                            <div class="xs" style="opacity:0.85;">Tiếp theo · ${nextItem.kind === 'exam' ? 'Kỳ thi' : 'Hạn nộp'}</div>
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
                    <select class="select" id="exSemSel" style="width:auto;min-width:136px;font-weight:700;">
                        ${semesters.map((s) => `<option value="${esc(s.semesterId)}" ${s.semesterId === state.semesterId ? 'selected' : ''}>${esc(semesterShortLabel(s))}</option>`).join('')}
                    </select>
                    <div class="segmented">
                        <button class="seg-btn ${state.filter === 'all' ? 'active' : ''}" data-flt="all">Tất cả ${upcomingExams.length + upcomingTasks.length}</button>
                        <button class="seg-btn ${state.filter === 'exam' ? 'active' : ''}" data-flt="exam">Thi ${upcomingExams.length}</button>
                        <button class="seg-btn ${state.filter === 'task' ? 'active' : ''}" data-flt="task">BT ${upcomingTasks.length}</button>
                    </div>
                </div>
                <div class="row">
                    <div class="segmented">
                        <button class="seg-btn ${state.view === 'list' ? 'active' : ''}" data-v="list">Danh sách</button>
                        <button class="seg-btn ${state.view === 'countdown' ? 'active' : ''}" data-v="countdown">Đếm ngược</button>
                        <button class="seg-btn ${state.view === 'week' ? 'active' : ''}" data-v="week">Tuần</button>
                        <button class="seg-btn ${state.view === 'month' ? 'active' : ''}" data-v="month">Tháng</button>
                    </div>
                    <button class="btn btn-primary btn-sm" id="btnAddEx">${icon('plus')} Thêm lịch thi</button>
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
        container.querySelector('#exSemSel').onchange = (e) => { state.semesterId = e.target.value; paint(); };
        container.querySelectorAll('[data-flt]').forEach((b) => { b.onclick = () => { state.filter = b.dataset.flt; paint(); }; });
        container.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { state.view = b.dataset.v; paint(); }; });

        const body = container.querySelector('#exBody');

        if (!exams.length && !tasks.length) {
            body.innerHTML = `
                <div class="card empty-state">
                    <div class="empty-icon">${icon('clock-alert')}</div>
                    <h4>Chưa có lịch thi nào</h4>
                    <p>Tải ảnh chụp lịch thi từ cổng thông tin sinh viên để tự nhận diện môn, ngày thi, giờ thi và phòng thi.</p>
                    <div class="row" style="justify-content:center;">
                        <button class="btn btn-primary" id="empOcrEx">${icon('camera')} Quét ảnh lịch thi</button>
                        <button class="btn btn-soft" id="empAddEx">${icon('plus')} Thêm thủ công</button>
                    </div>
                </div>
            `;
            renderIcons(body);
            body.querySelector('#empOcrEx').onclick = () => navigate('ocr', { type: 'exam' });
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
            const todayStr = new Date().toISOString().slice(0, 10);
            for (let d = 1; d <= daysInMonth; d++) {
                const iso = `${yr}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                const dayExams = exams.filter((e) => e.examDate === iso);
                cells.push(`
                    <div class="month-cell ${iso === todayStr ? 'today' : ''}">
                        <div class="fw-700 tabular">${d}</div>
                        ${dayExams.map((e) => `<div class="month-dot ${e.status === 'completed' ? 'done' : ''}" data-ex="${esc(e.examId)}" title="${esc(e.courseName)}">${esc(e.startTime || '')} ${esc(e.courseName)}</div>`).join('')}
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
            body.querySelector('#moPrev').onclick = () => { state.monthDate = new Date(yr, mo - 1, 1); paint(); };
            body.querySelector('#moNext').onclick = () => { state.monthDate = new Date(yr, mo + 1, 1); paint(); };
            body.querySelectorAll('[data-ex]').forEach((el) => {
                el.onclick = () => openExamModal(exams.find((x) => x.examId === el.dataset.ex));
            });
            return;
        }

        if (state.view === 'week') {
            const start = new Date();
            const offset = (start.getDay() + 6) % 7;
            start.setDate(start.getDate() - offset);
            const days = Array.from({ length: 7 }, (_, i) => {
                const d = new Date(start);
                d.setDate(d.getDate() + i);
                return { iso: d.toISOString().slice(0, 10), lbl: `${weekdayLabel(i + 2)} (${d.getDate()}/${d.getMonth() + 1})` };
            });
            body.innerHTML = `
                <div class="stack">
                    ${days.map((d) => {
                        const hit = exams.filter((e) => e.examDate === d.iso);
                        return `
                            <div class="card" style="padding:12px 16px;">
                                <div class="fw-800 small" style="color:${hit.length ? 'var(--blue)' : 'var(--text-2)'};">${d.lbl}</div>
                                ${hit.length ? hit.map((e) => `<div class="row-between" style="margin-top:6px;cursor:pointer;" data-ex="${esc(e.examId)}"><span><strong>${esc(e.courseName)}</strong> · ${esc(e.startTime)} · ${esc(e.classroom || '—')}</span><span class="badge badge-red">${esc(e.examType)}</span></div>`).join('') : '<div class="xs muted">Không có lịch thi</div>'}
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
            body.querySelectorAll('[data-ex]').forEach((el) => {
                el.onclick = () => openExamModal(exams.find((x) => x.examId === el.dataset.ex));
            });
            return;
        }

        if (state.view === 'countdown') {
            body.innerHTML = `
                <div class="grid grid-3">
                    ${upcomingExams.map((x) => `
                        <div class="card" style="text-align:center;cursor:pointer;" data-ex="${esc(x.id)}">
                            <div class="exam-badge-box ${x.cd.urgency}" style="margin:0 auto 10px;max-width:96px;">
                                <strong style="font-size:28px;">${esc(x.cd.label)}</strong>
                                <span>${esc(x.cd.unit || '')}</span>
                            </div>
                            <div class="fw-800">${esc(x.title)}</div>
                            <div class="xs muted tabular">${esc(x.date)} · ${esc(x.time || '')} · ${esc(x.room || '—')}</div>
                        </div>
                    `).join('')}
                </div>
            `;
            body.querySelectorAll('[data-ex]').forEach((el) => {
                el.onclick = () => openExamModal(exams.find((x) => x.examId === el.dataset.ex));
            });
            return;
        }

        // Default: List view grouped into "7 ngày tới", "Sau đó", and "Đã hoàn thành"
        const soon = [];
        const later = [];
        const done = [];
        exams.forEach((e) => {
            const cd = formatCountdown(e.examDate, e.startTime);
            if (['completed', 'absent'].includes(e.status) || cd.past) done.push({ e, cd });
            else if (cd.days !== null && cd.days <= 7) soon.push({ e, cd });
            else later.push({ e, cd });
        });

        const renderExamCard = ({ e, cd }) => {
            const warns = conflictsMap[e.examId] || [];
            const boxClass = e.status === 'completed' ? 'green' : cd.urgency;
            return `
                <div class="exam-card" style="cursor:pointer;" data-ex="${esc(e.examId)}">
                    <div class="exam-badge-box ${boxClass}">
                        <strong>${e.status === 'absent' ? '–' : e.status === 'completed' ? '✓' : esc(cd.label)}</strong>
                        <span>${e.status === 'absent' ? 'VẮNG' : e.status === 'completed' ? 'XONG' : esc(cd.unit || '')}</span>
                    </div>
                    <div style="flex:1;min-width:0;">
                        <div class="xs fw-800" style="color:${boxClass === 'red' ? 'var(--red)' : (boxClass === 'orange' ? '#B46A0D' : 'var(--blue)')};text-transform:uppercase;letter-spacing:0.04em;">${esc(e.examType || 'Cuối kỳ')} · ${esc(e.sessionLabel||'')} ${e.examGroup?' · Nhóm thi '+esc(e.examGroup):''}</div>
                        <div class="fw-800" style="font-size:16px;">${esc(e.courseName)}</div>
                        <div class="small muted tabular">${esc(e.examDate)} · ${esc(e.startTime || '—')} · ${esc(e.classroom || '—')}${e.sbd ? ` · SBD ${esc(e.sbd)}` : ''}${e.examMethod ? ` · ${esc(e.examMethod)}` : ''}</div>
                        ${warns.map((w) => `<div class="warn-strip" style="margin-top:8px;padding:6px 10px;">${icon('alert-triangle')}<span>${esc(w)}</span></div>`).join('')}
                    </div>
                    <button class="btn btn-outline btn-icon btn-sm" data-toggle-ex="${esc(e.examId)}" title="Đánh dấu hoàn thành">${icon(e.status === 'completed' ? 'check-square' : 'square')}</button>
                </div>
            `;
        };

        const taskCards = state.filter === 'exam' ? '' : tasks.map((t) => {
            const [d, tm] = String(t.dueDate || '').split('T');
            const cd = formatCountdown(d, (tm || '').slice(0, 5));
            return `
                <div class="exam-card">
                    <div class="exam-badge-box ${cd.urgency}"><strong>${esc(cd.label)}</strong><span>${esc(cd.unit || '')}</span></div>
                    <div style="flex:1;min-width:0;">
                        <div class="xs fw-800" style="color:var(--accent-text);text-transform:uppercase;">Nhắc nhở / Bài tập</div>
                        <div class="fw-800">${esc(t.title)}</div>
                        <div class="small muted">${esc(t.subject || '')} ${t.dueDate ? `· ${esc(t.dueDate.replace('T', ' ').slice(0, 16))}` : ''}</div>
                    </div>
                    <button class="btn btn-outline btn-icon btn-sm" data-done-rm="${esc(t.reminderId)}" title="Hoàn thành">${icon('square')}</button>
                </div>
            `;
        }).join('');

        body.innerHTML = `
            <div class="stack">
                ${state.filter !== 'task' && soon.length ? `<div class="fw-800 small">7 ngày tới</div>${soon.map(renderExamCard).join('')}` : ''}
                ${taskCards}
                ${state.filter !== 'task' && later.length ? `<div class="fw-800 small" style="margin-top:6px;">Sau đó</div>${later.map(renderExamCard).join('')}` : ''}
                ${state.filter !== 'task' && done.length ? `<div class="fw-800 small muted" style="margin-top:6px;">Đã hoàn thành</div>${done.map(renderExamCard).join('')}` : ''}
            </div>
        `;
        renderIcons(body);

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
}
