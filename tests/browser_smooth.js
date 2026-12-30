/* Chạy tay: BASE=http://localhost:5055 node tests/browser_smooth.js
 * Mở lại app không cần mạng và không hỏi máy chủ từng tệp; nâng bản an toàn; chuyển trang không nhấp nháy; Quay lại về đúng chỗ. */
const assert = require('node:assert/strict');
const http = require('node:http');
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:5055';

(async () => {
    // Đứng giữa trình duyệt và máy chủ: đếm lời gọi, giả làm bản phát hành khác, giả đứt mạng.
    let calls = []; let next = ''; let broken = false; let down = false;
    const proxy = http.createServer(async (req, res) => {
        calls.push(req.url);
        if (down || (broken && req.url.startsWith('/static/app/hub/week.js'))) { res.destroy(); return; }
        const chunks = []; for await (const c of req) chunks.push(c);
        const got = await fetch(BASE + req.url, { method: req.method, headers: { 'content-type': req.headers['content-type'] || 'text/plain' }, body: chunks.length ? Buffer.concat(chunks) : undefined }).catch(() => null);
        if (!got) { res.destroy(); return; }
        let body = Buffer.from(await got.arrayBuffer());
        if (next && /javascript|html/.test(got.headers.get('content-type'))) body = Buffer.from(body.toString().replace(/kt\d+/g, next).replace(/static-v\d+/, `static-v${next}`));
        res.writeHead(got.status, { 'content-type': got.headers.get('content-type'), 'cache-control': 'no-cache' });
        res.end(body);
    }).listen(0);
    const url = `http://localhost:${proxy.address().port}/`;
    const browser = await chromium.launch();
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    const ready = () => page.waitForSelector('main .hero-blue');
    const version = () => page.evaluate(async () => (await import('/static/app/version.js')).VERSION);
    const stored = () => page.evaluate(() => caches.keys());

    await page.goto(url); await ready();
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    assert.equal(calls.filter((u) => u.includes('fonts.g')).length, 0);
    const first = await version();

    // Mở lại: tệp giao diện lấy hết từ máy, chỉ hỏi sw.js và API
    calls = []; await page.reload(); await ready(); await page.waitForTimeout(500);
    assert.deepEqual(calls.filter((u) => u !== '/sw.js' && !u.startsWith('/api/')), []);

    // Mất mạng hẳn vẫn mở được, đủ phông và biểu đồ
    await page.evaluate(async () => { const d = await import('/static/app/db.js'); await d.loadDemoData(); });
    down = true; await page.reload(); await ready();
    await page.waitForFunction(() => window.Chart?.getChart('dashGpaChart'));
    assert.ok(await page.evaluate(() => document.fonts.check('700 15px "Be Vietnam Pro"', 'Điểm rèn luyện')));
    down = false;

    // Bản mới thiếu một tệp: giữ nguyên bản cũ
    next = 'kt9001'; broken = true;
    await page.reload(); await ready(); await page.waitForTimeout(1500);
    assert.equal(await version(), first);
    assert.ok(!(await stored()).some((k) => k.includes('kt9001')), 'không được giữ bản tải dở');

    // Bản mới đủ tệp, người dùng chưa chạm gì: tự đổi. Đang dùng thì chỉ báo.
    broken = false; await page.reload();
    for (let i = 0; i < 30 && await version().catch(() => '') !== 'kt9001'; i++) await page.waitForTimeout(300);
    assert.equal(await version(), 'kt9001');
    await ready();
    next = 'kt9002'; await page.reload(); await ready(); await page.mouse.click(5, 300);
    await page.waitForSelector('.update-strip');
    assert.equal(await version(), 'kt9001');
    await page.click('.update-strip button'); await ready();
    assert.equal(await version(), 'kt9002');
    assert.equal(await page.locator('.update-strip').count(), 0);

    // Chuyển trang: không lúc nào thấy chữ "Đang mở" hay trang trắng
    const blank = await page.evaluate(async () => {
        const seen = [];
        for (const r of ['grades', 'timetable', 'conduct', 'exams', 'dashboard']) {
            location.hash = `#${r}`;
            const until = performance.now() + 500;
            while (performance.now() < until) {
                await new Promise(requestAnimationFrame);
                const main = document.querySelector('#viewContainer');
                if (main.querySelector('.opening') && getComputedStyle(main.firstElementChild).opacity > 0.2) seen.push(r);
            }
        }
        return seen;
    });
    assert.deepEqual(blank, []);

    // Quay lại về đúng chỗ đang đọc, mở mới thì ở đầu trang
    await page.evaluate(() => window.scrollTo(0, 700)); await page.waitForTimeout(100);
    await page.click('.bottom-nav [data-route=grades]');
    await page.waitForFunction(() => document.querySelector('#gpaTrendCanvas'));
    assert.equal(await page.evaluate(() => scrollY), 0);
    await page.goBack(); await page.waitForSelector('main .hero-blue');
    await page.waitForFunction(() => Math.abs(scrollY - 700) < 60);
    await page.goForward(); await page.waitForSelector('#gpaTrendCanvas');

    // Bấm liên tiếp nhiều trang: trang cuối cùng thắng
    await page.evaluate(() => { for (const r of ['exams', 'roadmap', 'money', 'timetable']) document.querySelector(`.sidebar [data-route=${r}]`).click(); });
    await page.waitForTimeout(1200);
    assert.equal(await page.evaluate(() => location.hash), '#timetable');
    assert.equal(await page.locator('.bottom-nav .active').innerText(), 'Lịch học');
    assert.equal(await page.locator('main').count(), 1);
    assert.equal(await page.locator('main svg.lucide:empty').count(), 0);
    assert.equal(await page.locator('i[data-lucide]').count(), 0);
    assert.deepEqual(errors, []);
    await browser.close(); proxy.close(); proxy.closeAllConnections();
    console.log('Đạt');
})().catch((e) => { console.error(e); process.exit(1); });
