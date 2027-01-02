/* Trang Hướng dẫn, nút dấu hỏi, báo bản mới, ô lịch trên màn hình chính. BASE=http://localhost:5055 node tests/browser_guide.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:5055';
const ROOT = path.join(__dirname, '..');
const guide = JSON.parse(fs.readFileSync(path.join(ROOT, 'static/data/guide.json'), 'utf8'));
const errors = [];
const open = async (browser, hash = '', init = null, width = 360) => {
    const ctx = await browser.newContext({ viewport: { width, height: 780 }, serviceWorkers: 'block' });
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${BASE}/${hash}`);
    await page.waitForSelector('main .card, main .hero-blue, .login-wrap');
    return page;
};
const topic = (p) => p.locator('.gd-topic[open]').first().getAttribute('id');

(async () => {
    const topics = guide.roles.flatMap((r) => r.topics);
    assert.equal(new Set(topics.map((t) => t.id)).size, topics.length, 'trùng mã bài');
    for (const t of topics) for (const p of t.pics) assert.ok(fs.existsSync(path.join(ROOT, p.src)), `thiếu ảnh ${p.src}`);
    const text = JSON.stringify(guide);
    assert.doesNotMatch(text, /—|→/);

    const browser = await chromium.launch();
    await Promise.all([
        // Nút dấu hỏi mở đúng bài; bấm trong bài không làm mất trang; mở được trang tương ứng.
        (async () => {
            const page = await open(browser, '#grades');
            for (const [route, id] of [['grades', 'bang-diem'], ['timetable', 'lich-hoc'], ['conduct', 'ren-luyen'], ['reminders', 'lich-thi'], ['roadmap', 'canh-bao'], ['dashboard', 'bat-dau']]) {
                await page.evaluate((r) => { location.hash = `#${r}`; }, route);
                await page.waitForTimeout(500);
                await page.click('#btnHelp');
                await page.waitForSelector('.gd-topic[open] .gd-body > *');
                assert.equal(await topic(page), id, route);
            }
            await page.locator('#bat-dau .gd-steps li').first().click();
            await page.locator('#bat-dau [data-zoom]').first().click();
            await page.waitForSelector('#activeModal .gd-zoom img');
            await page.keyboard.press('Escape');
            await page.fill('#gq', 'xin giay xac nhan'); await page.fill('#gq', 'sao luu');
            assert.ok(await page.locator('#sao-luu').isVisible());
            await page.click('#sao-luu summary');
            await page.click('#sao-luu [data-open]');
            await page.waitForSelector('#btnTestNotif');
        })(),
        // Mọi bài của ba vai trò mở được, ảnh tải được, không tràn ngang.
        ...guide.roles.map(async (r) => {
            const page = await open(browser, `#guide?role=${r.id}`);
            await page.waitForSelector('.gd-topic');
            const n = await page.evaluate(async () => {
                const all = [...document.querySelectorAll('#gList .gd-topic')];
                all.forEach((d) => { d.open = true; });
                await new Promise((ok) => { setTimeout(ok, 400); });
                const imgs = [...document.querySelectorAll('#gList img')];
                imgs.forEach((i) => { i.loading = 'eager'; });
                await Promise.all(imgs.map((i) => i.decode()));
                return [all.length, document.documentElement.scrollWidth, [...document.querySelectorAll('#gList .card')].filter((e) => e.getBoundingClientRect().right > innerWidth).length];
            });
            assert.deepEqual(n, [r.topics.length, 360, 0], r.id);
        }),
        // App điện thoại: có bản mới thì báo, bấm Để sau thì thôi; lịch được đẩy sang ô màn hình chính.
        (async () => {
            const init = `window.UED_ORIGIN = location.origin; window.UedNative = { setWidget: (d) => { window.days = JSON.parse(d); }, pinWidget: () => { window.pinned = true; return true; } };
                window.UedNotify = { exact: async () => true, replace: async () => {} };
                const f = window.fetch.bind(window); window.fetch = (u, o) => String(u).endsWith('/api/hub/status') ? Promise.resolve(new Response(JSON.stringify({ app: window.latest || 'kt1099' }))) : f(u, o);`;
            const page = await open(browser, '', init);
            await page.evaluate(async () => (await import('/static/app/db.js')).loadDemoData());
            await page.waitForFunction(() => window.days?.length);
            const first = await page.evaluate(() => window.days[0].items[0]);
            assert.ok(first.time && first.end && first.title && first.place, JSON.stringify(first));
            await page.waitForSelector('.update-strip');
            assert.match(await page.locator('.update-strip a').getAttribute('href'), /\.apk$/);
            await page.click('.update-strip button');
            await page.evaluate(() => { location.hash = '#settings'; });
            await page.click('#btnPin');
            await page.waitForFunction(() => window.pinned);
            await page.reload(); await page.waitForTimeout(4000);
            assert.equal(await page.locator('.update-strip').count(), 0);
        })(),
        // Bản web không báo.
        (async () => { const page = await open(browser); await page.waitForTimeout(4000); assert.equal(await page.locator('.update-strip, #btnPin').count(), 0); })(),
    ]);
    assert.deepEqual(errors, []);
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e, errors); process.exit(1); });
