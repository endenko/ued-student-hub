/** Sinh viên: trao đổi với giảng viên phụ trách và đọc thông báo. */
import { esc, icon, renderIcons, toast } from '../ui.js';
import { planBlock, wirePlan } from './advising.js';
import { hubApi } from './data.js';
import { empty, meetingLine, noticeLine, thread, whenVn } from './portal-ui.js';
import { getSession } from './session.js';

export async function renderSupport(root, navigate, params = {}) {
    const session = getSession();
    const hero = '<section class="hero-blue"><h1 class="hero-title">Giảng viên đồng hành</h1><p class="small" style="margin:6px 0 0;opacity:.9;">Hỏi về việc học, hẹn gặp, nhận thông báo của lớp.</p></section>';
    if (session?.account.role !== 'student') {
        root.innerHTML = `${hero}<section class="card stack"><strong>Đăng nhập để nhắn cho giảng viên phụ trách lớp</strong><p class="muted" style="margin:0;">Cần tài khoản để thầy cô biết chắc người nhắn là bạn. Các phần khác của Student Hub vẫn dùng được khi chưa đăng nhập.</p><button class="btn btn-primary" id="go" style="align-self:flex-start;">Đăng nhập</button></section>`;
        root.querySelector('#go').onclick = () => navigate('login', { role: 'student' });
        return;
    }
    const [{ cases, topics, className, lecturers }, { notices }, { slots }] = await Promise.all([hubApi('cases'), hubApi('notices'), hubApi('slots')]);
    const options = Object.entries(topics).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    const reload = (id) => navigate('support', id ? { id } : {});
    root.innerHTML = `${hero}<div class="pt-split"><div class="stack">
        ${cases.map((c) => `<details class="card pt-case" ${c.id === params.id || (c.status === 'open' && c.waiting === 'student') ? 'open' : ''}><summary><span><strong>${esc(topics[c.topic])}</strong><br><span class="small muted">${whenVn(c.updatedAt)}</span></span><span class="badge badge-${c.status === 'closed' ? 'muted' : c.waiting === 'student' ? 'orange' : 'blue'}">${c.status === 'closed' ? 'Đã xong' : c.waiting === 'student' ? 'Chờ bạn trả lời' : c.waiting === 'meeting' ? 'Đã hẹn gặp' : 'Chờ giảng viên'}</span></summary>
            ${meetingLine(c.meeting)}${c.status === 'open' && ['proposed', 'accepted'].includes(c.meeting?.state) && !c.meetingPassed ? `<div class="row">${c.meeting.state === 'proposed' ? `<button class="btn btn-sm btn-primary" data-meet="accepted" data-id="${c.id}">Em sẽ đến</button>` : ''}<button class="btn btn-sm btn-outline" data-meet="declined" data-id="${c.id}">Xin đổi giờ</button></div>` : ''}
            ${planBlock(c, false)}${thread(c.messages, 'student')}<form data-reply="${c.id}" class="chat-form"><textarea class="textarea" name="text" rows="2" required maxlength="3000" placeholder="Nhập nội dung" aria-label="Nội dung"></textarea><button class="btn btn-primary">Gửi</button></form></details>`).join('')}
        ${lecturers.length ? '' : `<section class="card stack"><strong>Lớp bạn chưa có giảng viên phụ trách trên hệ thống</strong><p class="muted" style="margin:0;">${className ? `Nhà trường chưa phân giảng viên cho lớp ${esc(className)}.` : 'Nhà trường chưa nhập lớp của bạn.'} Trong lúc chờ, bạn gửi câu hỏi cho phòng ban ở mục Trợ lý.</p><button class="btn btn-soft" id="toOffice" style="align-self:flex-start;">Hỏi phòng ban</button></section>`}
        ${slots.length ? `<form class="card stack" id="book"><strong>Đặt giờ gặp giảng viên</strong><div class="field"><label for="sl">Giờ còn trống</label><select class="select" id="sl" name="slot">${slots.map((s) => `<option value="${s.id}">${whenVn(s.at)}, ${s.minutes} phút, ${esc(s.place)}, ${esc(s.lecturer)}</option>`).join('')}</select></div><div class="field"><label for="st">Chủ đề</label><select class="select" id="st" name="topic">${options}</select></div><div class="field"><label for="sx">Bạn muốn hỏi gì, để thầy cô chuẩn bị</label><textarea class="textarea" id="sx" name="text" rows="2" required maxlength="3000"></textarea></div><button class="btn btn-primary" style="align-self:flex-start;">Đặt giờ này</button></form>` : ''}
        <form class="card stack" id="newCase" ${lecturers.length ? '' : 'hidden'}><strong>${cases.length ? 'Hỏi việc khác' : 'Gửi câu hỏi đầu tiên'}</strong><p class="small muted" style="margin:0;">Giảng viên phụ trách lớp ${esc(className)}: ${lecturers.map(esc).join(', ')}</p><div class="field"><label for="tp">Chủ đề</label><select class="select" id="tp" name="topic">${options}</select></div>
            <div class="field"><label for="tx">Nội dung</label><textarea class="textarea" id="tx" name="text" rows="4" required maxlength="3000"></textarea></div><p class="small muted" style="margin:0;">Giảng viên phụ trách lớp và quản trị Nhà trường đọc được nội dung này.</p><button class="btn btn-primary" style="align-self:flex-start;">Gửi cho giảng viên</button></form></div>
        <section class="card"><div class="card-title"><span>Thông báo</span></div>${notices.map((n) => noticeLine(n)).join('') || empty('Chưa có thông báo', 'Thông báo của lớp và của Trường sẽ hiện ở đây.')}</section></div>`;
    const send = async (path, body, done) => {
        try { const c = await hubApi(path, { method: 'POST', body }); toast(done, 'success'); reload(c.id); } catch (e) { toast(e.message, 'error'); }
    };
    root.querySelector('#toOffice')?.addEventListener('click', () => navigate('assistant'));
    root.querySelector('#newCase').onsubmit = (e) => { e.preventDefault(); send('cases', Object.fromEntries(new FormData(e.target)), 'Đã gửi cho giảng viên.'); };
    root.querySelector('#book')?.addEventListener('submit', (e) => { e.preventDefault(); const { slot, ...rest } = Object.fromEntries(new FormData(e.target)); send(`slots/${slot}/book`, rest, 'Đã đặt giờ gặp.'); });
    wirePlan(root, reload);
    root.querySelectorAll('[data-reply]').forEach((f) => { f.onsubmit = (e) => { e.preventDefault(); send(`cases/${f.dataset.reply}`, { text: new FormData(f).get('text') }, 'Đã gửi.'); }; });
    root.querySelectorAll('[data-meet]').forEach((b) => { b.onclick = () => send(`cases/${b.dataset.id}`, { meeting: b.dataset.meet }, 'Đã trả lời lịch hẹn.'); });
    renderIcons(root);
}

/** Thẻ sinh viên và dải thông báo ở trang Tổng quan. */
export async function latestNotice() {
    try { return (await hubApi('notices')).notices[0] || null; } catch { return null; }
}
