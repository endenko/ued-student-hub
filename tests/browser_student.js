/* Điểm số và trợ lý của sinh viên, trên điện thoại và máy tính. Chạy khi máy chủ đang bật:
 *   BASE=http://localhost:5055 OUT=/tmp/student node tests/browser_student.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:5055';
const OUT = process.env.OUT || '/tmp/student';
const SCALE = Number(process.env.SCALE || 1);
const errors = [];

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    for (const [name, width, height] of [['phone', 390, 844], ['desktop', 1366, 850]]) {
        const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: SCALE, serviceWorkers: 'block' });
        const page = await ctx.newPage();
        page.setDefaultTimeout(8000);
        page.on('pageerror', (e) => errors.push(e.message));
        const sent = [];
        page.on('request', (r) => { if (r.method() === 'POST') sent.push(r.url()); });
        const shot = (n, fullPage = false) => page.screenshot({ path: `${OUT}/${name}-${n}.png`, fullPage });
        const go = async (route, ready) => {
            await page.evaluate((r) => { location.hash = `#${r}`; }, route);
            await page.waitForSelector(ready);
            await page.waitForTimeout(300);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `${route} tràn ngang`);
        };
        await page.goto(BASE);
        await page.waitForSelector('main .hero-blue');
        await page.evaluate(async () => {
            const d = await import('/static/app/db.js');
            await d.loadDemoData();
            const base = { credits: 3, courseStatus: 'completed', attemptNumber: 1, semesterId: '2025-2026__hk2', academicYear: '2025-2026', semesterType: '2' };
            await d.bulkPut('student_courses', [{ ...base, recordId: 'x1', courseName: 'Vật lý đại cương', courseCode: '00101299', score10: 3.1, letterGrade: 'D' }]);
        });
        await page.reload();
        await page.waitForSelector('main .hero-blue');

        // Tìm lỗi nhập và sửa bằng một nút
        await go('grades', '#gradeList .gr-row');
        assert.match(await page.innerText('main'), /Điểm số và điểm chữ không khớp/);
        await shot('grades');
        await page.locator('[data-fix]').first().click();
        await page.waitForFunction(() => !/Điểm số và điểm chữ không khớp/.test(document.querySelector('main').innerText));

        // Dán bảng điểm từ QLHT, xem trước, lưu, hoàn tác
        const rows = await page.locator('#gradeList .gr-row').count();
        await page.click('#btnAddGrades');
        await page.click('[data-way=table]');
        await page.fill('#impText', 'Học kỳ 1 năm học 2024-2025\nMã HP\tTên học phần\tSố TC\tĐiểm HP\tĐiểm chữ\n31241099\tToán rời rạc\t3\t8,6\tA\n31241098\tTin học đại cương\t3\t7,5\tB\n');
        await page.getByText('Toán rời rạc').first().waitFor();
        await shot('import');
        await page.click('#impSave');
        await page.waitForSelector('#btnUndo');
        assert.equal(await page.locator('#gradeList .gr-row').count(), rows + 2);
        await page.click('#btnUndo');
        await page.waitForFunction((n) => document.querySelectorAll('#gradeList .gr-row').length === n, rows);

        // Tính điểm dự kiến
        await go('simulator', '.sim-tabs');
        await page.click('[data-tab=improvement]');
        await page.locator('[data-k]').first().check();
        assert.match(await page.innerText('.sim-out'), /so với hiện tại/);
        await shot('simulator');
        await page.click('[data-tab=target]');
        assert.match(await page.innerText('.sim-out'), /tín chỉ còn lại/);

        // Trợ lý: hỏi điểm, hỏi nối tiếp, quy định, báo chưa đúng, lưu và xóa
        await go('assistant', '#msg');
        const ask = async (q, want) => {
            const n = await page.locator('.msg').count();
            await page.fill('#msg', q);
            await page.press('#msg', 'Enter');
            await page.waitForFunction((k) => document.querySelectorAll('.msg').length >= k, n > 1 ? n + 2 : 2);
            assert.match(await page.locator('.msg').last().innerText(), want, q);
        };
        await ask('cpa em đc bn r', /CPA của bạn là \d,\d\d/);
        await ask('xstk cần thi bao nhiêu để được B+', /chưa có điểm quá trình/);
        await ask('quá trình 8 giữa kỳ 7', /từ 8,5/);
        await ask('em muốn bằng giỏi', /trung bình/);
        await shot('chat');
        await ask('Có được học hai ngành cùng lúc không?', /Nguồn: QĐ 1586/);
        await page.click('[data-vote=no]');
        assert.match(await page.locator('.msg').last().innerText(), /Gửi câu hỏi cho phòng/);
        assert.deepEqual(sent.filter((u) => /\/api\/hub\/ask/.test(u)), [], 'câu hỏi về điểm không được gửi đi');
        await ask('em muốn chết', /115/);
        const kept = await page.locator('.msg').count();
        await page.reload();
        await page.waitForSelector('#msg');
        assert.equal(await page.locator('.msg').count(), kept - 2, 'không lưu tin nhắn về khủng hoảng');
        await page.click('#clearChat');
        assert.equal(await page.locator('.msg').count(), 1);
        await ctx.close();
    }
    assert.deepEqual(errors, []);
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e, errors); process.exit(1); });
