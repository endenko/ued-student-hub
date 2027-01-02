/** Thói quen: ngày nào cần làm, chuỗi ngày, tỉ lệ làm được. Mỗi lần làm là một bản ghi riêng để hai máy gộp không mất. */
import { addDays, fromIso, localIso } from './agenda.js';

export const DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export const tickId = (habit, iso) => `${habit.habitId}_${iso}`;
export const isOn = (habit, iso) => iso >= (habit.start || '') && !(habit.stopped && iso > habit.stopped) && (habit.days?.length ? habit.days.includes(fromIso(iso).getDay()) : true);

/** done: tập ngày đã làm. Hôm nay chưa làm thì chưa tính là đứt chuỗi. */
export function stats(habit, done, today = localIso()) {
    let streak = 0;
    for (let d = fromIso(today), n = 0; n < 1500; n += 1, d = addDays(d, -1)) {
        const iso = localIso(d);
        if (iso < (habit.start || today)) break;
        if (!isOn(habit, iso)) continue;
        if (done.has(iso)) streak += 1;
        else if (iso !== today) break;
    }
    let best = 0;
    let run = 0;
    let due = 0;
    let hit = 0;
    const from = localIso(addDays(fromIso(today), -29));
    for (let d = fromIso(habit.start || today), n = 0; n < 1500 && localIso(d) <= today; n += 1, d = addDays(d, 1)) {
        const iso = localIso(d);
        if (!isOn(habit, iso)) continue;
        if (done.has(iso)) { run += 1; best = Math.max(best, run); } else if (iso !== today) run = 0;
        if (iso >= from && (iso !== today || done.has(iso))) { due += 1; if (done.has(iso)) hit += 1; }
    }
    return { streak, best, due, hit, rate: due ? Math.round((hit / due) * 100) : 0 };
}

export function ticksOf(ticks) {
    const map = new Map();
    for (const t of ticks) { if (!map.has(t.habitId)) map.set(t.habitId, new Set()); map.get(t.habitId).add(t.date); }
    return map;
}

/** Lời nhắc của các thói quen có đặt giờ, bỏ ngày đã làm. */
export function habitNotices({ habits = [], ticks = [], days = 7, now = Date.now() }) {
    const done = ticksOf(ticks);
    const out = [];
    for (const h of habits) {
        if (h.stopped || !/^\d\d:\d\d$/.test(h.at || '')) continue;
        for (let n = 0; n < days; n += 1) {
            const iso = localIso(addDays(new Date(now), n));
            const at = new Date(`${iso}T${h.at}:00`).getTime();
            if (at > now && isOn(h, iso) && !done.get(h.habitId)?.has(iso)) out.push({ kind: 'habit', id: `hb_${h.habitId}_${iso}`, title: h.name, body: 'Làm xong thì chạm để đánh dấu', at, lead: 0, url: '/#habits', urgent: false });
        }
    }
    return out;
}
