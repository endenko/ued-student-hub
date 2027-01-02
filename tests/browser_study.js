/* Đơn thư, luyện đề, khóa luận, hồ sơ xin việc, thói quen.
 *   BASE=http://localhost:5055 OUT=/tmp/study node tests/browser_study.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:5055';
const OUT = process.env.OUT || '/tmp/study';
const errors = [];

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    const run = async (name, width, height) => {
        const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', timezoneId: 'Asia/Ho_Chi_Minh', acceptDownloads: true });
        await ctx.addInitScript(() => { window.print = () => { window.printed = document.querySelector('.print-paper').innerText; };
            // Bộ nhớ tạm dùng chung giữa các cửa sổ, nên mỗi trang giữ riêng chữ đã chép.
            Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copied = t; }, write: async ([i]) => { window.copied = await (await i.getType('text/plain')).text(); } } });
        });
        const page = await ctx.newPage();
        page.setDefaultTimeout(9000);
        page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
        await page.clock.install({ time: new Date('2027-01-04T08:00:00+07:00') });
        const go = async (hash, ready) => { await page.evaluate((h) => { location.hash = '#dashboard'; location.hash = `#${h}`; }, hash); await page.waitForSelector(ready); await page.clock.runFor(300); };
        const fits = async (label) => {
            const wide = await page.evaluate(() => [...document.querySelectorAll('main *, .modal-sheet *')].filter((e) => !e.closest('.segmented, .table-wrap') && e.getBoundingClientRect().width && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.className || e.tagName).slice(0, 4));
            assert.deepEqual(wide, [], `${label} tràn ngang`);
            await page.screenshot({ path: `${OUT}/${name}-${label}.png`, fullPage: true });
        };
        const rows = (store) => page.evaluate(async (s) => (await import('/static/app/db.js')).getAll(s), store);
        const clip = async () => { await page.waitForFunction(() => window.copied); return page.evaluate(() => { const t = window.copied; window.copied = ''; return t; }); };
        const yes = () => page.click('#activeModal [data-ok]');

        await page.goto(BASE);
        await page.waitForSelector('main .hero-blue');
        await page.evaluate(async () => {
            const db = await import('/static/app/db.js');
            const sem = await db.getCurrentSemester();
            await db.putItem('timetables', { timetableId: 't1', semesterId: sem.semesterId, courseName: 'Giáo dục học', courseCode: '1', weekday: 2, startPeriod: 1, endPeriod: 3, startTime: '07:00', endTime: '09:30', lecturer: 'Trần Thị B', classroom: 'A5-201' });
            await db.putItem('student_profile', { ...(await db.getProfile()), fullName: 'Lê <b>An</b>', studentId: '312000001', major: 'Sư phạm Tin học' });
        });

        // ---- Đơn, thư
        await go('letters', '[data-new=nghi-hoc]'); await fits('don-thu');
        await page.click('[data-new=nghi-hoc]');
        await page.waitForSelector('#ltPrint');
        await page.click('#ltPrint'); // thiếu ô bắt buộc thì không in
        assert.equal(await page.evaluate(() => window.printed), undefined);
        await page.fill('[data-f=course]', 'Giáo dục học');
        assert.equal(await page.inputValue('[data-f=to]'), 'Trần Thị B', 'tên thầy cô lấy từ lịch học');
        await page.fill('[data-f=from]', '2027-01-05');
        await page.fill('[data-f=why]', 'Bị sốt <i>cao</i>.');
        await page.fill('[data-me=className]', '24CNTT1');
        await page.press('[data-me=className]', 'Tab');
        await fits('don-nghi-hoc');
        await page.click('#ltPrint');
        await page.waitForFunction(() => window.printed);
        let text = await page.evaluate(() => window.printed);
        for (const want of ['CỘNG HÒA XÃ HỘI', 'ĐƠN XIN NGHỈ HỌC', 'Trần Thị B', 'Lê <b>An</b>', '312000001', '24CNTT1', 'ngày 05/01/2027', 'bị sốt <i>cao</i>.', 'ngày 04 tháng 01 năm 2027']) assert.ok(text.includes(want), want);
        assert.equal((await rows('student_profile'))[0].className, '24CNTT1');
        const [doc] = await Promise.all([page.waitForEvent('download'), page.click('#ltWord')]);
        assert.match(doc.suggestedFilename(), /^Xin-nghi-mot-buoi-hoc.*\.doc$/);
        await page.click('#ltOwnBox summary');
        await page.fill('#ltOwn', 'Lời văn của em.');
        assert.match(await page.innerText('#ltView'), /Lời văn của em/);
        await page.click('#ltBack');
        await page.waitForSelector('.lt-row');
        await page.click('.lt-row a');
        await page.waitForSelector('#ltOwn');
        assert.equal(await page.inputValue('#ltOwn'), 'Lời văn của em.', 'mở lại còn lời văn đã sửa');
        await page.click('#ltReset');
        assert.match(await page.inputValue('#ltOwn'), /nghỉ học/);
        await go('letters?new=nop-muon', '#ltCopy');
        await page.fill('[data-f=what]', 'Tiểu luận'); await page.fill('[data-f=to2]', '2027-01-10'); await page.fill('[data-f=why]', 'Máy hỏng');
        await page.click('#ltCopy');
        assert.match(await clip(), /gia hạn[\s\S]*10\/01\/2027/);
        await go('letters', '.lt-row');
        assert.equal(await page.locator('.lt-row').count(), 2);
        await page.locator('.lt-row [data-del]').first().click(); await yes();
        await page.waitForFunction(() => document.querySelectorAll('.lt-row').length === 1);

        // ---- Luyện đề
        // Nút Quay lại của máy: từ một mục về danh sách, rồi mới về trang trước
        await page.evaluate(() => { location.hash = '#dashboard'; }); await page.waitForSelector('main .quick-grid');
        await page.evaluate(() => { location.hash = '#letters'; }); await page.click('.lt-row a'); await page.waitForSelector('#ltBack');
        await page.goBack(); await page.waitForSelector('.lt-row');
        await page.goForward(); await page.waitForSelector('#ltBack'); await page.goBack(); await page.waitForSelector('.lt-row');
        await page.goBack(); await page.waitForSelector('main .quick-grid [data-nav=targets]');
        await go('quiz', '#qzTry'); await fits('luyen-de-trong');
        await page.click('#qzNew');
        await page.fill('[name=title]', 'Đề <b>một</b>');
        await page.fill('[name=text]', 'Câu 1: Một cộng một?\nA. 1\n*B. 2\nC. 3\nCâu 2: Thủ đô Việt Nam?\nA. Huế\nB. Hà Nội\nĐáp án: B\nGiải thích: Từ 1945.\nCâu 3: Thiếu đáp án?\nA. x\nB. y\nCâu 4: 3 x 3?\nA. 9\nB. 6\nĐáp án: A');
        await page.clock.runFor(400);
        assert.match(await page.innerText('#qeSee'), /Đọc được 3 câu trong 4 câu[\s\S]*Câu 3: chưa có đáp án/);
        await fits('luyen-de-dan');
        await page.click('#qeForm .btn-primary'); await yes();
        await page.waitForSelector('#qdForm'); await fits('bo-de');
        // Luyện: sai câu đầu, đúng các câu sau
        await page.click('#qdForm .btn-primary');
        const answers = { 'Một cộng một?': '2', 'Thủ đô Việt Nam?': 'Hà Nội', '3 x 3?': '9' };
        const answer = async (right) => {
            const q = await page.innerText('#qpTitle');
            const opts = await page.locator('.qz-o span').allInnerTexts();
            await page.locator('.qz-o').nth(opts.findIndex((o) => (o === answers[q]) === right)).click();
        };
        await page.waitForSelector('#qpTitle');
        const missed = await page.innerText('#qpTitle');
        await answer(false);
        assert.match(await page.innerText('.qz-say'), /Chưa đúng/);
        await fits('luyen-sai');
        await page.click('#qpNext'); await answer(true);
        assert.match(await page.innerText('.qz-say'), /^Đúng/);
        // Tải lại trang giữa chừng vẫn làm tiếp
        await page.reload(); await page.waitForSelector('#qpTitle');
        assert.match(await page.innerText('.qz-top'), /Câu 2\/3/);
        await page.click('#qpNext'); await answer(true);
        await page.clock.runFor(70000);
        await page.click('#qpEnd');
        await page.waitForSelector('.qz-score');
        assert.equal(await page.innerText('.qz-score'), '6,7'); await fits('ket-qua');
        assert.equal((await rows('study_sessions')).filter((s) => s.mode === 'quiz').length, 1, 'ghi vào giờ tự học');
        await page.click('#qrWrong');
        await page.waitForFunction(() => document.querySelector('.qz-top strong').textContent === 'Câu 1/1');
        assert.equal(await page.innerText('#qpTitle'), missed);
        await answer(true); await page.click('#qpEnd');
        await page.waitForFunction(() => document.querySelector('.qz-score')?.textContent === '10');
        // Thi thử: hết giờ thì tự nộp, câu bỏ trống là sai
        await page.click('#qrBack');
        await page.selectOption('[name=mode]', 'exam'); await page.fill('[name=min]', '1');
        await page.click('#qdForm .btn-primary'); await page.waitForSelector('#qpAll');
        await answer(true);
        assert.equal(await page.locator('.qz-say').count(), 0, 'thi thử không lộ đáp án');
        await page.click('#qpAll'); await fits('thi-cac-cau'); await page.keyboard.press('Escape');
        await page.keyboard.press('ArrowRight');
        await page.waitForFunction(() => /Câu 2\/3/.test(document.querySelector('.qz-top').textContent));
        await page.keyboard.press('b');
        await page.waitForSelector('.qz-o.on');
        await page.clock.runFor(61000);
        await page.waitForSelector('.qz-score');
        const runs = await rows('quiz_runs');
        assert.equal(runs.length, 3); assert.ok(runs.some((r) => r.mode === 'exam' && r.total === 3 && r.secs <= 60));
        // Gửi bằng liên kết, máy khác nhận được, liên kết hỏng thì báo
        await page.click('#qrBack'); await page.waitForSelector('#qdShare');
        await page.evaluate(() => { navigator.share = undefined; });
        await page.click('#qdShare'); await page.waitForFunction(() => [...document.querySelectorAll('.toast')].some((t) => /liên kết bộ đề/.test(t.textContent)));
        const link = await clip();
        await go(link.split('#')[1], '#qoSave'); await page.click('#qoSave');
        await page.waitForSelector('#qdForm');
        assert.equal((await rows('quizzes')).length, 2);
        await go('quiz?d=hong', '.toast');
        await page.waitForFunction(() => [...document.querySelectorAll('.toast')].some((t) => /bị hỏng/.test(t.textContent)));
        await page.setInputFiles('#qzPick', { name: 'de.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ title: 'Tệp', qs: [{ q: 'a?', o: ['1', '2'], a: 0 }, { q: 'hỏng', o: ['1'], a: 5 }] })) });
        await page.waitForSelector('#qoSave'); assert.match(await page.innerText('#activeModal'), /1 câu/);
        await page.keyboard.press('Escape'); await fits('cac-bo-de');

        // ---- Khóa luận
        await go('thesis', '#thNew'); await fits('khoa-luan-trong'); await page.click('#thNew');
        await page.fill('[name=title]', 'Dạy học <b>dự án</b>'); await page.fill('[name=advisor]', 'TS. Mẫu');
        await page.fill('[name=start]', '2027-01-04'); await page.fill('[name=due]', '2027-05-14'); await page.press('[name=due]', 'Tab');
        assert.match(await page.innerText('#thSee'), /14\/05\/2027/);
        await page.click('#thForm .btn-primary');
        await page.waitForSelector('.th-step');
        assert.equal(await page.locator('.th-step').count(), 8);
        assert.equal((await rows('reminders')).filter((r) => r.thesisId).length, 8, 'mốc nằm trong Nhắc nhở');
        await page.locator('[data-done]').first().check();
        await page.waitForFunction(() => document.querySelectorAll('.th-step.done').length === 1); await fits('khoa-luan-moc');
        await page.click('[data-tab=parts]'); await page.waitForSelector('[data-state="0"]');
        await page.selectOption('[data-state="0"]', '3');
        await page.waitForFunction(() => document.querySelector('[data-state="0"]').value === '3');
        await page.fill('#tpForm [name=n]', 'Phụ lục'); await page.click('#tpForm .btn'); await page.waitForSelector('[data-state="5"]'); await fits('khoa-luan-phan');
        await page.click('[data-tab=meets]'); await page.waitForSelector('#tmForm');
        await page.fill('#tmForm [name=note]', 'Thu hẹp phạm vi'); await page.fill('#tmForm [name=todo]', 'Sửa chương 1\n\nThêm bảng'); await page.fill('#tmForm [name=due]', '2027-01-12');
        await page.click('#tmForm .btn-primary'); await page.waitForSelector('article.card'); await fits('khoa-luan-gap');
        assert.equal((await rows('reminders')).filter((r) => r.thesisId).length, 10);
        await page.click('[data-tab=sources]'); await page.waitForSelector('#srNew');
        const source = async (type, v) => { await page.click('#srNew'); await page.selectOption('#srForm [name=type]', type); for (const [k, x] of Object.entries(v)) await page.fill(`#srForm [name=${k}]`, x); if (v.url === 'bad') return; await page.click('#srForm .btn-primary'); await page.waitForFunction(() => !document.querySelector('#activeModal')); };
        await source('book', { authors: 'Nguyễn Văn Út\nTrần B', year: '2020', title: 'Sách <i>mẫu</i>', publisher: 'NXB Giáo dục' });
        await source('article', { authors: 'Smith, John', year: '2022', title: 'Project work', inside: 'Journal', volume: '2', issue: '1', pages: '3-9' });
        await page.waitForFunction(() => document.querySelectorAll('.th-ref').length === 2); await fits('khoa-luan-tai-lieu');
        const apa = await page.locator('.th-ref p').allInnerTexts();
        assert.ok(apa[0].includes('Smith, J.') || apa[1].includes('Smith, J.'), apa.join('|'));
        await page.click('[data-style=ieee]');
        await page.waitForFunction(() => document.querySelector('[data-style=ieee]').getAttribute('aria-pressed') === 'true');
        assert.match(await page.locator('.th-ref p').first().innerText(), /^\[1\].*Sách <i>mẫu<\/i>/);
        await page.locator('[data-up]').nth(1).click();
        await page.waitForFunction(() => /Project work/.test(document.querySelector('.th-ref p').textContent));
        await page.click('#srCopy'); await page.waitForFunction(() => [...document.querySelectorAll('.toast')].some((t) => /chép danh mục/.test(t.textContent)));
        assert.match(await clip(), /\[1\].*Project work[\s\S]*\[2\]/);
        await page.click('#srNew'); await fits('them-tai-lieu'); await page.keyboard.press('Escape');

        // ---- Xin việc
        await go('jobs', '#jbNew'); await fits('xin-viec-trong'); await page.click('#jbNew');
        await page.fill('[name=org]', 'THPT <b>A</b>'); await page.fill('[name=due]', '2027-01-06'); await page.fill('[name=papers]', 'CV\nBảng điểm\nCV'); await fits('xin-viec-them');
        await page.click('#jbForm .btn-primary'); await page.waitForSelector('.jb-card');
        const note = async () => (await rows('reminders')).filter((r) => r.reminderId.startsWith('jb_')).map((r) => r.title);
        assert.deepEqual(await note(), ['Nộp hồ sơ: THPT <b>A</b>']);
        await page.locator('[data-paper]').first().check();
        await page.waitForFunction(() => /1\/2/.test(document.querySelector('.jb-card summary').textContent)); await fits('xin-viec');
        await page.click('[data-next]'); await page.waitForFunction(() => /Được mời/.test(document.querySelector('[data-next]')?.textContent));
        assert.deepEqual(await note(), [], 'đã nộp thì gỡ lời nhắc');
        await page.click('[data-next]'); await page.waitForSelector('#jbForm');
        await page.fill('[name=meetAt]', '2027-01-20T08:30'); await page.click('#jbForm .btn-primary');
        await page.waitForFunction(() => /08:30/.test(document.querySelector('.jb-card .badge')?.textContent));
        assert.deepEqual(await note(), ['Phỏng vấn, thi tuyển: THPT <b>A</b>']);

        // ---- Thói quen
        await go('habits', '#hbNew'); await fits('thoi-quen-trong');
        await page.click('[data-idea^="Học từ vựng"]'); await page.click('#hbForm .btn-primary');
        await page.waitForSelector('.hb-day.now'); await page.click('.hb-day.now');
        await page.waitForSelector('.hb-day.now.on'); assert.match(await page.innerText('.hb-card'), /1 lần liên tiếp/); await fits('thoi-quen');
        await go('dashboard', '.hb-strip'); assert.match(await page.innerText('.hb-strip'), /1\/1/);
        await page.click('.hb-chip'); await page.waitForFunction(() => /0\/1/.test(document.querySelector('.hb-strip').textContent)); await fits('tong-quan');
        assert.equal((await rows('habit_ticks')).length, 0);
        const planned = await page.evaluate(async () => { const { planNotices } = await import('/static/app/ui.js'); const db = await import('/static/app/db.js'); return planNotices({ habits: await db.getAll('habits'), ticks: [], settings: { notify: { enabled: true } } }).filter((i) => i.kind === 'habit').length; });
        assert.equal(planned, 7);

        // ---- Tìm kiếm, dữ liệu mẫu, sao lưu
        await page.keyboard.press('Control+k'); await page.fill('#gsearchInp', 'thủ đô');
        await page.waitForSelector('.gsearch-item'); assert.match(await page.innerText('#gsearchList'), /Bộ đề/); await page.keyboard.press('Escape');
        const counts = await page.evaluate(async () => {
            const db = await import('/static/app/db.js');
            const stores = ['quizzes', 'quiz_runs', 'theses', 'sources', 'jobs', 'habits', 'habit_ticks', 'reminders'];
            const n = async () => Object.fromEntries(await Promise.all(stores.map(async (s) => [s, (await db.getAll(s)).length])));
            const a = await n(); await db.loadDemoData(); const b = await n(); await db.clearDemoData(); return [a, b, await n()];
        });
        assert.deepEqual(counts[0], counts[2], 'xóa dữ liệu mẫu không đụng tới dữ liệu thật');
        assert.ok(Object.keys(counts[0]).every((k) => counts[1][k] > counts[0][k]));
        await page.evaluate(async () => (await import('/static/app/db.js')).loadDemoData());
        for (const [h, r] of [['quiz?id=demo_q1', '#qdForm'], ['thesis?id=demo_t1', '.th-step'], ['thesis?id=demo_t1&tab=sources', '.th-ref'], ['jobs', '.jb-card'], ['habits', '.hb-card']]) { await go(h, r); await fits(`mau-${h.replace(/\W+/g, '-')}`); }
        await ctx.close();
    };
    await Promise.all([run('pc', 1280, 860), run('dt', 360, 780)]);
    await browser.close();
    assert.deepEqual(errors, []);
    console.log('browser_study: đạt');
})().catch((e) => { console.error(e); process.exit(1); });
