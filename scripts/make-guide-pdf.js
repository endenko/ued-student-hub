/* Xuất Hướng dẫn thành PDF để gửi đi: BASE=http://localhost:5057 OUT=/tmp node scripts/make-guide-pdf.js */
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:5057';
(async () => {
    const browser = await chromium.launch();
    await Promise.all([['student', 'Sinh viên'], ['lecturer', 'Giảng viên'], ['school', 'Nhà trường']].map(async ([role, name]) => {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        await page.addInitScript(() => { window.print = () => { window.ready = true; }; });
        await page.goto(`${BASE}/#guide?role=${role}`);
        await page.click('#gPrint');
        await page.waitForFunction(() => window.ready);
        // Ảnh WebP bị Chromium ghi không nén vào PDF, đổi sang JPEG cho nhẹ.
        await page.evaluate(() => Promise.all([...document.querySelectorAll('.print-paper img')].map(async (img) => {
            await img.decode();
            const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
            c.getContext('2d').drawImage(img, 0, 0);
            img.src = c.toDataURL('image/jpeg', 0.82); await img.decode();
        })));
        await page.pdf({ path: `${process.env.OUT || '.'}/Huong-dan-Student-Hub-${name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ /g, '-')}.pdf`, printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: '<i></i>', footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#666">Trang <span class="pageNumber"></span> / <span class="totalPages"></span></div>', margin: { top: '12mm', bottom: '14mm', left: '12mm', right: '12mm' } });
    }));
    await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
