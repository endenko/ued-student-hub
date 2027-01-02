/* Các cách khác khi máy không tự đọc được ảnh: dán bảng từ QLHT, hoặc đồng ý thì mới gửi ảnh cho máy chủ.
 *   BASE=http://localhost:5055 IMAGES=/tmp/ocr OUT=/tmp/scan node tests/browser_scan_fallback.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:5055';
const IMAGES = process.env.IMAGES || '/tmp/ocr';
const OUT = process.env.OUT || '/tmp/scan';
const index = JSON.parse(fs.readFileSync(path.join(IMAGES, 'index.json')));
const truth = (name) => index.find((x) => x.file === name).rows;
const cells = (n, on) => Array.from({ length: n }, (_, i) => (on.includes(i + 1) ? 'x' : ''));

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    const start = async (init) => {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block' });
        if (init) await ctx.addInitScript(init);
        const page = await ctx.newPage();
        page.setDefaultTimeout(60000);
        page.errors = [];
        page.sent = [];
        page.on('pageerror', (e) => page.errors.push(e.message));
        page.on('request', (r) => { if (/multipart/.test(r.headers()['content-type'] || '')) page.sent.push(new URL(r.url()).pathname); });
        await page.goto(BASE);
        await page.waitForSelector('main .hero-blue');
        return page;
    };
    const open = async (page, mode) => {
        await page.evaluate(() => { location.hash = '#dashboard'; });
        await page.waitForSelector('main .hero-blue');
        await page.evaluate(() => { location.hash = '#ocr'; });
        await page.click(`[data-mode="${mode}"]`);
    };
    const paste = async (page, text) => {
        await page.click('summary:has-text("Dán bảng từ QLHT")');
        await page.fill('details[open] textarea', text);
        await page.click('details[open] button:has-text("Đọc bảng")');
    };
    const rows = (page, store) => page.evaluate(async (s) => (await import('/static/app/db.js')).getAll(s), store);

    const page = await start();
    // Thời khóa biểu chép nguyên từ QLHT: 15 ô tiết rồi mỗi tuần một ô
    const lessons = truth('timetable0-photo.jpg');
    await open(page, 'timetable');
    await paste(page, 'chỉ có chữ');
    assert.match(await page.innerText('details[open] [role=alert]'), /Chưa thấy môn nào/);
    await page.fill('details[open] textarea', ['Học kỳ 1 - Năm học 2026-2027', ...lessons.map((l) => [l.thu, l.ma_hp, '01', 50, `Môn ${l.ma_hp}`, 'S', ...cells(15, l.tiet), 'Giảng viên A', l.phong, ...cells(16, l.tuan)].join('\t'))].join('\n'));
    await page.click('details[open] button:has-text("Đọc bảng")');
    await page.waitForSelector('.review-table tbody tr');
    await page.screenshot({ path: `${OUT}/6-dan-bang.png` });
    await page.click('#btnConfirmSave');
    await page.waitForFunction(() => location.hash.startsWith('#timetable'));
    const saved = await rows(page, 'timetables');
    assert.equal(saved.length, lessons.length);
    for (const w of lessons) {
        const got = saved.find((l) => l.courseCode === w.ma_hp);
        assert.deepEqual([got.weekday, got.periods, got.studyWeeks, got.classroom], [w.thu, w.tiet, w.tuan, w.phong]);
    }
    // Lịch thi
    const exams = truth('exam0-zalo.jpg');
    await open(page, 'exam');
    await paste(page, ['Mã HP\tTên học phần\tNgày thi\tGiờ thi\tPhòng thi', ...exams.map((e) => [e.ma_hp, `Môn ${e.ma_hp}`, e.iso_date.split('-').reverse().join('-'), e.gio, e.phong].join('\t'))].join('\n'));
    await page.waitForSelector('.review-table [data-f="iso_date"]');
    await page.click('#btnConfirmSave');
    await page.waitForFunction(() => location.hash.startsWith('#exams'));
    const got = await rows(page, 'examinations');
    for (const e of exams) assert.equal(got.find((x) => x.courseCode === e.ma_hp)?.examDate, e.iso_date);
    assert.deepEqual([page.sent, page.errors], [[], []]);

    // Máy không có Worker: hỏi trước, không đồng ý thì ảnh không đi đâu cả
    const old = await start(() => { delete window.Worker; });
    const scan = async () => {
        await open(old, 'exam');
        await old.setInputFiles('#fileGallery', path.join(IMAGES, 'exam0-zalo.jpg'));
        await old.click('#btnStartOcr');
        await old.waitForSelector('[data-ok]');
    };
    if ((await (await fetch(`${BASE}/api/ocr/options`)).json()).server === 'off') {
        // Máy chủ không nhận ảnh (Lambda): báo rõ, ảnh không đi đâu cả
        await open(old, 'exam');
        await old.setInputFiles('#fileGallery', path.join(IMAGES, 'exam0-zalo.jpg'));
        await old.click('#btnStartOcr');
        await old.waitForFunction(() => /Máy này không tự đọc được ảnh/.test(document.querySelector('main')?.innerText || ''));
        await old.screenshot({ path: `${OUT}/7-may-chu-khong-nhan-anh.png` });
        assert.deepEqual([old.sent, old.errors], [[], []]);
        await browser.close();
        return console.log('Đạt (máy chủ không nhận ảnh)');
    }
    await scan();
    await old.screenshot({ path: `${OUT}/7-hoi-gui-anh.png` });
    await old.click('[data-cancel]');
    await old.waitForFunction(() => /Ảnh chưa được gửi đi/.test(document.querySelector('main').innerText));
    assert.deepEqual(old.sent, []);
    await scan();
    await old.click('[data-ok]');
    await old.waitForSelector('.review-table [data-f="iso_date"]');
    assert.equal(old.sent.length, 1);
    assert.equal(await old.locator('.review-table tbody tr').count(), exams.length);
    assert.deepEqual(old.errors, []);
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e); process.exit(1); });
