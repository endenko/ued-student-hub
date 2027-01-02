/** Giờ rảnh của sinh viên: dùng cho kế hoạch ôn thi và tìm giờ rảnh chung. Mọi giờ tính bằng phút trong ngày. */
import { toMinutes, vnDayFromDate } from '../calc-engine.js';
import { addDays, classesOn, examDone, fromIso, localIso } from './agenda.js';

export const clock = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** busy: giờ bận hằng tuần tự khai, [{ day: 2..8, from, to }]; booked: việc đã hẹn có giờ kết thúc (họp nhóm, buổi ôn). */
export function busyOn(date, { classes = [], sem = null, exams = [], busy = [], booked = [] }) {
    const iso = localIso(date);
    const spans = [
        ...classesOn(date, classes, sem).map((c) => [toMinutes(c.startTime), toMinutes(c.endTime), 50]),
        ...exams.filter((e) => e.examDate === iso && !examDone(e)).map((e) => [toMinutes(e.startTime), toMinutes(e.endTime), 90]),
        ...busy.filter((b) => Number(b.day) === vnDayFromDate(date)).map((b) => [toMinutes(b.from), toMinutes(b.to), 60]),
        ...booked.filter((r) => r.endTime && r.dueDate?.startsWith(iso)).map((r) => [toMinutes(r.dueDate.slice(11, 16)), toMinutes(r.endTime), 60]),
    ];
    return spans.filter(([s]) => s !== null).map(([s, e, len]) => [s, e > s ? e : s + len]).sort((a, b) => a[0] - b[0]);
}

/** Phần còn trống của các khung giờ sau khi trừ giờ bận. */
export function freeIn(windows, busy, min = 1) {
    const out = [];
    for (const [from, to] of windows) {
        let at = from;
        for (const [s, e] of busy) {
            if (e <= at || s >= to) continue;
            if (s - at >= min) out.push([at, s]);
            at = Math.max(at, e);
        }
        if (to - at >= min) out.push([at, to]);
    }
    return out;
}

const DAY_FROM = 6 * 60;
const SLOTS = 32; // 6:00 đến 22:00, mỗi ô 30 phút
export const FREE_DAYS = 28;
export const slotTime = (i) => DAY_FROM + i * 30;
export const mondayIso = (now = new Date()) => localIso(addDays(now, -((now.getDay() + 6) % 7)));

/** 28 ngày kể từ Thứ Hai tuần này, mỗi ô 1 là bận. Chỉ có bận hay rảnh, không có tên môn hay phòng. */
export function busyBits(source, start = mondayIso()) {
    const bits = [];
    for (let d = 0; d < FREE_DAYS; d++) {
        const spans = busyOn(addDays(fromIso(start), d), source);
        for (let i = 0; i < SLOTS; i++) bits.push(spans.some(([s, e]) => s < slotTime(i) + 30 && e > slotTime(i)) ? 1 : 0);
    }
    return bits;
}
export function packBits(bits) {
    let raw = '';
    for (let i = 0; i < bits.length; i += 8) raw += String.fromCharCode(bits.slice(i, i + 8).reduce((n, b, k) => n | (b << (7 - k)), 0));
    return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unpackBits(text) {
    let raw;
    try { raw = atob(String(text).replace(/-/g, '+').replace(/_/g, '/')); } catch { return null; }
    if (raw.length !== (FREE_DAYS * SLOTS) / 8) return null;
    return [...raw].flatMap((c) => Array.from({ length: 8 }, (_, k) => (c.charCodeAt(0) >> (7 - k)) & 1));
}

/** Khoảng mọi người cùng rảnh trong một ngày, dài ít nhất `min` phút. Người không có dữ liệu ngày đó thì trả null. */
export function commonFree(people, iso, min = 60) {
    const rows = people.map((p) => {
        const d = Math.round((fromIso(iso) - fromIso(p.start)) / 86400000);
        return d >= 0 && d < FREE_DAYS ? p.bits.slice(d * SLOTS, (d + 1) * SLOTS) : null;
    });
    if (rows.some((r) => !r)) return null;
    const out = [];
    let from = -1;
    for (let i = 0; i <= SLOTS; i++) {
        const open = i < SLOTS && rows.every((r) => !r[i]);
        if (open && from < 0) from = i;
        if (!open && from >= 0) { if ((i - from) * 30 >= min) out.push([slotTime(from), slotTime(i)]); from = -1; }
    }
    return out;
}
