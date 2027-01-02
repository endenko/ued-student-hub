/** Chuyên cần: một cách tính duy nhất cho mọi trang. Mức 20% là mức thường dùng, đề cương từng môn có thể chặt hơn. */
import { PERIODS, toMinutes } from '../calc-engine.js';
import { addDays, classesOn, fromIso, localIso } from './agenda.js';

export const NEAR_LIMIT = 0.7;

/** total: số tiết của môn, max: số tiết được vắng, used: đã vắng; state: ok, near (từ 70% mức), over. */
export function attendanceOf(log, credits = 3) {
    const total = Number(log?.totalPeriods) || (Number(log?.credits) || Number(credits) || 3) * 15;
    const max = Math.max(1, Math.floor(total * 0.2));
    const used = (log?.absences || []).reduce((n, a) => n + (Number(a.periods) || 0), 0);
    return { total, max, used, left: Math.max(0, max - used), ratio: used / max, state: used > max ? 'over' : used / max >= NEAR_LIMIT ? 'near' : 'ok' };
}

/** Chỉ học kỳ đang học mới còn việc phải lo. */
export const currentLogs = (logs, sem) => (logs || []).filter((l) => !sem || !l.semesterId || l.semesterId === 'default' || l.semesterId === sem.semesterId);

/** Số tiết của một buổi: đếm các tiết của Trường nằm trong giờ học, không có thì chia 50 phút. */
export function periodsOf(cl) {
    const from = toMinutes(cl?.startTime);
    const to = toMinutes(cl?.endTime);
    if (from !== null && to !== null && to > from) {
        const inside = Object.values(PERIODS).filter(([a, b]) => Math.min(toMinutes(b), to) - Math.max(toMinutes(a), from) >= 25).length;
        return inside || Math.max(1, Math.round((to - from) / 50));
    }
    return cl?.periods?.length || 0;
}

/** Buổi gần nhất đã bắt đầu của môn, để ghi vắng đúng ngày và đúng số tiết. */
export function lastMeeting(classes, sem, now = new Date()) {
    const start = fromIso(sem?.weekStartDate);
    const min = now.getHours() * 60 + now.getMinutes();
    for (let i = 0; start && i < 200; i += 1) {
        const date = addDays(now, -i);
        if (date < start) break;
        const list = classesOn(date, classes, sem).filter((c) => i > 0 || (toMinutes(c.startTime) ?? 1440) <= min);
        if (list.length) { const c = list[list.length - 1]; return { ...c, date: localIso(date), count: periodsOf(c) || 1 }; }
    }
    return null;
}
