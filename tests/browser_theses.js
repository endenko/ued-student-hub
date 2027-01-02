/* Gửi đề tài cho thầy cô qua hai vai trò, danh bạ mẫu, gửi bằng email khi chưa đăng nhập.
 *   BASE=… OUT=… ADMIN_PASSWORD=… node tests/browser_theses.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { api, signIn } = require('./browser_roles_lib.js');
const BASE = process.env.BASE || 'http://localhost:5101';
const OUT = process.env.OUT || '/tmp/theses';

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    const errors = [];
    const open = async (width, height) => {
        const c = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', acceptDownloads: true, timezoneId: 'Asia/Ho_Chi_Minh' });
        await c.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copied = t; } } }));
        const p = await c.newPage(); p.setDefaultTimeout(10000);
        p.on('pageerror', (e) => errors.push(String(e)));
        return p;
    };
    const shot = async (p, name) => {
        await p.waitForTimeout(300);
        const wide = await p.evaluate(() => [...document.querySelectorAll('main *, .modal-sheet *')].filter((e) => !e.closest('.segmented, .table-wrap, .advisor-nav') && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.className || e.tagName).slice(0, 4));
        assert.deepEqual(wide, [], `${name} tràn ngang`);
        await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
    };
    const go = async (p, hash, ready) => { await p.evaluate((h) => { location.hash = `#${h}`; }, hash); await p.waitForSelector(ready); };
    const login = async (p, role, a) => { await p.goto(`${BASE}/#login`); await signIn(p, role, a.login, a.password); await p.waitForTimeout(700); };
    const add = async (p, title) => { await p.click('#thNew'); await p.fill('#thForm [name=title]', title); await p.fill('#thForm [name=due]', '2027-06-30'); await p.click('#thForm .btn-primary'); await p.waitForSelector('#tdBody'); };
    const tab = (p) => p.click('[data-tab=send]');

    // Chưa đăng nhập, điện thoại hẹp: tìm trong danh bạ mẫu, soạn email, tự ghi kết quả
    const g = await open(360, 760);
    await g.goto(`${BASE}/#lecturers`);
    await g.waitForSelector('.lc-card');
    assert.equal(await g.locator('.lc-card').count(), 10);
    await g.fill('#lcQ', 'day hoc du an');
    assert.equal(await g.locator('.lc-card').count(), 1);
    assert.match(await g.locator('.lc-card a[href^=tel]').getAttribute('href'), /^tel:0100/);
    await g.click('.lc-card [data-copy]');
    assert.match(await g.evaluate(() => window.copied), /@giangvien\.example$/);
    await g.fill('#lcQ', '');
    await g.check('#lcO');
    assert.ok(await g.locator('.lc-card [data-send][disabled]').count() === 0);
    await shot(g, 'danh-ba-360');
    await g.locator('.lc-card [data-send]').first().click(); // chưa có đề tài: hỏi tên trước rồi gửi tiếp
    await g.fill('#thForm [name=title]', 'Dạy học <b>dự án</b>');
    await g.fill('#thForm [name=due]', '2027-06-30');
    await g.click('#thForm .btn-primary');
    await g.waitForSelector('#tsForm .lc-pick');
    await g.fill('#tsForm [name=text]', 'Em muốn làm đề tài này vì đã thử một tiết ở trường thực tập.');
    await shot(g, 'soan-360');
    await g.evaluate(() => { window.opened = ''; });
    await g.click('#tsForm .btn-primary');
    await g.waitForSelector('#tsLog');
    await g.selectOption('#tsLog', 'accepted');
    await g.waitForFunction(() => /hướng dẫn: TS\. /.test(document.querySelector('.hero-meta').textContent));
    await shot(g, 'email-360');

    const admin = await api.admin(BASE);
    const cls = `24KT${String(Date.now()).slice(-4)}`;
    await api.call(BASE, 'admin/students', admin, { students: [{ studentId: `${cls}1`, name: 'Lê An', className: cls, faculty: 'Toán', cohort: '2024', level: 'ok', cpa: 3, credits: 90, debt: 0, reasons: [] }] });
    const teacher = await api.account(BASE, admin, { role: 'lecturer', name: 'Nguyễn Thị Hoa', classes: [] });
    const kid = await api.account(BASE, admin, { role: 'student', name: 'Lê An', studentId: `${cls}1` });

    // Giảng viên điền danh bạ
    const t = await open(1280, 860);
    await login(t, 'lecturer', teacher);
    await t.click('[data-head=theses]');
    await t.click('#thMe');
    for (const [k, v] of Object.entries({ degree: 'TS', unit: 'Toán – Tin', email: 'hoa@giangvien.example', phone: '0100 000 099', topics: 'Dạy học dự án\nHọc liệu số', max: '3' })) await t.fill(`#tpF [name=${k}]`, v);
    await t.click('#tpF .btn-primary');
    await t.getByText('Còn nhận 3 đề tài').waitFor();

    // Sinh viên gửi trong app
    const s = await open(390, 844);
    await login(s, 'student', kid);
    await go(s, 'thesis', '#thNew');
    await add(s, 'Dạy học mạng máy tính qua dự án');
    await tab(s);
    await s.click('#tsWho');
    await s.fill('#lcQ', 'hoa');
    await s.click(`[data-send="${teacher.id}"]`);
    await s.waitForSelector('#tsForm .lc-pick');
    await s.click('#tsForm .btn-primary'); // chưa ghi lý do thì hỏi lại
    await s.getByText('Chưa ghi lý do chọn đề tài').waitFor();
    await s.click('[data-cancel]');
    await s.fill('#tsForm [name=text]', 'Em chọn đề tài vì đã thử một tiết ở trường thực tập và học sinh rất hứng thú.');
    await s.fill('#tsForm [name=link]', 'https://vi-du.example/de-cuong');
    await s.click('#tsForm .btn-primary');
    await s.getByText('Chờ thầy cô trả lời').waitFor();
    await shot(s, 'da-gui-390');

    // Giảng viên góp ý
    await t.click('.an-item[data-tab=home]');
    await t.getByText('Đề tài chờ trả lời').waitFor();
    await t.click('[data-thesis]');
    await t.waitForSelector('#tdForm');
    await t.click('[data-to=changes]');
    await t.getByText('Ghi lý do để sinh viên biết cần làm gì.').waitFor();
    await t.locator('[data-say]').nth(0).click();
    await t.locator('[data-say]').nth(1).click();
    await shot(t, 'gv-gop-y');
    await t.click('[data-to=changes]');
    await t.getByText('Chờ sinh viên sửa').first().waitFor();

    // Sinh viên được báo, đưa góp ý thành việc, gửi lại
    await go(s, 'inbox', 'main');
    await s.getByText('Nguyễn Thị Hoa góp ý đề tài, chờ bạn sửa').first().click();
    await s.waitForSelector('#tsFix');
    await s.click('#tsTodo');
    await s.getByText('Đã thêm 2 việc vào Mốc việc.').waitFor();
    await shot(s, 'can-sua-390');
    await s.fill('#tsFix [name=title]', 'Dạy học mạng máy tính lớp 10 qua dự án');
    await s.fill('#tsFix [name=text]', 'Em đã thu hẹp còn lớp 10 và thêm hai câu hỏi nghiên cứu.');
    await s.click('#tsFix .btn-primary');
    await s.getByText('Chờ thầy cô trả lời').waitFor();
    assert.match(await s.textContent('.th-title'), /lớp 10/);

    // Nhận hướng dẫn, tiến độ hiện ở hai bên
    await t.click('#tdList');
    await t.click('[data-th]');
    await t.click('[data-to=accepted]');
    await t.getByText('Đang hướng dẫn').first().waitFor();
    await s.click('#tdBack');
    await s.getByText('Thầy cô đã nhận hướng dẫn').waitFor();
    await s.click('[data-open]');
    await tab(s);
    await s.waitForFunction(() => /hướng dẫn: Nguyễn Thị Hoa/.test(document.querySelector('.hero-meta').textContent));
    await s.click('#tsFill');
    assert.match(await s.inputValue('#tsSay [name=text]'), /Em đã xong 0\/10 mốc/);
    await s.fill('#tsSay [name=progress]', '35');
    await s.click('#tsSay .btn-primary');
    await s.getByText('Tiến độ bạn báo gần nhất: 35%').waitFor();
    await shot(s, 'tien-do-390');
    await t.click('#tdList');
    await t.getByText('Tiến độ sinh viên báo: 35%').waitFor();
    await shot(t, 'gv-danh-sach');
    await t.setViewportSize({ width: 360, height: 760 });
    await shot(t, 'gv-danh-sach-360');
    await t.setViewportSize({ width: 1280, height: 860 });
    const [file] = await Promise.all([t.waitForEvent('download'), t.click('#thCsv')]);
    assert.match(fs.readFileSync(await file.path(), 'utf8'), /Dạy học mạng máy tính lớp 10 qua dự án.*35/);

    // Máy khác của sinh viên lấy lại đề tài
    const s2 = await open(1280, 860);
    await login(s2, 'student', kid);
    await go(s2, 'thesis', '[data-take]');
    await s2.click('[data-take]');
    await s2.getByText('Tiến độ bạn báo gần nhất: 35%').waitFor();
    await shot(s2, 'may-khac');

    assert.deepEqual(errors, []);
    console.log('đề tài gửi thầy cô: đạt');
    await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
