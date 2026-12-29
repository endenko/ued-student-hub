/* Công cụ cho giảng viên và nhà trường: nhắn nhiều người, việc có hạn, giờ tiếp, tra cứu, nhắc giảng viên, in.
 *   Cần cơ sở dữ liệu trống. BASE=http://localhost:5057 ADMIN_PASSWORD=... OUT=/tmp/advising node tests/browser_advising.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { api, signIn } = require('./browser_roles_lib');

const BASE = process.env.BASE || 'http://localhost:5057';
const OUT = process.env.OUT || '/tmp/advising';
const errors = [];
const WIDE = { width: 1366, height: 900 };
const PHONE = { width: 390, height: 844 };

const go = async (p, hash) => { await p.evaluate((h) => { history.replaceState(null, '', '#x'); location.hash = `#${h}${h.includes('?') ? '&' : '?'}r=1`; }, hash); await p.waitForTimeout(Number(process.env.SETTLE || 700)); assert.doesNotMatch(await p.innerText('main'), /Lỗi hiển thị/); };
const see = (p, text) => p.getByText(text, { exact: false }).first().waitFor();
const shot = async (p, name) => {
    await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name} bị tràn ngang`);
    await p.screenshot({ path: `${OUT}/${name}.png` });
};
const enter = async (browser, viewport, role, who) => {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, serviceWorkers: 'block', acceptDownloads: true });
    await ctx.route((u) => !u.href.startsWith(BASE) && /^https?:/.test(u.href), (r) => r.abort());
    await ctx.addInitScript(() => { window.print = () => { window.printed = document.querySelector('.print-paper').textContent; }; });
    const p = await ctx.newPage();
    p.setDefaultTimeout(Number(process.env.WAIT || 8000));
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`${BASE}/#login`);
    await p.waitForSelector('.login-wrap');
    await signIn(p, role, who.login, who.password);
    await p.waitForFunction(() => !document.querySelector('.login-wrap'));
    return p;
};
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    const admin = await api.admin(BASE);
    const names = ['Lê Minh An', 'Trần Thu Hà', 'Võ Gia Huy', 'Phạm Ngọc Linh', 'Đỗ Quang Minh', 'Hồ Khánh Vy'];
    const levels = ['critical', 'high', 'high', 'medium', 'ok', 'ok'];
    const row = (name, i, cls = '24SPT1', level = levels[i]) => ({ studentId: `SV${cls.slice(-3)}${i}`, name, className: cls, faculty: cls === '24SPV1' ? 'Khoa Ngữ văn' : 'Khoa Toán – Tin', cohort: 'K2024', level, cpa: level === 'critical' ? 1.12 : level === 'high' ? 1.76 : 2.9, credits: 48, debt: level === 'ok' ? 0 : 9, reasons: level === 'ok' ? [] : ['Tích lũy dưới 2,00', 'Nợ 9 tín chỉ'] });
    const students = [...names.map((n, i) => row(n, i)), ...names.map((n, i) => row(n, i, '24SPV1', i ? 'ok' : 'high'))];
    await api.call(BASE, 'admin/students', admin, { last: true, asOf: '2025-2026__hk1', students: students.map((s, i) => ({ ...s, level: i % 2 ? 'high' : s.level })) });
    await api.call(BASE, 'admin/students', admin, { last: true, asOf: '2025-2026__hk2', students });
    const gvWho = await api.account(BASE, admin, { role: 'lecturer', name: 'Nguyễn Thị Hoa', classes: ['24SPT1'] });
    const svWho = await api.account(BASE, admin, { role: 'student', login: 'svan', studentId: 'SVPT10', name: names[0] });
    const gv = await enter(browser, WIDE, 'lecturer', gvWho);

    // Trang chủ nói ai chưa được liên hệ; nhắn cả nhóm bằng mẫu
    await see(gv, '3 người chưa liên hệ');
    await shot(gv, 'gv-tong-quan');
    await go(gv, 'advisor?tab=class');
    await gv.check('#fresh');
    await gv.selectOption('#lv', 'high');
    await gv.check('#all');
    await gv.selectOption('#lv', '');
    await gv.check('[data-pick="SVPT10"]');
    await see(gv, 'Nhắn 3 người đã chọn');
    await shot(gv, 'gv-lop');
    await gv.click('#many');
    await gv.selectOption('#tpl', 'Mời gặp tư vấn');
    assert.match(await gv.inputValue('#bx'), /\{ten\}/);
    await shot(gv, 'gv-nhan-nhom');
    await gv.click('#activeModal .btn-primary');
    await see(gv, 'Đã gửi cho 3 sinh viên');
    await go(gv, 'advisor');
    await see(gv, 'Đã liên hệ hết');

    // Mở giờ tiếp
    await go(gv, 'advisor?tab=slots');
    await gv.fill('#od', day(3));
    await gv.fill('#op', 'A5-201');
    await gv.click('#open .btn-primary');
    await see(gv, 'Đã mở 6 giờ');

    // Sinh viên nhận lời nhắn có tên mình, đặt giờ
    const sv = await enter(browser, PHONE, 'student', svWho);
    await go(sv, 'support');
    await see(sv, 'Đặt giờ gặp giảng viên');
    await sv.locator('#book').scrollIntoViewIfNeeded();
    await shot(sv, 'sv-dat-gio');
    await sv.fill('#sx', 'Em muốn xếp lịch học lại.');
    await sv.click('#book .btn-primary');
    await see(sv, 'Đã đặt giờ gặp');
    await go(gv, 'advisor?tab=slots');
    await see(gv, '1 trên 6 giờ đã có người đặt');
    await shot(gv, 'gv-gio-tiep');
    await gv.click('main [data-case]');

    // Việc có hạn: giảng viên giao, sinh viên đánh dấu
    await gv.waitForSelector('[data-plan]');
    for (const [text, due] of [['Đăng ký học lại Giải tích 1', day(7)], ['Nộp kế hoạch học kỳ', day(10)]]) {
        await gv.fill('[data-plan] [name=text]', text);
        await gv.fill('[data-plan] [name=due]', due);
        await gv.click('[data-plan] .btn');
        await gv.locator('.pt-task', { hasText: text }).waitFor();
    }
    await go(sv, 'support');
    const box = sv.locator('.pt-task', { hasText: 'Đăng ký học lại' });
    if (!await box.isVisible()) await sv.locator('details summary').first().click();
    await box.locator('input').click();
    await see(sv, 'xong 1 trên 2');
    await sv.locator('.pt-plan').first().scrollIntoViewIfNeeded();
    await shot(sv, 'sv-viec-can-lam');
    await go(gv, 'advisor?tab=cases');
    const openCase = gv.locator('main [data-case], main [data-id]').filter({ hasText: names[0] }).first();
    if (!await gv.locator('.pt-plan').isVisible().catch(() => false) || !await gv.getByText('xong 1 trên 2').isVisible().catch(() => false)) await openCase.click();
    await see(gv, 'xong 1 trên 2');
    await shot(gv, 'gv-tu-van');
    await gv.click('#print');
    await gv.waitForFunction(() => /BIÊN BẢN TƯ VẤN/.test(window.printed || ''));
    assert.match(await gv.evaluate(() => window.printed), /Đăng ký học lại Giải tích 1/);

    // Nhà trường: tra cứu, hồ sơ hỗ trợ không lộ nội dung
    const boss = await enter(browser, WIDE, 'school', api.adminLogin());
    await see(boss, 'Tỷ lệ cần quan tâm qua các học kỳ');
    await see(boss, 'Học kỳ 2, 2025-2026');
    await shot(boss, 'truong-tong-quan');
    await boss.click('#print');
    await boss.waitForFunction(() => /BÁO CÁO HỌC VỤ/.test(window.printed || ''));
    await go(boss, 'school?tab=students');
    await see(boss, '12 sinh viên, trang 1 trên 1');
    await shot(boss, 'truong-tra-cuu');
    const [file] = await Promise.all([boss.waitForEvent('download'), boss.click('#csv')]);
    assert.equal(fs.readFileSync(await file.path(), 'utf8').trim().split('\n').length, 13);
    await boss.selectOption('[name=contact]', 'none');
    await see(boss, '9 sinh viên, trang 1');
    await go(boss, 'school?tab=students&q=Minh An&className=24SPT1');
    await boss.click('[data-sv]');
    await see(boss, 'Quá trình hỗ trợ');
    await see(boss, 'xong 1 trên 2');
    assert.doesNotMatch(await boss.innerText('#activeModal'), /xếp lịch học lại/);
    await boss.waitForTimeout(400);
    await shot(boss, 'truong-ho-so');
    await boss.keyboard.press('Escape');

    // Thêm nhiều giảng viên, phân lớp, nhắc
    await go(boss, 'school?tab=accounts');
    await boss.click('#paste');
    await boss.fill('#activeModal textarea', 'Lê Văn Bình; binhlv; 24SPT1\nTrần Thị Mai\tmaitt\t\nThiếu tên đăng nhập');
    await see(boss, 'Đọc được 2 giảng viên. Dòng 3');
    await boss.waitForTimeout(400);
    await shot(boss, 'truong-them-nhieu');
    const [made] = await Promise.all([boss.waitForEvent('download'), boss.click('#activeModal .btn-primary')]);
    assert.match(fs.readFileSync(await made.path(), 'utf8'), /binhlv/);
    await go(boss, 'school?tab=advisors');
    await see(boss, '1 lớp chưa có giảng viên');
    await shot(boss, 'truong-giang-vien');
    await boss.selectOption('[data-assign="24SPV1"] select', { label: 'Trần Thị Mai, maitt' });
    await boss.click('[data-assign="24SPV1"] .btn');
    await see(boss, 'Đã phân lớp 24SPV1 cho Trần Thị Mai');
    await boss.waitForTimeout(600);
    assert.equal(await boss.locator('[data-assign]').count(), 0);
    await boss.locator('tr', { hasText: 'Nguyễn Thị Hoa' }).locator('[data-nudge]').click();
    await boss.fill('#nx', 'Nhờ cô duyệt phiếu rèn luyện trước thứ Sáu.');
    await boss.click('#activeModal .btn-primary');
    await see(boss, 'Đã gửi lời nhắc');
    await go(boss, 'school?tab=notices');
    await boss.fill('#nt', 'Họp cố vấn học tập'); await boss.fill('#nx', 'Chiều thứ Hai tại hội trường A.');
    await boss.selectOption('#na', 'lecturers');
    await boss.click('#note .btn-primary');
    await see(boss, 'Chỉ giảng viên');
    await go(gv, 'advisor');
    await see(gv, 'Nhờ cô duyệt phiếu');
    await see(gv, 'Họp cố vấn học tập');
    await go(sv, 'dashboard');
    assert.doesNotMatch(await sv.innerText('main'), /Họp cố vấn|Nhờ cô duyệt/);

    // Nhật ký lọc được
    await go(boss, 'school?tab=audit');
    await boss.fill('#find [name=q]', '24SPV1');
    await boss.click('#find .btn-primary');
    await boss.waitForTimeout(600);
    await see(boss, 'maitt: 24SPV1');
    await shot(boss, 'truong-nhat-ky');

    // Điện thoại: không trang nào tràn ngang
    const gvPhone = await enter(browser, PHONE, 'lecturer', gvWho);
    for (const t of ['home', 'class', 'cases', 'slots']) { await go(gvPhone, `advisor?tab=${t}`); await shot(gvPhone, `dt-gv-${t}`); }
    const bossPhone = await enter(browser, PHONE, 'school', api.adminLogin());
    for (const t of ['home', 'students', 'advisors', 'audit', 'notices']) { await go(bossPhone, `school?tab=${t}`); await shot(bossPhone, `dt-truong-${t}`); }

    assert.deepEqual(errors, []);
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e, errors); process.exit(1); });
