/**
 * UED Calculate Timetable View (Thời khóa biểu: Ngày / Tuần / Tất cả học kỳ)
 * Matches Screenshot 2: Dotted blue hero with interactive week-bar strip,
 * strict individual studyWeeks filtering, conflict detection, and ICS export.
 */
import { courseKey } from '../hub/courses.js';
import { deleteItem, getAll, getCurrentSemester, putItem, uid } from '../db.js';
import { decodeUedRoom } from '../ued-campus.js';
import {
    PERIODS, currentWeekNumber, detectConflicts, parseNumberList, shortDayLabel,
    toMinutes, vnDayFromDate, weekdayLabel,
} from '../calc-engine.js';
import { exportIcsCalendar } from '../backup.js';
import { addDays, allMeetings, changeNote, classesOn, dayOff, dayTitle, examDone, fromIso, localIso, meetsInWeek, nextClass, vnDate } from '../hub/agenda.js';
import { bindChangePanel, bindHolidayCard, changePanel, holidayCard, holidayToAsk, openDaysOff, skippedRows } from '../hub/days-off.js';
import { agendaRow, markClashes } from '../hub/agenda-view.js';
import {
    attachCourseAutocomplete, closeModal, confirmDialog, esc,
    icon, openModal, renderIcons, semesterShortLabel, toast,
} from '../ui.js';

const DAYS = [2, 3, 4, 5, 6, 7, 8];

/** Lịch gửi sang máy chủ: mỗi nhóm buổi cùng thứ, giờ, phòng là một dòng, đã bỏ buổi nghỉ và thêm buổi dời. */
export function feedClasses(classes, sem) {
    const row = (c, extra) => ({ id: c.timetableId, name: c.courseName, day: c.weekday, start: c.startTime, end: c.endTime, room: c.classroom, lecturer: c.lecturer, ...extra });
    if (!sem?.weekStartDate) return classes.map((c) => row(c, { weeks: c.studyWeeks?.length ? c.studyWeeks : Array.from({ length: Number(sem?.totalWeeks) || 16 }, (_, i) => i + 1) }));
    const map = new Map();
    allMeetings(classes, sem).forEach((m) => {
        const key = m.change ? `${m.timetableId}-${m.change.date}` : m.timetableId;
        if (!map.has(key)) map.set(key, row(m, { id: key, weeks: [] }));
        map.get(key).weeks.push(currentWeekNumber(sem.weekStartDate, fromIso(m.date)));
    });
    return [...map.values()];
}

/** Xếp các buổi trùng giờ thành cột cạnh nhau để không che nhau. */
export function lanes(items) {
    const list = items.map((c) => { const from = toMinutes(c.startTime) || 420; return { c, from, to: toMinutes(c.endTime) || from + 50, lane: 0, of: 1 }; }).sort((a, b) => a.from - b.from);
    let group = [];
    let end = -1;
    const close = () => { const of = Math.max(1, ...group.map((x) => x.lane + 1)); group.forEach((x) => { x.of = of; }); group = []; };
    list.forEach((x) => {
        if (x.from >= end) close();
        while (group.some((y) => y.lane === x.lane && y.to > x.from)) x.lane += 1;
        group.push(x);
        end = Math.max(group.length > 1 ? end : -1, x.to);
    });
    close();
    return list;
}

const BLOCK_COLORS = ['#E8F0FF', '#EEE8FF', '#FEF5DC', '#FDE8EA', '#DCF4EE', '#E6F4FE'];
const BORDER_COLORS = ['#2455D6', '#7C5CFA', '#D99316', '#E05252', '#16A085', '#0284C7'];

function abbreviateCourse(name) {
    const clean = String(name || '').trim();
    if (clean.length <= 12) return clean;
    const stop = new Set(['va', 'cua', 'cho', 'voi', 'trong', 've', 'cac', 'co', 'ban']);
    const words = clean.split(/\s+/).filter(Boolean);
    const abbr = words
        .filter((w) => {
            const plain = w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
            return !stop.has(plain);
        })
        .map((w) => (/^[IVX]+$/i.test(w) ? w.toUpperCase() : w[0].toUpperCase()))
        .join('');
    return abbr.length >= 2 ? abbr : clean.slice(0, 8);
}

export async function openCalendarSyncModal(semesterId = null) {
    const [semesters, classesAll, examsAll] = await Promise.all([
        getAll('semesters'),
        getAll('timetables'),
        getAll('examinations'),
    ]);
    const sem = semesterId ? semesters.find((s) => s.semesterId === semesterId) : (semesters.find((s) => s.isCurrent) || semesters[0]);
    const classes = sem ? classesAll.filter((c) => c.semesterId === sem.semesterId) : classesAll;
    const exams = sem ? examsAll.filter((e) => e.semesterId === sem.semesterId) : examsAll;
    const savedToken = localStorage.getItem('uedcalc_cal_token') || '';
    const savedUrl = savedToken ? `${location.origin}/cal/${savedToken}.ics` : '';

    const schedulePayload = {
        week_start: (sem && sem.weekStartDate) || '2026-08-17',
        classes: feedClasses(classes, sem),
        exams: exams.map((e) => ({
            id: e.examId,
            name: e.courseName,
            end: e.endTime,
            at: e.examDate ? `${e.examDate}T${e.startTime || '07:30'}` : '',
            room: e.classroom,
            hinh_thuc: e.examMethod,
        })),
    };

    openModal({
        title: 'Đồng bộ lịch học & lịch thi',
        html: `
            <div class="stack">
                <div class="card" style="padding:14px;">
                    <div class="fw-800 small" style="margin-bottom:6px;">1. Tải file .ics (Hoạt động offline)</div>
                    <p class="xs muted" style="margin:0 0 10px;">Giữ nguyên từng tuần học rời rạc, mở trực tiếp trên Google Calendar, Apple Calendar hoặc Outlook.</p>
                    <button class="btn btn-primary btn-sm" id="btnModalIcs">${icon('download')} Tải ued-calculate-lich-hoc.ics</button>
                </div>

                <div class="card" style="padding:14px;">
                    <div class="fw-800 small" style="margin-bottom:6px;">2. Liên kết đăng ký tự động (Webcal / QR)</div>
                    <p class="xs muted" style="margin:0 0 8px;">Tạo URL riêng tư để dán vào <strong>Google Calendar → Thêm lịch khác → Từ URL</strong>.</p>
                    <div class="row" style="flex-wrap:nowrap;margin-bottom:8px;">
                        <input class="input xs" id="calSubUrl" readonly value="${esc(savedUrl)}" placeholder="Chưa tạo liên kết..." />
                        <button class="btn btn-outline btn-sm" id="btnCopyCal" ${savedUrl ? '' : 'disabled'}>Sao chép</button>
                    </div>
                    <div class="row" style="gap:8px;">
                        <button class="btn btn-soft btn-sm" id="btnMakeCalFeed">${icon('link')} ${savedUrl ? 'Tạo lại URL' : 'Tạo liên kết'}</button>
                        <button class="btn btn-danger btn-sm" id="btnRevokeCalFeed" ${savedUrl ? '' : 'hidden'}>Thu hồi</button>
                    </div>
                    <div id="calQrBox" style="margin-top:10px;display:flex;justify-content:center;"></div>
                </div>

                <div class="card" style="padding:14px;">
                    <div class="fw-800 small" style="margin-bottom:6px;">3. Đồng bộ Google Calendar (OAuth tùy chọn)</div>
                    <div id="gcalStatusBox" class="xs muted">Đang kiểm tra cấu hình Google OAuth...</div>
                </div>
            </div>
        `,
        onMount: (root) => {
            const drawQr = (url) => {
                const qrBox = root.querySelector('#calQrBox');
                qrBox.innerHTML = '';
                if (!url || !window.qrcode) return;
                try {
                    const qr = window.qrcode(0, 'M');
                    qr.addData(url);
                    qr.make();
                    qrBox.innerHTML = qr.createImgTag(3, 6);
                } catch (_e) { /* ignore */ }
            };
            if (savedUrl) drawQr(savedUrl);

            root.querySelector('#btnModalIcs').onclick = () => exportIcsCalendar(semesterId).then(() => toast('Đã xuất file lịch .ics!', 'success'));
            root.querySelector('#btnCopyCal').onclick = async () => {
                const v = root.querySelector('#calSubUrl').value;
                if (!v) return;
                try { await navigator.clipboard.writeText(v); toast('Đã sao chép URL lịch!', 'success'); }
                catch (_e) { toast('Hãy chọn và sao chép thủ công URL ở ô trên.', 'info'); }
            };
            root.querySelector('#btnMakeCalFeed').onclick = async () => {
                try {
                    const res = await fetch('/api/calendar/feed', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ schedule: schedulePayload, previous: localStorage.getItem('uedcalc_cal_token') || '' }),
                    });
                    const json = await res.json();
                    if (!json.token) throw new Error(json.error || 'Không tạo được URL');
                    localStorage.setItem('uedcalc_cal_token', json.token);
                    root.querySelector('#calSubUrl').value = json.https;
                    root.querySelector('#btnCopyCal').disabled = false;
                    root.querySelector('#btnRevokeCalFeed').hidden = false;
                    drawQr(json.https);
                    toast('Đã tạo liên kết đăng ký lịch!', 'success');
                } catch (err) {
                    toast(err.message || 'Đang ngoại tuyến — hãy dùng tải file .ics.', 'error');
                }
            };
            root.querySelector('#btnRevokeCalFeed').onclick = async () => {
                const tok = localStorage.getItem('uedcalc_cal_token') || '';
                if (!tok) return;
                await fetch('/api/calendar/feed/revoke', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ token: tok }),
                }).catch(() => {});
                localStorage.removeItem('uedcalc_cal_token');
                root.querySelector('#calSubUrl').value = '';
                root.querySelector('#btnCopyCal').disabled = true;
                root.querySelector('#btnRevokeCalFeed').hidden = true;
                root.querySelector('#calQrBox').innerHTML = '';
                toast('Đã thu hồi liên kết lịch.', 'success');
            };

            fetch('/api/calendar/google/status')
                .then((r) => r.json())
                .then((st) => {
                    const box = root.querySelector('#gcalStatusBox');
                    if (st.enabled) {
                        box.innerHTML = `<div class="row"><a class="btn btn-soft btn-sm" href="/api/calendar/google/start">Kết nối Google</a><button class="btn btn-primary btn-sm" id="btnGcalSyncNow">Đồng bộ ngay</button></div>`;
                        box.querySelector('#btnGcalSyncNow').onclick = async () => {
                            const r = await fetch('/api/calendar/google/sync', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ schedule: schedulePayload }),
                            });
                            const j = await r.json();
                            if (r.ok && j.success) toast(`Đã đồng bộ ${j.events} sự kiện lên Google Calendar!`, 'success');
                            else toast(j.error || 'Chưa kết nối Google Calendar.', 'warning');
                        };
                    } else {
                        box.textContent = 'Chưa cấu hình GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET trên server. Bạn vẫn có thể đồng bộ nhanh qua file .ics hoặc URL đăng ký bên trên.';
                    }
                })
                .catch(() => {
                    root.querySelector('#gcalStatusBox').textContent = 'Đang ngoại tuyến — hãy dùng tải file .ics.';
                });
        },
    });
}

export async function renderTimetable(container, navigate, params = {}) {
    const semesters = await getAll('semesters');
    const curSem = await getCurrentSemester();
    const state = {
        semesterId: params.semesterId || curSem?.semesterId || semesters[0]?.semesterId || '',
        view: window.innerWidth <= 820 ? 'week' : 'grid', // week (danh sách) | grid | semester
        week: currentWeekNumber((semesters.find(s=>s.semesterId===params.semesterId)||curSem)?.weekStartDate),
        selectedDay: vnDayFromDate(new Date()),
    };

    function getSem() {
        return semesters.find((s) => s.semesterId === state.semesterId) || curSem;
    }

    function weekDateRange(sem, weekNum) {
        if (!sem?.weekStartDate) return '';
        const start = new Date(`${sem.weekStartDate}T00:00:00`);
        if (Number.isNaN(start.getTime())) return '';
        start.setDate(start.getDate() + (weekNum - 1) * 7);
        const end = new Date(start);
        end.setDate(end.getDate() + 6);
        const f = (d) => `${d.getDate()}/${d.getMonth() + 1}`;
        return `${f(start)} – ${f(end)}`;
    }

    /** Buổi học thật của một tuần, mỗi buổi có `day` là thứ và `date` là ngày. */
    function meetingsOfWeek(classes, sem, w) {
        const start = fromIso(sem?.weekStartDate);
        if (!start) return classes.filter((c) => meetsInWeek(c, w, Number(sem?.totalWeeks) || 16)).map((c) => ({ ...c, day: Number(c.weekday), date: '' }));
        return DAYS.flatMap((d) => { const date = addDays(start, (w - 1) * 7 + d - 2); return classesOn(date, classes, sem).map((c) => ({ ...c, day: d, date: localIso(date) })); });
    }

    function hoursOf(meetings) {
        let mins = 0;
        for (const cl of meetings) {
            const s = toMinutes(cl.startTime) || 0;
            const e = toMinutes(cl.endTime) || s + 50;
            mins += Math.max(0, e - s);
        }
        return (mins / 60).toFixed(1).replace('.', ',');
    }

    function openClassForm(existing = null) {
        const sem = getSem();
        const item = existing || {
            semesterId: sem?.semesterId || '',
            courseCode: '',
            courseName: '',
            classroom: '',
            weekday: state.selectedDay || 2,
            periods: [1, 2, 3],
            startTime: '07:00',
            endTime: PERIODS[3][1],
            studyWeeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
            lecturer: '',
            classType: 'Lý thuyết',
            notes: '',
        };
        openModal({
            title: existing ? 'Chỉnh sửa buổi học' : 'Thêm buổi học mới',
            html: `
                <form id="ttForm" class="stack">
                    <div class="form-grid">
                        <div class="field" style="grid-column:1/-1;"><label>Tên học phần *</label><input class="input" id="fCourseName" required value="${esc(item.courseName)}" placeholder="Gõ để tìm học phần UED..." /></div>
                        <div class="field"><label>Mã học phần</label><input class="input tabular" id="fCode" value="${esc(item.courseCode)}" /></div>
                        <div class="field"><label>Phòng học</label><input class="input" id="fRoom" value="${esc(item.classroom)}" placeholder="D5-404 / TC-207" /></div>
                        <div class="field"><label>Thứ trong tuần</label>
                            <select class="select" id="fDay">
                                ${[2, 3, 4, 5, 6, 7, 8].map((d) => `<option value="${d}" ${Number(item.weekday) === d ? 'selected' : ''}>${weekdayLabel(d)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="field"><label>Loại hình</label>
                            <select class="select" id="fType">
                                <option value="Lý thuyết" ${item.classType === 'Lý thuyết' ? 'selected' : ''}>Lý thuyết</option>
                                <option value="Thực hành" ${item.classType === 'Thực hành' ? 'selected' : ''}>Thực hành</option>
                            </select>
                        </div>
                        <div class="field"><label>Tiết học (vd: 1-3)</label><input class="input tabular" id="fPeriods" value="${esc((item.periods || []).join(','))}" /></div>
                        <div class="field"><label>Tuần học (vd: 1-8, 10)</label><input class="input tabular" id="fWeeks" value="${esc((item.studyWeeks || []).join(','))}" /></div>
                        <div class="field"><label>Giờ bắt đầu</label><input class="input tabular" type="time" id="fStart" value="${esc(item.startTime || '07:00')}" /></div>
                        <div class="field"><label>Giờ kết thúc</label><input class="input tabular" type="time" id="fEnd" value="${esc(item.endTime || '08:45')}" /></div>
                        <div class="field"><label>Nhóm HP</label><input class="input" id="courseGroup" value="${esc(item.courseGroup || item.group || '')}" /></div>
                        <div class="field"><label>Sĩ số</label><input class="input" id="classSize" value="${esc(item.classSize || '')}" /></div>
                        <div class="field"><label>Buổi</label><input class="input" id="sessionLabel" value="${esc(item.sessionLabel || '')}" /></div>
                        <div class="field" style="grid-column:1/-1;"><label>Giảng viên</label><input class="input" id="fLect" value="${esc(item.lecturer || '')}" /></div>
                        <div class="field" style="grid-column:1/-1;"><label>Ghi chú</label><input class="input" id="fNotes" value="${esc(item.notes || '')}" /></div>
                    </div>
                    <div class="row-between">
                        ${existing ? `<button type="button" class="btn btn-danger" id="btnDelTt">${icon('trash-2')} Xóa</button>` : '<span></span>'}
                        <div class="row">
                            <button type="button" class="btn btn-outline" data-modal-close>Hủy</button>
                            <button type="submit" class="btn btn-primary">${icon('save')} Lưu lịch học</button>
                        </div>
                    </div>
                </form>
            `,
            onMount: (root) => {
                attachCourseAutocomplete(root.querySelector('#fCourseName'), (picked) => {
                    root.querySelector('#fCourseName').value = picked.ten_mon;
                    root.querySelector('#fCode').value = picked.ma_hp || '';
                });
                root.querySelector('#fPeriods').addEventListener('change', (e) => {
                    const ps = (parseNumberList(e.target.value, 20) || []).filter((n) => PERIODS[n]);
                    if (ps.length) {
                        root.querySelector('#fStart').value = PERIODS[ps[0]][0];
                        root.querySelector('#fEnd').value = PERIODS[ps[ps.length - 1]][1];
                    }
                });
                const delBtn = root.querySelector('#btnDelTt');
                if (delBtn) {
                    delBtn.onclick = async () => {
                        const ok = await confirmDialog('Xóa buổi học', `Xóa "${item.courseName}" khỏi thời khóa biểu?`, 'Xóa', true);
                        if (!ok) return;
                        await deleteItem('timetables', item.timetableId);
                        closeModal();
                        toast('Đã xóa buổi học', 'success');
                        paint();
                    };
                }
                root.querySelector('#ttForm').onsubmit = async (ev) => {
                    ev.preventDefault();
                    const periods = parseNumberList(root.querySelector('#fPeriods').value, Math.max(...Object.keys(PERIODS).map(Number)));
                    const weeks = parseNumberList(root.querySelector('#fWeeks').value, 30);
                    const from = toMinutes(root.querySelector('#fStart').value);
                    const to = toMinutes(root.querySelector('#fEnd').value);
                    const wrong = !root.querySelector('#fCourseName').value.trim() ? 'Nhập tên học phần.'
                        : !periods ? 'Tiết học chưa đúng. Ghi như 1-3 hoặc 1, 2, 3.'
                            : !weeks ? 'Tuần học chưa đúng. Ghi như 1-8, 10.'
                                : from === null || to === null ? 'Nhập đủ giờ bắt đầu và giờ kết thúc.'
                                    : to <= from ? 'Giờ kết thúc phải sau giờ bắt đầu.' : '';
                    if (wrong) return toast(wrong, 'warning');
                    await putItem('timetables', {
                        ...item,
                        timetableId: existing ? existing.timetableId : uid('tt'),
                        semesterId: existing?.semesterId || sem?.semesterId || state.semesterId,
                        // Đổi sang thứ khác thì các lần nghỉ, dời theo ngày cũ không còn đúng.
                        changes: existing && Number(existing.weekday) === Number(root.querySelector('#fDay').value) ? existing.changes || [] : [],
                        courseCode: root.querySelector('#fCode').value.trim(),
                        courseName: root.querySelector('#fCourseName').value.trim(),
                        classroom: root.querySelector('#fRoom').value.trim(),
                        weekday: Number(root.querySelector('#fDay').value),
                        classType: root.querySelector('#fType').value,
                        periods,
                        startPeriod: periods[0] || null,
                        endPeriod: periods[periods.length - 1] || null,
                        startTime: root.querySelector('#fStart').value,
                        endTime: root.querySelector('#fEnd').value,
                        studyWeeks: weeks,
                        courseGroup: root.querySelector('#courseGroup').value.trim(),
                        classSize: root.querySelector('#classSize').value.trim(),
                        sessionLabel: root.querySelector('#sessionLabel').value.trim(),
                        lecturer: root.querySelector('#fLect').value.trim(),
                        notes: root.querySelector('#fNotes').value.trim(),
                        color: item.color || BLOCK_COLORS[Math.floor(Math.random() * BLOCK_COLORS.length)],
                    });
                    closeModal();
                    toast(existing ? 'Đã cập nhật lịch học' : 'Đã thêm buổi học', 'success');
                    paint();
                };
            },
        });
    }

    function openClassDetail(cl, hasConflict, classes = [], date = '') {
        const sem = semesters.find((s) => s.semesterId === cl.semesterId) || getSem();
        openModal({
            title: cl.courseName,
            html: `
                <div class="stack">
                    ${hasConflict ? `<div class="error-strip">${icon('alert-triangle')} Buổi học này bị trùng giờ với học phần khác trong cùng tuần!</div>` : ''}
                    <div class="grid grid-2" style="gap:10px;">
                        <div><div class="xs muted">Mã học phần</div><div class="fw-700 tabular">${esc(cl.courseCode || '—')}</div></div>
                        <div><div class="xs muted">Phòng học</div><div class="fw-700">${esc(cl.classroom || '—')}${cl.classroom ? (() => { const d = decodeUedRoom(cl.classroom); return d.matched ? `<div class="xs" style="color:var(--accent-text);font-weight:600;">${esc(d.summary)}</div>` : ''; })() : ''}</div></div>
                        <div><div class="xs muted">Thứ / Giờ học</div><div class="fw-700 tabular">${weekdayLabel(cl.weekday)} · ${esc(cl.startTime)}–${esc(cl.endTime)}</div></div>
                        <div><div class="xs muted">Tiết học</div><div class="fw-700 tabular">${cl.periods?.length ? cl.periods.join(', ') : '—'}</div></div>
                        <div style="grid-column:1/-1;"><div class="xs muted">Tuần học thực tế</div><div class="row" style="gap:4px;margin-top:4px;">${(cl.studyWeeks || []).map((w) => `<span class="badge badge-blue tabular">T${w}</span>`).join('') || '<span class="muted small">Chưa giới hạn tuần</span>'}</div></div>
                        <div><div class="xs muted">Nhóm · Sĩ số · Buổi</div>${esc(cl.courseGroup||cl.group||'—')} · ${esc(cl.classSize||'—')} · ${esc(cl.sessionLabel||'—')}</div>
                        <div><div class="xs muted">Giảng viên</div><div class="fw-700">${esc(cl.lecturer || '—')}</div></div>
                        <div><div class="xs muted">Loại hình</div><div class="fw-700">${esc(cl.classType || 'Lý thuyết')}</div></div>
                        ${cl.notes ? `<div style="grid-column:1/-1;"><div class="xs muted">Ghi chú</div><div>${esc(cl.notes)}</div></div>` : ''}
                    </div>
                    ${changePanel(cl, sem, date)}
                    <div class="row-between" style="border-top:1px solid var(--border);padding-top:12px;flex-wrap:wrap;gap:8px;">
                        <button class="btn btn-danger btn-sm" id="btnQuickDel">${icon('trash-2')} Xóa</button>
                        <div class="row" style="gap:6px;">
                            ${cl.classroom ? `<button class="btn btn-soft btn-sm" id="btnQuickMap">${icon('map-pin')} Bản đồ UED</button>` : ''}
                            <button class="btn btn-soft btn-sm" id="btnQuickBook">${icon('notebook')} Sổ môn học</button>
                            <button class="btn btn-soft btn-sm" id="btnQuickAtt">${icon('user-check')} Chuyên cần</button>
                            <button class="btn btn-primary btn-sm" id="btnQuickEdit">${icon('pencil')} Chỉnh sửa</button>
                        </div>
                    </div>
                </div>
            `,
            onMount: (root) => {
                bindChangePanel(root, cl, classes, sem, paint);
                const mapBtn = root.querySelector('#btnQuickMap');
                if (mapBtn) mapBtn.onclick = () => { closeModal(); navigate('campus', { room: cl.classroom }); };
                root.querySelector('#btnQuickBook').onclick = () => { closeModal(); navigate('courses', { c: courseKey(cl) }); };
                root.querySelector('#btnQuickAtt').onclick = () => {
                    closeModal();
                    navigate('study', { tab: 'attendance', courseCode: cl.courseCode || (cl.courseName || '').toLowerCase() });
                };
                root.querySelector('#btnQuickEdit').onclick = () => { closeModal(); openClassForm(cl); };
                root.querySelector('#btnQuickDel').onclick = async () => {
                    const ok = await confirmDialog('Xóa buổi học', `Xóa "${cl.courseName}"?`, 'Xóa', true);
                    if (!ok) return;
                    await deleteItem('timetables', cl.timetableId);
                    closeModal();
                    toast('Đã xóa buổi học', 'success');
                    paint();
                };
            },
        });
    }

    async function paint() {
        const [allClasses, allExams] = await Promise.all([getAll('timetables'), getAll('examinations')]);
        const sem = getSem();
        const semClasses = allClasses.filter((c) => c.semesterId === state.semesterId);
        const totalWeeks = Math.max(16, Number(sem?.totalWeeks || 16), ...semClasses.flatMap((c) => [...(c.studyWeeks || []).map(Number), ...(c.changes || []).filter((x) => x.toDate).map((x) => currentWeekNumber(sem?.weekStartDate, fromIso(x.toDate)))]));
        state.week = Math.min(totalWeeks, Math.max(1, state.week));
        // Buổi đã báo nghỉ hoặc dời thì hết trùng ở tuần đó.
        const changed = (id, iso) => (semClasses.find((c) => c.timetableId === id)?.changes || []).some((x) => x.date === iso);
        const conflicts = detectConflicts(semClasses).map((cf) => {
            const start = fromIso(sem?.weekStartDate);
            if (!start || !cf.sharedWeeks.length) return cf;
            const left = cf.sharedWeeks.filter((w) => { const iso = localIso(addDays(start, (w - 1) * 7 + cf.weekday - 2)); return !dayOff(iso, sem) && !changed(cf.aId, iso) && !changed(cf.bId, iso); });
            return left.length ? { ...cf, sharedWeeks: left } : null;
        }).filter(Boolean);
        const conflictIds = new Set(conflicts.flatMap((cf) => [cf.aId, cf.bId]));
        const weekClasses = meetingsOfWeek(semClasses, sem, state.week);
        const holiday = semClasses.length ? holidayToAsk(semClasses, sem) : null;
        const weekStart = fromIso(sem?.weekStartDate) && addDays(fromIso(sem.weekStartDate), (state.week - 1) * 7);
        const upcoming = nextClass(allClasses, sem);
        const weekHours = hoursOf(weekClasses);
        const hasSunday = weekClasses.some((c) => c.day === 8);
        const now = new Date();
        const todayVn = vnDayFromDate(now);
        const nowMin = now.getHours() * 60 + now.getMinutes();

        // Compute week bar heights based on study hours
        // 0 khi hôm nay nằm ngoài học kỳ: chưa bắt đầu hoặc đã qua tuần cuối.
        const rawWeek = currentWeekNumber(sem?.weekStartDate);
        const thisWeek = sem?.weekStartDate && localIso(now) >= sem.weekStartDate && rawWeek <= totalWeeks ? rawWeek : 0;
        const hoursArr = Array.from({ length: totalWeeks }, (_, i) => Number(hoursOf(meetingsOfWeek(semClasses, sem, i + 1)).replace(',', '.')));
        const maxH = Math.max(1, ...hoursArr);

        container.innerHTML = `
            <section class="hero-blue">
                <div class="hero-top-row">
                    <div>
                        <div class="hero-meta">${esc(semesterShortLabel(sem))}, tuần 1 bắt đầu ${sem?.weekStartDate ? esc(vnDate(sem.weekStartDate)) : 'chưa đặt'}</div>
                        <h1 class="hero-title">Lịch học</h1>
                        ${upcoming ? `<div class="small" style="opacity:.94;margin-top:2px;">${upcoming.state === 'now' ? 'Đang học' : 'Buổi tới'}: <strong>${esc(upcoming.courseName)}</strong>, ${esc(dayTitle(upcoming.date).toLowerCase())} lúc ${esc(upcoming.startTime)}${upcoming.classroom ? `, phòng ${esc(upcoming.classroom)}` : ''}</div>` : semClasses.length ? '<div class="small" style="opacity:.94;margin-top:2px;">Không còn buổi học nào trong học kỳ này.</div>' : ''}
                    </div>
                    <div class="row">
                        <button class="hero-pill-btn" data-ocr-tt>${icon('camera')} Quét ảnh</button>
                        <button class="hero-pill-btn" id="btnQrTimetable">${icon('qr-code')} Mã QR</button>
                        <button class="hero-pill-btn" id="btnSyncCal">${icon('calendar-arrow-up')} Đồng bộ lịch</button>
                    </div>
                </div>
                <div class="week-bar-strip" aria-label="Chọn tuần học">
                    ${hoursArr.map((h, i) => {
                        const w = i + 1;
                        const pct = Math.max(22, Math.round((h / maxH) * 100));
                        return `<button class="week-bar-col ${w === state.week ? 'active' : ''} ${h === 0 ? 'empty' : ''}" data-week="${w}" style="height:${pct}%;" title="Tuần ${w}: ${h} giờ" aria-label="Tuần ${w}, ${h} giờ học${w === thisWeek ? ', tuần hiện tại' : ''}"></button>`;
                    }).join('')}
                </div>
                <div class="small fw-600 tabular" style="margin-top:10px;opacity:0.95;">Tuần ${state.week}: ${Number(weekHours.replace(',', '.')) ? `${weekHours} giờ học` : 'không có buổi học'}</div>
            </section>

            <!-- Controls Row -->
            <div class="row-between" style="margin-bottom:14px;">
                <div class="row">
                    <select class="select" id="ttSemSelect" aria-label="Học kỳ" style="width:auto;min-width:140px;font-weight:700;">
                        ${semesters.map((s) => `<option value="${esc(s.semesterId)}" ${s.semesterId === state.semesterId ? 'selected' : ''}>${esc(semesterShortLabel(s))}</option>`).join('')}
                    </select>
                    <button class="btn btn-primary btn-sm" id="btnAddClass">${icon('plus')} Thêm buổi học</button>
                    ${semClasses.length && sem?.weekStartDate ? `<button class="btn btn-soft btn-sm" id="btnDaysOff">${icon('calendar-off')} Ngày nghỉ</button>` : ''}
                </div>
                <div class="segmented">
                    ${[['week', 'Tuần'], ['grid', 'Lưới giờ'], ['semester', 'Theo môn']].map(([v, l]) => `<button class="seg-btn ${state.view === v ? 'active' : ''}" data-view="${v}">${l}</button>`).join('')}
                </div>
            </div>

            ${holidayCard(holiday)}
            ${conflicts.length ? `
                <div class="error-strip" style="margin-bottom:14px;">
                    ${icon('alert-triangle')}
                    <div>
                        <strong>Phát hiện ${conflicts.length} trùng lịch học!</strong>
                        ${conflicts.slice(0, 5).map((cf) => `<div>${esc(cf.aName)} ↔ ${esc(cf.bName)} (${weekdayLabel(cf.weekday)}${cf.sharedWeeks.length ? `, tuần ${cf.sharedWeeks.join(', ')}` : ''})</div>`).join('')}${conflicts.length > 5 ? `<div>và ${conflicts.length - 5} chỗ trùng khác</div>` : ''}
                    </div>
                </div>
            ` : ''}

            <div id="ttBody"></div>
        `;
        renderIcons(container);

        if (holiday) bindHolidayCard(container.querySelector('#holidayCard'), holiday, semClasses, sem, paint);
        const offBtn = container.querySelector('#btnDaysOff');
        if (offBtn) offBtn.onclick = () => openDaysOff(semClasses, sem, paint);
        container.querySelector('[data-ocr-tt]').onclick = () => navigate('ocr', { type: 'timetable' });
        container.querySelector('#btnSyncCal').onclick = () => openCalendarSyncModal(state.semesterId);
        container.querySelector('#btnQrTimetable').onclick = () => {
            const summaryLines = [
                `UED Calculate - TKB Tuan ${state.week} (${semesterShortLabel(sem)})`,
                ...weekClasses.slice(0, 10).map((c) => `${shortDayLabel(c.day)} ${c.startTime}-${c.endTime}: ${c.courseName} (${c.classroom || '-'})`),
            ];
            const plain = summaryLines.join('\n').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
            openModal({
                title: `Mã QR tóm tắt TKB Tuần ${state.week}`,
                html: `
                    <div class="stack" style="align-items:center;text-align:center;">
                        <div class="qr-share-box" id="ttQrShare"></div>
                        <pre class="xs muted" style="text-align:left;width:100%;white-space:pre-wrap;background:var(--muted);padding:10px;border-radius:12px;margin:0;">${esc(summaryLines.join('\n'))}</pre>
                        <div class="xs muted">Mã QR tạo trực tiếp trên thiết bị (ngoại tuyến) — không gửi dữ liệu lên máy chủ.</div>
                    </div>
                `,
                onMount: (root) => {
                    const box = root.querySelector('#ttQrShare');
                    if (window.qrcode && box) {
                        try {
                            const qr = window.qrcode(0, 'L');
                            qr.addData(plain.slice(0, 650));
                            qr.make();
                            box.innerHTML = qr.createImgTag(4, 8);
                        } catch (_e) {
                            box.textContent = 'Nội dung quá dài để tạo mã QR.';
                        }
                    } else if (box) {
                        box.textContent = 'Thư viện QR chưa sẵn sàng.';
                    }
                },
            });
        };
        container.querySelector('#btnAddClass').onclick = () => openClassForm(null);
        container.querySelector('#ttSemSelect').onchange = (e) => { state.semesterId = e.target.value; state.week = currentWeekNumber(getSem()?.weekStartDate); paint(); };
        container.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => { state.view = b.dataset.view; paint(); }; });
        container.querySelectorAll('[data-week]').forEach((b) => { b.onclick = () => { state.week = Number(b.dataset.week); paint(); }; });

        const body = container.querySelector('#ttBody');

        if (!semClasses.length) {
            body.innerHTML = `
                <div class="card empty-state">
                    <div class="empty-icon">${icon('calendar-days')}</div>
                    <h4>Chưa có thời khóa biểu cho học kỳ này</h4>
                    <p>Chụp màn hình thời khóa biểu trên QLHT, hoặc chép cả bảng rồi dán. Ứng dụng tự xếp thứ, tiết và tuần học.</p>
                    <div class="row" style="justify-content:center;">
                        <button class="btn btn-primary" id="empOcr">${icon('camera')} Quét ảnh TKB</button>
                        <button class="btn btn-soft" id="empPaste">${icon('clipboard-paste')} Dán từ QLHT</button>
                        <button class="btn btn-soft" id="empAdd">${icon('plus')} Thêm thủ công</button>
                    </div>
                </div>
            `;
            renderIcons(body);
            body.querySelector('#empOcr').onclick = () => navigate('ocr', { type: 'timetable' });
            body.querySelector('#empPaste').onclick = () => navigate('ocr', { type: 'timetable', paste: true });
            body.querySelector('#empAdd').onclick = () => openClassForm(null);
            return;
        }

        if (state.view === 'semester') {
            // Group by course code/name -> total sessions & weeks
            const grouped = new Map();
            semClasses.forEach((cl) => {
                const k = cl.courseCode || cl.courseName;
                if (!grouped.has(k)) grouped.set(k, { name: cl.courseName, code: cl.courseCode, sessions: 0, entries: [] });
                const g = grouped.get(k);
                g.sessions += sem?.weekStartDate ? allMeetings([cl], sem).length : cl.studyWeeks?.length || Number(sem?.totalWeeks) || 16;
                g.entries.push(cl);
            });
            const emptyWeeks = hoursArr.map((h, i) => (h === 0 ? i + 1 : null)).filter(Boolean);
            body.innerHTML = `
                <div class="stack">
                    ${emptyWeeks.length ? `<div class="card small"><strong>Tuần không có lịch học / nghỉ:</strong> ${emptyWeeks.map((w) => `<span class="badge badge-muted tabular">T${w}</span>`).join(' ')}</div>` : ''}
                    <div class="table-wrap">
                        <table class="data-table">
                            <thead><tr><th>Mã HP</th><th>Học phần</th><th>Số buổi</th><th>Lịch chi tiết</th><th>Tuần học</th></tr></thead>
                            <tbody>
                                ${Array.from(grouped.values()).map((g) => `
                                    <tr>
                                        <td class="tabular fw-600">${esc(g.code || '—')}</td>
                                        <td class="fw-700">${esc(g.name)}</td>
                                        <td class="tabular fw-800">${g.sessions}</td>
                                        <td class="small">${g.entries.map((e) => `${shortDayLabel(e.weekday)} ${e.startTime}–${e.endTime} (${esc(e.classroom || '—')})`).join('<br/>')}</td>
                                        <td class="xs tabular">${g.entries.map((e) => (e.studyWeeks || []).join(', ')).join('<br/>')}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
            return;
        }

        const weekNavHtml = `
            <div class="row-between" style="margin-bottom:10px;">
                <button class="btn btn-outline btn-icon btn-sm" id="btnPrevW" aria-label="Tuần trước">${icon('chevron-left')}</button>
                <div style="text-align:center;">
                    <div class="fw-800">Tuần ${state.week}, ${state.week % 2 === 0 ? 'chẵn' : 'lẻ'}</div>
                    <div class="xs muted tabular">${esc(weekDateRange(sem, state.week))}</div>
                </div>
                <div class="row">
                    <button class="btn btn-soft btn-sm" id="btnNowW" ${!thisWeek || state.week === thisWeek ? 'disabled' : ''}>Hiện tại</button>
                    <button class="btn btn-outline btn-icon btn-sm" id="btnNextW" aria-label="Tuần sau">${icon('chevron-right')}</button>
                </div>
            </div>
        `;

        const openRow = (id, date = '') => {
            const cl = semClasses.find((x) => x.timetableId === id);
            if (cl) openClassDetail(cl, conflictIds.has(cl.timetableId), semClasses, date);
        };
        // Lưới giờ trống không giúp gì, nên tuần không có buổi học luôn hiện dạng danh sách.
        if (state.view === 'week' || !weekClasses.length) {
            const days = [2, 3, 4, 5, 6, 7, 8].map((d) => {
                const date = weekStart ? localIso(addDays(weekStart, d - 2)) : '';
                const items = markClashes([
                    ...weekClasses.filter((c) => c.day === d).map((c) => ({
                        kind: 'class', id: c.timetableId, time: c.startTime, end: c.endTime, title: c.courseName, place: c.classroom,
                        note: [changeNote(c), c.lecturer, c.classType === 'Thực hành' && 'thực hành', c.courseGroup && `nhóm ${c.courseGroup}`].filter(Boolean).join(', '),
                        past: date === localIso(now) && (toMinutes(c.endTime) ?? 1440) <= nowMin,
                    })),
                    ...allExams.filter((e) => date && e.examDate === date && !examDone(e)).map((e) => ({
                        kind: 'exam', id: e.examId, time: e.startTime, end: e.endTime, title: e.courseName, place: e.classroom, note: e.examType,
                    })),
                ]).sort((a, b) => (toMinutes(a.time) || 0) - (toMinutes(b.time) || 0));
                return { d, date, items, off: date ? skippedRows(fromIso(date), semClasses, sem) : '' };
            });
            const busy = hoursArr.map((h, i) => (h ? i + 1 : 0)).filter(Boolean);
            const near = busy.filter((w) => w > state.week)[0] || busy.filter((w) => w < state.week).pop();
            body.innerHTML = `
                ${weekNavHtml}
                <div class="card tt-list">
                    ${days.filter((x) => x.items.length || x.off).map((x) => `<section class="ag-day ${x.date === localIso(now) ? 'is-today' : ''}" data-date="${x.date}"><h3>${x.date ? esc(dayTitle(x.date)) : weekdayLabel(x.d)}</h3>${x.items.map(agendaRow).join('')}${x.off}</section>`).join('')}
                    ${weekClasses.length ? (() => { const free = days.filter((x) => !x.items.length && !x.off && x.d < 8); return free.length ? `<p class="small muted ag-later">Trống: ${free.map((x) => weekdayLabel(x.d)).join(', ')}.</p>` : ''; })() : `
                        <div class="row-between tt-empty"><span>Tuần này không có buổi học.</span>${near ? `<button class="btn btn-soft btn-sm" id="btnNearW">Xem tuần ${near}</button>` : ''}</div>`}
                </div>`;
            renderIcons(body);
            body.querySelectorAll('[data-ag]').forEach((el) => {
                el.onclick = () => { const [kind, id, off] = el.dataset.ag.split('|'); if (kind === 'exam') navigate('exams', { open: id }); else openRow(id, off || el.closest('[data-date]')?.dataset.date); };
            });
            const nearB = body.querySelector('#btnNearW');
            if (nearB) nearB.onclick = () => { state.week = near; paint(); };
        } else {
            // Weekly Calendar Grid (6:00–22:00 scaled dynamically to actual class range)
            const days = hasSunday ? [2, 3, 4, 5, 6, 7, 8] : [2, 3, 4, 5, 6, 7];
            const minStart = Math.min(6 * 60, ...weekClasses.map((c) => toMinutes(c.startTime) || 420));
            const maxEnd = Math.max(18 * 60, ...weekClasses.map((c) => toMinutes(c.endTime) || 720));
            const startHour = Math.floor(minStart / 60);
            const endHour = Math.min(23, Math.ceil(maxEnd / 60));
            const totalMins = Math.max(360, (endHour - startHour) * 60);
            const colH = Math.max(460, (endHour - startHour) * 44);
            const courseColorIdx = new Map();
            let cIdx = 0;
            const colorOf = (cl) => {
                const k = cl.courseCode || cl.courseName;
                if (!courseColorIdx.has(k)) courseColorIdx.set(k, cIdx++);
                const i = courseColorIdx.get(k);
                return { bg: cl.color || BLOCK_COLORS[i % BLOCK_COLORS.length], border: BORDER_COLORS[i % BORDER_COLORS.length] };
            };

            const hourLabels = [];
            for (let h = startHour; h <= endHour; h++) {
                const top = (((h - startHour) * 60) / totalMins) * colH;
                hourLabels.push(`<div class="tt-hour-label" style="top:${top}px;">${h}:00</div>`);
            }

            const nowLineTop = (((nowMin - startHour * 60) / totalMins) * colH);
            const showNowLine = state.week === thisWeek && nowMin >= startHour * 60 && nowMin <= endHour * 60;

            body.innerHTML = `
                ${weekNavHtml}
                <div class="tt-grid-wrap">
                    <div class="tt-grid ${hasSunday ? 'has-sun' : ''}">
                        <div class="tt-day-head"></div>
                        ${days.map((d) => `<div class="tt-day-head ${d === todayVn && state.week === thisWeek ? 'today' : ''}"><span class="day-pill">${shortDayLabel(d)}</span></div>`).join('')}
                        <div class="tt-time-axis" style="height:${colH}px;">${hourLabels.join('')}</div>
                        ${days.map((d) => {
                            const items = lanes(weekClasses.filter((c) => c.day === d));
                            const blocks = items.map(({ c: cl, from: sm, to: em, lane, of }) => {
                                const top = ((sm - startHour * 60) / totalMins) * colH;
                                const height = Math.max(38, ((em - sm) / totalMins) * colH);
                                const col = colorOf(cl);
                                const activeNow = showNowLine && d === todayVn && nowMin >= sm && nowMin < em;
                                return `
                                    <div class="tt-block ${activeNow ? 'active-now' : ''} ${of > 1 ? 'conflict' : ''}"
                                         data-cl="${esc(cl.timetableId)}" data-date="${cl.date}"
                                         title="${esc(cl.courseName)} · ${esc(cl.classroom || '')} · ${esc(cl.startTime)}–${esc(cl.endTime)}"
                                         style="top:${top}px;height:${height}px;${of > 1 ? `left:calc(${(lane / of) * 100}% + 2px);right:calc(${((of - lane - 1) / of) * 100}% + 2px);` : ''}background:${col.bg};border-left-color:${col.border};">
                                        <div class="fw-800" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(window.innerWidth <= 820 ? abbreviateCourse(cl.courseName) : cl.courseName)}</div>
                                        <div class="xs tabular" style="opacity:0.85;">${esc(cl.classroom || '')}</div>
                                        <div class="xs tabular" style="opacity:0.7;">${esc(cl.startTime)}–${esc(cl.endTime)}</div>${cl.change ? `<div class="xs">${esc(changeNote(cl))}</div>` : ''}
                                    </div>
                                `;
                            }).join('');
                            return `<div class="tt-col" style="height:${colH}px;">${blocks}${showNowLine && d === todayVn ? `<div class="tt-now-line" style="top:${nowLineTop}px;"></div>` : ''}</div>`;
                        }).join('')}
                    </div>
                </div>
                ${weekStart ? (() => { const off = days.map((d) => skippedRows(addDays(weekStart, d - 2), semClasses, sem)).join(''); return off ? `<div class="card tt-list" style="margin-top:12px;"><div class="ag-day"><h3>Nghỉ hoặc đã dời trong tuần</h3>${off}</div></div>` : ''; })() : ''}
            `;
            renderIcons(body);
            body.querySelectorAll('[data-ag]').forEach((el) => { el.onclick = () => { const [, id, off] = el.dataset.ag.split('|'); openRow(id, off); }; });
            body.querySelectorAll('[data-cl]').forEach((el) => { el.onclick = () => openRow(el.dataset.cl, el.dataset.date); });
        }

        const prev = body.querySelector('#btnPrevW');
        const next = body.querySelector('#btnNextW');
        const nowB = body.querySelector('#btnNowW');
        if (prev) prev.onclick = () => { state.week = Math.max(1, state.week - 1); paint(); };
        if (next) next.onclick = () => { state.week = Math.min(totalWeeks, state.week + 1); paint(); };
        if (nowB) nowB.onclick = () => { state.week = thisWeek; paint(); };

        // Touch swipe gestures (mobile-friendly week/day navigation)
        let swipeX = null;
        body.ontouchstart = (ev) => { swipeX = ev.touches?.[0]?.clientX ?? null; };
        body.ontouchend = (ev) => {
            if (swipeX === null) return;
            const endX = ev.changedTouches?.[0]?.clientX ?? swipeX;
            const dx = endX - swipeX;
            swipeX = null;
            if (Math.abs(dx) < 55) return;
            if (state.view !== 'semester') {
                const nextW = dx < 0 ? Math.min(totalWeeks, state.week + 1) : Math.max(1, state.week - 1);
                if (nextW !== state.week) { state.week = nextW; paint(); }
            }
        };
    }

    await paint();
    if (params.add === 'class') openClassForm(null);
    if (params.open) {
        const all = await getAll('timetables');
        const cl = all.find((x) => x.timetableId === params.open);
        if (cl) openClassDetail(cl, false, all.filter((x) => x.semesterId === cl.semesterId), params.date);
    }
}
