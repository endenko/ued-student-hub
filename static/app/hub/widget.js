/** Ghi lịch 14 ngày tới cho ô "Lịch hôm nay" trên màn hình chính Android. Trên web không làm gì. */
import { getAll, getCurrentSemester } from '../db.js';
import { buildAgenda } from './agenda.js';

export const canPin = () => Boolean(window.UedNative?.pinWidget);

export async function syncWidget() {
    if (!window.UedNative?.setWidget) return;
    const [classes, exams, reminders, sem] = await Promise.all([getAll('timetables'), getAll('examinations'), getAll('reminders'), getCurrentSemester()]);
    const { days } = buildAgenda({ classes, exams, reminders, sem, span: 14 });
    window.UedNative.setWidget(JSON.stringify(days.map((d) => ({
        date: d.date,
        items: d.items.map((x) => ({ time: x.time, end: x.end || x.time, title: x.kind === 'exam' ? `Thi: ${x.title}` : x.kind === 'task' && !x.end ? `Hạn: ${x.title}` : x.title, place: [x.place && `Phòng ${x.place}`, x.end && `đến ${x.end}`].filter(Boolean).join(', ') || x.note })),
    }))));
}
