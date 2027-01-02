/** Việc cần làm: việc nhỏ bên trong, lặp lại, và đánh dấu xong. Mọi nơi đánh dấu xong đều đi qua finishTask. */
import { putItem, uid } from '../db.js';
import { esc } from '../ui.js';
import { addDays, fromIso, localIso, vnDate } from './agenda.js';

export const REPEATS = { '': 'Không lặp', day: 'Mỗi ngày', week: 'Mỗi tuần', month: 'Mỗi tháng' };
export const repeatPicker = (value = '', attrs = '') => `<select class="select" ${attrs}>${Object.entries(REPEATS).map(([k, v]) => `<option value="${k}" ${k === (value || '') ? 'selected' : ''}>${v}</option>`).join('')}</select>`;

/** Hạn của lần kế tiếp, luôn sau hôm nay và sau hạn cũ. Ngày 31 sang tháng ngắn thì lấy ngày cuối tháng, tháng sau vẫn về 31. */
export function nextDue(task, now = new Date()) {
    const from = fromIso(task.dueDate) || addDays(now, 0);
    const time = (task.dueDate || '').slice(10);
    const day = Number(task.repeatDay) || from.getDate();
    const today = localIso(now);
    for (let n = 1; n < 4000; n += 1) {
        const last = new Date(from.getFullYear(), from.getMonth() + n + 1, 0).getDate();
        const d = task.repeat === 'day' ? addDays(from, n) : task.repeat === 'week' ? addDays(from, n * 7) : new Date(from.getFullYear(), from.getMonth() + n, Math.min(day, last));
        const iso = localIso(d);
        if (iso > today) return iso + time;
    }
    return '';
}

/** Đánh dấu xong. Việc lặp lại: lưu một bản đã xong rồi dời việc này sang lần sau. Trả về hạn mới nếu có. */
export async function finishTask(task, now = new Date()) {
    if (!task.repeat) { await putItem('reminders', { ...task, isCompleted: true, snoozeUntil: 0 }); return ''; }
    const next = nextDue(task, now);
    const { repeat, repeatDay, ...once } = task;
    await putItem('reminders', { ...once, reminderId: uid('rm'), isCompleted: true, snoozeUntil: 0 }, true);
    await putItem('reminders', { ...task, dueDate: next, repeatDay: repeatDay || fromIso(task.dueDate)?.getDate() || now.getDate(), snoozeUntil: 0, isCompleted: false, steps: (task.steps || []).map((s) => ({ ...s, done: false })) });
    return next;
}

export const doneText = (task, next) => (next ? `Đã xong. Lần tới: ${vnDate(next)}.` : `Đã xong: ${task.title}`);

export const stepCount = (task) => { const s = task.steps || []; return s.length ? `${s.filter((x) => x.done).length}/${s.length} việc nhỏ` : ''; };

/** Danh sách việc nhỏ trong thẻ nhắc nhở, chạm để đánh dấu. */
export const stepList = (task) => (task.steps?.length ? `<div class="tk-steps">${task.steps.map((s, i) => `<label class="tk-step ${s.done ? 'done' : ''}"><input type="checkbox" data-step="${esc(task.reminderId)}|${i}" ${s.done ? 'checked' : ''}><span>${esc(s.t)}</span></label>`).join('')}</div>` : '');

/** Mỗi dòng một việc nhỏ. Dòng giữ nguyên chữ thì giữ dấu đã xong. */
export function readSteps(text, old = []) {
    const left = [...old];
    return text.split('\n').map((t) => t.trim().slice(0, 120)).filter(Boolean).slice(0, 20).map((t) => {
        const i = left.findIndex((s) => s.t === t);
        return { t, done: i >= 0 ? Boolean(left.splice(i, 1)[0].done) : false };
    });
}
