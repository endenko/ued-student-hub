/** Nhà trường: tra cứu sinh viên, theo dõi từng giảng viên, thêm nhiều giảng viên, in báo cáo. */
import { formatVnNumber } from '../calc-engine.js';
import { closeModal, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { downloadCsv } from './conduct.js';
import { dateVn, hubApi, printPaper } from './data.js';
import { empty, LEVELS, levelBadge, meetingLine, SHEET, whenVn } from './portal-ui.js';

const FILTERS = ['q', 'level', 'faculty', 'className', 'cohort', 'contact'];

export async function studentsTab(body, params, navigate) {
    const now = Object.fromEntries(FILTERS.filter((k) => params[k]).map((k) => [k, params[k]]));
    const page = Number(params.page) || 0;
    const query = (more) => new URLSearchParams({ ...now, ...more });
    const r = await hubApi(`admin/students?${query({ page })}`);
    const pick = (name, label, options) => `<select class="select" name="${name}" aria-label="${label}"><option value="">${label}</option>${options.map(([k, v]) => `<option value="${esc(k)}" ${now[name] === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    const same = (list) => list.map((x) => [x, x]);
    const last = Math.max(0, Math.ceil(r.total / r.size) - 1);
    body.innerHTML = `<section class="card"><form class="pt-filters" id="find"><input class="input" type="search" name="q" value="${esc(now.q || '')}" placeholder="Tên hoặc mã sinh viên" aria-label="Tên hoặc mã sinh viên">
        ${pick('level', 'Mọi mức', Object.entries(LEVELS).map(([k, [l]]) => [k, l]))}${pick('faculty', 'Mọi khoa', same(r.options.faculty))}${pick('className', 'Mọi lớp', same(r.options.className))}${pick('cohort', 'Mọi khóa', same(r.options.cohort))}${pick('contact', 'Đã và chưa liên hệ', [['none', 'Chưa liên hệ 60 ngày']])}
        <button class="btn btn-primary">${icon('search')} Tìm</button><button type="button" class="btn btn-soft" id="csv" ${r.total ? '' : 'disabled'}>${icon('download')} Tải danh sách</button></form>
        ${r.students.length ? `<div class="table-wrap"><table class="data-table pt-table"><thead><tr><th>Mức</th><th>Sinh viên</th><th>Lớp</th><th>Tích lũy</th><th>Nợ</th><th>Giảng viên</th><th>Liên hệ gần nhất</th><th>Lý do</th></tr></thead><tbody>${r.students.map((s) => `<tr><td>${levelBadge(s.level)}</td><td><button class="pt-link" data-sv="${esc(s.id)}">${esc(s.name)}</button><br><span class="xs muted tabular">${esc(s.id)}</span></td><td>${esc(s.className || 'Chưa có')}<br><span class="xs muted">${esc(s.faculty)}</span></td><td class="tabular">${s.cpa === null ? 'Chưa có' : formatVnNumber(s.cpa)}</td><td class="tabular">${s.debt}</td><td>${esc(s.lecturers.join(', ') || 'Chưa phân công')}</td><td class="tabular">${s.contactedAt ? whenVn(s.contactedAt) : 'Chưa có'}</td><td>${esc(s.reasons.slice(0, 2).join('. ') || 'Không có')}</td></tr>`).join('')}</tbody></table></div>
        <div class="row-between" style="margin-top:12px;"><span class="small muted">${r.total.toLocaleString('vi-VN')} sinh viên, trang ${page + 1} trên ${last + 1}</span><span class="row"><button class="btn btn-sm btn-outline" data-page="${page - 1}" ${page ? '' : 'disabled'}>Trang trước</button><button class="btn btn-sm btn-outline" data-page="${page + 1}" ${page < last ? '' : 'disabled'}>Trang sau</button></span></div>`
        : empty('Không có sinh viên khớp', r.options.className.length ? 'Bỏ bớt điều kiện lọc.' : 'Vào Dữ liệu học vụ để nhập tệp từ QLHT.')}</section>`;
    const go = (more) => navigate('school', { tab: 'students', ...more });
    const form = body.querySelector('#find');
    const read = () => Object.fromEntries([...new FormData(form)].filter(([, v]) => v));
    form.onsubmit = (e) => { e.preventDefault(); go(read()); };
    form.querySelectorAll('select').forEach((s) => { s.onchange = () => go(read()); });
    body.querySelectorAll('[data-page]').forEach((b) => { b.onclick = () => go({ ...now, page: b.dataset.page }); });
    body.querySelectorAll('[data-sv]').forEach((b) => { b.onclick = () => profile(b.dataset.sv); });
    body.querySelector('#csv').onclick = async (e) => {
        e.currentTarget.disabled = true;
        const btn = e.currentTarget;
        try {
            const all = [];
            for (let p = 0; all.length < r.total; p += 1) {
                const part = await hubApi(`admin/students?${query({ page: p, size: 1000 })}`);
                if (!part.students.length) break;
                all.push(...part.students);
            }
            downloadCsv('sinh-vien-toan-truong.csv', [['Mức', 'Mã SV', 'Họ tên', 'Lớp', 'Khoa', 'Khóa', 'Điểm tích lũy', 'Tín chỉ', 'Tín chỉ nợ', 'Giảng viên', 'Liên hệ gần nhất', 'Lý do'], ...all.map((s) => [LEVELS[s.level][0], s.id, s.name, s.className, s.faculty, s.cohort, s.cpa === null ? '' : formatVnNumber(s.cpa), s.credits, s.debt, s.lecturers.join(', '), s.contactedAt ? whenVn(s.contactedAt) : '', s.reasons.join(' | ')])]);
        } catch (ex) { toast(ex.message, 'error'); }
        btn.disabled = false;
    };
}

async function profile(id) {
    let d;
    try { d = await hubApi(`admin/students/${encodeURIComponent(id)}`); } catch (e) { toast(e.message, 'error'); return; }
    const s = d.student;
    openModal({ title: s.name, wide: true, html: `<div class="stack"><div class="row">${levelBadge(s.level)}<span class="muted tabular">${esc([s.id, s.className && `lớp ${s.className}`, s.faculty].filter(Boolean).join(', '))}</span></div>
        <div class="pt-tiles"><div><strong class="tabular">${s.cpa === null ? 'Chưa có' : formatVnNumber(s.cpa)}</strong><span>Tích lũy hệ 4</span></div><div><strong class="tabular">${s.credits}</strong><span>Tín chỉ đạt</span></div><div><strong class="tabular">${s.debt}</strong><span>Tín chỉ nợ</span></div></div>
        ${s.reasons.length ? `<div><strong>Lý do</strong><ul class="plain-list">${s.reasons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        <div><strong>Quá trình hỗ trợ</strong>${d.cases.map((c) => `<div class="pt-log"><strong>${esc(c.topic)}, ${c.status === 'open' ? 'đang mở' : 'đã xong'}</strong><span class="small muted">Bắt đầu ${whenVn(c.createdAt)}, cập nhật ${whenVn(c.updatedAt)}${c.plan[1] ? `. Việc cần làm: xong ${c.plan[0]} trên ${c.plan[1]}` : ''}</span>${meetingLine(c.meeting)}</div>`).join('') || '<p class="muted" style="margin:4px 0 0;">Chưa có cuộc tư vấn nào.</p>'}</div>
        ${d.conduct.length ? `<div><strong>Điểm rèn luyện</strong><ul class="plain-list">${d.conduct.map((x) => `<li>${esc(x.term)}: ${x.final ?? SHEET[x.status][0].toLowerCase()}</li>`).join('')}</ul></div>` : ''}
        <p class="small muted" style="margin:0;">${d.account ? `Tài khoản ${d.account.active ? 'đang dùng' : 'đã khóa'}, ${d.account.lastLogin ? `vào lần cuối ${whenVn(d.account.lastLogin)}` : 'chưa đăng nhập lần nào'}.` : 'Sinh viên chưa có tài khoản.'} Trang này không hiện nội dung trao đổi. Số liệu nhập lúc ${whenVn(s.updatedAt)}.</p></div>` });
}

export async function advisorsTab(body, { navigate, save, reload }) {
    const r = await hubApi('admin/advisors');
    const pct = (a) => (a.attention ? Math.round((a.contacted / a.attention) * 100) : null);
    const list = [...r.advisors].sort((a, b) => b.late - a.late || b.waiting - a.waiting || (pct(a) ?? 101) - (pct(b) ?? 101));
    body.innerHTML = `${r.unassigned.length ? `<section class="card" style="margin-bottom:16px;"><div class="card-title"><span>${r.unassigned.length} lớp chưa có giảng viên</span></div>${r.unassigned.slice(0, 40).map((c) => `<form class="pt-row" data-assign="${esc(c.name)}"><span><strong>${esc(c.name)}</strong> <span class="small muted">${c.total} sinh viên</span></span><span class="row"><select class="select" name="who" required aria-label="Giảng viên cho lớp ${esc(c.name)}"><option value="">Chọn giảng viên</option>${r.advisors.map((a) => `<option value="${a.id}">${esc(a.name)}, ${esc(a.login)}</option>`).join('')}</select><button class="btn btn-sm btn-soft">Phân lớp</button></span></form>`).join('')}</section>` : ''}
        <section class="card"><div class="card-title"><span>${list.length} giảng viên</span><button class="btn btn-sm btn-soft" id="csv" ${list.length ? '' : 'disabled'}>${icon('download')} Tải bảng</button></div>
        ${list.length ? `<div class="table-wrap"><table class="data-table pt-table"><thead><tr><th>Giảng viên</th><th>Lớp</th><th>Sinh viên</th><th>Đã liên hệ</th><th>Tư vấn</th><th>Chờ trả lời</th><th>Quá hạn</th><th>Phiếu chờ</th><th></th></tr></thead><tbody>${list.map((a) => `<tr><td><strong>${esc(a.name)}</strong><br><span class="xs muted">${a.lastLogin ? `Vào ${whenVn(a.lastLogin)}` : 'Chưa đăng nhập'}</span></td><td>${esc(a.classes.join(', ') || 'Chưa phân lớp')}</td><td class="tabular">${a.students}</td><td class="tabular">${a.attention ? `${a.contacted} trên ${a.attention} (${pct(a)}%)` : 'Không có ai'}</td><td class="tabular">${a.open}</td><td class="tabular">${a.waiting}</td><td>${a.late ? `<span class="badge badge-red">${a.late}</span>` : '0'}</td><td class="tabular">${a.sheets}</td><td><button class="btn btn-sm btn-outline" data-nudge="${a.id}">Nhắc</button></td></tr>`).join('')}</tbody></table></div><p class="small muted">Cột Đã liên hệ đếm sinh viên cần quan tâm có tin nhắn hoặc buổi gặp trong 60 ngày qua, không tính ghi chú riêng. Quá hạn là chờ trên ${r.lateDays} ngày làm việc. Người có việc quá hạn đứng đầu.</p>` : empty('Chưa có giảng viên', 'Thêm tài khoản giảng viên ở mục Tài khoản.')}</section>`;
    renderIcons(body);
    body.querySelector('#csv').onclick = () => downloadCsv('theo-doi-giang-vien.csv', [['Giảng viên', 'Tên đăng nhập', 'Lớp', 'Sinh viên', 'Cần quan tâm', 'Đã liên hệ', 'Đang tư vấn', 'Chờ trả lời', 'Quá hạn', 'Phiếu rèn luyện chờ'], ...list.map((a) => [a.name, a.login, a.classes.join(', '), a.students, a.attention, a.contacted, a.open, a.waiting, a.late, a.sheets])]);
    body.querySelectorAll('[data-assign]').forEach((f) => { f.onsubmit = async (e) => {
        e.preventDefault();
        const a = r.advisors.find((x) => x.id === f.elements.who.value);
        if (await save(`admin/accounts/${a.id}`, { classes: [...a.classes, f.dataset.assign] }, `Đã phân lớp ${f.dataset.assign} cho ${a.name}.`)) reload();
    }; });
    body.querySelectorAll('[data-nudge]').forEach((b) => { b.onclick = () => nudge(list.find((a) => a.id === b.dataset.nudge), save); });
}

function nudge(a, save) {
    const parts = [a.late && `${a.late} câu hỏi của sinh viên đã chờ quá hạn`, a.attention > a.contacted && `${a.attention - a.contacted} sinh viên cần quan tâm chưa được liên hệ`, a.sheets && `${a.sheets} phiếu rèn luyện chờ duyệt`].filter(Boolean);
    openModal({ title: `Nhắc ${a.name}`, html: `<form class="stack"><div class="field"><label for="nx">Nội dung, chỉ giảng viên này thấy</label><textarea class="textarea" id="nx" name="text" rows="4" required maxlength="1000">${parts.length ? `Thầy/cô còn ${parts.join(', ')}. Nhờ thầy/cô xem giúp.` : ''}</textarea></div><p class="small muted" style="margin:0;">Lời nhắc hiện trên trang Tổng quan của giảng viên trong 14 ngày.</p><button class="btn btn-primary">Gửi lời nhắc</button></form>`,
        onMount(m) { m.querySelector('form').onsubmit = async (e) => { e.preventDefault(); if (await save(`admin/advisors/${a.id}/nudge`, Object.fromEntries(new FormData(e.target)), 'Đã gửi lời nhắc.')) closeModal(); }; } });
}

/** Mỗi dòng một giảng viên: họ tên, tên đăng nhập, các lớp. Chép thẳng ba cột từ Excel hoặc ngăn bằng dấu chấm phẩy. */
export function readLecturers(text) {
    const rows = [], bad = [];
    text.split(/\r?\n/).forEach((line, i) => {
        if (!line.trim()) return;
        const [name = '', login = '', ...classes] = line.split(line.includes('\t') ? '\t' : ';').map((x) => x.trim());
        if (!name || !/^[\w.@-]{3,60}$/.test(login)) { bad.push(i + 1); return; }
        rows.push({ role: 'lecturer', name, login, classes: classes.join(',').split(/[,;]/).map((c) => c.trim()).filter(Boolean) });
    });
    return { rows, bad };
}

export function lecturerPaste(create) {
    openModal({ title: 'Thêm nhiều giảng viên', html: `<form class="stack"><p class="muted" style="margin:0;">Chép ba cột từ Excel: họ tên, tên đăng nhập, lớp phụ trách. Mỗi dòng một người, nhiều lớp thì cách nhau bằng dấu phẩy.</p><textarea class="textarea" name="text" rows="8" required aria-label="Danh sách giảng viên" placeholder="Nguyễn Thị Hoa; hoant; 24SPT1, 24SPT2"></textarea><p class="small" role="status" id="seen" style="margin:0;"></p><button class="btn btn-primary" disabled>Tạo và tải mật khẩu tạm</button></form>`,
        onMount(m) {
            const f = m.querySelector('form'), btn = f.querySelector('.btn-primary');
            const read = () => readLecturers(f.elements.text.value);
            f.oninput = () => { const { rows, bad } = read(); btn.disabled = !rows.length; m.querySelector('#seen').textContent = `Đọc được ${rows.length} giảng viên.${bad.length ? ` Dòng ${bad.slice(0, 8).join(', ')} thiếu họ tên hoặc tên đăng nhập có dấu, khoảng trắng.` : ''}`; };
            f.onsubmit = async (e) => { e.preventDefault(); btn.disabled = true; const { rows } = read(); closeModal(); try { await create(rows); } catch (ex) { toast(ex.message, 'error'); } };
        } });
}

export function printReport(r, by) {
    const s = r.students, need = s.levels.critical + s.levels.high;
    const table = (head, rows) => `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((x) => `<tr>${x.map((v) => `<td>${esc(String(v))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const share = (g) => `${g.total ? Math.round((g.attention / g.total) * 100) : 0}%`;
    printPaper(`<h2 style="text-align:center;margin:0;">BÁO CÁO HỌC VỤ VÀ HỖ TRỢ SINH VIÊN</h2><p style="text-align:center;">Lập ngày ${dateVn(new Date().toLocaleDateString('sv-SE'))}, người lập ${esc(by)}</p>
        <p>Tổng số ${s.total} sinh viên, ${need} em cần quan tâm (mức khẩn hoặc cao).${s.updatedAt ? ` Dữ liệu nhập ngày ${dateVn(s.updatedAt)}.` : ''} So với lần nhập trước: ${s.better} em tốt lên, ${s.worse} em nặng hơn.</p>
        <h3>1. Mức học vụ</h3>${table(['Mức', 'Số sinh viên'], Object.entries(LEVELS).map(([k, [l]]) => [l, s.levels[k]]))}
        <h3>2. Theo khoa</h3>${table(['Khoa', 'Sinh viên', 'Cần quan tâm', 'Tỷ lệ'], r.groups.faculty.map((g) => [g.name, g.total, g.attention, share(g)]))}
        <h3>3. Lớp có sinh viên cần quan tâm</h3>${table(['Lớp', 'Sinh viên', 'Cần quan tâm', 'Tỷ lệ'], r.groups.className.filter((g) => g.attention).map((g) => [g.name, g.total, g.attention, share(g)]))}
        <h3>4. Trả lời câu hỏi</h3>${table(['Đơn vị', 'Đang chờ', `Quá ${r.lateDays} ngày làm việc`, 'Đã trả lời'], r.offices.map((o) => [o.name, o.open, o.late, o.answered]))}
        <h3>5. Tư vấn và rèn luyện</h3><p>Tư vấn: ${r.cases.open} cuộc đang mở, ${r.cases.waitingLecturer} chờ giảng viên, ${r.cases.closed} đã xong. Phiếu rèn luyện: ${r.conduct.approved} đã duyệt, ${r.conduct.reviewed} chờ duyệt.</p>
        <div class="signatures"><p><b>Người lập</b><br>(Ký, ghi rõ họ tên)</p></div>`, 'Báo cáo học vụ');
}
