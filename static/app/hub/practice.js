/** Sổ thực tập sư phạm: ghi từng buổi dự giờ, tập giảng, lên lớp, chủ nhiệm rồi in thành báo cáo. */
import { deleteItem, getAll, getById, getProfile, putItem, uid } from '../db.js';
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { localIso } from './agenda.js';
import { dateVn, printPaper } from './data.js';

export const KINDS = { observe: ['Dự giờ', 'eye'], rehearse: ['Tập giảng', 'mic'], teach: ['Lên lớp', 'presentation'], homeroom: ['Chủ nhiệm', 'users'], other: ['Việc khác', 'clipboard-list'] };
const sum = (list, k) => list.filter((x) => x.kind === k).reduce((n, x) => n + (Number(x.periods) || 0), 0);

export async function renderPractice(root, navigate) {
    const [rows, setup, profile] = await Promise.all([getAll('practice_logs'), getById('app_settings', 'practice'), getProfile()]);
    const info = setup || { goals: {} };
    const list = rows.sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt));
    const again = () => renderPractice(root, navigate);
    let only = '';
    root.innerHTML = `<section class="hero-blue"><div class="hero-meta">${esc(info.school || 'Kiến tập, thực tập')}</div><h1 class="hero-title">Sổ thực tập sư phạm</h1><p class="small" style="margin:6px 0 12px;opacity:.92;">${info.from ? `Từ ${dateVn(info.from)}${info.to ? ` đến ${dateVn(info.to)}` : ''}${info.mentor ? `, hướng dẫn: ${esc(info.mentor)}` : ''}` : 'Ghi lại từng buổi ở trường phổ thông, cuối đợt in thành báo cáo.'}</p>
            <div class="row"><button class="btn btn-yellow" id="pNew">${icon('plus')} Ghi một buổi</button><button class="hero-pill-btn" id="pSet">${icon('school')} Thông tin đợt</button><button class="hero-pill-btn" id="pPlan">${icon('clipboard-pen')} Giáo án</button>${list.length ? `<button class="hero-pill-btn" id="pPrint">${icon('printer')} In báo cáo</button>` : ''}</div></section>
        <div class="grid grid-4 kpi-pair" style="margin-bottom:14px;">${Object.entries(KINDS).slice(0, 4).map(([k, [name]]) => { const n = sum(list, k); const goal = Number(info.goals?.[k]) || 0; return `<div class="kpi-card"><div class="kpi-label">${name}</div><div class="kpi-val tabular">${n}<span class="small muted">${goal ? ` / ${goal}` : ''} tiết</span></div>${goal ? `<div class="progress-track" style="margin-top:8px;"><div class="progress-fill" style="width:${Math.min(100, (n / goal) * 100)}%;"></div></div>` : ''}</div>`; }).join('')}</div>
        ${list.length ? `<div class="segmented" style="margin-bottom:14px;"><button class="seg-btn active" data-k="">Tất cả</button>${Object.entries(KINDS).filter(([k]) => list.some((x) => x.kind === k)).map(([k, [name]]) => `<button class="seg-btn" data-k="${k}">${name}</button>`).join('')}</div>` : ''}<div class="stack" id="pList"></div>`;
    const draw = () => {
        const box = root.querySelector('#pList');
        box.innerHTML = list.filter((x) => !only || x.kind === only).map((x) => `<article class="card pr-card"><div class="row-between"><div class="row"><span class="quick-icon">${icon(KINDS[x.kind]?.[1] || 'clipboard-list')}</span><div><strong>${esc(x.title)}</strong><br><span class="small muted">${[KINDS[x.kind]?.[0], dateVn(x.date), x.cls && `lớp ${x.cls}`, x.periods && `${x.periods} tiết`, x.teacher].filter(Boolean).map(esc).join(', ')}</span></div></div><button class="btn btn-outline btn-sm" data-edit="${esc(x.logId)}">Sửa</button></div>
            ${x.good ? `<p><b>Học được:</b> ${esc(x.good)}</p>` : ''}${x.fix ? `<p><b>Cần sửa:</b> ${esc(x.fix)}</p>` : ''}</article>`).join('')
            || `<div class="card empty-state"><div class="empty-icon">${icon('presentation')}</div><h4>Chưa ghi buổi nào</h4><p>Mỗi buổi dự giờ hay lên lớp, ghi vài dòng về điều học được và điều cần sửa. Cuối đợt bạn có sẵn nội dung để viết báo cáo.</p></div>`;
        renderIcons(root);
        box.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => form(list.find((x) => x.logId === b.dataset.edit)); });
    };
    const form = (x) => openModal({
        title: x ? 'Sửa buổi đã ghi' : 'Ghi một buổi',
        html: `<form id="pForm" class="stack"><div class="form-grid">
            <div class="field"><label>Loại</label><select class="select" name="kind">${Object.entries(KINDS).map(([k, [name]]) => `<option value="${k}" ${x?.kind === k ? 'selected' : ''}>${name}</option>`).join('')}</select></div>
            <div class="field"><label>Ngày</label><input class="input tabular" type="date" name="date" required value="${esc(x?.date || localIso())}"></div>
            <div class="field" style="grid-column:1/-1;"><label>Bài dạy hoặc việc đã làm</label><input class="input" name="title" required maxlength="160" value="${esc(x?.title || '')}" placeholder="Tin học 10, bài 5: Kiểu dữ liệu"></div>
            <div class="field"><label>Lớp</label><input class="input" name="cls" maxlength="20" value="${esc(x?.cls || '')}" placeholder="10A3"></div>
            <div class="field"><label>Số tiết</label><input class="input tabular" type="number" name="periods" min="0" max="12" value="${esc(x?.periods ?? 1)}"></div>
            <div class="field" style="grid-column:1/-1;"><label>Giáo viên dạy hoặc hướng dẫn</label><input class="input" name="teacher" maxlength="80" value="${esc(x?.teacher || '')}"></div></div>
            <div class="field"><label>Điều học được</label><textarea class="textarea" name="good" rows="3" maxlength="2000" placeholder="Cách vào bài, cách đặt câu hỏi, cách giữ trật tự">${esc(x?.good || '')}</textarea></div>
            <div class="field"><label>Điều cần sửa, góp ý nhận được</label><textarea class="textarea" name="fix" rows="3" maxlength="2000">${esc(x?.fix || '')}</textarea></div>
            <p class="small muted" style="margin:0;">Đừng ghi họ tên học sinh.</p>
            <div class="row-between">${x ? `<button type="button" class="btn btn-danger" id="pDel">${icon('trash-2')} Xóa</button>` : '<span></span>'}<button class="btn btn-primary">Lưu</button></div></form>`,
        onMount(m) {
            m.querySelector('#pDel')?.addEventListener('click', async () => { if (await confirmDialog('Xóa buổi này', `Xóa "${x.title}" khỏi sổ?`, 'Xóa', true)) { await deleteItem('practice_logs', x.logId); again(); } });
            m.querySelector('#pForm').onsubmit = async (e) => {
                e.preventDefault();
                const v = Object.fromEntries([...new FormData(e.target)].map(([k, t]) => [k, t.trim()]));
                await putItem('practice_logs', { ...x, ...v, logId: x?.logId || uid('pr'), periods: Number(v.periods) || 0 });
                closeModal();
                toast('Đã lưu vào sổ.', 'success');
                again();
            };
        },
    });
    draw();
    root.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { only = b.dataset.k; root.querySelectorAll('[data-k]').forEach((y) => y.classList.toggle('active', y === b)); draw(); }; });
    root.querySelector('#pPlan').onclick = () => navigate('lessons');
    root.querySelector('#pNew').onclick = () => form();
    root.querySelector('#pSet').onclick = () => openModal({
        title: 'Thông tin đợt thực tập',
        html: `<form id="sForm" class="stack"><div class="field"><label>Trường phổ thông</label><input class="input" name="school" maxlength="120" value="${esc(info.school || '')}"></div><div class="field"><label>Giáo viên hướng dẫn</label><input class="input" name="mentor" maxlength="80" value="${esc(info.mentor || '')}"></div>
            <div class="form-grid"><div class="field"><label>Từ ngày</label><input class="input" type="date" name="from" value="${esc(info.from || '')}"></div><div class="field"><label>Đến ngày</label><input class="input" type="date" name="to" value="${esc(info.to || '')}"></div></div>
            <p class="small muted" style="margin:0;">Số tiết cần đạt, xem trong kế hoạch thực tập của khoa. Để trống nếu chưa biết.</p>
            <div class="form-grid">${Object.entries(KINDS).slice(0, 4).map(([k, [name]]) => `<div class="field"><label>${name} (tiết)</label><input class="input tabular" type="number" min="0" max="200" name="g_${k}" value="${esc(info.goals?.[k] || '')}"></div>`).join('')}</div><button class="btn btn-primary">Lưu</button></form>`,
        onMount(m) {
            m.querySelector('#sForm').onsubmit = async (e) => {
                e.preventDefault();
                const v = Object.fromEntries(new FormData(e.target));
                if (v.from && v.to && v.to < v.from) return toast('Ngày kết thúc phải sau ngày bắt đầu.', 'warning');
                await putItem('app_settings', { settingId: 'practice', school: v.school.trim(), mentor: v.mentor.trim(), from: v.from, to: v.to, goals: Object.fromEntries(Object.keys(KINDS).map((k) => [k, Number(v[`g_${k}`]) || 0])) }, true);
                closeModal();
                again();
            };
        },
    });
    root.querySelector('#pPrint')?.addEventListener('click', () => printPaper(practicePaper(list, info, profile), 'So thuc tap su pham'));
}

export const practicePaper = (list, info, p) => `<div class="pr-paper"><h1>NHẬT KÝ THỰC TẬP SƯ PHẠM</h1>
    <p>Sinh viên: <b>${esc(p?.fullName || '')}</b>${p?.studentId ? `, mã số ${esc(p.studentId)}` : ''}${p?.major ? `, ngành ${esc(p.major)}` : ''}<br>Trường thực tập: ${esc(info.school || '')}<br>Giáo viên hướng dẫn: ${esc(info.mentor || '')}${info.from ? `<br>Thời gian: ${dateVn(info.from)}${info.to ? ` đến ${dateVn(info.to)}` : ''}` : ''}</p>
    <p>Tổng số tiết: ${Object.entries(KINDS).filter(([k]) => sum(list, k)).map(([k, [name]]) => `${name.toLowerCase()} ${sum(list, k)}`).join(', ')}.</p>
    <table><thead><tr><th>Ngày</th><th>Loại</th><th>Nội dung</th><th>Lớp</th><th>Tiết</th><th>Học được</th><th>Cần sửa</th></tr></thead><tbody>${[...list].reverse().map((x) => `<tr><td>${dateVn(x.date)}</td><td>${KINDS[x.kind]?.[0] || ''}</td><td>${esc(x.title)}</td><td>${esc(x.cls || '')}</td><td>${esc(x.periods || '')}</td><td>${esc(x.good || '')}</td><td>${esc(x.fix || '')}</td></tr>`).join('')}</tbody></table>
    <div class="signatures"><div>Giáo viên hướng dẫn<br><br><br><br></div><div>Sinh viên<br><br><br><br>${esc(p?.fullName || '')}</div></div><p><i>Bản tự ghi của sinh viên, không thay mẫu báo cáo của khoa.</i></p></div>`;
