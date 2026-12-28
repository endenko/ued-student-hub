/** Cổng Nhà trường: báo cáo, dữ liệu, quy trình, xác thực, tài khoản, nhật ký. */
import { confirmDialog, esc, icon, renderIcons, toast } from '../ui.js';
import { downloadCsv } from './conduct.js';
import { dateVn, hubApi, loadProcedures } from './data.js';
import { barRows, card, empty, errorCard, kpi, LEVELS, levelRows, weekColumns, whenVn } from './portal-ui.js';
import { getSession, ROLE_NAMES } from './session.js';
import { cvTab, scanTab, ticketTab } from './staff.js';

const OFFICES = { 'dao-tao': 'Phòng Đào tạo', ctsv: 'Phòng Công tác sinh viên', 'tai-chinh': 'Phòng Kế hoạch – Tài chính', 'khao-thi': 'Phòng Khảo thí', khoa: 'Khoa quản lý sinh viên', khac: 'Nơi khác' };
const TITLES = { home: 'Báo cáo toàn trường', data: 'Dữ liệu học vụ', process: 'Quy trình và thủ tục', tickets: 'Câu hỏi sinh viên', cv: 'Xác nhận hồ sơ năng lực', notices: 'Thông báo toàn trường', accounts: 'Tài khoản và phân quyền', audit: 'Nhật ký thao tác' };
const STATES = { open: 'Đang nhận tại phòng', online: 'Nhận trực tuyến', paused: 'Tạm ngừng' };

export async function renderSchool(root, navigate, params = {}) {
    const session = getSession();
    const role = session?.account.role;
    if (!['staff', 'admin'].includes(role)) { navigate('login', { role: 'school' }); return; }
    const allowed = role === 'admin' ? Object.keys(TITLES) : ['tickets', 'process', ...(session.account.unit === 'ctsv' ? ['cv'] : [])];
    const tab = allowed.includes(params.tab) ? params.tab : allowed[0];
    document.querySelectorAll('.sidebar [data-route="school"]').forEach((b) => { b.classList.toggle('active', b.dataset.tab === tab); b.hidden = !allowed.includes(b.dataset.tab); });
    root.innerHTML = `<div class="pt-head"><div><h1>${TITLES[tab]}</h1>${role === 'staff' ? `<p class="muted">${esc(OFFICES[session.account.unit])}</p>` : ''}</div></div><div id="ptBody"><div class="card" role="status">Đang tải…</div></div>`;
    const body = root.querySelector('#ptBody');
    const reload = (more = {}) => navigate('school', { tab, ...more });
    const save = async (path, payload, done, method = 'POST') => {
        try { const r = await hubApi(path, { method, body: payload }); if (done) toast(done, 'success'); return r; } catch (e) { toast(e.message, 'error'); return null; }
    };
    try {
        await ({ home, data: () => scanTab(body, { upload, grant }), process: procedures, tickets: () => queue(ticketTab, 'tickets'), cv: () => queue(cvTab, 'cv'), notices, accounts, audit })[tab]();
    } catch (e) { errorCard(body, e); }
    renderIcons(root);

    async function queue(view, key) {
        const q = await hubApi('staff/queue');
        view(body, q[key], reload);
        if (q.waiting[key] > 100) body.insertAdjacentHTML('afterbegin', `<div class="warn-strip" style="margin-bottom:14px;">Còn ${q.waiting[key]} mục chờ. Trang này hiện 100 mục cũ nhất trước.</div>`);
    }

    async function home() {
        const [r, log, note] = await Promise.all([hubApi('admin/report'), hubApi('admin/audit'), hubApi('notices')]);
        const s = r.students;
        const need = s.levels.critical + s.levels.high;
        const open = r.offices.reduce((n, o) => n + o.open, 0);
        const late = r.offices.reduce((n, o) => n + o.late, 0);
        const pct = (g) => Math.round((g.attention / g.total) * 100);
        const table = (key, title) => {
            const rows = r.groups[key].filter((g) => g.attention).slice(0, 8);
            return card(title, rows.length ? barRows(rows.map((g) => ({ label: g.name, value: pct(g), tip: `${g.attention} trên ${g.total} sinh viên` })).sort((a, b) => b.value - a.value), { suffix: '%' }) : empty('Chưa có dữ liệu', 'Nhập tệp từ QLHT để xem.'));
        };
        body.innerHTML = `<div class="pt-rail"><div>
            <div class="grid grid-4" style="margin-bottom:16px;">${kpi('Sinh viên', s.total.toLocaleString('vi-VN'), s.updatedAt ? `Nhập ngày ${dateVn(s.updatedAt)}` : 'Chưa nhập dữ liệu', 'graduation-cap', 'data-go="data"')}${kpi('Cần quan tâm', need, s.total ? `${Math.round((need / s.total) * 100)}% sinh viên` : 'Mức khẩn hoặc cao', 'shield-alert', 'data-go="data"')}${kpi('Câu hỏi chờ', open, late ? `${late} câu quá 3 ngày` : 'Không có câu quá hạn', 'inbox', 'data-go="tickets"')}${kpi('Hồ sơ chờ duyệt', r.cv.pending, `${r.cv.done} hồ sơ đã duyệt`, 'badge-check', 'data-go="cv"')}</div>
            <div class="pt-dash">${card('Mức học vụ toàn trường', s.total ? `${levelRows(s.levels)}<p class="small muted" style="margin:10px 0 0;">So với lần nhập trước: ${s.better} sinh viên tốt lên, ${s.worse} sinh viên nặng hơn.</p>` : empty('Chưa có dữ liệu', 'Vào Dữ liệu học vụ để nhập tệp từ QLHT.'))}
            ${card('Câu hỏi gửi về mỗi tuần', weekColumns(r.weeks, 'câu hỏi'))}
            ${table('faculty', 'Tỷ lệ cần quan tâm theo khoa')}${table('className', 'Tỷ lệ cần quan tâm theo lớp')}
            ${card('Tiến độ trả lời của các đơn vị', `<div class="table-wrap"><table class="data-table pt-table"><thead><tr><th>Đơn vị</th><th>Đang chờ</th><th>Quá 3 ngày</th><th>Đã trả lời</th><th>Một nửa được trả lời trong</th></tr></thead><tbody>${r.offices.map((o) => `<tr><td>${esc(o.name)}</td><td class="tabular">${o.open}</td><td class="tabular">${o.late}</td><td class="tabular">${o.answered}</td><td class="tabular">${o.medianHours === null ? 'Chưa có' : o.medianHours < 48 ? `${String(o.medianHours).replace('.', ',')} giờ` : `${Math.round(o.medianHours / 24)} ngày`}</td></tr>`).join('')}</tbody></table></div>`, '<button class="btn btn-sm btn-soft" id="csv">Tải báo cáo</button>', 'pt-wide')}</div></div>
            <aside class="stack">${card('Tư vấn của giảng viên', `<div class="pt-tiles"><div><strong class="tabular">${r.cases.open}</strong><span>Đang mở</span></div><div><strong class="tabular">${r.cases.waitingLecturer}</strong><span>Chờ giảng viên</span></div><div><strong class="tabular">${r.cases.closed}</strong><span>Đã xong</span></div></div>`)}
            ${card('Tài khoản', barRows(Object.entries(r.accounts).map(([k, v]) => ({ label: ROLE_NAMES[k], value: v }))), '<button class="btn btn-sm btn-soft" data-go="accounts">Quản lý</button>')}
            ${card('Thông báo', note.notices.slice(0, 3).map((n) => `<article class="pt-notice"><strong>${esc(n.title)}</strong><span class="xs muted">${n.className ? `Lớp ${esc(n.className)}` : 'Toàn trường'}, ${dateVn(n.createdAt)}</span></article>`).join('') || empty('Chưa có thông báo', 'Đăng thông báo cho sinh viên toàn trường.'), '<button class="btn btn-sm btn-soft" data-go="notices">Đăng</button>')}
            ${card('Thao tác gần đây', log.rows.slice(0, 6).map((a) => `<div class="pt-log"><strong>${esc(a.action)}</strong><span class="small muted">${esc(a.target)}</span><span class="xs muted">${esc(a.by)}, ${whenVn(a.createdAt)}</span></div>`).join('') || empty('Chưa có thao tác', 'Mọi thay đổi của cán bộ được ghi lại.'), '<button class="btn btn-sm btn-soft" data-go="audit">Xem hết</button>')}</aside></div>`;
        body.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => navigate('school', { tab: b.dataset.go }); });
        body.querySelector('#csv').onclick = () => downloadCsv('bao-cao-student-hub.csv', [['Mức học vụ', 'Số sinh viên'], ...Object.entries(LEVELS).map(([k, [l]]) => [l, s.levels[k]]), [], ['Lớp', 'Sinh viên', 'Cần quan tâm'], ...r.groups.className.map((g) => [g.name, g.total, g.attention]), [], ['Đơn vị', 'Đang chờ', 'Quá 3 ngày', 'Đã trả lời', 'Một nửa được trả lời trong (giờ)'], ...r.offices.map((o) => [o.name, o.open, o.late, o.answered, o.medianHours ?? ''])]);
    }

    /** Chỉ gửi kết quả rà soát. Điểm từng môn ở lại trên máy cán bộ. */
    async function upload(scan, progress) {
        const rows = scan.rows.map((r) => ({ studentId: r.studentId, name: r.name || r.studentId, className: r.className, faculty: r.faculty, cohort: String(r.cohort || scan.cohort).slice(0, 12), level: r.risk.level, cpa: r.risk.stats.cpa, credits: r.risk.stats.accumulatedCredits, debt: r.risk.stats.debtCredits, reasons: r.risk.items.slice(0, 6).map((i) => i.title) }));
        for (let i = 0; i < rows.length; i += 500) {
            progress(`Đang lưu ${Math.min(i + 500, rows.length)} trên ${rows.length} sinh viên…`);
            await hubApi('admin/students', { method: 'POST', body: { students: rows.slice(i, i + 500), last: i + 500 >= rows.length, file: `${scan.file}, ${rows.length} sinh viên`.slice(-120) } });
        }
        toast(`Đã lưu ${rows.length} sinh viên. Giảng viên phụ trách lớp xem được ngay.`, 'success');
    }

    async function grant(scan, progress) {
        await create(scan.rows.map((r) => ({ role: 'student', login: r.studentId, studentId: r.studentId, name: r.name || r.studentId })), progress);
    }

    /** Mật khẩu tạm chỉ có trong tệp tải về, máy chủ không giữ bản đọc được. */
    async function create(accountsToMake, progress = () => {}) {
        const made = [];
        const failed = [];
        try {
            for (let i = 0; i < accountsToMake.length; i += 40) {
                progress(`Đang tạo ${Math.min(i + 40, accountsToMake.length)} trên ${accountsToMake.length} tài khoản…`);
                try {
                    const r = await hubApi('admin/accounts', { method: 'POST', body: { accounts: accountsToMake.slice(i, i + 40) } });
                    made.push(...r.created);
                    failed.push(...r.failed);
                } catch (e) { if (e.status !== 400) throw e; failed.push(...(e.data?.failed || [])); }
            }
        } finally {
            // Lỗi giữa chừng vẫn phải trả mật khẩu của những tài khoản đã tạo.
            if (made.length) downloadCsv('mat-khau-tam.csv', [['Vai trò', 'Họ tên', 'Tên đăng nhập', 'Mật khẩu tạm'], ...made.map((m) => [ROLE_NAMES[m.role], m.name, m.login, m.password])]);
        }
        toast(made.length ? `Đã tạo ${made.length} tài khoản. Mật khẩu tạm nằm trong tệp vừa tải.${failed.length ? ` ${failed.length} tài khoản không tạo được, thường do đã có.` : ''}` : failed[0]?.error || 'Không tạo được tài khoản nào.', made.length ? 'success' : 'error', 7000);
        return made.length;
    }

    async function procedures() {
        const [data, { states }] = await Promise.all([loadProcedures(), hubApi('procedures')]);
        body.innerHTML = `<section class="card"><p class="muted" style="margin:0 0 12px;">Trạng thái, hạn nộp và ghi chú hiện ngay trên trang thủ tục của sinh viên.</p>${data.procedures.map((p) => {
            const s = states[p.id] || { state: 'open' };
            return `<details class="pt-proc"><summary><span><strong>${esc(p.title)}</strong><br><span class="small muted">${esc(p.office)}</span></span><span class="badge badge-${s.state === 'paused' ? 'red' : s.state === 'online' ? 'blue' : 'green'}">${STATES[s.state]}</span></summary><form data-p="${p.id}" class="pt-filters"><select class="select" name="state" aria-label="Trạng thái">${Object.entries(STATES).map(([k, v]) => `<option value="${k}" ${k === s.state ? 'selected' : ''}>${v}</option>`).join('')}</select><input class="input" type="date" name="deadline" aria-label="Hạn nộp" value="${esc(s.deadline || '')}"><input class="input" name="note" maxlength="300" placeholder="Ghi chú cho sinh viên" aria-label="Ghi chú" value="${esc(s.note || '')}"><button class="btn btn-primary">Lưu</button></form>${s.by ? `<p class="xs muted">${esc(s.by)} cập nhật lúc ${whenVn(s.updatedAt)}</p>` : ''}</details>`;
        }).join('')}</section>`;
        body.querySelectorAll('[data-p]').forEach((f) => { f.onsubmit = async (e) => { e.preventDefault(); if (await save(`procedures/${f.dataset.p}`, Object.fromEntries(new FormData(f)), 'Đã cập nhật thủ tục.')) reload(); }; });
    }

    async function notices() {
        const { notices: rows } = await hubApi('notices');
        body.innerHTML = `<div class="pt-split"><section class="card">${rows.map((n) => `<article class="pt-notice"><div class="row-between"><strong>${esc(n.title)}</strong><button class="btn btn-sm btn-outline" data-del="${n.id}">Xóa</button></div>${n.text ? `<p>${esc(n.text)}</p>` : ''}<span class="xs muted">${n.className ? `Lớp ${esc(n.className)}` : 'Toàn trường'}, ${esc(n.by)}, ${whenVn(n.createdAt)}</span></article>`).join('') || empty('Chưa có thông báo', 'Thông báo hiện trên trang chính của sinh viên.')}</section>
            <form class="card stack" id="note"><strong>Đăng thông báo</strong><div class="field"><label for="nc">Lớp, để trống nếu gửi toàn trường</label><input class="input" id="nc" name="className" maxlength="40"></div><div class="field"><label for="nt">Tiêu đề</label><input class="input" id="nt" name="title" required maxlength="140"></div><div class="field"><label for="nx">Nội dung</label><textarea class="textarea" id="nx" name="text" rows="4" maxlength="3000"></textarea></div><button class="btn btn-primary">Đăng</button></form></div>`;
        body.querySelector('#note').onsubmit = async (e) => { e.preventDefault(); if (await save('notices', Object.fromEntries(new FormData(e.target)), 'Đã đăng.')) reload(); };
        body.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { if (await save(`notices/${b.dataset.del}`, undefined, 'Đã xóa.', 'DELETE')) reload(); }; });
    }

    async function accounts() {
        const filter = params.login ? `login=${encodeURIComponent(params.login)}` : params.role ? `role=${params.role}` : '';
        const { accounts: rows, counts } = await hubApi(`admin/accounts?${filter}`);
        body.innerHTML = `<div class="pt-split"><section class="card"><div class="pt-filters"><button class="chip ${params.role || params.login ? '' : 'active'}" data-f="">Giảng viên và cán bộ</button><button class="chip ${params.role === 'student' ? 'active' : ''}" data-f="student">Sinh viên: ${counts.student}</button><form id="find"><input class="input" name="login" type="search" placeholder="Tìm tên đăng nhập" aria-label="Tìm tên đăng nhập" value="${esc(params.login || '')}"></form></div>
            ${rows.map((a) => `<div class="pt-account"><div><strong>${esc(a.name)}</strong> ${a.active ? '' : '<span class="badge badge-red">Đã khóa</span>'}<div class="small muted">${ROLE_NAMES[a.role]}, ${esc(a.login)}${a.unit ? `, ${esc(OFFICES[a.unit])}` : ''}. ${a.lastLogin ? `Vào lần cuối ${whenVn(a.lastLogin)}` : 'Chưa đăng nhập'}</div>
                ${a.role === 'lecturer' ? `<form class="pt-filters" data-cls="${a.id}"><input class="input" name="classes" value="${esc((a.classes || []).join(', '))}" placeholder="Lớp phụ trách, cách nhau bằng dấu phẩy" aria-label="Lớp phụ trách của ${esc(a.name)}"><button class="btn btn-sm btn-soft">Lưu lớp</button></form>` : ''}</div>
                <div class="row"><button class="btn btn-sm btn-outline" data-reset="${a.id}">Cấp lại mật khẩu</button>${a.id === session.account.id ? '' : `<button class="btn btn-sm ${a.active ? 'btn-danger' : 'btn-soft'}" data-lock="${a.id}" data-on="${a.active}">${a.active ? 'Khóa' : 'Mở lại'}</button>`}</div></div>`).join('') || empty('Không có tài khoản khớp', 'Thử tên đăng nhập khác.')}${rows.length === 500 ? '<p class="small muted">Đang hiện 500 tài khoản đầu. Dùng ô tìm để mở tài khoản khác.</p>' : ''}</section>
            <form class="card stack" id="add"><strong>Thêm tài khoản</strong><div class="field"><label for="ar">Vai trò</label><select class="select" id="ar" name="role"><option value="lecturer">Giảng viên</option><option value="staff">Chuyên viên phòng ban</option><option value="admin">Quản trị Nhà trường</option><option value="student">Sinh viên</option></select></div>
                <div class="field"><label for="an">Họ và tên</label><input class="input" id="an" name="name" required maxlength="80"></div><div class="field"><label for="al">Tên đăng nhập, với sinh viên là mã sinh viên</label><input class="input" id="al" name="login" required maxlength="60" autocapitalize="none"></div>
                <div class="field" data-when="lecturer"><label for="ac">Lớp phụ trách, cách nhau bằng dấu phẩy</label><input class="input" id="ac" name="classes" placeholder="24SPT1, 24SPT2"></div><div class="field" data-when="staff" hidden><label for="au">Đơn vị</label><select class="select" id="au" name="unit">${Object.entries(OFFICES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
                <button class="btn btn-primary">Tạo và tải mật khẩu tạm</button><p class="small muted" style="margin:0;">Nhiều sinh viên cùng lúc: vào Dữ liệu học vụ, chọn tệp rồi bấm Cấp tài khoản.</p></form></div>`;
        const list = (v) => String(v || '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
        body.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => navigate('school', { tab, role: b.dataset.f }); });
        body.querySelector('#find').onsubmit = (e) => { e.preventDefault(); navigate('school', { tab, login: new FormData(e.target).get('login').trim() }); };
        body.querySelector('#ar').onchange = (e) => body.querySelectorAll('[data-when]').forEach((d) => { d.hidden = d.dataset.when !== e.target.value; });
        body.querySelector('#add').onsubmit = async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.target));
            try { if (await create([{ ...f, classes: list(f.classes) }])) reload(); } catch (ex) { toast(ex.message, 'error'); }
        };
        body.querySelectorAll('[data-cls]').forEach((f) => { f.onsubmit = async (e) => { e.preventDefault(); if (await save(`admin/accounts/${f.dataset.cls}`, { classes: list(new FormData(f).get('classes')) }, 'Đã lưu lớp phụ trách.')) reload(); }; });
        body.querySelectorAll('[data-lock]').forEach((b) => { b.onclick = async () => { if (await save(`admin/accounts/${b.dataset.lock}`, { active: b.dataset.on !== 'true' }, 'Đã lưu.')) reload(); }; });
        body.querySelectorAll('[data-reset]').forEach((b) => {
            b.onclick = async () => {
                if (!await confirmDialog('Cấp lại mật khẩu?', 'Người dùng bị đăng xuất khỏi mọi máy và phải đặt mật khẩu mới.', 'Cấp lại')) return;
                const r = await save(`admin/accounts/${b.dataset.reset}`, { reset: true });
                if (r) downloadCsv('mat-khau-tam.csv', [['Vai trò', 'Họ tên', 'Tên đăng nhập', 'Mật khẩu tạm'], [ROLE_NAMES[r.account.role], r.account.name, r.account.login, r.password]]);
            };
        });
    }

    async function audit() {
        const { rows } = await hubApi('admin/audit');
        body.innerHTML = `<section class="card">${rows.length ? `<div class="table-wrap"><table class="data-table pt-table"><thead><tr><th>Thời gian</th><th>Người làm</th><th>Việc</th><th>Đối tượng</th></tr></thead><tbody>${rows.map((a) => `<tr><td class="tabular">${whenVn(a.createdAt)}</td><td>${esc(a.by)}<br><span class="xs muted">${ROLE_NAMES[a.role]}</span></td><td>${esc(a.action)}</td><td>${esc(a.target)}</td></tr>`).join('')}</tbody></table></div><p class="small muted">100 thao tác gần nhất. Hệ thống giữ nhật ký 365 ngày.</p>` : empty('Chưa có thao tác nào', 'Mọi thay đổi của cán bộ được ghi lại ở đây.')}</section>`;
    }
}
