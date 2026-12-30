/** Mô-đun 4: Trợ lý 24/7. Điểm và lịch trả lời ngay trên máy; quy định trả lời theo kịch bản có nguồn; câu khó chuyển cho AI hoặc phòng ban. */
import { getProfile, putItem } from '../db.js';
import { closeModal, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { respond } from './assistant-brain.js';
import { dateVn, hubApi, loadFaq, loadAssistant, loadProcedures } from './data.js';
import { keep, loadRequests, refresh } from './requests.js';
import { getSession } from './session.js';
import { CRISIS, buildIndex, fold, search } from './knowledge.js';

const GROUPS = [
    ['Điểm của em', ['CPA của em bao nhiêu?', 'Em nên học lại môn nào?', 'Nếu kỳ này toàn A thì CPA bao nhiêu?', 'Quá trình 8, giữa kỳ 7 thì thi bao nhiêu để được B+?']],
    ['Lịch và thi', ['Hôm nay em học gì?', 'Em sắp thi môn gì?', 'Em còn được vắng mấy tiết?']],
    ['Quy định, thủ tục', ['Khi nào bị cảnh báo học tập?', 'Em bị ốm không đi thi được', 'Bảo lưu cần giấy tờ gì?', 'Sinh viên sư phạm được hỗ trợ bao nhiêu tiền?']],
];
const ROUTE = { warnings: 'Xem cảnh báo của mình', grades: 'Mở bảng điểm', simulator: 'Tính điểm dự kiến', targets: 'Tính điểm thi cần đạt', planner: 'Xếp tín chỉ', procedures: 'Xem thủ tục', drl: 'Mở phiếu rèn luyện', study: 'Ghi buổi vắng', timetable: 'Mở thời khóa biểu', settings: 'Mở cài đặt' };
const STORE = 'ued_chat_v1';
const KEEP = 40;
const load = () => { try { const l = JSON.parse(localStorage.getItem(STORE)); return Array.isArray(l) ? l : []; } catch { return []; } };
// Tin nhắn về khủng hoảng tâm lý không bao giờ được lưu lại trên máy.
const save = (chat) => { try { localStorage.setItem(STORE, JSON.stringify(chat.filter((m) => !m.secret && !m.wait).slice(-KEEP))); } catch { /* Máy hết chỗ hoặc chặn lưu: cuộc trò chuyện chỉ mất khi đóng trang. */ } };
let context = {};

export async function renderAssistant(root, navigate, params = {}) {
    const [faq, procs, status, tickets] = await Promise.all([loadFaq(), loadProcedures(), hubApi('status').catch(() => null), loadRequests('ticket')]);
    const index = buildIndex(faq, procs);
    let chat = load();
    root.innerHTML = `
        <section class="hero-blue"><div class="hero-meta">Trợ lý sinh viên</div><h1 class="hero-title">Hỏi về điểm, lịch, quy định</h1></section>
        <div class="grid assistant-grid">
            <section class="card chat-card"><div class="row-between chat-top" id="chatTop"><span class="small muted">Cuộc trò chuyện chỉ lưu trên máy này</span><button class="btn btn-sm btn-ghost" id="clearChat">${icon('trash-2')} Xóa</button></div>
                <div id="log" class="chat-log" role="log" aria-live="polite"></div>
                <div id="starters" class="chat-starters">${GROUPS.map(([t, l]) => `<div><p class="small fw-800">${t}</p><div class="row" style="gap:8px;">${l.map((s) => `<button class="chip" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`).join('')}</div>
                <form id="ask" class="chat-form"><input class="input" id="msg" maxlength="500" autocomplete="off" placeholder="Nhập câu hỏi" aria-label="Câu hỏi" enterkeyhint="send"><button class="btn btn-primary btn-icon" aria-label="Gửi">${icon('send')}</button></form></section>
            <aside class="stack"><section class="card"><div class="card-title"><span>Hỏi thẳng phòng ban</span></div>
                <p class="small muted" style="margin:0 0 10px;">Cán bộ trả lời ngay trong ứng dụng. Bạn có thể ẩn tên.</p>
                <button class="btn btn-soft" id="newTicket">${icon('mail-question')} Gửi câu hỏi</button>
                <div id="tickets"></div></section>
                <section class="card small muted">Quy định lấy từ văn bản và trang của Trường, kiểm tra ngày ${dateVn(faq.checkedAt)}. Điểm và lịch của bạn được đọc ngay trên máy, không gửi đi.</section></aside>
        </div>`;
    const log = root.querySelector('#log');
    const bubble = (m, i) => `<div class="msg ${m.me ? 'me' : ''}"><div class="msg-body">${esc(m.text)}</div>
        ${m.source ? `<div class="xs muted">Nguồn: ${/^https:/.test(m.url || '') ? `<a target="_blank" rel="noopener" href="${esc(m.url)}">${esc(m.source)}</a>` : esc(m.source)}</div>` : ''}
        ${m.actions?.length ? `<div class="row" style="gap:6px;">${m.actions.map((a, k) => `<button class="btn btn-sm btn-soft" data-act="${i}:${k}">${esc(a.label)}</button>`).join('')}</div>` : ''}
        ${m.about && i === chat.length - 1 ? `<div class="row chat-vote"><span class="xs muted">Câu trả lời đúng ý bạn chứ?</span><button class="btn btn-sm btn-ghost" data-vote="yes">Đúng</button><button class="btn btn-sm btn-ghost" data-vote="no">Chưa đúng</button></div>` : ''}</div>`;
    const draw = () => {
        log.innerHTML = (chat.length ? chat : [{ text: 'Chào bạn. Mình tính được điểm, xem lịch học, lịch thi trên máy của bạn và trả lời theo quy định của Trường. Câu nào mình không chắc, bạn gửi thẳng cho phòng phụ trách nhé.' }]).map(bubble).join('');
        root.querySelector('#starters').hidden = chat.length > 0;
        root.querySelector('#chatTop').hidden = !chat.length;
        log.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => { const [i, k] = b.dataset.act.split(':'); run(chat[i].actions[k]); }; });
        log.querySelectorAll('[data-vote]').forEach((b) => { b.onclick = () => vote(b.dataset.vote === 'yes'); });
        // Câu trả lời dài thì cuộn tới đầu câu, không nhảy xuống cuối.
        const last = log.lastElementChild;
        const top = last && !last.classList.contains('me') ? last.previousElementSibling || last : last;
        if (chat.length) log.scrollTop = top.offsetTop - log.offsetTop;
        if (chat.length && getComputedStyle(log).maxHeight === 'none') top.scrollIntoView({ block: 'start' });
    };
    const say = (m) => { chat.push(m); save(chat); draw(); };
    const ticket = (q) => ({ type: 'ticket', label: 'Gửi câu hỏi cho phòng', q });
    const ai = (q) => (status?.ai ? [{ type: 'ai', label: 'Hỏi trợ lý AI', q }] : []);
    const titleOf = (h) => h.ref.question || h.ref.title;
    const pick = (h) => ({ type: 'hit', label: titleOf(h), kind: h.kind, id: h.ref.id });

    function run(a) {
        if (a.type === 'route') navigate(a.route, a.params);
        else if (a.type === 'ask') answer(a.q);
        else if (a.type === 'ticket') ticketForm(a.q);
        else if (a.type === 'ai') askAi(a.q);
        else if (a.type === 'tel') location.href = `tel:${a.tel}`;
        else if (a.type === 'hit') {
            const ref = (a.kind === 'faq' ? faq.entries : procs.procedures).find((x) => x.id === a.id);
            if (!ref) return;
            say({ me: true, text: a.label });
            fromHit({ kind: a.kind, ref }, a.label, []);
        }
    }
    async function askAi(question) {
        const wait = { text: 'Đang hỏi trợ lý AI…', wait: true };
        say(wait);
        try {
            const { answer: text } = await hubApi('ask', { method: 'POST', body: { question } });
            Object.assign(wait, { text, wait: false, source: 'Trợ lý AI đọc từ tài liệu của Trường, có thể sai. Hãy kiểm tra lại với phòng phụ trách', actions: [ticket(question)] });
        } catch (e) { Object.assign(wait, { text: e.message, wait: false, actions: [ticket(question)] }); }
        save(chat);
        if (log.isConnected) draw();
    }
    function fromHit(hit, question, rest) {
        const about = { q: question, id: hit.ref.id };
        if (hit.kind === 'faq') {
            const x = hit.ref;
            say({ text: x.answer, source: x.source, url: x.url, about, actions: [...(x.route ? [{ type: 'route', label: ROUTE[x.route], route: x.route === 'drl' ? 'conduct' : x.route, params: x.route === 'study' ? { tab: 'attendance' } : {} }] : []), ...rest.map(pick)] });
        } else {
            const p = hit.ref;
            say({ text: `${p.title}\nNơi nhận: ${p.office}\nThời gian: ${p.time}\n\n${p.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`, source: `Trang thủ tục của Trường, xem ngày ${dateVn(procs.checkedAt)}`, url: p.source, about, actions: [{ type: 'route', label: p.forms.length ? 'Xem chi tiết và tải mẫu đơn' : 'Xem chi tiết', route: 'procedures', params: { id: p.id } }, ...rest.map(pick)] });
        }
    }
    function vote(good) {
        const m = chat[chat.length - 1];
        const { q, id } = m.about;
        delete m.about;
        if (good) { save(chat); draw(); toast('Cảm ơn bạn.', 'success'); return; }
        const other = search(index, q, 5).filter((h) => h.ref.id !== id).slice(0, 3);
        say({ text: other.length ? 'Bạn xem có đúng một trong các mục này không, hoặc gửi câu hỏi để cán bộ trả lời.' : 'Vậy bạn gửi câu hỏi để cán bộ trả lời nhé.', actions: [...other.map(pick), ...ai(q), ticket(q)] });
    }
    async function answer(question) {
        if (CRISIS.test(fold(question))) {
            say({ me: true, text: question, secret: true });
            say({ secret: true, text: 'Cảm ơn bạn đã nói ra. Bạn không phải chịu đựng chuyện này một mình.\n\nNếu bạn đang gặp nguy hiểm, hãy gọi 115 hoặc nhờ người đang ở gần bạn nhất ngay bây giờ. Nếu có thể, gọi cho một người bạn tin và nói với họ đúng điều bạn vừa viết.\n\nTrường có chuyên viên tham vấn tâm lý cho sinh viên.', actions: [{ type: 'tel', label: 'Gọi 115', tel: '115' }, { type: 'route', label: 'Gặp chuyên viên tham vấn', route: 'procedures', params: { id: 'tham-van' } }] });
            return;
        }
        say({ me: true, text: question });
        const mine = respond(question, await loadAssistant(), context);
        if (mine) {
            context = mine.ctx || {};
            say({ text: mine.text, source: mine.source, actions: mine.actions });
            return;
        }
        context = {};
        const hits = search(index, question, 4);
        if (!hits.length) { say({ text: 'Mình chưa có câu trả lời sẵn cho câu này. Bạn thử gõ cụ thể hơn, hoặc gửi cho phòng phụ trách.', actions: [{ type: 'ask', label: 'Xem mình hỏi được gì', q: 'Bạn làm được gì?' }, ...ai(question), ticket(question)] }); return; }
        if (hits[0].score < 0.5) {
            say({ text: 'Có phải bạn muốn hỏi về một trong các mục này?', actions: [...hits.slice(0, 3).map(pick), ...ai(question), ticket(question)] });
            return;
        }
        fromHit(hits[0], question, hits.slice(1, 3).filter((h) => h.score > 0.7));
    }
    function ticketForm(q = '') {
        getProfile().then((p) => openModal({
            title: 'Gửi câu hỏi cho phòng ban',
            html: `<form id="tk" class="stack"><div class="field"><label>Nơi nhận</label><select class="select" name="office">${Object.entries(status?.offices || { khac: 'Nơi khác' }).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></div>
                <div class="field"><label>Câu hỏi</label><textarea class="textarea" name="question" rows="5" required minlength="10" maxlength="1500">${esc(q)}</textarea></div>
                <label class="row" style="gap:8px;"><input type="checkbox" name="anonymous" ${getSession()?.account.role === 'student' ? '' : 'checked'}> Ẩn họ tên và mã sinh viên</label>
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
    /** Mỗi câu hỏi là một mạch: hỏi, trả lời, hỏi tiếp. */
    function drawTickets() {
        const box = root.querySelector('#tickets');
        if (!box) return;
        const when = (t) => dateVn(t.at);
        box.innerHTML = tickets.map((t, i) => {
            const doc = t.result || {};
            const line = (x) => `<p class="small ticket-line ${x.role === 'student' ? 'me' : ''}">${esc(x.text)}<br><span class="muted">${x.role === 'student' ? 'Bạn hỏi tiếp' : esc(x.by)}, ${when(x)}</span></p>`;
            const office = status?.offices?.[doc.office];
            return `<details class="file-row" style="margin-top:10px;" ${i < 2 ? 'open' : ''}><summary><strong class="small">${esc(t.question.slice(0, 90))}${t.question.length > 90 ? '…' : ''}</strong> <span class="badge badge-${t.answer ? 'green' : 'orange'}">${t.answer ? 'Đã trả lời' : 'Đang chờ'}</span></summary>
                ${office ? `<p class="xs muted" style="margin:4px 0 0;">${doc.moves?.length ? 'Đã chuyển tới' : 'Nơi nhận:'} ${esc(office)}</p>` : ''}
                ${(doc.turns || []).map(line).join('')}${t.answer ? line({ role: 'staff', ...t.answer }) : ''}
                ${t.answer ? `<form class="chat-form" data-more="${i}"><textarea class="textarea" name="text" rows="2" required maxlength="1500" placeholder="Chưa rõ thì hỏi tiếp tại đây" aria-label="Hỏi tiếp"></textarea><button class="btn btn-sm btn-soft">Hỏi tiếp</button></form>`
        : `<div class="row-between"><span class="small muted">Gửi ngày ${dateVn(t.createdAt)}, chưa có trả lời</span><button class="btn btn-sm btn-outline" data-poll="${i}">Kiểm tra</button></div>`}</details>`;
        }).join('');
        box.querySelectorAll('[data-poll]').forEach((b) => {
            b.onclick = async () => {
                b.disabled = true;
                try {
                    const i = b.dataset.poll;
                    tickets[i] = await refresh(tickets[i]);
                    if (!tickets[i].answer) toast('Phòng chưa trả lời.', 'warning');
                    drawTickets();
                } catch (e) { toast(e.message, 'error'); b.disabled = false; }
            };
        });
        box.querySelectorAll('[data-more]').forEach((f) => {
            f.onsubmit = async (e) => {
                e.preventDefault();
                const i = f.dataset.more;
                const btn = f.querySelector('button');
                btn.disabled = true;
                try {
                    tickets[i] = await keep(tickets[i], await hubApi(`tickets/${tickets[i].id}`, { method: 'POST', key: tickets[i].ownerKey, body: { text: new FormData(f).get('text') } }));
                    toast('Đã gửi câu hỏi tiếp.', 'success');
                    drawTickets();
                } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
            };
        });
    }
    drawTickets();
    // Câu hỏi gửi khi chưa đăng nhập không nằm trong tài khoản, nên hỏi lại từng câu còn chờ.
    if (!getSession()) {
        Promise.all(tickets.map(async (t, i) => {
            if (t.answer || i >= 5) return false;
            try { tickets[i] = await refresh(t); return Boolean(tickets[i].answer); } catch { return false; }
        })).then((got) => { if (got.some(Boolean)) drawTickets(); });
    }
    root.querySelector('#clearChat').onclick = () => { chat = []; context = {}; localStorage.removeItem(STORE); draw(); toast('Đã xóa cuộc trò chuyện.', 'success'); };
    const input = root.querySelector('#msg');
    root.querySelector('#ask').onsubmit = (e) => { e.preventDefault(); const q = input.value.trim(); if (q) { input.value = ''; answer(q); } };
    root.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => answer(b.dataset.q); });
    renderIcons(root);
    draw();
    if (params.q) answer(params.q);
}
