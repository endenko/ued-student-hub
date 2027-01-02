/** Khảo sát cho sinh viên: trả lời trong app, xem kết quả khi người hỏi cho xem. */
import { confirmDialog, esc, icon, renderIcons, toast } from '../ui.js';
import { dateVn, hubApi } from './data.js';
import { barRows, empty } from './portal-ui.js';
import { getSession } from './session.js';

export const SCALE = ['Rất không hài lòng', 'Không hài lòng', 'Bình thường', 'Hài lòng', 'Rất hài lòng'];
const draft = (id) => `survey_${id}`;

/** Ô trả lời cho một câu. Dùng cả khi người hỏi xem trước. */
export function field(q, n, value) {
    const many = q.kind === 'many';
    const on = (i) => (many ? (value || []).includes(i) : value === i);
    const body = q.kind === 'text' ? `<textarea class="textarea" name="${q.id}" rows="3" maxlength="2000" aria-label="Câu ${n}">${esc(value || '')}</textarea>`
        : q.kind === 'scale' ? `<div class="sv-scale">${SCALE.map((t, i) => `<label title="${t}"><input type="radio" name="${q.id}" value="${i + 1}" aria-label="${i + 1}, ${t}" ${on(i + 1) ? 'checked' : ''}><span class="tabular">${i + 1}</span></label>`).join('')}</div><div class="sv-ends xs muted"><span>${SCALE[0]}</span><span>${SCALE[4]}</span></div>`
            : `<div class="sv-opts">${q.options.map((o, i) => `<label><input type="${many ? 'checkbox' : 'radio'}" name="${q.id}" value="${i}" ${on(i) ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div>`;
    return `<fieldset class="sv-q"><legend>${n}. ${esc(q.title)}${q.required ? ' <span class="sv-must" title="Cần trả lời">*</span>' : ''}</legend>${many ? '<p class="xs muted" style="margin:0 0 6px;">Chọn được nhiều ý.</p>' : ''}${body}</fieldset>`;
}

export function read(form, questions) {
    const data = new FormData(form);
    const out = {};
    for (const q of questions) {
        const all = data.getAll(q.id);
        if (q.kind === 'text') { if (all[0]?.trim()) out[q.id] = all[0].trim(); } else if (q.kind === 'many') { if (all.length) out[q.id] = all.map(Number); } else if (all.length) out[q.id] = Number(all[0]);
    }
    return out;
}

export function charts(s) {
    return s.questions.map((q, i) => {
        const r = s.results.find((x) => x.id === q.id);
        if (!r || !(r.counts || r.texts)) return ''; // câu viết tự do không cho sinh viên khác xem
        const pct = (c) => (r.n ? Math.round((c / r.n) * 100) : 0);
        const names = q.kind === 'scale' ? SCALE.map((t, k) => `${k + 1}. ${t}`) : q.options;
        return `<section class="sv-result"><h3>${i + 1}. ${esc(q.title)}</h3><p class="small muted" style="margin:0 0 8px;">${r.n} câu trả lời${r.mean ? `, trung bình ${String(r.mean).replace('.', ',')} trên 5` : ''}${q.kind === 'many' ? ', một người chọn được nhiều ý' : ''}</p>
            ${r.counts ? barRows(names.map((label, k) => ({ label, value: pct(r.counts[k]), tip: `${r.counts[k]} người` })), { suffix: '%' }) : ''}
            ${r.texts ? `<div class="sv-texts">${r.texts.slice(0, 300).map((t) => `<p>${esc(t)}</p>`).join('') || '<p class="muted">Chưa có ai viết.</p>'}</div>` : ''}</section>`;
    }).join('');
}

export async function renderSurveys(root, navigate, params = {}) {
    const hero = `<section class="hero-blue"><h1 class="hero-title">Khảo sát</h1><p class="small" style="margin:6px 0 0;opacity:.92;">Góp ý cho Nhà trường và giảng viên ngay trong app.</p></section>`;
    if (getSession()?.account.role !== 'student') {
        root.innerHTML = `${hero}<section class="card row-between" style="flex-wrap:wrap;gap:10px;"><span>Đăng nhập bằng tài khoản sinh viên để xem khảo sát dành cho bạn.</span><button class="btn btn-primary" id="svLogin">Đăng nhập</button></section>`;
        root.querySelector('#svLogin').onclick = () => navigate('login', { role: 'student' });
        return;
    }
    let rows;
    try { rows = (await hubApi('surveys')).surveys; } catch (e) { root.innerHTML = `${hero}<div class="card error-strip">${esc(e.message)}</div>`; return; }
    const one = rows.find((s) => s.id === params.id);
    if (one) return paper(root, navigate, one);
    const todo = rows.filter((s) => s.open && !s.done);
    const rest = rows.filter((s) => !todo.includes(s));
    const line = (s) => `<button class="pt-row" data-sv="${esc(s.id)}"><span><strong>${esc(s.title)}</strong><br><span class="small muted">${esc([s.by, s.unit].filter(Boolean).join(', '))}. ${s.questions.length} câu${s.anonymous ? ', ẩn danh' : ''}. ${s.open ? `Hạn ${dateVn(s.until)}` : 'Đã đóng'}</span></span>${s.done ? '<span class="badge badge-green">Đã trả lời</span>' : s.results ? '<span class="badge badge-blue">Có kết quả</span>' : icon('chevron-right')}</button>`;
    root.innerHTML = `${hero}${params.id ? '<div class="warn-strip" style="margin-bottom:12px;">Khảo sát này đã đóng hoặc không dành cho lớp bạn.</div>' : ''}
        <section class="card"><div class="card-title"><span>Chờ bạn trả lời</span></div>${todo.map(line).join('') || empty('Không có khảo sát nào đang chờ', 'Có khảo sát mới thì bạn được báo ở mục Thông báo.')}</section>
        ${rest.length ? `<section class="card" style="margin-top:16px;"><div class="card-title"><span>Đã trả lời, đã đóng</span></div>${rest.map(line).join('')}</section>` : ''}`;
    root.querySelectorAll('[data-sv]').forEach((b) => { b.onclick = () => navigate('surveys', { id: b.dataset.sv }); });
    renderIcons(root);
}

function paper(root, navigate, s) {
    const edit = s.open && s.done && !s.anonymous;
    const ask = s.open && (!s.done || edit);
    let old = s.answers || {};
    if (!s.done) try { old = JSON.parse(localStorage.getItem(draft(s.id))) || {}; } catch { /* bản nháp hỏng thì bỏ */ }
    root.innerHTML = `<button class="btn btn-soft btn-sm" id="svBack">${icon('arrow-left')} Mọi khảo sát</button>
        <section class="card stack sv-paper"><h1 class="ev-title">${esc(s.title)}</h1><p class="small muted" style="margin:0;">${esc([s.by, s.unit].filter(Boolean).join(', '))}. ${s.open ? `Trả lời tới hết ngày ${dateVn(s.until)}` : 'Đã đóng'}.</p>
            ${s.text ? `<p class="ev-text" style="margin:0;">${esc(s.text)}</p>` : ''}
            <div class="${s.anonymous ? 'ok-strip' : 'warn-strip'}">${icon(s.anonymous ? 'shield-check' : 'id-card')}<span>${s.anonymous ? 'Ẩn danh. Hệ thống chỉ ghi là bạn đã trả lời, không ghi bạn trả lời gì. Gửi rồi thì không sửa được. Đừng viết tên mình vào ô góp ý.' : 'Người hỏi thấy tên và câu trả lời của bạn. Bạn sửa được tới khi khảo sát đóng.'}</span></div>
            ${ask ? `<form id="svForm" class="stack" novalidate>${s.questions.map((q, i) => field(q, i + 1, old[q.id])).join('')}<button class="btn btn-primary">${edit ? 'Lưu câu trả lời' : 'Gửi câu trả lời'}</button></form>`
        : s.results ? `<p style="margin:0;"><strong>${s.answered} bạn đã trả lời.</strong></p>${charts(s)}` : `<p style="margin:0;">${s.done ? 'Cảm ơn bạn đã trả lời.' : 'Khảo sát đã đóng.'}${s.share ? ' Kết quả hiện ở đây sau khi khảo sát đóng, nếu có từ 5 người trả lời.' : ''}</p>`}</section>`;
    root.querySelector('#svBack').onclick = () => navigate('surveys');
    renderIcons(root);
    const f = root.querySelector('#svForm');
    if (!f) return;
    if (!s.done) f.oninput = () => localStorage.setItem(draft(s.id), JSON.stringify(read(f, s.questions)));
    f.onsubmit = async (e) => {
        e.preventDefault();
        const answers = read(f, s.questions);
        const miss = s.questions.findIndex((q) => q.required && answers[q.id] === undefined);
        f.querySelectorAll('.sv-q').forEach((x, i) => x.classList.toggle('miss', i === miss));
        if (miss >= 0) { f.querySelectorAll('.sv-q')[miss].scrollIntoView({ block: 'center' }); toast(`Câu ${miss + 1} cần trả lời.`, 'warning'); return; }
        if (!Object.keys(answers).length) { toast('Bạn chưa trả lời câu nào.', 'warning'); return; }
        if (s.anonymous && !await confirmDialog('Gửi câu trả lời?', 'Khảo sát ẩn danh nên gửi rồi thì không xem lại hay sửa được.', 'Gửi')) return;
        const b = f.querySelector('.btn-primary');
        b.disabled = true;
        try {
            await hubApi(`surveys/${s.id}/answer`, { method: 'POST', body: { answers } });
            localStorage.removeItem(draft(s.id));
            toast(edit ? 'Đã lưu.' : 'Đã gửi. Cảm ơn bạn.', 'success');
            navigate('surveys');
        } catch (ex) { toast(ex.message, 'error', 5000); b.disabled = false; }
    };
}
