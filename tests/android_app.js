/* Bấm thử tệp APK trên máy ảo hoặc điện thoại nối adb, chạy qua tests/android_app.sh.
 * Lượt đầu gọi thẳng máy chủ đóng sẵn trong APK (chỉ đọc). Sau đó mọi lời gọi /api/ được chuyển về máy chủ tạm ở BASE để không ghi dữ liệu thử lên bản thật. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { _android } = require('playwright');
const { api, signIn } = require('./browser_roles_lib');

const { BASE, OUT, APK } = process.env;
const PKG = 'vn.edu.ued.calculate.thu';
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 5e7 });
const sh = (cmd) => adb('shell', cmd).toString();
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const shot = (name) => fs.writeFileSync(`${OUT}/${name}.png`, adb('exec-out', 'screencap', '-p'));
const until = async (what, test, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(400)) if (await test()) return; throw Error(`Chờ mãi không thấy: ${what}`); };
const bad = [];
const step = async (name, run) => {
    const t = Date.now();
    let timer;
    const late = new Promise((_, no) => { timer = setTimeout(() => no(Error('treo quá 3 phút')), 180000); });
    try { await Promise.race([run(), late]); console.log(`ĐẠT  ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)`); } catch (e) { bad.push(name); console.log(`HỎNG ${name}: ${e.stack}`); try { shot(`hong-${bad.length}`); } catch { /* máy ảo đã tắt */ } }
    clearTimeout(timer);
};

(async () => {
    adb('install', '-r', '-t', APK);
    sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
    let device = (await _android.devices())[0];
    console.log(device.model(), 'Android', sh('getprop ro.build.version.release').trim(), 'WebView', (/versionName=(\S+)/.exec(sh('dumpsys package com.google.android.webview')) || [])[1]);
    const errors = [];
    let page;
    let origin;
    const start = async () => {
        sh(`am start -W -n ${PKG}/vn.edu.ued.calculate.MainActivity`);
        // Nối lại từ đầu, vì sau khi tắt app Playwright vẫn trả về màn hình cũ.
        await device.close();
        [device] = await _android.devices();
        device.setDefaultTimeout(30000);
        page = await (await device.webView({ pkg: PKG })).page();
        page.setDefaultTimeout(20000);
        page.on('pageerror', (e) => errors.push(e.message));
        await page.waitForSelector('main .card, main .hero-blue, .login-wrap');
        origin = await page.evaluate(() => window.UED_ORIGIN);
    };
    const useLocal = () => page.route((u) => u.href.startsWith(`${origin}/api/`), async (r) => {
        const q = r.request();
        const headers = { 'access-control-allow-origin': 'https://localhost', 'access-control-allow-headers': '*, content-type, x-hub-session, x-ued-device, x-hub-key', 'access-control-allow-methods': '*, GET, POST, DELETE' };
        if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
        const got = await fetch(BASE + q.url().slice(origin.length), { method: q.method(), headers: q.headers(), body: q.postDataBuffer() || undefined });
        return r.fulfill({ status: got.status, headers: { ...headers, 'content-type': got.headers.get('content-type') }, body: Buffer.from(await got.arrayBuffer()) });
    });
    const go = async (hash) => {
        await page.evaluate((h) => { location.hash = `#${h}`; }, hash);
        await wait(700);
        assert.doesNotMatch(await page.innerText('main'), /Lỗi hiển thị/, hash);
        const wide = await page.evaluate(() => Math.round(Math.max(document.documentElement.scrollWidth, ...[...document.querySelectorAll('main .card, main .hero-blue, main .btn')].filter((e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return false; return true; }).map((e) => e.getBoundingClientRect().right)) - innerWidth));
        assert.ok(wide <= 1, `${hash} tràn ngang ${wide}px`);
    };
    const see = (text) => page.getByText(text, { exact: false }).first().waitFor();
    // Đang chuyển màn hình thì có lúc chưa màn hình nào ở phía trước: trả rỗng để chỗ gọi chờ tiếp.
    const front = () => sh('dumpsys activity activities | grep -m1 -E "topResumedActivity|mResumedActivity" || true');
    const inApp = () => until('app ở phía trước', () => front().includes(PKG));
    const login = async (role, who) => {
        await page.evaluate(() => { location.hash = '#login'; });
        await page.waitForSelector('.login-wrap');
        await signIn(page, role, who.login, who.password);
        await page.waitForFunction(() => !document.querySelector('.login-wrap'));
        await wait(800);
    };
    const logout = () => page.evaluate(async () => { Object.keys(localStorage).filter((k) => /session/i.test(k)).forEach((k) => localStorage.removeItem(k)); Object.keys(sessionStorage).forEach((k) => sessionStorage.removeItem(k)); location.hash = '#login'; location.reload(); });

    await step('mở app lần đầu', async () => { await start(); await wait(1500); shot('01-mo-app'); });
    await step('thanh hệ thống không đè lên nút', async () => {
        const got = await page.evaluate(() => {
            const probe = document.createElement('div');
            probe.style.cssText = 'position:fixed;padding:var(--safe-t) 0 var(--safe-b)';
            document.body.append(probe);
            const css = getComputedStyle(probe), top = parseFloat(css.paddingTop), bottom = parseFloat(css.paddingBottom);
            probe.remove();
            const menu = document.querySelector('#mobileMenu').getBoundingClientRect(), nav = document.querySelector('.bottom-nav').getBoundingClientRect();
            const low = Math.max(...[...document.querySelectorAll('.bn-item')].map((e) => e.getBoundingClientRect().bottom));
            return { top, bottom, menu: menu.top, nav: nav.bottom, low, tall: innerHeight, screen: screen.height };
        });
        console.log('  chỗ của thanh hệ thống', JSON.stringify(got));
        // WebView mới báo chỗ qua CSS, WebView cũ thì Capacitor thu nhỏ khung web: cách nào cũng không được đè nhau
        assert.ok(got.top > 0 || got.tall < got.screen, 'App tràn màn hình mà không biết chỗ của thanh trạng thái');
        assert.ok(got.menu >= got.top && got.low <= got.tall - got.bottom + 1 && Math.abs(got.nav - got.tall) <= 1);
    });
    await step('gọi được máy chủ thật', async () => {
        const got = await page.evaluate(async () => Promise.all(['/api/hub/notices', '/api/hub/procedures'].map(async (u) => (await fetch(u)).status)));
        assert.deepEqual(got, [200, 200], origin);
    });
    await useLocal();
    await step('mọi trang sinh viên', async () => {
        await page.evaluate(async () => { const d = await import('/static/app/db.js'); await d.loadDemoData(); });
        for (const r of await page.$$eval('.sidebar [data-for=student] [data-route], .sidebar [data-route]:not([data-tab])', (x) => [...new Set(x.map((e) => e.dataset.route))])) { await go(r); shot(`sv-${r}`); }
    });
    await step('nút quay lại đóng menu rồi về trang trước', async () => {
        await go('grades'); await go('exams');
        await page.click('#mobileMenu');
        await page.waitForSelector('#activeModal');
        await wait(400); shot('02-menu');
        sh('input keyevent BACK');
        await page.waitForFunction(() => !document.querySelector('#activeModal') && location.hash.startsWith('#exams'));
        sh('input keyevent BACK');
        await page.waitForFunction(() => location.hash.startsWith('#grades'));
        await inApp();
    });
    await step('bàn phím không che ô nhập', async () => {
        await go('assistant');
        // Chạm thật bằng adb để bàn phím bật lên; trang nằm dưới thanh trạng thái.
        // Không cuộn: ô nhập phải thấy và bấm được ngay khi mở trang.
        await page.waitForSelector('#msg');
        const at = await page.evaluate(() => { const b = document.querySelector('#msg').getBoundingClientRect(); return { x: (b.left + b.width / 2) * devicePixelRatio, y: (b.top + b.height / 2) * devicePixelRatio }; });
        const top = Number((/statusBars[^\n]*?frame=\[0,0\]\[\d+,(\d+)\]/.exec(sh('dumpsys window')) || [0, 0])[1]);
        sh(`input tap ${Math.round(at.x)} ${Math.round(at.y + top)}`);
        await until('bàn phím', () => /mInputShown=true/.test(sh('dumpsys input_method')));
        await wait(1500); shot('03-ban-phim');
        const r = await page.evaluate(() => { const b = document.activeElement.getBoundingClientRect(); return { bottom: b.bottom, height: visualViewport.height }; });
        assert.ok(r.bottom <= r.height + 1, JSON.stringify(r));
        if (/mInputShown=true/.test(sh('dumpsys input_method'))) sh('input keyevent BACK');
        await wait(500);
    });
    await step('in phiếu', async () => {
        await go('conduct');
        await page.click('#printSheet');
        await until('màn hình in', () => /printspooler/.test(front()));
        await wait(2500); shot('04-in');
        sh('input keyevent BACK'); await wait(800);
        await until('về lại app', () => { if (!front().includes(PKG)) { sh('input keyevent BACK'); return false; } return true; });
    });
    await step('lưu tệp vào Tải về', async () => {
        await go('staff');
        await page.click('#sample');
        await until('tệp trong Tải về', () => /mau-diem-qlht/.test(sh('ls /sdcard/Download || true')));
    });
    await step('nhắc giờ hiện trên thanh thông báo và đặt lịch với máy', async () => {
        await go('settings');
        await page.click('#btnTestNotif');
        await until('thông báo thử', () => /Nhắc giờ đã chạy/.test(sh('dumpsys notification --noredact')));
        await page.evaluate(async () => {
            const d = await import('/static/app/db.js');
            const at = new Date(Date.now() + 3 * 864e5);
            await d.putItem('app_settings', { ...await d.getSettings(), notificationPreferences: { enabled: true, classLeads: ['15m'] } });
            await d.putItem('examinations', { examId: 'thu-nhac', semesterId: '2026-2027__hk1', courseName: 'Môn thử nhắc', examDate: at.toISOString().slice(0, 10), startTime: '09:00' });
        });
        await until('lịch nhắc trong máy', async () => (await page.evaluate(async () => (await window.capacitorLocalNotifications.LocalNotifications.getPending()).notifications.map((n) => n.title + n.body).join())).includes('Môn thử nhắc'));
        await wait(1500);
        assert.ok(front().includes(PKG), 'đặt lịch nhắc làm mở trang Cài đặt của máy');
        await go('dashboard'); await go('settings');
        await page.click('#btnExact');
        await page.getByRole('button', { name: 'Mở Cài đặt' }).click();
        await until('trang cho phép báo đúng giờ', () => !front().includes(PKG) || /settings/i.test(front()));
        shot('05-bao-dung-gio');
        sh(`appops set ${PKG} SCHEDULE_EXACT_ALARM allow`); sh('input keyevent 4');
        await until('về lại app', () => front().includes(PKG));
        await page.waitForFunction(() => document.querySelector('#exactRow')?.hidden !== false);
        await until('lịch nhắc vẫn còn sau khi cho phép', async () => (await page.evaluate(async () => (await window.capacitorLocalNotifications.LocalNotifications.getPending()).notifications.length)) > 0);
        await page.evaluate(async () => (await import('/static/app/db.js')).deleteItem('examinations', 'thu-nhac'));
    });
    await step('app đang đóng vẫn báo khi giảng viên nhắn', async () => {
        adb('reverse', 'tcp:5055', 'tcp:5055');
        const admin = await api.admin(BASE);
        const cls = '24SPT9';
        await api.call(BASE, 'admin/students', admin, { last: true, students: [{ studentId: 'SV77', name: 'Lê Thử Máy', className: cls, faculty: 'Khoa Toán', cohort: 'K2024', level: 'ok', cpa: 3, credits: 60, debt: 0, reasons: [] }] });
        const teacher = await api.account(BASE, admin, { role: 'lecturer', name: 'Cô Máy Ảo', classes: [cls] });
        const student = await api.account(BASE, admin, { role: 'student', name: 'Lê Thử Máy', studentId: 'SV77' });
        // Trỏ phần chạy nền về máy chủ tạm, không đụng tới máy chủ thật.
        await page.evaluate((c) => window.UedNative.watchInbox(JSON.stringify(c)), { url: `${BASE}/api/hub/inbox`, token: student.token, seen: [], quietFrom: '', quietTo: '' });
        assert.match(sh(`dumpsys jobscheduler ${PKG}`), /InboxJob/, 'chưa đặt lịch hỏi tin');
        await api.call(BASE, 'cases', teacher.token, { studentId: 'SV77', topic: 'hoc-tap', text: 'Em ghé gặp cô nhé' });
        sh('input keyevent HOME'); await wait(1500);
        const run = () => console.log('  ', sh(`cmd jobscheduler run -f ${PKG} 4116`).trim());
        const posted = () => sh('dumpsys notification --noredact');
        run();
        await until('tin của giảng viên trên thanh thông báo', () => /Cô Máy Ảo nhắn cho bạn/.test(posted()));
        assert.doesNotMatch(posted(), /Em ghé gặp cô/, 'nội dung tin nhắn lộ ra ngoài');
        sh('cmd statusbar expand-notifications'); await wait(1500); shot('08-tin-giang-vien');
        sh('uiautomator dump /sdcard/ui.xml');
        const node = [...sh('cat /sdcard/ui.xml').matchAll(/<node [^>]*>/g)].map((x) => x[0]).find((n) => /text="Cô Máy Ảo nhắn cho bạn"/.test(n));
        const b = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node).slice(1).map(Number);
        sh(`input tap ${(b[0] + b[2]) / 2 | 0} ${(b[1] + b[3]) / 2 | 0}`);
        await inApp();
        await page.waitForFunction(() => location.hash.startsWith('#support'));
        run(); await wait(4000);
        assert.doesNotMatch(posted(), /Cô Máy Ảo nhắn cho bạn/, 'báo lại tin đã báo');
        await page.evaluate(() => window.UedNative.watchInbox(''));
        assert.doesNotMatch(sh(`dumpsys jobscheduler ${PKG}`).split('Pending queue')[0], /JOB #[^\n]*InboxJob/, 'tắt rồi vẫn còn lịch');
    });
    await step('chia sẻ chữ từ app khác vào Ghi nhanh', async () => {
        const share = (text) => sh(`am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT '${text}' -n ${PKG}/vn.edu.ued.calculate.MainActivity`);
        await go('dashboard');
        share('Nộp bài Toán ngày 20/1 lúc 17h');
        await page.waitForSelector('.qk-card');
        assert.match(await page.inputValue('[data-f=date]'), /-01-20$/);
        assert.equal(await page.inputValue('[data-f=time]'), '17:00');
        shot('05-chia-se');
        await page.click('#qkSave');
        await page.waitForSelector('.qk-saved');
        // Mở lại app từ biểu tượng thì không điền lại câu cũ.
        sh('input keyevent HOME'); await wait(800);
        sh(`am start -n ${PKG}/vn.edu.ued.calculate.MainActivity`); await inApp();
        assert.equal(await page.inputValue('#qkText'), '');
    });
    await step('ô lịch hôm nay trên màn hình chính', async () => {
        await go('dashboard'); await go('settings');
        const button = (re) => { sh('uiautomator dump /sdcard/ui.xml'); const xml = sh('cat /sdcard/ui.xml'); const m = [...xml.matchAll(/<node [^>]*>/g)].map((x) => x[0]).find((n) => re.test(n)); const b = m && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(m); return b && [(Number(b[1]) + Number(b[3])) / 2, (Number(b[2]) + Number(b[4])) / 2].map(Math.round); };
        await page.click('#btnPin');
        let at;
        await until('hộp hỏi thêm vào màn hình chính', () => (at = button(/text="(Add to home screen|Add automatically|Add)"/i)), 30000);
        await wait(800); shot('07-hoi-them-o-lich');
        sh(`input tap ${at.join(' ')}`);
        await until('máy nhận ô lịch', () => new RegExp(`${PKG}[^\\n]*TodayWidget`).test(sh('dumpsys appwidget').split('Hosts:')[0].split('Widgets:')[1] || ''));
        await wait(1000); sh('input keyevent HOME');
        const title = await page.evaluate(async () => { const { days } = (await import('/static/app/hub/agenda.js')).buildAgenda({ classes: await (await import('/static/app/db.js')).getAll('timetables'), sem: await (await import('/static/app/db.js')).getCurrentSemester(), span: 14 }); return days.flatMap((d) => d.items).find((x) => !x.past).title; });
        await until(`ô lịch hiện ${title}`, () => button(new RegExp(`text="${title}"`)), 30000);
        shot('08-o-lich');
        sh(`am start -n ${PKG}/vn.edu.ued.calculate.MainActivity`); await inApp();
    });
    await step('quét ảnh thời khóa biểu trong máy', async () => {
        await go('ocr');
        await page.setInputFiles('#fileGallery', { name: 'tkb.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync('tests/fixtures/scan/timetable0-zalo.jpg') });
        const t = Date.now();
        await page.click('#btnStartOcr');
        await page.waitForSelector('.review-table, .review-card, [data-f]', { timeout: 150000 });
        console.log(`     đọc xong sau ${Math.round((Date.now() - t) / 1000)}s`);
        await wait(500); shot('05-quet-anh');
        const text = await page.evaluate(() => [...document.querySelectorAll('main input, main select')].map((e) => e.value).join(' ') + document.querySelector('main').innerText);
        const want = JSON.parse(fs.readFileSync('tests/fixtures/scan/index.json')).find((x) => x.file === 'timetable0-zalo.jpg').rows;
        const found = want.filter((r) => text.includes(r.ma_hp)).length;
        assert.ok(found >= want.length - 1, `chỉ thấy ${found} trên ${want.length} môn`);
    });
    const admin = await api.admin(BASE);
    const row = (id, name) => ({ studentId: id, name, className: '24SPT1', faculty: 'Khoa Toán – Tin', cohort: 'K2024', level: 'high', cpa: 1.8, credits: 48, debt: 6, reasons: ['Tích lũy dưới 2,00'] });
    await api.call(BASE, 'admin/students', admin, { last: true, asOf: '2025-2026__hk2', students: [row('SV01', 'Lê Minh An'), row('SV02', 'Trần Thu Hà')] });
    const gv = await api.account(BASE, admin, { role: 'lecturer', name: 'Nguyễn Thị Hoa', classes: ['24SPT1'] });
    const sv = await api.account(BASE, admin, { role: 'student', login: 'sv01', studentId: 'SV01', name: 'Lê Minh An' });
    const day = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
    await step('giảng viên: xem lớp, nhắn, mở giờ tiếp', async () => {
        await login('lecturer', gv);
        for (const t of ['home', 'class', 'cases', 'conduct', 'notices']) { await go(`advisor?tab=${t}`); shot(`gv-${t}`); }
        await go('advisor?tab=slots');
        await page.fill('#od', day); await page.fill('#op', 'A5-201');
        await page.click('#open .btn-primary');
        await see('Đã mở 6 giờ'); await see('Còn trống'); shot('gv-slots');
        await logout();
        await page.waitForSelector('.login-wrap'); await wait(800);
    });
    await step('sinh viên: đăng nhập, đặt giờ gặp, tắt mở app vẫn còn đăng nhập', async () => {
        await login('student', sv);
        await go('support');
        await page.fill('#sx', 'Em muốn xếp lịch học lại.');
        await page.click('#book .btn-primary');
        await see('Đã đặt giờ gặp');
        await wait(600); shot('sv-dat-gio');
        sh(`am force-stop ${PKG}`);
        await start(); await useLocal();
        await go('support'); await see('Đã hẹn gặp');
        await logout();
        await page.waitForSelector('.login-wrap'); await wait(800);
    });
    await step('nhà trường: báo cáo, tra cứu, theo dõi giảng viên', async () => {
        await login('school', api.adminLogin());
        for (const t of ['home', 'data', 'students', 'advisors', 'tickets', 'accounts', 'audit']) { await go(`school?tab=${t}`); shot(`truong-${t}`); }
        await logout();
        await page.waitForSelector('.login-wrap');
    });
    await step('mất mạng vẫn mở được và còn dữ liệu', async () => {
        sh('cmd connectivity airplane-mode enable');
        sh(`am force-stop ${PKG}`);
        await start();
        await go('grades');
        assert.ok(await page.evaluate(async () => { const d = await import('/static/app/db.js'); return (await d.getAll('student_courses')).length; }) > 0, 'mất dữ liệu đã lưu');
        await wait(500); shot('06-mat-mang');
        sh('cmd connectivity airplane-mode disable');
    });
    const courses = () => page.evaluate(async () => { const d = await import('/static/app/db.js'); return (await d.getAll('student_courses')).length; });
    await step('cỡ chữ lớn của máy, nền tối: không trang nào tràn khung', async () => {
        sh('settings put system font_scale 1.3'); sh('cmd uimode night yes');
        sh(`am force-stop ${PKG}`);
        await start();
        for (const r of ['dashboard', 'timetable', 'exams', 'grades', 'targets', 'roadmap', 'planner', 'conduct', 'settings', 'assistant']) { await go(r); if (['dashboard', 'grades', 'exams'].includes(r)) shot(`chu-lon-${r}`); }
        sh('settings put system font_scale 1.0'); sh('cmd uimode night no');
    });
    await step('cài đè bản mới vẫn còn dữ liệu', async () => {
        // Đổi cỡ chữ của máy làm Android dựng lại màn hình, nên mở lại app trước khi đếm.
        sh(`am force-stop ${PKG}`);
        await start();
        const before = await courses();
        assert.ok(before > 0);
        adb('install', '-r', '-t', APK);
        await start();
        assert.equal(await courses(), before);
    });
    await step('không có lỗi mã trong app', async () => assert.deepEqual(errors, []));
    await step('app không bị dừng đột ngột', async () => {
        assert.doesNotMatch(adb('logcat', '-d', '-b', 'crash').toString(), new RegExp(PKG));
        assert.ok(!fs.existsSync(`${OUT}/app-treo.txt`), 'app bị treo');
    });
    console.log(bad.length ? `Hỏng ${bad.length} mục: ${bad.join('; ')}` : 'Đạt tất cả');
    process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
