// 1000 sinh viên đăng nhập trong cùng một lúc từ một địa chỉ IP rồi mở trang chính.
// Chỉ chạy vào máy thử trống: kịch bản tạo 1000 tài khoản giả. Cần HUB_ADMIN_LOGIN=quantri và ADMIN_PASSWORD.
import http from 'k6/http';
import { check, fail, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const BASE = __ENV.BASE || 'http://127.0.0.1:8000';
const USERS = Number(__ENV.USERS || 1000);
const login = new Trend('dang_nhap', true);
const home = new Trend('trang_chinh', true);
export const options = {
    insecureSkipTLSVerify: true, setupTimeout: '170s',
    hosts: __ENV.HOST_IP ? { localhost: __ENV.HOST_IP } : {},
    summaryTrendStats: ['med', 'p(95)', 'max'],
    scenarios: { dang_nhap: { executor: 'per-vu-iterations', vus: USERS, iterations: 1, maxDuration: '90s' } },
    thresholds: { checks: ['rate>0.99'], dang_nhap: ['p(95)<30000'] },
};
const call = (path, body, token, device) => ['POST', `${BASE}/api/hub/${path}`, JSON.stringify(body), { timeout: '80s', headers: { 'Content-Type': 'application/json', 'X-Ued-Device': device, ...(token ? { 'X-Hub-Session': token } : {}) } }];
const send = (...a) => http.request(...call(...a));

export function setup() {
    const first = __ENV.ADMIN_PASSWORD;
    let token;
    const got = send('auth/login', { login: 'quantri', password: first }, '', 'may-quan-tri-000001');
    if (got.status === 200) token = send('auth/password', { old: first, new: `${first}-moi` }, got.json('token'), 'may-quan-tri-000001').json('token');
    else token = send('auth/login', { login: 'quantri', password: `${first}-moi` }, '', 'may-quan-tri-000001').json('token');
    if (!token) fail('Không đăng nhập được quản trị');
    const run = Date.now().toString(36);
    const ids = Array.from({ length: USERS }, (_, i) => `${run}${i}`);
    const parts = (n) => Array.from({ length: Math.ceil(USERS / n) }, (_, i) => ids.slice(i * n, i * n + n));
    parts(500).forEach((p) => check(send('admin/students', { students: p.map((id) => ({ studentId: id, name: 'SV thử', className: 'THU', faculty: 'Thử', cohort: 'K2024', level: 'ok', cpa: 3, credits: 60, debt: 0, reasons: [] })) }, token, 'may-quan-tri-000001'), { 'nhập được dữ liệu': (r) => r.status === 200 }));
    const batches = parts(40).map((p, i) => call('admin/accounts', { accounts: p.map((id) => ({ role: 'student', login: id, studentId: id, name: 'SV thử' })) }, token, `may-quan-tri-1${String(i).padStart(5, '0')}`));
    const made = [0, 1, 2, 3, 4, 5, 6].map((n) => http.batch(batches.slice(n * 4, n * 4 + 4))).flat();
    return made.map((r) => r.json('created').map((a) => [a.login, a.password])).flat();
}

export default function (accounts) {
    const [name, password] = accounts[__VU - 1];
    const device = `may-dang-nhap-${name}`;
    const start = Date.now();
    let r = send('auth/login', { login: name, password }, '', device);
    for (let i = 0; r.status === 503 && i < 40; i += 1) { sleep(1 + Math.random() * 2.5); r = send('auth/login', { login: name, password }, '', device); }
    login.add(Date.now() - start);
    if (!check(r, { 'đăng nhập được': (x) => x.status === 200 })) return;
    const headers = { 'X-Hub-Session': r.json('token'), 'X-Ued-Device': device };
    http.batch(['auth/me', 'notices', 'procedures'].map((p) => ['GET', `${BASE}/api/hub/${p}`, null, { headers }])).forEach((x) => { home.add(x.timings.duration); check(x, { 'mở được trang chính': (y) => y.status === 200 }); });
}
