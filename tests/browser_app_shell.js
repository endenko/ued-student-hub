/* Chạy tay: node tests/browser_app_shell.js (cần `npm run build:www` trước, máy chủ ở BASE).
 * Mở bản đóng gói trong Chromium với phần mã Android giả, kiểm tra mở được khi mất mạng, in, lưu tệp, chia sẻ, gọi máy chủ. */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:5055';
const ORIGIN = JSON.parse(/UED_ORIGIN = (".*?")/.exec(fs.readFileSync('www/index.html', 'utf8'))[1]);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp' };

(async () => {
    const server = http.createServer((req, res) => {
        const file = path.join('www', req.url.split('?')[0] === '/' ? 'index.html' : path.normalize(req.url.split('?')[0]));
        fs.readFile(file, (e, data) => { res.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(data); });
    }).listen(0);
    const root = `http://localhost:${server.address().port}`;
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(8000);
    const errors = [];
    let online = false;
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route((u) => u.origin !== root && /^https?:/.test(u.href), async (r) => {
        const url = r.request().url();
        if (!online || !url.startsWith(`${ORIGIN}/api/`)) return r.abort();
        const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
        if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
        const got = await fetch(BASE + url.slice(ORIGIN.length), { method: r.request().method(), headers: r.request().headers(), body: r.request().postDataBuffer() || undefined });
        return r.fulfill({ status: got.status, headers: { ...headers, 'content-type': 'application/json' }, body: await got.text() });
    });
    await page.addInitScript(() => {
        window.calls = [];
        window.UedNative = { print: (t) => window.calls.push(['print', t]), share: (t, u) => window.calls.push(['share', u]), saveFile: (n, m, b) => window.calls.push(['save', n, m, b.length]) };
    });
    await page.goto(root);
    await page.waitForSelector('main .hero-blue');
    await page.evaluate(async () => { const d = await import('/static/app/db.js'); await d.loadDemoData(); });
    for (const route of await page.$$eval('.sidebar [data-route]', (x) => x.map((e) => e.dataset.route))) {
        await page.evaluate((r) => { location.hash = `#${r}`; }, route);
        await page.waitForTimeout(250);
        assert.doesNotMatch(await page.innerText('main'), /Lỗi hiển thị trang/, `${route} khi mất mạng`);
    }
    online = true;
    await page.evaluate(() => { location.hash = '#conduct'; });
    await page.click('#printSheet');
    await page.waitForFunction(() => window.calls.some((c) => c[0] === 'print'));
    await page.click('[data-send]');
    await page.waitForFunction(() => window.calls.some((c) => c[0] === 'share'));
    const link = await page.evaluate(() => window.calls.find((c) => c[0] === 'share')[1]);
    assert.ok(link.includes(`${ORIGIN}/#conduct-review?id=`), link);
    await page.evaluate(() => { location.hash = '#staff'; });
    await page.click('#sample');
    await page.waitForFunction(() => window.calls.some((c) => c[0] === 'save' && c[3] > 100));
    // Quét ảnh bằng bộ đọc nằm sẵn trong app: không tải thêm gì, chỉ chữ được gửi đi. IMAGES là thư mục ảnh của tests/ocr_bench/make.py
    if (process.env.IMAGES) {
        await page.evaluate(() => { location.hash = '#ocr'; });
        await page.setInputFiles('#fileGallery', path.join(process.env.IMAGES, 'exam0-zalo.jpg'));
        const [sent] = await Promise.all([page.waitForRequest((r) => r.url() === `${ORIGIN}/api/ocr/words`, { timeout: 60000 }), page.click('#btnStartOcr')]);
        assert.ok(sent.postDataJSON().words.length > 20);
        await page.waitForSelector('.review-table [data-f="iso_date"]');
        assert.equal(await page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('ued-scan')).length), 0);
    }
    assert.deepEqual(errors, []);
    await browser.close();
    server.close();
    console.log('Đạt');
})().catch((e) => { console.error(e); process.exit(1); });
