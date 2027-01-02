/** Dòng sự kiện dùng chung cho Tổng quan và Lịch học. */
import { toMinutes } from '../calc-engine.js';
import { esc, icon } from '../ui.js';

const KIND = { class: ['book-open', 'Buổi học'], exam: ['file-clock', 'Lịch thi'], task: ['circle-check', 'Hạn nộp'], plan: ['notebook-pen', 'Việc đã hẹn'] };

export function agendaRow(x) {
    const clash = x.clash ? '<span class="badge badge-red">Trùng giờ</span>' : '';
    const facts = [x.time && x.end ? `đến ${x.end}` : '', x.place, x.note].filter(Boolean).map(esc).join(', ');
    const [glyph, name] = KIND[x.kind === 'task' && x.end ? 'plan' : x.kind];
    return `<button class="ag-row ag-${x.kind} ${x.past ? 'past' : ''}" data-ag="${x.kind}|${esc(x.id)}">
        <span class="ag-time tabular">${esc(x.time || 'Cả ngày')}</span>
        <span class="ag-icon" title="${name}">${icon(glyph)}</span>
        <span class="ag-main"><strong>${x.kind === 'class' ? '' : `<span class="sr-only">${name}: </span>`}${esc(x.title)}</strong>${facts ? `<span class="small muted">${facts}</span>` : ''}</span>${clash}</button>`;
}

export const agendaDay = (d) => `<section class="ag-day" data-date="${d.date}"><h3>${esc(d.title)}</h3>${d.items.map(agendaRow).join('')}</section>`;

/** Đánh dấu các buổi giao nhau về giờ trong cùng một ngày. */
export function markClashes(items) {
    const range = (x) => { const s = toMinutes(x.time); return s === null ? null : [s, toMinutes(x.end) ?? s + (x.kind === 'exam' ? 90 : 50)]; };
    const timed = items.filter((x) => x.kind !== 'task' && range(x));
    return items.map((x) => {
        const r = x.kind !== 'task' && range(x);
        return r && timed.some((y) => y !== x && y.id !== x.id && range(y)[0] < r[1] && range(y)[1] > r[0]) ? { ...x, clash: true } : x;
    });
}
