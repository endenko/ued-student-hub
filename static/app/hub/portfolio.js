/** Mô-đun 3: Hồ sơ năng lực, gửi Trường xác nhận và xuất CV. */
import { localIso } from './agenda.js';
import { deleteItem, getAll, getCurrentSemester, getProfile, putItem } from '../db.js';
import { calculateAcademicStats, formatVnNumber } from '../calc-engine.js';
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, semesterFullLabel, toast } from '../ui.js';
import { dateVn, hubApi, printPaper, webOrigin } from './data.js';
import { ACTIVITY_TYPES } from './drl-rubric.js';
import { syncEvents } from './events.js';
import { loadRequests, refresh } from './requests.js';
import { signedStudent } from './session.js';

const typeOf = (id) => ACTIVITY_TYPES.find((t) => t.id === id) || ACTIVITY_TYPES[0];
const CV_FIELDS = { headline: ['Vị trí mong muốn', 'Giáo viên Tin học THPT'], email: ['Email', ''], phone: ['Điện thoại', ''], address: ['Nơi ở', ''], skills: ['Kỹ năng', 'Mỗi kỹ năng cách nhau bằng dấu phẩy'] };
const same = (a, i) => a.type === i.type && a.title === i.title && (a.org || '') === i.org && (a.role || '') === i.role && dateVn(a.date) === i.date;

/** Hoạt động còn khớp đúng nội dung cán bộ đã xác nhận thì mới gắn nhãn xác nhận. */
export function confirmedSet(activities, requests) {
    const out = new Map();
    requests.filter((r) => r.kind === 'cv' && r.result?.status === 'done').sort((a, b) => a.createdAt.localeCompare(b.createdAt)).forEach((r) => {
        r.result.items.filter((i) => i.decision === 'confirmed').forEach((i) => {
            const act = activities.find((a) => same(a, i));
            if (act) out.set(act.activityId, r.result);
        });
    });
    return out;
}

export async function renderPortfolio(root, navigate, params = {}) {
    const [activities, profile, semesters, current, requests, courses] = await Promise.all([getAll('activities'), getProfile(), getAll('semesters'), getCurrentSemester(), loadRequests('cv'), getAll('student_courses')]);
    activities.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const confirmed = confirmedSet(activities, requests);
    const me = signedStudent();
    const cvReq = requests;
    // Mục đang chờ cán bộ duyệt thì không gửi trùng.
    const waitingItems = requests.filter((r) => (r.result?.status || 'pending') === 'pending').flatMap((r) => r.result?.items || r.items || []);
    const isWaiting = (a) => waitingItems.some((i) => same(a, i));
    const cv = profile.cv || {};
    const stats = calculateAcademicStats(courses, { cohort: profile.cohort, programCredits: profile.programCredits || 130 });
    const redraw = () => renderPortfolio(root, navigate);

    root.innerHTML = `
        <section class="hero-blue"><div class="hero-top-row"><div><div class="hero-meta">Hồ sơ năng lực</div>
            <h1 class="hero-title">${activities.length ? `${activities.length} hoạt động, ${confirmed.size} đã xác nhận` : 'Ghi lại những gì bạn đã làm'}</h1></div>
            <button class="hero-pill-btn" data-add>${icon('plus')} Thêm hoạt động</button></div></section>
        <section class="grid grid-2">
            <div class="card"><div class="card-title"><span>Hoạt động và thành tích</span>${activities.length ? '<button class="btn btn-sm btn-soft" data-add>Thêm</button>' : ''}</div>
                ${activities.length ? `<div class="stack" style="gap:0;">${activities.map((a, i) => { const t = typeOf(a.type); const ok = confirmed.get(a.activityId); return `<button class="act-row" data-edit="${i}">
                    <span class="quick-icon">${icon(t.icon)}</span><span style="min-width:0;flex:1;"><strong>${esc(a.title)}</strong><span class="small muted">${esc([a.role, a.org, dateVn(a.date)].filter(Boolean).join(', '))}</span></span>
                    ${ok ? `<span class="badge badge-green">${icon('badge-check')} Đã xác nhận</span>` : a.eventId ? '<span class="badge badge-blue">Có điểm danh</span>' : ''}</button>`; }).join('')}</div>`
        : `<div class="empty-state"><h4>Chưa có hoạt động nào</h4><p>Thêm câu lạc bộ, tình nguyện, giải thưởng, kiến tập. Mỗi mục dùng được cho cả phiếu rèn luyện và CV.</p><button class="btn btn-primary" data-add>Thêm hoạt động đầu tiên</button></div>`}
            </div>
            <div class="stack">
                <div class="card"><div class="card-title"><span>Xác nhận của Trường</span></div>
                    ${cvReq.map((r, i) => `<div class="file-row row-between"><span>Gửi ngày ${dateVn(r.createdAt)}, ${r.count} mục<br><span class="small muted">${r.result?.status === 'done' ? `${esc(r.result.officer)}, ${esc(r.result.unit)}: xác nhận ${r.result.items.filter((x) => x.decision === 'confirmed').length} mục` : r.result?.status === 'revoked' ? `Đã bị thu hồi${r.result.revoked?.reason ? `: ${esc(r.result.revoked.reason)}` : ''}` : 'Đang chờ cán bộ duyệt'}</span>
                        ${(r.result?.items || []).filter((x) => x.decision === 'rejected').map((x) => `<br><span class="small" style="color:var(--red-text);">${esc(x.title)}: ${esc(x.reason)}</span>`).join('')}</span>
                        <span class="row"><button class="btn btn-sm btn-soft" data-poll="${i}">Cập nhật</button>${(r.result?.status || 'pending') === 'pending' ? `<button class="btn btn-sm btn-outline" data-undo="${i}">Rút lại</button>` : ''}${r.result?.code ? `<a class="btn btn-sm btn-outline" target="_blank" rel="noopener" href="${webOrigin()}/xac-nhan/${r.result.code}">Xem trang kiểm tra</a>` : ''}</span></div>`).join('')}
                    <p class="small muted" style="margin:${cvReq.length ? '12px' : '0'} 0 10px;">Cán bộ đối chiếu minh chứng gốc rồi xác nhận từng mục. CV in ra có mã QR để nơi tuyển dụng tự kiểm tra.</p>
                    <button class="btn btn-soft" id="sendCv" ${activities.length ? '' : 'disabled'}>${icon('send')} Gửi xin xác nhận</button></div>
                <form class="card stack" id="cvForm"><div class="card-title" style="margin:0;"><span>Thông tin trên CV</span></div>
                    ${Object.entries(CV_FIELDS).map(([k, [l, ph]]) => `<div class="field"><label for="cv_${k}">${l}</label><input class="input" id="cv_${k}" name="${k}" value="${esc(cv[k] || '')}" placeholder="${esc(ph)}"></div>`).join('')}
                    <div class="field"><label for="cv_about">Giới thiệu ngắn</label><textarea class="textarea" id="cv_about" name="about" rows="3" maxlength="600">${esc(cv.about || '')}</textarea></div>
                    <label class="row" style="gap:8px;"><input type="checkbox" name="showCpa" ${cv.showCpa ? 'checked' : ''}> Ghi điểm tích lũy (${stats.cpa === null ? 'chưa có' : formatVnNumber(stats.cpa)})</label>
                    <label class="row" style="gap:8px;"><input type="checkbox" name="onlyConfirmed" ${cv.onlyConfirmed ? 'checked' : ''}> Chỉ đưa các mục đã xác nhận</label>
                    <div class="row"><button class="btn btn-outline">Lưu</button><button type="button" class="btn btn-primary" id="printCv">${icon('printer')} In hoặc lưu PDF</button></div></form>
            </div>
        </section>`;
    renderIcons(root);

    const edit = (item) => {
        const a = item || { type: 'volunteer', semesterId: current.semesterId, date: localIso() };
        openModal({
            title: item ? 'Sửa hoạt động' : 'Thêm hoạt động',
            html: `<form id="actForm" class="stack">
                <div class="field"><label>Loại</label><select class="select" name="type">${ACTIVITY_TYPES.map((t) => `<option value="${t.id}" ${t.id === a.type ? 'selected' : ''}>${t.label}</option>`).join('')}</select></div>
                <div class="field"><label>Tên hoạt động *</label><input class="input" name="title" required maxlength="160" value="${esc(a.title || '')}" placeholder="Chiến dịch Mùa hè xanh 2026"></div>
                <div class="form-grid"><div class="field"><label>Vai trò, thành tích</label><input class="input" name="role" maxlength="120" value="${esc(a.role || '')}" placeholder="Đội phó"></div>
                <div class="field"><label>Đơn vị tổ chức</label><input class="input" name="org" maxlength="120" value="${esc(a.org || '')}" placeholder="Đoàn Trường"></div>
                <div class="field"><label>Ngày</label><input class="input" type="date" name="date" value="${esc(a.date || '')}"></div>
                <div class="field"><label>Tính vào học kỳ</label><select class="select" name="semesterId">${semesters.map((s) => `<option value="${esc(s.semesterId)}" ${s.semesterId === a.semesterId ? 'selected' : ''}>${esc(semesterFullLabel(s))}</option>`).join('')}</select></div></div>
                <div class="field"><label>Mô tả trên CV</label><textarea class="textarea" name="note" rows="2" maxlength="300">${esc(a.note || '')}</textarea></div>
                ${item && confirmed.has(item.activityId) ? '<div class="warn-strip">Đổi tên, vai trò, đơn vị hay ngày thì mục này phải xin xác nhận lại.</div>' : ''}
                <div class="row-between">${item ? '<button type="button" class="btn btn-danger" id="delAct">Xóa</button>' : '<span></span>'}<button class="btn btn-primary">Lưu hoạt động</button></div></form>`,
            onMount: (box) => {
                box.querySelector('#actForm').onsubmit = async (e) => {
                    e.preventDefault();
                    const d = Object.fromEntries(new FormData(e.target));
                    ['title', 'role', 'org'].forEach((k) => { d[k] = d[k].trim().replace(/\s+/g, ' '); });
                    await putItem('activities', { ...item, ...d });
                    closeModal(); redraw();
                };
                box.querySelector('#delAct')?.addEventListener('click', async () => {
                    if (await confirmDialog('Xóa hoạt động?', `"${item.title}" sẽ bị xóa khỏi máy này.`, 'Xóa', true)) { await deleteItem('activities', item.activityId); redraw(); }
                });
            },
        });
    };
    root.querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => edit(); });
    root.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => edit(activities[b.dataset.edit]); });
    if (params.add) edit();
    else if (me.studentId) syncEvents().then((n) => { if (n && root.contains(form)) redraw(); }).catch(() => {});

    root.querySelector('#sendCv').onclick = () => openModal({
        title: 'Gửi xin xác nhận',
        html: `<form id="pick" class="stack"><p class="small muted" style="margin:0;">Họ tên, mã sinh viên và các mục được chọn sẽ gửi lên máy chủ, tự xóa sau 180 ngày. Nhớ mang minh chứng gốc cho cán bộ.</p>
            <div class="form-grid"><div class="field"><label>Họ và tên *</label><input class="input" name="name" required value="${esc(me.name || (profile.fullName === 'Sinh viên UED' ? '' : profile.fullName))}" ${me.name ? 'readonly' : ''}></div>
            <div class="field"><label>Mã sinh viên *</label><input class="input" name="studentId" required value="${esc(me.studentId || profile.studentId || '')}" ${me.name ? 'readonly' : ''}></div>
            <div class="field"><label>Lớp sinh hoạt</label><input class="input" name="className" value="${esc(profile.className || '')}"></div>
            <div class="field"><label>Khoa</label><input class="input" name="faculty" value="${esc(profile.faculty || '')}"></div></div>
            ${activities.map((a, i) => `<label class="check-row"><input type="checkbox" name="i" value="${i}" ${confirmed.has(a.activityId) || isWaiting(a) ? '' : 'checked'} ${isWaiting(a) ? 'disabled' : ''}><span>${esc(a.title)}${confirmed.has(a.activityId) ? ' <span class="xs muted">(đã xác nhận)</span>' : isWaiting(a) ? ' <span class="xs muted">(đang chờ duyệt)</span>' : ''}</span></label>`).join('')}
            <button class="btn btn-primary">Gửi xin xác nhận</button></form>`,
        onMount: (box) => {
            box.querySelector('#pick').onsubmit = async (e) => {
                e.preventDefault();
                const f = new FormData(e.target);
                const items = f.getAll('i').map((i) => activities[i]).map((a) => ({ type: a.type, title: a.title, org: a.org, role: a.role, date: dateVn(a.date), ...(a.eventId && { eventId: a.eventId }) }));
                if (!items.length) { toast('Chọn ít nhất một hoạt động.', 'warning'); return; }
                const btn = e.target.querySelector('.btn-primary');
                btn.disabled = true;
                try {
                    const who = Object.fromEntries(['name', 'studentId', 'className', 'faculty'].map((k) => [k, f.get(k)]));
                    const made = await hubApi('cv', { method: 'POST', body: { ...who, items } });
                    await putItem('hub_requests', { requestId: `cv:${made.id}`, kind: 'cv', id: made.id, ownerKey: made.ownerKey, count: items.length, items }, true);
                    closeModal(); toast('Đã gửi. Bấm Cập nhật để xem kết quả.', 'success'); redraw();
                } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
            };
        },
    });
    root.querySelectorAll('[data-poll]').forEach((b) => {
        b.onclick = async () => {
            const r = cvReq[b.dataset.poll];
            b.disabled = true;
            try {
                const { result } = await refresh(r);
                if (result.status === 'pending') { toast('Cán bộ chưa duyệt xong.', 'warning'); b.disabled = false; } else redraw();
            } catch (e) { toast(e.message, 'error'); b.disabled = false; }
        };
    });

    root.querySelectorAll('[data-undo]').forEach((b) => {
        b.onclick = async () => {
            const r = cvReq[b.dataset.undo];
            if (!await confirmDialog('Rút lại yêu cầu?', 'Cán bộ sẽ không thấy yêu cầu này nữa. Bạn có thể sửa hoạt động rồi gửi lại.', 'Rút lại')) return;
            try {
                // Vừa được duyệt xong thì giữ lại, vì xóa đi là mất luôn mã xác nhận.
                const { result } = await refresh(r).catch((e) => { if (e.status === 404) return { result: null }; throw e; });
                if (result && result.status !== 'pending') { toast('Cán bộ vừa duyệt xong yêu cầu này.', 'warning'); redraw(); return; }
                if (result) await hubApi(`cv/${r.id}`, { method: 'DELETE', key: r.ownerKey });
                if (!r.remoteOnly) await deleteItem('hub_requests', r.requestId);
                await redraw(); toast('Đã rút lại.', 'success');
            } catch (e) { toast(e.message, 'error'); }
        };
    });

    const form = root.querySelector('#cvForm');
    const saveCv = async () => {
        const f = new FormData(form);
        const next = { ...Object.fromEntries(f), showCpa: f.has('showCpa'), onlyConfirmed: f.has('onlyConfirmed') };
        await putItem('student_profile', { ...(await getProfile()), cv: next }, true);
        return next;
    };
    form.onsubmit = async (e) => { e.preventDefault(); await saveCv(); toast('Đã lưu thông tin CV.', 'success'); };
    root.querySelector('#printCv').onclick = async () => {
        const c = await saveCv();
        const list = activities.filter((a) => typeOf(a.type).cv && (!c.onlyConfirmed || confirmed.has(a.activityId)));
        printPaper(cvPaper(profile, c, list, confirmed, stats), `CV ${profile.fullName}`);
    };
}

function cvPaper(p, c, list, confirmed, stats) {
    const order = ['Kinh nghiệm giảng dạy', 'Nghiên cứu và học thuật', 'Thành tích', 'Vai trò và trách nhiệm', 'Hoạt động', 'Chứng chỉ'];
    // Mỗi lần duyệt có một mã riêng nên CV có thể mang nhiều mã.
    const codes = [...new Map(list.filter((a) => confirmed.get(a.activityId)).map((a) => [confirmed.get(a.activityId).code, confirmed.get(a.activityId)])).values()];
    const mark = (a) => { const n = codes.findIndex((x) => x.code === confirmed.get(a.activityId)?.code); return n < 0 ? '' : ` <sup class="cv-mark">✓${codes.length > 1 ? n + 1 : ''}</sup>`; };
    const block = (title, html) => (html ? `<h2>${title}</h2>${html}` : '');
    return `<div class="cv">
        <header><h1>${esc(p.fullName)}</h1>${c.headline ? `<p class="cv-role">${esc(c.headline)}</p>` : ''}
            <p>${[c.phone, c.email, c.address].filter(Boolean).map(esc).join(' | ')}</p></header>
        ${c.about ? `<p>${esc(c.about)}</p>` : ''}
        ${block('Học vấn', `<div class="cv-item"><strong>Trường Đại học Sư phạm – Đại học Đà Nẵng</strong><span>Khóa ${esc(String(p.cohort || '').replace(/^K/, ''))}</span></div><p>${[p.major && `Ngành ${esc(p.major)}`, c.showCpa && stats.cpa !== null && `điểm tích lũy ${formatVnNumber(stats.cpa)}/4`].filter(Boolean).join(', ')}</p>`)}
        ${order.map((group) => block(group, list.filter((a) => typeOf(a.type).cv === group).map((a) => `<div class="cv-item"><strong>${esc(a.title)}${mark(a)}</strong><span>${esc(String(a.date || '').slice(0, 7).split('-').reverse().join('/'))}</span></div><p>${[a.role, a.org].filter(Boolean).map(esc).join(', ')}${a.note ? `${a.role || a.org ? '. ' : ''}${esc(a.note)}` : ''}</p>`).join(''))).join('')}
        ${block('Kỹ năng', c.skills ? `<p>${esc(c.skills)}</p>` : '')}
        ${codes.length ? `<footer>${codes.map((r, i) => `<div><img alt="" src="${qr(`${webOrigin()}/xac-nhan/${r.code}`)}"><p>${codes.length > 1 ? `✓${i + 1}` : '✓'} Mục có dấu này được ${esc(r.officer)}, ${esc(r.unit)} xác nhận ngày ${dateVn(r.decidedAt)}.<br>Kiểm tra: ${esc(webOrigin().replace(/^https?:\/\//, ''))}/xac-nhan/${r.code}</p></div>`).join('')}</footer>` : ''}
    </div>`;
}

function qr(text) {
    const q = window.qrcode(0, 'M');
    q.addData(text);
    q.make();
    return q.createDataURL(4, 0);
}
