/** Sổ chi tiêu: đặt mức chi mỗi tháng, ghi nhanh từng khoản, biết mỗi ngày còn được tiêu bao nhiêu. Chỉ lưu trên máy. */
import { deleteItem, getAll, getById, putItem, uid } from '../db.js';
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { fromIso, localIso, vnDate } from './agenda.js';

const CATS = { food: ['Ăn uống', 'utensils'], rent: ['Trọ, điện nước', 'house'], study: ['Học tập', 'book-open'], move: ['Đi lại', 'bike'], fun: ['Vui chơi', 'gamepad-2'], other: ['Khác', 'package'] };
export const vnd = (n) => `${Math.round(n).toLocaleString('vi-VN')} đ`;

/** "25k", "25.000", "1tr2", "1,5 triệu" thành số đồng. Không đọc được thì trả 0. */
export function parseMoney(text) {
    const s = String(text).toLowerCase().replace(/\s|vnd|đồng|dong|đ/g, '').replace(/(\d)d$/, '$1').replace('trieu', 'tr').replace(/nghin|ngan/, 'k');
    let m = s.match(/^(\d+(?:[.,]\d+)?)(?:tr|triệu|m)(\d{0,3})$/);
    if (m) return Math.round((Number(m[1].replace(',', '.')) + (m[2] ? Number(`0.${m[2]}`) : 0)) * 1e6);
    // "1.500k" là một nghìn rưỡi nghìn đồng, dấu chấm ở đây ngăn hàng nghìn.
    m = s.match(/^(\d{1,3}(?:[.,]\d{3})+)(?:k|nghìn|ngàn)$/);
    if (m) return Number(m[1].replace(/[.,]/g, '')) * 1000;
    m = s.match(/^(\d+(?:[.,]\d+)?)(?:k|nghìn|ngàn)$/);
    if (m) return Math.round(Number(m[1].replace(',', '.')) * 1000);
    return /^\d{1,3}([.,]\d{3})+$|^\d+$/.test(s) ? Number(s.replace(/[.,]/g, '')) : 0;
}

/** Tổng của một tháng và mức mỗi ngày còn lại. Thu thêm trong tháng được cộng vào mức chi. */
export function monthSum(rows, month, budget, today = localIso()) {
    const mine = rows.filter((r) => r.date.startsWith(month));
    const total = (kind) => mine.filter((r) => r.kind === kind).reduce((n, r) => n + r.amount, 0);
    const out = total('out');
    const income = total('in');
    const [y, m] = month.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    const daysLeft = today.startsWith(month) ? last - Number(today.slice(8)) + 1 : 0;
    const left = budget + income - out;
    // Khoản đã chi hôm nay thuộc phần của hôm nay, nên chia trước khi trừ nó ra.
    const todayOut = mine.filter((r) => r.kind === 'out' && r.date === today).reduce((n, r) => n + r.amount, 0);
    const pool = left + todayOut;
    const perDay = daysLeft && pool > 0 ? Math.floor(pool / daysLeft / 1000) * 1000 : 0;
    return { mine, out, income, left, daysLeft, perDay, todayOut, todayLeft: Math.min(left, perDay - todayOut) };
}

export async function renderMoney(root, _navigate, params = {}) {
    const [rows, setup] = await Promise.all([getAll('expenses'), getById('app_settings', 'money')]);
    const today = localIso();
    const month = params.month || today.slice(0, 7);
    const budget = Number(setup?.budget) || 0;
    const s = monthSum(rows, month, budget, today);
    const again = (m = month) => renderMoney(root, _navigate, { month: m });
    const step = (n) => { const d = fromIso(`${month}-01`); return localIso(new Date(d.getFullYear(), d.getMonth() + n, 1)).slice(0, 7); };
    const cats = Object.keys(CATS).map((k) => [k, s.mine.filter((r) => r.kind === 'out' && r.cat === k).reduce((n, r) => n + r.amount, 0)]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
    const days = [...new Set(s.mine.map((r) => r.date))].sort().reverse();
    const used = budget + s.income ? Math.min(100, (s.out / (budget + s.income)) * 100) : 0;

    root.innerHTML = `<section class="hero-blue"><div class="hero-top-row"><div><div class="hero-meta">Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}</div><h1 class="hero-title">${budget ? (s.left >= 0 ? `Còn ${vnd(s.left)}` : `Vượt ${vnd(-s.left)}`) : `Đã chi ${vnd(s.out)}`}</h1></div>
            <div class="row"><button class="hero-pill-btn" id="mPrev" aria-label="Tháng trước">${icon('chevron-left')}</button><button class="hero-pill-btn" id="mNext" aria-label="Tháng sau" ${month >= today.slice(0, 7) ? 'disabled' : ''}>${icon('chevron-right')}</button></div></div>
            ${budget ? `<div class="mn-bar"><i style="width:${used}%"></i></div><p class="small" style="margin:8px 0 0;opacity:.95;">Đã chi ${vnd(s.out)} trong ${vnd(budget + s.income)}.${s.perDay && s.left > 0 ? ` Mỗi ngày còn lại nên chi dưới ${vnd(s.perDay)}.${!s.todayOut ? '' : s.todayLeft > 0 ? ` Hôm nay còn ${vnd(s.todayLeft)}.` : ' Hôm nay đã chi hết phần của ngày.'}` : ''}</p>` : '<p class="small" style="margin:6px 0 0;opacity:.92;">Đặt mức chi mỗi tháng để biết mỗi ngày còn được tiêu bao nhiêu.</p>'}
            <button class="hero-pill-btn" id="mBudget" style="margin-top:12px;">${icon('wallet')} ${budget ? 'Đổi mức chi' : 'Đặt mức chi'}</button></section>
        <form class="card mn-form" id="mForm"><div class="field"><label>Số tiền</label><input class="input tabular" name="amount" required autocomplete="off" placeholder="25k"></div>
            <div class="field"><label>Khoản</label><select class="select" name="cat">${Object.entries(CATS).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('')}<option value="in">Tiền nhận được</option></select></div>
            <div class="field"><label>Ngày</label><input class="input tabular" type="date" name="date" required max="${today}" value="${month === today.slice(0, 7) ? today : `${month}-01`}"></div>
            <div class="field"><label>Ghi chú</label><input class="input" name="note" maxlength="80" placeholder="Cơm trưa"></div><button class="btn btn-primary">${icon('plus')} Ghi</button></form>
        <div class="grid grid-2" style="margin-top:14px;"><section class="card"><div class="card-title"><span>Chi vào đâu</span></div>${cats.length ? `<div class="pt-bars">${cats.map(([k, n]) => `<div class="pt-bar"><span class="pt-bar-label">${CATS[k][0]}</span><span class="pt-bar-track"><i style="width:${(n / cats[0][1]) * 100}%"></i></span><strong class="tabular">${vnd(n)}</strong></div>`).join('')}</div>` : '<p class="small muted" style="margin:0;">Chưa có khoản chi nào trong tháng.</p>'}</section>
        <section class="card"><div class="card-title"><span>Các khoản đã ghi</span></div>${days.map((d) => `<div class="rv-day"><h3>${esc(d === today ? 'Hôm nay' : vnDate(d))}</h3>${s.mine.filter((r) => r.date === d).map((r) => `<div class="rv-row"><span class="ag-icon">${icon(r.kind === 'in' ? 'banknote' : CATS[r.cat]?.[1] || 'package')}</span><strong>${esc(r.note || (r.kind === 'in' ? 'Tiền nhận được' : CATS[r.cat]?.[0]))}</strong><span class="tabular ${r.kind === 'in' ? 'mn-in' : ''}">${r.kind === 'in' ? '+' : ''}${vnd(r.amount)}</span><button class="btn btn-outline btn-icon btn-sm" data-del="${esc(r.expenseId)}" aria-label="Xóa khoản ${vnd(r.amount)}">${icon('trash-2')}</button></div>`).join('')}</div>`).join('') || '<p class="small muted" style="margin:0;">Ghi khoản đầu tiên ở trên. Gõ 25k là 25.000 đ, 1tr2 là 1.200.000 đ.</p>'}</section></div>`;
    renderIcons(root);
    root.querySelector('#mPrev').onclick = () => again(step(-1));
    root.querySelector('#mNext').onclick = () => again(step(1));
    root.querySelector('#mForm').onsubmit = async (e) => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(e.target));
        const amount = parseMoney(v.amount);
        if (amount && amount < 500) return toast(`${vnd(amount)} quá nhỏ. Nếu là ${vnd(amount * 1000)} thì gõ ${amount}k.`, 'warning');
        if (!amount || amount > 1e9) return toast('Số tiền chưa đúng. Gõ như 25k, 25.000 hoặc 1tr2.', 'warning');
        await putItem('expenses', { expenseId: uid('mn'), date: v.date, amount, kind: v.cat === 'in' ? 'in' : 'out', cat: v.cat === 'in' ? '' : v.cat, note: v.note.trim() });
        toast(`Đã ghi ${vnd(amount)}.`, 'success');
        again(v.date.slice(0, 7));
    };
    root.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { if (await confirmDialog('Xóa khoản này', 'Khoản đã ghi sẽ bị xóa.', 'Xóa', true)) { await deleteItem('expenses', b.dataset.del); again(); } }; });
    root.querySelector('#mBudget').onclick = () => openModal({
        title: 'Mức chi mỗi tháng',
        html: `<form id="bForm" class="stack"><div class="field"><label>Số tiền</label><input class="input tabular" name="budget" required placeholder="3tr" value="${budget ? budget.toLocaleString('vi-VN') : ''}"></div><p class="small muted" style="margin:0;">Mức này áp dụng cho mọi tháng, đổi lúc nào cũng được.</p><button class="btn btn-primary">Lưu</button></form>`,
        onMount(m) {
            m.querySelector('#bForm').onsubmit = async (e) => {
                e.preventDefault();
                const n = parseMoney(e.target.budget.value);
                if (n < 1000) return toast('Số tiền chưa đúng. Gõ như 3tr hoặc 3.000.000.', 'warning');
                await putItem('app_settings', { settingId: 'money', budget: n }, true);
                closeModal();
                again();
            };
        },
    });
}
