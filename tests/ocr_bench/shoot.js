const { chromium } = require('playwright');
(async () => {
    const [out, jobs] = [process.argv[2], JSON.parse(process.argv[3])];
    const browser = await chromium.launch();
    for (const [stem, width] of jobs) {
        const page = await browser.newPage({ viewport: { width, height: 300 } });
        await page.goto(`file://${out}/${stem}.html`);
        await page.screenshot({ path: `${out}/_${stem}-${width}.png`, fullPage: true });
        await page.close();
    }
    await browser.close();
})();
