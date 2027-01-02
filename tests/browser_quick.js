/* Ghi nhanh, chia sẻ vào app, việc lặp lại và việc nhỏ, bài tập nhóm, điểm danh lớp, cỡ chữ.
 *   BASE=http://localhost:5057 ADMIN_PASSWORD=... OUT=/tmp/quick node tests/browser_quick.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { api, signIn } = require('./browser_roles_lib');

const BASE = process.env.BASE || 'http://localhost:5057';
const OUT = process.env.OUT || '/tmp/quick';
const PHONE = { width: 360, height: 780 };
const WIDE = { width: 1280, height: 860 };
const errors = [];

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch({ channel: 'chromium' });
    const open = async (viewport, more = {}) => {
        const ctx = await browser.newContext({ viewport, acceptDownloads: true, serviceWorkers: 'block', ...more });
        const p = await ctx.newPage();
        p.setDefaultTimeout(9000);
        p.on('pageerror', (e) => errors.push(e.message));
        return p;
    };
    const go = async (p, hash) => { await p.evaluate((h) => { history.replaceState(null, '', '#x'); location.hash = h; }, hash); await p.waitForTimeout(600); };
    const shot = async (p, name) => {
        await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
        const wide = await p.evaluate(() => [...document.querySelectorAll('main *, #activeModal *')].filter((e) => !e.closest('.segmented, .table-wrap, .advisor-nav, svg') && e.getBoundingClientRect().width && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.className || e.tagName).slice(0, 4));
        await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
        assert.deepEqual(wide, [], `${name} tràn ngang`);
    };
    const rows = (p, store) => p.evaluate(async (s) => (await import('/static/app/db.js')).getAll(s), store);

    // Bốn phần không phụ thuộc nhau, chạy cùng lúc.
    const student = async () => {
        // ----- ghi nhanh từ trang chính
        const p = await open(PHONE);
        const sent = [];
        p.on('request', (r) => { if (r.method() === 'POST') sent.push(r.url()); });
        await p.goto(`${BASE}/#dashboard`);
        await p.waitForSelector('#qkBar');
        await shot(p, '01-trang-chinh');
        await p.fill('#qkBar input', 'Nộp tiểu luận thứ 6 tuần sau lúc 17h');
        await p.press('#qkBar input', 'Enter');
        await p.waitForSelector('.qk-card');
        assert.equal(await p.inputValue('[data-f=time]'), '17:00');
        assert.equal(new URL(p.url()).hash, '#quick', 'nội dung không nằm lại trên địa chỉ');
        await shot(p, '02-ghi-nhanh');
        await p.click('#qkSave');
        await p.waitForSelector('.qk-saved');
        let tasks = await rows(p, 'reminders');
        assert.equal(tasks.length, 1);
        assert.match(tasks[0].dueDate, /T17:00$/);
        // nhiều dòng, ba loại
        await p.fill('#qkText', 'Thi Triết học 12/1 7h30 phòng A5-201\nCơm trưa 35k\nĐọc giáo trình mỗi chủ nhật');
        await p.waitForFunction(() => document.querySelectorAll('.qk-card').length === 3);
        await shot(p, '03-ba-muc');
        await p.click('#qkSave');
        await p.waitForSelector('.qk-saved');
        await shot(p, '04-da-luu');
        assert.deepEqual([(await rows(p, 'examinations')).length, (await rows(p, 'expenses'))[0].amount, (await rows(p, 'reminders')).length], [1, 35000, 2]);
        assert.deepEqual(sent, [], 'ghi nhanh không gửi gì lên máy chủ');

        // ----- việc lặp lại và việc nhỏ
        await go(p, 'reminders');
        const weekly = (await rows(p, 'reminders')).find((r) => r.repeat === 'week');
        await p.click(`[data-edit-rm="${weekly.reminderId}"]`);
        await p.fill('#rfSteps', 'Chương 1\nChương 2');
        await shot(p, '05-sua-viec');
        await p.click('#activeModal button.btn-primary');
        await p.waitForSelector('.tk-step');
        await p.click('.tk-step >> nth=0');
        await p.getByText('1/2 việc nhỏ').waitFor();
        await shot(p, '06-viec-nho');
        await p.click(`[data-tog="${weekly.reminderId}"]`);
        await p.waitForFunction((id) => import('/static/app/db.js').then((m) => m.getById('reminders', id)).then((r) => !r.steps[0].done), weekly.reminderId);
        tasks = await rows(p, 'reminders');
        const next = tasks.find((r) => r.reminderId === weekly.reminderId);
        assert.ok(next.dueDate > weekly.dueDate && !next.isCompleted, 'dời sang lần sau');
        assert.equal(tasks.filter((r) => r.isCompleted).length, 1, 'giữ một bản đã xong');

        // ----- bài tập nhóm giữa hai máy
        await go(p, 'team');
        await shot(p, '07-nhom-trong');
        await p.click('#tmNew');
        await p.fill('#tmForm [name=name]', 'Tiểu luận Giáo dục học');
        await p.fill('#tmForm [name=me]', 'Lê An');
        await p.fill('#tmForm [name=members]', 'Lan\nMinh');
        await shot(p, '08-tao-nhom');
        await p.click('#tmForm .btn-primary');
        for (const [t, who] of [['Viết phần mở đầu', 'Lê An'], ['Làm slide', 'Lan']]) {
            await p.fill('#taskForm [name=t]', t);
            await p.selectOption('#taskForm [name=who]', who);
            await p.click('#taskForm .btn-primary');
            await p.getByText(t, { exact: true }).waitFor();
        }
        await shot(p, '09-viec-nhom');
        assert.equal((await rows(p, 'reminders')).filter((r) => r.teamId).length, 1, 'chỉ việc của mình vào Nhắc nhở');
        const link = async (page) => page.evaluate(async () => {
            const { packTeam, cleanTeam } = await import('/static/app/hub/team-core.js');
            return `#team?d=${await packTeam(cleanTeam((await (await import('/static/app/db.js')).getAll('teams'))[0]))}`;
        });
        await p.click('#tmShare');
        await p.waitForSelector('#tmQr');
        await shot(p, '10-gui-nhom');
        await p.keyboard.press('Escape');
        const lan = await open(WIDE);
        await lan.goto(`${BASE}/${await link(p)}`);
        await lan.waitForSelector('#whoForm');
        await lan.check('#whoForm input[value="Lan"]');
        await shot(lan, '11-vao-nhom');
        await lan.click('#whoForm .btn-primary');
        await lan.locator('.tm-task').filter({ hasText: 'Làm slide' }).locator('input').check();
        await lan.locator('.tm-task.done').waitFor();
        await shot(lan, '12-nhom-rong');
        // gửi lại qua Ghi nhanh, như khi chia sẻ từ Zalo
        await go(p, `quick?text=${encodeURIComponent(`Nhóm mình nè ${BASE}/${await link(lan)}`)}`);
        await p.locator('.tm-task.done').waitFor();
        assert.equal((await rows(p, 'teams')).length, 1);

    };

    const bigText = async () => {
        // ----- cỡ chữ
        const p = await open(PHONE);
        await p.goto(`${BASE}/#settings`);
        await p.click('[data-tsize=xlarge]');
        await p.reload();
        assert.equal(await p.evaluate(() => document.documentElement.dataset.size), 'xlarge', 'nhớ sau khi mở lại');
        for (const r of ['dashboard', 'quick?text=Họp nhóm tối mai 19h', 'team', 'reminders', 'timetable', 'grades', 'exams', 'warnings', 'settings', 'money', 'planner', 'conduct', 'inbox', 'rollcall', 'courses', 'free', 'guide']) { await go(p, r); await shot(p, `20-lon-${r.split('?')[0]}`); }
        await go(p, 'reminders'); await p.click('#btnAddRm'); await p.waitForTimeout(400);
        const box = await p.locator('.modal-sheet').boundingBox();
        assert.ok(box.y >= 0 && box.y + box.height <= PHONE.height + 1, `hộp thoại vượt màn hình ${JSON.stringify(box)}`);
        await p.screenshot({ path: `${OUT}/21-lon-hop-thoai.png` });

    };

    const share = async () => {
        // ----- chia sẻ vào web đã cài (cần service worker)
        const s = await open(PHONE, { serviceWorkers: 'allow' });
        await s.goto(`${BASE}/`);
        await s.evaluate(() => navigator.serviceWorker.ready);
        await s.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 });
        await s.evaluate(() => { const f = document.createElement('form'); f.method = 'POST'; f.action = '/chia-se'; f.enctype = 'multipart/form-data'; f.innerHTML = '<input name="title"><input name="text"><input name="url">'; f.elements.text.value = 'Lớp mình nộp bài Toán ngày 20/1'; document.body.append(f); f.submit(); });
        await s.waitForSelector('.qk-card');
        assert.match(await s.inputValue('[data-f=date]'), /-01-20$/);

    };

    const roll = async () => {
        // ----- điểm danh
        const admin = await api.admin(BASE);
        const cls = `24QK${String(Date.now()).slice(-4)}`;
        const ids = ['A', 'B', 'C'].map((x) => `${cls}${x}`);
        await api.call(BASE, 'admin/students', admin, { students: ids.map((id, i) => ({ studentId: id, name: ['Lê Thị An', 'Trần Bình', 'Phạm Chi'][i], className: cls, faculty: 'Toán', cohort: '2024', level: 'ok', cpa: 3, credits: 60, debt: 0, reasons: [] })), last: true });
        const teacher = await api.account(BASE, admin, { role: 'lecturer', name: 'Cô Hoa', classes: [cls] });
        const who = await api.account(BASE, admin, { role: 'student', name: 'Lê Thị An', studentId: ids[0] });
        const t = await open(WIDE);
        await t.goto(`${BASE}/#login`);
        await signIn(t, 'lecturer', teacher.login, teacher.password);
        await t.waitForSelector('.pt-head');
        await go(t, 'advisor?tab=rollcall');
        await shot(t, '30-diem-danh-gv');
        await t.fill('#rcT', 'Sinh hoạt lớp tháng 1');
        await t.click('#rcNew .btn-primary');
        await t.waitForSelector('#rcQr[src]');
        await shot(t, '31-ma');
        const a = await open(PHONE);
        await a.goto(`${BASE}/#login`);
        await signIn(a, 'student', who.login, who.password);
        await a.waitForTimeout(800);
        await go(a, 'rollcall');
        await a.waitForSelector('#rcForm');
        await shot(a, '32-nhap-ma');
        await a.fill('[name=code]', '000000');
        await a.click('#rcForm .btn-primary');
        await a.locator('.toast', { hasText: 'Mã không đúng' }).waitFor();
        await go(a, `rollcall?code=${(await t.textContent('#rcCode')).replace(/\D/g, '')}`);
        await a.waitForSelector('.rc-done');
        await shot(a, '33-da-diem-danh');
        await t.waitForFunction(() => document.querySelector('#rcN').textContent === '1', null, { timeout: 12000 });
        await t.click(`[data-who="${ids[1]}"]`);
        await t.click('[data-set=excused]');
        await t.locator('.badge', { hasText: 'Có phép' }).waitFor();
        await shot(t, '34-co-nguoi');
        await t.setViewportSize(PHONE); await shot(t, '35-ma-dien-thoai'); await t.setViewportSize(WIDE);
        await t.click('#rcShut');
        await t.getByText('Buổi này đã đóng.').waitFor();
        await t.click('#rcBack');
        const [file] = await Promise.all([t.waitForEvent('download'), t.click('#rcCsv')]);
        const csv = fs.readFileSync(await file.path(), 'utf8');
        assert.ok(/Lê Thị An.*Có mặt/.test(csv) && /Trần Bình.*Có phép/.test(csv) && /Phạm Chi.*Vắng/.test(csv), csv);
        await a.reload();
        await a.getByText('Có mặt 1 trên 1 buổi').waitFor();
        await shot(a, '36-lich-su');

    };

    await Promise.all([student(), bigText(), share(), roll()]);
    assert.deepEqual(errors, []);
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e); process.exit(1); });
