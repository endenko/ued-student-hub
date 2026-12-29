/* Chạy tay khi máy chủ đang bật: BASE=http://localhost:5055 node tests/browser_data.js
 * Dữ liệu trên máy: nhập tay, sao lưu và khôi phục, tệp lịch, ngày giao học kỳ. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:5055';
const errors = [];
const at = (iso) => ({ time: new Date(`${iso}+07:00`) });

async function open(browser, when) {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 700 }, serviceWorkers: 'block', timezoneId: 'Asia/Ho_Chi_Minh' });
    await ctx.route((u) => !u.href.startsWith(BASE) && /^https?:/.test(u.href), (r) => r.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errors.push(e.message));
    if (when) await page.clock.install(at(when));
    await page.goto(`${BASE}/`);
    await page.waitForSelector('main .hero-blue');
    return page;
}
const db = (page, fn, arg) => page.evaluate(`(async () => { const d = await import('/static/app/db.js'); return (${fn})(d, ${JSON.stringify(arg ?? null)}); })()`);
const go = async (page, route) => { await page.evaluate((r) => { location.hash = `#${r}`; }, route); await page.waitForTimeout(500); };
const toast = (page, text) => page.getByText(text).first().waitFor();

async function backup(browser) {
    const page = await open(browser);
    await db(page, (d) => d.loadDemoData());
    const count = () => db(page, async (d) => (await d.getAll('student_courses')).length);
    const before = await count();
    assert.ok(before > 5);
    const saved = await db(page, (d) => d.exportAllData());
    await go(page, 'settings');
    const restore = async (body, says) => {
        await page.setInputFiles('#fileImpJson', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(body) });
        await page.getByRole('button', { name: 'Khôi phục', exact: true }).last().click();
        await toast(page, says);
    };
    // Tệp hỏng kiểu nào cũng không được đụng tới dữ liệu đang có.
    await restore('không phải json', 'không phải bản sao lưu');
    assert.equal(await count(), before);
    await restore(JSON.stringify({ stores: {} }), 'không có dữ liệu nào');
    assert.equal(await count(), before);
    await restore(JSON.stringify({ stores: { student_courses: [{ recordId: { la: 1 }, courseName: 'Hỏng' }] } }), 'bị hỏng');
    assert.equal(await count(), before);
    // Xóa bớt rồi khôi phục từ tệp tốt thì đủ lại như cũ.
    await db(page, (d) => d.clearStore('student_courses'));
    assert.equal(await count(), 0);
    await restore(JSON.stringify(saved), 'Đã khôi phục dữ liệu');
    assert.equal(await count(), before);
    await page.context().close();
}

async function calendarFile(browser) {
    const page = await open(browser);
    const ics = await page.evaluate(async () => (await import('/static/app/backup.js')).buildIcsText({
        weekStartDate: '2026-12-28', totalWeeks: 3,
        classes: [{ timetableId: 'a', courseName: 'Toán, lớp A', weekday: 4, startTime: '08:00', endTime: '10:00', studyWeeks: [2] },
            { timetableId: 'b', courseName: 'Mọi tuần', weekday: 8, startTime: '13:00', endTime: '14:30', studyWeeks: [] },
            { timetableId: 'c', courseName: 'Chưa có giờ', weekday: 2, startTime: '', studyWeeks: [1] }],
        exams: [{ examId: 'x', courseName: 'Lý', examDate: '2027-01-05', startTime: '08:00', endTime: '10:00' }, { examId: 'y', courseName: 'Hóa', examDate: '2027-01-06', startTime: '07:30' }],
    }));
    const events = ics.split('BEGIN:VEVENT').slice(1).map((e) => [/SUMMARY:(.*)\r/, /DTSTART:(.*)\r/, /DTEND:(.*)\r/].map((r) => e.match(r)[1]));
    assert.deepEqual(events, [
        ['Toán\\, lớp A', '20270106T080000', '20270106T100000'],
        ['Mọi tuần', '20270103T130000', '20270103T143000'], ['Mọi tuần', '20270110T130000', '20270110T143000'], ['Mọi tuần', '20270117T130000', '20270117T143000'],
        ['Thi Lý', '20270105T080000', '20270105T100000'], ['Thi Hóa', '20270106T073000', '20270106T090000'],
    ]);
    await page.context().close();
}

async function typing(browser) {
    const page = await open(browser, '2026-12-29T09:00:00');
    await db(page, (d) => d.loadDemoData());
    await go(page, 'timetable');
    await page.getByRole('button', { name: 'Thêm buổi học' }).first().click();
    await page.fill('#fCourseName', 'Buổi thử');
    await page.fill('#fPeriods', '1-3');
    await page.locator('#fPeriods').blur();
    assert.deepEqual([await page.inputValue('#fStart'), await page.inputValue('#fEnd')], ['07:00', '09:35']);
    const save = () => page.locator('#ttForm button[type=submit]').click();
    await page.fill('#fWeeks', 'mười');
    await save(); await toast(page, 'Tuần học chưa đúng');
    await page.fill('#fWeeks', '1-15, 17');
    await page.fill('#fEnd', '06:00');
    await save(); await toast(page, 'Giờ kết thúc phải sau');
    await page.fill('#fEnd', '09:35');
    await save(); await toast(page, 'Đã thêm buổi học');
    const cl = await db(page, async (d) => (await d.getAll('timetables')).find((t) => t.courseName === 'Buổi thử'));
    assert.deepEqual(cl.periods, [1, 2, 3]);
    assert.deepEqual(cl.studyWeeks, [...Array(15).keys()].map((i) => i + 1).concat(17));

    // Chọn nhầm Thứ Tư: tuần 1 vẫn tính từ Thứ Hai, nếu không mọi buổi học lệch hai ngày.
    await go(page, 'semesters');
    await page.locator('[data-edit="2026-2027__hk1"]').click();
    await page.fill('#seDate', '2026-08-19');
    await page.locator('#semEdit button[type=submit]').click();
    await toast(page, 'Tuần 1 tính từ Thứ Hai 17/8');
    assert.equal(await db(page, async (d) => (await d.getById('semesters', '2026-2027__hk1')).weekStartDate), '2026-08-17');

    // Màn hình nhỏ nhất: Bảng điểm không được tràn khung.
    await go(page, 'grades');
    assert.deepEqual(await page.locator('main .card').evaluateAll((l) => l.filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length), 0);
    await page.context().close();
}

async function termEdges(browser) {
    // Trước ngày vào học kỳ không được báo có buổi học.
    const early = await open(browser, '2026-08-12T06:00:00');
    await db(early, async (d) => { await d.loadDemoData(); });
    await go(early, 'exams'); await go(early, 'dashboard');
    assert.match(await early.locator('main .hero-blue').innerText(), /Chưa vào học kỳ[\s\S]*Không có lịch hôm nay/);
    await early.context().close();
    // Đúng ngày đầu tuần 1 thì có.
    const first = await open(browser, '2026-08-17T06:00:00');
    await db(first, async (d) => { await d.loadDemoData(); const t = await d.getById('timetables', 'demo_t1'); await d.putItem('timetables', { ...t, studyWeeks: [1] }); });
    await go(first, 'exams'); await go(first, 'dashboard');
    assert.match(await first.locator('main').innerText(), /Tuần 1 [\s\S]*Cấu trúc dữ liệu và giải thuật/);
    await first.context().close();
    // Sang học kỳ 2 thì tự chuyển, kể cả lúc rạng sáng giờ Việt Nam.
    const next = await open(browser, '2026-12-28T00:30:00');
    assert.match(await next.locator('main .hero-blue').innerText(), /28\/12\/2026 · Tuần 1 · Học kỳ 2/);
    await next.context().close();
}

async function stickyParts(browser) {
    // Ô hỏi trợ lý phải bấm được ngay khi mở trang, không nằm dưới thanh điều hướng.
    const page = await open(browser);
    await go(page, 'assistant');
    await page.waitForSelector('#msg');
    const hit = () => page.evaluate(() => { const b = document.querySelector('#msg').getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.id; });
    assert.equal(await hit(), 'msg');
    // Cuộn dài thì thanh trên cùng và dải kết quả vẫn ở lại.
    await db(page, (d) => d.loadDemoData());
    await go(page, 'simulator');
    await page.locator('main .segmented button, main .seg button, main [role=tab]').nth(1).click();
    await page.waitForSelector('#out');
    const top = (s) => page.locator(s).evaluate((e) => Math.round(e.getBoundingClientRect().top));
    const from = await top('#out');
    await page.evaluate((y) => scrollTo(0, y), from + 60);
    await page.waitForTimeout(200);
    assert.equal(await top('.topbar'), 0);
    assert.ok(await top('#out') >= 50, `dải kết quả trôi mất: ${await top('#out')}`);
    await page.screenshot({ path: '/tmp/sticky.png' });
    await page.context().close();
}

(async () => {
    const browser = await chromium.launch();
    for (const [name, run] of Object.entries({ backup, calendarFile, typing, termEdges, stickyParts })) { await run(browser); console.log('ok', name); }
    assert.deepEqual(errors, []);
    console.log('Đạt');
    await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
