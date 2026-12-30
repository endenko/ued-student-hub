/**
 * Phân tích bảng điểm trên máy sinh viên: tìm lỗi nhập liệu, xếp hạng môn nên cải thiện, đường tới mục tiêu.
 * Không gọi mạng, không đụng DOM. Mọi con số đi qua calculateAcademicStats nên khớp với bảng điểm.
 */
import {
    bandsForRule, calculateAcademicStats, courseKey, courseKeys, graduationRank, isConditionCourse, letterFromScore10, pointsFromLetter, requiredGpaForTarget, resolvePoints, ruleForCohort, termOrder,
} from '../calc-engine.js';
import { fold } from './knowledge.js';

export const RANKS = [['Khá', 2.5], ['Giỏi', 3.2], ['Xuất sắc', 3.6]];
const SPECIAL = ['P', 'I', 'X', 'R'];
const round2 = (v) => Math.floor(v * 100 + 0.5 + 1e-9) / 100;
const ruleOf = (o) => o.rule || ruleForCohort(o.cohort);
const blank = (v) => v === null || v === undefined || v === '';
export const optionsOf = (profile = {}) => ({ cohort: profile?.cohort, programCredits: profile?.programCredits || 130, disciplineCanhCao: profile?.disciplineCanhCao });

/** Điểm chữ và điểm hệ 4 đang có hiệu lực của một dòng, kể cả khi chỉ nhập điểm chữ. */
export function markOf(course, rule) {
    const r = resolvePoints(course, rule);
    return { letter: r.letter, points: r.pointsScaled === null ? null : r.pointsScaled / 10000 };
}

function groups(courses) {
    const map = new Map();
    const key = courseKeys(courses);
    courses.forEach((c) => {
        const k = key(c);
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(c);
    });
    map.forEach((list) => list.sort((a, b) => termOrder(a.semesterId, a) - termOrder(b.semesterId, b) || (Number(a.attemptNumber) || 1) - (Number(b.attemptNumber) || 1)));
    return map;
}

/** Mỗi môn một dòng: lần có hiệu lực, số lần học, có đang học lại không. */
export function officialList(courses, options = {}) {
    const rule = ruleOf(options);
    const official = calculateAcademicStats(courses, options).officialByRecordId;
    const out = [];
    groups(courses).forEach((list, key) => {
        const course = list.find((c) => official.has(c.recordId));
        if (!course) return;
        out.push({ key, course, ...markOf(course, rule), attempts: list.length, owed: markOf(course, rule).letter === 'F' && !list.some((c) => markOf(c, rule).letter === 'P'), studying: list.some((c) => !markOf(c, rule).letter) });
    });
    return out;
}

/** Thêm một lần học lại giả định, đúng cách Trường tính: không sửa điểm cũ. */
export function withRetakes(courses, picks) {
    return [...courses, ...picks.map(({ course, letter }, i) => ({
        ...course, recordId: `retake:${i}:${course.recordId}`, score10: null, letterGrade: letter, simGrade: '', courseStatus: 'completed', gradePoint: null,
        academicYear: '2099-2100', semesterType: '1', semesterId: '2099-2100__hk1', attemptNumber: 90 + i,
    }))];
}

/** Xếp hạng môn theo mức tăng điểm tích lũy nếu học lại và đạt mức `target`. */
export function improveOptions(courses, options = {}, target = 'A') {
    const rule = ruleOf(options);
    const base = calculateAcademicStats(courses, options);
    const goal = pointsFromLetter(target, rule);
    if (goal === null) return { base, list: [] };
    const list = officialList(courses, options)
        .filter((o) => o.points !== null && o.points * 10000 < goal && Number(o.course.credits) > 0)
        // Quy định 1473 (khóa 2020 trở về trước) chỉ cho học lại môn F và cải thiện môn D.
        .filter((o) => rule !== 'qd1473' || ['F', 'D'].includes(o.letter))
        .map((o) => {
            const after = calculateAcademicStats(withRetakes(courses, [{ course: o.course, letter: target }]), options);
            return { ...o, cpaAfter: after.cpa, gain: (after.cpaExact ?? 0) - (base.cpaExact ?? 0), retakeAfter: after.retakeCreditsSecond, debt: o.owed };
        })
        .sort((a, b) => Number(b.debt) - Number(a.debt) || b.gain - a.gain || Number(a.course.credits) - Number(b.course.credits));
    return { base, list };
}

/**
 * Các đường tới một mức điểm tích lũy: giữ điểm ở các môn còn lại, hoặc học cải thiện.
 * Hạng Giỏi và Xuất sắc bị hạ một mức khi tín chỉ học lại vượt 5% chương trình, nên đường cải thiện phải dừng trước ngưỡng đó.
 */
export function planForTarget(courses, options = {}, targetCpa = 3.2) {
    const rule = ruleOf(options);
    const base = calculateAcademicStats(courses, options);
    const studying = courses.filter((c) => c.courseStatus === 'in_progress' && !markOf(c, rule).letter && !c.passOnly);
    const key = courseKeys(courses);
    const passed = new Set(officialList(courses, options).filter((o) => o.letter !== 'F').map((o) => o.key));
    const nowCredits = studying.filter((c) => !passed.has(key(c))).reduce((a, c) => a + (Number(c.credits) || 0), 0);
    const remaining = Math.max(base.remainingCredits, nowCredits);
    const cpa = base.cpaExact;
    const need = (credits) => (credits > 0 && cpa !== null ? requiredGpaForTarget(cpa, base.creditsInGpa, credits, targetCpa, rule) : null);
    const best = cpa === null ? null : round2((cpa * base.creditsInGpa + 4 * remaining) / (base.creditsInGpa + remaining || 1));

    const limit = base.programCredits * 0.05;
    const rankMatters = targetCpa >= 3.2;
    const picks = [];
    let current = base;
    if (cpa !== null && base.cpa < targetCpa) {
        const pool = improveOptions(courses, options, 'A').list.filter((o) => !o.studying);
        for (const o of pool) {
            const next = calculateAcademicStats(withRetakes(courses, [...picks, o].map((p) => ({ course: p.course, letter: 'A' }))), options);
            if (rankMatters && next.retakeCreditsSecond > limit) continue;
            if (next.cpaExact <= current.cpaExact && !o.debt) continue;
            picks.push(o);
            current = next;
            if (current.cpa >= targetCpa) break;
        }
    }
    return {
        base, target: targetCpa, rank: graduationRank(targetCpa), reached: base.cpa !== null && base.cpa >= targetCpa,
        remaining, nowCredits, best, possible: best !== null && best >= targetCpa,
        all: need(remaining), now: need(nowCredits),
        improve: { picks, cpa: current.cpa, reached: current.cpa !== null && current.cpa >= targetCpa, credits: picks.reduce((a, o) => a + Number(o.course.credits), 0) },
        limit, retakeLeft: Math.max(0, Math.floor(limit - base.retakeCreditsSecond)), overLimit: base.retakeCreditsSecond > limit,
    };
}

/** Tính lại điểm tích lũy khi thử điểm cho vài môn. marks: [{course, letter}] */
export function whatIf(courses, marks, options = {}) {
    const rule = ruleOf(options);
    const base = calculateAcademicStats(courses, options);
    let list = courses.map((c) => ({ ...c }));
    const retakes = [];
    const key = courseKeys(courses);
    marks.forEach(({ course, letter }) => {
        const open = list.find((c) => key(c) === key(course) && !markOf(c, rule).letter);
        if (open) Object.assign(open, { letterGrade: letter, score10: null, courseStatus: 'completed' });
        else retakes.push({ course, letter });
    });
    list = withRetakes(list, retakes);
    return { base, after: calculateAcademicStats(list, options), retakes: retakes.length };
}

/** Điểm học phần từ các điểm thành phần, làm tròn một chữ số (Điều 8 khoản 4). */
export function combineParts(parts, rule = 'qd1586') {
    const x100 = (v) => Math.round((Number(v) || 0) * 100);
    const total = parts.reduce((a, p) => a + x100(p.weight), 0);
    if (total !== 10000) return { error: `Tổng trọng số đang là ${String(total / 100).replace('.', ',')}%, cần đúng 100%.` };
    if (parts.some((p) => Number(p.weight) > 0 && (blank(p.score) || !(Number(p.score) >= 0 && Number(p.score) <= 10)))) return { error: '' };
    const sum = parts.reduce((a, p) => a + x100(p.score) * x100(p.weight), 0);
    const score10 = Math.floor(sum / 100000 + 0.5) / 10;
    return { score10, ...letterFromScore10(score10, rule) };
}

/**
 * Tìm chỗ sai hay gặp trong bảng điểm tự nhập hoặc quét ảnh.
 * Mỗi mục có thể kèm `fix`: { label, put: [bản ghi mới], remove: [recordId] }.
 */
export function checkGrades(courses, options = {}, currentSemester = null) {
    const rule = ruleOf(options);
    const issues = [];
    const add = (id, level, title, detail, rows, fix = null) => issues.push({ id, level, title, detail, rows, fix });
    const names = (rows) => [...new Set(rows.map((c) => c.courseName || c.courseCode || 'Môn chưa có tên'))];
    const listed = (rows) => { const n = names(rows); return n.slice(0, 3).join(', ') + (n.length > 3 ? ` và ${n.length - 3} môn khác` : ''); };
    const num = (v) => String(v).replace('.', ',');

    const outOfRange = courses.filter((c) => !blank(c.score10) && !(Number(c.score10) >= 0 && Number(c.score10) <= 10));
    if (outOfRange.length) add('score-range', 'error', 'Điểm ngoài thang 0 đến 10', `${listed(outOfRange)}. Có thể thiếu dấu phẩy, ví dụ 75 thay vì 7,5.`, outOfRange);

    const mismatch = courses.filter((c) => {
        const l = String(c.letterGrade || '').toUpperCase().trim();
        if (blank(c.score10) || !l || SPECIAL.includes(l) || outOfRange.includes(c)) return false;
        return letterFromScore10(c.score10, rule).letter !== l;
    });
    if (mismatch.length) {
        const c = mismatch[0];
        add('letter', 'error', 'Điểm số và điểm chữ không khớp', `${listed(mismatch)}. Ví dụ ${num(c.score10)} là ${letterFromScore10(c.score10, rule).letter}, không phải ${c.letterGrade}. Ứng dụng đang tính theo điểm số.`, mismatch,
            { label: 'Sửa điểm chữ theo điểm số', put: mismatch.map((m) => { const v = letterFromScore10(m.score10, rule); return { ...m, letterGrade: v.letter, gradePoint: v.points, courseStatus: v.letter === 'F' ? 'failed' : m.courseStatus === 'failed' ? 'completed' : m.courseStatus }; }) });
    }

    const badCredits = courses.filter((c) => !(Number(c.credits) > 0 && Number(c.credits) <= 15));
    if (badCredits.length) add('credits', 'error', 'Số tín chỉ chưa hợp lý', `${listed(badCredits)}. Môn 0 tín chỉ không được tính vào điểm trung bình.`, badCredits);

    // Cùng môn, cùng học kỳ, cùng lần học: thường do quét ảnh hai lần.
    const seen = new Map();
    const extra = [];
    courses.forEach((c) => {
        const k = [courseKey(c), c.semesterId, Number(c.attemptNumber) || 1].join('|');
        if (seen.has(k)) extra.push(c); else seen.set(k, c);
    });
    if (extra.length) add('duplicate', 'error', 'Môn bị nhập hai lần trong cùng học kỳ', `${listed(extra)}. Bản thừa làm tăng số tín chỉ học lại.`, extra, { label: `Xóa ${extra.length} bản thừa`, remove: extra.map((c) => c.recordId) });

    const byName = new Map();
    courses.forEach((c) => { const n = fold(c.courseName).replace(/\s+/g, ' ').trim(); if (n) byName.set(n, [...(byName.get(n) || []), c]); });
    const split = [];
    byName.forEach((list) => {
        const codes = [...new Set(list.map((c) => String(c.courseCode || '').trim()).filter(Boolean))];
        const bare = list.filter((c) => !String(c.courseCode || '').trim());
        if (codes.length === 1 && bare.length) split.push(...bare.map((c) => ({ ...c, courseCode: codes[0] })));
    });
    if (split.length) add('split', 'warn', 'Có lần học thiếu mã học phần', `${listed(split)}. Ứng dụng đã tính là cùng một môn. Điền mã để đối chiếu với QLHT cho chắc.`, split, { label: 'Điền mã còn thiếu', put: split });

    const attempts = [];
    groups(courses).forEach((list) => {
        const real = list.filter((c) => !extra.includes(c));
        if (real.length > 1 && new Set(real.map((c) => Number(c.attemptNumber) || 1)).size < real.length) real.forEach((c, i) => { if ((Number(c.attemptNumber) || 1) !== i + 1) attempts.push({ ...c, attemptNumber: i + 1 }); });
    });
    if (attempts.length) add('attempt', 'warn', 'Môn học lại chưa đánh số lần học', `${listed(attempts)}. Có nhiều lần học nhưng đang ghi trùng số lần.`, attempts, { label: 'Đánh số theo thứ tự học kỳ', put: attempts });

    const condition = courses.filter((c) => !c.passOnly && String(c.letterGrade).toUpperCase() !== 'P' && isConditionCourse(c.courseName));
    if (condition.length) {
        add('condition', 'warn', 'Thể chất, quốc phòng đang được tính vào điểm trung bình', `${listed(condition)}. Đây thường là học phần điều kiện, chỉ cần đạt. Sinh viên ngành Giáo dục thể chất thì bỏ qua mục này.`, condition,
            { label: 'Chuyển thành học phần điều kiện', put: condition.map((c) => ({ ...c, passOnly: true })) });
    }

    const status = courses.filter((c) => {
        const { letter } = markOf(c, rule);
        if (outOfRange.includes(c) || mismatch.includes(c)) return false;
        if (letter && !['I', 'X'].includes(letter)) return c.courseStatus === 'in_progress' || (letter === 'F' && c.courseStatus === 'completed');
        return !letter && c.courseStatus !== 'in_progress';
    });
    if (status.length) {
        add('status', 'warn', 'Trạng thái chưa khớp với điểm', `${listed(status)}.`, status,
            { label: 'Đặt lại trạng thái theo điểm', put: status.map((c) => { const { letter } = markOf(c, rule); return { ...c, courseStatus: !letter ? 'in_progress' : letter === 'F' ? 'failed' : 'completed' }; }) });
    }

    if (currentSemester?.semesterId) {
        const now = termOrder(currentSemester.semesterId, currentSemester);
        const late = courses.filter((c) => !c.passOnly && !markOf(c, rule).letter && termOrder(c.semesterId, c) < now);
        if (late.length) add('missing', 'warn', 'Học kỳ đã qua nhưng chưa có điểm', `${listed(late)}. Trường công bố thì chép lại bảng điểm từ QLHT, ứng dụng tự cập nhật.`, late);
    }
    const noTerm = courses.filter((c) => !c.semesterId && !c.academicYear);
    if (noTerm.length) add('term', 'warn', 'Môn chưa gắn học kỳ', `${listed(noTerm)}.`, noTerm);
    return issues;
}

/**
 * Học bổng khuyến khích học tập theo kết quả học kỳ chính gần nhất (Nghị định 84/2020 Điều 8).
 * Chỉ nói được phần học tập; xét thật còn phụ thuộc rèn luyện, quỹ và danh sách của Trường.
 */
export function scholarship(stats, semesterId = '') {
    const mains = stats.semesters.filter((s) => ['1', '2'].includes(String(s.semesterType)) && s.gpa !== null && (semesterId || !s.pendingCredits));
    const s = semesterId ? mains.find((x) => x.semesterId === semesterId) : mains[mains.length - 1];
    if (!s) return null;
    const tier = s.gpa >= 3.6 ? ['Xuất sắc', 'xuất sắc'] : s.gpa >= 3.2 ? ['Giỏi', 'tốt trở lên'] : s.gpa >= 2.5 ? ['Khá', 'khá trở lên'] : null;
    return { semester: s, tier: tier?.[0] || null, conduct: tier?.[1] || '', failed: s.failedCredits, short: tier ? 0 : round2(2.5 - s.gpa) };
}

/**
 * So điểm ứng dụng tính với các dòng tổng kết QLHT in dưới mỗi học kỳ.
 * Học kỳ còn môn chưa có điểm thì QLHT tạm tính môn đó là 0 nên không so.
 */
export function compareWithPortal(courses, printed, options = {}) {
    const stats = calculateAcademicStats(courses, options);
    const rows = [];
    const waiting = [];
    printed.forEach((p) => {
        const s = stats.semesters.find((x) => x.semesterId === p.semesterId);
        const open = courses.some((c) => c.semesterId === p.semesterId && !c.passOnly && !markOf(c, stats.rule).letter);
        if (!s || open || !p.credits) { if (open) waiting.push({ ...p, app: s?.gpa ?? null }); return; }
        const cells = [['Điểm học kỳ', s.gpa, p.gpa], ['Điểm tích lũy', s.cumulativeCpa, p.cpa], ['Tín chỉ tích lũy', s.cumulativeCredits, p.credits]]
            .filter(([, , theirs]) => theirs !== null).map(([label, app, portal]) => ({ label, app, portal, ok: Math.abs((app ?? -9) - portal) < 0.0051 }));
        rows.push({ semesterId: p.semesterId, cells, ok: cells.every((c) => c.ok) });
    });
    return { rows, waiting, ok: rows.length > 0 && rows.every((r) => r.ok) };
}

export const lettersFor = (rule) => bandsForRule(rule).map(([l]) => l);
