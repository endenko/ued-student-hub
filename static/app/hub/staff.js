/** Cổng cán bộ: rà soát học vụ theo tệp QLHT, xác nhận hồ sơ, trả lời câu hỏi. */
import { esc, icon, renderIcons, toast } from '../ui.js';
import { formatVnNumber } from '../calc-engine.js';
import { downloadCsv } from './conduct.js';
import { dateVn, hubApi, webOrigin } from './data.js';
import { ACTIVITY_TYPES } from './drl-rubric.js';
import { assessRisk, cohortYear } from './risk-engine.js';
import { readTable, toStudents } from './table-file.js';

const KEY = 'hub_staff_key';
const ME = 'hub_staff_me';
const LEVELS = { critical: ['Khẩn', 'red'], high: ['Cao', 'orange'], medium: ['Để ý', 'yellow'], ok: ['Bình thường', 'green'], unknown: ['Thiếu dữ liệu', 'muted'] };
// Kết quả quét chỉ nằm trong bộ nhớ trang, tải lại là mất.
let scan = null;

export async function renderStaff(root, navigate, params = {}) {
    const tab = ['scan', 'cv', 'tickets'].includes(params.tab) ? params.tab : 'scan';
    const key = sessionStorage.getItem(KEY) || '';
    const me = JSON.parse(localStorage.getItem(ME) || '{}');
    root.innerHTML = `<section class="hero-blue"><div class="hero-top-row"><div><div class="hero-meta">Student Hub</div><h1 class="hero-title">Cổng cán bộ</h1></div>
        ${key ? '<button class="hero-pill-btn" id="out">Đăng xuất</button>' : ''}</div></section>
        <div class="segmented" style="margin-bottom:16px;">${[['scan', 'Rà soát học vụ'], ['cv', 'Xác nhận hồ sơ'], ['tickets', 'Câu hỏi sinh viên']].map(([k, l]) => `<button class="seg-btn ${k === tab ? 'active' : ''}" data-tab="${k}">${l}</button>`).join('')}</div><div id="body"></div>`;
    root.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => navigate('staff', { tab: b.dataset.tab }); });
    root.querySelector('#out')?.addEventListener('click', () => { sessionStorage.removeItem(KEY); navigate('staff', { tab }); });
    const body = root.querySelector('#body');
    if (tab === 'scan') { scanTab(body); return; }
    if (!key) { login(body, () => navigate('staff', { tab })); return; }
    let queue;
    try { queue = await hubApi('staff/queue', { staff: key }); } catch (e) {
        if (e.status === 403) sessionStorage.removeItem(KEY);
        login(body, () => navigate('staff', { tab }), e.message);
        return;
    }
    const reload = () => navigate('staff', { tab });
    if (tab === 'cv') cvTab(body, queue.cv, key, me, reload); else ticketTab(body, queue.tickets, key, me, reload);
}

function login(body, next, error = '') {
    body.innerHTML = `<form class="card stack" style="max-width:440px;"><strong>Nhập khóa cán bộ</strong>${error ? `<div class="error-strip">${esc(error)}</div>` : ''}
        <input class="input" type="password" name="key" autocomplete="off" required aria-label="Khóa cán bộ"><p class="small muted" style="margin:0;">Khóa do người quản trị hệ thống cấp, chỉ nhớ tới khi đóng tab. Đây không phải mật khẩu QLHT.</p><button class="btn btn-primary">Vào cổng</button></form>`;
    body.querySelector('form').onsubmit = (e) => { e.preventDefault(); sessionStorage.setItem(KEY, new FormData(e.target).get('key').trim()); next(); };
}

function scanTab(body) {
    body.innerHTML = `<section class="card stack" style="margin-bottom:16px;"><div class="row-between"><div style="max-width:560px;"><strong>Chọn tệp điểm xuất từ QLHT</strong>
            <p class="small muted" style="margin:4px 0 0;">Mỗi dòng một học phần, định dạng .xlsx hoặc .csv. Tệp được đọc ngay trên máy này, không tải lên máy chủ.</p></div>
            <div class="row"><label class="btn btn-primary">${icon('upload')} Chọn tệp<input type="file" accept=".xlsx,.csv,.txt" hidden id="file"></label><button class="btn btn-outline" id="sample">Tải tệp mẫu</button></div></div>
            <div class="form-grid"><div class="field"><label for="coh">Khóa, dùng khi tệp không có cột Khóa học</label><input class="input" id="coh" value="${esc(scan?.cohort || 'K2024')}"></div>
            <div class="field"><label for="cr">Số tín chỉ chương trình</label><input class="input" id="cr" type="number" min="60" max="250" value="${scan?.program || 130}"></div></div><div id="err"></div></section><div id="res"></div>`;
    const err = body.querySelector('#err');
    body.querySelector('#sample').onclick = () => downloadCsv('mau-diem-qlht.csv', [['Mã SV', 'Họ tên', 'Lớp', 'Khóa học', 'Email', 'Năm học', 'Học kỳ', 'Mã HP', 'Tên học phần', 'Số TC', 'Điểm hệ 10', 'Điểm chữ'],
        ['312400001', 'Nguyễn Văn Mẫu', '24SPT1', '2024', '', '2025-2026', '1', '00101201', 'Giải tích 1', 3, '3.2', 'F'], ['312400001', 'Nguyễn Văn Mẫu', '24SPT1', '2024', '', '2025-2026', '2', '00101202', 'Đại số tuyến tính', 3, '5.5', 'C'],
        ['312400002', 'Trần Thị Thử', '24SPT1', '2024', '', '2025-2026', '1', '00101201', 'Giải tích 1', 3, '8.6', 'A']]);
    body.querySelector('#file').onchange = async (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        err.innerHTML = '<p class="small" role="status">Đang đọc tệp…</p>';
        try {
            const { students, skipped } = toStudents(await readTable(file));
            const cohort = body.querySelector('#coh').value.trim();
            const program = Number(body.querySelector('#cr').value) || 130;
            const rows = students.map((s) => {
                const c = cohortYear(s.cohort) ? `K${cohortYear(s.cohort)}` : cohort;
                return { ...s, risk: assessRisk({ courses: s.courses, profile: { cohort: c, programCredits: program } }) };
            });
            const order = Object.keys(LEVELS);
            rows.sort((a, b) => order.indexOf(a.risk.level) - order.indexOf(b.risk.level) || (a.risk.stats.cpa ?? 9) - (b.risk.stats.cpa ?? 9));
            scan = { rows, skipped, cohort, program, file: file.name };
            err.innerHTML = '';
            draw();
        } catch (ex) { err.innerHTML = `<div class="error-strip">${esc(ex.message)}</div>`; }
    };
    renderIcons(body);
    if (scan) draw();

    function draw(level = '') {
        const n = (l) => scan.rows.filter((r) => r.risk.level === l).length;
        const list = scan.rows.filter((r) => !level || r.risk.level === level);
        const res = body.querySelector('#res');
        res.innerHTML = `<section class="card"><div class="card-title"><span>${scan.rows.length} sinh viên trong ${esc(scan.file)}</span><button class="btn btn-sm btn-soft" id="csv">${icon('download')} Tải danh sách</button></div>
            ${scan.skipped ? `<div class="warn-strip" style="margin-bottom:12px;">Bỏ qua ${scan.skipped} dòng thiếu mã SV, năm học, học kỳ hoặc số tín chỉ.</div>` : ''}
            <div class="row" style="gap:8px;margin-bottom:12px;"><button class="chip ${level ? '' : 'active'}" data-l="">Tất cả</button>${Object.entries(LEVELS).filter(([k]) => n(k)).map(([k, [l]]) => `<button class="chip ${level === k ? 'active' : ''}" data-l="${k}">${l}: ${n(k)}</button>`).join('')}</div>
            <div style="overflow-x:auto;"><table class="data-table"><thead><tr><th>Mức</th><th>Sinh viên</th><th>Lớp</th><th>Tích lũy</th><th>Tín chỉ</th><th>Lý do</th><th></th></tr></thead><tbody>
            ${list.slice(0, 300).map((r) => `<tr><td><span class="badge badge-${LEVELS[r.risk.level][1]}">${LEVELS[r.risk.level][0]}</span></td><td><strong>${esc(r.name)}</strong><br><span class="xs muted tabular">${esc(r.studentId)}</span></td><td>${esc(r.className)}</td><td class="tabular">${formatVnNumber(r.risk.stats.cpa)}</td><td class="tabular">${r.risk.stats.accumulatedCredits}</td><td>${r.risk.items.slice(0, 3).map((i) => esc(i.title)).join('<br>') || 'Không có'}</td><td>${r.email && r.risk.items.length ? `<a class="btn btn-sm btn-outline" href="${esc(mail(r))}">Soạn thư</a>` : ''}</td></tr>`).join('')}</tbody></table></div>
            ${list.length > 300 ? `<p class="small muted">Đang hiện 300 dòng đầu. Tệp tải về có đủ ${list.length} dòng.</p>` : ''}
            <p class="xs muted" style="margin:12px 0 0;">Kết quả tính theo ngưỡng của quy chế trên dữ liệu trong tệp. Cán bộ kiểm tra lại trước khi thông báo chính thức.</p></section>`;
        renderIcons(res);
        res.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => draw(b.dataset.l); });
        res.querySelector('#csv').onclick = () => downloadCsv('ra-soat-hoc-vu.csv', [['Mức', 'Mã SV', 'Họ tên', 'Lớp', 'Điểm tích lũy', 'Tín chỉ tích lũy', 'Tín chỉ nợ', 'Số lần thuộc diện cảnh báo', 'Lý do'], ...list.map((r) => [LEVELS[r.risk.level][0], r.studentId, r.name, r.className, formatVnNumber(r.risk.stats.cpa), r.risk.stats.accumulatedCredits, r.risk.stats.debtCredits, r.risk.warned, r.risk.items.map((i) => `${i.title}: ${i.why}`).join(' | ')])]);
    }
}

function mail(r) {
    const text = `Chào ${r.name},\n\nNhà trường rà soát kết quả học tập và thấy một số điểm em cần chú ý:\n${r.risk.items.slice(0, 4).map((i) => `- ${i.title}. ${i.action}`).join('\n')}\n\nEm liên hệ giảng viên đồng hành hoặc Phòng Công tác sinh viên để được hỗ trợ.`;
    return `mailto:${encodeURIComponent(r.email).replace('%40', '@')}?subject=${encodeURIComponent('Nhắc sớm về kết quả học tập')}&body=${encodeURIComponent(text)}`;
}

function remember(form) {
    const f = new FormData(form);
    const me = { officer: f.get('officer')?.trim() || '', unit: f.get('unit')?.trim() || JSON.parse(localStorage.getItem(ME) || '{}').unit || '' };
    localStorage.setItem(ME, JSON.stringify(me));
    return me;
}

function cvTab(body, list, key, me, reload) {
    const rows = [...list].sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1));
    const label = { pending: ['Chờ duyệt', 'orange'], done: ['Đã duyệt', 'green'], revoked: ['Đã thu hồi', 'muted'] };
    body.innerHTML = rows.map((r, i) => `<form class="card stack" data-i="${i}" style="margin-bottom:14px;"><div class="row-between"><div><strong>${esc(r.name)}</strong> <span class="muted tabular">${esc(r.studentId)}</span><div class="small muted">${esc([r.className, r.faculty].filter(Boolean).join(', '))} gửi ngày ${dateVn(r.createdAt)}</div></div><span class="badge badge-${label[r.status][1]}">${label[r.status][0]}</span></div>
        ${r.items.map((it, k) => `<div class="file-row"><strong>${esc(it.title)}</strong><div class="small muted">${esc([ACTIVITY_TYPES.find((t) => t.id === it.type)?.label, it.role, it.org, it.date].filter(Boolean).join(', '))}</div>
            <div class="row" style="margin-top:6px;"><label class="row" style="gap:5px;"><input type="radio" name="d${k}" value="confirmed" required ${it.decision === 'confirmed' ? 'checked' : ''}> Xác nhận</label><label class="row" style="gap:5px;"><input type="radio" name="d${k}" value="rejected" ${it.decision === 'rejected' ? 'checked' : ''}> Từ chối</label><input class="input" name="r${k}" style="flex:1;min-width:160px;" maxlength="200" placeholder="Lý do nếu từ chối" aria-label="Lý do" value="${esc(it.reason || '')}"></div></div>`).join('')}
        <div class="form-grid"><div class="field"><label>Cán bộ xác nhận</label><input class="input" name="officer" required value="${esc(r.officer || me.officer || '')}"></div><div class="field"><label>Đơn vị</label><input class="input" name="unit" required value="${esc(r.unit || me.unit || 'Phòng Công tác sinh viên')}"></div></div>
        <div class="row-between"><span class="small">${r.code ? `<a target="_blank" rel="noopener" href="${webOrigin()}/xac-nhan/${esc(r.code)}">Trang kiểm tra ${esc(r.code)}</a>` : ''}</span><span class="row">${r.code ? '<button type="button" class="btn btn-danger" data-revoke>Thu hồi</button>' : ''}<button class="btn btn-primary">${r.status === 'pending' ? 'Lưu kết quả duyệt' : 'Duyệt lại, cấp mã mới'}</button></span></div></form>`).join('')
        || '<div class="card empty-state"><h4>Không có hồ sơ chờ</h4><p>Hồ sơ sinh viên gửi xin xác nhận sẽ hiện ở đây.</p></div>';
    body.querySelectorAll('form').forEach((form) => {
        const r = rows[form.dataset.i];
        form.onsubmit = async (e) => {
            e.preventDefault();
            const f = new FormData(form);
            const decisions = r.items.map((_, k) => ({ decision: f.get(`d${k}`), reason: f.get(`r${k}`) }));
            try { await hubApi(`staff/cv/${r.id}`, { method: 'POST', staff: key, body: { ...remember(form), decisions } }); toast('Đã lưu kết quả duyệt.', 'success'); reload(); } catch (ex) { toast(ex.message, 'error'); }
        };
        form.querySelector('[data-revoke]')?.addEventListener('click', async () => {
            try { await hubApi(`staff/cv/${r.id}/revoke`, { method: 'POST', staff: key, body: {} }); toast('Đã thu hồi. Mã trên CV không còn hiệu lực.', 'success'); reload(); } catch (ex) { toast(ex.message, 'error'); }
        });
    });
}

function ticketTab(body, list, key, me, reload) {
    const rows = [...list].sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1));
    const offices = { 'dao-tao': 'Phòng Đào tạo', ctsv: 'Phòng Công tác sinh viên', 'tai-chinh': 'Phòng Kế hoạch – Tài chính', 'khao-thi': 'Phòng Khảo thí', khoa: 'Khoa', khac: 'Chưa rõ nơi nhận' };
    body.innerHTML = rows.map((r, i) => `<form class="card stack" data-i="${i}" style="margin-bottom:14px;"><div class="row-between"><span class="small muted">${offices[r.office]}, ngày ${dateVn(r.createdAt)}, ${r.anonymous ? 'ẩn danh' : esc([r.name, r.studentId].filter(Boolean).join(' '))}</span><span class="badge badge-${r.status === 'open' ? 'orange' : 'green'}">${r.status === 'open' ? 'Chưa trả lời' : 'Đã trả lời'}</span></div>
        <p style="margin:0;white-space:pre-line;font-size:16px;">${esc(r.question)}</p><div class="field"><label>Trả lời</label><textarea class="textarea" name="text" rows="3" required maxlength="4000">${esc(r.answer?.text || '')}</textarea></div>
        <div class="row-between"><input class="input" name="officer" required style="max-width:260px;" placeholder="Tên cán bộ" aria-label="Tên cán bộ" value="${esc(r.answer?.by || me.officer || '')}"><button class="btn btn-primary">Gửi trả lời</button></div></form>`).join('')
        || '<div class="card empty-state"><h4>Chưa có câu hỏi nào</h4><p>Câu hỏi sinh viên gửi từ trợ lý sẽ hiện ở đây.</p></div>';
    body.querySelectorAll('form').forEach((form) => {
        form.onsubmit = async (e) => {
            e.preventDefault();
            const { officer } = remember(form);
            try { await hubApi(`staff/tickets/${rows[form.dataset.i].id}`, { method: 'POST', staff: key, body: { text: new FormData(form).get('text'), by: officer } }); toast('Đã gửi trả lời.', 'success'); reload(); } catch (ex) { toast(ex.message, 'error'); }
        };
    });
}
