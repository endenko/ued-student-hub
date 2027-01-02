/* Tổng quan, lịch học, lịch thi, tiến độ và xếp tín chỉ của sinh viên, vào một buổi sáng giữa học kỳ.
 *   BASE=http://localhost:5055 OUT=/tmp/plan node tests/browser_plan.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:5055';
const OUT = process.env.OUT || '/tmp/plan';
const SCALE = Number(process.env.SCALE || 1);
const errors = [];

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    await Promise.all([['phone', 390, 844], ['desktop', 1366, 850]].map(async ([name, width, height]) => {
        const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: SCALE, serviceWorkers: 'block', timezoneId: 'Asia/Ho_Chi_Minh', permissions: ['clipboard-read', 'clipboard-write'] });
        const page = await ctx.newPage();
        page.setDefaultTimeout(8000);
        page.on('pageerror', (e) => errors.push(e.message));
        await page.clock.setFixedTime(new Date('2026-10-14T06:30:00+07:00')); // thứ Tư, tuần 9
        const text = () => page.innerText('main');
        const shot = (n) => page.screenshot({ path: `${OUT}/${name}-${n}.png` });
        const go = async (route, ready) => {
            await page.evaluate((r) => { location.hash = `#${r}`; }, route);
            await page.waitForSelector(ready);
            await page.waitForTimeout(300);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `${route} tràn ngang`);
        };
        const plan = () => page.evaluate(async () => (await import('/static/app/db.js')).getById('credit_plans', 'main'));
        await page.goto(BASE);
        await page.waitForSelector('main .hero-blue');
        await page.evaluate(async () => {
            const d = await import('/static/app/db.js');
            await d.loadDemoData();
            await d.putItem('reminders', { reminderId: 'late', title: 'Báo cáo quá hạn', dueDate: '2026-10-12T23:59', category: 'assignment', isCompleted: false });
        });
        await page.reload();

        // Tổng quan: buổi học sắp tới và 7 ngày tới
        await page.waitForSelector('.ag-card .ag-row');
        await page.waitForTimeout(400);
        let t = await text();
        assert.match(t, /Sắp học, còn 30 phút|Sắp học/i);
        for (const s of ['7 ngày tới', 'Quá hạn', 'Báo cáo quá hạn', 'Tiếng Anh II', 'Thứ Sáu 16/10', 'Xác suất thống kê']) assert.ok(t.includes(s), `Tổng quan thiếu ${s}`);
        await shot('dashboard');
        await page.locator('.ag-exam').first().click();
        await page.waitForSelector('#examForm');
        assert.equal(await page.inputValue('#exDate'), '2026-10-16');
        await page.keyboard.press('Escape');

        // Lịch học
        await go('timetable', '#ttBody');
        assert.match(await text(), /Buổi tới: Tiếng Anh II, hôm nay lúc 07:00/);
        if (name === 'phone') assert.ok(await page.locator('.tt-list .ag-row').count() >= 5);
        else assert.ok(await page.locator('.tt-block').count() >= 4);
        await shot('timetable');
        await page.click('[data-view="grid"]');
        await page.waitForSelector('.tt-block');
        await page.click('[data-week="16"]');
        await page.waitForSelector('#btnNearW');
        await page.click('#btnNearW');
        await page.waitForSelector('.tt-block');
        await page.click('[data-view="week"]');
        await page.locator('.ag-class').first().click();
        await page.waitForSelector('#btnQuickEdit');
        await page.keyboard.press('Escape');

        // Lịch thi: xếp chung theo ngày, đánh dấu xong
        await go('exams', '.exam-card');
        const order = await page.locator('.exam-group, .exam-open strong').allInnerTexts();
        assert.deepEqual(order, ['Quá hạn, chưa đánh dấu xong', 'Báo cáo quá hạn', '7 ngày tới', 'Xác suất thống kê', 'Tiểu luận nhóm', 'Nộp bài tập thực hành Lab 4', 'Cấu trúc dữ liệu và giải thuật', 'Sau đó', 'Đóng học phí học kỳ này', 'Tiếng Anh II', 'Viết xong cơ sở lý luận', 'Khảo sát ở trường thực tập', 'Nộp bản chính']);
        await shot('exams');
        await page.locator('[data-done-rm]').first().click();
        await page.waitForFunction(() => !document.querySelector('main').innerText.includes('Báo cáo quá hạn'));
        await page.locator('[data-toggle-ex]').first().click();
        await page.waitForFunction(() => document.querySelector('main').innerText.includes('Đã thi'));
        await page.click('[data-v="month"]');
        await page.waitForSelector('.month-dot.task');
        await page.click('#btnAddTask');
        await page.waitForSelector('#remForm');
        assert.equal(await page.inputValue('#rfDue'), '2026-10-16T23:59');
        await page.keyboard.press('Escape');

        // Tiến độ: tự nhận đúng ngành và khóa
        await go('roadmap', '#rmList .plan-list li');
        assert.equal(await page.inputValue('#rmProgramSel'), 'Sư phạm Tin học (khóa 2024)');
        await page.fill('#rmFind', 'mang may');
        assert.deepEqual(await page.locator('#rmList li:visible strong').allInnerTexts(), ['Mạng máy tính']);
        await page.click('[data-rmf="done"]');
        assert.ok((await page.locator('#rmList li').count()) > 0);
        await shot('roadmap');

        // Xếp tín chỉ
        await go('planner', '.plan-sem .plan-list li');
        t = await text();
        assert.ok(t.includes('Sư phạm Tin học (khóa 2024)') && t.includes('HK 2 26–27') && t.includes('10 đến 25 TC'));
        await shot('planner');
        const before = await plan();
        const moved = before.semesters[0].courses[0];
        await page.locator('[data-mv="0|0|1"]').click();
        await page.waitForSelector('#plUndo');
        let now = await plan();
        assert.ok(now.edited && now.semesters[1].courses.some((c) => c.ten_mon === moved.ten_mon));
        assert.equal(now.semesters[1].credits, before.semesters[1].credits + moved.tin_chi);
        // Đổi mức tín chỉ không được xóa phần đã sửa tay
        await page.locator('#plTarget').fill('22');
        await page.waitForSelector('.plan-stale');
        assert.deepEqual((await plan()).semesters, now.semesters);
        await page.click('#plUndo');
        await page.waitForSelector('#plUndo', { state: 'detached' });
        now = await plan();
        assert.deepEqual([now.edited, now.semesters[0].courses[0].ten_mon], [false, moved.ten_mon]);
        await page.locator('[data-copy="0"]').click();
        assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^Đăng ký HK 2 26–27/);
        await page.click('[data-add="0"]');
        await page.fill('#peName', moved.ten_mon);
        await page.fill('#peCode', moved.ma_hp);
        await page.click('#planEdit .btn-primary');
        await page.waitForSelector('text=đã có trong');
        await page.fill('#peName', 'Kỹ năng mềm');
        await page.fill('#peCode', '');
        await page.click('#planEdit .btn-primary');
        await page.waitForSelector('text=Kỹ năng mềm');
        await page.click('[data-ptab="recommend"]');
        await page.waitForSelector('.plan-list .badge-blue');
        await page.click('[data-ptab="schedule"]');
        // Đưa vào bảng điểm phải vào học kỳ sau, không phải học kỳ đang học
        await page.click('#plApply');
        await page.locator('.modal-sheet .btn-primary').click();
        await page.waitForFunction(() => location.hash.startsWith('#grades'));
        const added = await page.evaluate(async () => (await (await import('/static/app/db.js')).getAll('student_courses')).filter((c) => c.source === 'credit_planner').map((c) => c.semesterId));
        assert.ok(added.length > 3 && added.every((s) => s === '2026-2027__hk2'), added.join());

        // Nút Quay lại về đúng trang trước
        await page.goBack();
        await page.waitForSelector('.plan-sem');

        for (const r of ['dashboard', 'settings', 'study', 'reminders']) await go(r, 'main .hero-blue');
        await ctx.close();
    }));
    await browser.close();
    assert.deepEqual(errors, []);
    console.log('Đạt');
})().catch((e) => { console.error(e); process.exit(1); });
