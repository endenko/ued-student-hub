/**
 * Gom buổi học, lịch thi và hạn nộp thành một dòng thời gian.
 * Ngày luôn tính theo giờ trên máy, không dùng toISOString vì ở Việt Nam trước 7 giờ sáng sẽ lùi một ngày.
 */
import { currentWeekNumber, toMinutes, vnDayFromDate, weekdayLabel } from '../calc-engine.js';

const pad = (n) => String(n).padStart(2, '0');
export const localIso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromIso = (iso) => { const [y, m, d] = String(iso || '').slice(0, 10).split('-').map(Number); return y && m && d ? new Date(y, m - 1, d) : null; };
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Tuần 1 tính từ Thứ Hai: ngày lệch được đưa về Thứ Hai của tuần đó, nếu không mọi buổi học sẽ lệch ngày. */
export function mondayOf(iso) {
    const d = fromIso(iso);
    return d ? localIso(addDays(d, -((d.getDay() + 6) % 7))) : '';
}

/** Số ngày theo tờ lịch: tối nay tới sáng mai là 1. */
export function daysUntil(iso, now = new Date()) {
    const d = fromIso(iso);
    return d ? Math.round((d - addDays(now, 0)) / 86400000) : null;
}

/** "Thứ Tư 30/12"; thêm năm khi khác năm hiện tại quá nửa năm. */
export function vnDate(iso, now = new Date()) {
    const d = fromIso(iso);
    if (!d) return 'Chưa có ngày';
    const year = Math.abs(d - now) > 180 * 86400000 ? `/${d.getFullYear()}` : '';
    return `${weekdayLabel(vnDayFromDate(d))} ${d.getDate()}/${d.getMonth() + 1}${year}`;
}

export function dayTitle(iso, now = new Date()) {
    const n = daysUntil(iso, now);
    return n === 0 ? 'Hôm nay' : n === 1 ? 'Ngày mai' : vnDate(iso, now);
}

export function meetsInWeek(cl, week, totalWeeks = 16) {
    const weeks = (cl.studyWeeks || []).map(Number);
    return weeks.length ? weeks.includes(week) : week >= 1 && week <= totalWeeks;
}

const semClasses = (classes, sem) => (sem ? classes.filter((c) => c.semesterId === sem.semesterId) : []);

export function classesOn(date, classes, sem) {
    if (!sem?.weekStartDate || addDays(date, 0) < fromIso(sem.weekStartDate)) return [];
    const week = currentWeekNumber(sem.weekStartDate, date);
    return semClasses(classes, sem)
        .filter((c) => Number(c.weekday) === vnDayFromDate(date) && meetsInWeek(c, week, Number(sem.totalWeeks) || 16))
        .sort((a, b) => (toMinutes(a.startTime) || 0) - (toMinutes(b.startTime) || 0));
}

/** Buổi đang học hoặc buổi kế tiếp, tìm trong 26 tuần tới. */
export function nextClass(classes, sem, now = new Date()) {
    const min = now.getHours() * 60 + now.getMinutes();
    for (let i = 0; i < 182; i++) {
        const date = addDays(now, i);
        for (const c of classesOn(date, classes, sem)) {
            const start = toMinutes(c.startTime) || 0;
            const end = toMinutes(c.endTime) || start + 50;
            if (i > 0 || end > min) return { ...c, date: localIso(date), days: i, state: i === 0 && start <= min ? 'now' : 'next', minsLeft: i === 0 ? (start <= min ? end - min : start - min) : null };
        }
    }
    return null;
}

/** Tuần cuối cùng còn buổi học của học kỳ, 0 nếu chưa có thời khóa biểu. */
export function lastClassWeek(classes, sem) {
    return Math.max(0, ...semClasses(classes, sem).flatMap((c) => (c.studyWeeks?.length ? c.studyWeeks.map(Number) : [Number(sem?.totalWeeks) || 16])));
}

export const examDone = (e) => ['completed', 'absent'].includes(e.status);

/**
 * days: từng ngày có việc trong khoảng `span` ngày; overdue: việc quá hạn chưa xong;
 * later: lịch thi và hạn nằm sau khoảng đó.
 */
export function buildAgenda({ classes = [], exams = [], reminders = [], sem = null, now = new Date(), span = 7 }) {
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const entries = [
        ...exams.filter((e) => e.examDate && !examDone(e)).map((e) => ({
            kind: 'exam', id: e.examId, date: e.examDate, time: e.startTime || '', end: e.endTime || '', title: e.courseName,
            place: e.classroom || '', note: [e.examType, e.examMethod, e.sbd && `SBD ${e.sbd}`].filter(Boolean).join(', '), raw: e,
        })),
        ...reminders.filter((r) => r.dueDate && !r.isCompleted).map((r) => ({
            kind: 'task', id: r.reminderId, date: r.dueDate.slice(0, 10), time: r.dueDate.slice(11, 16), end: r.endTime || '', title: r.title,
            place: '', note: r.subject && !r.title.includes(r.subject) ? r.subject : '', raw: r,
        })),
    ];
    const isPast = (x) => { const d = daysUntil(x.date, now); return d < 0 || (d === 0 && x.time !== '' && (toMinutes(x.end || x.time) ?? 1440) <= nowMin); };
    const byTime = (a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99'));
    const open = entries.filter((x) => !isPast(x)).sort(byTime);
    const days = [];
    for (let i = 0; i < span; i++) {
        const date = localIso(addDays(now, i));
        const items = [
            ...classesOn(addDays(now, i), classes, sem).map((c) => ({
                kind: 'class', id: c.timetableId, date, time: c.startTime || '', end: c.endTime || '', title: c.courseName,
                place: c.classroom || '', note: c.lecturer || c.classType || '', raw: c, past: i === 0 && (toMinutes(c.endTime) ?? 1440) <= nowMin,
            })),
            ...open.filter((x) => x.date === date),
        ].sort(byTime);
        if (items.length) days.push({ date, title: dayTitle(date, now), items });
    }
    return {
        days,
        overdue: entries.filter((x) => x.kind === 'task' && isPast(x)).sort(byTime),
        later: open.filter((x) => daysUntil(x.date, now) >= span),
        open,
    };
}

/** Các môn thi sát nhau: cùng ngày hoặc hai ngày liền, để sinh viên ôn sớm. */
export function tightExams(exams, now = new Date()) {
    const list = exams.filter((e) => e.examDate && !examDone(e) && daysUntil(e.examDate, now) >= 0)
        .sort((a, b) => (a.examDate + (a.startTime || '')).localeCompare(b.examDate + (b.startTime || '')));
    return list.slice(1).map((e, i) => ({ a: list[i], b: e, gap: daysUntil(e.examDate, fromIso(list[i].examDate)) })).filter((x) => x.gap <= 1);
}
