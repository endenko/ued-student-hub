/** Mô-đun 2: Hướng dẫn thủ tục sinh viên. */
import { getAll, putItem } from '../db.js';
import { esc, icon, renderIcons } from '../ui.js';
import { localIso } from './agenda.js';
import { dateVn, hubApi, loadFaq, loadProcedures } from './data.js';
import { buildIndex, search } from './knowledge.js';

// Mất mạng thì bỏ qua, nội dung thủ tục vẫn đọc được. Chờ tối đa 2 giây để không giữ trang.
const currentStates = () => Promise.race([hubApi('procedures').then((r) => r.states).catch(() => ({})), new Promise((ok) => { setTimeout(ok, 2000, {}); })]);
const stateBadge = (s) => (!s ? '' : `${s.state === 'paused' ? '<span class="badge badge-red">Tạm ngừng nhận</span>' : s.state === 'online' ? '<span class="badge badge-blue">Nhận trực tuyến</span>' : ''}${!s.deadline ? '' : s.deadline < localIso() ? ` <span class="badge badge-red">Đã hết hạn ngày ${dateVn(s.deadline)}</span>` : ` <span class="badge badge-orange">Hạn ${dateVn(s.deadline)}</span>`}`);

export async function renderProcedures(root, navigate, params = {}) {
    const [data, faq, progress, states] = await Promise.all([loadProcedures(), loadFaq(), getAll('procedure_progress'), currentStates()]);
    const index = buildIndex({ entries: [] }, data);
    const done = new Map(progress.map((p) => [p.procedureId, new Set(p.done)]));
    const one = data.procedures.find((p) => p.id === params.id);
    if (one) return detail(one);
    let category = '';

    root.innerHTML = `
        <section class="hero-blue">
            <div class="hero-meta">${data.procedures.length} thủ tục, kiểm tra nguồn ngày ${dateVn(data.checkedAt)}</div>
            <h1 class="hero-title">Bạn cần làm giấy tờ gì?</h1>
            <input class="input hero-input" id="q" type="search" placeholder="Ví dụ: giấy xác nhận vay vốn, bảo lưu, phúc khảo" aria-label="Tìm thủ tục">
        </section>
        <div class="row" id="cats" style="margin-bottom:14px;gap:8px;">
            <button class="chip active" data-cat="">Tất cả</button>
            ${data.categories.map((c) => `<button class="chip" data-cat="${c.id}">${icon(c.icon)} ${esc(c.name)}</button>`).join('')}
        </div>
        <section class="grid grid-2" id="list" style="gap:12px;"></section>
        <section class="card" style="margin-top:18px;"><strong>Chưa thấy việc bạn cần?</strong>
            <p class="small muted" style="margin:4px 0 10px;">Hỏi trợ lý, hoặc gửi câu hỏi thẳng cho phòng phụ trách.</p>
            <div class="row"><button class="btn btn-soft" data-ask>${icon('message-circle')} Hỏi trợ lý</button>
            <a class="btn btn-outline" href="tel:${data.contact.phone.replace(/\s/g, '')}">${icon('phone')} ${esc(data.contact.phone)}</a></div></section>`;
    const list = root.querySelector('#list');
    const q = root.querySelector('#q');
    const draw = () => {
        const text = q.value.trim();
        const found = text ? search(index, text, 12).map((r) => r.ref) : data.procedures;
        const rows = found.filter((p) => !category || p.category === category);
        list.innerHTML = rows.map((p) => {
            const n = done.get(p.id)?.size || 0;
            return `<button class="card proc-card" data-id="${p.id}"><strong>${esc(p.title)}</strong>
                <span class="small muted">${esc(p.office)}</span>
                <span class="small">${esc(p.time)}</span>
                ${stateBadge(states[p.id])}
                ${n ? `<span class="badge badge-green">Đã làm ${n}/${p.steps.length} bước</span>` : ''}</button>`;
        }).join('') || `<div class="card empty-state" style="grid-column:1/-1;"><h4>Không có thủ tục khớp</h4><p>Thử từ khác, hoặc hỏi trợ lý bên dưới.</p></div>`;
        renderIcons(list);
        list.querySelectorAll('[data-id]').forEach((b) => { b.onclick = () => navigate('procedures', { id: b.dataset.id }); });
    };
    q.oninput = draw;
    root.querySelectorAll('[data-cat]').forEach((b) => {
        b.onclick = () => {
            category = b.dataset.cat;
            root.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('active', x === b));
            draw();
        };
    });
    root.querySelector('[data-ask]').onclick = () => navigate('assistant', { q: q.value.trim() });
    draw();
    renderIcons(root);

    function detail(p) {
        const ticks = done.get(p.id) || new Set();
        root.innerHTML = `
            <button class="btn btn-outline btn-sm" id="back" style="margin-bottom:12px;">${icon('arrow-left')} Tất cả thủ tục</button>
            <section class="hero-blue"><div class="hero-meta">${esc(p.office)}</div><h1 class="hero-title">${esc(p.title)}</h1></section>
            ${states[p.id] && (states[p.id].note || states[p.id].state !== 'open' || states[p.id].deadline) ? `<div class="warn-strip" style="margin-bottom:14px;">${icon('info')}<span>${stateBadge(states[p.id])} ${esc(states[p.id].note)} <span class="xs">${esc(states[p.id].by)}, ngày ${dateVn(states[p.id].updatedAt)}</span></span></div>` : ''}
            <section class="grid grid-2">
                <div class="card">
                    <div class="card-title"><span>Các bước</span><span class="small muted" id="count"></span></div>
                    <ol class="step-list">${p.steps.map((s, i) => `<li><label><input type="checkbox" data-step="${i}" ${ticks.has(i) ? 'checked' : ''}><span>${esc(s)}</span></label></li>`).join('')}</ol>
                </div>
                <div class="stack">
                    <div class="card"><div class="card-title"><span>Cần chuẩn bị</span></div>
                        ${p.documents.length ? `<ul class="plain-list">${p.documents.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : '<p class="muted" style="margin:0;">Không cần giấy tờ kèm theo.</p>'}
                        ${p.forms.length ? `<div class="stack" style="gap:8px;margin-top:12px;">${p.forms.map((f) => `<a class="btn btn-soft" target="_blank" rel="noopener" href="${esc(f.url)}" style="white-space:normal;text-align:left;">${icon('download')} ${esc(f.name)}</a>`).join('')}</div>` : ''}</div>
                    <div class="card"><dl class="fact-list">
                        <div><dt>Nơi nhận</dt><dd>${esc(p.office)}</dd></div>
                        <div><dt>Cách nộp</dt><dd>${esc(p.channel)}</dd></div>
                        <div><dt>Thời gian</dt><dd>${esc(p.time)}</dd></div>
                        <div><dt>Lệ phí</dt><dd>${esc(p.fee)}</dd></div></dl>
                        ${p.note ? `<div class="warn-strip" style="margin-top:12px;">${icon('info')}<span>${esc(p.note)}</span></div>` : ''}
                        <p class="xs muted" style="margin:12px 0 0;">Nguồn: ${/^https:/.test(p.source) ? `<a target="_blank" rel="noopener" href="${esc(p.source)}">${esc(p.source.replace(/^https:\/\//, '').slice(0, 60))}</a>` : esc(p.source)}, xem ngày ${dateVn(data.checkedAt)}.</p></div>
                </div>
            </section>`;
        const count = () => { root.querySelector('#count').textContent = `${ticks.size}/${p.steps.length}`; };
        count();
        root.querySelector('#back').onclick = () => navigate('procedures');
        root.querySelectorAll('[data-step]').forEach((c) => {
            c.onchange = async () => {
                const n = Number(c.dataset.step);
                if (c.checked) ticks.add(n); else ticks.delete(n);
                count();
                await putItem('procedure_progress', { procedureId: p.id, done: [...ticks] }, true);
            };
        });
        renderIcons(root);
        return undefined;
    }
    return undefined;
}
