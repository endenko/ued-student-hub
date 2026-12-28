// Đo tải: nhiều sinh viên mở app cùng lúc, tất cả đi chung MỘT địa chỉ IP như Wi-Fi của Trường.
// Chạy: docker run --rm --network host -v $PWD/tests/load:/t grafana/k6 run -e BASE=https://localhost -e USERS=1000 /t/hub.js
// Chỉ chạy vào máy thử: kịch bản tạo phiếu rèn luyện và câu hỏi giả.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE = __ENV.BASE || 'http://127.0.0.1:8000';
const USERS = Number(__ENV.USERS || 1000);
const HOLD = __ENV.HOLD || '40s';
const blocked = new Rate('bi_chan_429');
const reads = new Trend('doc_du_lieu', true);
const writes = new Trend('gui_du_lieu', true);
const opens = new Trend('mo_app', true);

export const options = {
    insecureSkipTLSVerify: true,
    hosts: __ENV.HOST_IP ? { localhost: __ENV.HOST_IP } : {},
    summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
    scenarios: { sinh_vien: { executor: 'ramping-vus', startVUs: 0, stages: [{ duration: '15s', target: USERS }, { duration: HOLD, target: USERS }], gracefulRampDown: '5s', gracefulStop: '10s' } },
    thresholds: { http_req_failed: ['rate<0.01'], bi_chan_429: ['rate<0.001'], doc_du_lieu: ['p(95)<1000'], gui_du_lieu: ['p(95)<1500'] },
};

const FILES = ['css/ued-calculate.css', 'app/main.js', 'app/db.js', 'app/ui.js', 'app/calc-engine.js', 'app/theme.js', 'app/views/dashboard.js', 'app/views/grades.js',
    'app/hub/data.js', 'app/hub/risk-engine.js', 'app/hub/targets.js', 'app/hub/conduct.js', 'data/procedures.json', 'data/faq.json', 'vendor/lucide.min.js', 'ued-logo.png'];
const CAPS = [[4, 2, 2, 6, 2, 4], [6, 4, 10, 5], [10, 6, 2, 2], [4, 10, 5, 4, 2], [3, 2, 3, 2]];
const scores = Object.fromEntries(CAPS.flatMap((g, i) => g.map((cap, j) => [`p${i}_${j}`, cap - 1])));
const WORDS = ['giai tich', 'tam ly', 'tieng anh', 'lap trinh', 'triet hoc', 'giao duc', 'vat ly', 'hoa hoc', 'xac suat', 'co so du lieu'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const RUN = Math.random().toString(36).slice(2, 10);
let opened = false;
let sent = 0; // không sinh viên nào gửi quá 4 câu hỏi hay phiếu trong một phút

export default function () {
    const device = `may-thu-${RUN}-${String(__VU).padStart(8, '0')}`;
    const headers = { 'X-Ued-Device': device, 'Content-Type': 'application/json', 'Accept-Encoding': 'gzip' };
    const seen = (r, trend) => { trend.add(r.timings.duration); blocked.add(r.status === 429); check(r, { 'trả lời đúng': (x) => x.status >= 200 && x.status < 300 }); return r; };
    if (!opened) {
        opened = true;
        const t = Date.now();
        http.batch(['/', ...FILES.map((f) => `/static/${f}`), '/api/hub/status', '/api/news'].map((p) => ['GET', BASE + p, null, { headers, tags: { name: p } }]))
            .forEach((r) => { blocked.add(r.status === 429); check(r, { 'mở được app': (x) => x.status === 200 }); });
        opens.add(Date.now() - t);
    }
    sleep(1 + Math.random() * 4);
    const dice = Math.random() * (sent < 4 ? 1 : 0.65);
    if (dice >= 0.65) sent += 1;
    if (dice < 0.35) seen(http.get(`${BASE}/api/lookup?q=${encodeURIComponent(pick(WORDS))}`, { headers, tags: { name: 'lookup' } }), reads);
    else if (dice < 0.55) seen(http.get(`${BASE}/api/academic/courses?q=${encodeURIComponent(pick(WORDS))}`, { headers, tags: { name: 'courses' } }), reads);
    else if (dice < 0.65) seen(http.get(`${BASE}/api/news`, { headers, tags: { name: 'news' } }), reads);
    else if (dice < 0.85) {
        const body = JSON.stringify({ rubric: 'b01', name: 'Sinh viên thử tải', studentId: `9${__VU}`, className: 'THU', term: 'Học kỳ 1 2026-2027', scores });
        const made = seen(http.post(`${BASE}/api/hub/drl`, body, { headers, tags: { name: 'gửi phiếu' } }), writes);
        if (made.status === 201) {
            const doc = made.json();
            seen(http.get(`${BASE}/api/hub/drl/${doc.id}`, { headers: { ...headers, 'X-Hub-Key': doc.ownerKey }, tags: { name: 'xem phiếu' } }), reads);
        }
    } else seen(http.post(`${BASE}/api/hub/tickets`, JSON.stringify({ office: 'dao-tao', question: 'Câu hỏi thử tải của máy đo', anonymous: true }), { headers, tags: { name: 'gửi câu hỏi' } }), writes);
}
