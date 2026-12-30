/* Sổ môn học, kế hoạch ôn thi, giờ rảnh chung, thẻ nhớ giãn cách, sổ thực tập, sổ chi tiêu.
 *   BASE=http://localhost:5055 OUT=/tmp/tools node tests/browser_tools.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:5055';
const OUT = process.env.OUT || '/tmp/tools';
const errors = [];
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** Quy tắc tính, chạy trong trình duyệt với ngày giờ cố định. */
const rules = () => (async () => {
    const S = await import('/static/app/hub/srs.js');
    const F = await import('/static/app/hub/free-slots.js');
    const { planReview } = await import('/static/app/hub/review-plan.js');
    const M = await import('/static/app/hub/money.js');
    const day = '2026-12-30';
    let c = { cardId: 'a' };
    const good = [];
    for (let i = 0; i < 5; i++) { c = S.review(c, 'good', day); good.push(c.interval); }
    const lost = S.review(c, 'again', day);
    const now = new Date(2026, 11, 30, 8, 0); // Thứ Tư
    const sem = { semesterId: 's', weekStartDate: '2026-12-28', totalWeeks: 16 };
    const classes = [{ semesterId: 's', courseName: 'A', weekday: 4, startTime: '13:00', endTime: '15:40', studyWeeks: [1, 2] }, { semesterId: 's', courseName: 'B', weekday: 5, startTime: '07:00', endTime: '09:40', studyWeeks: [2] }];
    const exams = [{ examId: 'x', courseName: 'X', examDate: '2027-01-02', startTime: '07:30', endTime: '09:00' }, { examId: 'y', courseName: 'Y', examDate: '2027-01-05', startTime: '13:30', endTime: '15:00' }];
    const source = { classes, sem, exams, busy: [{ day: 5, from: '19:00', to: '22:00' }] };
    const prefs = { parts: ['afternoon', 'evening'], length: 60, perDay: 2, hours: {} };
    const plan = planReview({ needs: [{ exam: exams[0], sessions: 3 }, { exam: exams[1], sessions: 4 }], source, prefs, now });
    const tight = planReview({ needs: [{ exam: exams[0], sessions: 20 }], source, prefs, now });
    const bits = F.busyBits(source, '2026-12-28');
    const me = { start: '2026-12-28', bits };
    const none = { start: '2026-12-28', bits: bits.map(() => 0) };
    return {
        good, lost: [lost.interval, lost.due, lost.mastered], easy: S.review({}, 'easy', day).interval,
        legacy: [S.isDue({ mastered: false }, day), S.isDue({ mastered: true, lastReviewedAt: '2026-12-29T03:00:00Z' }, day)],
        plan: plan.sessions.map((s) => [s.exam.courseName, s.date, s.from, s.to]), short: plan.short.length, tightShort: tight.short[0].todo, tightLast: tight.sessions.at(-1).date,
        round: JSON.stringify(F.unpackBits(F.packBits(bits))) === JSON.stringify(bits), size: F.packBits(bits).length, bad: [F.unpackBits('abc'), F.unpackBits('%%')],
        wed: F.commonFree([me, none], '2026-12-30', 60).map((x) => x.map(F.clock)), old: F.commonFree([me, { ...none, start: '2026-11-01' }], '2026-12-30'),
        money: ['25k', '25.000', '1tr2', '1,5 triệu', '3tr', '40000', 'abc', '12.34', '1tr250'].map(M.parseMoney),
        month: M.monthSum([{ date: '2026-12-01', kind: 'out', amount: 500000 }, { date: '2026-12-02', kind: 'in', amount: 200000 }, { date: '2026-11-30', kind: 'out', amount: 9 }], '2026-12', 1000000, '2026-12-30'),
    };
})();

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    const run = async (name, width, height) => {
        const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' });
        await ctx.addInitScript(() => { window.print = () => { window.printed = document.querySelector('.print-paper').innerText; }; });
        const page = await ctx.newPage();
        page.setDefaultTimeout(9000);
        page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
        const sent = [];
        page.on('request', (r) => { if (r.method() === 'POST') sent.push(r.url()); });
        const fits = async (label) => {
            const wide = await page.evaluate(() => [...document.querySelectorAll('main *, #activeModal *')].filter((e) => !e.closest('.segmented, .table-wrap') && e.getBoundingClientRect().width && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.className || e.tagName).slice(0, 4));
            assert.deepEqual(wide, [], `${label} tràn ngang`);
            await page.screenshot({ path: `${OUT}/${name}-${label}.png`, fullPage: true });
        };
        const go = async (hash, ready) => { await page.evaluate((h) => { location.hash = '#dashboard'; location.hash = `#${h}`; }, hash); await page.waitForSelector(ready); await page.waitForTimeout(250); };
        const rows = (store) => page.evaluate(async (s) => (await import('/static/app/db.js')).getAll(s), store);

        await page.goto(BASE);
        await page.waitForSelector('main .hero-blue');
        if (name === 'phone') {
            const r = await page.evaluate(rules);
            assert.deepEqual(r.good, [1, 3, 8, 20, 50]);
            assert.deepEqual(r.lost, [0, '2026-12-30', false]);
            assert.equal(r.easy, 4);
            assert.deepEqual(r.legacy, [true, false]);
            assert.equal(r.short, 0);
            assert.equal(r.plan.length, 7);
            assert.ok(r.plan.every(([n, d]) => d < (n === 'X' ? '2027-01-02' : '2027-01-05')), JSON.stringify(r.plan));
            assert.ok(r.plan.every(([, d, from]) => !(d === '2026-12-30' && from < '15:40')), 'xếp trùng giờ học');
            assert.ok(r.plan.every(([, d, from]) => !(d === '2026-12-31' && from >= '18:00')), 'xếp trùng giờ bận riêng');
            assert.equal(r.tightShort, 14);
            assert.equal(r.tightLast, '2027-01-01');
            assert.ok(r.round && r.size < 200);
            assert.deepEqual(r.bad, [null, null]);
            assert.deepEqual(r.wed, [['06:00', '13:00'], ['16:00', '22:00']]);
            assert.equal(r.old, null);
            assert.deepEqual(r.money, [25000, 25000, 1200000, 1500000, 3000000, 40000, 0, 0, 1250000]);
            assert.equal(r.month.left, 700000);
            assert.equal(r.month.perDay, 350000);
        }
        // Trang trống của người mới
        for (const [h, sel] of [['courses', '.empty-state'], ['free', '#frGrid .fr-day'], ['practice', '.empty-state'], ['money', '#mForm']]) { await go(h, sel); await fits(`trong-${h}`); }
        await page.evaluate(async () => (await import('/static/app/db.js')).loadDemoData());

        // Sổ môn học
        await go('courses', '.cr-card');
        await fits('so-mon');
        await page.locator('.cr-card', { hasText: 'Cấu trúc dữ liệu' }).click();
        await page.waitForSelector('#nNew');
        assert.match(await page.innerText('main'), /Cây nhị phân tìm kiếm/);
        await page.click('#nNew');
        await page.fill('#nForm [name=text]', 'Ôn <b>đồ thị</b>');
        await page.setInputFiles('#nFile', { name: 'bang.png', mimeType: 'image/png', buffer: PNG });
        await page.waitForSelector('#nPhoto img');
        await page.click('#nForm .btn-primary');
        await page.waitForSelector('.cr-photo img');
        assert.match(await page.innerText('main'), /Ôn <b>đồ thị<\/b>/);
        await page.fill('#lForm [name=text]', 'Slide');
        await page.fill('#lForm [name=url]', 'javascript:alert(1)');
        await page.click('#lForm .btn');
        await page.waitForTimeout(200);
        assert.equal((await rows('course_notes')).filter((n) => n.text === 'Slide').length, 0, 'nhận liên kết nguy hiểm');
        await page.fill('#lForm [name=url]', 'drive.google.com/abc');
        await page.click('#lForm .btn');
        await page.waitForSelector('a[href="https://drive.google.com/abc"]');
        await page.fill('#tForm [name=title]', 'Bài tập cây');
        await page.fill('#tForm [name=date]', await page.evaluate(() => { const d = new Date(Date.now() + 3 * 864e5); return d.toLocaleDateString('sv-SE'); }));
        await page.click('#tForm .btn');
        await page.getByText('Bài tập cây').waitFor();
        await fits('mot-mon');

        // Kế hoạch ôn thi, giờ bận riêng, đánh dấu xong, xếp lại không nhân đôi
        await go('study', '[data-tab=exam_prep]');
        await page.click('[data-tab=exam_prep]');
        await page.click('#rvBusy');
        await page.fill('#bzForm [name=label]', 'Làm thêm');
        await page.click('#bzForm .btn-soft');
        await page.waitForSelector('#bzList [data-del]');
        await fits('gio-ban');
        await page.click('#bzDone');
        await page.waitForSelector('#rvForm');
        await page.click('#rvPlan');
        await page.waitForSelector('#rvList [data-done]');
        await fits('on-thi');
        const plan = (await rows('reminders')).filter((r) => r.category === 'review');
        assert.ok(plan.length > 3 && plan.every((r) => r.endTime > r.dueDate.slice(11)));
        await page.locator('#rvList [data-done]').first().click();
        await page.waitForTimeout(300);
        await page.click('#rvPlan');
        await page.waitForTimeout(600);
        const next = (await rows('reminders')).filter((r) => r.category === 'review');
        assert.equal(next.filter((r) => r.isCompleted).length, 1);
        assert.ok(next.length <= plan.length + 1, `${plan.length} thành ${next.length}`);
        assert.equal(new Set(next.map((r) => r.dueDate)).size, next.length, 'hai buổi ôn cùng giờ');

        // Giờ rảnh chung: gửi, bạn mở liên kết trên máy khác, thêm lịch họp
        await go('free', '#frShare');
        await page.click('#frShare');
        await page.fill('#frName', 'Minh & Anh');
        await page.waitForSelector('#frQr[src^="data:"]');
        await fits('gui-gio');
        await page.evaluate(() => { navigator.share = undefined; navigator.clipboard.writeText = async (t) => { window.copied = t; }; });
        await page.click('#frSend');
        const link = await page.evaluate(() => window.copied);
        assert.ok(!/Cấu trúc|D9-301|312400123/.test(decodeURIComponent(link)), 'liên kết lộ môn học');
        const other = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' });
        const guest = await other.newPage();
        guest.on('pageerror', (e) => errors.push(`bạn: ${e.message}`));
        await guest.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
        await guest.getByText('Minh & Anh', { exact: true }).waitFor({ timeout: 9000 });
        assert.match(await guest.innerText('main'), /Đang so 2 người/);
        await other.close();
        await page.keyboard.press('Escape');
        await page.click('#frAdd');
        await page.fill('#flForm textarea', 'https://vi.du/#abc');
        await page.click('#flForm .btn');
        await page.waitForTimeout(150);
        assert.ok(await page.locator('#flForm').isVisible());
        await page.fill('#flForm textarea', link);
        await page.click('#flForm .btn');
        await page.getByText('Đang so 2 người').waitFor();
        await page.selectOption('#frWeek', '1');
        await fits('gio-ranh');
        await page.locator('[data-pick]').first().click();
        await page.fill('#mtForm [name=place]', 'Thư viện');
        await page.click('#mtForm .btn');
        await page.waitForTimeout(300);
        assert.equal((await rows('reminders')).filter((r) => r.title === 'Họp nhóm' && r.endTime).length, 1);

        // Thẻ nhớ
        await go('study', '[data-tab=flashcards]');
        await page.click('[data-tab=flashcards]');
        for (const id of ['#btnFcAgain', '#btnFcKnow', '#btnFcEasy', '#btnFcKnow']) { await page.click('#fcFlipBox'); await page.waitForTimeout(150); await page.click(id); await page.waitForTimeout(250); }
        await page.getByText('Hôm nay ôn xong rồi').waitFor();
        await fits('the-nho');

        // Sổ thực tập
        await go('practice', '.pr-card');
        await page.click('#pSet');
        await page.fill('#sForm [name=school]', 'THPT mẫu');
        await page.fill('#sForm [name=g_observe]', '8');
        await page.click('#sForm .btn-primary');
        await page.getByText('/ 8 tiết').waitFor();
        await page.click('#pNew');
        await fits('ghi-buoi');
        await page.fill('#pForm [name=title]', 'Dự giờ bài 6');
        await page.click('#pForm .btn-primary');
        await page.getByText('Dự giờ bài 6').waitFor();
        await fits('thuc-tap');
        await page.click('#pPrint');
        assert.match(await page.evaluate(() => window.printed), /NHẬT KÝ THỰC TẬP SƯ PHẠM[\s\S]*THPT mẫu[\s\S]*Dự giờ bài 6/);

        // Sổ chi tiêu
        await go('money', '#mBudget');
        await page.click('#mBudget');
        await page.fill('#bForm [name=budget]', '3tr');
        await page.click('#bForm .btn');
        await page.getByText(/Mỗi ngày còn lại nên chi dưới|trong 3\.000\.000/).first().waitFor();
        const before = (await rows('expenses')).length;
        await page.fill('#mForm [name=amount]', 'ba chục');
        await page.click('#mForm .btn');
        await page.fill('#mForm [name=amount]', '25k');
        await page.fill('#mForm [name=note]', 'Cà phê');
        await page.click('#mForm .btn');
        await page.getByText('Cà phê').waitFor();
        assert.equal((await rows('expenses')).length, before + 1);
        await page.getByText(/Hôm nay còn|Hôm nay đã chi hết/).first().waitFor();
        await page.fill('#mForm [name=amount]', '25');
        await page.click('#mForm .btn');
        await page.getByText(/thì gõ 25k/).first().waitFor();
        assert.equal((await rows('expenses')).length, before + 1, '25 đồng không được ghi');
        await fits('chi-tieu');

        // Học phí: chưa có đơn giá thì không bịa số, nhập rồi thì nhớ
        await go('study?tab=tuition', '#tuiRate');
        await page.click('[data-tui-type=ngoai_sp]');
        await page.getByText('Nhập đơn giá').waitFor();
        await page.fill('#tuiNewCr', '10');
        await page.locator('#tuiNewCr').blur();
        await page.fill('#tuiRate', '500000');
        await page.locator('#tuiRate').blur();
        await page.getByText('5.000.000 đ').first().waitFor();
        await fits('hoc-phi');
        await go('dashboard', 'main .hero-blue');
        await go('study?tab=tuition', '#tuiRate');
        assert.equal(await page.inputValue('#tuiRate'), '500000');

        // Danh mục: thêm hai lần cùng học kỳ thì không tạo dòng trùng
        await go('catalog', '[data-add-cat]');
        const courseCount = (await rows('student_courses')).length;
        for (let i = 0; i < 2; i++) {
            await page.locator('[data-add-cat]').first().click();
            await page.click('#catAddForm [type=submit]');
            await page.getByText(/Đã thêm|đã có trong/).first().waitFor();
            await page.waitForTimeout(300);
            await page.keyboard.press('Escape');
        }
        assert.equal((await rows('student_courses')).length, courseCount + 1);

        // Tổng quan có buổi ôn; sao lưu rồi khôi phục giữ đủ ba kho mới; xóa mẫu chỉ xóa mẫu
        await go('dashboard', '.quick-grid');
        await fits('tong-quan');
        const left = await page.evaluate(async () => {
            const d = await import('/static/app/db.js');
            const dump = JSON.parse(JSON.stringify(await d.exportAllData()));
            await d.clearAllStores();
            await d.importAllData(dump);
            const kept = await Promise.all(['course_notes', 'practice_logs', 'expenses'].map(async (s) => (await d.getAll(s)).length === dump.stores[s].length));
            await d.clearDemoData();
            return [kept, await Promise.all(['course_notes', 'practice_logs', 'expenses', 'flashcards'].map(async (s) => (await d.getAll(s)).length))];
        });
        assert.deepEqual(left, [[true, true, true], [2, 1, 1, 0]]);
        assert.deepEqual(sent, [], 'gửi dữ liệu lên máy chủ');
        await ctx.close();
    };
    await Promise.all([run('phone', 360, 780), run('desktop', 1366, 850)]);
    assert.deepEqual(errors, []);
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e, errors); process.exit(1); });
