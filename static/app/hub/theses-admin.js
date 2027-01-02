/** Giảng viên: đề tài sinh viên gửi tới và thông tin của mình trong danh bạ. */
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { downloadCsv } from './conduct.js';
import { dateVn, hubApi } from './data.js';
import { contactRow, fullName, places } from './lecturers.js';
import { empty, whenVn } from './portal-ui.js';
import { KIND_NAME, STATUS, isOpen, talk } from './thesis-send.js';

const GROUPS = [['sent', 'Chờ thầy cô trả lời'], ['accepted', 'Đang hướng dẫn'], ['changes', 'Chờ sinh viên sửa'], ['end', 'Đã kết thúc']];
const PHRASES = ['Thu hẹp phạm vi đề tài.', 'Nêu rõ câu hỏi nghiên cứu.', 'Bổ sung tài liệu tham khảo 5 năm gần đây.', 'Gửi thầy cô đề cương chi tiết.', 'Hẹn gặp để trao đổi trực tiếp.'];

export async function thesesTab(body, go, params = {}) {
    const [{ theses }, { mentor }] = await Promise.all([hubApi('theses'), hubApi('mentors/me')]);
    const one = theses.find((t) => t.id === params.id);
    if (one) return detail(body, go, one);
    const row = (t) => `<button class="pt-row" data-th="${esc(t.id)}"><span class="lc-row"><strong>${esc(t.title)}</strong><br><span class="small muted">${esc([t.studentName, t.className, KIND_NAME[t.kind]].filter(Boolean).join(', '))}. ${whenVn(t.updatedAt)}</span>${t.status === 'accepted' ? `<span class="progress-track" style="margin-top:6px;"><span class="progress-fill" style="display:block;width:${t.progress}%"></span></span><span class="small">Tiến độ sinh viên báo: ${t.progress}%</span>` : ''}</span><span class="badge badge-${STATUS[t.status][2]}">${STATUS[t.status][1]}</span></button>`;
    const parts = GROUPS.map(([k, name]) => [name, theses.filter((t) => (k === 'end' ? !isOpen(t) : t.status === k))]).filter(([, list]) => list.length);
    body.innerHTML = `<section class="card stack" style="margin-bottom:14px;"><div class="row-between"><div><strong>${esc(fullName(mentor))}</strong><br><span class="small muted">${esc(mentor.unit || 'Chưa ghi khoa')}</span></div><button class="btn ${mentor.filled ? 'btn-outline' : 'btn-primary'} btn-sm" id="thMe">${icon('pencil')} ${mentor.filled ? 'Sửa thông tin' : 'Điền thông tin'}</button></div>
        ${mentor.filled ? `${contactRow(mentor).replace(/<button.*?<\/button>/, '')}${mentor.topics.length ? `<div class="lc-tags">${mentor.topics.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : ''}<div><span class="badge badge-${places(mentor)[1]}">${places(mentor)[0]}</span></div>` : '<p class="small" style="margin:0;">Sinh viên tìm thầy cô theo hướng nghiên cứu. Điền email, số điện thoại và các hướng nhận hướng dẫn để sinh viên liên hệ đúng người.</p>'}</section>
        ${parts.map(([name, list]) => `<section class="card" style="margin-bottom:14px;"><div class="card-title"><span>${name} (${list.length})</span></div>${list.map(row).join('')}</section>`).join('') || `<section class="card">${empty('Chưa có đề tài nào', 'Sinh viên gửi đề tài thì hiện ở đây và trong Thông báo.')}</section>`}
        ${theses.length ? `<button class="btn btn-soft" id="thCsv">${icon('download')} Tải danh sách</button>` : ''}`;
    body.querySelector('#thMe').onclick = () => profile(mentor, () => go('theses'));
    body.querySelectorAll('[data-th]').forEach((b) => { b.onclick = () => go('theses', { id: b.dataset.th }); });
    body.querySelector('#thCsv')?.addEventListener('click', () => downloadCsv('de-tai-huong-dan.csv', [['Mã sinh viên', 'Họ tên', 'Lớp', 'Loại', 'Tên đề tài', 'Tình trạng', 'Tiến độ (%)', 'Hạn nộp', 'Cập nhật'], ...theses.map((t) => [t.studentId, t.studentName, t.className, KIND_NAME[t.kind], t.title, STATUS[t.status][1], t.progress, dateVn(t.due), whenVn(t.updatedAt)])]));
    renderIcons(body);
    return undefined;
}

function detail(body, go, t) {
    const moves = { sent: [['accepted', 'Nhận hướng dẫn', 'btn-primary', 'check'], ['changes', 'Đề nghị sửa', 'btn-soft', 'pencil'], ['declined', 'Không nhận', 'btn-outline', 'x']], changes: [['accepted', 'Nhận hướng dẫn', 'btn-primary', 'check'], ['declined', 'Không nhận', 'btn-outline', 'x']], accepted: [['done', 'Đã hoàn thành', 'btn-soft', 'check'], ['declined', 'Dừng hướng dẫn', 'btn-outline', 'x']] }[t.status];
    body.innerHTML = `<button class="btn btn-outline btn-sm" id="tdList" style="margin-bottom:12px;">${icon('arrow-left')} Các đề tài</button>
        <section class="card stack"><div class="row-between" style="align-items:flex-start;"><div><h2 class="lc-title">${esc(t.title)}</h2><span class="small muted">${esc([KIND_NAME[t.kind], t.due && `hạn nộp ${dateVn(t.due)}`].filter(Boolean).join(', '))}</span></div><span class="badge badge-${STATUS[t.status][2]}">${STATUS[t.status][1]}</span></div>
        <p style="margin:0;"><strong>${esc(t.studentName)}</strong>, <span class="tabular">${esc(t.studentId)}</span>${t.className ? `, lớp ${esc(t.className)}` : ''}${t.faculty ? `, ${esc(t.faculty)}` : ''}</p>
        ${t.status === 'accepted' ? `<div><span class="progress-track"><span class="progress-fill" style="display:block;width:${t.progress}%"></span></span><span class="small muted">Tiến độ sinh viên báo: ${t.progress}%</span></div>` : ''}${talk(t, 'lecturer')}
        ${moves ? `<form class="stack" id="tdForm"><div class="field"><label>Lời nhắn cho sinh viên</label><textarea class="textarea" name="text" rows="4" maxlength="3000"></textarea></div><div class="lc-tags">${PHRASES.map((p) => `<button type="button" class="chip" data-say="${esc(p)}">${esc(p)}</button>`).join('')}</div>
            <div class="row"><button class="btn ${t.status === 'accepted' ? 'btn-primary' : 'btn-outline'}" data-to="">${icon('send')} Chỉ nhắn</button>${moves.map(([to, name, cls, ic]) => `<button class="btn ${cls}" data-to="${to}">${icon(ic)} ${name}</button>`).join('')}</div><p class="small muted" style="margin:0;">Mỗi ý góp ý ghi một dòng, sinh viên đưa được từng dòng thành việc cần làm. Chỉ hai người đọc được phần này.</p></form>` : '<p class="small muted" style="margin:0;">Đề tài đã kết thúc.</p>'}</section>`;
    body.querySelector('#tdList').onclick = () => go('theses');
    const f = body.querySelector('#tdForm');
    body.querySelectorAll('[data-say]').forEach((b) => { b.onclick = () => { f.text.value = [f.text.value.trim(), b.dataset.say].filter(Boolean).join('\n'); f.text.focus(); }; });
    f?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const to = e.submitter?.dataset.to || '';
        const text = f.text.value.trim();
        if (!text && !['accepted', 'done'].includes(to)) { toast(to ? 'Ghi lý do để sinh viên biết cần làm gì.' : 'Nhập lời nhắn.', 'warning'); f.text.focus(); return; }
        if (['declined', 'done'].includes(to) && !await confirmDialog(to === 'done' ? 'Đề tài đã hoàn thành' : t.status === 'accepted' ? 'Dừng hướng dẫn' : 'Không nhận đề tài', 'Sau bước này hai bên không nhắn thêm trong đề tài này được nữa.', 'Xác nhận', to === 'declined')) return;
        f.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        try { const r = await hubApi(`theses/${t.id}`, { method: 'POST', body: { text, ...(to ? { status: to } : {}) } }); toast(to ? STATUS[to][1] : 'Đã gửi cho sinh viên.', 'success'); detail(body, go, r); } catch (ex) { toast(ex.message, 'error'); f.querySelectorAll('button').forEach((b) => { b.disabled = false; }); }
    });
    renderIcons(body);
}

function profile(m, done) {
    openModal({
        title: 'Thông tin trong danh bạ', wide: true,
        html: `<form id="tpF" class="stack"><div class="form-grid"><div class="field"><label>Học vị</label><input class="input" name="degree" maxlength="20" list="tpD" value="${esc(m.degree)}" placeholder="TS"><datalist id="tpD"><option value="ThS"><option value="TS"><option value="PGS.TS"><option value="GS.TS"></datalist></div><div class="field"><label>Khoa</label><input class="input" name="unit" maxlength="80" value="${esc(m.unit)}" placeholder="Toán – Tin"></div>
            <div class="field"><label>Email</label><input class="input" type="email" name="email" maxlength="120" value="${esc(m.email)}"></div><div class="field"><label>Số điện thoại</label><input class="input tabular" type="tel" name="phone" maxlength="20" value="${esc(m.phone)}"></div></div>
            <p class="small muted" style="margin:0;">Mọi người đã đăng nhập đều thấy. Ô nào không muốn công khai thì để trống.</p>
            <div class="field"><label>Nơi và giờ làm việc</label><input class="input" name="office" maxlength="120" value="${esc(m.office)}" placeholder="Văn phòng khoa, chiều thứ Ba"></div>
            <div class="field"><label>Hướng nhận hướng dẫn, mỗi dòng một hướng</label><textarea class="textarea" name="topics" rows="4" maxlength="1000" placeholder="Dạy học dự án&#10;Học liệu số">${esc(m.topics.join('\n'))}</textarea></div>
            <div class="form-grid"><div class="field"><label>Nhận tối đa mấy đề tài, 0 là không giới hạn</label><input class="input tabular" type="number" name="max" min="0" max="50" value="${m.max}"></div></div>
            <label class="sv-flag"><input type="checkbox" name="open" ${m.accepting || (m.max && m.taken >= m.max) ? 'checked' : ''}><span><strong>Đang nhận đề tài mới</strong></span></label>
            <div class="field"><label>Lời nhắn cho sinh viên</label><textarea class="textarea" name="note" rows="2" maxlength="500">${esc(m.note)}</textarea></div><button class="btn btn-primary" style="align-self:flex-end;">Lưu</button></form>`,
        onMount(el) {
            el.querySelector('#tpF').onsubmit = async (e) => {
                e.preventDefault();
                const v = Object.fromEntries(new FormData(e.target));
                try {
                    await hubApi('mentors/me', { method: 'POST', body: { ...v, max: Math.round(Number(v.max) || 0), open: Boolean(v.open), topics: v.topics.split('\n').map((x) => x.trim()).filter(Boolean) } });
                    closeModal(); toast('Đã lưu.', 'success'); done();
                } catch (ex) { toast(ex.message, 'error'); }
            };
        },
    });
}
