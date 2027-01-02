/** Kế hoạch ôn thi: chia buổi ôn vào giờ rảnh trước từng môn thi. */
import { deleteItem, getAll, getById, getCurrentSemester, putItem, uid } from '../db.js';
import { toMinutes } from '../calc-engine.js';
import { confirmDialog, esc, icon, renderIcons, toast } from '../ui.js';
import { addDays, daysUntil, dayTitle, examDone, localIso, vnDate } from './agenda.js';
import { busyEditor } from './busy.js';
import { busyOn, clock, freeIn } from './free-slots.js';

export const PARTS = { morning: ['Sáng', 7 * 60, 11 * 60 + 30], afternoon: ['Chiều', 13 * 60 + 30, 17 * 60 + 30], evening: ['Tối', 19 * 60, 22 * 60] };
const DEFAULTS = { parts: ['afternoon', 'evening'], length: 60, perDay: 2, hours: {} };
const GAP = 15;

const SPREAD = 21; // chỉ trải trong ba tuần cuối trước ngày thi, ôn sớm hơn dễ quên

/**
 * needs: [{ exam, sessions }]. Môn thi trước được chọn giờ trước, nên đủ giờ rảnh thì không môn nào thiếu buổi.
 * Buổi ôn của mỗi môn trải đều tới sát ngày thi thay vì dồn vào mấy hôm đầu. Không xếp vào chính ngày thi của môn đó.
 */
export function planReview({ needs, source, prefs = DEFAULTS, now = new Date() }) {
    const left = needs.map((n) => ({ ...n, todo: n.sessions, last: daysUntil(n.exam.examDate, now) })).filter((n) => n.todo > 0)
        .sort((a, b) => a.last - b.last || String(a.exam.startTime || '').localeCompare(String(b.exam.startTime || '')));
    const windows = Object.keys(PARTS).filter((k) => prefs.parts.includes(k)).map((k) => PARTS[k].slice(1));
    const slots = [];
    const end = Math.max(0, ...left.map((n) => n.last));
    for (let d = 0; d < end; d++) {
        const date = addDays(now, d);
        const busy = busyOn(date, source);
        if (!d) busy.push([0, now.getHours() * 60 + now.getMinutes() + 30]);
        busy.sort((a, b) => a[0] - b[0]);
        const starts = freeIn(windows, busy, prefs.length).flatMap(([from, to]) => {
            const list = [];
            for (let at = Math.ceil(from / 5) * 5; at + prefs.length <= to; at += prefs.length + GAP) list.push(at);
            return list;
        });
        starts.slice(0, prefs.perDay).forEach((at) => slots.push({ d, at, date: localIso(date), exam: null }));
    }
    for (const n of left) {
        const free = slots.filter((s) => !s.exam && s.d < n.last);
        const near = free.filter((s) => s.d >= n.last - SPREAD);
        const pool = near.length >= n.todo ? near : free;
        const take = Math.min(n.todo, pool.length);
        for (let k = 1; k <= take; k++) pool[Math.ceil((k * pool.length) / take) - 1].exam = n.exam;
        n.todo -= take;
    }
    const out = slots.filter((s) => s.exam);
    // Cùng một ngày mà hai buổi liền là một môn thì đổi với buổi kế của môn khác, nếu buổi đó vẫn trước ngày thi.
    out.forEach((s, i) => {
        const before = out[i - 1];
        if (!before || before.d !== s.d || before.exam !== s.exam) return;
        const swap = out.find((x, j) => j > i && x.exam !== s.exam && x.d < daysUntil(s.exam.examDate, now) && out[j - 1].exam !== s.exam);
        if (swap) [s.exam, swap.exam] = [swap.exam, s.exam];
    });
    return { sessions: out.map((s) => ({ exam: s.exam, date: s.date, from: clock(s.at), to: clock(s.at + prefs.length) })), short: left.filter((n) => n.todo > 0) };
}

export async function renderReview(root, navigate) {
    const [exams, classes, reminders, sem, saved, busyRow] = await Promise.all([getAll('examinations'), getAll('timetables'), getAll('reminders'), getCurrentSemester(), getById('app_settings', 'review'), getById('app_settings', 'busy')]);
    const now = new Date();
    const prefs = { ...DEFAULTS, ...saved };
    const open = exams.filter((e) => e.examDate && !examDone(e) && daysUntil(e.examDate, now) >= 0 && !(daysUntil(e.examDate, now) === 0 && (toMinutes(e.startTime) ?? 1440) <= now.getHours() * 60 + now.getMinutes()))
        .sort((a, b) => (a.examDate + (a.startTime || '')).localeCompare(b.examDate + (b.startTime || '')));
    if (!open.length) {
        root.innerHTML = `<div class="card empty-state"><div class="empty-icon">${icon('calendar-clock')}</div><h4>Chưa có môn thi nào sắp tới</h4><p>Thêm lịch thi, ứng dụng sẽ chia buổi ôn vào giờ bạn rảnh.</p>
            <div class="row" style="justify-content:center;"><button class="btn btn-primary" data-go="ocr">${icon('camera')} Quét ảnh lịch thi</button><button class="btn btn-soft" data-go="exams">${icon('plus')} Thêm tay</button></div></div>`;
        renderIcons(root);
        root.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => navigate(b.dataset.go, b.dataset.go === 'ocr' ? { type: 'exam' } : { add: 'exam' }); });
        return;
    }
    const mine = reminders.filter((r) => r.category === 'review');
    const todo = mine.filter((r) => !r.isCompleted).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const stamp = `${localIso(now)}T${clock(now.getHours() * 60 + now.getMinutes())}`;
    const missed = todo.filter((r) => `${r.dueDate.slice(0, 10)}T${r.endTime}` < stamp);
    const doneMin = (id) => mine.filter((r) => r.isCompleted && r.examRefId === id).reduce((n, r) => n + Math.max(0, toMinutes(r.endTime) - toMinutes(r.dueDate.slice(11, 16))), 0);
    const hoursOf = (e) => prefs.hours[e.examId] ?? 6;
    const days = [...new Set(todo.filter((r) => !missed.includes(r)).map((r) => r.dueDate.slice(0, 10)))];
    const row = (r) => `<div class="rv-row"><button class="btn btn-outline btn-icon btn-sm" data-done="${esc(r.reminderId)}" aria-label="Đánh dấu đã ôn">${icon('square')}</button><span class="tabular">${esc(r.dueDate.slice(11, 16))} đến ${esc(r.endTime)}</span><strong>${esc(r.subject)}</strong></div>`;

    root.innerHTML = `
        ${missed.length ? `<div class="warn-strip small" style="margin-bottom:14px;">${icon('alert-triangle')}<span>Bạn đã lỡ ${missed.length} buổi ôn. Bấm Xếp lại để chia vào những ngày còn lại, hoặc đánh dấu nếu đã ôn.</span></div>` : ''}
        <div class="grid grid-2">
        <form class="card stack" id="rvForm">
            <div class="card-title"><span>Cần ôn bao nhiêu</span></div>
            ${open.map((e) => { const min = doneMin(e.examId); return `<div class="rv-exam"><div><strong>${esc(e.courseName)}</strong><span class="small muted">Thi ${esc(dayTitle(e.examDate, now).toLowerCase())}${e.startTime ? ` lúc ${esc(e.startTime)}` : ''}${min ? `, đã ôn ${String(Math.round(min / 6) / 10).replace('.', ',')} giờ` : ''}</span></div>
                <label class="rv-hours"><input class="input tabular" type="number" min="0" max="60" step="1" data-hours="${esc(e.examId)}" value="${esc(hoursOf(e))}" aria-label="Số giờ ôn ${esc(e.courseName)}"> giờ</label></div>`; }).join('')}
            <fieldset class="rv-set"><legend>Ôn vào buổi</legend><div class="row">${Object.entries(PARTS).map(([k, [name, from, to]]) => `<label class="chip ${prefs.parts.includes(k) ? 'active' : ''}"><input type="checkbox" name="part" value="${k}" class="sr-only" ${prefs.parts.includes(k) ? 'checked' : ''}>${name} ${clock(from)} đến ${clock(to)}</label>`).join('')}</div></fieldset>
            <div class="form-grid"><div class="field"><label>Mỗi buổi</label><select class="select" name="length">${[45, 60, 90, 120].map((n) => `<option value="${n}" ${n === prefs.length ? 'selected' : ''}>${n} phút</option>`).join('')}</select></div>
                <div class="field"><label>Nhiều nhất mỗi ngày</label><select class="select" name="perDay">${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${n === prefs.perDay ? 'selected' : ''}>${n} buổi</option>`).join('')}</select></div></div>
            <div class="row"><button class="btn btn-primary" id="rvPlan">${icon('sparkles')} ${todo.length ? 'Xếp lại' : 'Xếp lịch ôn'}</button><button type="button" class="btn btn-soft" id="rvBusy">${icon('briefcase')} Giờ bận riêng${busyRow?.items?.length ? ` (${busyRow.items.length})` : ''}</button></div>
            <p class="small muted" style="margin:0;">Ứng dụng tránh giờ học, giờ thi và giờ bận riêng của bạn.</p>
        </form>
        <section class="card stack" id="rvList">
            <div class="card-title"><span>Lịch ôn</span>${todo.length ? '<button class="btn btn-outline btn-sm" id="rvClear">Bỏ kế hoạch</button>' : ''}</div>
            ${missed.length ? `<div class="rv-day"><h3>Đã lỡ</h3>${missed.map((r) => `<div class="small muted">${esc(vnDate(r.dueDate))}</div>${row(r)}`).join('')}</div>` : ''}
            ${days.map((d) => `<div class="rv-day"><h3>${esc(dayTitle(d, now))}</h3>${todo.filter((r) => r.dueDate.slice(0, 10) === d && !missed.includes(r)).map(row).join('')}</div>`).join('')}
            ${todo.length ? '' : `<p class="small muted" style="margin:0;">${mine.length ? 'Bạn đã ôn xong mọi buổi trong kế hoạch.' : 'Chưa có kế hoạch. Đặt số giờ cho từng môn rồi bấm Xếp lịch ôn. Các buổi ôn cũng hiện ở Tổng quan và được nhắc trước 30 phút.'}</p>`}
        </section></div>`;
    renderIcons(root);
    const again = () => renderReview(root, navigate);
    const form = root.querySelector('#rvForm');
    form.querySelectorAll('[name=part]').forEach((c) => { c.onchange = () => c.parentElement.classList.toggle('active', c.checked); });
    form.onsubmit = async (ev) => {
        ev.preventDefault();
        const next = { settingId: 'review', parts: [...form.querySelectorAll('[name=part]:checked')].map((c) => c.value), length: Number(form.querySelector('[name=length]').value), perDay: Number(form.querySelector('[name=perDay]').value), hours: { ...prefs.hours } };
        form.querySelectorAll('[data-hours]').forEach((i) => { next.hours[i.dataset.hours] = Math.min(60, Math.max(0, Number(i.value) || 0)); });
        if (!next.parts.length) return toast('Chọn ít nhất một buổi trong ngày.', 'warning');
        const needs = open.map((exam) => ({ exam, sessions: Math.max(0, Math.ceil((next.hours[exam.examId] * 60 - doneMin(exam.examId)) / next.length)) }));
        if (!needs.some((n) => n.sessions)) return toast('Các môn đã đủ số giờ ôn bạn đặt.', 'info');
        const { sessions, short } = planReview({ needs, source: { classes, sem, exams, busy: busyRow?.items || [], booked: reminders.filter((r) => !todo.includes(r)) }, prefs: next, now: new Date() });
        await putItem('app_settings', next, true);
        for (const r of todo) await deleteItem('reminders', r.reminderId, true);
        for (const s of sessions) {
            await putItem('reminders', { reminderId: uid('rv'), examRefId: s.exam.examId, title: `Ôn ${s.exam.courseName}`, description: '', subject: s.exam.courseName, category: 'review', dueDate: `${s.date}T${s.from}`, endTime: s.to, priority: 'medium', isCompleted: false, notificationSettings: { leads: ['30m'] } }, true);
        }
        window.dispatchEvent(new CustomEvent('uedcalc:data-changed', { detail: { store: 'reminders', action: 'plan' } }));
        await again();
        const list = root.querySelector('#rvList');
        if (short.length) list.insertAdjacentHTML('afterbegin', `<div class="warn-strip small" role="status">${icon('alert-triangle')}<span>Không đủ giờ rảnh: ${short.map((n) => `${esc(n.exam.courseName)} thiếu ${n.todo} buổi`).join(', ')}. Chọn thêm buổi trong ngày hoặc tăng số buổi mỗi ngày.</span></div>`);
        renderIcons(list);
        toast(`Đã xếp ${sessions.length} buổi ôn.`, 'success');
        if (matchMedia('(max-width: 820px)').matches) list.scrollIntoView({ block: 'start' });
    };
    root.querySelector('#rvBusy').onclick = () => busyEditor(again);
    root.querySelector('#rvClear')?.addEventListener('click', async () => {
        if (!await confirmDialog('Bỏ kế hoạch ôn', `Xóa ${todo.length} buổi ôn chưa làm. Số giờ đã ôn vẫn được giữ.`, 'Bỏ kế hoạch', true)) return;
        for (const r of todo) await deleteItem('reminders', r.reminderId);
        again();
    });
    root.querySelectorAll('[data-done]').forEach((b) => { b.onclick = async () => { await putItem('reminders', { ...todo.find((r) => r.reminderId === b.dataset.done), isCompleted: true }); again(); }; });
}
