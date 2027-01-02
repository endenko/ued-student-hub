/* Điện thoại vẽ app tràn màn hình: thanh trạng thái ở trên và ba nút điều hướng ở dưới không được đè lên nút nào.
 *   BASE=http://localhost:5055 node tests/browser_insets.js */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:5055';
// rộng, cao, thanh trên, thanh dưới (48: ba nút, 24: vuốt, 0: máy cũ không tràn)
const PHONES = [[393, 852, 40, 48], [360, 740, 32, 48], [412, 915, 48, 24], [360, 640, 24, 0], [393, 852, 0, 0]];

/** Chạy trong trang: trả về những thứ nằm sai chỗ. */
function wrong([top, bottom]) {
    const out = [], tall = innerHeight, box = (e) => e.getBoundingClientRect();
    const bar = box(document.querySelector('.topbar')), nav = box(document.querySelector('.bottom-nav'));
    if (Math.abs(bar.top) > 1) out.push(`thanh trên ở ${bar.top}`);
    if (Math.abs(nav.bottom - tall) > 1) out.push(`thanh dưới ở ${nav.bottom}`);
    for (const e of document.querySelectorAll('.topbar button, .topbar a')) {
        const b = box(e);
        if (b.width && (b.top < top - 0.5 || b.bottom > bar.bottom + 0.5)) out.push(`nút trên ${e.id} ${b.top}`);
    }
    for (const e of document.querySelectorAll('.bn-item, .bn-item svg, .bn-item span')) {
        const b = box(e);
        if (b.width && (b.top < nav.top - 0.5 || b.bottom > tall - bottom + 0.5)) out.push(`nút dưới ${e.textContent.trim()} ${b.top}-${b.bottom}`);
    }
    if (document.documentElement.scrollWidth > innerWidth) out.push('tràn ngang');
    return [...new Set(out)];
}

(async () => {
    const browser = await chromium.launch();
    await Promise.all(PHONES.map(async ([width, height, top, bottom]) => {
        const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, serviceWorkers: 'block' })).newPage();
        await page.goto(BASE);
        await page.waitForSelector('main .hero-blue');
        await page.addStyleTag({ content: `:root { --safe-t: ${top}px !important; --safe-b: ${bottom}px !important; }` });
        for (const route of ['dashboard', 'timetable', 'exams', 'grades', 'ocr', 'assistant', 'settings']) {
            await page.evaluate((r) => { location.hash = `#${r}`; }, route);
            await page.waitForTimeout(500);
            for (const y of [0, 300, 99999]) {
                await page.evaluate((v) => scrollTo(0, v), y);
                await page.waitForTimeout(60);
                assert.deepEqual(await page.evaluate(wrong, [top, bottom]), [], `${width}×${height} ${top}/${bottom} #${route} cuộn ${y}`);
            }
        }
        // Menu và hộp thoại mở từ dưới lên: không chạm thanh trên, nút cuối nằm trên thanh điều hướng
        await page.click('#mobileMenu');
        await page.waitForSelector('#activeModal .modal-sheet');
        await page.waitForTimeout(300);
        const sheet = await page.evaluate(() => { const e = document.querySelector('#activeModal .modal-sheet'); return [e.getBoundingClientRect().top, parseFloat(getComputedStyle(e).paddingBottom)]; });
        assert.ok(sheet[0] >= top && sheet[1] >= bottom, `Hộp thoại ${sheet} trên máy ${top}/${bottom}`);
    }));
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e); process.exit(1); });
