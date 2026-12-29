/* UED Calculate Service Worker v3 — offline-first app shell + deduplicated local reminders */
const CACHE = 'ued-calculate-static-v33';
const PRECACHE = [
    '/',
    '/offline.html',
    '/manifest.webmanifest',
    '/static/css/ued-calculate.css?v=kt10',
    '/static/css/portal.css?v=kt10',
    '/static/app/device.js',
    '/static/app/db.js',
    '/static/app/calc-engine.js',
    '/static/app/ued-campus.js',
    '/static/app/theme.js',
    '/static/app/backup.js',
    '/static/app/ui.js',
    '/static/app/image-editor.js',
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
    '/static/app/views/study-hub.js',
    '/static/app/views/campus-map.js',
    '/static/app/views/credit-planner.js?v=plan2',
    '/static/app/views/settings.js',
    '/static/campus.webp',
    '/static/app/views/student.js?v=hub1',
    '/static/app/main.js?v=kt10',
    '/static/app/hub/data.js',
    '/static/app/hub/agenda.js',
    '/static/app/hub/agenda-view.js',
    '/static/app/hub/study-path.js',
    '/static/app/hub/alerts.js',
    '/static/app/hub/risk-engine.js',
    '/static/app/hub/exam-target.js',
    '/static/app/hub/drl-rubric.js',
    '/static/app/hub/drl-paper.js',
    '/static/app/hub/knowledge.js',
    '/static/app/hub/assistant-brain.js',
    '/static/app/hub/grade-insights.js',
    '/static/app/hub/transcript-import.js',
    '/static/app/views/grade-forms.js',
    '/static/app/hub/table-file.js',
    '/static/app/hub/schedule-paste.js',
    '/static/app/scan.js',
    '/static/app/hub/warnings.js',
    '/static/app/hub/procedures.js',
    '/static/app/hub/portfolio.js',
    '/static/app/hub/requests.js',
    '/static/app/hub/conduct.js',
    '/static/app/hub/assistant.js',
    '/static/app/hub/targets.js',
    '/static/app/hub/staff.js',
    '/static/app/hub/session.js',
    '/static/app/hub/portal-ui.js',
    '/static/app/hub/advising.js',
    '/static/app/hub/school-people.js',
    '/static/app/hub/login.js',
    '/static/app/hub/support.js',
    '/static/app/hub/start.js',
    '/static/app/hub/advisor.js',
    '/static/app/hub/school.js',
    '/static/data/procedures.json',
    '/static/data/faq.json',
    '/static/data/guide.json',
    '/static/app/version.js',
    '/static/app/hub/update.js',
    '/static/app/hub/widget.js',
    '/static/app/hub/srs.js',
    '/static/app/hub/free-slots.js',
    '/static/app/hub/review-plan.js',
    '/static/app/hub/busy.js',
    '/static/app/hub/free-time.js',
    '/static/app/hub/courses.js',
    '/static/app/hub/practice.js',
    '/static/app/hub/money.js',
    '/static/app/hub/lesson.js',
    '/static/app/hub/week.js',
    '/static/app/views/guide.js',
    '/static/vendor/chart.umd.min.js',
    '/static/vendor/lucide.min.js',
    '/static/vendor/qrcode.js',
        '/static/ued-logo.png',
    '/static/favicon.ico',
    '/static/favicon-32.png',
    '/static/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE).then(async (cache) => {
            await Promise.allSettled(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
        }).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ued-calculate-static-') && k !== CACHE).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetUrl = (event.notification.data && event.notification.data.url) || '/';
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
const firedKeys = new Set();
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
            self.registration.showNotification(item.title, {
                body: item.body || '',
                tag: key,
                icon: '/static/ued-logo.png',
                badge: '/static/favicon-32.png',
                data: { url: item.url || '/#exams' },
            }).catch(() => {});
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

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    if (url.pathname.startsWith('/api/')) {
        event.respondWith(
            fetch(request).catch(() => new Response(
                JSON.stringify({ success: false, offline: true, error: 'Đang ngoại tuyến — ứng dụng vẫn hoạt động với dữ liệu trên máy.' }),
                { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
            ))
        );
        return;
    }

    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request, { cache: 'no-cache' })
                .then((response) => {
                    if (response && response.ok) {
                        const copy = response.clone();
                        caches.open(CACHE).then((cache) => cache.put('/', copy));
                    }
                    return response;
                })
                .catch(async () => (await caches.match('/')) || (await caches.match('/offline.html')))
        );
        return;
    }

    // Keep the router in sync with the HTML even after an offline session.
    if (url.pathname.startsWith('/static/') && /\.(js|css)$/.test(url.pathname)) {
        event.respondWith((async () => {
            const cache = await caches.open(CACHE);
            try {
                const fresh = await fetch(request, { cache: 'no-cache' });
                if (!fresh.ok) return (await cache.match(request)) || fresh;
                await cache.put(request, fresh.clone()).catch(() => {});
                return fresh;
            } catch {
                return (await cache.match(request)) || Response.error();
            }
        })());
        return;
    }

    event.respondWith(
        caches.match(request).then((cached) => {
            const network = fetch(request).then((response) => {
                if (response && response.ok && (url.pathname.startsWith('/static/') || url.pathname === '/manifest.webmanifest')) {
                    const copy = response.clone();
                    caches.open(CACHE).then((cache) => cache.put(request, copy));
                }
                return response;
            }).catch(() => cached || caches.match('/offline.html'));
            return cached || network;
        })
    );
});
