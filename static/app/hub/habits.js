/** Mục tiêu và thói quen mỗi ngày. */
import { deleteItem, getAll, putItem, uid } from '../db.js';
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { addDays, fromIso, localIso, mondayOf, vnDate } from './agenda.js';
import { DAYS, isOn, stats, tickId, ticksOf } from './habits-core.js';

const IDEAS = [['Học từ vựng 15 phút', [], '20:30'], ['Xem lại bài trong ngày', [1, 2, 3, 4, 5], '21:00'], ['Đọc sách 10 trang', [], '21:30'], ['Tập thể dục', [1, 3, 5], '17:30'], ['Ngủ trước 23 giờ', [], '22:30']];
export const toggleTick = async (habit, iso, done) => (done ? deleteItem('habit_ticks', tickId(habit, iso)) : putItem('habit_ticks', { tickId: tickId(habit, iso), habitId: habit.habitId, date: iso }));
const daysText = (h) => (!h.days?.length || h.days.length === 7 ? 'Mỗi ngày' : [1, 2, 3, 4, 5, 6, 0].filter((d) => h.days.includes(d)).map((d) => DAYS[d]).join(', '));

/** Dải thói quen hôm nay trên trang tổng quan. */
export function habitStrip(habits, ticks, today = localIso()) {
    const done = ticksOf(ticks);
    const list = habits.filter((h) => !h.stopped && isOn(h, today));
    if (!list.length) return '';
    const n = list.filter((h) => done.get(h.habitId)?.has(today)).length;
    return `<section class="card hb-strip"><div class="card-title"><span>Thói quen hôm nay</span><a class="small" href="#habits">${n}/${list.length}</a></div><div class="row" style="gap:8px;">${list.map((h) => { const on = done.get(h.habitId)?.has(today); return `<button class="chip hb-chip ${on ? 'active' : ''}" data-habit="${esc(h.habitId)}" aria-pressed="${Boolean(on)}">${icon(on ? 'circle-check' : 'circle')} ${esc(h.name)}</button>`; }).join('')}</div></section>`;
}

export async function renderHabits(root, navigate, params = {}) {
    const [habits, ticks] = await Promise.all([getAll('habits'), getAll('habit_ticks')]);
    const today = localIso();
    const done = ticksOf(ticks);
    const live = habits.filter((h) => !h.stopped).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    const old = habits.filter((h) => h.stopped);
    const start = fromIso(mondayOf(params.week || today));
    const week = Array.from({ length: 7 }, (_, i) => localIso(addDays(start, i)));
    const now = live.filter((h) => isOn(h, today));
    const got = now.filter((h) => done.get(h.habitId)?.has(today)).length;
    const again = async (extra = {}) => { const y = scrollY; await renderHabits(root, navigate, { ...params, ...extra }); scrollTo(0, y); };
    root.innerHTML = `<section class="hero-blue"><div class="hero-meta">${now.length ? `Hôm nay ${got}/${now.length}` : 'Mỗi ngày một chút'}</div><h1 class="hero-title">Mục tiêu và thói quen</h1><p class="small" style="margin:6px 0 12px;opacity:.92;">${now.length && got === now.length ? 'Xong hết phần của hôm nay rồi.' : 'Chạm vào ô của ngày để đánh dấu đã làm.'}</p><button class="btn btn-yellow" id="hbNew">${icon('plus')} Thêm thói quen</button></section>
        ${live.length ? `<div class="row-between" style="margin-bottom:10px;"><strong>${week.includes(today) ? 'Tuần này' : `Tuần từ ${vnDate(week[0])}`}</strong><div class="row"><button class="btn btn-outline btn-icon btn-sm" id="hbPrev" aria-label="Tuần trước">${icon('chevron-left')}</button><button class="btn btn-outline btn-icon btn-sm" id="hbNext" aria-label="Tuần sau" ${week.includes(today) ? 'disabled' : ''}>${icon('chevron-right')}</button></div></div>` : ''}
        <div class="stack">${live.map((h) => {
        const mine = done.get(h.habitId) || new Set();
        const s = stats(h, mine, today);
        return `<article class="card hb-card"><div class="row-between"><div><strong>${esc(h.name)}</strong><br><span class="small muted">${daysText(h)}${h.at ? `, nhắc lúc ${esc(h.at)}` : ''}</span></div><button class="btn btn-outline btn-sm" data-edit="${esc(h.habitId)}">Sửa</button></div>
                <div class="hb-week">${week.map((iso) => { const on = mine.has(iso); const can = isOn(h, iso) && iso <= today; return `<button class="hb-day ${on ? 'on' : ''} ${iso === today ? 'now' : ''}" data-tick="${esc(h.habitId)}|${iso}" ${can || on ? '' : 'disabled'} aria-pressed="${on}" aria-label="${esc(h.name)}, ${DAYS[fromIso(iso).getDay()]} ngày ${Number(iso.slice(8))}${on ? ', đã làm' : ''}"><span>${DAYS[fromIso(iso).getDay()]}</span>${on ? icon('check') : `<b>${Number(iso.slice(8))}</b>`}</button>`; }).join('')}</div>
                <p class="small muted" style="margin:10px 0 0;">${s.streak ? `<b>${s.streak} lần liên tiếp</b>, dài nhất ${s.best}.` : s.best ? `Dài nhất ${s.best} lần liên tiếp. Làm lại từ hôm nay nhé.` : 'Chưa bắt đầu.'} ${s.due ? `30 ngày qua làm được ${s.hit}/${s.due} lần (${s.rate}%).` : ''}</p></article>`;
    }).join('') || `<div class="card empty-state"><div class="empty-icon">${icon('repeat')}</div><h4>Chưa có thói quen nào</h4><p>Bắt đầu với một việc nhỏ, làm được ngay hôm nay.</p></div>`}</div>
        ${live.length < 3 ? `<section class="card" style="margin-top:14px;"><div class="card-title"><span>Gợi ý</span></div><div class="row" style="gap:8px;">${IDEAS.filter(([n]) => !habits.some((h) => h.name === n)).map(([n], i) => `<button class="chip" data-idea="${esc(n)}">${icon('plus')} ${esc(n)}</button>`).join('')}</div></section>` : ''}
        ${old.length ? `<details class="card" style="margin-top:14px;"><summary>Đã dừng (${old.length})</summary>${old.map((h) => `<div class="rv-row" style="margin-top:8px;"><strong>${esc(h.name)}</strong><button class="btn btn-outline btn-sm" data-edit="${esc(h.habitId)}">Mở</button></div>`).join('')}</details>` : ''}`;
    renderIcons(root);
    const form = (h, seed = []) => {
        const days = h?.days || seed[1] || [];
        openModal({
            title: h ? 'Sửa thói quen' : 'Thêm thói quen',
            html: `<form id="hbForm" class="stack"><div class="field"><label>Việc cần làm</label><input class="input" name="name" required maxlength="80" value="${esc(h?.name || seed[0] || '')}" placeholder="Học từ vựng 15 phút"></div>
                <fieldset class="rv-set"><legend>Những ngày nào</legend><div class="row" style="gap:6px;">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label class="chip"><input type="checkbox" name="d" value="${d}" ${!days.length || days.includes(d) ? 'checked' : ''}> ${DAYS[d]}</label>`).join('')}</div></fieldset>
                <div class="field"><label>Nhắc lúc, để trống nếu không cần</label><input class="input" type="time" name="at" value="${esc(h?.at ?? seed[2] ?? '')}"></div>
                <p class="small muted" style="margin:0;">Lời nhắc chỉ hiện khi bạn đã bật thông báo trong Cá nhân.</p>
                <div class="row-between">${h ? `<div class="row"><button type="button" class="btn btn-danger" id="hbDel">${icon('trash-2')} Xóa</button><button type="button" class="btn btn-outline" id="hbStop">${h.stopped ? 'Làm tiếp' : 'Dừng lại'}</button></div>` : '<span></span>'}<button class="btn btn-primary">Lưu</button></div></form>`,
            onMount(m) {
                m.querySelector('#hbForm').onsubmit = async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.target);
                    const name = f.get('name').trim();
                    const on = f.getAll('d').map(Number);
                    if (!name) return toast('Ghi việc cần làm.', 'warning');
                    if (!on.length) return toast('Chọn ít nhất một ngày trong tuần.', 'warning');
                    await putItem('habits', { ...h, habitId: h?.habitId || uid('hb'), name, days: on.length === 7 ? [] : on, at: f.get('at'), start: h?.start || today, stopped: h?.stopped || '' });
                    closeModal(); again();
                };
                m.querySelector('#hbStop')?.addEventListener('click', async () => { await putItem('habits', { ...h, stopped: h.stopped ? '' : today }); closeModal(); again(); });
                m.querySelector('#hbDel')?.addEventListener('click', async () => {
                    if (!await confirmDialog('Xóa thói quen', `Xóa "${h.name}" cùng những ngày đã đánh dấu? Muốn giữ lại thì chọn Dừng lại.`, 'Xóa', true)) return;
                    for (const t of ticks.filter((x) => x.habitId === h.habitId)) await deleteItem('habit_ticks', t.tickId, true);
                    await deleteItem('habits', h.habitId);
                    again();
                });
            },
        });
    };
    root.querySelector('#hbNew').onclick = () => form();
    root.querySelector('#hbPrev')?.addEventListener('click', () => again({ week: localIso(addDays(start, -7)) }));
    root.querySelector('#hbNext')?.addEventListener('click', () => again({ week: localIso(addDays(start, 7)) }));
    root.querySelectorAll('[data-idea]').forEach((b) => { b.onclick = () => form(null, IDEAS.find(([n]) => n === b.dataset.idea)); });
    root.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => form(habits.find((h) => h.habitId === b.dataset.edit)); });
    root.querySelectorAll('[data-tick]').forEach((b) => {
        b.onclick = async () => {
            const [id, iso] = b.dataset.tick.split('|');
            b.disabled = true;
            await toggleTick(habits.find((h) => h.habitId === id), iso, done.get(id)?.has(iso));
            await again();
            root.querySelector(`[data-tick="${CSS.escape(id)}|${iso}"]`)?.focus({ preventScroll: true });
        };
    });
}
