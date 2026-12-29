/* Quét bộ ảnh của make.py ngay trong trình duyệt, như trên điện thoại, rồi lưu kết quả để run.py chấm.
 *   BASE=http://localhost:5055 node tests/ocr_bench/phone.js /tmp/ocr [lọc tên] && python tests/ocr_bench/run.py /tmp/ocr --phone [lọc tên]
 * SLOW=4 làm CPU chậm 4 lần. AUTO=1 thử chế độ tự nhận diện. */
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
    const [folder, ...only] = process.argv.slice(2);
    const index = JSON.parse(fs.readFileSync(path.join(folder, 'index.json'))).filter((x) => !only.length || only.some((o) => x.file.includes(o)));
    const browser = await chromium.launch();
    const page = await browser.newPage({ serviceWorkers: 'block' });
    page.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
    await page.goto(process.env.BASE || 'http://localhost:5055');
    if (process.env.SLOW) {
        const root = await browser.newBrowserCDPSession();
        const rate = Number(process.env.SLOW);
        await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });
        void root;
    }
    const out = {};
    for (const { file, kind } of index) {
        const body = fs.readFileSync(path.join(folder, file)).toString('base64');
        const started = Date.now();
        out[file] = await page.evaluate(async ({ body, file, mode }) => {
            const { readImage } = await import('/static/app/scan.js');
            const blob = await (await fetch(`data:image/${file.endsWith('png') ? 'png' : 'jpeg'};base64,${body}`)).blob();
            try {
                const { words, grid, photo, times } = await readImage(new File([blob], file, { type: blob.type }), mode);
                const res = await fetch('/api/ocr/words', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ words, grid, mode, photo }) });
                return { ...await res.json(), times, words: words.length };
            } catch (e) { return { error: String(e), times: {} }; }
        }, { body, file, mode: process.env.AUTO ? 'auto' : kind });
        out[file].took = (Date.now() - started) / 1000;
        console.log(file, out[file].took, JSON.stringify(out[file].times), out[file].error || '');
    }
    fs.writeFileSync(path.join(folder, 'phone.json'), JSON.stringify(out));
    await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
