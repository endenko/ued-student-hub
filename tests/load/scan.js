// Đo quét ảnh khi đông người: SCANS người cùng gửi một ảnh rồi chờ kết quả, như trang Quét ảnh.
// Chạy cùng lúc với hub.js để có người dùng bình thường ở nền. Chỉ chạy vào máy thử.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Counter } from 'k6/metrics';

const BASE = __ENV.BASE || 'http://127.0.0.1:8000';
const SCANS = Number(__ENV.SCANS || 30);
const WITHIN = Number(__ENV.WITHIN || 10); // gửi rải trong bấy nhiêu giây
const photo = open('../fixtures/scan/timetable1-photo.jpg', 'b');
const wait = new Trend('cho_ket_qua', true);
const read = new Trend('doc_mot_anh', true);
const rows = new Counter('dong_doc_duoc');
const RUN = Math.random().toString(36).slice(2, 10);

export const options = {
    insecureSkipTLSVerify: true,
    hosts: __ENV.HOST_IP ? { localhost: __ENV.HOST_IP } : {},
    summaryTrendStats: ['min', 'med', 'p(95)', 'max'],
    scenarios: { quet: { executor: 'per-vu-iterations', vus: SCANS, iterations: 1, maxDuration: '15m' } },
    thresholds: { checks: ['rate==1'] },
};

export default function () {
    const headers = { 'X-Ued-Device': `scan-${RUN}-${__VU}-${'0'.repeat(12)}` };
    sleep(Math.random() * WITHIN);
    const start = Date.now();
    let res = http.post(`${BASE}/api/ocr/jobs`, { file_anh: http.file(photo, 'a.jpg', 'image/jpeg'), mode: 'auto' }, { headers });
    if (!check(res, { 'nhận ảnh': (r) => r.status === 200 })) { console.log(res.status, String(res.body).slice(0, 200)); return; }
    let job = res.json();
    while (job.status === 'queued' || job.status === 'running') {
        sleep(job.ahead > 3 ? 3 : 1.2);
        res = http.get(`${BASE}/api/ocr/jobs/${job.id}`, { headers });
        if (res.status === 200) job = res.json();
        else check(res, { 'hỏi kết quả': () => false });
    }
    wait.add(Date.now() - start);
    read.add(job.duration_seconds * 1000);
    rows.add(job.result.rows.length);
    check(job, { 'đọc đủ dòng': (j) => j.status === 'done' && j.result.rows.length === 6 });
}
