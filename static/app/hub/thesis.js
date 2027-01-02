/** Khóa luận, tiểu luận, nghiên cứu: mốc việc (nằm trong Nhắc nhở), các phần đã viết, nhật ký gặp thầy cô, tài liệu tham khảo. */
import { deleteItem, getAll, getById, getProfile, putItem, uid } from '../db.js';
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { addDays, daysUntil, fromIso, localIso, vnDate } from './agenda.js';
import { CITE_SOURCE, TYPES, bibliography, flat, entry, inText } from './cite-core.js';
import { dateVn, hubApi, printPaper } from './data.js';
import { copyText, saveWord } from './doc-out.js';
import { signedStudent } from './session.js';
import { doneText, finishTask } from './tasks.js';
import { STATUS, isOpen, sendTab } from './thesis-send.js';

/** Mốc theo phần trăm thời gian từ lúc bắt đầu đến hạn nộp, và các phần của bài. Do nhóm làm gợi ý, sửa được hết. */
const KINDS = {
    kltn: { name: 'Khóa luận tốt nghiệp', steps: [['Chốt đề tài với thầy cô', 8], ['Nộp đề cương', 18], ['Đọc tài liệu, viết cơ sở lý luận', 38], ['Khảo sát, thực nghiệm', 60], ['Xử lý số liệu, viết kết quả', 75], ['Gửi bản thảo cho thầy cô', 84], ['Sửa theo góp ý, kiểm tra trùng lặp', 93], ['In, nộp bản chính', 100]], parts: ['Mở đầu', 'Chương 1. Cơ sở lý luận', 'Chương 2. Nội dung, phương pháp', 'Chương 3. Kết quả', 'Kết luận, kiến nghị'] },
    nckh: { name: 'Nghiên cứu khoa học', steps: [['Chốt câu hỏi nghiên cứu', 10], ['Viết thuyết minh', 20], ['Thu thập dữ liệu', 50], ['Phân tích, viết báo cáo', 80], ['Thầy cô góp ý', 92], ['Nộp báo cáo', 100]], parts: ['Đặt vấn đề', 'Tổng quan', 'Phương pháp', 'Kết quả, bàn luận', 'Kết luận'] },
    tieuluan: { name: 'Tiểu luận', steps: [['Chọn đề tài, lập dàn ý', 20], ['Tìm tài liệu', 40], ['Viết bản nháp', 75], ['Sửa, trích dẫn, trình bày', 92], ['Nộp bài', 100]], parts: ['Mở đầu', 'Nội dung', 'Kết luận'] },
};
const STYLES = { apa: 'APA', ieee: 'IEEE' };

export const planSteps = (kind, start, due) => { const from = fromIso(start); const span = Math.max(1, Math.round((fromIso(due) - from) / 86400000)); return KINDS[kind].steps.map(([t, pct]) => ({ t, date: pct === 100 ? due : localIso(addDays(from, Math.round((span * pct) / 100))) })); };
const stepsOf = (all, id) => all.filter((r) => r.thesisId === id).sort((a, b) => String(a.dueDate || '9').localeCompare(String(b.dueDate || '9')));

export async function renderThesis(root, navigate, params = {}) {
    const [rows, reminders, sources] = await Promise.all([getAll('theses'), getAll('reminders'), getAll('sources')]);
    const one = rows.find((t) => t.thesisId === params.id);
    if (one) return detail(root, navigate, one, params.tab || 'steps', params.to);
    // Mở từ danh bạ: có một đề tài thì vào thẳng, chưa có thì tạo rồi gửi tiếp.
    if (params.to && rows.length === 1) return detail(root, navigate, rows[0], 'send', params.to);
    rows.sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')));
    root.innerHTML = `<section class="hero-blue"><h1 class="hero-title">Khóa luận, tiểu luận</h1><p class="small" style="margin:6px 0 12px;opacity:.92;">Chia đề tài thành từng mốc, ghi lại góp ý của thầy cô, trích dẫn tài liệu đúng cách.</p><div class="row"><button class="btn btn-yellow" id="thNew">${icon('plus')} Thêm đề tài</button><button class="hero-pill-btn" id="thDir">${icon('users')} Danh bạ thầy cô</button></div></section>${params.to && rows.length ? '<p class="small" role="status" style="margin:0 2px 10px;">Chọn đề tài muốn gửi.</p>' : ''}<div id="thSent"></div>
        <div class="grid grid-2" style="gap:12px;">${rows.map((t) => {
        const steps = stepsOf(reminders, t.thesisId);
        const done = steps.filter((s) => s.isCompleted).length;
        const next = steps.find((s) => !s.isCompleted);
        return `<button class="card proc-card" data-open="${esc(t.thesisId)}"><strong>${esc(t.title)}</strong><span class="small muted">${esc([KINDS[t.kind]?.name, t.advisor && `hướng dẫn: ${t.advisor}`].filter(Boolean).join(', '))}</span><span class="progress-track"><span class="progress-fill" style="display:block;width:${steps.length ? (done / steps.length) * 100 : 0}%"></span></span><span class="small">${done}/${steps.length} mốc${next?.dueDate ? `. Tiếp theo: ${esc(next.title)}, ${esc(vnDate(next.dueDate))}` : ''}</span><span class="small muted">${sources.filter((s) => s.thesisId === t.thesisId).length} tài liệu</span><span data-state="${esc(t.thesisId)}" hidden></span></button>`;
    }).join('')}</div>${rows.length ? '' : `<div class="card empty-state"><div class="empty-icon">${icon('book-marked')}</div><h4>Chưa có đề tài nào</h4><p>Nhập hạn nộp, app chia sẵn các mốc và nhắc bạn trước mỗi mốc.</p></div>`}`;
    renderIcons(root);
    const open = (id) => navigate('thesis', params.to ? { id, tab: 'send', to: params.to } : { id });
    root.querySelector('#thNew').onclick = () => form(navigate, null, null, open);
    root.querySelector('#thDir').onclick = () => navigate('lecturers');
    root.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => open(b.dataset.open); });
    if (params.to && !rows.length) form(navigate, null, null, open);
    if (signedStudent().name) hubApi('theses').then(({ theses }) => showSent(root, navigate, rows, theses, params.sent)).catch(() => { /* chưa có mạng thì vẫn xem được đề tài trên máy */ });
    return undefined;
}

/** Tình trạng gửi thầy cô trên từng thẻ, và đề tài gửi từ máy khác. */
function showSent(root, navigate, rows, theses, want) {
    const go = theses.find((x) => x.id === want);
    if (go && rows.some((t) => t.thesisId === go.ref)) { navigate('thesis', { id: go.ref, tab: 'send' }); return; }
    const first = new Map();
    for (const x of theses) if (!first.has(x.ref) || (isOpen(x) && !isOpen(first.get(x.ref)))) first.set(x.ref, x);
    root.querySelectorAll('[data-state]').forEach((el) => { const x = first.get(el.dataset.state); if (x) { el.hidden = false; el.className = `badge badge-${STATUS[x.status][2]}`; el.textContent = STATUS[x.status][0]; } });
    const away = [...first.values()].filter((x) => x.ref && (isOpen(x) || x.id === want) && !rows.some((t) => t.thesisId === x.ref));
    const box = root.querySelector('#thSent');
    if (!away.length || !box) return;
    box.innerHTML = `<section class="card" style="margin-bottom:12px;"><div class="card-title"><span>Gửi từ máy khác</span></div>${away.map((x) => `<div class="rv-row"><span><strong>${esc(x.title)}</strong><br><span class="small muted">${esc(x.lecturer)}, ${STATUS[x.status][0].toLowerCase()}</span></span><button class="btn btn-soft btn-sm" data-take="${esc(x.id)}">Mở trên máy này</button></div>`).join('')}</section>`;
    box.querySelectorAll('[data-take]').forEach((b) => { b.onclick = async () => {
        const x = theses.find((y) => y.id === b.dataset.take);
        const start = localIso(new Date(x.createdAt));
        await putItem('theses', { thesisId: x.ref, title: x.title, kind: x.kind, advisor: x.status === 'accepted' ? x.lecturer : '', start, due: x.due > start ? x.due : localIso(addDays(new Date(x.createdAt), 90)), style: 'apa', parts: KINDS[x.kind].parts.map((n) => ({ n, state: 0 })), meets: [] });
        navigate('thesis', { id: x.ref, tab: 'send' });
    }; });
}

function form(navigate, t = null, after = null, open = (id) => navigate('thesis', { id })) {
    const today = localIso();
    openModal({
        title: t ? 'Sửa đề tài' : 'Thêm đề tài',
        html: `<form id="thForm" class="stack"><div class="field"><label>Tên đề tài</label><textarea class="textarea" name="title" rows="2" required maxlength="300" placeholder="Dạy học chủ đề mạng máy tính qua dự án">${esc(t?.title || '')}</textarea></div><div class="form-grid">
            ${t ? '' : `<div class="field"><label>Loại</label><select class="select" name="kind">${Object.entries(KINDS).map(([k, x]) => `<option value="${k}">${x.name}</option>`).join('')}</select></div>`}
            <div class="field"><label>Người hướng dẫn</label><input class="input" name="advisor" maxlength="80" value="${esc(t?.advisor || '')}"></div>
            <div class="field"><label>Bắt đầu</label><input class="input" type="date" name="start" required value="${esc(t?.start || today)}"></div><div class="field"><label>Hạn nộp</label><input class="input" type="date" name="due" required value="${esc(t?.due || '')}"></div></div>
            ${t ? '' : '<div id="thSee" class="small"></div>'}<div class="row-between">${t ? `<button type="button" class="btn btn-danger" id="thDel">${icon('trash-2')} Xóa</button>` : '<span></span>'}<button class="btn btn-primary">${t ? 'Lưu' : 'Tạo các mốc'}</button></div></form>`,
        onMount(m) {
            const f = m.querySelector('#thForm');
            const see = () => { const box = m.querySelector('#thSee'); if (box) box.innerHTML = f.due.value > f.start.value ? `<b>Các mốc app gợi ý, sửa được sau:</b><ul class="plain-list">${planSteps(f.kind.value, f.start.value, f.due.value).map((s) => `<li>${esc(s.t)}: ${dateVn(s.date)}</li>`).join('')}</ul>` : ''; };
            f.onchange = see;
            m.querySelector('#thDel')?.addEventListener('click', async () => {
                if (!await confirmDialog('Xóa đề tài', `Xóa "${t.title}" cùng các mốc, nhật ký và tài liệu tham khảo?`, 'Xóa', true)) return;
                for (const r of (await getAll('reminders')).filter((x) => x.thesisId === t.thesisId)) await deleteItem('reminders', r.reminderId, true);
                for (const s of (await getAll('sources')).filter((x) => x.thesisId === t.thesisId)) await deleteItem('sources', s.sourceId, true);
                await deleteItem('theses', t.thesisId);
                window.dispatchEvent(new CustomEvent('uedcalc:data-changed', { detail: { store: 'reminders' } }));
                navigate('thesis');
            });
            f.onsubmit = async (e) => {
                e.preventDefault();
                const v = Object.fromEntries([...new FormData(f)].map(([k, x]) => [k, x.trim()]));
                if (!v.title) return toast('Ghi tên đề tài.', 'warning');
                if (v.due <= v.start) return toast('Hạn nộp phải sau ngày bắt đầu.', 'warning');
                const row = { parts: KINDS[v.kind]?.parts.map((n) => ({ n, state: 0 })), meets: [], style: 'apa', ...t, ...v, thesisId: t?.thesisId || uid('th') };
                await putItem('theses', row);
                if (!t) for (const s of planSteps(v.kind, v.start, v.due)) await putItem('reminders', step(row, s.t, s.date), s.date !== v.due);
                closeModal();
                if (after) after(); else open(row.thesisId);
                return undefined;
            };
        },
    });
}
const step = (t, title, date, have = {}) => ({ description: '', priority: 'medium', isCompleted: false, notificationSettings: { leads: ['3d', '1d'] }, ...have, reminderId: have.reminderId || uid('rm'), thesisId: t.thesisId, title, subject: t.title.slice(0, 80), category: 'assignment', dueDate: date ? `${date}T${have.dueDate?.slice(11, 16) || '23:59'}` : '' });
/** Mỗi dòng góp ý thành một mốc. Dòng đã có thì không thêm lại. */
async function addTodos(t, text, due) {
    const have = new Set((await getAll('reminders')).filter((r) => r.thesisId === t.thesisId).map((r) => r.title));
    const todo = [...new Set(text.split('\n').map((x) => x.trim().replace(/^[-*•+]\s*/, '').replace(/[.\s]+$/, '').slice(0, 120)))].filter((x) => x && !have.has(x)).slice(0, 20);
    for (const x of todo) await putItem('reminders', step(t, x, due), x !== todo.at(-1));
    return todo.length;
}
const PART = [['Chưa viết', 'muted'], ['Đang viết', 'orange'], ['Chờ góp ý', 'yellow'], ['Xong', 'green']];

async function detail(root, navigate, t, tab, sendTo) {
    const [reminders, allSources] = await Promise.all([getAll('reminders'), getAll('sources')]);
    const steps = stepsOf(reminders, t.thesisId);
    const sources = allSources.filter((s) => s.thesisId === t.thesisId).sort((a, b) => (a.order || 0) - (b.order || 0));
    const done = steps.filter((s) => s.isCompleted).length;
    const left = daysUntil(t.due);
    const again = async (to = tab) => { const y = scrollY; await detail(root, navigate, await getById('theses', t.thesisId), to); scrollTo(0, y); };
    const tabs = { steps: 'Mốc việc', parts: 'Các phần', send: 'Gửi thầy cô', meets: 'Gặp thầy cô', sources: `Tài liệu (${sources.length})` };
    root.innerHTML = `<button class="btn btn-outline btn-sm" id="tdBack" style="margin-bottom:12px;">${icon('arrow-left')} Các đề tài</button>
        <section class="hero-blue"><div class="hero-meta">${esc([KINDS[t.kind]?.name, t.advisor && `hướng dẫn: ${t.advisor}`].filter(Boolean).join(', '))}</div><h1 class="hero-title th-title">${esc(t.title)}</h1><p style="margin:6px 0 12px;">${left < 0 ? `Đã qua hạn nộp ${dateVn(t.due)}` : left === 0 ? 'Hôm nay là hạn nộp' : `Còn ${left} ngày đến hạn nộp ${dateVn(t.due)}`}. Xong ${done}/${steps.length} mốc.</p><button class="hero-pill-btn" id="tdEdit">${icon('pencil')} Sửa đề tài</button></section>
        <div class="segmented" style="margin-bottom:14px;">${Object.entries(tabs).map(([k, n]) => `<button class="seg-btn ${k === tab ? 'active' : ''}" data-tab="${k}">${n}</button>`).join('')}</div><div id="tdBody"></div>`;
    const box = root.querySelector('#tdBody');
    root.querySelector('#tdBack').onclick = () => navigate('thesis');
    root.querySelector('#tdEdit').onclick = () => form(navigate, t, again);
    root.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => navigate('thesis', { id: t.thesisId, tab: b.dataset.tab }); });
    ({ steps: stepsTab, parts: partsTab, send: sendTab, meets: meetsTab, sources: sourcesTab }[tab] || stepsTab)(box, t, { steps, sources, again, navigate, to: sendTo, addTodos: (text) => addTodos(t, text, localIso(addDays(new Date(), 7))) });
    renderIcons(root);
}

function stepsTab(box, t, { steps, again }) {
    const today = localIso();
    box.innerHTML = `<section class="card">${steps.map((s) => `<div class="rv-row th-step ${s.isCompleted ? 'done' : ''}"><label class="tk-step"><input type="checkbox" data-done="${esc(s.reminderId)}" ${s.isCompleted ? 'checked' : ''}><span>${esc(s.title)}</span></label><span class="small ${!s.isCompleted && s.dueDate && s.dueDate.slice(0, 10) < today ? 'th-late' : 'muted'}">${s.dueDate ? esc(vnDate(s.dueDate)) : 'Chưa có ngày'}</span><button class="btn btn-outline btn-icon btn-sm" data-edit="${esc(s.reminderId)}" aria-label="Sửa mốc ${esc(s.title)}">${icon('pencil')}</button></div>`).join('') || '<p class="small muted" style="margin:0;">Chưa có mốc nào.</p>'}
        <button class="btn btn-soft" id="tsAdd" style="margin-top:12px;">${icon('plus')} Thêm mốc</button><p class="small muted" style="margin:10px 0 0;">Các mốc này cũng nằm trong Nhắc nhở. App nhắc trước 3 ngày và 1 ngày khi bạn bật thông báo.</p></section>`;
    const one = (s) => openModal({
        title: s ? 'Sửa mốc' : 'Thêm mốc', html: `<form id="tsForm" class="stack"><div class="field"><label>Việc</label><input class="input" name="title" required maxlength="120" value="${esc(s?.title || '')}"></div><div class="field"><label>Hạn</label><input class="input" type="date" name="date" value="${esc((s?.dueDate || '').slice(0, 10))}"></div><div class="row-between">${s ? `<button type="button" class="btn btn-danger" id="tsDel">${icon('trash-2')} Xóa</button>` : '<span></span>'}<button class="btn btn-primary">Lưu</button></div></form>`,
        onMount(m) {
            m.querySelector('#tsDel')?.addEventListener('click', async () => { await deleteItem('reminders', s.reminderId); closeModal(); again(); });
            m.querySelector('#tsForm').onsubmit = async (e) => { e.preventDefault(); const title = e.target.title.value.trim(); if (!title) return; await putItem('reminders', step(t, title, e.target.date.value, s || {})); closeModal(); again(); };
        },
    });
    box.querySelector('#tsAdd').onclick = () => one();
    box.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => one(steps.find((s) => s.reminderId === b.dataset.edit)); });
    box.querySelectorAll('[data-done]').forEach((c) => { c.onchange = async () => { const s = steps.find((x) => x.reminderId === c.dataset.done); if (c.checked) toast(doneText(s, await finishTask(s)), 'success'); else await putItem('reminders', { ...s, isCompleted: false }); again(); }; });
}

function partsTab(box, t, { again }) {
    const parts = t.parts || [];
    const save = (next) => putItem('theses', { ...t, parts: next }).then(() => again());
    box.innerHTML = `<section class="card">${parts.map((p, i) => `<div class="rv-row"><strong>${esc(p.n)}</strong><select class="select th-state" data-state="${i}" aria-label="Tình trạng ${esc(p.n)}">${PART.map(([n], k) => `<option value="${k}" ${k === p.state ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn btn-outline btn-icon btn-sm" data-rm="${i}" aria-label="Bỏ ${esc(p.n)}">${icon('trash-2')}</button></div>`).join('') || '<p class="small muted" style="margin:0;">Chưa chia phần.</p>'}
        <form id="tpForm" class="row" style="margin-top:12px;flex-wrap:nowrap;"><input class="input" name="n" required maxlength="120" placeholder="Phụ lục" aria-label="Tên phần"><button class="btn btn-soft">${icon('plus')} Thêm</button></form></section>`;
    box.querySelectorAll('[data-state]').forEach((s) => { s.onchange = () => save(parts.map((p, i) => (i === Number(s.dataset.state) ? { ...p, state: Number(s.value) } : p))); });
    box.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = async () => { const i = Number(b.dataset.rm); if (await confirmDialog('Bỏ phần này', `Bỏ "${parts[i].n}" khỏi danh sách?`, 'Bỏ', true)) save(parts.filter((_, k) => k !== i)); }; });
    box.querySelector('#tpForm').onsubmit = (e) => { e.preventDefault(); const n = e.target.n.value.trim(); if (n) save([...parts, { n, state: 0 }].slice(0, 30)); };
}

function meetsTab(box, t, { again }) {
    const meets = [...(t.meets || [])].sort((a, b) => b.date.localeCompare(a.date));
    box.innerHTML = `<form class="card stack" id="tmForm"><div class="form-grid"><div class="field"><label>Ngày gặp</label><input class="input" type="date" name="date" required max="${localIso()}" value="${localIso()}"></div></div><div class="field"><label>Thầy cô góp ý gì</label><textarea class="textarea" name="note" rows="3" required maxlength="3000" placeholder="Thu hẹp phạm vi, thêm bảng so sánh ở chương 1"></textarea></div>
            <div class="field"><label>Việc cần sửa, mỗi dòng một việc</label><textarea class="textarea" name="todo" rows="2" maxlength="1500"></textarea></div><div class="field"><label>Hạn sửa</label><input class="input" type="date" name="due"></div><button class="btn btn-primary">${icon('plus')} Ghi lại</button></form>
        <div class="stack" style="margin-top:14px;">${meets.map((x) => `<article class="card"><div class="row-between"><strong>${esc(vnDate(x.date))}</strong><button class="btn btn-outline btn-icon btn-sm" data-rm="${esc(x.id)}" aria-label="Xóa buổi ngày ${dateVn(x.date)}">${icon('trash-2')}</button></div><p style="margin:6px 0 0;white-space:pre-line;">${esc(x.note)}</p></article>`).join('')}</div>`;
    box.querySelector('#tmForm').onsubmit = async (e) => {
        e.preventDefault();
        const v = Object.fromEntries([...new FormData(e.target)].map(([k, x]) => [k, x.trim()]));
        if (!v.note) return toast('Ghi lại góp ý trước khi lưu.', 'warning');
        const count = await addTodos(t, v.todo, v.due);
        await putItem('theses', { ...t, meets: [...(t.meets || []), { id: uid('mt'), date: v.date, note: v.note }] });
        toast(count ? `Đã lưu, thêm ${count} việc vào Mốc việc.` : 'Đã lưu.', 'success');
        again();
        return undefined;
    };
    box.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = async () => { if (await confirmDialog('Xóa buổi gặp', 'Nội dung góp ý sẽ bị xóa. Các việc đã thêm vào Mốc việc vẫn còn.', 'Xóa', true)) { await putItem('theses', { ...t, meets: t.meets.filter((x) => x.id !== b.dataset.rm) }); again(); } }; });
}

function sourcesTab(box, t, { sources, again }) {
    const style = STYLES[t.style] ? t.style : 'apa';
    const list = bibliography(sources, style);
    box.innerHTML = `<section class="card"><div class="row-between"><div class="segmented" role="group" aria-label="Kiểu trích dẫn">${Object.entries(STYLES).map(([k, n]) => `<button class="seg-btn ${k === style ? 'active' : ''}" data-style="${k}" aria-pressed="${k === style}">${n}</button>`).join('')}</div><button class="btn btn-primary" id="srNew">${icon('plus')} Thêm tài liệu</button></div>
            <div class="th-refs">${list.map(({ source: s, html, cite }) => `<div class="th-ref"><p>${html}</p><div class="row"><button class="chip" data-cite="${esc(cite)}">${icon('copy')} ${esc(cite)}</button>${style === 'ieee' ? `<button class="btn btn-outline btn-icon btn-sm" data-up="${esc(s.sourceId)}" aria-label="Đưa lên trước" ${s === list[0].source ? 'disabled' : ''}>${icon('arrow-up')}</button>` : ''}<button class="btn btn-outline btn-sm" data-edit="${esc(s.sourceId)}">Sửa</button></div></div>`).join('') || '<p class="small muted" style="margin:14px 0 0;">Mỗi khi đọc một tài liệu, thêm vào đây. Đến lúc nộp, danh mục đã xếp sẵn.</p>'}</div>
            ${list.length ? `<div class="row" style="margin-top:12px;"><button class="btn btn-soft" id="srCopy">${icon('copy')} Chép danh mục</button><button class="btn btn-soft" id="srWord">${icon('download')} Tệp Word</button><button class="btn btn-soft" id="srPrint">${icon('printer')} In</button></div>` : ''}
            <p class="small muted" style="margin:12px 0 0;">${style === 'apa' ? 'Danh mục xếp theo tên tác giả.' : 'Danh mục xếp theo thứ tự xuất hiện trong bài, dùng mũi tên để đổi.'} Cách ghi theo <a target="_blank" rel="noopener" href="${CITE_SOURCE}">Phụ lục III của Trường</a>, hướng dẫn cho đề tài cấp Trường. Khoa có thể yêu cầu khác, hỏi người hướng dẫn trước khi nộp.</p></section>`;
    const html = () => `<h1>TÀI LIỆU THAM KHẢO</h1>${list.map((x) => `<p class="th-hang">${x.html}</p>`).join('')}`;
    box.querySelectorAll('[data-style]').forEach((b) => { b.onclick = async () => { await putItem('theses', { ...t, style: b.dataset.style }); again(); }; });
    box.querySelectorAll('[data-cite]').forEach((b) => { b.onclick = () => copyText(b.dataset.cite, 'Đã chép, dán vào cuối câu trong bài.'); });
    box.querySelector('#srCopy')?.addEventListener('click', () => copyText(list.map((x) => flat(x.html)).join('\n'), 'Đã chép danh mục.', list.map((x) => `<p>${x.html}</p>`).join('')));
    box.querySelector('#srWord')?.addEventListener('click', () => saveWord(html(), 'Tai lieu tham khao', '.th-hang{margin-left:1cm;text-indent:-1cm;text-align:justify}'));
    box.querySelector('#srPrint')?.addEventListener('click', async () => { await getProfile(); printPaper(html(), 'Tai lieu tham khao'); });
    box.querySelectorAll('[data-up]').forEach((b) => { b.onclick = async () => { const i = sources.findIndex((s) => s.sourceId === b.dataset.up); const next = [...sources]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; for (const [k, s] of next.entries()) if (s.order !== k + 1) await putItem('sources', { ...s, order: k + 1 }, true); again(); }; });
    const one = (s) => openModal({
        title: s ? 'Sửa tài liệu' : 'Thêm tài liệu', wide: true,
        html: `<form id="srForm" class="stack"><div class="form-grid"><div class="field"><label>Loại</label><select class="select" name="type">${Object.entries(TYPES).map(([k, x]) => `<option value="${k}" ${s?.type === k ? 'selected' : ''}>${x.name}</option>`).join('')}</select></div><div class="field"><label>Năm</label><input class="input tabular" name="year" inputmode="numeric" maxlength="20" value="${esc(s?.year || '')}" placeholder="2024"></div></div>
            <div class="field"><label>Tác giả, mỗi dòng một người</label><textarea class="textarea" name="authors" rows="3" maxlength="800" placeholder="Nguyễn Văn An&#10;John Smith">${esc(s?.authors || '')}</textarea></div><p class="small muted" style="margin:0;">Ghi đủ họ tên. Tên nước ngoài có thể ghi "Smith, John". Cơ quan thì ghi tên cơ quan.</p>
            <div class="field"><label id="srTitle">Tên sách</label><input class="input" name="title" required maxlength="400" value="${esc(s?.title || '')}"></div><div class="form-grid" id="srMore"></div>
            <div class="th-see"><span class="small muted">Trong danh mục</span><p id="srSee"></p><span class="small muted">Trong bài</span><p id="srCite"></p></div>
            <div class="row-between">${s ? `<button type="button" class="btn btn-danger" id="srDel">${icon('trash-2')} Xóa</button>` : '<span></span>'}<button class="btn btn-primary">Lưu</button></div></form>`,
        onMount(m) {
            const f = m.querySelector('#srForm');
            const kept = { ...s }; // đổi loại rồi đổi lại thì chữ đã gõ vẫn còn
            const read = () => { Object.assign(kept, Object.fromEntries([...new FormData(f)].map(([k, x]) => [k, x.trim()]))); return { ...Object.fromEntries(['type', 'year', 'authors', 'title', ...TYPES[kept.type].fields.map(([k]) => k)].map((k) => [k, kept[k] || ''])) }; };
            const see = () => { const v = read(); const no = s ? sources.indexOf(s) + 1 : sources.length + 1; m.querySelector('#srSee').innerHTML = entry(v, style, no); m.querySelector('#srCite').textContent = inText(v, style, no); };
            const fields = () => {
                const ty = TYPES[f.type.value];
                m.querySelector('#srTitle').textContent = ty.title;
                m.querySelector('#srMore').innerHTML = ty.fields.map(([k, n, ph]) => `<div class="field"><label for="sr_${k}">${n}</label><input class="input" id="sr_${k}" name="${k}" maxlength="500" ${['date', 'seen'].includes(k) ? 'type="date"' : ''} placeholder="${esc(ph)}" value="${esc(kept[k] || (k === 'seen' && !s ? localIso() : ''))}"></div>`).join('');
                see();
            };
            f.type.onchange = () => { kept.type = f.type.value; fields(); };
            f.oninput = see;
            fields();
            m.querySelector('#srDel')?.addEventListener('click', async () => { if (await confirmDialog('Xóa tài liệu', `Xóa "${s.title}" khỏi danh mục?`, 'Xóa', true)) { await deleteItem('sources', s.sourceId); again(); } });
            f.onsubmit = async (e) => {
                e.preventDefault();
                const v = read();
                if (!v.title) return toast('Ghi tên tài liệu.', 'warning');
                if (v.url && !/^https?:\/\//.test(v.url)) return toast('Địa chỉ phải bắt đầu bằng http:// hoặc https://', 'warning');
                await putItem('sources', { ...(s ? { createdAt: s.createdAt } : {}), ...v, sourceId: s?.sourceId || uid('sr'), thesisId: t.thesisId, order: s?.order || Math.max(0, ...sources.map((x) => x.order || 0)) + 1 });
                closeModal(); again();
                return undefined;
            };
        },
    });
    box.querySelector('#srNew').onclick = () => one();
    box.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => one(sources.find((s) => s.sourceId === b.dataset.edit)); });
}
