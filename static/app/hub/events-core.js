/** Phần tính toán của Hoạt động và sự kiện, không đụng giao diện để thử được bằng Node. */
import { defaultWeekStartForSemester } from '../db.js';
import { classesOn, addDays, fromIso, localIso } from './agenda.js';

/** Học kỳ của một ngày, viết đúng như trên phiếu rèn luyện. Mốc đầu kỳ lấy theo lịch của QLHT. */
export function termOf(iso) {
    const day = String(iso).slice(0, 10);
    let year = Number(day.slice(0, 4));
    if (day < defaultWeekStartForSemester(year, '1')) year -= 1;
    const type = day >= defaultWeekStartForSemester(year, 'he') ? 'hè' : day >= defaultWeekStartForSemester(year, '2') ? '2' : '1';
    return `Học kỳ ${type}, ${year}-${year + 1}`;
}

/** Các học kỳ để chọn: học kỳ của ngày đó, hai kỳ trước và hai kỳ sau. */
export function termsAround(iso) {
    const year = Number(termOf(iso).slice(-9, -5));
    const all = [year - 1, year, year + 1].flatMap((y) => ['1', '2', 'hè'].map((t) => `Học kỳ ${t}, ${y}-${y + 1}`));
    const i = all.indexOf(termOf(iso));
    return all.slice(Math.max(0, i - 2), i + 3);
}

/** Giờ học và lịch thi trùng với hoạt động. Hoạt động dài nhiều ngày thì xem tối đa 7 ngày đầu. */
export function clashes(ev, { classes = [], exams = [], sem = null }) {
    const out = [];
    for (let d = fromIso(ev.start), n = 0; d && localIso(d) <= ev.end.slice(0, 10) && n < 7; d = addDays(d, 1), n += 1) {
        const iso = localIso(d);
        const from = iso === ev.start.slice(0, 10) ? ev.start.slice(11, 16) : '00:00';
        const to = iso === ev.end.slice(0, 10) ? ev.end.slice(11, 16) : '24:00';
        const hit = (a, b) => a && a < to && (b || a) > from;
        classesOn(d, classes, sem).filter((c) => hit(c.startTime, c.endTime)).forEach((c) => out.push({ kind: 'class', date: iso, name: c.courseName || c.courseCode, from: c.startTime, to: c.endTime }));
        exams.filter((e) => e.examDate === iso && e.status !== 'absent' && hit(e.startTime, e.endTime || e.startTime)).forEach((e) => out.push({ kind: 'exam', date: iso, name: e.courseName || e.courseCode, from: e.startTime, to: e.endTime || '' }));
    }
    return out;
}

const DAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const short = (iso) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;
export function timeText(ev) {
    const a = ev.start;
    const b = ev.end;
    const head = `${DAYS[fromIso(a).getDay()]} ${short(a)}, ${a.slice(11, 16)}`;
    return a.slice(0, 10) === b.slice(0, 10) ? `${head} đến ${b.slice(11, 16)}` : `${head} đến ${b.slice(11, 16)} ${DAYS[fromIso(b).getDay()].toLowerCase()} ${short(b)}`;
}

/** Hoạt động đã dự thành một mục trong Hồ sơ năng lực. */
export function activityOf(ev, semesters, fallback) {
    const sem = semesters.find((s) => ev.term === `Học kỳ ${s.semesterType === 'he' ? 'hè' : s.semesterType}, ${s.academicYear}`);
    return { type: ev.type, title: ev.title, org: ev.org, role: '', note: '', date: ev.start.slice(0, 10), semesterId: sem?.semesterId || fallback, eventId: ev.id };
}

/** Lời nhắc trên máy cho một hoạt động đã có chỗ. */
export const reminderOf = (ev, old = {}) => ({
    notificationSettings: { leads: ['1d', '3h'] }, priority: 'medium', category: 'personal', subject: '', repeat: '', isCompleted: false, ...old,
    reminderId: `ev_${ev.id}`, eventId: ev.id, title: `Tham gia: ${ev.title}`, description: ev.place, dueDate: ev.start, endTime: ev.start.slice(0, 10) === ev.end.slice(0, 10) ? ev.end.slice(11, 16) : '',
});

/**
 * Việc cần làm trên máy sau khi hỏi máy chủ. `seen` nhớ những gì đã thêm, để mục sinh viên đã tự xóa không hiện lại.
 */
export function planSync({ events, reminders, activities, semesters, current, seen = {}, now }) {
    const nudged = new Set(seen.nudged);
    const added = new Set(seen.added);
    const out = { put: [], drop: [], add: [] };
    const have = new Map(reminders.filter((r) => r.eventId).map((r) => [r.eventId, r]));
    for (const ev of events) {
        const old = have.get(ev.id);
        have.delete(ev.id);
        const going = ev.status === 'open' && ev.mine?.state === 'joined';
        if (going && !ev.over) {
            const next = reminderOf(ev, old);
            if (old ? JSON.stringify(next) !== JSON.stringify({ ...next, ...old }) : !nudged.has(ev.id)) out.put.push(next);
            nudged.add(ev.id);
        } else if (old && !going && ev.mine?.state !== 'present') out.drop.push(old.reminderId);
        else if (old && !old.isCompleted) out.put.push({ ...old, isCompleted: true });
        if (!going) nudged.delete(ev.id);
        if (ev.mine?.state === 'present' && !added.has(ev.id)) {
            if (!activities.some((a) => a.eventId === ev.id)) out.add.push(activityOf(ev, semesters, current));
            added.add(ev.id);
        }
    }
    // Hoạt động đã bị xóa hẳn, hoặc đã hủy đăng ký ở máy khác.
    have.forEach((r) => { if (!r.isCompleted && r.dueDate >= now) out.drop.push(r.reminderId); });
    return { ...out, seen: { nudged: [...nudged], added: [...added] } };
}
