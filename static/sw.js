/* UED Calculate Service Worker: mở app ngay từ bản lưu trên máy, tải bản mới ở nền, nhắc lịch.
 * Mỗi bản phát hành là một bộ tệp trọn vẹn: tăng số ở static/app/version.js và CACHE rồi chạy scripts/build_shell.py. */
const VERSION = 'kt21';
const CACHE = 'ued-calculate-static-v44';
// Thiếu một tệp ở đây thì không cài bản mới, máy giữ nguyên bản cũ đang chạy được.
const NEEDED = [
    '/',
    '/static/css/ued-calculate.css?v=kt21',
    '/static/css/portal.css?v=kt21',
    '/static/app/device.js',
    '/static/vendor/qrcode.js',
    '/static/app/main.js?v=kt21',
    '/static/app/db.js',
    '/static/app/ui.js',
    '/static/app/ued-campus.js',
    '/static/app/theme.js',
    '/static/app/views/dashboard.js',
    '/static/app/views/ocr-center.js',
    '/static/app/views/timetable.js',
    '/static/app/views/exams.js',
    '/static/app/views/semesters.js?v=nav14',
    '/static/app/views/grades.js',
    '/static/app/views/simulator.js',
    '/static/app/views/roadmap.js',
    '/static/app/views/catalog.js',
    '/static/app/views/reminders.js',
    '/static/app/views/settings.js',
    '/static/app/views/study-hub.js',
    '/static/app/views/campus-map.js',
    '/static/app/views/guide.js',
    '/static/app/views/credit-planner.js?v=plan2',
    '/static/app/views/student.js?v=hub1',
    '/static/app/hub/warnings.js',
    '/static/app/hub/procedures.js',
    '/static/app/hub/portfolio.js',
    '/static/app/hub/conduct.js',
    '/static/app/hub/assistant.js',
    '/static/app/hub/targets.js',
    '/static/app/hub/staff.js',
    '/static/app/hub/advisor.js',
    '/static/app/hub/login.js',
    '/static/app/hub/school.js',
    '/static/app/hub/session.js',
    '/static/app/hub/support.js',
    '/static/app/hub/alerts.js',
    '/static/app/hub/widget.js',
    '/static/app/hub/courses.js',
    '/static/app/hub/free-time.js',
    '/static/app/hub/practice.js',
    '/static/app/hub/lesson.js',
    '/static/app/hub/week.js',
    '/static/app/hub/money.js',
    '/static/app/hub/quick-parse.js',
    '/static/app/hub/quick-add.js',
    '/static/app/hub/team.js',
    '/static/app/hub/events.js',
    '/static/app/hub/surveys.js',
    '/static/app/hub/rollcall.js',
    '/static/app/hub/inbox.js',
    '/static/app/hub/letters.js',
    '/static/app/hub/quiz.js',
    '/static/app/hub/lecturers.js',
    '/static/app/hub/thesis.js',
    '/static/app/hub/jobs.js',
    '/static/app/hub/habits.js',
    '/static/app/hub/sync.js',
    '/static/app/hub/update.js',
    '/static/app/calc-engine.js',
    '/static/app/hub/agenda.js',
    '/static/app/icons.js',
    '/static/app/hub/habits-core.js',
    '/static/app/hub/notify-plan.js',
    '/static/app/hub/risk-engine.js',
    '/static/app/hub/attendance.js',
    '/static/app/hub/days-off.js',
    '/static/app/hub/agenda-view.js',
    '/static/app/hub/srs.js',
    '/static/app/hub/start.js',
    '/static/app/hub/schedule-paste.js',
    '/static/app/hub/table-file.js',
    '/static/app/image-editor.js',
    '/static/app/scan-merge.js',
    '/static/app/scan.js',
    '/static/app/backup.js',
    '/static/app/hub/tasks.js',
    '/static/app/hub/grade-insights.js',
    '/static/app/hub/knowledge.js',
    '/static/app/views/grade-forms.js',
    '/static/app/hub/exam-target.js',
    '/static/app/hub/study-path.js',
    '/static/app/hub/free-slots.js',
    '/static/app/hub/notify-settings.js',
    '/static/app/hub/review-plan.js',
    '/static/app/hub/data.js',
    '/static/app/version.js',
    '/static/app/hub/drl-rubric.js',
    '/static/app/hub/requests.js',
    '/static/app/hub/drl-paper.js',
    '/static/app/hub/assistant-brain.js',
    '/static/app/hub/portal-ui.js',
    '/static/app/hub/advising.js',
    '/static/app/hub/events-admin.js',
    '/static/app/hub/advisor-report.js',
    '/static/app/hub/surveys-admin.js',
    '/static/app/hub/theses-admin.js',
    '/static/app/hub/school-people.js',
    '/static/app/hub/busy.js',
    '/static/app/hub/doc-out.js',
    '/static/app/hub/money-text.js',
    '/static/app/hub/team-core.js',
    '/static/app/hub/events-core.js',
    '/static/app/hub/letters-core.js',
    '/static/app/hub/quiz-core.js',
    '/static/app/hub/cite-core.js',
    '/static/app/hub/thesis-send.js',
    '/static/app/hub/sync-core.js',
    '/static/app/hub/holidays.js',
    '/static/app/hub/transcript-import.js',
];
const EXTRA = [
    // phông chữ
    '/static/fonts/bvp-latin-400.woff2',
    '/static/fonts/bvp-latin-500.woff2',
    '/static/fonts/bvp-latin-600.woff2',
    '/static/fonts/bvp-latin-700.woff2',
    '/static/fonts/bvp-latin-800.woff2',
    '/static/fonts/bvp-vietnamese-400.woff2',
    '/static/fonts/bvp-vietnamese-500.woff2',
    '/static/fonts/bvp-vietnamese-600.woff2',
    '/static/fonts/bvp-vietnamese-700.woff2',
    '/static/fonts/bvp-vietnamese-800.woff2',
    // hết phông chữ
    '/offline.html',
    '/manifest.webmanifest',
    '/static/vendor/chart.umd.min.js',
    '/static/data/procedures.json',
    '/static/data/faq.json',
    '/static/data/guide.json',
    '/static/data/lecturers.json',
    '/static/campus.webp',
    '/static/ued-logo.png',
    '/static/favicon.ico',
    '/static/favicon-32.png',
    '/static/apple-touch-icon.png',
];

const load = (url) => new Request(url, { cache: 'reload' });

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        try {
            await cache.addAll(NEEDED.map(load));
            // Lúc máy chủ đang đổi bản, tệp mới và cũ có thể lẫn nhau. Lẫn thì bỏ, lần mở sau cài lại.
            const texts = await Promise.all(['/', '/static/app/version.js'].map(async (url) => (await cache.match(url)).text()));
            if (!texts[0].includes(`main.js?v=${VERSION}"`) || !texts[1].includes(`'${VERSION}'`)) throw Error('Tệp chưa cùng một bản.');
        } catch (e) {
            await caches.delete(CACHE);
            throw e;
        }
        await Promise.allSettled(EXTRA.map((url) => cache.add(load(url))));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith('ued-calculate-static-') && k !== CACHE).map((k) => caches.delete(k)));
        await self.clients.claim();
        for (const client of await self.clients.matchAll({ type: 'window' })) client.postMessage({ type: 'version', version: VERSION });
    })());
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const { url = '/', ref } = event.notification.data || {};
    const targetUrl = event.action && ref ? `/#inbox?act=${event.action}&ref=${encodeURIComponent(ref)}` : url;
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
            if (list.length) {
                list[0].focus();
                if (targetUrl.includes('#')) list[0].navigate(targetUrl).catch(() => {});
                return;
            }
            return self.clients.openWindow(targetUrl);
        })
    );
});

let reminderItems = [];
// Trình duyệt hay tắt rồi bật lại service worker: việc đã báo được ghi vào bộ nhớ đệm để không báo lại.
const FIRED = 'ued-notify-fired';
const firedKeys = new Set();
const actionsOf = (item) => (['task', 'snooze'].includes(item.kind) && item.ref ? [{ action: 'done', title: 'Đã xong' }, { action: 'later', title: 'Nhắc lại sau 1 giờ' }] : []);

async function fireOnce(key, item) {
    const cache = await caches.open(FIRED);
    const mark = `/${encodeURIComponent(key)}`;
    if (await cache.match(mark)) return;
    await cache.put(mark, new Response(String(Date.now())));
    await self.registration.showNotification(item.title, {
        body: item.body || '',
        tag: key,
        icon: '/static/ued-logo.png',
        badge: '/static/favicon-32.png',
        actions: actionsOf(item),
        data: { url: item.url || '/#exams', ref: item.ref || '' },
    });
    const old = await cache.keys();
    if (old.length > 200) await Promise.all(old.slice(0, 100).map((k) => cache.delete(k)));
}
let reminderTimer = null;
let focusLockUntil = 0;
let focusAllowUrgent = true;

function armReminders() {
    if (reminderTimer) clearTimeout(reminderTimer);
    const now = Date.now();
    const locked = now < focusLockUntil;
    let next = null;
    for (const item of reminderItems) {
        const key = `${item.id || item.title}::${item.at}::${item.lead}`;
        const due = item.at - item.lead;
        if (due <= now && now - due < 180000 && !firedKeys.has(key)) {
            if (locked && !(focusAllowUrgent && item.urgent)) {
                if (next === null || focusLockUntil + 500 < next) next = focusLockUntil + 500;
                continue;
            }
            firedKeys.add(key);
            fireOnce(key, item).catch(() => {});
        } else if (due > now && (next === null || due < next)) {
            next = due;
        }
    }
    if (next !== null) {
        reminderTimer = setTimeout(armReminders, Math.max(1000, Math.min(next - now, 25 * 60 * 1000)));
    }
}

self.addEventListener('message', (event) => {
    if (!event.data) return;
    if (event.data.type === 'reminders') {
        reminderItems = Array.isArray(event.data.items) ? event.data.items : [];
        armReminders();
    } else if (event.data.type === 'focus_lock') {
        focusLockUntil = event.data.active ? (Number(event.data.until) || (Date.now() + 3600000)) : 0;
        focusAllowUrgent = event.data.allowUrgent !== false;
        armReminders();
    } else if (event.data.type === 'skipWaiting') {
        self.skipWaiting();
    }
});

const offlineJson = () => new Response(
    JSON.stringify({ success: false, offline: true, error: 'Đang ngoại tuyến — ứng dụng vẫn hoạt động với dữ liệu trên máy.' }),
    { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
);

async function savedFirst(request) {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(request);
    if (saved) return saved;
    const fresh = await fetch(request);
    if (fresh.status === 200) await cache.put(request, fresh.clone()).catch(() => {});
    return fresh;
}

self.addEventListener('fetch', (event) => {
    const request = event.request;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    // Chữ được chia sẻ từ app khác chỉ đi từ máy sang trang Ghi nhanh, không gửi lên máy chủ.
    if (request.method === 'POST' && url.pathname === '/chia-se') {
        event.respondWith((async () => {
            const form = await request.formData();
            const parts = ['title', 'text', 'url'].map((k) => String(form.get(k) || '').trim()).filter((v, i, all) => v && all.findIndex((x) => x.includes(v)) === i);
            return Response.redirect(`/#quick?text=${encodeURIComponent(parts.join('\n').slice(0, 4000))}`, 303);
        })().catch(() => Response.redirect('/#quick', 303)));
        return;
    }
    if (request.method !== 'GET') return;

    // Danh sách ngành và danh mục học phần nằm trong mã nguồn, chỉ đổi khi phát hành bản mới.
    if (url.pathname === '/api/programs' || (url.pathname === '/api/academic/courses' && !url.searchParams.has('q'))) {
        event.respondWith(savedFirst(request).catch(() => offlineJson()));
        return;
    }

    if (url.pathname.startsWith('/api/')) {
        event.respondWith(
            fetch(request).catch(() => offlineJson())
        );
        return;
    }

    // Trang chính mở ngay từ bản lưu. Các trang khác của máy chủ (xác nhận hồ sơ, in…) luôn hỏi máy chủ.
    if (request.mode === 'navigate') {
        event.respondWith((async () => {
            const cache = await caches.open(CACHE);
            const saved = url.pathname === '/' && await cache.match('/');
            if (saved) return saved;
            return fetch(request).catch(async () => (await cache.match('/')) || (await cache.match('/offline.html')) || Response.error());
        })());
        return;
    }

    if (!url.pathname.startsWith('/static/') && url.pathname !== '/manifest.webmanifest') return;
    event.respondWith(savedFirst(request));
});
