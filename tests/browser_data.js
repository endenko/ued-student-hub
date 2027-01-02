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
    await db(early, async (d) => {
        await d.loadDemoData();
        const { semesterId } = await d.ensureSemesterExists('2026-2027', '1');
        await d.setCurrentSemester(semesterId);
        await d.bulkPut('timetables', (await d.getAll('timetables')).map((t) => ({ ...t, semesterId })));
    });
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

async function demoToday(browser) {
    // Mở xem thử vào ngày học nào cũng thấy buổi học của hôm nay, học kỳ đang diễn ra.
    for (const [now, term] of [['2026-12-30T06:00:00', 'Học kỳ 2'], ['2027-01-04T06:00:00', 'Học kỳ 2'], ['2027-10-09T06:00:00', 'Học kỳ 1']]) {
        const page = await open(browser, now);
        await db(page, async (d) => { await d.loadDemoData(); });
        await go(page, 'exams'); await go(page, 'dashboard');
        const hero = await page.locator('main .hero-blue').innerText();
        assert.ok(hero.includes(term) && hero.includes('Còn 2 buổi học'), `${now}: ${hero}`);
        await page.context().close();
    }
}

async function firstRun(browser) {
    // Máy mới: bốn bước, chọn ngành, xem thử rồi trở lại đúng như cũ.
    const page = await open(browser);
    const steps = () => page.locator('.start-list li:not(.done)').count();
    assert.equal(await steps(), 4);
    assert.equal(await page.locator('main .kpi-card').count(), 0);
    await page.click('[data-start=who]');
    await page.waitForSelector('#pfProgram option:nth-child(2)', { state: 'attached' });
    await page.selectOption('#pfCohort', 'K2023');
    await page.selectOption('#pfProgram', { label: 'Sư phạm Tin học' });
    await page.selectOption('#pfCohort', 'K2025');
    assert.equal(await page.inputValue('#pfProgram'), 'Sư phạm Tin học (khóa 2024)', 'đổi khóa phải đổi sang chương trình của khóa đó');
    await page.fill('#pfName', 'Trần Thử');
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('.start-list li:not(.done)').length === 3);
    const mine = () => db(page, async (d) => { const [p, s] = [await d.getProfile(), await d.getCurrentSemester()]; return [p.fullName, p.major, p.faculty, p.cohort, p.programId, s.semesterId, (await d.getAll('semesters')).length, (await d.getAll('academic_years')).length].join('|'); });
    const before = await mine();
    assert.match(before, /Trần Thử\|Sư phạm Tin học\|[^|]+\|K2025\|Sư phạm Tin học \(khóa 2024\)/);
    await page.click('[data-start=demo]');
    await page.waitForSelector('.demo-strip');
    assert.match(await page.locator('.id-card').innerText(), /Nguyễn Minh Anh/);
    // Buổi học tự thêm trong lúc xem thử phải còn.
    await db(page, (d) => d.putItem('timetables', { timetableId: 'cua-toi', semesterId: '2026-2027__hk2', courseCode: 'X', courseName: 'Môn của tôi', weekday: 2, startTime: '07:00', endTime: '08:00', studyWeeks: [1] }));
    await page.click('[data-start=undemo]');
    await page.getByRole('button', { name: 'Xóa mẫu', exact: true }).last().click();
    await page.waitForSelector('.demo-strip', { state: 'detached' });
    assert.equal(await mine(), before);
    assert.deepEqual(await db(page, async (d) => [(await d.getAll('student_courses')).length, (await d.getAll('examinations')).length, (await d.getAll('timetables')).map((t) => t.timetableId).join()]), [0, 0, 'cua-toi']);
    // Đi thẳng tới ô dán, không phải tìm.
    await go(page, 'exams');
    await page.click('#empPasteEx');
    await page.waitForSelector('details[open] textarea[aria-label="Bảng lịch thi đã chép"]');
    // Cá nhân: ngành tự gõ vẫn lưu được.
    await go(page, 'settings');
    await page.selectOption('#pfProgram', 'own');
    await page.fill('#pfMajor', 'Ngành mới mở');
    await page.click('#profileForm [type=submit]');
    await toast(page, 'Đã lưu hồ sơ');
    assert.equal(await db(page, async (d) => { const p = await d.getProfile(); return p.major + p.programId; }), 'Ngành mới mở');
    // Nhắc sao lưu khi đã có nhiều dữ liệu, lưu xong thì thôi.
    await db(page, (d) => d.bulkPut('student_courses', Array.from({ length: 8 }, (_, i) => ({ recordId: `b${i}`, semesterId: '2026-2027__hk1', academicYear: '2026-2027', semesterType: '1', courseCode: `T${i}`, courseName: `Môn ${i}`, credits: 2, score10: 8, letterGrade: 'B+', courseStatus: 'completed' }))));
    await go(page, 'dashboard');
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('[data-start=backup]')]);
    assert.match(file.suggestedFilename(), /\.json$/);
    await page.waitForSelector('[data-start=backup]', { state: 'detached' });
    await page.context().close();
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

/** Gõ nhầm: chỉ có dấu cách, năm 0026, ngày nghỉ ngoài học kỳ, tuần 1 sai năm. Không lần nào được lưu. */
async function badInput(browser) {
    const page = await open(browser, '2026-12-30T09:00:00');
    await db(page, (d) => d.loadDemoData());
    const count = (s) => db(page, async (d, name) => (await d.getAll(name)).length, s);
    const before = await count('reminders');
    await go(page, 'reminders');
    await page.getByRole('button', { name: 'Thêm nhắc nhở' }).first().click();
    const form = page.locator('#activeModal form');
    const title = form.locator('input[required]').first();
    await title.fill('   ');
    await form.locator('button[type=submit]').click();
    assert.equal(await count('reminders'), before);
    assert.equal(await title.inputValue(), '');
    await title.fill('Nộp bài');
    const date = form.locator('input[type=datetime-local]').first();
    await date.fill('0026-12-30T08:00');
    await form.locator('button[type=submit]').click();
    assert.equal(await count('reminders'), before);
    await date.fill('2026-12-31T08:00');
    await form.locator('button[type=submit]').click();
    await page.waitForSelector('#activeModal', { state: 'detached' });
    assert.equal(await count('reminders'), before + 1);

    await go(page, 'timetable');
    await page.getByRole('button', { name: 'Ngày nghỉ' }).first().click();
    await page.fill('#offFrom', '2028-01-01');
    await page.fill('#offTo', '2028-01-02');
    await page.locator('#offForm button.btn-primary, #offForm button[type=submit]').first().click();
    await toast(page, 'nằm ngoài học kỳ');
    assert.equal(await db(page, async (d) => (await d.getCurrentSemester()).daysOff?.length || 0), 0);
    await page.keyboard.press('Escape');

    await go(page, 'semesters');
    await page.locator('[data-edit]').first().click();
    await page.fill('#seDate', '2036-12-28');
    await page.locator('#semEdit button[type=submit]').click();
    await toast(page, 'không thuộc năm học');
    await page.keyboard.press('Escape');

    // Trình duyệt chặn chép: phải hiện liên kết, không hiện lỗi tiếng Anh. Hai bạn trùng tên mặc định không đè nhau.
    await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); navigator.clipboard.writeText = () => Promise.reject(new Error('denied')); });
    await go(page, 'free');
    await page.click('#frShare');
    await page.click('#frSend');
    assert.match(await page.locator('#activeModal textarea').inputValue(), /#free\?/);
    await page.keyboard.press('Escape');
    const links = await page.evaluate(async () => { const F = await import('/static/app/hub/free-slots.js'); const s = F.mondayIso(new Date()); return [0, 1].map((v) => `x/#free?${new URLSearchParams({ s, b: F.packBits(F.busyBits({ classes: [], sem: null, exams: [], busy: v ? [{ day: 3, from: '08:00', to: '10:00' }] : [] }, s)) })}`); });
    for (const l of links) { await page.click('#frAdd'); await page.fill('#flForm textarea', l); await page.locator('#flForm button').last().click(); await page.waitForTimeout(200); }
    assert.equal(await page.locator('[data-on]').count(), 2);
    await page.context().close();
}

(async () => {
    const browser = await chromium.launch();
    for (const [name, run] of Object.entries({ backup, calendarFile, typing, termEdges, demoToday, firstRun, stickyParts, badInput })) { await run(browser); console.log('ok', name); }
    assert.deepEqual(errors, []);
    console.log('Đạt');
    await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
