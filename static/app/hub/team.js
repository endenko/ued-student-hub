/** Bài tập nhóm: chia việc, hạn từng người, gửi cho nhau bằng liên kết. Không qua máy chủ. */
import { deleteItem, getAll, getById, getCurrentSemester, getProfile, putItem, uid } from '../db.js';
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { dayTitle, localIso, vnDate } from './agenda.js';
import { semesterCourses } from './courses.js';
import { shareLink, webOrigin } from './data.js';
import { cleanTeam, liveTasks, mergeTeam, packTeam, teamText, unpackTeam } from './team-core.js';

const COLORS = ['#2455D6', '#0AAC23', '#E07B39', '#8E44AD', '#C0392B', '#148F77', '#B7950B', '#34495E'];
const noteId = (team, t) => `tm_${team.teamId}_${t.id}`;

/** Việc của mình trong nhóm nằm chung với hạn nộp để được nhắc. Nhóm là bản gốc, nhắc nhở chỉ chép theo. */
async function syncMine(team) {
    const old = (await getAll('reminders')).filter((r) => r.teamId === team.teamId);
    for (const t of team.tasks) {
        const id = noteId(team, t);
        const have = old.find((r) => r.reminderId === id);
        const mine = team.me && t.who === team.me && !t.gone;
        if (!mine) { if (have) await deleteItem('reminders', id); continue; }
        const due = t.due || team.due;
        const next = { title: t.t, dueDate: due ? `${due}T23:59` : '', isCompleted: t.done, subject: team.course };
        if (have && Object.entries(next).every(([k, v]) => (have[k] || (k === 'isCompleted' ? false : '')) === v)) continue;
        await putItem('reminders', { priority: 'medium', notificationSettings: { leads: ['1d', '3h'] }, ...have, ...next, reminderId: id, teamId: team.teamId, description: `Nhóm: ${team.name}`, category: 'group_project' });
    }
}

/** Đánh dấu xong ở trang Nhắc nhở thì nhóm cũng biết. */
async function pullDone(team) {
    const rows = await getAll('reminders');
    let dirty = false;
    team.tasks.forEach((t) => {
        const r = rows.find((x) => x.reminderId === noteId(team, t));
        if (r && !t.gone && t.who === team.me && Boolean(r.isCompleted) !== t.done) { t.done = Boolean(r.isCompleted); t.at = Date.now(); dirty = true; }
    });
    if (dirty) await putItem('teams', team);
    return team;
}

async function saveTeam(team) { await putItem('teams', team); await syncMine(team); }

const people = (v) => [...new Set(v.split(/[\n,;]+/).map((s) => s.replace(/\s+/g, ' ').trim().slice(0, 40)).filter(Boolean))].slice(0, 15);

function teamForm(team, courses, me, done) {
    openModal({
        title: team ? 'Sửa nhóm' : 'Tạo nhóm',
        html: `<form id="tmForm" class="stack"><div class="field"><label>Tên bài hoặc tên nhóm</label><input class="input" name="name" required maxlength="80" value="${esc(team?.name || '')}" placeholder="Tiểu luận Giáo dục học, nhóm 3"></div>
            <div class="form-grid"><div class="field"><label>Môn</label><select class="select" name="course"><option value="">Không gắn môn</option>${[...new Set([...courses.map((c) => c.name), team?.course].filter(Boolean))].map((c) => `<option ${c === team?.course ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
            <div class="field"><label>Hạn nộp cả bài</label><input class="input tabular" type="date" name="due" value="${esc(team?.due || '')}"></div></div>
            ${team ? '' : `<div class="field"><label>Tên của bạn trong nhóm</label><input class="input" name="me" required maxlength="40" value="${esc(me)}"></div>`}
            <div class="field"><label>${team ? 'Thành viên' : 'Các bạn khác'}, mỗi dòng một tên</label><textarea class="textarea" name="members" rows="4" placeholder="Lan&#10;Minh&#10;Hà">${esc((team?.members || []).join('\n'))}</textarea></div>
            <div class="row-between">${team ? `<button type="button" class="btn btn-danger btn-sm" id="tmDel">${icon('trash-2')} Xóa nhóm</button>` : '<span></span>'}<button class="btn btn-primary">${team ? 'Lưu' : 'Tạo nhóm'}</button></div></form>`,
        onMount(m) {
            m.querySelector('#tmForm').onsubmit = async (e) => {
                e.preventDefault();
                const v = Object.fromEntries(new FormData(e.target));
                const mine = team ? team.me : v.me.replace(/\s+/g, ' ').trim();
                const members = people([mine, v.members].filter(Boolean).join('\n'));
                const next = { ...(team || { teamId: uid('tm').replace(/[^\w-]/g, ''), tasks: [] }), me: mine, name: v.name.trim(), course: v.course, due: v.due, members, at: Date.now() };
                // Người rời nhóm thì việc của họ trở thành chưa ai nhận.
                next.tasks = next.tasks.map((t) => (t.who && !members.includes(t.who) ? { ...t, who: '', at: Date.now() } : t));
                await saveTeam(next);
                closeModal();
                done(next.teamId);
            };
            m.querySelector('#tmDel')?.addEventListener('click', async () => {
                if (!(await confirmDialog('Xóa nhóm trên máy này', 'Các bạn khác vẫn còn bản của họ. Việc của bạn trong Nhắc nhở cũng bị xóa.', 'Xóa', true))) return;
                for (const r of (await getAll('reminders')).filter((x) => x.teamId === team.teamId)) await deleteItem('reminders', r.reminderId);
                await deleteItem('teams', team.teamId);
                toast('Đã xóa nhóm trên máy này.', 'info');
                done('');
            });
        },
    });
}

/** Hỏi mình là ai trong nhóm vừa nhận, để biết việc nào cần nhắc. */
const askMe = (team, me) => new Promise((resolve) => {
    const guess = team.members.find((m) => m.toLowerCase() === me.toLowerCase()) || team.members.find((m) => me && m.toLowerCase().split(' ').pop() === me.toLowerCase().split(' ').pop()) || '';
    let answer = null;
    openModal({
        title: `Bạn được mời vào ${team.name}`,
        html: `<form id="whoForm" class="stack"><p style="margin:0;">Bạn là ai trong nhóm? Việc của bạn sẽ vào Nhắc nhở để được báo trước hạn.</p>
            <div class="qk-try">${team.members.map((m) => `<label class="chip"><input type="radio" name="who" value="${esc(m)}" ${m === guess ? 'checked' : ''}> ${esc(m)}</label>`).join('')}</div>
            <div class="field"><label>Tên bạn chưa có ở trên</label><input class="input" name="other" maxlength="40"></div><button class="btn btn-primary">Vào nhóm</button></form>`,
        onMount(m) {
            m.querySelector('#whoForm').onsubmit = (e) => {
                e.preventDefault();
                const v = Object.fromEntries(new FormData(e.target));
                answer = v.other.replace(/\s+/g, ' ').trim() || v.who || '';
                if (!answer) return toast('Chọn hoặc ghi tên bạn.', 'warning');
                closeModal();
            };
        },
    }).addEventListener('modalclose', () => resolve(answer));
});

async function receive(code, me) {
    const got = await unpackTeam(code);
    if (!got) { toast('Liên kết nhóm bị thiếu hoặc hỏng. Nhờ bạn gửi lại.', 'warning', 5000); return ''; }
    const mine = await getById('teams', got.teamId);
    const { team, changed } = mergeTeam(mine && await pullDone(mine), got);
    if (!mine) {
        const who = await askMe(team, me);
        if (!who) return '';
        team.me = who;
        if (!team.members.includes(who)) { team.members = [...team.members, who].slice(-15); team.at = Date.now(); }
    }
    await saveTeam(team);
    toast(mine ? (changed ? `Đã cập nhật ${changed} việc từ bạn cùng nhóm.` : 'Nhóm đã giống nhau, không có gì mới.') : `Đã vào nhóm ${team.name}.`, 'success', 4500);
    return team.teamId;
}

export async function renderTeam(root, navigate, params = {}) {
    const [profile, classes, marks, sem] = await Promise.all([getProfile(), getAll('timetables'), getAll('student_courses'), getCurrentSemester()]);
    const name = !profile?.fullName || profile.fullName === 'Sinh viên UED' ? '' : profile.fullName;
    const courses = semesterCourses(classes, marks, sem?.semesterId);
    const open = (id) => navigate('team', id ? { id } : {});
    if (params.d) {
        history.replaceState(null, '', '#team');
        const id = await receive(params.d, name);
        return renderTeam(root, navigate, id ? { id } : {});
    }
    const teams = await Promise.all((await getAll('teams')).map(pullDone));
    const team = teams.find((t) => t.teamId === params.id);
    if (team) return detail(root, navigate, team, courses, open);

    root.innerHTML = `<section class="hero-blue"><h1 class="hero-title">Bài tập nhóm</h1><p class="small" style="margin:6px 0 12px;opacity:.92;">Ai làm gì, hạn ngày nào. Gửi cho nhau bằng liên kết, không cần tài khoản.</p>
            <div class="row"><button class="btn btn-yellow" id="tmNew">${icon('plus')} Tạo nhóm</button><button class="hero-pill-btn" id="tmPaste">${icon('link')} Dán liên kết nhóm</button></div></section>
        ${teams.length ? `<div class="cr-grid">${teams.sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).map((t, i) => { const list = liveTasks(t); const done = list.filter((x) => x.done).length; const mine = list.filter((x) => x.who === t.me && !x.done).length; return `<button class="card cr-card" data-team="${esc(t.teamId)}" style="--c:${COLORS[i % COLORS.length]}"><strong>${esc(t.name)}</strong>
            <span class="small muted">${[t.course, `${t.members.length} người`, t.due && `nộp ${dayTitle(t.due).toLowerCase()}`].filter(Boolean).map(esc).join(', ')}</span><span class="tm-bar"><i style="width:${list.length ? (done / list.length) * 100 : 0}%"></i></span>
            <span class="small">${list.length ? `Xong ${done}/${list.length} việc${mine ? `, bạn còn ${mine}` : ''}` : 'Chưa chia việc'}</span></button>`; }).join('')}</div>`
        : `<div class="card empty-state"><div class="empty-icon">${icon('users-round')}</div><h4>Chưa có nhóm nào</h4><p>Tạo nhóm, chia việc rồi gửi liên kết vào nhóm chat. Bạn cùng nhóm mở ra là có cùng danh sách.</p></div>`}`;
    renderIcons(root);
    root.querySelector('#tmNew').onclick = () => teamForm(null, courses, name, open);
    root.querySelectorAll('[data-team]').forEach((b) => { b.onclick = () => open(b.dataset.team); });
    root.querySelector('#tmPaste').onclick = () => pasteLink(name, open);
}

function pasteLink(me, open) {
    openModal({
        title: 'Dán liên kết nhóm',
        html: '<form id="tpForm" class="stack"><div class="field"><label>Liên kết bạn cùng nhóm gửi</label><textarea class="textarea" name="link" rows="4" required placeholder="https://…/#team?d=…"></textarea></div><button class="btn btn-primary">Mở nhóm</button></form>',
        onMount(m) {
            m.querySelector('#tpForm').onsubmit = async (e) => {
                e.preventDefault();
                const code = e.target.link.value.match(/#team\?d=([\w-]+)/)?.[1];
                if (!code) return toast('Đây không phải liên kết nhóm, hoặc liên kết bị thiếu.', 'warning');
                closeModal();
                const id = await receive(code, me);
                if (id) open(id);
            };
        },
    });
}

function detail(root, navigate, team, courses, open) {
    const list = liveTasks(team);
    const done = list.filter((t) => t.done).length;
    const today = localIso();
    const again = () => detail(root, navigate, team, courses, open);
    const touch = async (t, change) => { Object.assign(t, change, { at: Date.now() }); await saveTeam(team); again(); };
    const color = (who) => COLORS[Math.max(0, team.members.indexOf(who)) % COLORS.length];
    const who = (value, attrs) => `<select class="select" ${attrs}><option value="">Chưa ai nhận</option>${team.members.map((m) => `<option ${m === value ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>`;
    root.innerHTML = `<section class="hero-blue"><button class="hero-pill-btn" id="tmBack">${icon('arrow-left')} Mọi nhóm</button><h1 class="hero-title" style="margin-top:12px;">${esc(team.name)}</h1>
            <p class="small" style="margin:6px 0 0;opacity:.92;">${[team.course, team.due && `Nộp ${dayTitle(team.due).toLowerCase()}`, list.length && `Xong ${done}/${list.length} việc`].filter(Boolean).map(esc).join('. ')}</p>${list.length ? `<div class="mn-bar"><i style="width:${(done / list.length) * 100}%"></i></div>` : ''}
            <div class="row" style="margin-top:12px;"><button class="btn btn-yellow" id="tmShare">${icon('share-2')} Gửi cho nhóm</button><button class="hero-pill-btn" id="tmEdit">${icon('pencil')} Sửa nhóm</button></div></section>
        <form class="card tm-form" id="taskForm"><div class="field"><label>Thêm việc</label><input class="input" name="t" required maxlength="120" placeholder="Viết phần mở đầu"></div><div class="field"><label>Người làm</label>${who(team.me, 'name="who"')}</div>
            <div class="field"><label>Hạn</label><input class="input tabular" type="date" name="due" value="" ${team.due ? `max="${team.due}"` : ''}></div><button class="btn btn-primary">${icon('plus')} Thêm</button></form>
        <section class="card" style="margin-top:14px;"><div class="card-title"><span>Việc của nhóm</span></div>${list.map((t) => `<div class="tm-task ${t.done ? 'done' : ''}" style="--c:${color(t.who)}"><label class="tm-check"><input type="checkbox" data-done="${t.id}" ${t.done ? 'checked' : ''} aria-label="Đã xong: ${esc(t.t)}"></label>
            <span class="tm-main"><strong>${esc(t.t)}</strong><span class="small ${!t.done && t.due && t.due < today ? 'tm-late' : 'muted'}">${[t.who ? `${esc(t.who)}${t.who === team.me ? ' (bạn)' : ''}` : 'Chưa ai nhận', t.due && `${t.due < today && !t.done ? 'trễ hạn ' : 'hạn '}${esc(vnDate(t.due))}`].filter(Boolean).join(', ')}</span></span>
            <button class="btn btn-icon btn-sm btn-outline" data-edit="${t.id}" aria-label="Sửa ${esc(t.t)}">${icon('pencil')}</button></div>`).join('') || '<p class="muted" style="margin:0;">Thêm từng việc nhỏ và chọn người làm. Việc của bạn tự vào Nhắc nhở.</p>'}</section>
        <p class="small muted" style="margin:14px 4px;">Mỗi máy giữ một bản. Sửa xong thì bấm Gửi cho nhóm, các bạn mở liên kết là bản của họ được cập nhật, việc nào sửa sau thì lấy bản đó.</p>`;
    renderIcons(root);
    root.querySelector('#tmBack').onclick = () => open('');
    root.querySelector('#tmEdit').onclick = () => teamForm(team, courses, team.me, open);
    root.querySelector('#taskForm').onsubmit = async (e) => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(e.target));
        if (list.length >= 60) return toast('Mỗi nhóm có tối đa 60 việc.', 'warning');
        team.tasks.push({ id: uid('t').replace(/[^\w-]/g, '').slice(-14), t: v.t.trim(), who: v.who, due: v.due, done: false, gone: false, at: Date.now() });
        await saveTeam(team);
        again();
        root.querySelector('#taskForm [name=t]').focus();
    };
    root.querySelectorAll('[data-done]').forEach((el) => { el.onchange = () => touch(team.tasks.find((t) => t.id === el.dataset.done), { done: el.checked }); });
    root.querySelectorAll('[data-edit]').forEach((b) => {
        b.onclick = () => {
            const t = team.tasks.find((x) => x.id === b.dataset.edit);
            openModal({
                title: 'Sửa việc',
                html: `<form id="teForm" class="stack"><div class="field"><label>Việc</label><input class="input" name="t" required maxlength="120" value="${esc(t.t)}"></div><div class="form-grid"><div class="field"><label>Người làm</label>${who(t.who, 'name="who"')}</div><div class="field"><label>Hạn</label><input class="input tabular" type="date" name="due" value="${t.due}"></div></div>
                    <div class="row-between"><button type="button" class="btn btn-danger btn-sm" id="teDel">${icon('trash-2')} Xóa</button><button class="btn btn-primary">Lưu</button></div></form>`,
                onMount(m) {
                    m.querySelector('#teForm').onsubmit = (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); closeModal(); touch(t, { t: v.t.trim(), who: v.who, due: v.due }); };
                    m.querySelector('#teDel').onclick = () => { closeModal(); touch(t, { gone: true }); };
                },
            });
        };
    });
    root.querySelector('#tmShare').onclick = async () => {
        const link = `${webOrigin()}/#team?d=${await packTeam(cleanTeam(team))}`;
        // Mã QR quá dày thì máy ảnh không đọc nổi, nhóm nhiều việc chỉ gửi bằng liên kết.
        const small = link.length < 900;
        openModal({
            title: 'Gửi cho nhóm',
            html: `<div class="stack">${small ? '<img id="tmQr" alt="Mã QR của nhóm" class="fr-qr">' : ''}<p class="small muted" style="margin:0;">Liên kết chứa tên nhóm, tên các thành viên và danh sách việc. Ai có liên kết đều xem được, nên chỉ gửi trong nhóm.</p>
                <button class="btn btn-primary" id="tmSend">${icon('share-2')} Gửi liên kết</button><button class="btn btn-soft" id="tmText">${icon('copy')} Chép bảng chia việc dạng chữ</button></div>`,
            onMount(m) {
                if (small) { const q = window.qrcode(0, 'L'); q.addData(link); q.make(); m.querySelector('#tmQr').src = q.createDataURL(4, 12); }
                m.querySelector('#tmSend').onclick = async () => { if (await shareLink(link, team.name) === 'copied') toast('Đã chép liên kết. Dán vào nhóm chat để gửi.', 'success'); };
                m.querySelector('#tmText').onclick = async () => {
                    try { await navigator.clipboard.writeText(teamText(team, vnDate)); toast('Đã chép. Dán vào nhóm chat.', 'success'); } catch { toast('Máy không cho chép. Bạn dùng nút Gửi liên kết.', 'warning'); }
                };
            },
        });
    };
}
