/* Chạy tay khi máy chủ đang bật với HUB_ADMIN_LOGIN=quantri và HUB_ADMIN_PASSWORD:
 *   BASE=http://localhost:5055 ADMIN_PASSWORD=... OUT=/tmp/hub node tests/browser_hub.js
 * Đi hết các luồng: sinh viên, lớp trưởng, cán bộ, trợ lý, nhập tệp QLHT. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:5055';
const { signIn, api } = require('./browser_roles_lib');
const OUT = process.env.OUT || '/tmp/hub';
const errors = [];

async function open(browser, hash, viewport = { width: 390, height: 844 }, ready = 'main .hero-blue') {
    const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
    await ctx.route((u) => !u.href.startsWith(BASE) && /^https?:/.test(u.href), (r) => r.abort());
    await ctx.addInitScript(() => { window.print = () => {}; delete Navigator.prototype.share; });
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${BASE}/${hash}`);
    await page.waitForSelector(ready);
    return page;
}
const go = async (page, route) => { await page.evaluate((r) => { location.hash = `#${r}`; }, route); await page.waitForTimeout(400); };
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const toast = (page, text) => page.getByText(text, { exact: false }).first().waitFor({ timeout: 5000 });

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    const sv = await open(browser, '');
    await sv.evaluate(async () => { const d = await import('/static/app/db.js'); await d.loadDemoData(); });
    await sv.reload();
    await sv.waitForSelector('main .hero-blue');

    // Hồ sơ năng lực
    for (const [title, type] of [['Chiến dịch Mùa hè xanh 2026', 'volunteer'], ['Giải Nhì Nghiệp vụ sư phạm cấp Trường', 'award']]) {
        await go(sv, 'dashboard'); await go(sv, 'portfolio');
        await sv.locator('main [data-add]').first().click();
        const types = await sv.locator('#actForm [name=type] option').evaluateAll((o) => o.map((x) => x.value));
        await sv.selectOption('#actForm [name=type]', types.includes(type) ? type : types[0]);
        await sv.fill('#actForm [name=title]', title);
        await sv.fill('#actForm [name=org]', 'Đoàn Trường');
        await sv.click('#actForm .btn-primary');
        await sv.getByText(title).first().waitFor();
    }
    await sv.click('#sendCv');
    await sv.click('#pick .btn-primary');
    await toast(sv, 'Đã gửi');

    // Cán bộ duyệt một mục, từ chối một mục
    const admin = await api.admin(BASE);
    const cbLogin = await api.account(BASE, admin, { role: 'staff', name: 'Trần Thị Cán Bộ', unit: 'ctsv' });
    const cb = await open(browser, '#login', { width: 1366, height: 850 }, '.login-wrap');
    await signIn(cb, 'school', cbLogin.login, 'sai-mat-khau');
    await cb.waitForSelector('#lgErr .error-strip');
    await signIn(cb, 'school', cbLogin.login, cbLogin.password);
    await cb.waitForSelector('.pt-head');
    await go(cb, 'school?tab=cv');
    await cb.waitForSelector('[name=d0]');
    await cb.check('[name=d0][value=confirmed]');
    await cb.check('[name=d1][value=rejected]');
    await cb.fill('[name=r1]', 'Thiếu giấy khen bản gốc');
    await shot(cb, 'staff-cv');
    await cb.locator('form .btn-primary').first().click();
    await toast(cb, 'Đã lưu kết quả');
    await sv.locator('[data-poll]').first().click();
    await sv.getByText('1 đã xác nhận').first().waitFor();
    await shot(sv, 'portfolio');
    await sv.fill('#cv_headline', 'Giáo viên Tin học THPT');
    await sv.fill('#cv_skills', 'Soạn giáo án, Python, Canva');
    await sv.click('#printCv');
    await sv.waitForSelector('.print-paper .cv', { state: 'attached' });
    assert.equal(await sv.locator('.print-paper .cv-mark').count() >= 1, true);
    await sv.pdf({ path: `${OUT}/cv.pdf`, preferCSSPageSize: true });
    const check = await sv.locator('a[href*="/xac-nhan/"]').first().getAttribute('href');
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(check);
    assert.match(await page.innerText('body'), /Trần Thị Cán Bộ/);
    assert.doesNotMatch(await page.innerText('body'), /Thiếu giấy khen/);
    await shot(page, 'verify');
    await sv.evaluate(() => window.dispatchEvent(new Event('afterprint')));

    // Phiếu rèn luyện, đủ hai mẫu
    for (const rubric of ['tt40', 'b01']) {
        await go(sv, 'dashboard'); await go(sv, `conduct?rubric=${rubric}`);
        await sv.waitForSelector('#conduct');
        await sv.selectOption('#rubric', rubric);
        await sv.waitForTimeout(500);
        const fields = await sv.locator('#conduct .score-row3 input, #conduct .score-row3 select').evaluateAll((els) => els.filter((e) => e.type !== 'hidden').map((e) => e.name));
        assert.ok(fields.length >= 5, rubric);
        for (const f of fields) {
            const el = sv.locator(`#conduct [name="${f}"]`);
            if (await el.evaluate((e) => e.tagName) === 'SELECT') await el.selectOption({ index: 1 });
            else await el.fill(String(Math.min(15, Number(await el.getAttribute('max')))));
        }
        const self = await sv.innerText('#score');
        assert.match(self, /\d+\/100/);
        // Thông báo của mẫu phiếu trước không còn chặn bấm, nên chờ nó tắt để không đọc nhầm liên kết cũ.
        await sv.waitForFunction(() => !document.querySelector('.toast'));
        await sv.click('[data-send]');
        await toast(sv, 'Đã chép liên kết');
        const link = await sv.evaluate(() => navigator.clipboard.readText());
        const lt = await open(browser, link.slice(link.indexOf('#')));
        await lt.waitForSelector('#review');
        const first = lt.locator(`#review [name="${fields[0]}"]`);
        if (await first.evaluate((e) => e.tagName) === 'SELECT') await first.selectOption({ index: 0 }); else await first.fill('1');
        await lt.fill('[name=reviewer]', 'Lê Lớp Trưởng');
        await shot(lt, `review-${rubric}`);
        await lt.click('#review .btn-primary');
        await lt.getByText('Bảng điểm lớp').waitFor();
        await lt.context().close();
        await sv.click('[data-check]');
        await toast(sv, 'Đã lấy điểm lớp chấm');
        assert.match(await sv.innerText('#clsScore'), /Lớp chấm \d+/);
        assert.ok(await sv.locator('.differs').count() >= 1);
        await sv.evaluate(() => scrollTo(0, 0));
        await shot(sv, `conduct-${rubric}`);
        await sv.click('#printSheet');
        await sv.waitForSelector('.print-paper', { state: 'attached' });
        await sv.pdf({ path: `${OUT}/drl-${rubric}.pdf`, preferCSSPageSize: true });
        await sv.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    }

    // Trợ lý và câu hỏi gửi phòng ban
    await go(sv, 'assistant');
    await sv.fill('#msg', 'em bị ốm không đi thi được thì sao');
    await sv.press('#msg', 'Enter');
    await sv.locator('.msg').nth(1).waitFor();
    assert.match(await sv.innerText('#log'), /hoãn thi/i);
    await shot(sv, 'assistant');
    await sv.click('#newTicket');
    await sv.locator('.modal textarea, #activeModal textarea').first().fill('Khi nào mở đăng ký học kỳ hè ạ?');
    await sv.locator('#activeModal form .btn-primary').click();
    await toast(sv, 'gửi');
    await go(cb, 'school?tab=tickets');
    await cb.getByText('Khi nào mở đăng ký học kỳ hè').first().waitFor();
    const ask = cb.locator('section', { hasText: 'Khi nào mở đăng ký học kỳ hè' }).first();
    await ask.locator('[name=text]').fill('Phòng Đào tạo sẽ thông báo trong tháng 5.');
    await ask.locator('.btn-primary').click();
    await toast(cb, 'Đã gửi trả lời');
    await go(sv, 'dashboard'); await go(sv, 'assistant');
    // Trang tự hỏi lại câu đang chờ, không cần bấm Kiểm tra.
    await sv.getByText('thông báo trong tháng 5').waitFor();

    // Cán bộ rà soát tệp điểm
    await go(cb, 'staff');
    const head = 'Mã SV;Họ tên;Lớp;Khóa học;Email;Năm học;Học kỳ;Mã HP;Tên học phần;Số TC;Điểm hệ 10;Điểm chữ';
    const bad = [1, 2, 3, 4, 5].map((i) => `312400001;Nguyễn Văn Mẫu;24SPT1;2024;mau@example.com;2025-2026;Học kỳ 1;M${i};Môn ${i};3;2,5;F`);
    const good = [1, 2, 3, 4, 5].map((i) => `312400002;Trần Thị Thử;24SPT1;2024;;2025-2026;1;M${i};Môn ${i};3;8,6;A`);
    for (const f of [{ name: 'diem.csv', mimeType: 'text/csv', buffer: Buffer.from(`\ufeffDANH SÁCH ĐIỂM\n${head}\n${[...good, ...bad].join('\n')}\n`) }, ...(process.env.XLSX ? [process.env.XLSX] : [])]) {
        await cb.setInputFiles('#file', f);
        await cb.getByText(/2 sinh viên trong/).waitFor();
        assert.match(await cb.locator('tbody tr').first().innerText(), /Khẩn|Cao[\s\S]*Nguyễn Văn Mẫu/);
        assert.match(await cb.locator('tbody tr').nth(1).innerText(), /Trần Thị Thử/);
        await cb.evaluate(() => { document.querySelector('#res').innerHTML = document.querySelector('#res').innerHTML; });
        await shot(cb, 'staff-scan');
        await cb.evaluate(() => { document.querySelector('#res').innerHTML = ''; });
    }

    // Môn trượt làm hiện cảnh báo và huy hiệu trên menu
    await sv.evaluate(async () => {
        const d = await import('/static/app/db.js');
        const all = await d.getAll('student_courses');
        for (const c of all.filter((x) => x.courseStatus === 'completed').slice(0, 5)) await d.putItem('student_courses', { ...c, score10: 2, letterGrade: 'F', gradePoint: 0 });
    });
    await go(sv, 'dashboard');
    await sv.waitForSelector('.risk-strip');
    await shot(sv, 'dashboard-risk');
    await sv.click('.risk-strip');
    await sv.waitForSelector('main .risk-card');
    await shot(sv, 'warnings');
    await sv.waitForFunction(() => document.querySelector('[data-risk-count]')?.textContent.trim() > '0');
    await go(sv, 'targets');
    await sv.locator('[data-s="0"]').first().fill('8');
    await sv.locator('[data-s="1"]').first().fill('7,5');
    await sv.getByText('Cần thi từ').first().waitFor();
    await shot(sv, 'targets');

    assert.deepEqual(errors, []);
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e, errors); process.exit(1); });
