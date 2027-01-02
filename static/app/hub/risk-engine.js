/**
 * Rà soát rủi ro học vụ trên dữ liệu trong máy (không gọi mạng, không đụng DOM).
 * Ngưỡng lấy từ QĐ 1586 Điều 10, QĐ 1498, QĐ 1473 Điều 16 (xem docs/quy-che-nguon.md).
 * Kết quả là lời nhắc sớm trên dữ liệu sinh viên tự nhập, không phải quyết định của Trường.
 */
import { calculateAcademicStats, cohortYear, courseKeys, currentWeekNumber, isConditionCourse, passOnlyPassed, resolvePoints, roundHalfUp2, ruleForCohort } from '../calc-engine.js';
import { attendanceOf, currentLogs } from './attendance.js';

export const CUM_WARN = { 1: 1.2, 2: 1.4, 3: 1.6, 4: 1.8 };
export const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, info: 3 };
/** QĐ 1473 chưa đọc được mức tối thiểu nên không nhắc khóa 2020 trở về trước. */
export const MIN_CREDITS = { qd1586: 10, qd2025: 8, qd1473: 0 };
export const MAX_CREDITS = { qd1586: 25, qd2025: 20, qd1473: 25 };
export const MAX_YEARS = 8;
export const STANDARD_YEARS = 4;
const DAY = 86400000;

export { cohortYear };

export function yearStanding(credits, rule) {
    const cuts = rule === 'qd2025' ? [39, 78, 117] : rule === 'qd1473' ? [34, 66, 100] : [33, 66, 99];
    return 1 + cuts.filter((c) => credits >= c).length;
}

const fmt = (v, d = 2) => Number(v).toFixed(d).replace('.', ',');
const semKey = (c) => c.semesterId || `${c.academicYear || 'Chưa gán'}__hk${c.semesterType || '1'}`;

/** Đã học hết thời gian chuẩn thì không xét ba điều kiện cảnh báo nữa (QĐ 1586, Điều 10 khoản 2d). */
function pastStandardTime(academicYear, cohort, rule) {
    const start = Number(String(academicYear || '').slice(0, 4));
    const cy = cohortYear(cohort);
    return rule !== 'qd1473' && Boolean(cy) && start >= cy + STANDARD_YEARS;
}

/** Lịch sử cảnh báo từng học kỳ chính. Học kỳ hè gộp vào học kỳ 2 liền trước như regulations.py. */
export function warningHistory(courses = [], options = {}) {
    const rule = options.rule || ruleForCohort(options.cohort);
    const all = calculateAcademicStats(courses, { ...options, rule });
    const order = all.semesters.map((s) => s.semesterId);
    const firstMain = all.semesters.find((s) => ['1', '2'].includes(String(s.semesterType)))?.semesterId;
    // Học kỳ mới nhất còn môn chưa công bố điểm thì chưa kết luận: một môn F ra trước không phải là trượt cả kỳ.
    const lastMain = all.semesters.filter((s) => ['1', '2'].includes(String(s.semesterType))).pop();
    let count = 0;
    const rows = all.semesters.map((s, i) => {
        const upto = new Set(order.slice(0, i + 1));
        const snap = calculateAcademicStats(courses.filter((c) => upto.has(semKey(c))), { ...options, rule });
        const row = {
            semesterId: s.semesterId, academicYear: s.academicYear, semesterType: String(s.semesterType),
            gpa: s.gpa, quality: s.quality, credits: s.credits, failed: s.failedCredits, registered: s.passedCredits + s.failedCredits,
            cpa: snap.cpa, accumulated: snap.accumulatedCredits, standing: yearStanding(snap.accumulatedCredits, rule),
            isMain: ['1', '2'].includes(String(s.semesterType)), exempt: pastStandardTime(s.academicYear, options.cohort, rule), warning: false, reasons: [], pending: s === lastMain ? s.pendingCredits : 0,
        };
        return row;
    });
    for (const row of rows) {
        if (!row.isMain) continue;
        if (row.exempt || row.pending) { row.warningsSoFar = count; continue; }
        let { gpa, failed, registered } = row;
        const summer = row.semesterType === '2' && rows.find((r) => r.academicYear === row.academicYear && r.semesterType === 'he');
        if (summer) {
            const parts = [row, summer].filter((r) => r.gpa !== null && r.credits > 0);
            const cr = parts.reduce((a, r) => a + r.credits, 0);
            gpa = cr ? roundHalfUp2(parts.reduce((a, r) => a + r.quality, 0) / cr) : null;
            failed += summer.failed;
            registered += summer.registered;
        }
        const floor = row.semesterId === firstMain ? 0.8 : 1.0;
        if (gpa !== null && gpa < floor) row.reasons.push(`Điểm trung bình học kỳ ${fmt(gpa)} dưới ${fmt(floor, 1)}`);
        if (row.cpa !== null && row.cpa < CUM_WARN[row.standing]) {
            row.reasons.push(`Điểm tích lũy ${fmt(row.cpa)} dưới ${fmt(CUM_WARN[row.standing], 1)} của năm thứ ${row.standing}`);
        }
        if (rule !== 'qd1473' && registered > 0 && failed * 2 > registered) {
            row.reasons.push(`Không đạt ${failed}/${registered} tín chỉ, vượt 50%`);
        }
        row.warning = row.reasons.length > 0;
        if (row.warning) count += 1;
        row.warningsSoFar = count;
    }
    return { rule, stats: all, semesters: rows, count };
}

/**
 * Đối chiếu với điều kiện buộc thôi học vì cảnh báo. Trả 'met' khi đã chạm điều kiện, 'near' khi chỉ còn một lần nữa.
 * QĐ 1586 và QĐ 1473: đã bị cảnh báo 2 lần mà học kỳ này vẫn thuộc diện cảnh báo.
 * QĐ 1498 (khóa 2025 trở đi): đã 3 lần, hoặc hai học kỳ chính liền nhau.
 */
export function dismissalCheck(history, warned = history.count) {
    const mains = history.semesters.filter((s) => s.isMain && !s.pending);
    const last = mains[mains.length - 1];
    if (last?.exempt) return null;
    const { stats, rule } = history;
    const twice = Boolean(last?.warning && mains[mains.length - 2]?.warning);
    if (rule === 'qd2025') {
        if (warned >= 3 || twice) return { state: 'met', why: twice ? 'Hai học kỳ chính liền nhau đều thuộc diện cảnh báo.' : `Đã có ${warned} lần thuộc diện cảnh báo.`, cite: 'QĐ 1498, sửa Điều 10 khoản 3a' };
        if (last?.warning || warned === 2) return { state: 'near', why: last?.warning ? 'Học kỳ gần nhất thuộc diện cảnh báo. Học kỳ tới bị cảnh báo nữa là đủ điều kiện buộc thôi học của khóa 2025 trở đi.' : 'Đã có 2 lần thuộc diện cảnh báo. Thêm một lần nữa là đủ điều kiện buộc thôi học.', cite: 'QĐ 1498, sửa Điều 10 khoản 3a' };
        return null;
    }
    const cite = rule === 'qd1473' ? 'QĐ 1473, Điều 16' : 'QĐ 1586, Điều 10 khoản 3';
    // Khoản 3b: tích lũy từ 1,90 và từ 115 tín chỉ thì được thêm một lần, nhưng không quá hai lần liền nhau.
    const extra = rule === 'qd1586' && stats.cpa >= 1.9 && stats.accumulatedCredits >= 115 && !(twice && mains[mains.length - 3]?.warning);
    const limit = extra ? 3 : 2;
    if (last?.warning && warned > limit) return { state: 'met', why: `Đã bị cảnh báo ${warned - 1} lần trước đó và học kỳ gần nhất vẫn thuộc diện cảnh báo.`, cite };
    if (warned >= limit) return { state: 'near', why: `Đã có ${warned} lần thuộc diện cảnh báo${last?.warning ? ', gồm học kỳ gần nhất' : ''}. Thêm một lần nữa là đủ điều kiện buộc thôi học.`, cite };
    return null;
}

/** Điểm trung bình tối thiểu cần đạt ở các môn đang học để điểm tích lũy không dưới ngưỡng. */
export function gpaToStaySafe(stats, inProgressCredits, rule) {
    if (!inProgressCredits) return null;
    const total = stats.creditsInGpa + inProgressCredits;
    const standing = yearStanding(stats.accumulatedCredits + inProgressCredits, rule);
    const need = (CUM_WARN[standing] * total - (stats.cpa || 0) * stats.creditsInGpa) / inProgressCredits;
    return { standing, threshold: CUM_WARN[standing], need: Math.max(1, Math.ceil(need * 100 - 1e-6) / 100), feasible: need <= 4 };
}

function letterOf(c, rule) {
    const { letter } = resolvePoints(c, rule);
    if (!letter || ['I', 'X', 'R'].includes(letter)) return '';
    return (c.passOnly || letter === 'P' ? passOnlyPassed(c, letter) : letter !== 'F') ? 'pass' : 'F';
}

/** Môn từng trượt và chưa đạt lần nào: [{ list, fails, studying }]. Gồm cả thể chất, quốc phòng. */
export function owedCourses(courses, rule) {
    const byCourse = new Map();
    const key = courseKeys(courses);
    courses.forEach((c) => { const k = key(c); byCourse.set(k, [...(byCourse.get(k) || []), c]); });
    return [...byCourse].map(([id, list]) => {
        const letters = list.map((c) => letterOf(c, rule));
        return { id, list, fails: letters.filter((l) => l === 'F').length, passed: letters.includes('pass'), studying: list.some((c, i) => !letters[i] && c.courseStatus === 'in_progress') };
    }).filter((x) => x.fails && !x.passed);
}

/** Tín chỉ các môn đang học sẽ cộng thêm: bỏ môn điều kiện và môn học cải thiện. `gpa`: chỉ môn vào điểm trung bình. */
export function newCredits(courses, rule, gpa = false) {
    const key = courseKeys(courses);
    const passed = new Set(courses.filter((c) => letterOf(c, rule) === 'pass').map(key));
    return courses.filter((c) => c.courseStatus === 'in_progress' && !letterOf(c, rule) && !(gpa && c.passOnly) && !isConditionCourse(c.courseName) && !passed.has(key(c)))
        .reduce((a, c) => a + (Number(c.credits) || 0), 0);
}

export function graduationForecast(stats, history, now = new Date(), semester = null) {
    const mains = history.semesters.filter((s) => s.isMain && !s.pending && s.registered > 0);
    // Kỳ đang ra điểm chưa đủ tín chỉ, tính vào thì tốc độ bị thấp đi.
    const pace = mains.length ? mains[mains.length - 1].accumulated / mains.length : 0;
    if (stats.remainingCredits <= 0) return { semestersLeft: 0, pace, label: 'Đã đủ tín chỉ' };
    if (pace < 1) return { semestersLeft: null, pace, label: 'Cần ít nhất một học kỳ có điểm để dự kiến' };
    const semestersLeft = Math.ceil(stats.remainingCredits / pace);
    // Năm học của Trường: HK1 tháng 8–12, HK2 tháng 1–6. Đếm cả học kỳ đang diễn ra.
    let half = now.getMonth() >= 7 ? 1 : 2;
    let year = half === 1 ? now.getFullYear() : now.getFullYear() - 1;
    // Học kỳ sinh viên đang đặt là hiện tại mới đúng: học kỳ 2 có thể bắt đầu từ cuối tháng 12.
    if (['1', '2'].includes(String(semester?.semesterType)) && Number(String(semester.academicYear).slice(0, 4))) { half = Number(semester.semesterType); year = Number(String(semester.academicYear).slice(0, 4)); }
    for (let i = 1; i < semestersLeft; i += 1) {
        if (half === 1) half = 2; else { half = 1; year += 1; }
    }
    return { semestersLeft, pace: Math.round(pace * 10) / 10, year, half, label: `Học kỳ ${half}, ${year}–${year + 1}` };
}

export function assessRisk(input = {}) {
    const {
        courses = [], profile = {}, semester = null, timetables = [], exams = [], attendance = [], now = new Date(),
    } = input;
    const rule = ruleForCohort(profile.cohort);
    const options = { rule, cohort: profile.cohort, programCredits: profile.programCredits || 130, disciplineCanhCao: profile.disciplineCanhCao };
    const history = warningHistory(courses, options);
    const { stats } = history;
    const items = [];
    const add = (id, severity, title, why, action, route, cite = '', params = {}) => items.push({ id, severity, title, why, action, route, cite, params });

    const warned = Math.max(history.count, Number(profile.officialWarnings) || 0);
    const last = [...history.semesters].reverse().find((s) => s.isMain && !s.pending);
    const dismissal = dismissalCheck(history, warned);
    if (dismissal) {
        add('dismissal', 'critical', dismissal.state === 'met' ? 'Có thể thuộc diện xét buộc thôi học' : 'Nguy cơ buộc thôi học', dismissal.why,
            dismissal.state === 'met' ? 'Gặp Phòng Đào tạo và giảng viên đồng hành ngay để biết kết quả xét học vụ chính thức.' : 'Gặp giảng viên đồng hành và Phòng Công tác sinh viên trong tuần này để lập kế hoạch học tập.', 'procedures', dismissal.cite);
    }
    if (last?.warning) {
        add(`warning:${last.semesterId}`, dismissal ? 'critical' : 'high', 'Học kỳ gần nhất thuộc diện cảnh báo', `${last.reasons.join('. ')}.`,
            'Xem lại các môn chưa đạt và giảm khối lượng học kỳ tới nếu cần.', 'grades', rule === 'qd1473' ? 'QĐ 1473, Điều 16' : 'QĐ 1586, Điều 10 khoản 2');
    } else if (stats.cpa !== null && last && !last.exempt) {
        const cut = CUM_WARN[last.standing];
        if (stats.cpa < cut + 0.2) add('cpa-near', 'medium', 'Điểm tích lũy sát ngưỡng cảnh báo', `Điểm tích lũy ${fmt(stats.cpa)}, ngưỡng của năm thứ ${last.standing} là ${fmt(cut, 1)}.`, 'Ưu tiên học lại, học cải thiện các môn điểm thấp nhiều tín chỉ.', 'simulator', 'QĐ 1586, Điều 10 khoản 2c');
    }

    // Môn trượt
    const owed = [];
    for (const { id, list, fails, studying } of owedCourses(courses, rule)) {
        const name = list[0].courseName || list[0].courseCode;
        if (fails >= 2) add(`repeat-f:${id}`, 'high', `Trượt lặp lại: ${name}`, `Đã trượt ${fails} lần${studying ? ', đang học lại' : ''}.`, 'Hẹn gặp giảng viên môn học và tìm nhóm học trước khi thi lần nữa.', 'targets');
        else if (!studying) owed.push(list[0]);
    }
    if (owed.length) {
        add('owed-f', owed.length >= 3 ? 'high' : 'medium', `Còn ${owed.length} môn chưa đạt chưa đăng ký học lại`, owed.map((c) => c.courseName || c.courseCode).join(', ') + '.', 'Đưa các môn này vào kế hoạch học kỳ gần nhất có mở lớp.', 'planner', 'QĐ 1586, Điều 8 khoản 5a');
    }
    const cy = cohortYear(profile.cohort);
    if (cy >= 2026 && stats.debtCredits > 24) add('debt24', 'high', 'Nợ quá 24 tín chỉ', `Đang nợ ${stats.debtCredits} tín chỉ.`, 'Lập kế hoạch trả nợ môn cùng giảng viên đồng hành.', 'planner', 'Thông tư 56/2026, Điều 14 (chờ quy định riêng của Trường)');
    const fivePct = (Number(options.programCredits) || 130) * 0.05;
    if (stats.retakeCreditsSecond > fivePct && ['Xuất sắc', 'Giỏi'].includes(stats.graduationRank)) {
        add('downgrade', 'info', 'Hạng tốt nghiệp có thể bị hạ một bậc', `Đã học lại ${stats.retakeCreditsSecond} tín chỉ, vượt 5% chương trình.`, 'Cân nhắc trước khi đăng ký thêm học phần học lại.', 'simulator', 'QĐ 1586, Điều 13 khoản 4');
    }

    // Đăng ký học kỳ hiện tại
    let inProgressCredits = 0;
    let gpaCredits = 0;
    if (semester && ['1', '2'].includes(String(semester.semesterType))) {
        const mine = courses.filter((c) => c.semesterId === semester.semesterId);
        inProgressCredits = mine.filter((c) => c.courseStatus === 'in_progress').reduce((a, c) => a + (Number(c.credits) || 0), 0);
        gpaCredits = newCredits(courses.filter((c) => c.courseStatus !== 'in_progress' || c.semesterId === semester.semesterId), rule, true);
        const credits = mine.reduce((a, c) => a + (Number(c.credits) || 0), 0);
        const hasClass = timetables.some((t) => t.semesterId === semester.semesterId);
        const start = new Date(`${semester.weekStartDate}T00:00:00`);
        const daysTo = Math.ceil((start - now) / DAY);
        // Máy chưa nhập gì thì không biết sinh viên đã đăng ký hay chưa, đừng báo động.
        if (!mine.length && !hasClass && daysTo <= 14 && (courses.length || timetables.length)) {
            add(`unregistered:${semester.semesterId}`, daysTo <= 0 ? 'high' : 'medium', 'Chưa thấy học phần nào của học kỳ này',
                daysTo <= 0 ? `Học kỳ đã vào tuần ${currentWeekNumber(semester.weekStartDate, now)} nhưng ứng dụng chưa có môn học.` : `Còn ${daysTo} ngày là vào học kỳ.`,
                'Kiểm tra trên QLHT. Đã đăng ký thì nhập thời khóa biểu, chưa đăng ký thì liên hệ Phòng Đào tạo.', 'ocr', 'QĐ 1586, Điều 10 khoản 3d', { type: 'timetable' });
        } else if (credits > 0 && credits < MIN_CREDITS[rule] && stats.remainingCredits > MIN_CREDITS[rule]) {
            add(`few-credits:${semester.semesterId}`, 'medium', 'Đăng ký dưới mức tối thiểu', `Mới có ${credits} tín chỉ, mức tối thiểu của học kỳ chính là ${MIN_CREDITS[rule]}.`, 'Xem gợi ý môn để đăng ký bổ sung.', 'planner', rule === 'qd2025' ? 'QĐ 1498, Điều 6 khoản 5' : 'QĐ 1586, Điều 6');
        } else if (credits > MAX_CREDITS[rule]) {
            add(`many-credits:${semester.semesterId}`, 'medium', 'Đăng ký quá mức tối đa', `Đang có ${credits} tín chỉ, mức tối đa là ${MAX_CREDITS[rule]}.`, 'Kiểm tra lại số tín chỉ hoặc chuyển bớt môn sang học kỳ sau.', 'planner');
        }
    }

    // Vắng học, vắng thi
    for (const log of currentLogs(attendance, semester)) {
        const { max, used, state } = attendanceOf(log);
        if (state === 'over') add(`absent:${log.attendanceId || log.courseKey}`, 'critical', `Vượt 20% số tiết vắng: ${log.courseName}`, `Đã vắng ${used} tiết, giới hạn ${max} tiết.`, 'Gặp giảng viên ngay để hỏi về điều kiện dự thi.', 'study', '', { tab: 'attendance' });
        else if (state === 'near') add(`absent:${log.attendanceId || log.courseKey}`, 'high', `Sắp hết số tiết được vắng: ${log.courseName}`, `Đã vắng ${used}/${max} tiết.`, 'Không vắng thêm. Có lý do chính đáng thì nộp đơn xin phép.', 'study', '', { tab: 'attendance' });
    }
    for (const ex of exams.filter((e) => e.status === 'absent')) {
        add(`exam-absent:${ex.examId}`, 'high', `Vắng thi: ${ex.courseName}`, `Buổi thi ngày ${String(ex.examDate || '').split('-').reverse().join('/')}.`, 'Nộp đơn hoãn thi kèm minh chứng, hỏi lịch thi bổ sung.', 'procedures', '', { id: 'hoan-thi' });
    }

    // Thời gian đào tạo
    if (cy) {
        const elapsed = (now - new Date(cy, 8, 1)) / (365.25 * DAY);
        const left = MAX_YEARS - elapsed;
        if (left <= 1.5 && stats.remainingCredits > 0) add('time-limit', left <= 0.5 ? 'critical' : 'high', 'Sắp hết thời gian đào tạo tối đa', `Còn khoảng ${Math.max(0, Math.round(left * 12))} tháng và ${stats.remainingCredits} tín chỉ.`, 'Gặp Phòng Đào tạo để chốt lộ trình hoàn thành.', 'planner', 'QĐ 1586, Điều 2 khoản 5');
    }

    items.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
    const top = items[0]?.severity;
    const hasData = courses.length > 0 || timetables.length > 0;
    const level = !hasData ? 'unknown' : top === 'critical' ? 'critical' : top === 'high' ? 'high' : top === 'medium' ? 'medium' : 'ok';
    return {
        level, items, history, stats, rule, warned, dismissal, inProgressCredits, gpaCredits,
        safe: last?.exempt ? null : gpaToStaySafe(stats, gpaCredits, rule), forecast: graduationForecast(stats, history, now, semester),
    };
}

/**
 * Nhắc tối đa hai lần cho mỗi rủi ro: lần 1 khi phát hiện, lần 2 sau 7 ngày nếu vẫn còn.
 * Trả bản ghi cần lưu và danh sách cần hiện thông báo.
 */
export function planAlerts(items = [], existing = [], now = Date.now(), gapDays = 7) {
    const old = new Map(existing.map((a) => [a.alertId, a]));
    const live = new Set();
    const save = [];
    const notify = [];
    for (const it of items.filter((x) => x.severity !== 'info')) {
        live.add(it.id);
        const rec = old.get(it.id);
        if (!rec || rec.resolvedAt) {
            const fresh = { alertId: it.id, title: it.title, severity: it.severity, stage: 1, firstAt: now, lastAt: now, seen: false, resolvedAt: null };
            save.push(fresh);
            notify.push({ ...it, stage: 1 });
        } else if (rec.stage < 2 && !rec.seen && now - rec.lastAt >= gapDays * DAY) {
            save.push({ ...rec, title: it.title, severity: it.severity, stage: 2, lastAt: now });
            notify.push({ ...it, stage: 2 });
        }
    }
    for (const rec of existing) if (!rec.resolvedAt && !live.has(rec.alertId)) save.push({ ...rec, resolvedAt: now });
    return { save, notify };
}

export function graduationChecklist(stats, profile = {}) {
    const g = profile.graduation || {};
    return [
        { id: 'credits', auto: true, done: stats.accumulatedCredits >= stats.programCredits, label: `Tích lũy đủ ${stats.programCredits} tín chỉ`, detail: `Đang có ${stats.accumulatedCredits}` },
        { id: 'cpa', auto: true, done: stats.cpa !== null && stats.cpa >= 2, label: 'Điểm tích lũy từ 2,00', detail: stats.cpa === null ? 'Chưa có điểm' : `Đang là ${fmt(stats.cpa)}` },
        { id: 'debt', auto: true, done: stats.counts.total > 0 && stats.debtCredits === 0, label: 'Không còn môn chưa đạt', detail: stats.debtCredits ? `Còn ${stats.debtCredits} tín chỉ` : stats.counts.total ? 'Không nợ môn' : 'Chưa có điểm' },
        { id: 'language', done: Boolean(g.language), label: 'Chuẩn đầu ra ngoại ngữ' },
        { id: 'digital', done: Boolean(g.digital), label: cohortYear(profile.cohort) >= 2025 ? 'Chuẩn năng lực số' : 'Chuẩn đầu ra tin học' },
        { id: 'defense', done: Boolean(g.defense), label: 'Chứng chỉ Giáo dục quốc phòng – an ninh' },
        { id: 'pe', done: Boolean(g.pe), label: 'Hoàn thành Giáo dục thể chất' },
    ];
}
