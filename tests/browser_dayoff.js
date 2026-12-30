/* Nghỉ lễ, báo nghỉ, dời buổi, đổi phòng, ghi vắng đúng buổi, đồng hồ tự học. Đồng hồ máy đặt ở 30/12/2026.
 *   BASE=http://localhost:5055 OUT=/tmp/dayoff node tests/browser_dayoff.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:5055';
const OUT = process.env.OUT || '/tmp/dayoff';
const SCALE = Number(process.env.SCALE || 1);
const errors = [];

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    await Promise.all([['phone', 390, 844], ['desktop', 1366, 850]].map(async ([name, width, height]) => {
        const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: SCALE, serviceWorkers: 'block', timezoneId: 'Asia/Bangkok' });
        const page = await ctx.newPage();
        page.setDefaultTimeout(8000);
        await page.clock.install({ time: new Date('2026-12-30T06:30:00+07:00') });
        page.on('pageerror', (e) => errors.push(e.message));
        const shot = (n) => page.screenshot({ path: `${OUT}/${name}-${n}.png` });
        const flat = async (what) => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `${what} tràn ngang`);
        const go = async (route, ready) => { await page.evaluate((r) => { location.hash = `#${r}`; }, route); await page.waitForSelector(ready); };
        await page.goto(BASE);
        await page.waitForSelector('main .hero-blue');
        await page.evaluate(async () => {
            const d = await import('/static/app/db.js');
            const sem = await d.ensureSemesterExists('2026-2027', '2');
            Object.assign(sem, { weekStartDate: '2026-12-28', totalWeeks: 16 });
            await d.putItem('semesters', sem);
            await d.setCurrentSemester(sem.semesterId);
            const weeks = Array.from({ length: 15 }, (_, i) => i + 1);
            const base = { semesterId: sem.semesterId, studyWeeks: weeks, periods: [1, 2, 3], startTime: '07:00', endTime: '09:45', classroom: 'A5-301' };
            await d.bulkPut('timetables', [
                { ...base, timetableId: 't1', courseCode: '', courseName: 'Giáo dục học', weekday: 6 },
                { ...base, timetableId: 't2', courseCode: '31721088', courseName: 'Ngữ văn', weekday: 3 },
                { ...base, timetableId: 't3', courseCode: '31721099', courseName: 'Tâm lý học', weekday: 3, startTime: '08:55', endTime: '11:45', studyWeeks: [2] },
            ]);
            await d.putItem('student_courses', { recordId: 'c1', semesterId: sem.semesterId, academicYear: '2026-2027', semesterType: '2', courseCode: '31721001', courseName: 'Giáo dục học', credits: 2, attemptNumber: 1, courseStatus: 'in_progress' });
        });
        await page.reload();

        // Tổng quan hỏi về ngày lễ, chọn nghỉ thì buổi thứ Sáu mất khỏi 7 ngày tới
        await page.waitForSelector('#holidayCard');
        assert.match(await page.textContent('#holidayCard'), /Tết Dương lịch, 1\/1/);
        assert.match(await page.textContent('.ag-card'), /Giáo dục học/);
        await flat('Tổng quan');
        await shot('hoi-le');
        await page.click('[data-hol=off]');
        await page.waitForSelector('#holidayCard', { state: 'detached' });
        assert.doesNotMatch(await page.textContent('.ag-card'), /Giáo dục học/);

        // Lịch học ghi rõ lý do nghỉ, rồi đặt buổi học bù
        await go('timetable', '#btnDaysOff');
        if (name === 'desktop') await page.click('[data-view=week]');
        await page.waitForSelector('.ag-off');
        assert.match(await page.textContent('.ag-off'), /Nghỉ, Tết Dương lịch/);
        await page.click('.ag-off');
        await page.waitForSelector('#chSave');
        assert.equal(await page.inputValue('#chDate'), '2027-01-01', 'mở từ buổi nào thì chọn sẵn buổi đó');
        await page.selectOption('#chKind', 'moved');
        await page.click('#chSave');
        await page.getByText('Chọn ngày học bù.').waitFor();
        await page.fill('#chTo', '2027-01-03');
        await page.fill('#chRoom', 'B3-201');
        await page.locator('.change-box').scrollIntoViewIfNeeded();
        await flat('Bảng buổi học');
        await shot('hoc-bu');
        await page.click('#chSave');
        await page.waitForSelector('[data-date="2027-01-03"] .ag-class');
        assert.match(await page.textContent('[data-date="2027-01-03"]'), /B3-201.*học bù cho 1\/1/);
        assert.match(await page.textContent('.ag-off'), /Dời sang/);
        await shot('lich-tuan');

        // Tuần 2 trùng giờ: lưới xếp cạnh nhau; báo nghỉ một buổi thì hết trùng
        await page.click('[data-view=grid]');
        await page.click('[data-week="2"]');
        await page.waitForSelector('.tt-block.conflict');
        const [a, b] = await Promise.all(['t2', 't3'].map((id) => page.locator(`[data-cl=${id}]`).boundingBox()));
        assert.ok(a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1, 'hai buổi trùng giờ không che nhau');
        await shot('luoi');
        await page.click('[data-cl=t3]');
        await page.waitForSelector('#chSave');
        await page.click('#chSave');
        await page.waitForSelector('.tt-block.conflict', { state: 'detached' });
        assert.equal(await page.locator('.error-strip').count(), 0);

        // Hoàn lại
        await page.click('.ag-off');
        await page.click('[data-ch-undo]');
        await page.waitForSelector('.tt-block.conflict');

        // Ghi vắng: môn thiếu mã trong thời khóa biểu vẫn là một môn, đúng ngày và số tiết của buổi gần nhất
        await page.clock.setFixedTime(new Date('2027-01-09T09:00:00+07:00'));
        await go('study?tab=attendance', '[data-abs-quick]');
        const rows = await page.locator('[data-abs-quick]').allTextContents();
        assert.equal(rows.length, 3);
        assert.ok(rows.some((t) => /thứ sáu 8\/1 \(3 tiết\)/.test(t)), rows.join());
        await flat('Chuyên cần');
        await shot('chuyen-can');
        await page.locator('[data-abs-quick]', { hasText: 'thứ sáu 8/1' }).click();
        await page.waitForFunction(() => [...document.querySelectorAll('[data-abs-quick]')].some((x) => x.disabled && /Đã ghi vắng/.test(x.textContent)));
        const saved = await page.evaluate(async () => (await (await import('/static/app/db.js')).getAll('attendance_logs')).flatMap((x) => x.absences));
        assert.deepEqual(saved.map((x) => [x.date, x.periods]), [['2027-01-08', 3]]);

        // Thêm rồi bỏ kỳ nghỉ
        await go('timetable', '#btnDaysOff');
        await page.click('#btnDaysOff');
        await page.fill('#offFrom', '2027-02-01');
        await page.fill('#offTo', '2027-02-14');
        await page.fill('#offLabel', 'Nghỉ Tết');
        await shot('ngay-nghi');
        await page.click('#offForm [type=submit]');
        await page.waitForFunction(() => document.querySelector('[data-week="6"]').classList.contains('empty') && document.querySelector('[data-week="7"]').classList.contains('empty'));
        await page.click('#btnDaysOff');
        await page.locator('[data-off-del]').last().click();
        await page.waitForFunction(() => !document.querySelector('[data-week="6"]').classList.contains('empty'));
        console.log('ok', name);
        await ctx.close();
    }));
    await browser.close();
    assert.deepEqual(errors, []);
    console.log('Đạt');
})().catch((e) => { console.error(e); process.exit(1); });
