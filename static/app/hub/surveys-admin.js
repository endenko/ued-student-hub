/** Đăng khảo sát và xem kết quả. Dùng cho Nhà trường và giảng viên. */
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { localIso } from './agenda.js';
import { downloadCsv } from './conduct.js';
import { dateVn, hubApi } from './data.js';
import { empty, whenVn } from './portal-ui.js';
import { charts, field, SCALE } from './surveys.js';

const KINDS = { one: 'Chọn một ý', many: 'Chọn nhiều ý', scale: 'Thang hài lòng 1 đến 5', text: 'Viết tự do' };
const SAMPLES = [
    ['Góp ý học phần', { title: 'Góp ý học phần ', anonymous: true, text: 'Ý kiến của bạn giúp lớp sau học tốt hơn.', questions: [
        { kind: 'scale', title: 'Bạn hài lòng với học phần này tới mức nào?', required: true },
        { kind: 'scale', title: 'Cách giảng dễ hiểu, có ví dụ thực tế', required: true },
        { kind: 'one', title: 'Khối lượng bài tập', required: true, options: ['Ít', 'Vừa phải', 'Nhiều'] },
        { kind: 'many', title: 'Bạn muốn có thêm gì?', options: ['Thực hành, tập giảng', 'Tài liệu đọc thêm', 'Bài tập có lời giải', 'Hoạt động nhóm'] },
        { kind: 'text', title: 'Điều nên giữ và điều nên thay đổi' }] }],
    ['Nhu cầu hỗ trợ', { title: 'Sinh viên đang cần hỗ trợ gì?', anonymous: false, text: 'Giảng viên dùng câu trả lời để liên hệ giúp từng bạn.', questions: [
        { kind: 'many', title: 'Bạn đang gặp khó khăn ở đâu?', required: true, options: ['Học tập, nợ môn', 'Học phí, chi tiêu', 'Chỗ ở, đi lại', 'Sức khỏe, tinh thần', 'Định hướng nghề', 'Không có'] },
        { kind: 'one', title: 'Bạn muốn được liên hệ cách nào?', options: ['Nhắn trong app', 'Gặp trực tiếp', 'Chưa cần'] },
        { kind: 'text', title: 'Kể thêm nếu bạn muốn' }] }],
    ['Chọn lịch sinh hoạt', { title: 'Chọn giờ sinh hoạt lớp', anonymous: false, text: '', questions: [
        { kind: 'many', title: 'Bạn đi được những buổi nào?', required: true, options: ['Thứ hai, tiết 9 và 10', 'Thứ tư, tiết 9 và 10', 'Sáng thứ bảy'] },
        { kind: 'text', title: 'Nội dung bạn muốn lớp bàn' }] }],
];
const who = (s) => (s.classes.length ? `Lớp ${s.classes.join(', ')}` : s.faculty ? `Khoa ${s.faculty}` : 'Toàn trường');
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
const inDays = (n) => localIso(new Date(Date.now() + n * 864e5));

/** classes: lớp giảng viên phụ trách. Nhà trường thì null. */
export async function surveysTab(body, go, { classes = null, params = {} } = {}) {
    if (params.id) return detail(body, go, await hubApi(`surveys/${params.id}`), classes);
    const data = await hubApi('surveys/manage');
    const line = (s) => `<button class="pt-row" data-sv="${esc(s.id)}"><span><strong>${esc(s.title)}</strong><br><span class="small muted">${esc(who(s))}. ${s.questions.length} câu${s.anonymous ? ', ẩn danh' : ''}. ${s.open ? `Hạn ${dateVn(s.until)}` : 'Đã đóng'}</span></span><span class="badge badge-${s.open ? 'green' : 'muted'}">${s.answered} trả lời</span></button>`;
    body.innerHTML = `<section class="card"><div class="row-between" style="flex-wrap:wrap;gap:10px;"><span class="muted">${data.surveys.filter((s) => s.open).length} khảo sát đang mở</span><button class="btn btn-primary btn-sm" id="svNew">${icon('plus')} Đăng khảo sát</button></div>
        <div style="margin-top:8px;">${data.surveys.map(line).join('') || empty('Chưa có khảo sát nào', 'Đăng một khảo sát, sinh viên được báo và trả lời ngay trong app. Kết quả tự cộng.')}</div></section>`;
    body.querySelectorAll('[data-sv]').forEach((b) => { b.onclick = () => go('surveys', { id: b.dataset.sv }); });
    body.querySelector('#svNew').onclick = () => form({ classes, data, done: (s) => go('surveys', { id: s.id }) });
    renderIcons(body);
}

function form({ old = null, copy = null, classes, data, done }) {
    let from = structuredClone(old || copy || { title: '', text: '', anonymous: true, share: false, questions: [{ kind: 'scale', title: '', required: true }] });
    let qs = from.questions;
    openModal({
        title: old ? 'Sửa khảo sát' : 'Đăng khảo sát', wide: true,
        html: `<form id="svf" class="stack">${old || copy ? '' : `<div class="qk-kinds" role="group" aria-label="Mẫu có sẵn"><span class="small muted">Bắt đầu từ mẫu:</span>${SAMPLES.map(([n], i) => `<button type="button" class="chip" data-sample="${i}">${n}</button>`).join('')}</div>`}
            <div class="field"><label for="sfT">Tên khảo sát *</label><input class="input" id="sfT" name="title" required maxlength="160"></div>
            <div class="field"><label for="sfX">Lời giới thiệu</label><textarea class="textarea" id="sfX" name="text" rows="2" maxlength="1000"></textarea></div>
            <div class="form-grid"><div class="field"><label for="sfU">Nhận trả lời tới hết ngày</label><input class="input" type="date" id="sfU" name="until" required min="${inDays(0)}" max="${inDays(179)}" value="${old?.until >= inDays(0) ? old.until : inDays(7)}"></div>
            ${classes ? '' : `<div class="field"><label for="sfW">Hỏi ai</label><select class="select" id="sfW" name="scope"><option value="all">Sinh viên toàn trường</option><option value="faculty">Một khoa</option><option value="classes">Một số lớp</option></select></div>
            <div class="field" data-when="faculty"><label for="sfF">Khoa</label><input class="input" id="sfF" name="faculty" maxlength="80" list="sfFs" value="${esc(from.faculty || '')}"><datalist id="sfFs">${(data?.faculties || []).map((f) => `<option value="${esc(f)}">`).join('')}</datalist></div>
            <div class="field" data-when="classes"><label for="sfL">Các lớp, cách nhau bằng dấu phẩy</label><input class="input" id="sfL" name="list" value="${esc((from.classes || []).join(', '))}" placeholder="24SPT1, 24SPT2"></div>`}</div>
            ${classes ? `<fieldset class="ev-pick"><legend>Hỏi lớp</legend>${classes.map((c) => `<label class="chip"><input type="checkbox" name="cls" value="${esc(c)}" ${!from.classes || from.classes.includes(c) ? 'checked' : ''}> ${esc(c)}</label>`).join('')}</fieldset>` : ''}
            <label class="sv-flag"><input type="checkbox" name="anonymous"><span><strong>Ẩn danh</strong><br><span class="small muted">Không ai thấy bạn nào trả lời gì, kể cả quản trị. Có từ 5 người trả lời mới hiện kết quả.</span></span></label>
            <label class="sv-flag"><input type="checkbox" name="share"><span><strong>Cho sinh viên xem kết quả sau khi đóng</strong><br><span class="small muted">Chỉ hiện biểu đồ, không hiện câu viết tự do.</span></span></label>
            <div id="sfQ" class="stack"></div>
            <div class="row" style="flex-wrap:wrap;">${Object.entries(KINDS).map(([k, n]) => `<button type="button" class="btn btn-soft btn-sm" data-add="${k}">${icon('plus')} ${n}</button>`).join('')}</div>
            <div class="row" style="justify-content:flex-end;"><button type="button" class="btn btn-outline" id="sfP">Xem trước</button><button class="btn btn-primary" id="sfS">${old ? 'Lưu' : 'Đăng'}</button></div></form><div id="sfV" hidden></div>`,
        onMount(m) {
            const f = m.querySelector('#svf');
            const el = f.elements;
            const fill = () => { el.title.value = from.title; el.text.value = from.text || ''; el.anonymous.checked = from.anonymous; el.share.checked = Boolean(from.share); };
            const keep = () => { f.querySelectorAll('[data-q]').forEach((b, i) => { qs[i].title = b.querySelector('[data-title]').value; qs[i].required = b.querySelector('[data-must]').checked; const o = b.querySelector('[data-opts]'); if (o) qs[i].options = o.value.split('\n').map((x) => x.trim()).filter(Boolean); }); };
            const draw = () => {
                f.querySelector('#sfQ').innerHTML = qs.map((q, i) => `<fieldset class="sv-edit" data-q="${i}"><legend>Câu ${i + 1}. ${KINDS[q.kind]}</legend>
                    <input class="input" data-title maxlength="300" required value="${esc(q.title)}" placeholder="Nội dung câu hỏi" aria-label="Nội dung câu ${i + 1}">
                    ${q.options ? `<textarea class="textarea" data-opts rows="${Math.min(8, Math.max(3, q.options.length + 1))}" aria-label="Lựa chọn câu ${i + 1}, mỗi dòng một ý" placeholder="Mỗi dòng một lựa chọn">${esc(q.options.join('\n'))}</textarea>` : ''}
                    <div class="row-between"><label class="small"><input type="checkbox" data-must ${q.required ? 'checked' : ''}> Bắt buộc trả lời</label><span class="row"><button type="button" class="btn btn-outline btn-icon" data-up ${i ? '' : 'disabled'} aria-label="Đưa câu ${i + 1} lên">${icon('arrow-up')}</button><button type="button" class="btn btn-outline btn-icon" data-del ${qs.length > 1 ? '' : 'disabled'} aria-label="Bỏ câu ${i + 1}">${icon('trash-2')}</button></span></div></fieldset>`).join('');
                f.querySelectorAll('[data-q]').forEach((b, i) => {
                    b.querySelector('[data-up]').onclick = () => { keep(); [qs[i - 1], qs[i]] = [qs[i], qs[i - 1]]; draw(); };
                    b.querySelector('[data-del]').onclick = () => { keep(); qs.splice(i, 1); draw(); };
                });
                renderIcons(f);
            };
            fill();
            draw();
            m.querySelectorAll('[data-sample]').forEach((b) => { b.onclick = () => { from = structuredClone(SAMPLES[b.dataset.sample][1]); qs = from.questions; fill(); draw(); }; });
            m.querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => {
                if (qs.length >= 20) return toast('Tối đa 20 câu.', 'warning');
                keep();
                qs.push({ kind: b.dataset.add, title: '', required: b.dataset.add !== 'text', ...(['one', 'many'].includes(b.dataset.add) ? { options: [] } : {}) });
                draw();
                f.querySelector('[data-q]:last-child [data-title]').focus();
            }; });
            if (el.scope) {
                const show = () => m.querySelectorAll('[data-when]').forEach((b) => { const on = b.dataset.when === el.scope.value; b.hidden = !on; b.querySelector('input').required = on; });
                el.scope.value = from.classes?.length ? 'classes' : from.faculty ? 'faculty' : 'all';
                el.scope.onchange = show;
                show();
            }
            m.querySelector('#sfP').onclick = () => {
                keep();
                const v = m.querySelector('#sfV');
                v.innerHTML = `<div class="stack"><p class="small muted" style="margin:0;">Sinh viên sẽ thấy như sau.</p><h2 class="ev-title">${esc(el.title.value || 'Chưa đặt tên')}</h2>${el.text.value ? `<p class="ev-text" style="margin:0;">${esc(el.text.value)}</p>` : ''}<form class="stack">${qs.map((q, i) => field({ ...q, id: `q${i + 1}`, title: q.title || 'Chưa có nội dung' }, i + 1)).join('')}</form><button class="btn btn-soft" id="sfB">${icon('arrow-left')} Soạn tiếp</button></div>`;
                f.hidden = true;
                v.hidden = false;
                renderIcons(v);
                v.querySelector('#sfB').onclick = () => { v.hidden = true; f.hidden = false; };
            };
            f.onsubmit = async (e) => {
                e.preventDefault();
                keep();
                const d = new FormData(f);
                const scope = d.get('scope');
                const payload = { title: d.get('title'), text: d.get('text'), until: d.get('until'), anonymous: el.anonymous.checked, share: el.share.checked, questions: qs,
                    classes: classes ? d.getAll('cls') : scope === 'classes' ? d.get('list').split(/[,;\s]+/).filter(Boolean) : [], faculty: scope === 'faculty' ? d.get('faculty') : '' };
                const b = m.querySelector('#sfS');
                b.disabled = true;
                try {
                    const s = await hubApi(old ? `surveys/${old.id}` : 'surveys', { method: 'POST', body: payload });
                    closeModal();
                    toast(old ? 'Đã lưu.' : 'Đã đăng. Sinh viên được báo trong app.', 'success');
                    done(s);
                } catch (ex) { toast(ex.message, 'error', 5000); b.disabled = false; }
            };
        },
    });
}

/** Mỗi người một dòng. Khảo sát ẩn danh không có bảng này. */
export function answerTable(s) {
    const show = (q, v) => (v === undefined ? '' : q.kind === 'text' ? v : q.kind === 'scale' ? v : q.kind === 'many' ? v.map((i) => q.options[i]).join('; ') : q.options[v]);
    return [['Mã SV', 'Họ tên', 'Lớp', 'Lúc', ...s.questions.map((q, i) => `${i + 1}. ${q.title}`)], ...s.people.map((p) => [p.studentId, p.name, p.className, whenVn(p.at), ...s.questions.map((q) => show(q, p.answers[q.id]))])];
}

export function totalTable(s) {
    return [['Câu hỏi', 'Lựa chọn', 'Số người'], ...s.questions.flatMap((q) => {
        const r = s.results.find((x) => x.id === q.id) || { counts: [], texts: [] };
        return q.kind === 'text' ? (r.texts || []).map((t) => [q.title, t, 1]) : (q.kind === 'scale' ? SCALE.map((t, i) => `${i + 1}. ${t}`) : q.options).map((t, i) => [q.title, t, r.counts[i] || 0]);
    })];
}

function detail(body, go, s, classes) {
    const url = `surveys/${s.id}`;
    const call = async (more, text) => { try { const next = await hubApi(url, { method: 'POST', body: more }); toast(text, 'success'); detail(body, go, next, classes); } catch (e) { toast(e.message, 'error', 5000); } };
    const pct = s.asked ? Math.min(100, Math.round((s.answered / s.asked) * 100)) : 0;
    body.innerHTML = `<button class="btn btn-soft btn-sm" id="svBack">${icon('arrow-left')} Mọi khảo sát</button><div class="pt-split" style="margin-top:12px;"><section class="card stack">
            <h2 class="ev-title">${esc(s.title)}</h2><p class="muted" style="margin:0;">${esc(who(s))}. ${s.anonymous ? 'Ẩn danh' : 'Có tên'}. ${s.open ? `Nhận trả lời tới hết ngày ${dateVn(s.until)}` : 'Đã đóng'}.</p>
            ${s.hidden ? empty(s.answered ? `Mới có ${s.answered} người trả lời` : 'Chưa có ai trả lời', `Khảo sát ẩn danh hiện kết quả khi có từ ${s.need} người trả lời, để không đoán ra được ai viết gì.`) : s.answered ? charts(s) : empty('Chưa có ai trả lời', 'Sinh viên đã được báo trong app.')}</section>
        <aside class="stack"><section class="card stack"><div class="pt-tiles"><div><strong class="tabular">${s.answered}</strong><span>Đã trả lời</span></div><div><strong class="tabular">${s.asked || 'Chưa rõ'}</strong><span>Được hỏi</span></div><div><strong class="tabular">${s.asked ? `${pct}%` : 'Chưa rõ'}</strong><span>Tỷ lệ</span></div></div>
            ${s.open ? `<button class="btn btn-soft" id="svRemind">${icon('bell')} Nhắc người chưa trả lời</button>${s.remindedAt ? `<p class="xs muted" style="margin:0;">Đã nhắc lúc ${whenVn(s.remindedAt)}.</p>` : ''}${s.answered ? '' : `<button class="btn btn-soft" id="svEdit">${icon('pencil')} Sửa câu hỏi</button>`}<button class="btn btn-outline" id="svClose">Đóng khảo sát</button>` : `<button class="btn btn-soft" id="svOpen">Mở lại thêm 7 ngày</button>`}
            ${s.answered && !s.hidden ? `<button class="btn btn-soft" id="svCsv">${icon('download')} Tải kết quả</button>` : ''}<button class="btn btn-soft" id="svCopy">${icon('copy')} Dùng lại câu hỏi</button><button class="btn btn-outline" id="svDel">${icon('trash-2')} Xóa</button></section>
            ${s.missing?.length && s.open ? `<section class="card"><details><summary><strong>${s.missing.length} người chưa trả lời</strong></summary><div class="ev-people">${s.missing.slice(0, 200).map((p) => `<div class="pt-row"><span>${esc(p.name)}<br><span class="small muted tabular">${esc([p.studentId, p.className].filter(Boolean).join(', '))}</span></span></div>`).join('')}</div></details></section>` : ''}</aside></div>`;
    const on = (id, fn) => body.querySelector(id)?.addEventListener('click', fn);
    on('#svBack', () => go('surveys'));
    on('#svRemind', () => call({ remind: true }, 'Đã nhắc.'));
    on('#svOpen', () => call({ until: inDays(7) }, 'Đã mở lại.'));
    on('#svClose', async () => { if (await confirmDialog('Đóng khảo sát?', `Sinh viên không trả lời được nữa.${s.share ? ' Họ sẽ xem được biểu đồ kết quả.' : ''} Bạn mở lại được sau.`, 'Đóng')) call({ close: true }, 'Đã đóng.'); });
    on('#svEdit', () => form({ old: s, classes, done: (next) => detail(body, go, next, classes) }));
    on('#svCopy', async () => form({ copy: s, classes, data: classes ? null : await hubApi('surveys/manage').catch(() => null), done: (next) => go('surveys', { id: next.id }) }));
    on('#svCsv', () => downloadCsv(`khao-sat-${slug(s.title)}.csv`, s.anonymous ? totalTable(s) : answerTable(s)));
    on('#svDel', async () => {
        if (!await confirmDialog('Xóa khảo sát?', `${s.answered} câu trả lời mất hẳn, không lấy lại được.`, 'Xóa', true)) return;
        try { await hubApi(url, { method: 'DELETE' }); toast('Đã xóa.', 'success'); go('surveys'); } catch (e) { toast(e.message, 'error', 5000); }
    });
    renderIcons(body);
}
