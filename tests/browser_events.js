/* Hoạt động và sự kiện qua ba vai trò: đăng, đăng ký, chờ chỗ, điểm danh, hồ sơ, tổng hợp. Chạy: BASE=… OUT=… node tests/browser_events.js */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { api, signIn } = require('./browser_roles_lib.js');
const BASE = process.env.BASE || 'http://localhost:5101';
const OUT = process.env.OUT || '/tmp';
const PHONE = { width: 390, height: 844 };
const WIDE = { width: 1280, height: 860 };

(async () => {
    const browser = await chromium.launch();
    const errors = [];
    const open = async (viewport) => {
        const c = await browser.newContext({ viewport, serviceWorkers: 'block', acceptDownloads: true });
        const p = await c.newPage(); p.setDefaultTimeout(12000);
        p.on('pageerror', (e) => errors.push(String(e)));
        p.on('console', (m) => { if (m.type() === 'warning' && /\[events\]/.test(m.text())) errors.push(m.text()); });
        return p;
    };
    const go = async (p, hash) => { await p.goto('about:blank'); await p.goto(`${BASE}/#${hash}`); await p.waitForTimeout(500); };
    const shot = async (p, name) => {
        const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(over <= 1, `${name} tràn ngang ${over}px`);
        await p.waitForTimeout(250);
        await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
    };
    const rows = (p, store) => p.evaluate((s) => new Promise((ok) => { const r = indexedDB.open('ued_calculate_db'); r.onsuccess = () => { const q = r.result.transaction(s).objectStore(s).getAll(); q.onsuccess = () => ok(q.result); }; }), store);
    const login = async (p, role, who) => { await p.goto(`${BASE}/#login`); await signIn(p, role, who.login, who.password); await p.waitForTimeout(800); };

    const admin = await api.admin(BASE);
    const cls = `24SK${String(Date.now()).slice(-4)}`;
    const ids = ['A', 'B', 'C'].map((x) => `${cls}${x}`);
    await api.call(BASE, 'admin/students', admin, { students: ids.map((id, i) => ({ studentId: id, name: ['Lê Thị An', 'Trần Bình', 'Phạm Chi'][i], className: cls, faculty: 'Toán', cohort: '2024', level: 'ok', cpa: 3, credits: 60, debt: 0, reasons: [] })), last: true });
    const staff = await api.account(BASE, admin, { role: 'staff', name: 'Thầy Công', unit: 'ctsv' });
    const teacher = await api.account(BASE, admin, { role: 'lecturer', name: 'Cô Hoa', classes: [cls] });
    const an = await api.account(BASE, admin, { role: 'student', name: 'Lê Thị An', studentId: ids[0] });
    const binh = await api.account(BASE, admin, { role: 'student', name: 'Trần Bình', studentId: ids[1] });
    const title = `Ngày hội Nghiệp vụ sư phạm ${cls}`;

    // ----- Phòng Công tác sinh viên đăng
    const s = await open(WIDE);
    await login(s, 'school', staff);
    await go(s, 'school?tab=events');
    await s.click('#evNew');
    await s.fill('#efT', title);
    await s.selectOption('#efK', 'academic');
    await s.fill('#efP', 'Hội trường A5');
    assert.equal(await s.inputValue('#efO'), 'Phòng Công tác sinh viên');
    await s.fill('#efC', '1');
    const before = await s.inputValue('#efE');
    const day = new Date(Date.now() + 3 * 864e5 + 7 * 36e5).toISOString().slice(0, 10);
    await s.fill('#efS', `${day}T08:00`);
    await s.dispatchEvent('#efS', 'change');
    assert.notEqual(await s.inputValue('#efE'), before, 'dời giờ bắt đầu thì giờ kết thúc dời theo');
    assert.equal(await s.inputValue('#efE'), `${day}T11:00`);
    await s.fill('#efX', 'Mang thẻ sinh viên.\nLiên hệ văn phòng Đoàn.');
    await shot(s, '01-dang');
    await s.click('#evForm .btn-primary');
    await s.waitForSelector('#evStart');
    await shot(s, '02-vua-dang');
    const id = new URLSearchParams(new URL(s.url()).hash.split('?')[1]).get('id') || (await api.call(BASE, 'events/manage', admin)).events.find((e) => e.title === title).id;

    // ----- sinh viên đăng ký, trùng lịch thi thì được hỏi
    const a = await open(PHONE);
    await go(a, 'events');
    await a.locator('.ev-row', { hasText: title }).waitFor();
    await shot(a, '10-chua-dang-nhap');
    await login(a, 'student', an);
    await a.evaluate(async (date) => { const db = await import('/static/app/db.js'); const sem = await db.getCurrentSemester(); await db.putItem('examinations', { examId: 'x1', semesterId: sem.semesterId, courseName: 'Giải tích 1', examDate: date, startTime: '09:00', endTime: '10:30', status: 'upcoming' }); }, day);
    await go(a, 'events');
    await shot(a, '11-danh-sach');
    await a.locator('.ev-row', { hasText: title }).click();
    await a.getByText('Trùng lịch của bạn').waitFor();
    await shot(a, '12-chi-tiet');
    await a.click('[data-do=join]');
    await a.getByText('Hoạt động trùng lịch của bạn').waitFor();
    await a.click('[data-ok]');
    await a.locator('.ev-row .badge', { hasText: 'Đã đăng ký' }).waitFor();
    let notes = (await rows(a, 'reminders')).filter((r) => r.eventId === id);
    assert.deepEqual([notes.length, notes[0].dueDate], [1, `${day}T08:00`]);

    const b = await open(PHONE);
    await login(b, 'student', binh);
    await go(b, `events?id=${id}`);
    await b.click('[data-do=join]');
    await b.locator('.ev-row .badge', { hasText: 'Chờ chỗ, thứ 1' }).waitFor();
    await shot(b, '13-cho-cho');
    assert.equal((await rows(b, 'reminders')).filter((r) => r.eventId).length, 0, 'đang chờ thì chưa nhắc');
    // An rút, Bình được chỗ và được báo
    await a.locator('.ev-row', { hasText: title }).click();
    await a.click('[data-do=leave]');
    await a.click('[data-ok]');
    await a.locator('.ev-row', { hasText: title }).filter({ hasNotText: 'Đã đăng ký' }).waitFor();
    assert.equal((await rows(a, 'reminders')).filter((r) => r.eventId === id).length, 0, 'hủy thì lời nhắc mất');
    await go(b, 'inbox');
    await b.getByText(`Bạn đã có chỗ: ${title}`).waitFor({ timeout: 15000 });
    await b.waitForFunction(() => new Promise((ok) => { const r = indexedDB.open('ued_calculate_db'); r.onsuccess = () => { const q = r.result.transaction('reminders').objectStore('reminders').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.some((x) => x.eventId)); }; }; }), null, { timeout: 8000 });
    await shot(b, '14-duoc-bao');

    // ----- điểm danh: Bình nhập mã, An đến thẳng bằng mã QR, Chi do cán bộ dán danh sách
    await s.click('#evStart');
    await s.waitForSelector('#rcQr[src]');
    await shot(s, '20-ma');
    assert.ok(await s.evaluate(() => document.querySelector('#rcCode').scrollWidth <= document.querySelector('.rc-stage').clientWidth), 'mã tràn khung');
    const code = async () => (await s.textContent('#rcCode')).replace(/\D/g, '');
    await go(b, `events?id=${id}`);
    await b.fill('[name=code]', '000000');
    await b.click('#evCode .btn-primary');
    await b.locator('.toast', { hasText: 'Mã không đúng' }).waitFor();
    await shot(b, '21-nhap-ma');
    await b.fill('[name=code]', await code());
    await b.click('#evCode .btn-primary');
    await b.locator('.toast', { hasText: 'Hồ sơ năng lực' }).first().waitFor();
    await go(a, `events?id=${id}&code=${await code()}`);
    await a.locator('.toast', { hasText: 'Đã ghi nhận bạn tham gia' }).waitFor();
    assert.ok(!a.url().includes('code='), 'mã không nằm lại trên thanh địa chỉ');
    await s.waitForFunction(() => document.querySelector('#evN').textContent === '2', null, { timeout: 12000 });
    await s.click('#evPaste');
    await s.fill('[name=ids]', `1\t${ids[2]}\tPhạm Chi\n2\tKHONGCO99\tAi đó`);
    await s.click('#evIds .btn-primary');
    await s.getByText('1 mã không có trong dữ liệu').waitFor();
    await s.keyboard.press('Escape');
    await s.waitForTimeout(300);
    await shot(s, '22-da-du');
    await s.setViewportSize(PHONE); await shot(s, '23-dien-thoai'); await s.setViewportSize(WIDE);
    await s.click('#evShut');
    await s.waitForSelector('#evStart');
    const [file] = await Promise.all([s.waitForEvent('download'), s.click('#evCsv')]);
    const csv = fs.readFileSync(await file.path(), 'utf8');
    assert.equal((csv.match(/Đã tham gia/g) || []).length, 3, csv);
    assert.ok(/Lê Thị An.*Không đăng ký trước/.test(csv));

    // ----- hồ sơ năng lực và xin xác nhận
    await go(a, 'events?tab=past');
    await a.locator('.ev-row .badge', { hasText: 'Đã tham gia' }).waitFor();
    await shot(a, '30-da-du');
    await go(a, 'portfolio');
    await a.locator('.act-row', { hasText: title }).getByText('Có điểm danh').waitFor();
    assert.equal((await rows(a, 'activities')).length, 1);
    await shot(a, '31-ho-so');
    await a.click('#sendCv');
    await a.click('#pick .btn-primary');
    await a.locator('.toast', { hasText: 'Đã gửi' }).waitFor();
    await go(s, 'school?tab=cv');
    await s.getByText(`Hệ thống có ghi sinh viên này đã dự: ${title}`).waitFor();
    await shot(s, '32-cv');

    // ----- tổng hợp và chuyên cần
    await go(s, 'school?tab=events&view=sum');
    await s.locator('#esRows .pt-row', { hasText: `${cls}C` }).waitFor();
    await shot(s, '40-tong-hop');
    const roll = await api.call(BASE, 'rolls', teacher.token, { className: cls, minutes: 10 });
    await api.call(BASE, `rolls/${roll.id}`, teacher.token, { close: true });
    await go(s, 'school?tab=rolls');
    await s.locator('tr', { hasText: cls }).waitFor();
    await shot(s, '41-chuyen-can');

    // ----- giảng viên đăng cho lớp mình, hủy thì sinh viên được báo
    const t = await open(WIDE);
    await login(t, 'lecturer', teacher);
    await go(t, 'advisor?tab=events');
    await shot(t, '50-gv');
    await t.click('#evNew');
    await t.fill('#efT', `Tham quan ${cls}`);
    await t.fill('#efO', `Lớp ${cls}`);
    await t.fill('#efP', 'Cổng Trường');
    await shot(t, '51-gv-dang');
    await t.click('#evForm .btn-primary');
    await t.waitForSelector('#evCancel');
    await go(a, 'events');
    await a.locator('.ev-row', { hasText: `Tham quan ${cls}` }).click();
    await a.click('[data-do=join]');
    await a.locator('.ev-row .badge', { hasText: 'Đã đăng ký' }).waitFor();
    await t.click('#evCancel');
    await t.fill('#ecR', 'Trời mưa');
    await t.click('.modal-sheet .btn-danger');
    await t.getByText('Lý do: Trời mưa').waitFor();
    await go(a, 'inbox');
    await a.getByText(`Đã hủy: Tham quan ${cls}`).waitFor({ timeout: 15000 });
    await t.setViewportSize(PHONE); await go(t, 'advisor?tab=events'); await shot(t, '52-gv-dien-thoai');

    assert.deepEqual(errors, []);
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e); process.exit(1); });
