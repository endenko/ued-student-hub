/** Gửi đề tài cho thầy cô: soạn, gửi trong app hoặc qua email, xem góp ý, gửi lại, báo tiến độ. */
import { getProfile, putItem } from '../db.js';
import { confirmDialog, esc, icon, renderIcons, toast } from '../ui.js';
import { localIso, vnDate } from './agenda.js';
import { dateVn, hubApi } from './data.js';
import { copyText } from './doc-out.js';
import { contactRow, directory, fullName, places, wireContacts } from './lecturers.js';
import { mailOf } from './letters-core.js';
import { whenVn } from './portal-ui.js';
import { signedStudent } from './session.js';

export const KIND_NAME = { kltn: 'Khóa luận tốt nghiệp', nckh: 'Nghiên cứu khoa học', tieuluan: 'Tiểu luận' };
/** [chữ sinh viên thấy, chữ thầy cô thấy, màu]. */
export const STATUS = { sent: ['Chờ thầy cô trả lời', 'Chờ thầy cô trả lời', 'blue'], changes: ['Thầy cô chờ bạn sửa', 'Chờ sinh viên sửa', 'orange'], accepted: ['Thầy cô đã nhận hướng dẫn', 'Đang hướng dẫn', 'green'], declined: ['Thầy cô không nhận', 'Không nhận', 'red'], withdrawn: ['Bạn đã rút', 'Sinh viên đã rút', 'muted'], done: ['Đã hoàn thành', 'Đã hoàn thành', 'green'] };
const WHAT = { sent: 'gửi đề tài', resent: 'gửi lại bản đã sửa', changes: 'đề nghị sửa', accepted: 'nhận hướng dẫn', declined: 'không nhận', withdrawn: 'rút đề tài', done: 'xác nhận hoàn thành', progress: 'báo tiến độ', said: '' };
export const isOpen = (t) => ['sent', 'changes', 'accepted'].includes(t.status);

export const talk = (t, mine) => `<div class="pt-thread">${t.messages.map((m) => `<div class="msg ${(m.role === 'student') === (mine === 'student') ? 'me' : ''}">${m.text || m.link ? `<div class="msg-body">${esc(m.text)}${m.link ? `${m.text ? '<br>' : ''}<a href="${esc(m.link)}" target="_blank" rel="noopener noreferrer">${esc(m.link)}</a>` : ''}</div>` : ''}<span class="xs muted">${esc([m.by, WHAT[m.what]].filter(Boolean).join(' '))}${m.what === 'progress' ? ` ${m.progress}%` : ''}, ${whenVn(m.at)}</span></div>`).join('')}</div>`;

/** Câu tiến độ dựng từ mốc việc và các phần, sinh viên sửa lại trước khi gửi. */
export function progressText(t, steps) {
    const done = steps.filter((s) => s.isCompleted);
    const next = steps.find((s) => !s.isCompleted);
    const of = (k) => (t.parts || []).filter((p) => p.state === k).map((p) => p.n).join('; ');
    return [`Em đã xong ${done.length}/${steps.length} mốc${done.length ? `, gần nhất là: ${done.at(-1).title.replace(/[.\s]+$/, '')}` : ''}.`, of(3) && `Phần đã xong: ${of(3)}.`, of(2) && `Phần chờ thầy cô góp ý: ${of(2)}.`, of(1) && `Phần đang viết: ${of(1)}.`, next && `Việc tiếp theo: ${next.title.replace(/[.\s]+$/, '')}${next.dueDate ? `, dự kiến ${dateVn(next.dueDate)}` : ''}.`].filter(Boolean).join('\n');
}
export const progressOf = (steps) => (steps.length ? Math.round((steps.filter((s) => s.isCompleted).length / steps.length) * 100) : 0);

const LOG = { sent: ['Đã gửi, chờ trả lời', 'blue'], changes: ['Thầy cô yêu cầu sửa', 'orange'], accepted: ['Thầy cô đã nhận', 'green'], declined: ['Thầy cô không nhận', 'red'] };
const letter = { hello: (v) => `Kính gửi Thầy/Cô ${v.to},`, subject: (v, me) => `Xin hướng dẫn ${v.kind}${me.fullName ? `, ${me.fullName}` : ''}${me.className ? `, lớp ${me.className}` : ''}` };

/** Thầy cô nhận thì điền luôn người hướng dẫn cho đề tài trên máy. */
async function adopt(t, name) {
    if (!name || t.advisor?.includes(name)) return t;
    const next = { ...t, advisor: name };
    await putItem('theses', next);
    return next;
}

export async function sendTab(box, t, { steps, again, navigate, to, addTodos }) {
    box.innerHTML = '<div class="card" role="status">Đang mở…</div>';
    const me = signedStudent().name ? signedStudent() : null;
    let sent = [], down = '';
    if (me) try { sent = (await hubApi('theses')).theses.filter((x) => x.ref === t.thesisId); } catch (e) { down = e.message; }
    if (!box.isConnected) return;
    const live = sent.find(isOpen);
    const last = live || sent[0];
    if (last?.status === 'accepted' && !t.advisor?.includes(last.lecturer)) { await adopt(t, last.lecturer); again(); return; }
    const history = sent.filter((x) => x !== live);
    box.innerHTML = `${down ? `<div class="warn-strip" style="margin-bottom:12px;">${icon('info')}<span>Chưa xem được đề tài đã gửi trong app: ${esc(down)}</span></div>` : ''}<div id="tsLive"></div><div id="tsNew"></div>
        ${history.length ? `<section class="card" style="margin-top:14px;"><div class="card-title"><span>Các lượt trước</span></div>${history.map((x) => `<details class="pt-case"><summary><span><strong>${esc(x.lecturer)}</strong><br><span class="small muted">${whenVn(x.updatedAt)}</span></span><span class="badge badge-${STATUS[x.status][2]}">${STATUS[x.status][0]}</span></summary>${talk(x, 'student')}</details>`).join('')}</section>` : ''}`;
    if (live) showLive(box.querySelector('#tsLive'), t, live, { steps, again, addTodos });
    else await compose(box.querySelector('#tsNew'), t, { me, again, navigate, to, steps });
    renderIcons(box);
}

function showLive(box, t, x, { steps, again, addTodos }) {
    const asked = [...x.messages].reverse().find((m) => m.what === 'changes');
    const act = x.status === 'changes' ? `<form class="stack" id="tsFix"><div class="field"><label>Tên đề tài sau khi sửa</label><textarea class="textarea" name="title" rows="2" required maxlength="300">${esc(t.title)}</textarea></div><div class="field"><label>Đã sửa những gì</label><textarea class="textarea" name="text" rows="4" required minlength="20" maxlength="5000"></textarea></div><div class="field"><label>Liên kết bản mới, nếu có</label><input class="input" type="url" name="link" maxlength="500" placeholder="https://drive.google.com/..."></div><div class="row"><button class="btn btn-primary">${icon('send')} Gửi lại</button><button type="button" class="btn btn-soft" id="tsTodo">${icon('list-checks')} Đưa góp ý vào Mốc việc</button></div></form>`
        : `<form class="stack" id="tsSay"><div class="field"><label>${x.status === 'accepted' ? 'Báo tiến độ hoặc hỏi thầy cô' : 'Nhắn thêm'}</label><textarea class="textarea" name="text" rows="4" required maxlength="3000"></textarea></div><div class="field"><label>Liên kết, nếu có</label><input class="input" type="url" name="link" maxlength="500" placeholder="https://drive.google.com/..."></div>${x.status === 'accepted' ? `<label class="chip" style="align-self:flex-start;"><input type="checkbox" name="with"> Kèm tiến độ <input class="input tabular lc-pct" type="number" name="progress" min="0" max="100" value="${Math.max(x.progress, progressOf(steps))}" aria-label="Phần trăm đã xong"> %</label>` : ''}<div class="row"><button class="btn btn-primary">${icon('send')} Gửi</button>${x.status === 'accepted' ? `<button type="button" class="btn btn-soft" id="tsFill">${icon('sparkles')} Viết từ Mốc việc</button>` : ''}</div></form>`;
    box.innerHTML = `<section class="card stack"><div class="row-between"><div><strong>${esc(x.lecturer)}</strong><br><span class="small muted">Gửi lúc ${whenVn(x.createdAt)}</span></div><span class="badge badge-${STATUS[x.status][2]}">${STATUS[x.status][0]}</span></div>
        ${x.status === 'accepted' ? `<div><span class="progress-track"><span class="progress-fill" style="display:block;width:${x.progress}%"></span></span><span class="small muted">Tiến độ bạn báo gần nhất: ${x.progress}%</span></div>` : ''}<div id="tsWays"></div>${talk(x, 'student')}${act}
        ${x.status === 'accepted' ? '' : '<button class="btn btn-outline btn-sm" id="tsBack" style="align-self:flex-start;">Rút lại để gửi thầy cô khác</button>'}<p class="small muted" style="margin:0;">Chỉ bạn và ${esc(x.lecturer)} đọc được phần này.</p></section>`;
    directory().then(({ rows }) => { const who = rows.find((r) => r.id === x.lecturerId); const ways = box.querySelector('#tsWays'); if (who && ways && (who.phone || who.email)) { ways.innerHTML = contactRow(who); renderIcons(ways); wireContacts(ways); } });
    const post = async (body, done, button) => {
        if (button) button.disabled = true;
        try { const r = await hubApi(`theses/${x.id}`, { method: 'POST', body }); if (body.title && body.title !== t.title) await putItem('theses', { ...t, title: body.title }); toast(done, 'success'); again(); return r; } catch (e) { toast(e.message, 'error'); if (button) button.disabled = false; return null; }
    };
    const values = (f) => Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v.trim()]));
    box.querySelector('#tsFix')?.addEventListener('submit', (e) => { e.preventDefault(); post(values(e.target), 'Đã gửi lại cho thầy cô.', e.submitter); });
    box.querySelector('#tsTodo')?.addEventListener('click', async () => { const n = await addTodos(asked?.text || ''); toast(n ? `Đã thêm ${n} việc vào Mốc việc.` : 'Không có dòng góp ý nào để thêm.', n ? 'success' : 'info'); });
    box.querySelector('#tsFill')?.addEventListener('click', () => { const f = box.querySelector('#tsSay'); f.text.value = progressText(t, steps); f.with.checked = true; f.text.focus(); });
    box.querySelector('#tsSay')?.addEventListener('submit', (e) => { e.preventDefault(); const v = values(e.target); post({ text: v.text, link: v.link, ...(v.with ? { progress: Math.round(Number(v.progress)) } : {}) }, 'Đã gửi cho thầy cô.', e.submitter); });
    box.querySelector('#tsBack')?.addEventListener('click', async (e) => { if (await confirmDialog('Rút đề tài', `${x.lecturer} sẽ thấy là bạn đã rút. Sau đó bạn gửi được thầy cô khác.`, 'Rút lại')) post({ withdraw: true }, 'Đã rút đề tài.', e.target); });
}

async function compose(box, t, { me, again, navigate, to, steps }) {
    const [{ rows, real }, profile] = await Promise.all([directory(), getProfile()]);
    if (!box.isConnected) return;
    const log = t.contact;
    const who = rows.find((x) => x.id === (to || t.draft?.to));
    const direct = Boolean(who && !who.sample && me && real);
    const kind = KIND_NAME[t.kind].toLowerCase();
    const base = `Em dự kiến làm ${kind} với đề tài "${t.title}", hạn nộp ${dateVn(t.due)}.\nLý do chọn đề tài: \nEm đã chuẩn bị: ${steps.filter((s) => s.isCompleted).map((s) => s.title.toLowerCase()).join('; ')}\nEm rất mong được Thầy/Cô nhận hướng dẫn và góp ý.`;
    box.innerHTML = `${log ? `<section class="card stack" style="margin-bottom:14px;"><div class="row-between"><div><strong>${esc(log.name)}</strong><br><span class="small muted">Gửi qua email ${esc(vnDate(log.at))}</span></div><span class="badge badge-${LOG[log.state][1]}">${LOG[log.state][0]}</span></div>${contactRow(log)}<div class="field"><label>Thầy cô đã trả lời thế nào</label><select class="select" id="tsLog">${Object.entries(LOG).map(([k, [n]]) => `<option value="${k}" ${k === log.state ? 'selected' : ''}>${n}</option>`).join('')}</select></div><p class="small muted" style="margin:0;">App không đọc hộp thư của bạn, nên bạn tự chọn khi có trả lời.</p></section>` : ''}
        ${log && log.state !== 'declined' && !to ? `<button class="btn btn-soft" id="tsMore">${icon('send')} Gửi thầy cô khác</button>` : ''}<form class="card stack" id="tsForm" ${log && log.state !== 'declined' && !to ? 'hidden' : ''}><div class="card-title"><span>Gửi đề tài cho thầy cô</span></div>
            ${who ? `<div class="lc-pick"><div class="row-between"><div><strong>${esc(fullName(who))}</strong>${who.unit ? `<br><span class="small muted">${esc(who.unit)}</span>` : ''}</div><button type="button" class="btn btn-outline btn-sm" id="tsWho">Đổi</button></div>${contactRow(who)}<div class="row"><span class="badge badge-${places(who)[1]}">${places(who)[0]}</span>${who.sample ? '<span class="badge badge-yellow">Mẫu</span>' : ''}</div></div>` : `<button type="button" class="btn btn-soft" id="tsWho" style="align-self:flex-start;">${icon('users')} Chọn thầy cô trong danh bạ</button>`}
            <div class="field"><label>Nội dung gửi</label><textarea class="textarea" name="text" rows="8" required minlength="20" maxlength="5000">${esc(t.draft?.text || base)}</textarea></div>
            <div class="field"><label>Liên kết đề cương, nếu có</label><input class="input" type="url" name="link" maxlength="500" placeholder="https://drive.google.com/..." value="${esc(t.draft?.link || '')}"></div>
            <p class="small muted" style="margin:0;">${direct ? `${esc(who.name)} nhận ngay trong app, trả lời thì bạn được báo. Đề tài, họ tên, mã sinh viên và lớp của bạn được gửi kèm.` : who?.sample ? 'Đây là thầy cô mẫu. Bạn thử được cả quy trình, email sẽ không tới ai.' : who && !me ? 'Đăng nhập tài khoản sinh viên để gửi thẳng trong app. Chưa đăng nhập thì gửi qua email.' : 'Thầy cô có tài khoản thì nhận ngay trong app. Thầy cô khác thì app soạn sẵn email.'}</p>
            <div class="row">${direct ? `<button class="btn btn-primary">${icon('send')} Gửi cho thầy cô</button>` : `<button class="btn btn-primary" ${who?.email ? '' : 'disabled'}>${icon('mail')} Mở email đã soạn</button>`}<button type="button" class="btn btn-soft" id="tsCopy">${icon('copy')} Chép nội dung</button>${who && !me && !who.sample ? '<button type="button" class="btn btn-outline" id="tsLogin">Đăng nhập</button>' : ''}</div></form>`;
    const f = box.querySelector('#tsForm');
    const draft = () => ({ to: who?.id || '', text: f.text.value, link: f.link.value.trim() });
    const keep = () => putItem('theses', { ...t, draft: draft() }, true);
    const mail = () => mailOf(letter, { to: who ? who.name : '……………', kind }, { ...profile, ...(me ? { fullName: me.name, studentId: me.studentId } : {}) }, `${f.text.value.trim()}${f.link.value.trim() ? `\nĐề cương: ${f.link.value.trim()}` : ''}`);
    f.onchange = keep;
    box.querySelector('#tsWho').onclick = async () => { await keep(); navigate('lecturers', { id: t.thesisId }); };
    box.querySelector('#tsLogin')?.addEventListener('click', async () => { await keep(); navigate('login', { role: 'student' }); });
    box.querySelector('#tsCopy').onclick = () => { const m = mail(); copyText(`${m.subject}\n\n${m.text}`, 'Đã chép tiêu đề và nội dung.'); };
    box.querySelector('#tsLog')?.addEventListener('change', async (e) => { const next = { ...t, contact: { ...log, state: e.target.value } }; await putItem('theses', next); if (e.target.value === 'accepted') await adopt(next, log.name); toast('Đã ghi lại.', 'success'); again(); });
    box.querySelector('#tsMore')?.addEventListener('click', (e) => { f.hidden = false; e.currentTarget.remove(); f.scrollIntoView({ block: 'nearest' }); });
    wireContacts(box);
    f.onsubmit = async (e) => {
        e.preventDefault();
        const v = draft();
        if (v.link && !/^https?:\/\//.test(v.link)) return toast('Liên kết phải bắt đầu bằng http:// hoặc https://', 'warning');
        if (/Lý do chọn đề tài:\s*(\n|$)/.test(v.text) && !await confirmDialog('Chưa ghi lý do chọn đề tài', 'Thầy cô thường hỏi điều này trước tiên. Vẫn gửi?', 'Vẫn gửi')) return f.text.focus();
        if (direct) {
            e.submitter && (e.submitter.disabled = true);
            try {
                await hubApi('theses', { method: 'POST', body: { lecturerId: who.id, kind: t.kind, ref: t.thesisId, title: t.title, due: t.due, text: v.text, link: v.link } });
                await putItem('theses', { ...t, draft: null });
                toast(`Đã gửi cho ${who.name}.`, 'success');
                again();
            } catch (ex) { toast(ex.message, 'error'); if (e.submitter) e.submitter.disabled = false; }
            return undefined;
        }
        const m = mail();
        await putItem('theses', { ...t, draft: null, contact: { name: fullName(who), email: who.email, phone: who.phone, at: localIso(), state: 'sent' } });
        location.href = `mailto:${who.email}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.text)}`;
        again();
        return undefined;
    };
}
