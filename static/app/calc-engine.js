/**
 * UED Calculate Offline Exact Grade Calculation & Conflict Engine
 * Mirrors regulations.py & solver.py using integer-scaled arithmetic (×10000) to avoid float drift.
 * Strictly distinguishes GPA (single semester) vs CPA (credit-weighted deduplicated cumulative).
 */
export const BANDS_1586 = [
    ['A+', 95, 40000],
    ['A', 85, 40000],
    ['B+', 80, 35000],
    ['B', 70, 30000],
    ['C+', 65, 25000],
    ['C', 55, 20000],
    ['D+', 50, 15000],
    ['D', 40, 10000],
    ['F', 0, 0],
];

export const BANDS_1473 = [
    ['A', 85, 40000],
    ['B', 70, 30000],
    ['C', 55, 20000],
    ['D', 40, 10000],
    ['F', 0, 0],
];

export const PERIODS = {
    1: ['07:00', '07:50'],
    2: ['07:50', '08:40'],
    3: ['08:45', '09:35'],
    4: ['09:40', '10:30'],
    5: ['10:35', '11:25'],
    6: ['11:25', '12:15'],
    7: ['13:00', '13:50'],
    8: ['13:50', '14:40'],
    9: ['14:45', '15:35'],
    10: ['15:40', '16:30'],
    11: ['16:35', '17:25'],
    12: ['17:25', '18:15'],
    13: ['19:50', '20:40'],
    14: ['20:45', '21:35'],
    15: ['21:40', '22:30'],
};

/** Năm vào trường, đọc được cả "2024", "K24", "Khóa 2024–2028" và "24SPT1". Không chắc thì trả null. */
export function cohortYear(cohort) {
    const text = String(cohort || '');
    const full = text.match(/(?<!\d)20\d{2}(?!\d)/);
    if (full) return Number(full[0]);
    const short = text.match(/(?<!\d)\d{2}(?!\d)/);
    return short && Number(short[0]) >= 10 && Number(short[0]) < 40 ? 2000 + Number(short[0]) : null;
}

export function ruleForCohort(cohort) {
    const y = cohortYear(cohort);
    return !y ? 'qd1586' : y <= 2020 ? 'qd1473' : y >= 2025 ? 'qd2025' : 'qd1586';
}

export function ruleLabel(rule) {
    if (rule === 'qd1473') return 'QĐ 1473/QĐ-ĐHSP-ĐT (Khóa ≤ 2020)';
    if (rule === 'qd2025') return 'QĐ 1586 thang điểm · QĐ 1498 trình độ năm (Khóa 2025+)';
    return 'QĐ 1586/QĐ-ĐHSP (Khóa 2021–2024)';
}

export function bandsForRule(rule) {
    return rule === 'qd1473' ? BANDS_1473 : BANDS_1586;
}

export function roundHalfUp1(val) {
    return Math.floor(Number(val) * 10 + 0.5 + 1e-9) / 10;
}

export function roundHalfUp2(scaled10000) {
    // scaled10000 -> rounded 2 decimals (e.g. 31450 -> 3.15)
    return Math.floor(scaled10000 / 100 + 0.5 + 1e-9) / 100;
}

export function letterFromScore10(score10, rule = 'qd1586') {
    if (score10 === null || score10 === undefined || score10 === '') return { letter: '', pointsScaled: null, points: null };
    const s = Math.round(roundHalfUp1(score10) * 10);
    if (Number.isNaN(s) || s < 0 || s > 100) return { letter: '', pointsScaled: null, points: null };
    for (const [name, min10x, ptsScaled] of bandsForRule(rule)) {
        if (s >= min10x) return { letter: name, pointsScaled: ptsScaled, points: ptsScaled / 10000 };
    }
    return { letter: 'F', pointsScaled: 0, points: 0 };
}

export function pointsFromLetter(letter, rule = 'qd1586') {
    const clean = String(letter || '').toUpperCase().replace(/\s+/g, '');
    for (const [name, _min, ptsScaled] of bandsForRule(rule)) {
        if (name === clean) return ptsScaled;
    }
    return null;
}

export function classifyGpa(gpa) {
    if (gpa === null || gpa === undefined || Number.isNaN(gpa)) return null;
    if (gpa >= 3.6) return 'Xuất sắc';
    if (gpa >= 3.2) return 'Giỏi';
    if (gpa >= 2.5) return 'Khá';
    if (gpa >= 2.0) return 'Trung bình';
    if (gpa >= 1.0) return 'Yếu';
    return 'Kém';
}

export function graduationRank(gpa) {
    if (gpa === null || gpa === undefined || Number.isNaN(gpa)) return null;
    if (gpa >= 3.6) return 'Xuất sắc';
    if (gpa >= 3.2) return 'Giỏi';
    if (gpa >= 2.5) return 'Khá';
    if (gpa >= 2.0) return 'Trung bình';
    return 'Chưa đủ điều kiện';
}

export function downgradeRank(rank) {
    // Chỉ hạng Xuất sắc và Giỏi bị hạ (QĐ 1586 Điều 13 khoản 4), hạng Khá giữ nguyên.
    return { 'Xuất sắc': 'Giỏi', 'Giỏi': 'Khá' }[rank] || rank;
}

export function resolvePoints(course, rule = 'qd1586', useSim = false) {
    if (useSim && course.simGrade) {
        const ps = pointsFromLetter(course.simGrade, rule);
        if (ps !== null) return { letter: course.simGrade.toUpperCase(), pointsScaled: ps, source: 'sim' };
    }
    if (course.score10 !== null && course.score10 !== undefined && course.score10 !== '') {
        const conv = letterFromScore10(course.score10, rule);
        if (conv.letter) return { letter: conv.letter, pointsScaled: conv.pointsScaled, source: 'score10' };
    }
    const rawLetter = String(course.letterGrade || '').toUpperCase().trim();
    if (rawLetter === 'P' || rawLetter === 'I' || rawLetter === 'X' || rawLetter === 'R') {
        return { letter: rawLetter, pointsScaled: null, source: 'special' };
    }
    const ps = pointsFromLetter(rawLetter, rule);
    if (ps !== null) return { letter: rawLetter, pointsScaled: ps, source: 'letter' };
    return { letter: '', pointsScaled: null, source: 'none' };
}

export function courseKey(c) {
    const code = String(c.courseCode || '').trim().toLowerCase();
    const name = String(c.courseName || '').trim().toLowerCase().replace(/\s+/g, ' ');
    return code || name || c.recordId;
}

/**
 * Trả hàm cho biết hai dòng có phải cùng một môn không, xét trên cả bảng điểm.
 * Lần học trước thiếu mã, hoặc Trường đổi mã giữa hai kỳ, thì vẫn là một môn học lại.
 * Hai mã khác nhau học cùng một kỳ thì là hai môn, dù trùng tên.
 */
export function courseKeys(courses = []) {
    const code = (c) => String(c.courseCode || '').trim().toLowerCase();
    // Bỏ dấu khi so tên: ảnh quét hay rơi mất dấu.
    const name = (c) => String(c.courseName || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').trim().replace(/\s+/g, ' ');
    const term = (c) => c.semesterId || `${c.academicYear || ''}__hk${c.semesterType || ''}`;
    const byName = new Map();
    for (const c of courses) {
        if (!name(c)) continue;
        if (!byName.has(name(c))) byName.set(name(c), new Map());
        const codes = byName.get(name(c));
        if (code(c)) codes.set(code(c), (codes.get(code(c)) || new Set()).add(term(c)));
    }
    const parent = new Map();
    const root = (k) => { while (parent.has(k)) k = parent.get(k); return k; };
    const nameKey = new Map();
    for (const n of [...byName.keys()].sort()) {
        const codes = byName.get(n);
        const list = [...codes.keys()].sort();
        const terms = list.flatMap((k) => [...codes.get(k)]);
        if (!list.length || new Set(terms).size < terms.length) continue;
        nameKey.set(n, list[0]);
        for (const k of list.slice(1)) if (root(k) !== root(list[0])) parent.set(root(k), root(list[0]));
    }
    return (c) => root(code(c) || nameKey.get(name(c)) || name(c) || c.recordId);
}

/** Đây là lần học thứ mấy: đếm các lần có trong bảng điểm ở học kỳ trước đó, nhận ra cả khi thiếu mã hoặc đổi mã. */
export function attemptOf(course, courses = []) {
    const rows = [...courses.filter((c) => c.recordId !== course.recordId), course];
    const key = courseKeys(rows);
    const at = termOrder(course.semesterId, course);
    return rows.filter((c) => c !== course && key(c) === key(course) && termOrder(c.semesterId, c) < at).length + 1;
}

/** Môn chỉ xét đạt hay không: P, hoặc từ 5,0 trên thang 10 (QĐ 1586 Điều 8 khoản 3b). */
export function passOnlyPassed(c, letter) {
    if (letter === 'P') return true;
    if (c.score10 !== null && c.score10 !== undefined && c.score10 !== '') return roundHalfUp1(c.score10) >= 5;
    return Boolean(letter) && letter !== 'F';
}

const CONDITION = /(giao duc the chat|\bgdtc\b|giao duc quoc phong|\bgdqp)/;
/** Giáo dục thể chất, quốc phòng: phải đạt để ra trường nhưng QLHT và CTĐT không cộng vào tín chỉ tích lũy. */
export function isConditionCourse(name) {
    const s = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return CONDITION.test(s) && !/(phuong phap|ly luan|day hoc|tam ly)/.test(s);
}

export function termOrder(semId, c) {
    const ay = String(c.academicYear || (semId || '').split('__')[0] || '9999');
    const y = parseInt(ay.split('-')[0], 10) || 9999;
    const typeRaw = String(c.semesterType || ((semId || '').split('__')[1] || '').replace('hk', '') || '1').toLowerCase();
    const kMap = { '1': 1, '2': 2, he: 3, phu: 4 };
    return y * 10 + (kMap[typeRaw] || 9);
}

/**
 * Computes exact semester GPAs, cumulative CPA, scoped CPA, retake tracking, and distribution.
 * NEVER averages semester GPAs — always weights by credits across official deduplicated attempts.
 */
export function calculateAcademicStats(courses = [], options = {}) {
    const rule = options.rule || ruleForCohort(options.cohort);
    const programCredits = Number(options.programCredits) || 130;
    const useSim = Boolean(options.useSim);
    const discipline = Boolean(options.disciplineCanhCao);

    const sorted = courses
        .map((c, idx) => ({ c, idx, order: termOrder(c.semesterId, c), attempt: Number(c.attemptNumber) || 1 }))
        .sort((a, b) => a.order - b.order || a.attempt - b.attempt || a.idx - b.idx);

    const keyOf = courseKeys(courses);
    const seen = new Map();
    const bySemester = new Map();
    let completedCount = 0;
    let failedCount = 0;
    let inProgressCount = 0;
    const letterDist = {};
    const pending = new Map();

    for (const entry of sorted) {
        const c = entry.c;
        const credits = Math.max(0, Number(c.credits) || 0);
        const res = resolvePoints(c, rule, useSim);
        const passOnly = Boolean(c.passOnly) || res.letter === 'P';

        if (!res.letter || c.courseStatus === 'in_progress' && !useSim && !res.letter) {
            inProgressCount += 1;
            if (!passOnly) pending.set(c.semesterId, (pending.get(c.semesterId) || 0) + credits);
            continue;
        }
        if (['I', 'X', 'R'].includes(res.letter)) {
            continue;
        }

        const semId = c.semesterId || `${c.academicYear || 'Chưa gán'}__hk${c.semesterType || '1'}`;
        if (!bySemester.has(semId)) {
            bySemester.set(semId, {
                semesterId: semId,
                academicYear: c.academicYear || '',
                semesterType: c.semesterType || '1',
                order: entry.order,
                quality: 0,
                credits: 0,
                passedCredits: 0,
                failedCredits: 0,
                courses: [],
            });
        }
        const semBucket = bySemester.get(semId);
        semBucket.courses.push(Object.assign({}, c, { _resolvedLetter: res.letter, _pointsScaled: res.pointsScaled }));
        if (!passOnly && res.pointsScaled !== null) {
            semBucket.quality += credits * res.pointsScaled;
            semBucket.credits += credits;
        }
        if (passOnly ? !passOnlyPassed(c, res.letter) : res.letter === 'F') {
            semBucket.failedCredits += credits;
        } else {
            semBucket.passedCredits += credits;
        }

        const key = keyOf(c);
        if (!seen.has(key)) seen.set(key, []);
        seen.get(key).push({ credits, res, passOnly, order: entry.order, attempt: entry.attempt, course: c });
    }

    // Deduplicate official attempt per course under active UED regulation
    let totalQuality = 0;
    let totalGpaCredits = 0;
    let passedCredits = 0;
    let passOnlyCredits = 0;
    let debtCredits = 0;
    let retakeCreditsSecond = 0;
    let retakeCourseCount = 0;
    const officialByRecordId = new Map();

    for (const attempts of seen.values()) {
        const graded = attempts.filter((a) => !a.passOnly && a.res.pointsScaled !== null);
        const pOnly = attempts.filter((a) => a.passOnly);
        if (pOnly.length) {
            // Đạt một lần là xong, lần sau không làm mất kết quả đã đạt.
            const done = pOnly.filter((a) => passOnlyPassed(a.course, a.res.letter)).pop();
            // Vừa có lần chỉ xét đạt (được miễn, chuyển điểm) vừa có lần có điểm: tín chỉ chỉ tính một lần, ở lần có điểm.
            if (done && graded.some((a) => a.res.letter !== 'F')) { /* tính ở dưới */ } else if (done) {
                if (!isConditionCourse(done.course.courseName)) passOnlyCredits += done.credits;
                completedCount += 1;
            } else if (!graded.length) {
                debtCredits += pOnly[pOnly.length - 1].credits;
                failedCount += 1;
            }
        }
        if (!graded.length) continue;
        if (graded.length >= 2) {
            retakeCourseCount += 1;
            for (let i = 1; i < graded.length; i++) retakeCreditsSecond += graded[i].credits;
        }

        let chosen = graded[0];
        if (rule === 'qd1473') {
            for (const a of graded) {
                if (a.res.pointsScaled >= chosen.res.pointsScaled) chosen = a;
            }
        } else {
            // QĐ 1586 / 2025: failed -> latest attempt; passed improvement -> highest attempt
            for (const a of graded) {
                if (chosen.res.letter === 'F' || a.res.pointsScaled >= chosen.res.pointsScaled) {
                    chosen = a;
                }
            }
        }
        officialByRecordId.set(chosen.course.recordId, true);
        if (chosen.res.letter === 'F') {
            if (!pOnly.some((a) => passOnlyPassed(a.course, a.res.letter))) {
                debtCredits += chosen.credits;
                failedCount += 1;
            }
        } else {
            totalQuality += chosen.credits * chosen.res.pointsScaled;
            totalGpaCredits += chosen.credits;
            passedCredits += chosen.credits;
            completedCount += 1;
            letterDist[chosen.res.letter] = (letterDist[chosen.res.letter] || 0) + chosen.credits;
        }
    }

    const cpa = totalGpaCredits > 0 ? roundHalfUp2(totalQuality / totalGpaCredits) : null;
    // Chưa làm tròn: để so mức tăng rất nhỏ khi xếp hạng môn nên cải thiện.
    const cpaExact = totalGpaCredits > 0 ? totalQuality / totalGpaCredits / 10000 : null;
    const totalAccumulated = passedCredits + passOnlyCredits;
    const remainingCredits = Math.max(0, programCredits - totalAccumulated);
    const fivePercentLimit = Math.round(programCredits * 0.05 * 10) / 10;
    const downgraded = retakeCreditsSecond > programCredits * 0.05 || discipline;
    const baseRank = graduationRank(cpa);
    const finalRank = downgraded && baseRank ? downgradeRank(baseRank) : baseRank;

    // Build chronological semester series with running cumulative CPA
    const sortedSems = Array.from(bySemester.values()).sort((a, b) => a.order - b.order);
    const runningSeen = new Map();
    const semesters = sortedSems.map((s) => {
        const gpa = s.credits > 0 ? roundHalfUp2(s.quality / s.credits) : null;
        for (const row of s.courses) {
            if (row.passOnly || ['P', 'I', 'X', 'R'].includes(row._resolvedLetter) || row._pointsScaled === null) continue;
            const k = keyOf(row);
            if (!runningSeen.has(k)) runningSeen.set(k, []);
            runningSeen.get(k).push({ credits: Number(row.credits) || 0, letter: row._resolvedLetter, pts: row._pointsScaled });
        }
        let rq = 0;
        let rc = 0;
        for (const atts of runningSeen.values()) {
            let ch = atts[0];
            for (const a of atts) {
                if (rule === 'qd1473') {
                    if (a.pts >= ch.pts) ch = a;
                } else if (ch.letter === 'F' || a.pts >= ch.pts) {
                    ch = a;
                }
            }
            if (ch.letter !== 'F') {
                rq += ch.credits * ch.pts;
                rc += ch.credits;
            }
        }
        const cum = rc > 0 ? roundHalfUp2(rq / rc) : null;
        return {
            semesterId: s.semesterId,
            academicYear: s.academicYear,
            semesterType: s.semesterType,
            gpa,
            quality: s.quality,
            cumulativeCpa: cum,
            cumulativeCredits: rc,
            pendingCredits: pending.get(s.semesterId) || 0,
            credits: s.credits,
            passedCredits: s.passedCredits,
            failedCredits: s.failedCredits,
            courseCount: s.courses.length,
        };
    });

    // Next tier delta
    const tiers = [
        { label: 'Khá', min: 2.5 },
        { label: 'Giỏi', min: 3.2 },
        { label: 'Xuất sắc', min: 3.6 },
    ];
    let nextTier = null;
    if (cpa !== null) {
        for (const t of tiers) {
            if (cpa + 1e-9 < t.min) {
                nextTier = { label: t.label, target: t.min, gap: Math.round((t.min - cpa) * 100) / 100 };
                break;
            }
        }
    }

    return {
        rule,
        ruleLabel: ruleLabel(rule),
        cpa,
        cpaExact,
        classification: classifyGpa(cpa),
        graduationRank: baseRank,
        finalGraduationRank: finalRank,
        downgraded,
        nextTier,
        creditsInGpa: totalGpaCredits,
        passedCredits,
        passOnlyCredits,
        accumulatedCredits: totalAccumulated,
        remainingCredits,
        programCredits,
        debtCredits,
        retakeCreditsSecond,
        retakeCourseCount,
        fivePercentLimit,
        counts: {
            total: courses.length,
            completed: completedCount,
            failed: failedCount,
            inProgress: inProgressCount,
        },
        letterDistribution: letterDist,
        semesters,
        officialByRecordId,
    };
}

export function requiredGpaForTarget(currentCpa, currentCredits, remainingCredits, targetCpa, rule = 'qd1586') {
    const rem = Number(remainingCredits) || 0;
    if (rem <= 0) return null;
    const cur = Number(currentCpa) || 0;
    const cc = Number(currentCredits) || 0;
    const tgt = Number(targetCpa) || 3.2;
    const scaled = ((tgt * (cc + rem) - cur * cc) / rem) * 10000;
    const raw = roundHalfUp2(scaled);
    return {
        raw,
        required: Math.max(0, raw),
        feasible: raw <= 4.0,
        alreadyReached: raw <= 0,
        equivalentLetter: raw <= 4.0 ? nearestLetter(Math.max(0, raw), rule) : null,
    };
}

export function nearestLetter(gpaVal, rule = 'qd1586') {
    const bands = [...bandsForRule(rule)].sort((a, b) => a[2] - b[2] || a[0].length - b[0].length);
    for (const [name, _min, ptsScaled] of bands) {
        if (ptsScaled / 10000 + 1e-9 >= gpaVal) return name;
    }
    return 'A';
}

/** "1-3, 5, 7–9" thành [1,2,3,5,7,8,9]. Trả null khi có chỗ không đọc được, để không lưu thiếu mà người dùng không hay. */
export function parseNumberList(text, max) {
    const out = new Set();
    for (const part of String(text || '').split(/[,;\s]+(?![-–—])/).filter(Boolean)) {
        const m = part.replace(/\s+/g, '').match(/^(\d{1,2})(?:[-–—](\d{1,2}))?$/);
        const from = m && Number(m[1]);
        const to = m && Number(m[2] || m[1]);
        if (!m || from < 1 || to > max || to < from) return null;
        for (let n = from; n <= to; n += 1) out.add(n);
    }
    return [...out].sort((a, b) => a - b);
}

export function toMinutes(hhmm) {
    if (!hhmm || !String(hhmm).includes(':')) return null;
    const [h, m] = String(hhmm).split(':').map((x) => parseInt(x, 10));
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
}

export function detectConflicts(classes = []) {
    const conflicts = [];
    for (let i = 0; i < classes.length; i++) {
        const a = classes[i];
        const da = Number(a.weekday || 0);
        const sa = toMinutes(a.startTime);
        const ea = toMinutes(a.endTime);
        const wa = new Set((a.studyWeeks || []).map(Number));
        if (!da || sa === null || ea === null) continue;
        for (let j = i + 1; j < classes.length; j++) {
            const b = classes[j];
            if (Number(b.weekday || 0) !== da) continue;
            const sb = toMinutes(b.startTime);
            const eb = toMinutes(b.endTime);
            if (sb === null || eb === null) continue;
            if (Math.max(sa, sb) < Math.min(ea, eb)) {
                const wb = new Set((b.studyWeeks || []).map(Number));
                const shared = [];
                if (wa.size && wb.size) {
                    for (const w of wa) if (wb.has(w)) shared.push(w);
                    if (!shared.length) continue;
                }
                conflicts.push({
                    aId: a.timetableId,
                    bId: b.timetableId,
                    aName: a.courseName,
                    bName: b.courseName,
                    weekday: da,
                    sharedWeeks: shared.sort((x, y) => x - y),
                });
            }
        }
    }
    return conflicts;
}

/** `meetingsOn(iso)` trả các buổi học thật của một ngày (đã tính nghỉ và dời); không có thì so theo thứ và tuần. */
export function detectExamConflictsWithTimetable(exams = [], classes = [], weekStartDate = '', meetingsOn = null) {
    const map = {};
    if (!exams.length) return map;
    for (let i = 0; i < exams.length; i++) {
        const ex = exams[i];
        if (!ex.examDate || !ex.startTime) continue;
        const eStart = toMinutes(ex.startTime);
        const eEnd = toMinutes(ex.endTime) || (eStart + 90);
        // Check against other exams same date
        for (let j = i + 1; j < exams.length; j++) {
            const other = exams[j];
            if (other.examDate !== ex.examDate || !other.startTime) continue;
            const oStart = toMinutes(other.startTime);
            const oEnd = toMinutes(other.endTime) || (oStart + 90);
            if (Math.max(eStart, oStart) < Math.min(eEnd, oEnd)) {
                (map[ex.examId] = map[ex.examId] || []).push(`Trùng lịch thi với ${other.courseName}`);
                (map[other.examId] = map[other.examId] || []).push(`Trùng lịch thi với ${ex.courseName}`);
            }
        }
        // Check against classes occurring that weekday & week
        const d = new Date(`${ex.examDate}T00:00:00`);
        if (Number.isNaN(d.getTime())) continue;
        const jsDay = d.getDay();
        const vnDay = jsDay === 0 ? 8 : jsDay + 1;
        let weekNum = null;
        if (weekStartDate) {
            const startD = new Date(`${weekStartDate}T00:00:00`);
            if (!Number.isNaN(startD.getTime())) {
                weekNum = Math.floor((d - startD) / (7 * 86400000)) + 1;
            }
        }
        for (const cl of meetingsOn ? meetingsOn(ex.examDate) : classes) {
            if (!meetingsOn && Number(cl.weekday) !== vnDay) continue;
            if (!meetingsOn && weekNum !== null && Array.isArray(cl.studyWeeks) && cl.studyWeeks.length && !cl.studyWeeks.includes(weekNum)) continue;
            const cStart = toMinutes(cl.startTime);
            const cEnd = toMinutes(cl.endTime);
            if (cStart === null || cEnd === null) continue;
            if (Math.max(eStart, cStart) < Math.min(eEnd, cEnd)) {
                (map[ex.examId] = map[ex.examId] || []).push(`Trùng giờ với ${cl.courseName}`);
            }
        }
    }
    return map;
}

export function currentWeekNumber(weekStartDate, refDate = new Date()) {
    if (!weekStartDate) return 1;
    const start = new Date(`${weekStartDate}T00:00:00`);
    if (Number.isNaN(start.getTime())) return 1;
    const diff = Math.floor((refDate - start) / (7 * 86400000)) + 1;
    return Math.max(1, diff);
}

export function formatVnNumber(val, decimals = 2) {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
    return Number(val).toFixed(decimals).replace('.', ',');
}

export function weekdayLabel(vnDay) {
    const map = { 2: 'Thứ Hai', 3: 'Thứ Ba', 4: 'Thứ Tư', 5: 'Thứ Năm', 6: 'Thứ Sáu', 7: 'Thứ Bảy', 8: 'Chủ Nhật' };
    return map[Number(vnDay)] || `Thứ ${vnDay}`;
}

export function shortDayLabel(vnDay) {
    return Number(vnDay) === 8 ? 'CN' : `T${vnDay}`;
}

export function vnDayFromDate(date = new Date()) {
    const d = date.getDay();
    return d === 0 ? 8 : d + 1;
}
