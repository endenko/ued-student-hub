/** Việc của cán bộ: rà soát học vụ theo tệp QLHT, xác nhận hồ sơ, trả lời câu hỏi. */
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { formatVnNumber } from '../calc-engine.js';
import { downloadCsv } from './conduct.js';
import { dateVn, hubApi, webOrigin } from './data.js';
import { ACTIVITY_TYPES } from './drl-rubric.js';
import { LEVELS, whenVn } from './portal-ui.js';
import { assessRisk, cohortYear } from './risk-engine.js';
import { readTable, toStudents } from './table-file.js';

// Kết quả quét chỉ nằm trong bộ nhớ trang, tải lại là mất.
let scan = null;

/** Rà soát tệp điểm ngay trên máy, không cần đăng nhập và không gửi gì đi. */
export async function renderStaff(root) {
    root.innerHTML = '<section class="hero-blue"><h1 class="hero-title">Rà soát tệp điểm</h1></section><div id="body"></div>';
    scanTab(root.querySelector('#body'));
}

export function scanTab(body, { upload, grant } = {}) {
    body.innerHTML = `<section class="card stack" style="margin-bottom:16px;"><div class="row-between"><div style="max-width:560px;"><strong>Chọn tệp điểm xuất từ QLHT</strong>
            <p class="small muted" style="margin:4px 0 0;">Mỗi dòng một học phần, định dạng .xlsx hoặc .csv. Tệp được đọc ngay trên máy này. Điểm từng môn không gửi lên máy chủ.</p></div>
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
        res.innerHTML = `<section class="card"><div class="card-title"><span>${scan.rows.length} sinh viên trong ${esc(scan.file)}</span><span class="row">${upload ? `<button class="btn btn-sm btn-primary" id="up">${icon('database')} Lưu vào hệ thống</button><button class="btn btn-sm btn-outline" id="grant">${icon('user-plus')} Cấp tài khoản</button>` : ''}<button class="btn btn-sm btn-soft" id="csv">${icon('download')} Tải danh sách</button></span></div><div id="upState" role="status"></div>
            ${scan.skipped ? `<div class="warn-strip" style="margin-bottom:12px;">Bỏ qua ${scan.skipped} dòng thiếu mã SV, năm học, học kỳ hoặc số tín chỉ.</div>` : ''}
            <div class="row" style="gap:8px;margin-bottom:12px;"><button class="chip ${level ? '' : 'active'}" data-l="">Tất cả</button>${Object.entries(LEVELS).filter(([k]) => n(k)).map(([k, [l]]) => `<button class="chip ${level === k ? 'active' : ''}" data-l="${k}">${l}: ${n(k)}</button>`).join('')}</div>
            <div style="overflow-x:auto;"><table class="data-table"><thead><tr><th>Mức</th><th>Sinh viên</th><th>Lớp</th><th>Tích lũy</th><th>Tín chỉ</th><th>Lý do</th><th></th></tr></thead><tbody>
            ${list.slice(0, 300).map((r) => `<tr><td><span class="badge badge-${LEVELS[r.risk.level][1]}">${LEVELS[r.risk.level][0]}</span></td><td><strong>${esc(r.name)}</strong><br><span class="xs muted tabular">${esc(r.studentId)}</span></td><td>${esc(r.className)}</td><td class="tabular">${formatVnNumber(r.risk.stats.cpa)}</td><td class="tabular">${r.risk.stats.accumulatedCredits}</td><td>${r.risk.items.slice(0, 3).map((i) => esc(i.title)).join('<br>') || 'Không có'}</td><td>${r.email && r.risk.items.length ? `<a class="btn btn-sm btn-outline" href="${esc(mail(r))}">Soạn thư</a>` : ''}</td></tr>`).join('')}</tbody></table></div>
            ${list.length > 300 ? `<p class="small muted">Đang hiện 300 dòng đầu. Tệp tải về có đủ ${list.length} dòng.</p>` : ''}
            <p class="xs muted" style="margin:12px 0 0;">Kết quả tính theo ngưỡng của quy chế trên dữ liệu trong tệp. Cán bộ kiểm tra lại trước khi thông báo chính thức.</p></section>`;
        renderIcons(res);
        res.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => draw(b.dataset.l); });
        const run = async (work, title, text, action) => {
            if (!await confirmDialog(title, text, action)) return;
            const state = res.querySelector('#upState');
            const buttons = res.querySelectorAll('#up, #grant');
            buttons.forEach((b) => { b.disabled = true; });
            try { await work(scan, (m) => { state.textContent = m; }); } catch (ex) { toast(ex.message, 'error'); }
            state.textContent = '';
            buttons.forEach((b) => { b.disabled = false; });
        };
        res.querySelector('#up')?.addEventListener('click', () => run(upload, 'Lưu vào hệ thống?', `Lưu mã SV, họ tên, lớp, khoa, mức học vụ, điểm tích lũy, số tín chỉ và lý do của ${scan.rows.length} sinh viên. Giảng viên phụ trách lớp sẽ xem được.`, 'Lưu'));
        res.querySelector('#grant')?.addEventListener('click', () => run(grant, 'Cấp tài khoản sinh viên?', `Tạo tài khoản cho ${scan.rows.length} sinh viên với tên đăng nhập là mã SV. Mật khẩu tạm nằm trong tệp tải về, hãy giữ kín.`, 'Tạo tài khoản'));
        res.querySelector('#csv').onclick = () => downloadCsv('ra-soat-hoc-vu.csv', [['Mức', 'Mã SV', 'Họ tên', 'Lớp', 'Điểm tích lũy', 'Tín chỉ tích lũy', 'Tín chỉ nợ', 'Số lần thuộc diện cảnh báo', 'Lý do'], ...list.map((r) => [LEVELS[r.risk.level][0], r.studentId, r.name, r.className, formatVnNumber(r.risk.stats.cpa), r.risk.stats.accumulatedCredits, r.risk.stats.debtCredits, r.risk.warned, r.risk.items.map((i) => `${i.title}: ${i.why}`).join(' | ')])]);
    }
}

function mail(r) {
    const text = `Chào ${r.name},\n\nNhà trường rà soát kết quả học tập và thấy một số điểm em cần chú ý:\n${r.risk.items.slice(0, 4).map((i) => `- ${i.title}. ${i.action}`).join('\n')}\n\nEm liên hệ giảng viên đồng hành hoặc Phòng Công tác sinh viên để được hỗ trợ.`;
    return `mailto:${encodeURIComponent(r.email).replace('%40', '@')}?subject=${encodeURIComponent('Nhắc sớm về kết quả học tập')}&body=${encodeURIComponent(text)}`;
}

export function cvTab(body, list, reload) {
    const rows = [...list].sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1));
    const label = { pending: ['Chờ duyệt', 'orange'], done: ['Đã duyệt', 'green'], revoked: ['Đã thu hồi', 'muted'] };
    body.innerHTML = rows.map((r, i) => `<form class="card stack" data-i="${i}" style="margin-bottom:14px;"><div class="row-between"><div><strong>${esc(r.name)}</strong> <span class="muted tabular">${esc(r.studentId)}</span><div class="small muted">${esc([r.className, r.faculty].filter(Boolean).join(', '))} gửi ngày ${dateVn(r.createdAt)}</div>${r.verified ? '' : '<div class="small muted">Gửi khi chưa đăng nhập: đối chiếu thẻ sinh viên trước khi xác nhận.</div>'}${r.revoked ? `<div class="small muted">${esc(r.revoked.by)} thu hồi lúc ${whenVn(r.revoked.at)}: ${esc(r.revoked.reason)}</div>` : ''}</div><span class="badge badge-${label[r.status][1]}">${label[r.status][0]}</span></div>
        ${r.items.map((it, k) => `<div class="file-row"><strong>${esc(it.title)}</strong><div class="small muted">${esc([ACTIVITY_TYPES.find((t) => t.id === it.type)?.label, it.role, it.org, it.date].filter(Boolean).join(', '))}</div>${it.event ? `<div class="small" style="color:var(--green-text);">${icon('badge-check')} Hệ thống có ghi sinh viên này đã dự: ${esc(it.event.title)}, ${esc(it.event.org)}, ngày ${dateVn(it.event.start)}</div>` : ''}
            <div class="row" style="margin-top:6px;"><label class="row" style="gap:5px;"><input type="radio" name="d${k}" value="confirmed" required ${it.decision === 'confirmed' ? 'checked' : ''}> Xác nhận</label><label class="row" style="gap:5px;"><input type="radio" name="d${k}" value="rejected" ${it.decision === 'rejected' ? 'checked' : ''}> Từ chối</label><input class="input" name="r${k}" style="flex:1;min-width:160px;" maxlength="200" placeholder="Lý do nếu từ chối" aria-label="Lý do" value="${esc(it.reason || '')}"></div></div>`).join('')}
        <div class="row-between"><span class="small">${r.code ? `<a target="_blank" rel="noopener" href="${webOrigin()}/xac-nhan/${esc(r.code)}">Trang kiểm tra ${esc(r.code)}</a>` : ''}</span><span class="row">${r.code ? '<button type="button" class="btn btn-danger" data-revoke>Thu hồi</button>' : ''}<button class="btn btn-primary">${r.status === 'pending' ? 'Lưu kết quả duyệt' : 'Duyệt lại, cấp mã mới'}</button></span></div></form>`).join('')
        || '<div class="card empty-state"><h4>Không có hồ sơ chờ</h4><p>Hồ sơ sinh viên gửi xin xác nhận sẽ hiện ở đây.</p></div>';
    body.querySelectorAll('form').forEach((form) => {
        const r = rows[form.dataset.i];
        form.onsubmit = async (e) => {
            e.preventDefault();
            const f = new FormData(form);
            const decisions = r.items.map((_, k) => ({ decision: f.get(`d${k}`), reason: f.get(`r${k}`) }));
            try { await hubApi(`staff/cv/${r.id}`, { method: 'POST', body: { seen: r.decidedAt || '', decisions } }); toast('Đã lưu kết quả duyệt.', 'success'); reload(); } catch (ex) { toast(ex.message, 'error'); }
        };
        form.querySelector('[data-revoke]')?.addEventListener('click', async () => {
            const reason = await askReason('Thu hồi xác nhận?', 'Mã trên CV của sinh viên hết hiệu lực ngay. Sinh viên thấy lý do bạn ghi.', 'Thu hồi');
            if (!reason) return;
            try { await hubApi(`staff/cv/${r.id}/revoke`, { method: 'POST', body: { reason } }); toast('Đã thu hồi. Mã trên CV không còn hiệu lực.', 'success'); reload(); } catch (ex) { toast(ex.message, 'error'); }
        });
    });
}

export function ticketTab(root, list, reload) {
    // Lọc ngay trên máy: chờ trả lời, quá hạn, đã trả lời, theo chữ.
    const kinds = { all: ['Tất cả', () => true], open: ['Chưa trả lời', (r) => r.status === 'open'], late: ['Quá hạn', (r) => r.late], done: ['Đã trả lời', (r) => r.status !== 'open'] };
    let kind = 'all';
    root.innerHTML = `<div class="pt-filters">${Object.entries(kinds).map(([k, [label, test]]) => `<button class="chip" data-kind="${k}">${label}: ${list.filter(test).length}</button>`).join('')}<input class="input" type="search" id="tq" placeholder="Tìm trong câu hỏi, tên, mã sinh viên" aria-label="Tìm câu hỏi"></div><div id="tickets"></div>`;
    const draw = () => {
        const q = root.querySelector('#tq').value.trim().toLowerCase();
        root.querySelectorAll('[data-kind]').forEach((b) => b.classList.toggle('active', b.dataset.kind === kind));
        ticketList(root.querySelector('#tickets'), list.filter((r) => kinds[kind][1](r) && (!q || `${r.question} ${r.name} ${r.studentId}`.toLowerCase().includes(q))), reload, list.length > 0);
    };
    root.querySelectorAll('[data-kind]').forEach((b) => { b.onclick = () => { kind = b.dataset.kind; draw(); }; });
    root.querySelector('#tq').oninput = draw;
    draw();
}

function ticketList(body, list, reload, any) {
    const rows = [...list].sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1));
    const offices = { 'dao-tao': 'Phòng Đào tạo', ctsv: 'Phòng Công tác sinh viên', 'tai-chinh': 'Phòng Kế hoạch – Tài chính', 'khao-thi': 'Phòng Khảo thí', khoa: 'Khoa quản lý sinh viên', khac: 'Chưa rõ nơi nhận' };
    const past = (x) => `<div class="file-row"><p class="small" style="margin:0;white-space:pre-line;">${esc(x.text)}</p><span class="xs muted">${x.role === 'student' ? 'Sinh viên hỏi tiếp' : esc(x.by)}, ${whenVn(x.at)}</span></div>`;
    body.innerHTML = rows.map((r, i) => `<section class="card stack" style="margin-bottom:14px;"><div class="row-between"><span class="small muted">${offices[r.office]}, ngày ${dateVn(r.createdAt)}, ${r.anonymous ? 'ẩn danh' : `${esc([r.name, r.studentId].filter(Boolean).join(' '))}${r.verified ? '' : ' (tự khai)'}`}</span><span class="badge badge-${r.late ? 'red' : r.status === 'open' ? 'orange' : 'green'}">${r.late ? 'Quá hạn' : r.status === 'open' ? 'Chưa trả lời' : 'Đã trả lời'}</span></div>
        <p style="margin:0;white-space:pre-line;font-size:16px;">${esc(r.question)}</p>${(r.turns || []).map(past).join('')}
        ${(r.moves || []).map((m) => `<p class="xs muted" style="margin:0;">${esc(m.by)} chuyển từ ${offices[m.from]} lúc ${whenVn(m.at)}${m.note ? `: ${esc(m.note)}` : ''}</p>`).join('')}
        <form class="stack" data-answer="${i}"><div class="field"><label for="tk${i}">Trả lời</label><textarea class="textarea" id="tk${i}" name="text" rows="3" required maxlength="4000">${esc(r.answer?.text || '')}</textarea></div>
        <div class="row-between"><span class="small muted">${r.answer ? `${esc(r.answer.by)} trả lời lúc ${whenVn(r.answer.at)}` : ''}</span><button class="btn btn-primary">${r.answer ? 'Sửa câu trả lời' : 'Gửi trả lời'}</button></div></form>
        ${r.status === 'open' ? `<details><summary>Không thuộc đơn vị này? Chuyển đi</summary><form class="pt-filters" data-move="${i}" style="margin-top:10px;"><select class="select" name="office" aria-label="Chuyển tới">${Object.entries(offices).filter(([k]) => k !== r.office && k !== 'khac').map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><input class="input" name="note" maxlength="200" placeholder="Ghi chú cho nơi nhận" aria-label="Ghi chú"><button class="btn btn-soft">Chuyển</button></form></details>` : ''}</section>`).join('')
        || (any ? '<div class="card empty-state"><h4>Không có câu hỏi khớp</h4><p>Bỏ bớt điều kiện lọc.</p></div>' : '<div class="card empty-state"><h4>Chưa có câu hỏi nào</h4><p>Câu hỏi sinh viên gửi từ trợ lý sẽ hiện ở đây.</p></div>');
    const send = (form, path, payload, done) => {
        form.onsubmit = async (e) => {
            e.preventDefault();
            const btn = form.querySelector('.btn');
            btn.disabled = true;
            try { await hubApi(path, { method: 'POST', body: payload(new FormData(form)) }); toast(done, 'success'); reload(); } catch (ex) { toast(ex.message, 'error'); btn.disabled = false; }
        };
    };
    body.querySelectorAll('[data-answer]').forEach((f) => { const r = rows[f.dataset.answer]; send(f, `staff/tickets/${r.id}`, (d) => ({ text: d.get('text'), seen: r.mark }), 'Đã gửi trả lời.'); });
    body.querySelectorAll('[data-move]').forEach((f) => send(f, `staff/tickets/${rows[f.dataset.move].id}/move`, (d) => Object.fromEntries(d), 'Đã chuyển câu hỏi.'));
}

/** Hỏi lý do trước khi làm một việc cần giải thích. Trả '' khi người dùng đóng hộp. */
function askReason(title, text, action) {
    return new Promise((resolve) => {
        const modal = openModal({
            title,
            html: `<form class="stack"><p class="muted" style="margin:0;">${esc(text)}</p><div class="field"><label for="why">Lý do</label><input class="input" id="why" name="why" required maxlength="200"></div><button class="btn btn-danger" style="align-self:flex-end;">${esc(action)}</button></form>`,
            onMount: (box) => { box.querySelector('form').onsubmit = (e) => { e.preventDefault(); resolve(e.target.elements.why.value.trim()); closeModal(); }; },
        });
        modal.addEventListener('modalclose', () => resolve(''));
    });
}
