/* Khảo sát và báo cáo cố vấn qua ba vai trò. Chạy: BASE=… OUT=… node tests/browser_surveys.js */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { api, signIn } = require('./browser_roles_lib.js');
const BASE = process.env.BASE || 'http://localhost:5101';
const OUT = process.env.OUT || '/tmp';

(async () => {
    const browser = await chromium.launch();
    const errors = [];
    const open = async (viewport) => {
        const c = await browser.newContext({ viewport, serviceWorkers: 'block', acceptDownloads: true });
        const p = await c.newPage(); p.setDefaultTimeout(12000);
        p.on('pageerror', (e) => errors.push(String(e)));
        return p;
    };
    const go = async (p, hash) => { await p.goto('about:blank'); await p.goto(`${BASE}/#${hash}`); await p.waitForTimeout(500); };
    const shot = async (p, name) => {
        const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(over <= 1, `${name} tràn ngang ${over}px`);
        await p.waitForTimeout(250);
        await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
    };
    const login = async (p, role, a) => { await p.goto(`${BASE}/#login`); await signIn(p, role, a.login, a.password); await p.waitForTimeout(700); };
    const WIDE = { width: 1280, height: 860 }, PHONE = { width: 360, height: 760 };

    const admin = await api.admin(BASE);
    const cls = `24KS${String(Date.now()).slice(-4)}`;
    const ids = [1, 2, 3, 4, 5].map((i) => `${cls}${i}`);
    await api.call(BASE, 'admin/students', admin, { students: ids.map((id, i) => ({ studentId: id, name: `Bạn số ${i + 1}`, className: cls, faculty: 'Toán', cohort: '2024', level: i ? 'ok' : 'critical', cpa: i ? 3 : 1.1, credits: 60, debt: i ? 0 : 12, reasons: i ? [] : ['Điểm tích lũy dưới mức'] })), last: true });
    const teacher = await api.account(BASE, admin, { role: 'lecturer', name: 'Cô Hoa', classes: [cls] });
    const staff = await api.account(BASE, admin, { role: 'staff', name: 'Cô Mai', unit: 'dao-tao' });
    const kids = [];
    for (let i = 0; i < 5; i += 1) kids.push(await api.account(BASE, admin, { role: 'student', name: `Bạn số ${i + 1}`, studentId: ids[i] }));

    // Giảng viên đăng từ mẫu, xem trước
    const t = await open(WIDE);
    await login(t, 'lecturer', teacher);
    await t.click('[data-head=surveys]');
    await t.click('#svNew');
    await t.click('[data-sample="0"]');
    await t.fill('#sfT', 'Góp ý học phần Giáo dục học');
    await t.click('[data-add=one]');
    await t.locator('[data-q]').last().locator('[data-title]').fill('Lịch học hợp không?');
    await t.locator('[data-opts]').last().fill('Hợp\nChưa hợp');
    await t.check('[name=share]');
    await t.click('#sfP');
    await t.getByText('Sinh viên sẽ thấy như sau').waitFor();
    await shot(t, 'xem-truoc');
    await t.click('#sfB');
    await shot(t, 'soan');
    await t.click('#sfS');
    await t.getByText('Chưa có ai trả lời').waitFor();

    // Sinh viên trả lời trên điện thoại: thiếu câu, nháp, gửi
    const s = await open(PHONE);
    await login(s, 'student', kids[0]);
    await go(s, 'inbox');
    await s.getByText('Khảo sát mới: Góp ý học phần Giáo dục học').first().waitFor();
    await go(s, 'surveys');
    await s.click('[data-sv]');
    await s.click('#svForm .btn-primary');
    await s.getByText('Câu 1 cần trả lời').waitFor();
    await s.locator('.sv-q').nth(0).getByLabel('5, Rất hài lòng').check();
    await s.locator('.sv-q').nth(4).locator('textarea').fill('Nên giữ phần tập giảng');
    await s.waitForTimeout(200);
    await go(s, 'surveys');
    await s.click('[data-sv]');
    assert.equal(await s.locator('textarea').inputValue(), 'Nên giữ phần tập giảng', 'nháp còn khi mở lại');
    await s.locator('.sv-q').nth(1).getByLabel('4, Hài lòng').check();
    await s.locator('.sv-q').nth(2).getByText('Vừa phải').click();
    await s.locator('.sv-q').nth(5).getByText('Chưa hợp').click();
    await shot(s, 'tra-loi');
    await s.click('#svForm .btn-primary');
    await s.locator('.modal-card, #activeModal').getByRole('button', { name: 'Gửi', exact: true }).click();
    await s.getByText('Đã gửi').waitFor();
    await s.getByText('Không có khảo sát nào đang chờ').waitFor();

    // Chưa đủ năm người thì giảng viên chưa thấy gì
    const { surveys: [sv] } = await api.call(BASE, 'surveys/manage', teacher.token);
    await go(t, `advisor?tab=surveys&id=${sv.id}`);
    await t.getByText('Mới có 1 người trả lời').waitFor();
    for (const k of kids.slice(1)) await api.call(BASE, `surveys/${sv.id}/answer`, k.token, { answers: { q1: 4, q2: 3, q3: 2, q4: [0, 2], q6: 0 } });
    await go(t, `advisor?tab=surveys&id=${sv.id}`);
    await t.getByText('trung bình 4,2 trên 5').waitFor();
    await t.getByText('Nên giữ phần tập giảng').waitFor();
    await shot(t, 'ket-qua');
    const [file] = await Promise.all([t.waitForEvent('download'), t.click('#svCsv')]);
    const csv = fs.readFileSync(await file.path(), 'utf8');
    assert.ok(csv.includes('Vừa phải') && !csv.includes(ids[0]), 'tệp ẩn danh không có mã sinh viên');
    await t.click('#svClose');
    await t.getByRole('button', { name: 'Đóng', exact: true }).last().click();
    await t.locator('#svOpen').waitFor();
    await go(s, `surveys?id=${sv.id}`);
    await s.getByText('5 bạn đã trả lời').waitFor();
    assert.equal(await s.getByText('Nên giữ phần tập giảng').count(), 0);
    await shot(s, 'sv-ket-qua');

    // Nhà trường: khảo sát có tên, ai chưa trả lời, sửa câu trả lời
    const o = await open(WIDE);
    await login(o, 'school', staff);
    await go(o, 'school?tab=surveys');
    await o.click('#svNew');
    await o.click('[data-sample="1"]');
    await o.selectOption('#sfW', 'classes');
    await o.fill('#sfL', cls);
    await o.click('#sfS');
    await o.getByText('5 người chưa trả lời').waitFor();
    await go(s, 'surveys');
    await s.click('[data-sv]:has-text("cần hỗ trợ")');
    await s.getByText('Học phí, chi tiêu').click();
    await s.click('#svForm .btn-primary');
    await s.getByText('Đã gửi').waitFor();
    await s.click('[data-sv]:has-text("cần hỗ trợ")');
    assert.ok(await s.locator('.sv-opts input').nth(1).isChecked());
    await s.getByText('Chỗ ở, đi lại').click();
    await s.click('#svForm .btn-primary');
    await s.getByText('Đã lưu').waitFor();
    await go(o, 'school?tab=surveys');
    await o.click('[data-sv]');
    await o.getByText('4 người chưa trả lời').waitFor();
    const [named] = await Promise.all([o.waitForEvent('download'), o.click('#svCsv')]);
    assert.ok(fs.readFileSync(await named.path(), 'utf8').includes('Học phí, chi tiêu; Chỗ ở, đi lại'));

    // Báo cáo cố vấn
    await api.call(BASE, 'cases', teacher.token, { studentId: ids[0], topic: 'hoc-tap', text: 'Em ghé gặp cô nhé' });
    await go(t, 'advisor');
    await t.click('[data-head=report]');
    await t.getByText('Đã liên hệ', { exact: true }).waitFor();
    await t.fill('#rp-good', 'Lớp học đều <b>x</b>');
    await shot(t, 'bao-cao');
    await t.evaluate(() => { window.print = () => {}; });
    await t.click('#rpPrint');
    const text = await t.locator('.print-paper').textContent();
    assert.ok(text.includes('BÁO CÁO CÔNG TÁC CỐ VẤN HỌC TẬP') && text.includes('Lớp học đều <b>x</b>') && text.includes('1 cuộc tư vấn') && text.includes('Bạn số 1') && !/undefined|NaN|null/.test(text), text);
    await t.pdf({ path: `${OUT}/bao-cao.pdf`, format: 'A4', margin: { top: '15mm', bottom: '15mm', left: '18mm', right: '15mm' } });
    const tp = await open(PHONE);
    await login(tp, 'lecturer', teacher);
    await go(tp, 'advisor?tab=report'); await tp.locator('#rpPrint').waitFor(); await shot(tp, 'bao-cao-dt');
    await go(tp, `advisor?tab=surveys&id=${sv.id}`); await tp.locator('#svOpen').waitFor(); await shot(tp, 'ket-qua-dt');
    await go(tp, 'advisor?tab=surveys'); await tp.click('#svNew'); await tp.waitForTimeout(300); await shot(tp, 'soan-dt');

    assert.deepEqual(errors, []);
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e); process.exit(1); });
