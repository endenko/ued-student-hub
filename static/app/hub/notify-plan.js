/** Lên lịch thông báo: tóm tắt buổi sáng, báo trước buổi tối, giờ yên tĩnh. Chỉ tính toán, không đụng tới máy. */
import { toMinutes } from '../calc-engine.js';
import { addDays, buildAgenda, localIso } from './agenda.js';
import { dueOf } from './srs.js';

export const KINDS = [['class', 'Giờ vào lớp'], ['exam', 'Lịch thi'], ['task', 'Hạn nộp và việc cần làm'], ['habit', 'Thói quen có đặt giờ'], ['people', 'Thầy cô, Nhà trường trả lời hoặc đăng tin']];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const time = (v, or) => (v === '' ? '' : HHMM.test(v || '') ? v : or);

/** Cài đặt thông báo đã bù giá trị mặc định. Giờ để trống nghĩa là tắt. */
export function notifyPrefs(settings) {
    const p = settings?.notificationPreferences || {};
    return {
        enabled: Boolean(p.enabled), classLeads: Array.isArray(p.classLeads) && p.classLeads.length ? p.classLeads : ['15m'],
        off: Array.isArray(p.off) ? p.off : [], morning: time(p.morning, '06:30'), evening: time(p.evening, '20:00'),
        quiet: p.quiet !== false, quietFrom: time(p.quietFrom, '22:30') || '22:30', quietTo: time(p.quietTo, '06:00') || '06:00',
    };
}

const at = (day, hhmm) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, toMinutes(hhmm)).getTime();

function lines(items) {
    const text = items.slice(0, 4).map((x) => {
        const name = x.kind === 'exam' ? `Thi ${x.title}` : x.kind === 'task' && !x.end ? `Hạn ${x.title}` : x.title;
        return `${x.time ? `${x.time} ` : ''}${name}${x.place ? ` (${x.place})` : ''}`;
    });
    return text.join('\n') + (items.length > 4 ? `\nvà ${items.length - 4} việc nữa` : '');
}

function counted(items) {
    const n = (k) => items.filter((x) => x.kind === k).length;
    return [[n('exam'), 'môn thi'], [n('class'), 'buổi học'], [n('task'), 'việc cần làm']].filter(([c]) => c).map(([c, t]) => `${c} ${t}`).join(', ');
}

/** Tóm tắt từng ngày. Ngày không có gì thì không báo. */
export function digestItems({ classes = [], exams = [], reminders = [], cards = [], sem = null, prefs, days = 7, now = Date.now() }) {
    const out = [];
    const dayOf = (day) => buildAgenda({ classes, exams, reminders, sem, now: day, span: 1 });
    for (let n = 0; n < days; n += 1) {
        const day = addDays(new Date(now), n);
        const iso = localIso(day);
        const add = (hhmm, item) => { const t = at(day, hhmm); if (t > now) out.push({ ...item, id: `${item.id}_${iso}`, kind: 'digest', at: t, lead: 0, urgent: false }); };
        if (prefs.morning) {
            const { days: [today], overdue } = dayOf(day);
            const items = today?.items || [];
            // Việc trễ quá hai tuần thì thôi nhắc mỗi sáng.
            const late = overdue.filter((x) => x.date >= localIso(addDays(day, -14))).length;
            if (items.length || late) add(prefs.morning, { id: 'sang', title: items.length ? `Hôm nay: ${counted(items)}` : `Còn ${late} việc quá hạn`, body: [items.length && lines(items), late && items.length && `Còn ${late} việc quá hạn chưa xong`].filter(Boolean).join('\n') || 'Mở Nhắc nhở để làm hoặc đánh dấu xong.', url: items.length ? '/#dashboard' : '/#reminders' });
        }
        if (prefs.evening) {
            const items = dayOf(addDays(day, 1)).days[0]?.items || [];
            const due = cards.filter((c) => dueOf(c, iso) <= iso).length;
            const learn = due ? `Tối nay có ${due} thẻ cần ôn` : '';
            if (items.length || due) add(prefs.evening, { id: 'toi', title: items.length ? `Ngày mai: ${counted(items)}` : learn, body: [items.length && lines(items), items.some((x) => x.kind === 'exam') && 'Nhớ mang thẻ sinh viên và xem trước phòng thi', items.length && learn].filter(Boolean).join('\n') || 'Ôn vài phút cho nhớ lâu.', url: items.length ? '/#exams' : '/#study?tab=flashcards' });
        }
    }
    return out;
}

/** Lời nhắc rơi vào giờ yên tĩnh được báo sớm lên trước giờ đó, để không bị lỡ. Giờ vào lớp và tóm tắt giữ nguyên. */
export function keepQuiet(items, prefs, now = Date.now()) {
    if (!prefs.quiet || prefs.quietFrom === prefs.quietTo) return items;
    const from = toMinutes(prefs.quietFrom);
    const to = toMinutes(prefs.quietTo);
    const seen = new Set();
    return items.map((item) => {
        if (['class', 'digest', 'snooze', 'habit'].includes(item.kind)) return item;
        const fire = new Date(item.at - item.lead);
        const min = fire.getHours() * 60 + fire.getMinutes();
        const inside = from < to ? min >= from && min < to : min >= from || min < to;
        if (!inside) return item;
        const start = at(addDays(fire, min < from ? -1 : 0), prefs.quietFrom);
        return start > now ? { ...item, lead: item.at - start } : item;
    }).filter((i) => { const k = `${i.id}:${i.at - i.lead}`; return !seen.has(k) && seen.add(k); })
        .sort((a, b) => (a.at - a.lead) - (b.at - b.lead));
}
