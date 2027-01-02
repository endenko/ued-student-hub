/* Hai máy của một sinh viên: bật, nhập mã, sửa qua lại, xóa, sai mã, tắt. Chạy: BASE=… OUT=… node tests/browser_sync.js */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { api, signIn } = require('./browser_roles_lib.js');
const BASE = process.env.BASE || 'http://localhost:5101';
const OUT = process.env.OUT || '/tmp';

(async () => {
    const browser = await chromium.launch();
    const errors = [];
    const sent = [];
    const open = async (viewport) => {
        const c = await browser.newContext({ viewport, serviceWorkers: 'block' });
        const p = await c.newPage(); p.setDefaultTimeout(12000);
        p.on('pageerror', (e) => errors.push(String(e)));
        p.on('request', (r) => { if (r.url().includes('/api/hub/sync')) sent.push(`${r.url()} ${r.postData() || ''}`); });
        return p;
    };
    const go = async (p, hash) => { await p.goto('about:blank'); await p.goto(`${BASE}/#${hash}`); await p.waitForTimeout(700); };
    const shot = async (p, name) => {
        const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(over <= 1, `${name} tràn ngang ${over}px`);
        await p.waitForTimeout(250);
        await p.screenshot({ path: `${OUT}/${name}.png` });
    };
    const db = (p, fn, arg) => p.evaluate(async ([f, a]) => { const m = await import('/static/app/db.js'); return (0, eval)(`(${f})`)(m, a); }, [String(fn), arg]);
    const names = (p) => db(p, async (m) => (await m.getAll('student_courses')).map((c) => c.courseName).sort());
    const add = (p, id, name) => db(p, async (m, a) => { const s = await m.getCurrentSemester(); await m.putItem('student_courses', { recordId: a[0], courseCode: a[0], courseName: a[1], credits: 3, semesterId: s.semesterId, attemptNumber: 1, courseStatus: 'enrolled' }); }, [id, name]);
    const sync = async (p) => { await go(p, 'settings'); await p.click('[data-sync=now]'); await p.getByText('Hai máy đã giống nhau').waitFor(); };

    const admin = await api.admin(BASE);
    const sid = `SY${String(Date.now()).slice(-6)}`;
    await api.call(BASE, 'admin/students', admin, { students: [{ studentId: sid, name: 'Lê Thị An', className: '24SY', faculty: 'Toán', cohort: '2024', level: 'ok', cpa: 3, credits: 60, debt: 0, reasons: [] }], last: true });
    const an = await api.account(BASE, admin, { role: 'student', name: 'Lê Thị An', studentId: sid });
    const login = async (p) => { await p.goto(`${BASE}/#login`); await signIn(p, 'student', an.login, an.password); await p.waitForTimeout(800); };

    const pc = await open({ width: 1280, height: 860 });
    await go(pc, 'settings');
    await pc.getByText('Đăng nhập để bật').waitFor();
    await login(pc);
    await add(pc, 'T1', 'Giải tích bí mật');
    await go(pc, 'settings');
    await pc.click('[data-sync=on]');
    const code = (await pc.locator('.sync-code').textContent()).trim();
    assert.match(code, /^([0-9A-Z]{4}-){3}[0-9A-Z]{4}$/);
    await shot(pc, 'ma');
    await pc.keyboard.press('Escape');
    await pc.getByText('Đang bật').waitFor();
    await pc.locator('#syncCard').scrollIntoViewIfNeeded();
    await shot(pc, 'pc-bat');

    const ph = await open({ width: 390, height: 844 });
    await login(ph);
    await add(ph, 'T1B', 'Vật lý riêng');
    await add(ph, 'T1', 'Giải tích bí mật');
    await go(ph, 'settings');
    await ph.click('[data-sync=on]');
    await ph.fill('[name=code]', 'AAAA-BBBB-CCCC-DDDD');
    await ph.click('#syForm .btn-primary');
    await ph.getByText('Mã không đúng').waitFor();
    await ph.fill('[name=code]', code.toLowerCase().replaceAll('-', ' '));
    await shot(ph, 'nhap-ma');
    await ph.click('#syForm .btn-primary');
    await ph.getByText('Hai máy từ giờ dùng chung').waitFor();
    assert.deepEqual(await names(ph), ['Giải tích bí mật', 'Vật lý riêng']);
    await ph.locator('#syncCard').scrollIntoViewIfNeeded();
    await shot(ph, 'dt-bat');
    await sync(pc);
    assert.deepEqual(await names(pc), ['Giải tích bí mật', 'Vật lý riêng']);

    // Tự chạy: sửa trên điện thoại, máy tính mở lại là thấy, trang đang mở tự vẽ lại
    await go(pc, 'catalog');
    await add(ph, 'T3', 'Tâm lý học');
    await ph.waitForTimeout(10000);
    await go(pc, 'grades');
    await pc.waitForTimeout(3500);
    assert.ok((await names(pc)).includes('Tâm lý học'));
    await pc.getByText('Tâm lý học').first().waitFor();

    // Xóa lan sang máy kia
    await db(pc, (m) => m.deleteItem('student_courses', 'T1B'));
    await sync(pc); await sync(ph);
    assert.deepEqual(await names(ph), ['Giải tích bí mật', 'Tâm lý học']);

    // Máy chủ không thấy chữ nào, mã không rời máy
    assert.ok(sent.length > 5 && !sent.some((s) => /Giải tích|Tâm lý|24SY/.test(s) || s.includes(code) || s.includes(code.replaceAll('-', ''))));
    const backup = await db(pc, async (m) => JSON.stringify(await m.exportAllData()));
    assert.ok(!backup.includes(code.replaceAll('-', '')), 'tệp dự phòng không chứa mã');

    // Mở bằng mã QR: mã không nằm lại trên thanh địa chỉ
    const third = await open({ width: 360, height: 740 });
    await login(third);
    await go(third, `settings?sync=${code.replaceAll('-', '')}`);
    await third.locator('#syForm').waitFor();
    assert.ok(!third.url().includes(code.slice(0, 4)));
    assert.equal(await third.inputValue('[name=code]'), code);
    await third.click('#syForm .btn-primary');
    await third.getByText('Hai máy từ giờ dùng chung').waitFor();
    assert.deepEqual(await names(third), ['Giải tích bí mật', 'Tâm lý học']);

    // Tắt hẳn ở máy tính: máy kia báo rõ, dữ liệu còn nguyên
    await go(pc, 'settings');
    await pc.click('[data-sync=off]');
    await pc.click('[data-off=all]');
    await pc.getByText('Đã tắt đồng bộ').waitFor();
    await go(ph, 'settings');
    await ph.waitForTimeout(2500);
    await go(ph, 'settings');
    await ph.getByText('đã bị tắt từ máy khác').first().waitFor();
    assert.equal((await names(ph)).length, 2);
    await ph.click('[data-sync=again]');
    await ph.locator('.sync-code').waitFor();

    assert.deepEqual(errors, []);
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e); process.exit(1); });
