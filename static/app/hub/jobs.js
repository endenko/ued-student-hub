/** Theo dõi nơi ứng tuyển: hạn nộp, giấy tờ, ngày phỏng vấn. Hạn và ngày hẹn tự vào Nhắc nhở. */
import { deleteItem, getAll, getById, putItem, uid } from '../db.js';
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { daysUntil, localIso, vnDate } from './agenda.js';

const STATES = { prep: ['Đang chuẩn bị', 'orange'], sent: ['Đã nộp', 'blue'], meet: ['Phỏng vấn, thi tuyển', 'yellow'], won: ['Trúng tuyển', 'green'], lost: ['Không đạt', 'muted'] };
const NEXT = { prep: ['sent', 'Đã nộp hồ sơ'], sent: ['meet', 'Được mời phỏng vấn'], meet: ['won', 'Trúng tuyển'] };
const PAPERS = { teach: ['Phiếu đăng ký dự tuyển theo mẫu trong thông báo', 'Bằng tốt nghiệp hoặc giấy tốt nghiệp tạm thời', 'Bảng điểm', 'Chứng chỉ mà thông báo yêu cầu', 'Giấy tờ ưu tiên, nếu có'], other: ['CV', 'Thư xin việc', 'Bảng điểm', 'Bằng cấp, chứng chỉ'] };
const RULE = 'https://lsvn.vn/quy-dinh-moi-ve-tuyen-dung-nha-giao-a171161.html';
const noteIds = (id) => [`${id}_han`, `${id}_hen`];

/** Hai lời nhắc của một nơi ứng tuyển. Không còn cần thì gỡ khỏi Nhắc nhở. */
async function syncNotes(job) {
    const [due, meet] = noteIds(job.jobId);
    const set = async (id, want) => {
        const have = await getById('reminders', id);
        if (!want) { if (have) await deleteItem('reminders', id); return; }
        const same = have && have.dueDate === want.dueDate;
        await putItem('reminders', { priority: 'high', notificationSettings: { leads: ['3d', '1d'] }, ...have, ...want, reminderId: id, description: job.place || '', subject: job.org, category: 'personal', isCompleted: same ? have.isCompleted : false });
    };
    await set(due, job.state === 'prep' && job.due ? { title: `Nộp hồ sơ: ${job.org}`, dueDate: `${job.due}T23:59` } : null);
    await set(meet, job.state === 'meet' && job.meetAt ? { title: `Phỏng vấn, thi tuyển: ${job.org}`, dueDate: job.meetAt } : null);
}

const whenText = (j) => {
    if (j.state === 'prep' && j.due) { const n = daysUntil(j.due); return n < 0 ? ['Đã quá hạn nộp', 'red'] : [`Hạn nộp ${vnDate(j.due)}${n > 1 ? `, còn ${n} ngày` : ''}`, n <= 3 ? 'red' : 'orange']; }
    if (j.state === 'meet' && j.meetAt) return [`${vnDate(j.meetAt)} lúc ${j.meetAt.slice(11, 16)}`, 'yellow'];
    return null;
};

export async function renderJobs(root, navigate) {
    const jobs = (await getAll('jobs')).sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')));
    const again = () => renderJobs(root, navigate);
    const open = jobs.filter((j) => !['won', 'lost'].includes(j.state));
    root.innerHTML = `<section class="hero-blue"><div class="hero-meta">${open.length ? `${open.length} nơi đang theo` : 'Năm cuối'}</div><h1 class="hero-title">Hồ sơ xin việc</h1><p class="small" style="margin:6px 0 12px;opacity:.92;">Ghi từng nơi bạn ứng tuyển. Hạn nộp và ngày phỏng vấn tự vào Nhắc nhở.</p>
            <div class="row"><button class="btn btn-yellow" id="jbNew">${icon('plus')} Thêm nơi ứng tuyển</button><button class="hero-pill-btn" id="jbCv">${icon('id-card')} CV của tôi</button><button class="hero-pill-btn" id="jbLetter">${icon('mail')} Thư xin việc</button></div></section>
        ${Object.entries(STATES).map(([k, [name]]) => { const list = jobs.filter((j) => j.state === k); return list.length ? `<h2 class="jb-head">${name} <span class="muted">${list.length}</span></h2><div class="grid grid-2" style="gap:12px;">${list.map((j) => {
        const w = whenText(j);
        const left = (j.papers || []).filter((p) => !p.done).length;
        return `<article class="card jb-card"><div class="row-between" style="flex-wrap:nowrap;align-items:flex-start;"><div><strong>${esc(j.org)}</strong><br><span class="small muted">${esc([j.role, j.place].filter(Boolean).join(', '))}</span></div><button class="btn btn-outline btn-sm" data-edit="${esc(j.jobId)}">Sửa</button></div>
                ${w ? `<span class="badge badge-${w[1]}">${esc(w[0])}</span>` : ''}
                ${j.state === 'prep' && j.papers?.length ? `<details ${left ? 'open' : ''}><summary>Giấy tờ ${j.papers.length - left}/${j.papers.length}</summary><div class="tk-steps">${j.papers.map((p, i) => `<label class="tk-step ${p.done ? 'done' : ''}"><input type="checkbox" data-paper="${esc(j.jobId)}|${i}" ${p.done ? 'checked' : ''}><span>${esc(p.t)}</span></label>`).join('')}</div></details>` : ''}
                ${j.note ? `<p class="small" style="margin:0;white-space:pre-line;">${esc(j.note)}</p>` : ''}
                <div class="row">${/^https?:\/\//.test(j.link || '') ? `<a class="btn btn-soft btn-sm" target="_blank" rel="noopener" href="${esc(j.link)}">${icon('external-link')} Thông báo</a>` : ''}${NEXT[j.state] ? `<button class="btn btn-soft btn-sm" data-next="${esc(j.jobId)}">${icon('check')} ${NEXT[j.state][1]}</button>` : ''}</div></article>`;
    }).join('')}</div>` : ''; }).join('') || `<div class="card empty-state"><div class="empty-icon">${icon('briefcase')}</div><h4>Chưa có nơi nào</h4><p>Thấy thông báo tuyển dụng thì ghi vào đây cùng hạn nộp, để không lỡ hồ sơ.</p></div>`}
        <details class="card" style="margin-top:16px;"><summary>Thi viên chức giáo viên gồm những gì?</summary><div class="small" style="margin-top:10px;"><p>Theo Nghị định 93/2026/NĐ-CP:</p><ul class="plain-list"><li>Vòng 1 thi trắc nghiệm trên máy: 60 câu kiến thức chung trong 60 phút. Nơi nào yêu cầu thì thêm 30 câu ngoại ngữ trong 30 phút. Mỗi phần cần đúng từ một nửa số câu.</li><li>Vòng 2 đánh giá năng lực qua thực hành sư phạm: vấn đáp, dạy thử hoặc thi viết, do nơi tuyển chọn. Thang điểm 100.</li></ul><p>Mỗi nơi có thông báo riêng về chỉ tiêu, giấy tờ và hạn nộp. Luôn đọc kỹ thông báo đó.</p>
            <p class="xs muted">Nguồn: <a target="_blank" rel="noopener" href="${RULE}">Tạp chí Luật sư Việt Nam</a>, xem ngày 03/01/2027.</p><div class="row"><button class="btn btn-soft btn-sm" id="jbQuiz">${icon('square-check-big')} Luyện đề trắc nghiệm</button><button class="btn btn-soft btn-sm" id="jbTeach">${icon('presentation')} Tập giảng theo giờ</button></div></div></details>`;
    renderIcons(root);
    const form = (j) => openModal({
        title: j ? 'Sửa nơi ứng tuyển' : 'Thêm nơi ứng tuyển',
        html: `<form id="jbForm" class="stack"><div class="form-grid"><div class="field" style="grid-column:1/-1;"><label>Trường hoặc công ty</label><input class="input" name="org" required maxlength="120" value="${esc(j?.org || '')}" placeholder="Trường THPT A"></div>
            <div class="field"><label>Vị trí</label><input class="input" name="role" maxlength="80" value="${esc(j?.role || '')}" placeholder="Giáo viên Tin học"></div><div class="field"><label>Địa điểm</label><input class="input" name="place" maxlength="120" value="${esc(j?.place || '')}"></div>
            <div class="field"><label>Đang ở bước</label><select class="select" name="state">${Object.entries(STATES).map(([k, [n]]) => `<option value="${k}" ${j?.state === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
            <div class="field"><label>Hạn nộp hồ sơ</label><input class="input" type="date" name="due" value="${esc(j?.due || '')}"></div>
            <div class="field" id="jbMeet" style="grid-column:1/-1;"><label>Ngày giờ phỏng vấn, thi tuyển</label><input class="input" type="datetime-local" name="meetAt" value="${esc(j?.meetAt || '')}"></div>
            <div class="field" style="grid-column:1/-1;"><label>Liên kết thông báo</label><input class="input" type="url" name="link" maxlength="500" value="${esc(j?.link || '')}" placeholder="https://"></div></div>
            ${j ? '' : '<div class="field"><label>Loại hồ sơ</label><select class="select" id="jbKind"><option value="teach">Viên chức giáo viên, trường công</option><option value="other">Trường tư, trung tâm, công ty</option></select></div>'}
            <div class="field"><label>Giấy tờ cần có, mỗi dòng một loại</label><textarea class="textarea" name="papers" rows="5" maxlength="1500">${esc((j?.papers || PAPERS.teach.map((t) => ({ t }))).map((p) => p.t).join('\n'))}</textarea></div>
            <div class="field"><label>Ghi chú</label><textarea class="textarea" name="note" rows="2" maxlength="1000">${esc(j?.note || '')}</textarea></div>
            <div class="row-between">${j ? `<button type="button" class="btn btn-danger" id="jbDel">${icon('trash-2')} Xóa</button>` : '<span></span>'}<button class="btn btn-primary">Lưu</button></div></form>`,
        onMount(m) {
            const f = m.querySelector('#jbForm');
            const meet = () => { m.querySelector('#jbMeet').hidden = f.state.value !== 'meet'; };
            f.state.onchange = meet; meet();
            m.querySelector('#jbKind')?.addEventListener('change', (e) => { const now = f.papers.value.trim(); if (!now || Object.values(PAPERS).some((p) => p.join('\n') === now)) f.papers.value = PAPERS[e.target.value].join('\n'); });
            m.querySelector('#jbDel')?.addEventListener('click', async () => { if (await confirmDialog('Xóa nơi ứng tuyển', `Xóa "${j.org}" cùng các lời nhắc của nơi này?`, 'Xóa', true)) { for (const id of noteIds(j.jobId)) if (await getById('reminders', id)) await deleteItem('reminders', id); await deleteItem('jobs', j.jobId); again(); } });
            f.onsubmit = async (e) => {
                e.preventDefault();
                const v = Object.fromEntries([...new FormData(f)].map(([k, t]) => [k, t.trim()]));
                if (!v.org) return toast('Ghi tên nơi ứng tuyển.', 'warning');
                if (v.link && !/^https?:\/\//.test(v.link)) return toast('Liên kết phải bắt đầu bằng https://', 'warning');
                const had = new Map((j?.papers || []).map((p) => [p.t, p.done]));
                const next = { ...j, ...v, jobId: j?.jobId || uid('jb'), papers: [...new Set(v.papers.split('\n').map((t) => t.trim()).filter(Boolean))].slice(0, 20).map((t) => ({ t, done: Boolean(had.get(t)) })) };
                await putItem('jobs', next);
                await syncNotes(next);
                closeModal();
                toast(next.state === 'prep' && next.due >= localIso() ? 'Đã lưu, hạn nộp đã vào Nhắc nhở.' : 'Đã lưu.', 'success');
                again();
            };
        },
    });
    const find = (id) => jobs.find((j) => j.jobId === id);
    root.querySelector('#jbNew').onclick = () => form();
    root.querySelector('#jbCv').onclick = () => navigate('portfolio');
    root.querySelector('#jbLetter').onclick = () => navigate('letters', { new: 'xin-viec' });
    root.querySelector('#jbQuiz').onclick = () => navigate('quiz');
    root.querySelector('#jbTeach').onclick = () => navigate('lessons');
    root.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => form(find(b.dataset.edit)); });
    root.querySelectorAll('[data-next]').forEach((b) => {
        b.onclick = async () => {
            const j = find(b.dataset.next);
            const next = { ...j, state: NEXT[j.state][0] };
            await putItem('jobs', next); await syncNotes(next);
            await again();
            if (next.state === 'meet') form(next); // còn thiếu ngày giờ phỏng vấn
        };
    });
    root.querySelectorAll('[data-paper]').forEach((c) => {
        c.onchange = async () => {
            const [id, i] = c.dataset.paper.split('|');
            const j = find(id);
            j.papers[i].done = c.checked;
            await putItem('jobs', j);
            c.closest('.tk-step').classList.toggle('done', c.checked);
            c.closest('details').querySelector('summary').textContent = `Giấy tờ ${j.papers.filter((p) => p.done).length}/${j.papers.length}`;
        };
    });
}
