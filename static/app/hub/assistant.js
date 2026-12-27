/** Mô-đun 4: Trợ lý 24/7. Trả lời theo kịch bản có nguồn; câu khó chuyển cho AI hoặc phòng ban. */
import { getAll, getProfile, putItem } from '../db.js';
import { currentWeekNumber, formatVnNumber, toMinutes, vnDayFromDate, weekdayLabel } from '../calc-engine.js';
import { closeModal, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { dateVn, hubApi, loadFaq, loadProcedures, loadRisk } from './data.js';
import { CRISIS, buildIndex, fold, personalIntent, search } from './knowledge.js';

const START = ['Khi nào bị cảnh báo học tập?', 'Xin giấy xác nhận vay vốn ở đâu?', 'Em bị ốm không đi thi được', 'Hôm nay em học gì?', 'CPA của em bao nhiêu?', 'Bảo lưu cần giấy tờ gì?'];
const ROUTE = { warnings: 'Xem cảnh báo của mình', grades: 'Mở bảng điểm', simulator: 'Mô phỏng điểm', targets: 'Tính điểm thi cần đạt', planner: 'Xếp tín chỉ', procedures: 'Xem thủ tục', drl: 'Mở phiếu rèn luyện' };
let chat = [];

async function personal(intent) {
    const r = await loadRisk();
    if (intent === 'cpa') return { text: r.stats.cpa === null ? 'Máy chưa có bảng điểm của bạn. Nhập bảng điểm rồi hỏi lại nhé.' : `Điểm tích lũy của bạn là ${formatVnNumber(r.stats.cpa)}/4, đã có ${r.stats.accumulatedCredits} tín chỉ.`, route: 'grades' };
    if (intent === 'credits') return { text: `Bạn còn ${r.stats.remainingCredits} tín chỉ để đủ ${r.stats.programCredits}. ${r.forecast.semestersLeft ? `Theo tốc độ hiện tại, dự kiến xong vào ${r.forecast.label.toLowerCase()}.` : ''}`, route: 'warnings' };
    if (intent === 'risk') return { text: r.items.length ? `Có ${r.items.length} việc cần để ý: ${r.items.slice(0, 3).map((i) => i.title.toLowerCase()).join('; ')}.` : 'Mình chưa thấy rủi ro nào trong dữ liệu trên máy.', route: 'warnings' };
    if (intent === 'exams') {
        const now = new Date();
        const list = r.exams.filter((e) => e.status === 'upcoming' && new Date(`${e.examDate}T${e.startTime || '23:59'}`) >= now).sort((a, b) => (a.examDate + a.startTime).localeCompare(b.examDate + b.startTime)).slice(0, 4);
        return { text: list.length ? `Lịch thi sắp tới:\n${list.map((e) => `- ${e.courseName}: ${dateVn(e.examDate)} lúc ${e.startTime || 'chưa rõ giờ'}, phòng ${e.classroom || 'chưa có'}`).join('\n')}` : 'Máy chưa có lịch thi nào sắp tới.', go: 'exams', goLabel: 'Mở lịch thi' };
    }
    const day = new Date();
    if (intent === 'tomorrow') day.setDate(day.getDate() + 1);
    const wk = currentWeekNumber(r.semester?.weekStartDate, day);
    const list = r.timetables.filter((t) => t.semesterId === r.semester?.semesterId && Number(t.weekday) === vnDayFromDate(day) && (!t.studyWeeks?.length || t.studyWeeks.includes(wk))).sort((a, b) => (toMinutes(a.startTime) || 0) - (toMinutes(b.startTime) || 0));
    const name = `${weekdayLabel(vnDayFromDate(day))} (tuần ${wk})`;
    return { text: list.length ? `${name} bạn học:\n${list.map((t) => `- ${t.startTime} đến ${t.endTime}: ${t.courseName}, phòng ${t.classroom || 'chưa có'}`).join('\n')}` : `${name} bạn không có lịch học trên máy.`, go: 'timetable', goLabel: 'Mở thời khóa biểu' };
}

export async function renderAssistant(root, navigate, params = {}) {
    const [faq, procs, status, tickets] = await Promise.all([loadFaq(), loadProcedures(), hubApi('status').catch(() => null), getAll('hub_requests').then((l) => l.filter((r) => r.kind === 'ticket').sort((a, b) => b.createdAt.localeCompare(a.createdAt)))]);
    const index = buildIndex(faq, procs);
    root.innerHTML = `
        <section class="hero-blue"><div class="hero-meta">Trợ lý sinh viên</div><h1 class="hero-title">Hỏi gì cũng được, lúc nào cũng được</h1></section>
        <div class="grid assistant-grid">
            <section class="card chat-card"><div id="log" class="chat-log" role="log" aria-live="polite"></div>
                <div class="row" id="starters" style="gap:8px;margin-bottom:12px;">${START.map((s) => `<button class="chip" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div>
                <form id="ask" class="chat-form"><input class="input" id="msg" maxlength="500" autocomplete="off" placeholder="Nhập câu hỏi" aria-label="Câu hỏi" enterkeyhint="send"><button class="btn btn-primary btn-icon" aria-label="Gửi">${icon('send')}</button></form></section>
            <aside class="stack"><section class="card"><div class="card-title"><span>Hỏi thẳng phòng ban</span></div>
                <p class="small muted" style="margin:0 0 10px;">Cán bộ trả lời ngay trong ứng dụng. Bạn có thể ẩn tên.</p>
                <button class="btn btn-soft" id="newTicket">${icon('mail-question')} Gửi câu hỏi</button>
                ${tickets.map((t, i) => `<div class="file-row" style="margin-top:10px;"><strong class="small">${esc(t.question.slice(0, 90))}${t.question.length > 90 ? '…' : ''}</strong>
                    ${t.answer ? `<p class="small" style="margin:6px 0 0;white-space:pre-line;">${esc(t.answer.text)}<br><span class="muted">${esc(t.answer.by)}, ${dateVn(t.answer.at)}</span></p>` : `<div class="row-between"><span class="small muted">Gửi ngày ${dateVn(t.createdAt)}, chưa có trả lời</span><button class="btn btn-sm btn-outline" data-poll="${i}">Kiểm tra</button></div>`}</div>`).join('')}</section>
                <section class="card small muted">Câu trả lời lấy từ quy định và trang của Trường, kiểm tra ngày ${dateVn(faq.checkedAt)}. Điểm và lịch của bạn được đọc ngay trên máy, không gửi đi.</section></aside>
        </div>`;
    const log = root.querySelector('#log');
    const bubble = (m, i) => `<div class="msg ${m.me ? 'me' : ''}"><div class="msg-body">${esc(m.text)}</div>
        ${m.source ? `<div class="xs muted">Nguồn: ${m.url ? `<a target="_blank" rel="noopener" href="${esc(m.url)}">${esc(m.source)}</a>` : esc(m.source)}</div>` : ''}
        ${m.actions?.length ? `<div class="row" style="gap:6px;">${m.actions.map((a, k) => `<button class="btn btn-sm btn-soft" data-act="${i}:${k}">${esc(a.label)}</button>`).join('')}</div>` : ''}</div>`;
    const draw = () => {
        log.innerHTML = (chat.length ? chat : [{ text: 'Chào bạn. Bạn có thể hỏi về quy chế, thủ tục, lịch học, lịch thi hoặc điểm của mình. Câu nào mình không chắc, bạn gửi thẳng cho phòng phụ trách nhé.' }]).map(bubble).join('');
        root.querySelector('#starters').hidden = chat.length > 0;
        log.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => { const [i, k] = b.dataset.act.split(':'); chat[i].actions[k].run(); }; });
        log.scrollTop = log.scrollHeight;
    };
    const say = (m) => { chat.push(m); chat = chat.slice(-60); draw(); };
    const open = (label, route, p) => ({ label, run: () => navigate(route, p) });
    const ticket = (q) => ({ label: 'Gửi câu hỏi cho phòng', run: () => ticketForm(q) });
    const ai = (q) => (status?.ai ? [{ label: 'Hỏi trợ lý AI', run: () => askAi(q) }] : []);

    async function askAi(question) {
        const wait = { text: 'Đang hỏi trợ lý AI…' };
        say(wait);
        try {
            const { answer } = await hubApi('ask', { method: 'POST', body: { question } });
            Object.assign(wait, { text: answer, source: 'Trợ lý AI đọc từ tài liệu của Trường, có thể sai. Hãy kiểm tra lại với phòng phụ trách', actions: [ticket(question)] });
        } catch (e) { Object.assign(wait, { text: e.message, actions: [ticket(question)] }); }
        draw();
    }
    function fromHit(hit, question, rest) {
        const more = rest.map((r) => ({ label: r.ref.question || r.ref.title, run: () => { say({ me: true, text: r.ref.question || r.ref.title }); fromHit(r, question, []); } }));
        if (hit.kind === 'faq') {
            const f = hit.ref;
            say({ text: f.answer, source: f.source, url: f.url, actions: [...(f.route ? [open(ROUTE[f.route], f.route === 'drl' ? 'conduct' : f.route)] : []), ...more, ticket(question)] });
        } else {
            const p = hit.ref;
            say({ text: `${p.title}\nNơi nhận: ${p.office}\nThời gian: ${p.time}\n\n${p.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`, source: `Trang thủ tục của Trường, xem ngày ${dateVn(procs.checkedAt)}`, url: /^https:/.test(p.source) ? p.source : '', actions: [open(p.forms.length ? 'Xem chi tiết và tải mẫu đơn' : 'Xem chi tiết', 'procedures', { id: p.id }), ...more, ticket(question)] });
        }
    }
    async function answer(question) {
        say({ me: true, text: question });
        if (CRISIS.test(fold(question))) {
            say({ text: 'Cảm ơn bạn đã nói ra. Bạn không phải chịu đựng chuyện này một mình.\n\nNếu bạn đang gặp nguy hiểm, hãy gọi 115 hoặc nhờ người đang ở gần bạn nhất ngay bây giờ. Nếu có thể, gọi cho một người bạn tin và nói với họ đúng điều bạn vừa viết.\n\nTrường có chuyên viên tham vấn tâm lý cho sinh viên.', actions: [{ label: 'Gọi 115', run: () => { location.href = 'tel:115'; } }, open('Gặp chuyên viên tham vấn', 'procedures', { id: 'tham-van' })] });
            return;
        }
        const intent = personalIntent(question);
        if (intent) {
            const p = await personal(intent);
            say({ text: p.text, actions: [open(p.goLabel || ROUTE[p.route], p.go || p.route)] });
            return;
        }
        const hits = search(index, question, 3);
        if (!hits.length) { say({ text: 'Mình chưa có câu trả lời sẵn cho câu này. Bạn thử gõ cụ thể hơn, hoặc gửi cho phòng phụ trách.', actions: [...ai(question), ticket(question)] }); return; }
        if (hits[0].score < 0.5) {
            say({ text: 'Có phải bạn muốn hỏi về một trong các mục này?', actions: [...hits.map((h) => ({ label: h.ref.question || h.ref.title, run: () => fromHit(h, question, []) })), ...ai(question), ticket(question)] });
            return;
        }
        fromHit(hits[0], question, hits.slice(1).filter((h) => h.score > 0.5));
    }
    function ticketForm(q = '') {
        getProfile().then((p) => openModal({
            title: 'Gửi câu hỏi cho phòng ban',
            html: `<form id="tk" class="stack"><div class="field"><label>Nơi nhận</label><select class="select" name="office">${Object.entries(status?.offices || { khac: 'Nơi khác' }).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></div>
                <div class="field"><label>Câu hỏi</label><textarea class="textarea" name="question" rows="5" required minlength="10" maxlength="1500">${esc(q)}</textarea></div>
                <label class="row" style="gap:8px;"><input type="checkbox" name="anonymous" checked> Ẩn họ tên và mã sinh viên</label>
                <p class="xs muted" style="margin:0;">Việc liên quan hồ sơ riêng của bạn thì cần để tên để cán bộ tra cứu. Câu hỏi tự xóa khỏi máy chủ sau 180 ngày.</p>
                <button class="btn btn-primary">Gửi câu hỏi</button></form>`,
            onMount: (box) => {
                box.querySelector('#tk').onsubmit = async (e) => {
                    e.preventDefault();
                    const f = Object.fromEntries(new FormData(e.target));
                    const btn = e.target.querySelector('.btn-primary');
                    btn.disabled = true;
                    try {
                        const made = await hubApi('tickets', { method: 'POST', body: { office: f.office, question: f.question, anonymous: Boolean(f.anonymous), name: f.anonymous ? '' : p.fullName, studentId: f.anonymous ? '' : p.studentId } });
                        await putItem('hub_requests', { requestId: `ticket:${made.id}`, kind: 'ticket', id: made.id, ownerKey: made.ownerKey, question: f.question }, true);
                        closeModal(); toast('Đã gửi câu hỏi.', 'success'); renderAssistant(root, navigate);
                    } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
                };
            },
        }));
    }
    root.querySelector('#newTicket').onclick = () => ticketForm();
    root.querySelectorAll('[data-poll]').forEach((b) => {
        b.onclick = async () => {
            const t = tickets[b.dataset.poll];
            b.disabled = true;
            try {
                const got = await hubApi(`tickets/${t.id}`, { key: t.ownerKey });
                if (got.answer) { await putItem('hub_requests', { ...t, answer: got.answer }, true); renderAssistant(root, navigate); } else { toast('Phòng chưa trả lời.', 'warning'); b.disabled = false; }
            } catch (e) { toast(e.message, 'error'); b.disabled = false; }
        };
    });
    const input = root.querySelector('#msg');
    root.querySelector('#ask').onsubmit = (e) => { e.preventDefault(); const q = input.value.trim(); if (q) { input.value = ''; answer(q); } };
    root.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => answer(b.dataset.q); });
    renderIcons(root);
    draw();
    if (params.q) answer(params.q);
}
