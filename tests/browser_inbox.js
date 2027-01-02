/* Hộp thông báo trên trình duyệt: báo đúng giờ, nút trên thông báo, tin của giảng viên, cài đặt.
   Chạy tay khi máy chủ đang bật: ADMIN_PASSWORD=... BASE=http://localhost:5055 node tests/browser_inbox.js */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { api, signIn } = require('./browser_roles_lib');

const BASE = process.env.BASE || 'http://localhost:5055';
const OUT = process.env.OUT || '/tmp/hop-thong-bao';
const until = async (what, test, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => { setTimeout(r, 250); })) { const v = await test(); if (v) return v; } throw Error(`Chờ mãi không thấy: ${what}`); };

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const admin = await api.admin(BASE);
    const cls = `24T${Date.now() % 1e5}`;
    const sid = `9${Date.now() % 1e9}`;
    await api.call(BASE, 'admin/students', admin, { last: true, students: [{ studentId: sid, name: 'Trần Thử', className: cls, faculty: 'Khoa Ngữ văn', cohort: 'K2024', level: 'ok', cpa: 3.1, credits: 60, debt: 0, reasons: [] }] });
    const teacher = await api.account(BASE, admin, { role: 'lecturer', name: 'Cô Thử', classes: [cls] });
    const student = await api.account(BASE, admin, { role: 'student', name: 'Trần Thử', studentId: sid });

    const browser = await chromium.launch({channel:'chromium'});
    const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, permissions: ['notifications'] });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(15000);
    const db = (fn, arg) => page.evaluate(`(async (arg) => { const d = await import('/static/app/db.js'); return (${fn})(d, arg); })(${JSON.stringify(arg)})`);
    const badge = () => page.locator('#btnInbox [data-inbox-count]').innerText();
    const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => ({ title: n.title, body: n.body, actions: n.actions.map((a) => a.action), data: n.data })));

    await page.goto(`${BASE}/#login`);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await signIn(page, 'student', student.login, student.password);
    await page.waitForFunction(() => !document.querySelector('.login-wrap'));

    // 1. Bật thông báo, việc hẹn nhắc lại sau vài giây phải hiện ra ngoài đúng một lần, có hai nút
    await db(`async (d) => { const s = await d.getSettings(); await d.putItem('app_settings', { ...s, notificationPreferences: { enabled: true } });
        await d.putItem('reminders', { reminderId: 'v1', title: 'Nộp bài Văn', dueDate: '2030-01-01', snoozeUntil: Date.now() + 4000, isCompleted: false }); }`);
    const got = await until('thông báo việc cần làm', async () => (await shown()).find((n) => /Nộp bài Văn/.test(n.title)), 40000);
    assert.deepEqual([got.actions, got.data.ref], [['done', 'later'], 'v1']);
    await page.evaluate(async () => { for (const n of await (await navigator.serviceWorker.ready).getNotifications()) n.close(); });
    await page.waitForTimeout(23000); // trang gửi lại lịch mỗi 20 giây, việc đã báo không được hiện lần nữa
    assert.equal((await shown()).filter((n) => /Nộp bài Văn/.test(n.title)).length, 0, 'báo lại lần hai');

    // 2. Trong hộp có lời nhắc đó; bấm Nhắc lại, Đã xong
    await page.click('#btnInbox');
    await page.getByText('Nhắc lại: Nộp bài Văn').first().waitFor();
    await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/hop.png`, fullPage: true });
    await page.locator('#inboxList [data-act=later]').first().click();
    await until('hẹn lại', async () => (await db('(d) => d.getById("reminders", "v1")')).snoozeUntil > Date.now() + 3e6);
    await page.evaluate(() => { location.hash = '#inbox?act=done&ref=v1'; });
    await until('đã xong', async () => (await db('(d) => d.getById("reminders", "v1")')).isCompleted);
    assert.equal(await page.evaluate(() => location.hash), '#inbox', 'tải lại trang không được làm lại');
    assert.equal(await page.locator('#inboxList').getByText('Nộp bài Văn').count(), 0, 'việc xong thì lời nhắc đi theo');

    // 3. Giảng viên nhắn: có số trên chuông, có tin, bấm vào mở đúng cuộc trao đổi
    await page.evaluate(() => { location.hash = '#dashboard'; });
    const kase = await api.call(BASE, 'cases', teacher.token, { studentId: sid, topic: 'hoc-tap', text: 'Em ghé gặp cô nhé' });
    await page.evaluate(async () => (await import('/static/app/hub/inbox.js')).pullInbox());
    assert.equal(await badge(), '1');
    await page.getByText('Cô Thử nhắn cho bạn. Mở chuông').waitFor();
    await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/chuong.png` });
    await page.click('#btnInbox');
    await page.locator('#inboxList').getByText('Cô Thử nhắn cho bạn').click();
    await page.getByText('Em ghé gặp cô nhé').waitFor();
    assert.match(await page.evaluate(() => location.hash), new RegExp(kase.id));
    assert.equal(await page.locator('#btnInbox [data-inbox-count]').isHidden(), true, 'đọc rồi thì hết số');

    // 4. Cài đặt: tắt một loại, đổi giờ, bỏ tóm tắt sáng
    await page.click('#btnInbox'); await page.click('#ntSet');
    await page.locator('#notify').waitFor();
    await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/cai-dat.png`, fullPage: true });
    await page.uncheck('[data-np="kind:class"]'); await page.waitForTimeout(400);
    await page.uncheck('[data-np="morning"]'); await page.waitForTimeout(400);
    await page.fill('[data-nt="evening"]', '21:15'); await page.locator('[data-nt="evening"]').dispatchEvent('change'); await page.waitForTimeout(400);
    const prefs = (await db('(d) => d.getSettings()')).notificationPreferences;
    assert.deepEqual([prefs.off, prefs.morning, prefs.evening, prefs.enabled], [['class'], '', '21:15', true]);
    assert.equal(await page.locator('[data-nt="morning"]').isDisabled(), true);
    await page.check('[data-np="morning"]'); await page.waitForTimeout(400);
    assert.equal((await db('(d) => d.getSettings()')).notificationPreferences.morning, '06:30');
    await page.click('#btnTestNotif');
    await until('thông báo thử', async () => (await shown()).some((n) => n.title === 'Nhắc giờ đã chạy'));

    // 5. Đăng xuất: tin của tài khoản không nằm lại trên máy
    await page.evaluate(async () => (await import('/static/app/hub/session.js')).saveSession(null));
    await until('xóa tin của tài khoản', async () => !(await db('(d) => d.getAll("inbox")')).some((x) => x.kind === 'case'));

    // 6. Giảng viên cũng có chuông, và trang không tràn ngang
    const tctx = await browser.newContext({ viewport: { width: 360, height: 780 } });
    const tp = await tctx.newPage();
    tp.on('pageerror', (e) => errors.push(e.message));
    await tp.goto(`${BASE}/#login`);
    await signIn(tp, 'lecturer', teacher.login, teacher.password);
    await tp.waitForFunction(() => !document.querySelector('.login-wrap'));
    await api.call(BASE, `cases/${kase.id}`, student.token, { text: 'Dạ em ghé chiều nay' });
    await tp.click('#btnInbox');
    await tp.locator('#inboxList').getByText('Trần Thử nhắn cho thầy cô').click();
    await tp.getByText('Dạ em ghé chiều nay').first().waitFor();
    for (const p of [page, tp]) {
        await p.evaluate(() => { location.hash = '#inbox'; }); await p.waitForTimeout(700);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.topbar-actions').getBoundingClientRect().right <= innerWidth + 1), 'tràn ngang');
    }
    assert.deepEqual(errors, []);
    console.log('Đạt');
    await browser.close();
})().catch((e) => { console.log('HỎNG', e); process.exit(1); });
