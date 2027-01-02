/**
 * UED Calculate Dashboard (Tổng quan học tập)
 * Matches Screenshot 6 & Section 3.1 with real IndexedDB data (zero hardcoded mock records).
 */
import { getAll, getCurrentSemester, getProfile, getSettings } from '../db.js';
import {
    calculateAcademicStats, currentWeekNumber, formatVnNumber,
    toMinutes, vnDayFromDate, weekdayLabel,
} from '../calc-engine.js';
import { esc, icon, loadChart, openModal, renderIcons, semesterFullLabel, toast } from '../ui.js';
import { decodeUedRoom } from '../ued-campus.js';
import { assessRisk } from '../hub/risk-engine.js';
import { initials, signedStudent } from '../hub/session.js';
import { attendanceOf, currentLogs } from '../hub/attendance.js';
import { buildAgenda, classesOn, dayTitle, fromIso, lastClassWeek, localIso, nextClass, vnDate } from '../hub/agenda.js';
import { bindHolidayCard, holidayCard, holidayToAsk } from '../hub/days-off.js';
import { agendaDay, agendaRow, markClashes } from '../hub/agenda-view.js';
import { habitStrip, toggleTick } from '../hub/habits.js';
import { ticksOf } from '../hub/habits-core.js';
import { isDue } from '../hub/srs.js';
import { latestNotice } from '../hub/support.js';
import { backupStrip, bindStart, demoStrip, startCard, startSteps, wantsBackup } from '../hub/start.js';

let miniChart = null;

export async function renderDashboard(container, navigate) {
    const [profile, sem, settings, courses, classesAll, examsAll, reminders, studySessions, attLogs, cards, habits, ticks] = await Promise.all([
        getProfile(),
        getCurrentSemester(),
        getSettings(),
        getAll('student_courses'),
        getAll('timetables'),
        getAll('examinations'),
        getAll('reminders'),
        getAll('study_sessions'),
        getAll('attendance_logs'),
        getAll('flashcards'),
        getAll('habits'),
        getAll('habit_ticks'),
    ]);

    const todayIso = localIso();
    const dueCards = cards.filter((c) => isDue(c, todayIso)).length;
    const todayStudyMins = (studySessions || [])
        .filter((s) => s.completedAt && localIso(new Date(s.completedAt)) === todayIso)
        .reduce((acc, s) => acc + (Number(s.durationMin) || 0), 0);
    const riskyAtt = currentLogs(attLogs, sem).filter((l) => attendanceOf(l).state !== 'ok');

    const stats = calculateAcademicStats(courses, {
        cohort: profile?.cohort,
        programCredits: profile?.programCredits || 130,
        disciplineCanhCao: profile?.disciplineCanhCao,
    });
    const summaryFallback = profile?.summarySnapshot;
    const displayCpa = stats.cpa !== null ? stats.cpa : (summaryFallback?.cpa_4 ?? null);
    const displayCredits = stats.accumulatedCredits > 0 ? stats.accumulatedCredits : (summaryFallback?.accumulated_credits ?? 0);
    const displayClassif = stats.classification || summaryFallback?.classification || 'Chưa có dữ liệu';
    const isSummaryOnly = stats.cpa === null && summaryFallback?.cpa_4 != null;

    const risk = assessRisk({ courses, profile: profile || {}, semester: sem, timetables: classesAll, exams: examsAll, attendance: attLogs });
    const urgent = risk.items.filter((i) => ['critical', 'high'].includes(i.severity));
    const now = new Date();
    const todayVn = vnDayFromDate(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const semClasses = sem ? classesAll.filter((c) => c.semesterId === sem.semesterId) : classesAll;
    const weekNum = currentWeekNumber(sem?.weekStartDate, now);
    const todayClasses = classesOn(now, classesAll, sem);

    let activeClass = null;
    for (const cl of todayClasses) {
        const s = toMinutes(cl.startTime) || 0;
        const e = toMinutes(cl.endTime) || s + 50;
        if (!activeClass && nowMin >= s && nowMin < e) {
            activeClass = { ...cl, state: 'now', minsLeft: e - nowMin };
        } else if (!activeClass && nowMin < s) {
            activeClass = { ...cl, state: 'next', minsLeft: s - nowMin };
        }
    }

    // Build 6h–18h timeline segments
    const startWindow = 6 * 60;
    const spanWindow = 12 * 60;
    const timelineSegs = todayClasses.map((cl, idx) => {
        const s = Math.max(startWindow, Math.min(startWindow + spanWindow, toMinutes(cl.startTime) || 420));
        const e = Math.max(s + 20, Math.min(startWindow + spanWindow, toMinutes(cl.endTime) || s + 90));
        const left = ((s - startWindow) / spanWindow) * 100;
        const width = ((e - s) / spanWindow) * 100;
        return `<div class="day-timeline-seg ${idx % 2 ? 'alt' : ''}" style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%;"></div>`;
    }).join('');
    const pinPct = Math.max(0, Math.min(100, ((nowMin - startWindow) / spanWindow) * 100));

    const agenda = buildAgenda({ classes: classesAll, exams: examsAll, reminders, sem, now });
    agenda.days.forEach((d) => { d.items = markClashes(d.items); });
    const today = agenda.days.find((d) => d.date === todayIso)?.items || [];
    const count = (kind, word) => { const n = today.filter((x) => x.kind === kind && !x.past).length; return n ? `${n} ${word}` : ''; };
    const todayLine = [count('class', 'buổi học'), count('exam', 'môn thi'), count('task', 'hạn nộp')].filter(Boolean).join(', ');
    const upcoming = nextClass(classesAll, sem, now);
    const holiday = holidayToAsk(classesAll, sem, now);
    const finished = semClasses.length > 0 && !upcoming && weekNum > lastClassWeek(classesAll, sem);
    const nextExam = agenda.open.find((x) => x.kind === 'exam');

    // Đã đăng nhập mà chưa điền hồ sơ thì lấy tên và mã của tài khoản.
    const account = signedStudent();
    const me = { ...profile, ...(!profile?.studentId && account.studentId ? { fullName: account.name, studentId: account.studentId } : {}) };
    const steps = startSteps({ profile, classes: classesAll, courses, settings });
    const fresh = !classesAll.length && !courses.length && !examsAll.length && !reminders.length && !summaryFallback;
    const start = fresh || (!settings?.onboardingDismissed && steps.some((x) => !x.done)) ? startCard(steps, fresh) : '';
    const hasMarks = courses.length > 0 || displayCpa !== null;

    const progressPct = Math.min(100, Math.round((displayCredits / (stats.programCredits || 130)) * 100));
    const dateStr = now.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

    container.innerHTML = `
        <!-- Dotted Blue Hero: Today & Live Timeline -->
        <section class="hero-blue">
            <div class="hero-top-row">
                <div>
                    <div class="hero-meta">${esc(weekdayLabel(todayVn))}, ${esc(dateStr)} · ${sem?.weekStartDate && now < fromIso(sem.weekStartDate) ? 'Chưa vào học kỳ' : `Tuần ${weekNum}`} · ${esc(semesterFullLabel(sem))}</div>
                    <h1 class="hero-title">Hôm nay</h1>
                    <div class="small" style="opacity:.92;">${todayLine ? `Còn ${todayLine}` : today.length ? 'Đã xong việc của hôm nay' : fresh ? 'Làm bốn bước dưới đây, trang này sẽ hiện lịch và điểm của bạn.' : 'Không có lịch hôm nay'}</div>
                </div>
                <button class="hero-pill-btn" data-nav="ocr">${icon('camera')} Quét ảnh</button>
            </div>
            ${fresh ? '' : `<div class="day-timeline-bar" role="img" aria-label="Tiến độ học hôm nay">
                ${timelineSegs}
                ${nowMin >= startWindow && nowMin <= startWindow + spanWindow ? `<div class="day-timeline-pin" style="left:${pinPct.toFixed(1)}%;"></div>` : ''}
            </div>
            <div class="day-timeline-ticks"><span>6h</span><span>9h</span><span>12h</span><span>15h</span><span>18h</span></div>`}
        </section>

        <button class="notice-strip" id="noticeStrip" data-nav="support" hidden>${icon('bell')}<span></span>${icon('chevron-right')}</button>
        ${settings?.demo ? demoStrip() : ''}
        ${fresh && !me.studentId ? '' : `<section class="id-card">
            <span class="pt-avatar">${esc(initials(me.fullName))}</span>
            <div class="id-text"><strong>${esc(me.fullName || 'Sinh viên UED')}</strong><span class="tabular">${esc(me.studentId || 'Chưa có mã sinh viên')}</span><span>${esc([me.major, me.faculty].filter(Boolean).join(', ') || 'Thêm ngành và khoa ở mục Cá nhân')}</span></div>
            <button class="id-qr" id="btnMyQr" aria-label="Mã QR của tôi">${icon('qr-code')}</button>
        </section>`}
        ${fresh ? start : `
        <!-- Active / Next Class Yellow Card -->
        ${activeClass ? `
            <section class="card-yellow" style="margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;gap:14px;">
                <div style="min-width:0;">
                    <div class="xs fw-800" style="text-transform:uppercase;letter-spacing:0.04em;opacity:0.8;">
                        ${activeClass.state === 'now' ? `Đang học · còn ${activeClass.minsLeft} phút` : `Sắp học · sau ${activeClass.minsLeft >= 60 ? `${Math.floor(activeClass.minsLeft / 60)}h ${activeClass.minsLeft % 60}p` : `${activeClass.minsLeft} phút`}`}
                    </div>
                    <div style="font-size:21px;font-weight:800;margin:2px 0;line-height:1.2;">${esc(activeClass.courseName)}</div>
                    <div class="small fw-600 tabular">
                        ${activeClass.periods?.length ? `Tiết ${activeClass.periods[0]}–${activeClass.periods[activeClass.periods.length - 1]} · ` : ''}${esc(activeClass.startTime)}–${esc(activeClass.endTime)} · ${activeClass.classroom ? `<button type="button" class="room-go" style="background:rgba(24,34,48,0.12);border:none;border-radius:8px;padding:2px 7px;font-weight:800;cursor:pointer;color:#182230;" data-nav="campus" data-room="${esc(activeClass.classroom)}">${esc(activeClass.classroom)} ↗</button>` : 'Chưa rõ phòng'}
                    </div>
                    ${activeClass.classroom ? (() => { const d = decodeUedRoom(activeClass.classroom); return d.matched ? `<div class="xs fw-600" style="opacity:0.85;margin-top:2px;">${esc(d.summary)}</div>` : ''; })() : ''}
                    <div class="xs" style="opacity:0.8;margin-top:2px;">${esc(activeClass.classType || 'Lý thuyết')}${activeClass.lecturer ? ` · ${esc(activeClass.lecturer)}` : ''}</div>
                </div>
                <div class="countdown-ring">
                    <strong>${activeClass.minsLeft >= 60 ? `${Math.floor(activeClass.minsLeft / 60)}h` : activeClass.minsLeft}</strong>
                    <span>${activeClass.minsLeft >= 60 ? `${activeClass.minsLeft % 60}p` : 'phút'}</span>
                </div>
            </section>
        ` : `
            <section class="card next-card">
                <div class="quick-icon ${finished && nextExam ? 'orange' : 'green'}">${icon(finished && nextExam ? 'file-clock' : 'coffee')}</div>
                <div class="next-text">${!semClasses.length ? `
                    <strong>Chưa có thời khóa biểu</strong><span class="small muted">Chụp thời khóa biểu trên cổng sinh viên, ứng dụng sẽ tự xếp lịch.</span>` : finished ? `
                    <strong>Học kỳ này đã học xong từ tuần ${lastClassWeek(classesAll, sem)}</strong><span class="small muted">${nextExam ? `Môn thi gần nhất là ${esc(nextExam.title)}, ${esc(dayTitle(nextExam.date).toLowerCase())}${nextExam.time ? ` lúc ${esc(nextExam.time)}` : ''}.` : 'Bạn không còn môn thi nào trong lịch.'}</span>` : `
                    <strong>${todayClasses.length ? 'Đã học xong hôm nay' : 'Hôm nay không có buổi học'}</strong><span class="small muted">${upcoming ? `Buổi tới: ${esc(upcoming.courseName)}, ${esc(dayTitle(upcoming.date).toLowerCase())} lúc ${esc(upcoming.startTime)}${upcoming.classroom ? `, phòng ${esc(upcoming.classroom)}` : ''}.` : 'Không còn buổi học nào trong thời khóa biểu.'}</span>`}</div>
                ${!semClasses.length ? `<button class="btn btn-soft btn-sm" data-nav="ocr" data-ocr="timetable">${icon('camera')} Chụp</button>` : finished && nextExam ? `<button class="btn btn-soft btn-sm" data-nav="study" data-study-tab="exam_prep">${icon('sparkles')} Ôn thi</button>` : `<button class="btn btn-soft btn-sm" data-nav="timetable">${icon('calendar-days')} Xem tuần</button>`}
            </section>
        `}

        ${urgent.length ? `
            <button class="card risk-card risk-${urgent[0].severity} risk-strip" data-nav="warnings">
                <span class="quick-icon ${urgent[0].severity === 'critical' ? 'red' : 'orange'}">${icon('shield-alert')}</span>
                <span style="flex:1;min-width:0;"><strong>${esc(urgent[0].title)}</strong><br><span class="small muted">${urgent.length > 1 ? `Và ${urgent.length - 1} cảnh báo khác. ` : ''}${esc(urgent[0].action)}</span></span>
                ${icon('chevron-right')}
            </button>
        ` : ''}

        ${holidayCard(holiday)}

        ${habitStrip(habits, ticks, todayIso)}
        <section class="card ag-card">
            <div class="card-title"><span>7 ngày tới</span><span class="row"><button class="btn btn-sm btn-outline" data-nav="reminders" data-add="reminder">${icon('plus')} Hạn nộp</button><button class="btn btn-sm btn-soft" data-nav="exams">Tất cả</button></span></div>
            ${agenda.overdue.length ? `<section class="ag-day ag-overdue"><h3>Quá hạn, chưa đánh dấu xong</h3>${agenda.overdue.slice(0, 3).map((x) => agendaRow({ ...x, note: [vnDate(x.date), x.note].filter(Boolean).join(', ') })).join('')}</section>` : ''}
            ${agenda.days.map(agendaDay).join('')}
            ${!agenda.days.length ? '<p class="small muted" style="margin:0;">Không có buổi học, môn thi hay hạn nộp nào trong 7 ngày tới.</p>' : ''}
            ${agenda.later.length ? `<p class="small muted ag-later">Sau đó: ${agenda.later.slice(0, 3).map((x) => `${esc(x.title)} (${esc(vnDate(x.date))})`).join(', ')}${agenda.later.length > 3 ? ` và ${agenda.later.length - 3} việc khác` : ''}.</p>` : ''}
        </section>

        ${start}
        ${wantsBackup(settings, courses.length + classesAll.length) ? backupStrip() : ''}
        `}

        <section style="margin-bottom:18px;">
            <form class="qk-bar" id="qkBar">${icon('zap')}<input class="input" name="text" maxlength="300" enterkeyhint="go" autocomplete="off" placeholder="Ghi nhanh: nộp tiểu luận thứ 6 lúc 17h" aria-label="Ghi nhanh một việc, lịch thi hoặc khoản chi"><button class="btn btn-primary">Ghi</button></form>
            <div class="quick-grid">
                <button class="quick-btn" data-nav="targets"><span class="quick-icon">${icon('target')}</span>Điểm thi cần đạt</button>
                <button class="quick-btn" data-nav="warnings"><span class="quick-icon ${urgent.length ? 'red' : 'green'}">${icon('shield-alert')}</span>Cảnh báo học vụ${urgent.length ? ` (${urgent.length})` : ''}</button>
                <button class="quick-btn" data-nav="planner"><span class="quick-icon yellow">${icon('sliders-horizontal')}</span>Xếp tín chỉ</button>
                <button class="quick-btn" data-nav="assistant"><span class="quick-icon">${icon('message-circle')}</span>Hỏi trợ lý</button>
                <button class="quick-btn" data-nav="courses"><span class="quick-icon">${icon('notebook')}</span>Sổ môn học</button>
                ${dueCards ? `<button class="quick-btn" data-nav="study" data-study-tab="flashcards"><span class="quick-icon yellow">${icon('layers')}</span>Ôn ${dueCards} thẻ nhớ</button>` : `<button class="quick-btn" data-nav="free"><span class="quick-icon green">${icon('calendar-search')}</span>Giờ rảnh chung</button>`}
                <button class="quick-btn" data-nav="study"><span class="quick-icon orange">${icon('timer')}</span>Tự học${todayStudyMins > 0 ? ` (${todayStudyMins} phút)` : ''}</button>
                <button class="quick-btn" data-nav="procedures"><span class="quick-icon orange">${icon('file-text')}</span>Thủ tục, mẫu đơn</button>
            </div>
            <details class="more-tools">
                <summary>Tất cả công cụ ${icon('chevron-down')}</summary>
                <div class="quick-grid">
                    <button class="quick-btn" data-nav="ocr" data-ocr="timetable"><span class="quick-icon">${icon('calendar-plus')}</span>Chụp thời khóa biểu</button>
                    <button class="quick-btn" data-nav="ocr" data-ocr="exam"><span class="quick-icon orange">${icon('file-clock')}</span>Chụp lịch thi</button>
                    <button class="quick-btn" data-nav="ocr" data-ocr="transcript"><span class="quick-icon green">${icon('scan-line')}</span>Chụp bảng điểm</button>
                    <button class="quick-btn" data-nav="grades" data-add="course"><span class="quick-icon green">${icon('plus-circle')}</span>Thêm môn học</button>
                    <button class="quick-btn" data-nav="exams" data-add="exam"><span class="quick-icon red">${icon('calendar-check')}</span>Thêm lịch thi</button>
                    ${dueCards ? `<button class="quick-btn" data-nav="free"><span class="quick-icon green">${icon('calendar-search')}</span>Giờ rảnh chung</button>` : ''}
                    <button class="quick-btn" data-nav="team"><span class="quick-icon">${icon('users-round')}</span>Bài tập nhóm</button>
                    <button class="quick-btn" data-nav="events"><span class="quick-icon orange">${icon('calendar-heart')}</span>Hoạt động, sự kiện</button>
                    <button class="quick-btn" data-nav="rollcall"><span class="quick-icon green">${icon('hand')}</span>Điểm danh lớp</button>
                    <button class="quick-btn" data-nav="week"><span class="quick-icon green">${icon('calendar-check')}</span>Tổng kết tuần</button>
                    <button class="quick-btn" data-nav="lessons"><span class="quick-icon orange">${icon('clipboard-pen')}</span>Giáo án, tập giảng</button>
                    <button class="quick-btn" data-nav="practice"><span class="quick-icon">${icon('presentation')}</span>Sổ thực tập</button>
                    <button class="quick-btn" data-nav="letters"><span class="quick-icon ">${icon('mail')}</span>Viết đơn, thư</button>
                    <button class="quick-btn" data-nav="quiz"><span class="quick-icon yellow">${icon('square-check-big')}</span>Luyện đề trắc nghiệm</button>
                    <button class="quick-btn" data-nav="thesis"><span class="quick-icon green">${icon('book-marked')}</span>Khóa luận, tiểu luận</button>
                    <button class="quick-btn" data-nav="jobs"><span class="quick-icon orange">${icon('briefcase')}</span>Hồ sơ xin việc</button>
                    <button class="quick-btn" data-nav="habits"><span class="quick-icon green">${icon('repeat')}</span>Mục tiêu, thói quen</button>
                    <button class="quick-btn" data-nav="money"><span class="quick-icon yellow">${icon('wallet')}</span>Sổ chi tiêu</button>
                    <button class="quick-btn" data-nav="simulator"><span class="quick-icon">${icon('calculator')}</span>Tính điểm dự kiến</button>
                    <button class="quick-btn" data-nav="roadmap"><span class="quick-icon">${icon('map')}</span>Tiến độ học tập</button>
                    <button class="quick-btn" data-nav="conduct"><span class="quick-icon green">${icon('clipboard-check')}</span>Điểm rèn luyện</button>
                    <button class="quick-btn" data-nav="portfolio"><span class="quick-icon yellow">${icon('id-card')}</span>Hồ sơ và CV</button>
                    <button class="quick-btn" data-nav="support"><span class="quick-icon green">${icon('users')}</span>Giảng viên đồng hành</button>
                    <button class="quick-btn" data-nav="campus"><span class="quick-icon">${icon('map-pin')}</span>Bản đồ UED</button>
                    <button class="quick-btn" data-nav="news"><span class="quick-icon">${icon('newspaper')}</span>Tin tức UED</button>
                </div>
            </details>
            ${riskyAtt.length ? `
                <div class="error-strip" style="margin-top:12px;cursor:pointer;" data-nav="study" data-study-tab="attendance">
                    ${icon('alert-triangle')}
                    <span><strong>Chuyên cần:</strong> ${riskyAtt.map((r) => esc(r.courseName)).join(', ')} đang sát hoặc vượt mức vắng 20% số tiết. Nhấn để kiểm tra.</span>
                </div>
            ` : ''}
        </section>

        ${hasMarks ? `
        <section class="grid grid-4 kpi-pair" style="margin-bottom:18px;">
            <div class="kpi-card" data-nav="grades">
                <div class="kpi-label">${icon('award')} CPA tích lũy ${isSummaryOnly ? '(tóm tắt)' : ''}</div>
                <div class="kpi-val" style="color:var(--accent-text);">${displayCpa !== null ? formatVnNumber(displayCpa) : '—'}<span class="small muted"> / 4</span></div>
                <div class="kpi-sub"><span class="badge badge-yellow">${esc(displayClassif)}</span></div>
            </div>
            <div class="kpi-card" data-nav="roadmap">
                <div class="kpi-label">${icon('layers')} Tín chỉ tích lũy</div>
                <div class="kpi-val">${displayCredits}<span class="small muted"> / ${stats.programCredits}</span></div>
                <div class="progress-track" style="margin-top:8px;"><div class="progress-fill" style="width:${progressPct}%;"></div></div>
            </div>
            <div class="kpi-card" data-nav="grades">
                <div class="kpi-label">${icon('check-circle-2')} Môn hoàn thành</div>
                <div class="kpi-val" style="color:var(--green-text);">${stats.counts.completed}</div>
                <div class="kpi-sub">${stats.counts.inProgress} đang học · Còn ${stats.remainingCredits} TC</div>
            </div>
            <div class="kpi-card" data-nav="grades">
                <div class="kpi-label">${icon('alert-triangle')} Môn trượt / học lại</div>
                <div class="kpi-val" style="color:${stats.counts.failed > 0 ? 'var(--red)' : 'var(--text)'};">${stats.counts.failed}</div>
                <div class="kpi-sub">${stats.debtCredits} TC nợ · ${esc(profile?.cohort || 'K2024')}</div>
            </div>
        </section>

        <section>
            <!-- Academic Progress Mini Chart -->
            <div class="card">
                <div class="card-title"><span>Tiến độ GPA / CPA</span><button class="btn btn-sm btn-soft" data-nav="simulator">Mô phỏng</button></div>
                ${stats.semesters.length ? `
                    <div style="height:210px;position:relative;"><canvas id="dashGpaChart"></canvas></div>
                ` : `
                    <div class="empty-state" style="padding:20px 10px;">
                        <p style="margin-bottom:10px;">Thêm bảng điểm các học kỳ để xem biểu đồ tiến bộ GPA &amp; CPA.</p>
                        <button class="btn btn-sm btn-soft" data-nav="ocr" data-ocr="transcript">${icon('scan-line')} Quét bảng điểm</button>
                    </div>
                `}
            </div>
        </section>` : ''}
    `;

    renderIcons(container);
    const qr = container.querySelector('#btnMyQr');
    if (qr) qr.onclick = () => myQr(me);
    latestNotice().then((n) => {
        const strip = container.querySelector('#noticeStrip');
        if (!n || !strip) return;
        strip.querySelector('span').textContent = n.title;
        strip.hidden = false;
    });

    container.querySelector('#qkBar')?.addEventListener('submit', (e) => { e.preventDefault(); navigate('quick', { text: e.target.text.value.trim() }); });
    container.querySelectorAll('[data-habit]').forEach((el) => {
        el.addEventListener('click', async () => {
            el.disabled = true;
            const done = ticksOf(ticks).get(el.dataset.habit)?.has(todayIso);
            await toggleTick(habits.find((h) => h.habitId === el.dataset.habit), todayIso, done);
            const y = window.scrollY;
            await renderDashboard(container, navigate);
            window.scrollTo(0, y);
            container.querySelector(`[data-habit="${CSS.escape(el.dataset.habit)}"]`)?.focus({ preventScroll: true });
        });
    });
    container.querySelectorAll('[data-nav]').forEach((el) => {
        el.addEventListener('click', () => {
            const route = el.dataset.nav;
            const params = {};
            if (el.dataset.ocr) params.type = el.dataset.ocr;
            if (el.dataset.add) params.add = el.dataset.add;
            if (el.dataset.studyTab) params.tab = el.dataset.studyTab;
            if (el.dataset.room) params.room = el.dataset.room;
            navigate(route, params);
        });
    });

    container.querySelectorAll('[data-ag]').forEach((el) => {
        el.onclick = () => {
            const [kind, id] = el.dataset.ag.split('|');
            navigate({ class: 'timetable', exam: 'exams', task: 'reminders' }[kind], { open: id, date: el.closest('[data-date]')?.dataset.date });
        };
    });

    if (holiday) bindHolidayCard(container.querySelector('#holidayCard'), holiday, classesAll, sem, () => renderDashboard(container, navigate));
    bindStart(container, navigate, () => renderDashboard(container, navigate));

    if (stats.semesters.length) loadChart().then((Chart) => {
        const ctx = container.querySelector('#dashGpaChart');
        if (!ctx?.isConnected) return;
        if (miniChart) miniChart.destroy();
        miniChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: stats.semesters.map((s) => `HK${s.semesterType} ${String(s.academicYear).slice(2, 4)}-${String(s.academicYear).slice(7, 9)}`),
                datasets: [
                    {
                        label: 'GPA kỳ',
                        data: stats.semesters.map((s) => s.gpa),
                        backgroundColor: 'rgba(36, 85, 214, 0.78)',
                        borderRadius: 8,
                    },
                    {
                        type: 'line',
                        label: 'CPA tích lũy',
                        data: stats.semesters.map((s) => s.cumulativeCpa),
                        borderColor: '#182230',
                        backgroundColor: '#FFE45C',
                        tension: 0.25,
                        borderWidth: 2.5,
                        pointRadius: 4,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: { y: { min: 0, max: 4 } },
                plugins: { legend: { position: 'bottom' } },
            },
        });
    }).catch((e) => console.warn('[chart]', e));
}

/** Mã QR chỉ chứa mã sinh viên, để điểm danh hoặc tra hồ sơ nhanh. */
function myQr(profile) {
    if (!profile?.studentId) { toast('Thêm mã sinh viên ở mục Cá nhân để tạo mã QR.', 'warning'); return; }
    const q = window.qrcode(0, 'M');
    q.addData(profile.studentId);
    q.make();
    openModal({ title: 'Mã QR của tôi', html: `<div class="stack" style="align-items:center;text-align:center;"><img alt="Mã QR chứa mã sinh viên ${esc(profile.studentId)}" src="${q.createDataURL(8, 16)}" style="background:#fff;border-radius:16px;"><strong style="font-size:18px;">${esc(profile.fullName)}</strong><span class="tabular">${esc(profile.studentId)}</span><p class="small muted" style="margin:0;">Mã chỉ chứa mã sinh viên.</p></div>` });
}
