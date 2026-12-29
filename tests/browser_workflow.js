/* Công việc đi hết vòng giữa ba vai trò: rèn luyện, câu hỏi, lịch hẹn, thu hồi hồ sơ, dữ liệu lớp.
 *   Cần cơ sở dữ liệu trống. BASE=http://localhost:5056 ADMIN_PASSWORD=... OUT=/tmp/w node tests/browser_workflow.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { api, signIn } = require('./browser_roles_lib');

const BASE = process.env.BASE || 'http://localhost:5056';
const OUT = process.env.OUT || '/tmp/w';
const errors = [];
const WIDE = { width: 1366, height: 900 };
const PHONE = { width: 390, height: 844 };

async function open(browser, viewport, hash = '#login') {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, serviceWorkers: 'block', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
    await ctx.route((u) => !u.href.startsWith(BASE) && /^https?:/.test(u.href), (r) => r.abort());
    await ctx.addInitScript(() => { delete Navigator.prototype.share; });
    const page = await ctx.newPage();
    page.setDefaultTimeout(Number(process.env.WAIT || 8000));
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${BASE}/${hash}`);
    return page;
}
const go = async (p, hash) => { await p.evaluate((h) => { history.replaceState(null, '', '#x'); location.hash = `#${h}${h.includes('?') ? '&' : '?'}r=1`; }, hash); await p.waitForTimeout(Number(process.env.SETTLE || 700)); assert.doesNotMatch(await p.innerText('main'), /Lỗi hiển thị/); };
const see = (p, text) => p.getByText(text, { exact: false }).first().waitFor();
const shot = async (p, name) => {
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name} bị tràn ngang`);
    await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
    await p.screenshot({ path: `${OUT}/${name}.png` });
};
const enter = async (browser, view, role, who) => { const p = await open(browser, view); await p.waitForSelector('.login-wrap'); await signIn(p, role, who.login, who.password); await p.waitForFunction(() => !document.querySelector('.login-wrap')); return p; };

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    const admin = await api.admin(BASE);
    const row = (id, name, cls) => ({ studentId: id, name, className: cls, faculty: 'Khoa Toán – Tin', cohort: 'K2024', level: 'ok', cpa: 3.1, credits: 60, debt: 0, reasons: [] });
    await api.call(BASE, 'admin/students', admin, { last: true, students: [row('SV01', 'Lê Minh An', '24SPT1'), row('SV02', 'Trần Thu Hà', '24SPT1'), row('SV03', 'Võ Gia Huy', '24SPT1'), row('SV09', 'Bùi Bảo Trân', '24SPV1')] });
    const make = (a) => api.account(BASE, admin, a);
    const an = await make({ role: 'student', login: 'sv01', studentId: 'SV01', name: 'Lê Minh An' });
    const tran = await make({ role: 'student', login: 'sv09', studentId: 'SV09', name: 'Bùi Bảo Trân' });
    const gv = await enter(browser, WIDE, 'lecturer', await make({ role: 'lecturer', name: 'Nguyễn Thị Hoa', classes: ['24SPT1'] }));
    const ctsv = await enter(browser, WIDE, 'school', await make({ role: 'staff', name: 'Trần Văn Phòng', unit: 'ctsv' }));
    const daotao = await enter(browser, WIDE, 'school', await make({ role: 'staff', name: 'Lê Thị Đào Tạo', unit: 'dao-tao' }));
    const sv = await enter(browser, PHONE, 'student', an);

    // Rèn luyện: sinh viên gửi, lớp chấm, giảng viên trả lại rồi duyệt
    await go(sv, 'conduct');
    assert.equal(await sv.inputValue('[name=name]'), 'Lê Minh An', 'họ tên lấy từ tài khoản');
    await sv.fill('[name=cls]', '24SPT1');
    for (const f of await sv.locator('#conduct .score-box').evaluateAll((l) => l.map((e) => e.name))) await sv.fill(`#conduct [name="${f}"]`, '15');
    await sv.click('[data-send]');
    await see(sv, 'Đã chép liên kết');
    const link = await sv.evaluate(() => navigator.clipboard.readText());
    const lt = await open(browser, PHONE, link.slice(link.indexOf('#')));
    const grade = async (value) => { await lt.waitForSelector('#review'); await lt.locator('#review .score-box').first().fill(value); await lt.fill('[name=reviewer]', 'Phạm Lớp Trưởng'); await lt.click('#review .btn-primary'); await see(lt, 'Bảng điểm lớp'); };
    await grade('14');
    await go(gv, 'advisor?tab=conduct');
    await see(gv, 'Chờ giảng viên duyệt');
    await see(gv, '2 sinh viên chưa gửi');
    await gv.click('[data-sheet]');
    await gv.waitForSelector('#sheet');
    await shot(gv, 'gv-phieu');
    await gv.click('[data-do=return]');
    await see(gv, 'Hãy ghi lý do trước');
    await gv.fill('#sn', 'Mục 1 thiếu minh chứng');
    await gv.click('[data-do=return]');
    await see(gv, 'Đã trả lại lớp');
    await go(sv, 'conduct');
    await see(sv, 'Mục 1 thiếu minh chứng');
    await go(lt, link.slice(link.indexOf('#') + 1));
    await see(lt, 'trả lại để chấm lại');
    await grade('12');
    await go(gv, 'advisor?tab=conduct');
    await gv.click('#bulk');
    await gv.getByRole('button', { name: 'Duyệt', exact: true }).click();
    await see(gv, 'Đã duyệt 1 phiếu');
    await gv.waitForTimeout(500);
    await shot(gv, 'gv-ren-luyen');
    await go(sv, 'conduct');
    await see(sv, 'Kết quả đã duyệt: 72/100, Khá');
    await shot(sv, 'sv-ren-luyen');
    await go(lt, link.slice(link.indexOf('#') + 1));
    await see(lt, 'điểm đã khóa');
    assert.ok(await lt.locator('#review .btn-primary').isDisabled());
    // Máy khác chỉ cần đăng nhập là thấy kết quả
    const other = await enter(browser, PHONE, 'student', an);
    await go(other, 'conduct');
    await see(other, 'Kết quả đã duyệt: 72/100');
    await go(ctsv, 'school?tab=conduct');
    await see(ctsv, 'Xếp loại các phiếu đã duyệt');
    await ctsv.click('[data-cls="24SPT1"]');
    await see(ctsv, 'Lê Minh An');
    const [file] = await Promise.all([ctsv.waitForEvent('download'), ctsv.click('#csv')]);
    assert.match(fs.readFileSync(await file.path(), 'utf8'), /"SV01","Lê Minh An".*"72","Khá"/);
    await shot(ctsv, 'ctsv-ren-luyen');

    // Câu hỏi: gửi nhầm phòng, chuyển, trả lời, hỏi tiếp trên máy khác
    await go(sv, 'assistant');
    await sv.click('#newTicket');
    await sv.selectOption('#tk [name=office]', 'dao-tao');
    await sv.fill('#tk [name=question]', 'Em xin giấy xác nhận vay vốn ở đâu ạ?');
    await sv.click('#tk .btn-primary');
    await see(sv, 'Đã gửi câu hỏi');
    await go(daotao, 'school?tab=tickets');
    await daotao.locator('details summary').first().click();
    await daotao.selectOption('[data-move] [name=office]', 'ctsv');
    await daotao.fill('[data-move] [name=note]', 'Việc của Phòng Công tác sinh viên');
    await daotao.click('[data-move] .btn');
    await see(daotao, 'Chưa có câu hỏi nào');
    await go(ctsv, 'school?tab=tickets');
    await see(ctsv, 'Lê Thị Đào Tạo chuyển từ Phòng Đào tạo');
    await ctsv.fill('[data-answer] [name=text]', 'Em nộp đơn tại phòng A4-102.');
    await ctsv.click('[data-answer] .btn-primary');
    await see(ctsv, 'Đã trả lời');
    await go(other, 'assistant');
    await see(other, 'phòng A4-102');
    await other.fill('[data-more] [name=text]', 'Buổi chiều phòng có nhận không ạ?');
    await other.click('[data-more] .btn');
    await see(other, 'Bạn hỏi tiếp');
    await other.locator('#tickets').scrollIntoViewIfNeeded();
    await shot(other, 'sv-cau-hoi');
    await go(ctsv, 'school?tab=tickets');
    await see(ctsv, 'Sinh viên hỏi tiếp');
    await shot(ctsv, 'ctsv-cau-hoi');

    // Tư vấn: lớp chưa có giảng viên thì nói rõ; hẹn rồi hủy
    const lone = await enter(browser, PHONE, 'student', tran);
    await go(lone, 'support');
    await see(lone, 'Lớp bạn chưa có giảng viên phụ trách');
    assert.equal(await lone.locator('#newCase').isVisible(), false);
    await shot(lone, 'sv-chua-co-giang-vien');
    await go(sv, 'support');
    await see(sv, 'Giảng viên phụ trách lớp 24SPT1: Nguyễn Thị Hoa');
    await sv.fill('#tx', 'Em muốn gặp cô để xếp lịch học lại.');
    await sv.click('#newCase .btn-primary');
    await see(sv, 'Chờ giảng viên');
    await go(gv, 'advisor?tab=cases');
    await gv.locator('details summary').last().click();
    await gv.fill('#meet [name=at]', `${new Date().getFullYear() + 1}-03-04T09:00`);
    await gv.fill('#meet [name=place]', 'A5-201');
    await gv.click('#meet .btn');
    await see(gv, 'Chờ sinh viên trả lời');
    await gv.click('[data-end=cancelled]');
    await see(gv, 'Đã hủy lịch');
    await go(sv, 'support');
    await see(sv, 'Đã hủy lịch');
    assert.equal(await sv.locator('[data-meet]').count(), 0);

    // Hồ sơ: gửi, rút lại, gửi lại, duyệt, thu hồi có lý do
    await go(sv, 'portfolio?add=1');
    await sv.fill('#actForm [name=title]', 'Mùa hè xanh 2026');
    await sv.click('#actForm .btn-primary');
    const submit = async () => { await sv.click('#sendCv'); await sv.locator('#pick .btn-primary').click(); await see(sv, 'Đang chờ cán bộ duyệt'); };
    await submit();
    await sv.click('#sendCv');
    await see(sv, '(đang chờ duyệt)');
    await sv.keyboard.press('Escape');
    await sv.click('[data-undo]');
    await sv.locator('[data-ok]').click();
    await see(sv, 'Đã rút lại');
    await submit();
    await go(ctsv, 'school?tab=cv');
    assert.equal(await ctsv.locator('[name=d0][value=confirmed]').count(), 1, 'yêu cầu đã rút không còn trong hàng chờ');
    await ctsv.check('[name=d0][value=confirmed]');
    await ctsv.click('main form .btn-primary');
    await see(ctsv, 'Trang kiểm tra');
    await ctsv.click('[data-revoke]');
    await ctsv.fill('#why', 'Nhầm người');
    await ctsv.click('#activeModal .btn-danger');
    await see(ctsv, 'thu hồi lúc');
    await go(sv, 'portfolio');
    await see(sv, 'Đã bị thu hồi: Nhầm người');

    // Nhà trường: lớp chưa phân công hiện trên báo cáo; nhập tệp mới báo người vắng tên
    const boss = await enter(browser, WIDE, 'school', api.adminLogin());
    await see(boss, 'Lớp chưa có giảng viên phụ trách');
    await see(boss, '24SPV1 (1)');
    await shot(boss, 'truong-bao-cao');
    await go(boss, 'school?tab=data');
    const csv = ['Mã SV;Họ tên;Lớp;Khóa học;Năm học;Học kỳ;Mã HP;Tên học phần;Số TC;Điểm hệ 10;Điểm chữ', ...['SV01;Lê Minh An', 'SV02;Trần Thu Hà'].map((s) => `${s};24SPT1;2024;2025-2026;2;M1;Môn 1;3;8,6;A`)].join('\n');
    await boss.setInputFiles('#file', { name: 'moi.csv', mimeType: 'text/csv', buffer: Buffer.from(`\ufeff${csv}`) });
    await boss.click('#up');
    await boss.getByRole('button', { name: 'Lưu', exact: true }).click();
    await see(boss, '1 sinh viên có trên hệ thống nhưng không có trong tệp này');
    await shot(boss, 'truong-vang-ten');
    await boss.check('#activeModal [value=SV03]');
    await boss.click('#activeModal .btn-danger');
    await see(boss, 'Đã xóa 1 sinh viên');
    // Lớp gõ sai được báo ngay
    await go(boss, 'school?tab=accounts');
    await boss.fill('#an', 'Lê Văn Thử'); await boss.fill('#al', 'gvthu'); await boss.fill('#ac', '24SPTT');
    await boss.click('#add .btn-primary');
    await see(boss, 'Chưa có sinh viên nào ở lớp 24SPTT');

    assert.deepEqual(errors, []);
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e, errors); process.exit(1); });
