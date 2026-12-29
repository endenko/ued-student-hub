/* Ba vai trò trên trình duyệt: Nhà trường nhập dữ liệu, giảng viên tư vấn, sinh viên trả lời.
 *   HUB_ADMIN_LOGIN=quantri HUB_ADMIN_PASSWORD=... ở máy chủ
 *   BASE=http://localhost:5055 ADMIN_PASSWORD=... OUT=/tmp/hub node tests/browser_roles.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { api, signIn } = require('./browser_roles_lib');

const BASE = process.env.BASE || 'http://localhost:5055';
const OUT = process.env.OUT || '/tmp/hub';
const errors = [];
const WIDE = { width: 1366, height: 850 };
const PHONE = { width: 390, height: 844 };
const LAST = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Võ', 'Đặng', 'Bùi'];
const FIRST = ['Minh Anh', 'Quốc Bảo', 'Thu Hà', 'Gia Huy', 'Khánh Linh', 'Đức Nam', 'Hồng Nhung', 'Tuấn Kiệt', 'Phương Thảo', 'Bảo Trân'];

/** Bảng điểm giả lập, tên và điểm không của ai. */
function sampleCsv(shift) {
    const rows = ['Mã SV;Họ tên;Lớp;Khoa;Khóa học;Năm học;Học kỳ;Mã HP;Tên học phần;Số TC;Điểm hệ 10;Điểm chữ'];
    const classes = [['24SPT1', 'Khoa Toán – Tin'], ['24SPV1', 'Khoa Ngữ văn'], ['24SPL1', 'Khoa Vật lý'], ['24CTL1', 'Khoa Tâm lý – Giáo dục']];
    for (let i = 0; i < 80; i += 1) {
        const [cls, faculty] = classes[i % 4];
        const base = (i * 7 + shift + (i % 4)) % 23 < 4 ? 3 : 5 + ((i * 13) % 40) / 10;
        for (let m = 1; m <= 12; m += 1) {
            const score = Math.min(10, Math.max(1, base + ((i + m * 5) % 5) / 2 - 1));
            const letter = score >= 8.5 ? 'A' : score >= 7 ? 'B' : score >= 5.5 ? 'C' : score >= 4 ? 'D' : 'F';
            rows.push([`3124${String(i + 1).padStart(5, '0')}`, `${LAST[i % 8]} ${FIRST[(i * 3) % 10]}`, cls, faculty, '2024', m <= 6 ? '2024-2025' : '2025-2026', (m % 2) + 1, `HP${m}`, `Học phần ${m}`, 3, score.toFixed(1).replace('.', ','), letter].join(';'));
        }
    }
    return { name: 'diem-mau.csv', mimeType: 'text/csv', buffer: Buffer.from(`\ufeff${rows.join('\n')}`) };
}

async function open(browser, viewport, theme) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, serviceWorkers: 'block', acceptDownloads: true });
    await ctx.route((u) => !u.href.startsWith(BASE) && /^https?:/.test(u.href), (r) => r.abort());
    if (theme) await ctx.addInitScript((t) => localStorage.setItem('uedcalc_theme_cache', JSON.stringify({ theme: t })), theme);
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errors.push(e.message));
    return page;
}
const go = async (p, hash) => { await p.evaluate((h) => { history.replaceState(null, '', '#x'); location.hash = `#${h}${h.includes('?') ? '&' : '?'}r=1`; }, hash); await p.waitForTimeout(700); assert.doesNotMatch(await p.innerText('main'), /Lỗi hiển thị/); };
// body cắt phần tràn nên phải tìm từng phần tử lòi ra khỏi màn hình, trừ thứ nằm trong khung tự cuộn.
const noSideScroll = async (p, name) => {
    const out = await p.evaluate(() => {
        const scrolls = (e) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).overflowX !== 'visible') return true; return false; };
        return [...document.querySelectorAll('main *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !e.closest('svg') && !scrolls(e); }).slice(0, 3).map((e) => e.outerHTML.slice(0, 120));
    });
    assert.deepEqual(out, [], `${name} bị tràn ngang`);
};
const shot = async (p, name) => { await noSideScroll(p, name); await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove())); await p.screenshot({ path: `${OUT}/${name}.png` }); };
const enter = async (p, role, who) => { await p.goto(`${BASE}/#login`); await p.waitForSelector('.login-wrap'); await signIn(p, role, who.login, who.password); };

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    await api.admin(BASE);

    // Nhà trường: nhập tệp hai lần, tạo giảng viên, đăng thông báo, chỉnh thủ tục
    const school = await open(browser, WIDE);
    await enter(school, 'school', api.adminLogin());
    await school.getByText('Báo cáo toàn trường').waitFor();
    for (const shift of [0, 3]) {
        await go(school, 'school?tab=data');
        await school.setInputFiles('#file', sampleCsv(shift));
        await school.getByText(/80 sinh viên trong/).waitFor();
        await school.click('#up');
        await school.getByRole('button', { name: 'Lưu', exact: true }).click();
        await school.getByText('Đã lưu 80 sinh viên').last().waitFor();
        await school.getByText('4 lớp chưa có giảng viên phụ trách').waitFor();
        await school.keyboard.press('Escape');
    }
    await shot(school, 'truong-du-lieu');
    await go(school, 'school?tab=accounts');
    await school.fill('#an', 'Nguyễn Thị Hoa');
    const login = `hoa${Date.now()}`;
    await school.fill('#al', login);
    await school.fill('#ac', '24SPT1, 24SPV1');
    const [file] = await Promise.all([school.waitForEvent('download'), school.click('#add .btn-primary')]);
    const temp = fs.readFileSync(await file.path(), 'utf8').trim().split('\n').pop().split(/[;,]/).pop().replace(/["\r]/g, '');
    await school.waitForTimeout(600);
    await shot(school, 'truong-tai-khoan');
    await go(school, 'school?tab=notices');
    await school.fill('#nt', 'Đăng ký học phần học kỳ 2 mở từ ngày 05/01');
    await school.click('#note .btn-primary');
    await school.getByText('Đã đăng').waitFor();
    await go(school, 'school?tab=process');
    await school.locator('.pt-proc summary').first().click();
    await school.locator('.pt-proc [name=state]').first().selectOption('paused');
    await school.locator('.pt-proc [name=note]').first().fill('Phòng nghỉ Tết, nhận lại từ ngày 10/02.');
    await school.locator('.pt-proc .btn-primary').first().click();
    await school.getByText('Đã cập nhật thủ tục').waitFor();
    await shot(school, 'truong-quy-trinh');

    // Giảng viên: mật khẩu tạm phải đổi ngay
    const gv = await open(browser, WIDE);
    await enter(gv, 'lecturer', { login, password: temp });
    await gv.getByText('Đặt mật khẩu của riêng bạn').waitFor();
    await gv.fill('#old', temp);
    await gv.fill('#new', 'mat-khau-rieng-2026');
    await gv.fill('#again', 'mat-khau-rieng-2026');
    await gv.click('main .btn-primary');
    await gv.getByText('Chào Nguyễn Thị Hoa').waitFor();
    assert.doesNotMatch(await gv.innerText('main'), /24CTL1/);
    await go(gv, 'advisor?tab=class');
    assert.equal(await gv.locator('tbody tr').count(), 40);
    await shot(gv, 'gv-sinh-vien');

    // Sinh viên của lớp đó nhắn, giảng viên trả lời, hẹn gặp, ghi chú riêng
    const sid = '312400001';
    let svAcc;
    try { svAcc = await api.account(BASE, await api.admin(BASE), { role: 'student', name: 'Nguyễn Minh Anh', login: sid, studentId: sid }); } catch (e) { throw Error(`Cần cơ sở dữ liệu trống: ${e.message}`); }
    const sv = await open(browser, PHONE);
    await enter(sv, 'student', svAcc);
    await sv.waitForSelector('.id-card');
    await sv.evaluate(async () => { const d = await import('/static/app/db.js'); await d.loadDemoData(); });
    await sv.reload();
    await sv.getByText('Đăng ký học phần học kỳ 2').waitFor();
    await shot(sv, 'sv-trang-chinh');
    await sv.screenshot({ path: `${OUT}/sv-trang-chinh-dai.png`, fullPage: true });
    await sv.click('#btnMyQr');
    await sv.locator('.modal-sheet img').waitFor();
    await sv.reload();
    await go(sv, 'support');
    await sv.fill('#tx', 'Em nợ hai môn học kỳ trước, em nên học lại môn nào trước ạ?');
    await sv.click('#newCase .btn-primary');
    await sv.getByText('Chờ giảng viên').waitFor();
    await go(gv, 'advisor?tab=cases');
    await gv.fill('#reply [name=text]', 'Theo dõi thêm ở tuần sau.');
    await gv.check('#reply [name=private]');
    await gv.click('#reply .btn-primary');
    await gv.getByText('Ghi chú riêng, sinh viên không thấy').waitFor();
    await gv.fill('#reply [name=text]', 'Em ưu tiên môn là điều kiện của học phần kỳ sau. Mình gặp nhau để xếp lịch nhé.');
    await gv.click('#reply .btn-primary');
    await gv.getByText('Mình gặp nhau').waitFor();
    await gv.locator('details summary').last().click();
    await gv.fill('#meet [name=at]', '2027-01-06T14:00');
    await gv.fill('#meet [name=place]', 'Phòng A5-201');
    await gv.click('#meet .btn');
    await gv.getByText('Chờ sinh viên trả lời').waitFor();
    await go(sv, 'support');
    assert.doesNotMatch(await sv.innerText('main'), /Theo dõi thêm/);
    await sv.click('[data-meet=accepted]');
    await sv.getByText('Sinh viên đã nhận').waitFor();
    await shot(sv, 'sv-giang-vien');
    await go(sv, 'procedures');
    await sv.getByText('Tạm ngừng nhận').first().waitFor();
    await go(sv, 'grades');
    await shot(sv, 'sv-bang-diem');
    await go(gv, 'advisor?tab=cases');
    await shot(gv, 'gv-tu-van');
    await go(gv, 'advisor');
    await shot(gv, 'gv-tong-quan');

    // Câu hỏi gửi phòng ban để báo cáo có số
    for (const [i, office] of ['dao-tao', 'dao-tao', 'ctsv', 'tai-chinh', 'khao-thi'].entries()) await api.call(BASE, 'tickets', '', { question: `Câu hỏi mẫu số ${i + 1} gửi phòng ban`, office });
    await go(school, 'school');
    await shot(school, 'truong-bao-cao');
    await school.screenshot({ path: `${OUT}/truong-bao-cao-dai.png`, fullPage: true });
    await go(school, 'school?tab=audit');
    assert.match(await school.innerText('main'), /Nhập dữ liệu học vụ/);

    // Mọi trang vừa màn hình điện thoại, và chế độ tối
    for (const [page, base, tabs] of [[gv, 'advisor', ['home', 'class', 'cases', 'conduct', 'notices']], [school, 'school', ['home', 'data', 'process', 'tickets', 'cv', 'conduct', 'notices', 'accounts', 'audit']]]) {
        await page.setViewportSize(PHONE);
        for (const tab of tabs) { await go(page, `${base}?tab=${tab}`); await noSideScroll(page, `${base} ${tab}`); if (tab === 'home') await shot(page, `${base}-dien-thoai`); }
        await page.click('#mobileMenu');
        assert.equal(await page.locator('[data-mobile-route=dashboard]').count(), 0, 'menu lẫn mục của sinh viên');
        await page.keyboard.press('Escape');
        await page.setViewportSize(WIDE);
        await page.reload();
        await page.waitForTimeout(500);
        await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
        await go(page, base);
        await shot(page, `${base}-toi`);
    }
    const guest = await open(browser, PHONE);
    await guest.goto(`${BASE}/#school`);
    await guest.waitForSelector('.login-wrap');
    await shot(guest, 'dang-nhap');
    // Khóa tài khoản thì phiên đang mở bị đẩy ra
    const gvId = (await api.call(BASE, 'auth/me', await gv.evaluate(() => JSON.parse(sessionStorage.getItem('hub_session')).token))).id;
    await api.call(BASE, `admin/accounts/${gvId}`, await api.admin(BASE), { active: false });
    await gv.evaluate(() => { location.hash = '#advisor?tab=class'; });
    await gv.waitForSelector('.login-wrap');
    assert.deepEqual(errors, []);
    await browser.close();
    console.log('Đạt');
})().catch((e) => { console.error(e, errors); process.exit(1); });
