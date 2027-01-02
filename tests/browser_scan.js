/* Quét ảnh trên điện thoại: chụp màn hình QLHT, cắt, chờ, kiểm tra từng dòng rồi lưu. Dựng ảnh bằng tests/ocr_bench/make.py.
 *   python tests/ocr_bench/make.py /tmp/ocr && BASE=http://localhost:5055 IMAGES=/tmp/ocr OUT=/tmp/scan node tests/browser_scan.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:5055';
const IMAGES = process.env.IMAGES || '/tmp/ocr';
const OUT = process.env.OUT || '/tmp/scan';
const truth = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(IMAGES, 'index.json'))).map((x) => [x.file, x.rows]));
const file = (name) => path.join(IMAGES, name);

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: Number(process.env.SCALE || 1), hasTouch: true, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.setDefaultTimeout(60000);
    const sent = [];
    page.on('request', (r) => { if (/multipart/.test(r.headers()['content-type'] || '')) sent.push(r.url()); });
    page.on('pageerror', (e) => errors.push(e.message));
    const shot = (n, full = false) => page.screenshot({ path: `${OUT}/${n}.png`, fullPage: full });
    const rows = (store) => page.evaluate(async (s) => (await import('/static/app/db.js')).getAll(s), store);
    const open = async () => {
        await page.evaluate(() => { location.hash = '#dashboard'; });
        await page.waitForSelector('main .hero-blue');
        await page.evaluate(() => { location.hash = '#ocr'; });
        await page.waitForSelector('#fileGallery', { state: 'attached' });
    };
    const fits = async (what) => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, `${what} tràn ngang`);

    await page.goto(BASE);
    await page.waitForSelector('main .hero-blue');

    // Một ảnh thời khóa biểu chụp bằng điện thoại
    await open();
    await shot('1-chon-anh');
    await page.setInputFiles('#fileCamera', file('timetable0-photo.jpg'));
    await page.waitForSelector('#btnStartOcr');
    await page.waitForTimeout(400);
    await shot('2-cat-anh');
    const [request] = await Promise.all([page.waitForRequest((r) => r.url().endsWith('/api/ocr/words')), page.click('#btnStartOcr').then(async () => {
        await page.waitForFunction(() => /máy bạn|Đang đọc|Đang tải/.test(document.querySelector('#ocrProgress')?.textContent || ''));
        await shot('3-dang-doc');
    })]);
    // Máy chủ chỉ nhận chữ và số đo, không nhận ảnh
    assert.deepEqual(Object.keys(request.postDataJSON()).sort(), ['grid', 'mode', 'photo', 'words']);
    assert.ok(request.postData().length < 200_000);
    assert.equal(sent.length, 0, `Có ảnh gửi lên: ${sent}`);
    await page.waitForSelector('.review-table tbody tr');
    await fits('Bảng kiểm tra');
    await shot('4-kiem-tra', true);
    const want = truth['timetable0-photo.jpg'];
    assert.equal(await page.locator('.review-table tbody tr').count(), want.length);
    // Xóa một ô bắt buộc thì báo ngay tại dòng đó
    const room = page.locator('[data-i="0"][data-f="tuan"]');
    const weeks = await room.inputValue();
    await room.fill('');
    assert.match(await page.innerText('.review-table tbody tr:first-child'), /Còn thiếu tuần học/);
    await room.fill(weeks);
    await page.click('#btnConfirmSave');
    await page.waitForFunction(() => location.hash.startsWith('#timetable'));
    const lessons = await rows('timetables');
    for (const w of want) {
        const got = lessons.find((l) => l.courseCode === w.ma_hp);
        assert.ok(got, `Chưa lưu ${w.ma_hp}`);
        assert.deepEqual([got.weekday, got.periods, got.studyWeeks, got.classroom], [w.thu, w.tiet, w.tuan, w.phong]);
    }

    // Lần quét trước bị sai: quét lại thì sửa buổi cũ, bỏ được buổi không có thật, không còn buổi nào chồng giờ
    const kept = lessons.find((l) => l.courseCode === want[0].ma_hp).timetableId;
    await page.evaluate(async (id) => {
        const db = await import('/static/app/db.js');
        const old = await db.getById('timetables', id);
        await db.putItem('timetables', { ...old, studyWeeks: old.studyWeeks.slice(0, 1), classroom: 'AS-3', notes: 'mang máy tính' });
        await db.putItem('timetables', { ...old, timetableId: 'sai', courseCode: '39999999', courseName: 'Môn đọc sai' });
    }, kept);
    await open();
    await page.setInputFiles('#fileCamera', file('timetable0-photo.jpg'));
    await page.click('#btnStartOcr');
    await page.waitForSelector('.review-table tbody tr');
    assert.match(await page.innerText('.review-table tbody tr:first-child'), /Sửa bản đã lưu/);
    assert.match(await page.innerText('.review-table tbody tr:nth-child(2)'), /Đã lưu/);
    await page.check('#chkReplaceAll');
    await shot('4b-quet-lai', true);
    await page.click('#btnConfirmSave');
    await page.waitForFunction(() => location.hash.startsWith('#timetable'));
    const again = await rows('timetables');
    assert.equal(again.length, want.length);
    const mended = again.find((l) => l.timetableId === kept);
    assert.deepEqual([mended.studyWeeks, mended.classroom, mended.notes], [want[0].tuan, want[0].phong, 'mang máy tính']);

    // Ảnh rung tay: nói rõ cần chụp lại, không đưa ra bảng sai
    await open();
    await page.setInputFiles('#fileCamera', path.join(__dirname, 'fixtures/camera/timetable0-shaken.jpg'));
    await page.click('#btnStartOcr');
    await page.waitForFunction(() => /chụp lại/.test(document.querySelector('main').innerText));
    assert.equal(await page.locator('.review-table').count(), 0);
    await shot('4c-chup-lai');

    // Ba ảnh một lần, một ảnh hỏng: ảnh hỏng báo lỗi, hai ảnh kia vẫn lưu được
    await open();
    fs.writeFileSync(`${OUT}/hong.png`, 'không phải ảnh');
    await page.setInputFiles('#fileGallery', [`${OUT}/hong.png`, file('transcript0-photo.jpg'), file('exam0-zalo.jpg')]);
    await page.waitForFunction(() => document.querySelectorAll('.batch-chip:not(:disabled)').length === 2, null, { timeout: 90000 });
    assert.match(await page.innerText('main'), /hong\.png: Không đọc được file ảnh/);
    await fits('Hàng đợi');
    await shot('5-nhieu-anh', true);
    await page.click('#btnConfirmSave');
    await page.waitForFunction(() => document.querySelector('.review-table [data-f="iso_date"]'));
    await page.click('#btnConfirmSave');
    await page.waitForFunction(() => location.hash.startsWith('#exams'));
    const marks = await rows('student_courses');
    for (const w of truth['transcript0-photo.jpg']) assert.equal(marks.find((m) => m.courseCode === w.ma_hp)?.score10, w.diem_10, w.ma_hp);
    const exams = await rows('examinations');
    for (const w of truth['exam0-zalo.jpg']) assert.equal(exams.find((m) => m.courseCode === w.ma_hp)?.examDate, w.iso_date, w.ma_hp);

    assert.deepEqual(errors, []);
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e); process.exit(1); });
