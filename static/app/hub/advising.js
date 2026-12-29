/** Công cụ tư vấn: mẫu tin nhắn, nhắn nhiều người, việc cần làm, giờ tiếp sinh viên, in biên bản. */
import { formatVnNumber } from '../calc-engine.js';
import { closeModal, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { hubApi, printPaper } from './data.js';
import { empty, LEVELS, whenVn } from './portal-ui.js';

const TEMPLATES = {
    'Mời gặp tư vấn': ['hoc-tap', 'Chào {ten},\nThầy/cô xem kết quả học tập gần đây và muốn trao đổi với em về kế hoạch học kỳ này. Em xem giờ tiếp sinh viên ở mục Giảng viên đồng hành và chọn một giờ phù hợp nhé.'],
    'Nhắc học lại môn chưa đạt': ['hoc-tap', 'Chào {ten},\nEm còn học phần chưa đạt. Em xem lịch mở lớp trên QLHT, dự kiến môn sẽ học lại rồi nhắn cho thầy/cô để cùng xếp lịch.'],
    'Hỏi thăm khi điểm giảm': ['tam-ly', 'Chào {ten},\nThầy/cô thấy kết quả học tập của em thay đổi so với trước. Em có đang gặp khó khăn gì không? Em có thể nhắn riêng ở đây, các bạn khác không thấy.'],
    'Nhắc việc học phí': ['tai-chinh', 'Chào {ten},\nEm kiểm tra lại học phí học kỳ này trên cổng của Trường. Nếu gia đình đang khó khăn, em nhắn để thầy/cô hướng dẫn nơi hỏi về miễn giảm và hỗ trợ.'],
};
const today = () => new Date().toLocaleDateString('sv-SE');
const day = (iso) => iso.split('-').reverse().join('/');

export const templateField = () => `<div class="field"><label for="tpl">Mẫu có sẵn</label><select class="select" id="tpl"><option value="">Tự viết</option>${Object.keys(TEMPLATES).map((t) => `<option>${t}</option>`).join('')}</select></div>`;

/** Chọn mẫu thì điền chủ đề và nội dung. who trả sinh viên đang chọn, để trống khi nhắn nhiều người. */
export function wireTemplates(m, who) {
    m.querySelector('#tpl').onchange = (e) => {
        const [topic, text] = TEMPLATES[e.target.value] || [];
        if (!text) return;
        const name = who?.()?.name;
        m.querySelector('[name=topic]').value = topic;
        m.querySelector('[name=text]').value = name ? text.replace('{ten}', name) : text;
    };
}

export function bulkForm(students, topics, done) {
    if (students.length > 100) toast('Mỗi lần nhắn tối đa 100 người. Đang lấy 100 người đầu.', 'warning', 6000);
    const list = students.slice(0, 100);
    openModal({ title: `Nhắn ${list.length} sinh viên`, html: `<form class="stack"><p class="small muted" style="margin:0;">${esc(list.slice(0, 8).map((s) => s.name).join(', '))}${list.length > 8 ? ` và ${list.length - 8} người khác` : ''}. Mỗi người nhận một cuộc trao đổi riêng, không thấy tên nhau.</p>
        ${templateField()}<div class="field"><label for="bt">Chủ đề</label><select class="select" id="bt" name="topic">${Object.entries(topics).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
        <div class="field"><label for="bx">Nội dung. Chữ {ten} được thay bằng họ tên từng người</label><textarea class="textarea" id="bx" name="text" rows="6" required maxlength="2800"></textarea></div><button class="btn btn-primary">Gửi cho ${list.length} người</button></form>`,
    onMount(m) {
        wireTemplates(m);
        m.querySelector('form').onsubmit = async (e) => {
            e.preventDefault();
            const btn = e.target.querySelector('.btn-primary');
            btn.disabled = true;
            try {
                const r = await hubApi('cases/bulk', { method: 'POST', body: { ...Object.fromEntries(new FormData(e.target)), studentIds: list.map((s) => s.id) } });
                closeModal();
                toast(`Đã gửi cho ${r.sent} sinh viên.${r.skipped.length ? ` ${r.skipped.length} người không còn trong lớp bạn phụ trách.` : ''}`, 'success');
                done();
            } catch (ex) { toast(ex.message, 'error'); btn.disabled = false; }
        };
    } });
}

/** Việc cần làm trong một cuộc tư vấn. Giảng viên thêm và xóa, cả hai bên đánh dấu xong. */
export function planBlock(c, lecturer) {
    const plan = c.plan || [];
    const open = c.status === 'open';
    if (!plan.length && !(lecturer && open)) return '';
    return `<section class="pt-plan"><strong>Việc cần làm${plan.length ? `, xong ${plan.filter((p) => p.done).length} trên ${plan.length}` : ''}</strong>
        ${plan.map((p) => `<div class="pt-task"><label><input type="checkbox" data-task="${p.id}" data-case="${c.id}" ${p.done ? 'checked' : ''} ${open ? '' : 'disabled'}><span>${p.done ? `<s>${esc(p.text)}</s>` : esc(p.text)}<br><span class="xs muted">${p.done ? `${esc(p.doneBy)} đánh dấu xong ${whenVn(p.doneAt)}` : p.due ? `Hạn ${day(p.due)}` : 'Không có hạn'}</span></span></label>${!p.done && p.due && p.due < today() ? '<span class="badge badge-red">Quá hạn</span>' : ''}${lecturer && open ? `<button class="btn btn-sm btn-outline btn-icon" data-drop="${p.id}" data-case="${c.id}" aria-label="Xóa việc">${icon('x')}</button>` : ''}</div>`).join('')}
        ${lecturer && open ? `<form class="pt-filters" data-plan="${c.id}" style="margin:8px 0 0;"><input class="input" name="text" required maxlength="200" placeholder="Ví dụ: đăng ký học lại Giải tích 1" aria-label="Việc cần làm"><input class="input" type="date" name="due" min="${today()}" aria-label="Hạn"><button class="btn btn-soft">Thêm việc</button></form>` : ''}</section>`;
}

export function wirePlan(root, reload) {
    const send = async (id, body) => { try { await hubApi(`cases/${id}/plan`, { method: 'POST', body }); reload(id); } catch (e) { toast(e.message, 'error'); reload(id); } };
    root.querySelectorAll('[data-task]').forEach((b) => { b.onchange = () => send(b.dataset.case, { item: b.dataset.task, done: b.checked }); });
    root.querySelectorAll('[data-drop]').forEach((b) => { b.onclick = () => send(b.dataset.case, { item: b.dataset.drop, remove: true }); });
    root.querySelectorAll('[data-plan]').forEach((f) => { f.onsubmit = (e) => { e.preventDefault(); send(f.dataset.plan, Object.fromEntries(new FormData(f))); }; });
}

export const lateTasks = (cases) => cases.filter((c) => c.status === 'open').flatMap((c) => (c.plan || []).filter((p) => !p.done && p.due && p.due < today()).map((p) => ({ ...p, caseId: c.id, name: c.studentName }))).sort((a, b) => a.due.localeCompare(b.due));

export async function slotsTab(body, go) {
    body.innerHTML = '<div class="card" role="status">Đang tải…</div>';
    let slots;
    try { ({ slots } = await hubApi('slots')); } catch (e) { body.innerHTML = `<div class="card error-strip">${esc(e.message)}</div>`; return; }
    const days = Object.entries(Object.groupBy ? Object.groupBy(slots, (s) => s.at.slice(0, 10)) : slots.reduce((o, s) => { (o[s.at.slice(0, 10)] ||= []).push(s); return o; }, {}));
    const name = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
    body.innerHTML = `<div class="pt-split"><section class="card">${days.map(([d, list]) => `<div class="pt-day"><strong>${name(d)}</strong><span class="small muted">${list.filter((s) => s.caseId).length} trên ${list.length} giờ đã có người đặt</span>${list.map((s) => `<div class="pt-row"><span><strong class="tabular">${s.at.slice(11)}</strong> <span class="small muted">${s.minutes} phút, ${esc(s.place)}</span></span>${s.caseId ? `<button class="btn btn-sm btn-soft" data-case="${s.caseId}">${esc(s.studentName)}</button>` : `<button class="btn btn-sm btn-outline" data-del="${s.id}" aria-label="Xóa giờ ${s.at.slice(11)}">Còn trống, xóa</button>`}</div>`).join('')}</div>`).join('') || empty('Chưa mở giờ nào', 'Mở một buổi, sinh viên trong lớp tự chọn giờ còn trống.')}</section>
        <form class="card stack" id="open"><strong>Mở giờ tiếp</strong><div class="field"><label for="od">Ngày</label><input class="input" type="date" id="od" name="date" required min="${today()}"></div>
            <div class="form-grid"><div class="field"><label for="of">Từ</label><input class="input" type="time" id="of" name="from" required value="08:00"></div><div class="field"><label for="ot">Đến</label><input class="input" type="time" id="ot" name="to" required value="10:00"></div></div>
            <div class="field"><label for="om">Mỗi lượt</label><select class="select" id="om" name="minutes">${[15, 20, 30, 45, 60].map((n) => `<option value="${n}" ${n === 20 ? 'selected' : ''}>${n} phút</option>`).join('')}</select></div>
            <div class="field"><label for="op">Địa điểm</label><input class="input" id="op" name="place" required maxlength="120" placeholder="Ví dụ A5-201"></div><button class="btn btn-primary">Mở giờ</button><p class="small muted" style="margin:0;">Giờ trùng với lịch hẹn đã có sẽ được bỏ qua.</p></form></div>`;
    renderIcons(body);
    body.querySelector('#open').onsubmit = async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target));
        try { const r = await hubApi('slots', { method: 'POST', body: { ...f, minutes: Number(f.minutes) } }); toast(`Đã mở ${r.made} giờ.${r.skipped ? ` Bỏ qua ${r.skipped} giờ trùng lịch.` : ''}`, 'success'); go('slots'); } catch (ex) { toast(ex.message, 'error'); }
    };
    body.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { try { await hubApi(`slots/${b.dataset.del}`, { method: 'DELETE' }); toast('Đã xóa giờ này.', 'success'); } catch (ex) { toast(ex.message, 'error'); } go('slots'); }; });
    body.querySelectorAll('[data-case]').forEach((b) => { b.onclick = () => go('cases', { id: b.dataset.case }); });
}

/** Biên bản một cuộc tư vấn. Ghi chú riêng không in ra. */
export function printCase(c, topic, s, lecturer) {
    const messages = c.messages.filter((m) => !m.private);
    const met = c.meeting && ['done', 'accepted', 'proposed'].includes(c.meeting.state) ? `${c.meeting.state === 'done' ? 'Đã gặp' : 'Lịch hẹn'} ${whenVn(c.meeting.at)} tại ${c.meeting.place}` : 'Trao đổi qua Student Hub';
    printPaper(`<h2 style="text-align:center;margin:0 0 12pt;">BIÊN BẢN TƯ VẤN HỌC TẬP</h2>
        <p>Sinh viên: <b>${esc(c.studentName)}</b>, mã ${esc(c.studentId)}, lớp ${esc(c.className)}</p><p>Giảng viên: <b>${esc(lecturer)}</b></p><p>Chủ đề: ${esc(topic)}. ${esc(met)}.</p>
        ${s ? `<p>Kết quả tại lần nhập dữ liệu gần nhất: mức ${LEVELS[s.level][0].toLowerCase()}, tích lũy ${s.cpa === null ? 'chưa có' : formatVnNumber(s.cpa)}, ${s.credits} tín chỉ đạt, ${s.debt} tín chỉ nợ.</p>` : ''}
        <h3>Nội dung trao đổi</h3>${messages.map((m) => `<p><b>${esc(m.by)}</b>, ${whenVn(m.at)}<br>${esc(m.text).replace(/\n/g, '<br>')}</p>`).join('')}
        ${c.plan?.length ? `<h3>Việc cần làm</h3><table><thead><tr><th>Việc</th><th>Hạn</th><th>Kết quả</th></tr></thead><tbody>${c.plan.map((p) => `<tr><td>${esc(p.text)}</td><td>${p.due ? day(p.due) : ''}</td><td>${p.done ? 'Đã xong' : 'Chưa xong'}</td></tr>`).join('')}</tbody></table>` : ''}
        <div class="signatures"><p><b>Sinh viên</b><br>(Ký, ghi rõ họ tên)</p><p><b>Giảng viên</b><br>(Ký, ghi rõ họ tên)</p></div>`, `Biên bản tư vấn ${c.studentId}`);
}
