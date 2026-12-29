/* Giáo án, tập giảng, tổng kết tuần, tìm trong ghi chú.
 *   BASE=http://localhost:5055 OUT=/tmp/teaching node tests/browser_teaching.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:5055';
const OUT = process.env.OUT || '/tmp/teaching';
const errors = [];

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    const run = async (name, width, height) => {
        const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', timezoneId: 'Asia/Ho_Chi_Minh', acceptDownloads: true });
        await ctx.addInitScript(() => { window.print = () => { window.printed = document.querySelector('.print-paper').innerText; }; });
        const page = await ctx.newPage();
        page.setDefaultTimeout(9000);
        page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
        await page.clock.install({ time: new Date('2026-12-30T08:00:00+07:00') });
        const go = async (hash, ready) => { await page.evaluate((h) => { location.hash = '#dashboard'; location.hash = `#${h}`; }, hash); await page.waitForSelector(ready); await page.clock.runFor(300); };
        const fits = async (label) => {
            const wide = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => !e.closest('.segmented, .table-wrap') && e.getBoundingClientRect().width && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.className || e.tagName).slice(0, 4));
            assert.deepEqual(wide, [], `${label} tràn ngang`);
            await page.screenshot({ path: `${OUT}/${name}-${label}.png`, fullPage: true });
        };
        const rows = (store) => page.evaluate(async (s) => (await import('/static/app/db.js')).getAll(s), store);

        await page.goto(BASE);
        await page.waitForSelector('main .hero-blue');
        await go('week', '.wk-bars'); await fits('tuan-trong');
        await go('lessons', '.empty-state'); await fits('giao-an-trong');

        // Soạn: tự lưu, đếm phút, thêm bớt đổi chỗ
        await page.click('[data-new=th]');
        await page.waitForSelector('#lTime');
        assert.match(await page.innerText('#lTime'), /35 \/ 35 phút/);
        await page.fill('[data-k=title]', 'Phép cộng <b>có nhớ</b>');
        await page.fill('[data-i="0"][data-k=min]', '10');
        assert.match(await page.innerText('#lTime'), /Dư 5 phút/);
        await page.fill('[data-i="1"][data-k=steps]', 'Dòng một\nDòng hai');
        await page.click('[data-up="1"]');
        await page.waitForFunction(() => document.querySelector('[data-i="0"][data-k=name]').value === 'Hình thành kiến thức mới');
        await page.click('#lAdd');
        await page.waitForSelector('[data-i="4"][data-k=name]');
        await page.click('[data-rm="4"]');
        await page.waitForFunction(() => !document.querySelector('[data-i="4"]'));
        await fits('soan');
        let [plan] = await rows('lesson_plans');
        assert.equal(plan.acts[0].steps, 'Dòng một\nDòng hai');
        assert.equal(plan.title, 'Phép cộng <b>có nhớ</b>');
        // Gõ rồi rời trang ngay vẫn còn
        await page.fill('[data-k=after]', 'Gõ xong đi luôn');
        await page.evaluate(() => { location.hash = '#dashboard'; });
        await page.clock.runFor(1500);
        await page.waitForTimeout(200);
        assert.equal((await rows('lesson_plans'))[0].after, 'Gõ xong đi luôn');

        await go(`lessons?id=${plan.planId}`, '#lWord');
        await page.click('#lPrint');
        await page.waitForFunction(() => window.printed);
        assert.match(await page.evaluate(() => window.printed), /KẾ HOẠCH BÀI DẠY[\s\S]*PHÉP CỘNG <B>CÓ NHỚ<\/B>[\s\S]*Yêu cầu cần đạt[\s\S]*Điều chỉnh sau bài dạy/);
        await page.evaluate(() => document.querySelector('.print-paper')?.remove());
        const [file] = await Promise.all([page.waitForEvent('download'), page.click('#lWord')]);
        assert.equal(file.suggestedFilename(), 'Giao-an-Phep-cong-b-co-nho-b-.doc');
        assert.match(fs.readFileSync(await file.path(), 'utf8'), /charset="utf-8"[\s\S]*Dòng một<br>Dòng hai/);

        // Tập giảng: giờ chạy đúng kể cả khi đồng hồ trang ngủ, tạm dừng không tính
        await page.evaluate(async () => (await import('/static/app/db.js')).loadDemoData());
        await go('lessons?id=demo_l1&run=1', '#rClock');
        assert.equal(await page.innerText('#rClock'), '5:00');
        await page.click('#rGo');
        await page.clock.fastForward(270000); await page.clock.runFor(600);
        assert.match(await page.innerText('#rClock'), /^0:(29|30)$/);
        await page.click('#rGo');
        await page.clock.fastForward(600000); await page.clock.runFor(600);
        assert.match(await page.innerText('#rClock'), /^0:(29|30)$/);
        await page.click('#rGo');
        await page.clock.fastForward(120000); await page.clock.runFor(600);
        assert.match(await page.innerText('#rClock'), /^\+1:(29|30|31)$/);
        await fits('tap-giang');
        for (let i = 0; i < 3; i++) { await page.click('#rNext'); await page.clock.fastForward(300000); await page.clock.runFor(600); }
        await page.click('#rNext');
        await page.waitForSelector('#rSave');
        assert.match(await page.innerText('main'), /Tập xong trong 21:3\d[\s\S]*Dài 1:3\d/);
        await fits('tap-xong');
        await page.fill('#rFix', 'Mở đầu quá dài');
        await page.click('#rSave');
        await page.waitForSelector('.pr-card');
        assert.equal((await rows('practice_logs')).filter((x) => x.fix === 'Mở đầu quá dài' && x.kind === 'rehearse').length, 1);

        // Tổng kết tuần
        await page.evaluate(async () => {
            const d = await import('/static/app/db.js');
            await d.putItem('study_sessions', { sessionId: 'a', durationMin: 50, completedAt: '2026-12-29T18:00:00.000Z' }); // 01:00 ngày 30 giờ Việt Nam
            await d.putItem('study_sessions', { sessionId: 'b', durationMin: 90, completedAt: '2026-12-25T03:00:00.000Z' });
        });
        const facts = await page.evaluate(async () => {
            const { weekFacts } = await import('/static/app/hub/week.js');
            const base = { classes: [], sem: null, logs: [{ absences: [{ date: '2026-12-28', periods: 3 }, { date: '2026-12-27', periods: 2 }] }], sessions: [{ durationMin: 50, completedAt: '2026-12-29T18:00:00.000Z' }], reminders: [{ dueDate: '2027-01-03T23:59', isCompleted: true }, { dueDate: '2027-01-04T07:00' }], cards: [], notes: [], practice: [], expenses: [{ kind: 'out', date: '2027-01-01', amount: 5 }, { kind: 'in', date: '2027-01-01', amount: 9 }] };
            return weekFacts({ ...base, start: '2026-12-28' });
        });
        assert.deepEqual([facts.minutes, facts.absent, facts.tasks, facts.done, facts.spent], [[0, 0, 50, 0, 0, 0, 0], 3, 1, 1, 5]);
        await go('week', '.wk-bars');
        assert.match(await page.innerText('main'), /28\/12 đến 3\/1[\s\S]*Tuần này[\s\S]*Tuần tới, 4\/1 đến 10\/1/);
        await fits('tuan');
        await page.click('#wPrev');
        await page.getByText('Tổng kết tuần', { exact: true }).last().waitFor();
        await page.waitForFunction(() => /21\/12 đến 27\/12/.test(document.querySelector('main').innerText));

        // Tìm nhanh trong ghi chú, sổ thực tập, giáo án, gõ không dấu
        await page.keyboard.press('Control+k');
        for (const [q, badge] of [['can bang cay', 'Ghi chú'], ['diem danh lop', 'Thực tập'], ['cau lenh re nhanh', 'Giáo án']]) {
            await page.fill('#gsearchInp', q);
            await page.locator('.gsearch-item', { hasText: badge }).first().waitFor();
        }
        await page.fill('#gsearchInp', 'can bang cay');
        await page.locator('.gsearch-item', { hasText: 'Ghi chú' }).first().click();
        await page.waitForSelector('#nNew');
        // Xóa mẫu không đụng giáo án tự soạn
        await page.evaluate(async () => (await import('/static/app/db.js')).clearDemoData());
        assert.deepEqual((await rows('lesson_plans')).map((x) => x.planId), [plan.planId]);
        await ctx.close();
    };
    await Promise.all([run('phone', 360, 780), run('desktop', 1366, 850)]);
    assert.deepEqual(errors, []);
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e, errors); process.exit(1); });
