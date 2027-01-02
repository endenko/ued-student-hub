/**
 * UED Calculate Application Entry & Router
 * Initializes IndexedDB, Service Worker v3, PWA install prompt, offline indicator, and theme.
 */
import { advanceSemester, ensureBootstrap, getAll, getCurrentSemester, getSettings, putItem } from './db.js';
import { closeModal, esc, icon, openModal, renderIcons, semesterFullLabel, toast } from './ui.js';
import { decodeUedRoom } from './ued-campus.js';
import { applyTheme, bindThemeControls, renderThemeControlsHtml } from './theme.js';
import { renderDashboard } from './views/dashboard.js';
import { renderOcrCenter } from './views/ocr-center.js';
import { renderTimetable } from './views/timetable.js';
import { renderExams } from './views/exams.js';
import { renderSemesters } from './views/semesters.js?v=nav14';
import { renderGrades } from './views/grades.js';
import { renderSimulator } from './views/simulator.js';
import { renderRoadmap } from './views/roadmap.js';
import { renderCatalog } from './views/catalog.js';
import { renderReminders } from './views/reminders.js';
import { renderSettings } from './views/settings.js';
import { renderStudyHub } from './views/study-hub.js';
import { renderCampusMap } from './views/campus-map.js';
import { guideFor, renderGuide } from './views/guide.js';
import { renderCreditPlanner } from './views/credit-planner.js?v=plan2';

import { renderNews } from './views/student.js?v=hub1';
import { renderWarnings } from './hub/warnings.js';
import { renderProcedures } from './hub/procedures.js';
import { renderPortfolio } from './hub/portfolio.js';
import { renderConduct, renderConductReview } from './hub/conduct.js';
import { renderAssistant } from './hub/assistant.js';
import { renderTargets } from './hub/targets.js';
import { renderStaff } from './hub/staff.js';
import { renderAdvisor } from './hub/advisor.js';
import { renderLogin } from './hub/login.js';
import { renderSchool } from './hub/school.js';
import { applyRole, getSession, homeOf, portalOf } from './hub/session.js';
import { renderSupport } from './hub/support.js';
import { refreshAlerts } from './hub/alerts.js';
import { syncWidget } from './hub/widget.js';
import { courseKey, renderCourses } from './hub/courses.js';
import { renderFree } from './hub/free-time.js';
import { renderPractice } from './hub/practice.js';
import { renderLessons } from './hub/lesson.js';
import { renderWeek } from './hub/week.js';
import { renderMoney } from './hub/money.js';
import { parseMany } from './hub/quick-parse.js';
import { renderQuick } from './hub/quick-add.js';
import { renderTeam } from './hub/team.js';
import { renderEvents } from './hub/events.js';
import { renderSurveys } from './hub/surveys.js';
import { renderRollcall } from './hub/rollcall.js';
import { renderInbox, startInbox, syncNotices } from './hub/inbox.js';
import { renderLetters } from './hub/letters.js';
import { renderQuiz } from './hub/quiz.js';
import { renderLecturers } from './hub/lecturers.js';
import { renderThesis } from './hub/thesis.js';
import { renderJobs } from './hub/jobs.js';
import { renderHabits } from './hub/habits.js';
import { startSync } from './hub/sync.js';
import { checkUpdate, watchWebUpdate } from './hub/update.js';

const ROUTES = {
    conduct: { title: 'Điểm rèn luyện', render: renderConduct },
    news: { title: 'Tin tức UED', render: renderNews },
    warnings: { title: 'Cảnh báo học vụ', render: renderWarnings },
    procedures: { title: 'Thủ tục sinh viên', render: renderProcedures },
    portfolio: { title: 'Hồ sơ năng lực & CV', render: renderPortfolio },
    'conduct-review': { title: 'Lớp trưởng chấm rèn luyện', render: renderConductReview },
    assistant: { title: 'Trợ lý hỏi đáp', render: renderAssistant },
    targets: { title: 'Điểm thi cần đạt', render: renderTargets },
    staff: { title: 'Rà soát tệp điểm', render: renderStaff },
    login: { title: 'Tài khoản', render: renderLogin },
    support: { title: 'Giảng viên đồng hành', render: renderSupport },
    advisor: { title: 'Cổng Giảng viên', render: renderAdvisor },
    school: { title: 'Cổng Nhà trường', render: renderSchool },
    dashboard: { title: 'Tổng quan học tập', render: renderDashboard },
    timetable: { title: 'Thời khóa biểu', render: renderTimetable },
    exams: { title: 'Lịch thi & Hạn', render: renderExams },
    grades: { title: 'Bảng điểm & CPA', render: renderGrades },
    ocr: { title: 'Quét ảnh', render: renderOcrCenter },
    semesters: { title: 'Quản lý học kỳ', render: renderSemesters },
    simulator: { title: 'Tính điểm dự kiến', render: renderSimulator },
    roadmap: { title: 'Tiến độ học tập', render: renderRoadmap },
    planner: { title: 'Sắp xếp tín chỉ & Gợi ý môn', render: renderCreditPlanner },
    catalog: { title: 'Danh mục học phần', render: renderCatalog },
    inbox: { title: 'Thông báo', render: renderInbox },
    reminders: { title: 'Nhắc nhở học tập', render: renderReminders },
    courses: { title: 'Sổ môn học', render: renderCourses },
    free: { title: 'Giờ rảnh chung', render: renderFree },
    practice: { title: 'Sổ thực tập sư phạm', render: renderPractice },
    lessons: { title: 'Giáo án và tập giảng', render: renderLessons },
    week: { title: 'Tổng kết tuần', render: renderWeek },
    money: { title: 'Sổ chi tiêu', render: renderMoney },
    quick: { title: 'Ghi nhanh', render: renderQuick },
    team: { title: 'Bài tập nhóm', render: renderTeam },
    rollcall: { title: 'Điểm danh lớp', render: renderRollcall },
    events: { title: 'Hoạt động và sự kiện', render: renderEvents },
    surveys: { title: 'Khảo sát', render: renderSurveys },
    letters: { title: 'Viết đơn, thư', render: renderLetters },
    quiz: { title: 'Luyện đề trắc nghiệm', render: renderQuiz },
    thesis: { title: 'Khóa luận, tiểu luận', render: renderThesis },
    lecturers: { title: 'Danh bạ thầy cô', render: renderLecturers },
    jobs: { title: 'Hồ sơ xin việc', render: renderJobs },
    habits: { title: 'Mục tiêu, thói quen', render: renderHabits },
    study: { title: 'Tự học & Tiện ích SV', render: renderStudyHub },
    campus: { title: 'Bản đồ & Phòng học UED', render: renderCampusMap },
    settings: { title: 'Cá nhân & Cài đặt', render: renderSettings },
    guide: { title: 'Hướng dẫn sử dụng', render: renderGuide },
};

let activeRoute = 'dashboard';
let activeTab = '';

/** Nối chữ của ô nhập với ô đó, để chạm vào chữ cũng chọn được ô và trình đọc màn hình đọc đúng tên. */
let fieldNo = 0;
let labelsDue = false;
/** Nhiều thay đổi liền nhau chỉ rà một lần, trước khi vẽ khung hình kế tiếp. */
function labelSoon() {
    if (labelsDue) return;
    labelsDue = true;
    requestAnimationFrame(() => { labelsDue = false; labelFields(); });
}
function labelFields() {
    document.querySelectorAll('.field > label:not([for])').forEach((label) => {
        const box = label.querySelector('input,select,textarea') || label.parentElement.querySelector('input:not([type=hidden]),select,textarea');
        if (box && !label.contains(box)) label.htmlFor = box.id ||= `f-${++fieldNo}`;
    });
    // Bảng rộng hơn màn hình phải cuộn được bằng bàn phím.
    document.querySelectorAll('.table-wrap:not([tabindex])').forEach((w) => { if (w.scrollWidth > w.clientWidth) w.tabIndex = 0; });
}

/** "#procedures?id=hoan-thi" -> { route, params }. Liên kết gửi cho lớp trưởng cần tham số. */
function parseHash() {
    const [route, query = ''] = (location.hash || '#dashboard').slice(1).split('?');
    return { route, params: Object.fromEntries(new URLSearchParams(query)), hasParams: Boolean(query) };
}
let deferredPrompt = null;

// Bấm Quay lại thì về đúng chỗ đang đọc dở, mở trang mới thì ở đầu trang.
let entry = 0;
let entries = 0;
let goingBack = false;
let turn = 0; // lượt mở trang, 0 là chưa mở trang nào
const scrolls = new Map();
history.scrollRestoration = 'manual';
history.replaceState({ n: 0, params: history.state?.params }, '');
// Mở một mục trong trang (một bộ đề, một giáo án) cũng là một bước, để nút Quay lại về danh sách.
const pageOf = (p = {}) => [p.id, p.new, p.c].filter(Boolean).join('|');
let activePage = '';
let lastHash = location.hash;
function follow() {
    lastHash = location.hash;
    const { route, params, hasParams } = parseHash();
    const want = hasParams ? params : history.state?.params || {};
    if (ROUTES[route] && (route !== activeRoute || hasParams || pageOf(want) !== activePage)) navigate(route, want, false);
}
window.addEventListener('popstate', (e) => {
    scrolls.set(entry, window.scrollY);
    goingBack = Number.isInteger(e.state?.n);
    entry = goingBack ? e.state.n : ++entries;
    if (!goingBack) history.replaceState({ n: entry }, '');
    else if (location.hash === lastHash) follow(); // cùng địa chỉ thì trình duyệt không báo đổi trang
});

/** Giữ trang cũ trên màn hình cho tới khi trang mới vẽ xong (chờ tối đa 250 ms), rồi chuyển êm. */
function swap(paint) {
    if (!turn || !document.startViewTransition || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return paint();
    let done;
    const move = document.startViewTransition(() => {
        done = paint();
        return Promise.race([done, new Promise((ok) => { setTimeout(ok, 250); })]);
    });
    move.ready.catch(() => {});
    move.finished.catch(() => {});
    return move.updateCallbackDone.then(() => done);
}

async function navigate(route, params = {}, pushHash = true) {
    const key = ROUTES[route] ? route : 'dashboard';
    if (key !== activeRoute) closeModal();
    const moved = key !== activeRoute || pageOf(params) !== activePage;
    activeRoute = key;
    activePage = pageOf(params);
    activeTab = params.tab || '';
    if (pushHash && (moved || location.hash !== `#${key}`)) {
        scrolls.set(entry, window.scrollY);
        entry = ++entries;
        history.pushState({ n: entry, params: activePage ? { id: params.id, new: params.new, c: params.c } : undefined }, '', `#${key}`);
        lastHash = location.hash; // nút Quay lại phải về trang trước, không thoát ứng dụng
    }
    const top = !pushHash && goingBack ? scrolls.get(entry) || 0 : 0;
    goingBack = false;
    await swap(() => show(key, params, top));
}

async function show(key, params, top) {
    const mine = ++turn;
    const meta = ROUTES[key];
    document.getElementById('topbarTitle').textContent = meta.title;

    document.querySelectorAll('[data-route]').forEach((el) => {
        const r = el.dataset.route;
        el.classList.toggle('active', r === key && (!el.dataset.tab || el.dataset.tab === (params.tab || 'home')));
    });

    // Isolate asynchronous renders so a slow previous view cannot replace the active one.
    const previous = document.getElementById('viewContainer');
    const container = previous.cloneNode(false);
    container.innerHTML = '<div class="card opening" role="status">Đang mở ' + esc(meta.title) + '…</div>';
    previous.replaceWith(container);
    window.scrollTo({ top: 0, behavior: 'instant' });
    try {
        await meta.render(container, navigate, params);
    } catch (err) {
        console.error('[UED Calculate] Render error:', err);
        container.innerHTML = `<div class="card error-strip">Lỗi hiển thị trang: ${esc(String(err.message || err))}</div>`;
    }
    if (!container.isConnected || mine !== turn) return;
    renderIcons(container);
    if (top) window.scrollTo({ top, behavior: 'instant' });
}

function updateNetworkStatus() {
    const pill = document.getElementById('netStatusPill');
    const txt = document.getElementById('netStatusText');
    if (!pill || !txt) return;
    if (navigator.onLine) {
        pill.classList.remove('offline');
        txt.textContent = 'Trực tuyến';
    } else {
        pill.classList.add('offline');
        txt.textContent = 'Ngoại tuyến';
    }
}

let noticeTimer = null;
/** Nhiều thay đổi liền nhau thì chỉ xếp lịch báo một lần. */
function syncRemindersToSW() {
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
        syncWidget().catch((e) => console.warn('[widget]', e));
        syncNotices().catch((e) => console.warn('[notify]', e));
    }, 250);
}

async function openGlobalSearch() {
    const [courses, classes, exams, reminders, flashcards, notes, practice, lessons, quizzes, theses, sources, jobs] = await Promise.all([
        getAll('student_courses'),
        getAll('timetables'),
        getAll('examinations'),
        getAll('reminders'),
        getAll('flashcards'),
        getAll('course_notes'),
        getAll('practice_logs'),
        getAll('lesson_plans'),
        getAll('quizzes'),
        getAll('theses'),
        getAll('sources'),
        getAll('jobs'),
    ]);
    // Giảng viên và cán bộ tìm trong mục của cổng mình, không tìm trong trang của sinh viên.
    const portal = portalOf();
    const shortcuts = portal !== 'student' ? [...document.querySelectorAll(`.sidebar [data-for="${portal}"] [data-route], .sidebar [data-route=guide]`)].map((b) => ({ label: b.textContent.trim(), sub: 'Mở trang', route: b.dataset.route, params: b.dataset.tab ? { tab: b.dataset.tab } : {}, ic: 'arrow-right' })) : [
        { label: 'Tổng quan hôm nay', sub: 'Lịch học, CPA & nhắc nhở', route: 'dashboard', ic: 'home' },
        { label: 'Thông báo', sub: 'Lời nhắc, tin của thầy cô', route: 'inbox', ic: 'bell' },
        { label: 'Ghi nhanh', sub: 'Gõ một câu thành hạn nộp, lịch thi, khoản chi', route: 'quick', ic: 'zap' },
        { label: 'Bài tập nhóm', sub: 'Chia việc, gửi nhau bằng liên kết', route: 'team', ic: 'users-round' },
        { label: 'Hoạt động và sự kiện', sub: 'Đăng ký, điểm danh, vào hồ sơ', route: 'events', ic: 'calendar-heart' },
        { label: 'Khảo sát', sub: 'Trả lời, góp ý cho Nhà trường và giảng viên', route: 'surveys', ic: 'clipboard-list' },
        { label: 'Điểm danh lớp', sub: 'Nhập mã giảng viên đọc', route: 'rollcall', ic: 'hand' },
        { label: 'Sổ môn học', sub: 'Ghi chú, ảnh bảng, tài liệu từng môn', route: 'courses', ic: 'notebook' },
        { label: 'Kế hoạch ôn thi', sub: 'Tự chia buổi ôn vào giờ rảnh', route: 'study', params: { tab: 'exam_prep' }, ic: 'sparkles' },
        { label: 'Giờ rảnh chung', sub: 'Tìm giờ họp nhóm', route: 'free', ic: 'users-round' },
        { label: 'Sổ thực tập sư phạm', sub: 'Dự giờ, tập giảng, lên lớp', route: 'practice', ic: 'presentation' },
        { label: 'Giáo án và tập giảng', sub: 'Khung của Bộ, đồng hồ từng hoạt động', route: 'lessons', ic: 'clipboard-pen' },
        { label: 'Tổng kết tuần', sub: 'Đã làm gì, tuần tới có gì', route: 'week', ic: 'calendar-check' },
        { label: 'Viết đơn, thư', sub: 'Xin nghỉ học, nộp muộn, gặp thầy cô, xin việc', route: 'letters', ic: 'mail' },
        { label: 'Luyện đề trắc nghiệm', sub: 'Dán đề, thi thử có giờ, làm lại câu sai', route: 'quiz', ic: 'square-check-big' },
        { label: 'Khóa luận, tiểu luận', sub: 'Mốc việc, gửi đề tài cho thầy cô, trích dẫn', route: 'thesis', ic: 'book-marked' },
        { label: 'Danh bạ thầy cô', sub: 'Email, số điện thoại, hướng nghiên cứu', route: 'lecturers', ic: 'users' },
        { label: 'Hồ sơ xin việc', sub: 'Hạn nộp, giấy tờ, ngày phỏng vấn', route: 'jobs', ic: 'briefcase' },
        { label: 'Mục tiêu, thói quen', sub: 'Đánh dấu mỗi ngày, xem chuỗi ngày', route: 'habits', ic: 'repeat' },
        { label: 'Sổ chi tiêu', sub: 'Mức chi mỗi tháng', route: 'money', ic: 'wallet' },
        { label: 'Tự học 40-20 & Khóa thông báo', sub: 'Focus Lock, âm nền, toàn màn hình', route: 'study', params: { tab: 'pomodoro' }, ic: 'timer' },
        { label: 'Thẻ nhớ ôn thi (Flashcards)', sub: 'Lật thẻ, trộn thẻ & nhập nhanh', route: 'study', params: { tab: 'flashcards' }, ic: 'layers' },
        { label: 'Chuyên cần', sub: 'Theo dõi số tiết vắng', route: 'study', params: { tab: 'attendance' }, ic: 'user-check' },
        { label: 'Dự toán học phí UED', sub: 'Sư phạm NĐ 116 / Ngoài SP', route: 'study', params: { tab: 'tuition' }, ic: 'wallet' },
        { label: 'Bản đồ & Phòng học UED', sub: '459 Tôn Đức Thắng · giải mã phòng', route: 'campus', ic: 'map-pin' },
        { label: 'Quét ảnh', sub: 'Quét TKB, lịch thi, bảng điểm, CPA', route: 'ocr', ic: 'scan-text' },
        { label: 'Tính điểm dự kiến (What-if)', sub: 'Mô phỏng CPA & tốt nghiệp', route: 'simulator', ic: 'calculator' },
        { label: 'Tiến độ CTĐT & Đăng ký học phần', sub: 'Đối chiếu 68 ngành UED', route: 'roadmap', ic: 'map' },
        { label: 'Sắp xếp tín chỉ & Gợi ý môn học', sub: 'Xếp đều TC, học lại, cải thiện CPA', route: 'planner', ic: 'sliders-horizontal' },
        { label: 'Phiếu điểm rèn luyện', sub: 'Minh chứng, in PDF', route: 'conduct', ic: 'clipboard-check' },
        { label: 'Cảnh báo học vụ & lộ trình tốt nghiệp', sub: 'Buộc thôi học, môn nợ, dự kiến ra trường', route: 'warnings', ic: 'shield-alert' },
        { label: 'Điểm thi cần đạt', sub: 'Thi mấy điểm để được A, B, C', route: 'targets', ic: 'target' },
        { label: 'Thủ tục sinh viên', sub: 'Giấy xác nhận, bảo lưu, hoãn thi, mẫu đơn', route: 'procedures', ic: 'file-text' },
        { label: 'Hồ sơ năng lực & CV', sub: 'Hoạt động, xin Trường xác nhận', route: 'portfolio', ic: 'id-card' },
        { label: 'Trợ lý hỏi đáp', sub: 'Hỏi quy chế, gửi câu hỏi cho phòng ban', route: 'assistant', ic: 'message-circle' },
        { label: 'Lớp trưởng chấm rèn luyện', sub: 'Bảng điểm lớp', route: 'conduct-review', ic: 'clipboard-list' },
        { label: 'Hướng dẫn sử dụng', sub: 'Từng bước, có ảnh', route: 'guide', ic: 'circle-help' },
        { label: 'Tin tức UED', sub: 'Thông báo, CTSV', route: 'news', ic: 'newspaper' },
        { label: 'Cá nhân, ĐRL & Sao lưu JSON', sub: 'Thông báo, dữ liệu cục bộ', route: 'settings', ic: 'settings' },
    ];
    if (portal === 'student') for (const [route, meta] of Object.entries(ROUTES)) {
        if (['advisor', 'school'].includes(route)) continue;
        if (!shortcuts.some(item => item.route === route)) {
            shortcuts.push({ route, label: meta.title, sub: 'Mở chức năng', ic: 'arrow-right' });
        }
    }
    for (const item of shortcuts) {
        item.alias = document.querySelector(`.sidebar [data-route="${item.route}"]`)?.textContent.trim() || '';
    }
    const fold = (s) => String(s || '').replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    openModal({
        title: 'Tìm nhanh (Ctrl+K)',
        wide: true,
        html: `
            <div class="stack" style="gap:10px;">
                <input class="input" id="gsearchInp" placeholder="Gõ mã phòng (A5-206, TC-207), môn học, lịch thi, thẻ nhớ hoặc chức năng..." autofocus />
                <div id="gsearchList" class="stack" style="gap:6px;max-height:55vh;overflow-y:auto;"></div>
            </div>
        `,
        onMount: (root) => {
            const inp = root.querySelector('#gsearchInp');
            const listEl = root.querySelector('#gsearchList');

            const draw = () => {
                const rawQ = inp.value.trim();
                const q = fold(rawQ);
                const hits = [];

                const rank = s => fold(s.label).startsWith(q) || fold(s.alias).startsWith(q) ? 0 :
                    fold(s.label + ' ' + s.alias).includes(q) ? 1 : 2;
                shortcuts.filter(s => !q || fold([s.label, s.alias, s.sub].join(' ')).includes(q))
                    .sort((a,b) => rank(a) - rank(b)).forEach((s) => {
                    hits.push({ label: s.label, sub: s.sub, ic: s.ic, badge: 'Màn hình', go: () => navigate(s.route, s.params || {}) });
                });

                if (rawQ.length >= 2) {
                    const dec = decodeUedRoom(rawQ);
                    if (dec.matched) {
                        hits.push({
                            label: `Định vị phòng: ${dec.normalized || rawQ}`,
                            sub: dec.summary,
                            ic: 'map-pin',
                            badge: 'Phòng UED',
                            go: () => navigate('campus', { room: rawQ }),
                        });
                    }
                }

                // Gõ hẳn một việc có ngày vào ô tìm kiếm thì ghi được luôn.
                if (portal === 'student' && rawQ.length >= 8) {
                    const [x] = parseMany(rawQ);
                    if (x && (x.dated || x.kind === 'money')) hits.unshift({ label: `Ghi nhanh: ${x.title || rawQ}`, sub: x.kind === 'money' ? 'Thêm vào Sổ chi tiêu' : x.kind === 'exam' ? 'Thêm lịch thi' : 'Thêm việc cần làm', ic: 'zap', badge: 'Ghi nhanh', go: () => navigate('quick', { text: rawQ }) });
                }

                if (q) {
                    // Cắt đoạn quanh chữ tìm thấy để biết ghi chú nói gì.
                    const around = (text) => { const t = String(text || '').replace(/\s+/g, ' '); const i = Math.max(0, fold(t).indexOf(q) - 30); return `${i ? '…' : ''}${t.slice(i, i + 110)}`; };
                    if (q.length >= 2) {
                        notes.filter((n) => fold(n.text).includes(q)).slice(0, 5).forEach((n) => hits.push({ label: around(n.text), sub: classes.concat(courses).find((c) => courseKey(c) === n.courseKey)?.courseName || 'Sổ môn học', ic: n.kind === 'link' ? 'link' : 'notebook', badge: n.kind === 'link' ? 'Tài liệu' : 'Ghi chú', go: () => navigate('courses', { c: n.courseKey }) }));
                        practice.filter((x) => fold(`${x.title} ${x.good} ${x.fix} ${x.teacher}`).includes(q)).slice(0, 4).forEach((x) => hits.push({ label: x.title, sub: around(`${x.good || ''} ${x.fix || ''}`), ic: 'presentation', badge: 'Thực tập', go: () => navigate('practice') }));
                        lessons.filter((l) => fold(`${l.title} ${l.subject} ${l.cls}`).includes(q)).slice(0, 4).forEach((l) => hits.push({ label: l.title, sub: [l.subject, l.cls].filter(Boolean).join(', '), ic: 'clipboard-pen', badge: 'Giáo án', go: () => navigate('lessons', { id: l.planId }) }));
                        quizzes.filter((x) => fold(`${x.title} ${x.course}`).includes(q) || x.qs.some((y) => fold(y.q).includes(q))).slice(0, 4).forEach((x) => hits.push({ label: x.title, sub: around(x.qs.find((y) => fold(y.q).includes(q))?.q || `${x.qs.length} câu`), ic: 'square-check-big', badge: 'Bộ đề', go: () => navigate('quiz', { id: x.quizId }) }));
                        theses.filter((x) => fold(`${x.title} ${x.advisor} ${(x.meets || []).map((m) => m.note).join(' ')}`).includes(q)).slice(0, 3).forEach((x) => hits.push({ label: x.title, sub: x.advisor || '', ic: 'book-marked', badge: 'Đề tài', go: () => navigate('thesis', { id: x.thesisId }) }));
                        sources.filter((x) => fold(`${x.title} ${x.authors}`).includes(q)).slice(0, 4).forEach((x) => hits.push({ label: x.title, sub: around(x.authors), ic: 'book-marked', badge: 'Tài liệu', go: () => navigate('thesis', { id: x.thesisId, tab: 'sources' }) }));
                        jobs.filter((x) => fold(`${x.org} ${x.role} ${x.place} ${x.note}`).includes(q)).slice(0, 3).forEach((x) => hits.push({ label: x.org, sub: x.role || '', ic: 'briefcase', badge: 'Xin việc', go: () => navigate('jobs') }));
                    }
                    classes.filter((c) => fold(`${c.courseName} ${c.courseCode} ${c.classroom}`).includes(q)).slice(0, 4).forEach((c) => {
                        hits.push({ label: c.courseName, sub: `${c.classroom || '—'} · ${c.startTime || ''}`, ic: 'calendar-days', badge: 'Lịch học', go: () => navigate('timetable') });
                    });
                    exams.filter((e) => fold(`${e.courseName} ${e.courseCode} ${e.classroom}`).includes(q)).slice(0, 4).forEach((e) => {
                        hits.push({ label: `Thi: ${e.courseName}`, sub: `${e.examDate || ''} · ${e.classroom || '—'}`, ic: 'clock-alert', badge: 'Lịch thi', go: () => navigate('exams') });
                    });
                    courses.filter((c) => fold(`${c.courseName} ${c.courseCode}`).includes(q)).slice(0, 4).forEach((c) => {
                        hits.push({ label: c.courseName, sub: `${c.courseCode || '—'} · ${c.credits || 3} TC · Điểm: ${c.letterGrade || '—'}`, ic: 'graduation-cap', badge: 'Bảng điểm', go: () => navigate('grades') });
                    });
                    reminders.filter((r) => fold(`${r.title} ${r.subject}`).includes(q)).slice(0, 3).forEach((r) => {
                        hits.push({ label: r.title, sub: r.dueDate ? r.dueDate.replace('T', ' ').slice(0, 16) : '', ic: 'bell', badge: 'Nhắc nhở', go: () => navigate('reminders') });
                    });
                    flashcards.filter((f) => fold(`${f.front} ${f.back} ${f.courseName}`).includes(q)).slice(0, 3).forEach((f) => {
                        hits.push({ label: f.front, sub: `Thẻ nhớ · ${f.courseName || 'Chung'}`, ic: 'layers', badge: 'Thẻ nhớ', go: () => navigate('study', { tab: 'flashcards' }) });
                    });
                }

                listEl.innerHTML = hits.length
                    ? hits.map((h, i) => `
                        <button type="button" class="gsearch-item" data-gs-i="${i}">
                            <div class="row" style="gap:10px;min-width:0;flex:1;">
                                <span class="quick-icon" style="width:32px;height:32px;flex-shrink:0;">${icon(h.ic)}</span>
                                <div style="min-width:0;">
                                    <div class="fw-700 small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(h.label)}</div>
                                    <div class="xs muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(h.sub)}</div>
                                </div>
                            </div>
                            <span class="badge badge-blue" style="flex-shrink:0;">${esc(h.badge)}</span>
                        </button>
                    `).join('')
                    : `<div class="xs muted" style="padding:14px;text-align:center;">Không tìm thấy kết quả phù hợp trên thiết bị.</div>`;
                renderIcons(listEl);
                listEl.querySelectorAll('[data-gs-i]').forEach((btn) => {
                    btn.onclick = () => {
                        closeModal();
                        hits[Number(btn.dataset.gsI)]?.go();
                    };
                });
            };
            inp.addEventListener('keydown', event => {
                if (event.key === 'Enter' && !event.isComposing) {
                    event.preventDefault();
                    listEl.querySelector('[data-gs-i]')?.click();
                }
            });
            inp.addEventListener('input', draw);
            draw();
            setTimeout(() => inp.focus(), 40);
        },
    });
}

async function boot() {
    // 1. Initialize IndexedDB & safe legacy migration
    await ensureBootstrap();
    const moved = await advanceSemester().catch(() => null);
    if (moved && ((await getAll('timetables')).length || (await getAll('student_courses')).length)) toast(`Đã sang ${semesterFullLabel(moved).toLowerCase()}. Đổi lại ở Quản lý học kỳ nếu cần.`, 'info', 5000);
    const settings = await getSettings();
    applyTheme(settings || {});
    if (window.matchMedia) {
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', async () => {
            const st = await getSettings();
            if (st?.theme === 'system') applyTheme(st);
        });
    }

    // 2. Bind navigation buttons & Global Quick Search (Ctrl+K)
    document.querySelectorAll('[data-route]').forEach((el) => {
        el.addEventListener('click', () => navigate(el.dataset.route, el.dataset.tab ? { tab: el.dataset.tab } : {}));
    });
    document.getElementById('mobileMenu')?.addEventListener('click', () => {
        const portal = portalOf();
        const links = [...document.querySelectorAll('.sidebar [data-route]')].filter((el) => !el.hidden && [portal, undefined].includes(el.closest('[data-for]')?.dataset.for));
        openModal({
            title: 'Tất cả chức năng',
            html: '<div class="stack">' + links.map((link, index) => {
                const key = link.dataset.route;
                const current = link.classList.contains('active') ? 'active' : '';
                return `<button class="nav-item ${current}" data-mobile-route="${key}" data-link="${index}">${link.innerHTML}</button>`;
            }).join('') + '</div>',
            onMount(root) {
                root.querySelectorAll('[data-mobile-route]').forEach(button => {
                    button.onclick = () => {
                        closeModal();
                        const { tab } = links[button.dataset.link].dataset;
                        navigate(button.dataset.mobileRoute, tab ? { tab } : {});
                    };
                });
            },
        });
    });
    document.getElementById('btnHelp')?.addEventListener('click', async () => {
        const topic = activeRoute === 'guide' ? null : await guideFor(activeRoute, activeTab).catch(() => null);
        navigate('guide', topic ? { id: topic.id } : {});
    });
    document.getElementById('btnGlobalSearch')?.addEventListener('click', () => openGlobalSearch());
    window.addEventListener('keydown', (ev) => {
        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
            ev.preventDefault();
            openGlobalSearch();
        }
    });
    window.addEventListener('uedcalc:focus-lock', (ev) => {
        const pill = document.getElementById('topbarFocusPill');
        if (!pill) return;
        pill.hidden = !(ev.detail && ev.detail.active && Date.now() < ev.detail.until);
    });

    // 3. Theme toggle & 6-palette customizer modal
    document.getElementById('btnThemeToggle')?.addEventListener('click', async () => {
        const st = await getSettings();
        const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        st.theme = next;
        applyTheme(st);
        await putItem('app_settings', st, true);
    });
    document.getElementById('btnThemePalette')?.addEventListener('click', async () => {
        const st = await getSettings();
        openModal({
            title: 'Giao diện & Bảng màu cá nhân',
            html: renderThemeControlsHtml(st || {}),
            onMount: (root) => {
                bindThemeControls(root, st || {}, async (next) => {
                    const fresh = await getSettings();
                    fresh.theme = next.theme;
                    fresh.accentId = next.accentId;
                    fresh.customColor = next.customColor;
                    fresh.textSize = next.textSize;
                    await putItem('app_settings', fresh, true);
                });
            },
        });
    });

    // 4. Online/offline indicators
    updateNetworkStatus();
    window.addEventListener('online', () => { updateNetworkStatus(); toast('Đã kết nối mạng trở lại!', 'success'); });
    window.addEventListener('offline', () => { updateNetworkStatus(); toast('Đang ngoại tuyến — dữ liệu trên máy vẫn sẵn sàng.', 'warning'); });

    // 5. PWA install prompt
    const installBtn = document.getElementById('btnInstallPwa');
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        if (installBtn) installBtn.hidden = false;
    });
    if (installBtn) {
        installBtn.addEventListener('click', async () => {
            if (!deferredPrompt) return;
            deferredPrompt.prompt();
            await deferredPrompt.userChoice;
            deferredPrompt = null;
            installBtn.hidden = true;
        });
    }

    // 6. Register Service Worker v3
    if (navigator.serviceWorker) {
        watchWebUpdate();
        navigator.serviceWorker.register('/sw.js', { scope: '/' })
            .then(() => setTimeout(syncRemindersToSW, 1500))
            .catch((e) => console.warn('[SW] register failed:', e));
    } else if (window.UedNotify) {
        syncRemindersToSW();
    }

    // 7. Sync reminders whenever data changes
    window.addEventListener('uedcalc:data-changed', (ev) => {
        const s = ev.detail?.store;
        if (s === 'examinations' || s === 'reminders' || s === 'timetables' || s === 'semesters' || s === 'app_settings' || s === 'flashcards' || s === 'habits' || s === 'habit_ticks' || s === '*') {
            syncRemindersToSW();
        }
    });

    // 8. Hash routing
    window.addEventListener('hashchange', follow);

    // Ô chỉ toàn dấu cách coi như trống. Năm gõ nhầm kiểu 0026 bị chặn ngay ở ô ngày.
    document.addEventListener('change', (e) => { if (e.target.matches?.('input[type=text], input:not([type]), textarea') && e.target.value && !e.target.value.trim()) e.target.value = ''; }, true);
    document.addEventListener('focusin', (e) => { if (e.target.matches?.('input[type=date]:not([min]), input[type=datetime-local]:not([min])')) { const t = e.target.type === 'date' ? '' : 'T00:00'; e.target.min = `2000-01-01${t}`; if (!e.target.max) e.target.max = `2100-12-31${t}`; } });

    applyRole();
    window.addEventListener('hub:session', () => { if (!getSession() && ['advisor', 'school'].includes(activeRoute)) navigate('login', { error: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.' }); });
    const initial = parseHash();
    // Giảng viên và cán bộ mở app thì vào thẳng cổng của mình.
    if (!location.hash && getSession()) initial.route = homeOf();
    renderIcons(document);
    labelFields();
    new MutationObserver(labelSoon).observe(document.body, { childList: true, subtree: true });
    await navigate(initial.route, initial.hasParams ? initial.params : history.state?.params || {}, false);

    // 9. Rà soát rủi ro học vụ khi mở app và sau mỗi lần dữ liệu đổi
    let riskTimer = null;
    const scheduleRisk = (delay) => {
        clearTimeout(riskTimer);
        riskTimer = setTimeout(() => refreshAlerts().catch((e) => console.warn('[risk]', e)), delay);
    };
    window.addEventListener('uedcalc:data-changed', (ev) => {
        if (['student_courses', 'examinations', 'timetables', 'attendance_logs', 'student_profile', 'semesters', '*'].includes(ev.detail?.store)) scheduleRisk(1200);
    });
    scheduleRisk(1500);
    setTimeout(checkUpdate, 3000);
    startInbox();
    startSync(() => { const { params } = parseHash(); navigate(activeRoute, { ...history.state?.params, ...params, ...(activeTab ? { tab: activeTab } : {}) }, false); });
}

boot();
