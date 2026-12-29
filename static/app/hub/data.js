/** Phần dùng chung của Student Hub: nội dung đóng gói sẵn, gọi máy chủ, in giấy A4. */
import { getAll, getCurrentSemester, getProfile } from '../db.js';
import { assessRisk } from './risk-engine.js';
import { getSession, saveSession } from './session.js';

const cache = {};
async function content(name) {
    if (!cache[name]) {
        cache[name] = fetch(`/static/data/${name}.json`).then((r) => {
            if (!r.ok) throw Error('Chưa tải được nội dung. Kiểm tra mạng rồi mở lại trang.');
            return r.json();
        }).catch((e) => { delete cache[name]; throw e; });
    }
    return cache[name];
}
export const loadProcedures = () => content('procedures');
export const loadFaq = () => content('faq');
export const loadGuide = () => content('guide');

/** Địa chỉ web công khai. App điện thoại chạy tệp trong máy nên phải biết địa chỉ này để tạo liên kết. */
export const webOrigin = () => window.UED_ORIGIN || location.origin;

export async function hubApi(path, { method = 'GET', body, key } = {}) {
    const headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    if (key) headers['X-Hub-Key'] = key;
    const session = getSession();
    if (session) headers['X-Hub-Session'] = session.token;
    let res;
    try {
        res = await fetch(`/api/hub/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60000) });
    } catch {
        throw Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
    }
    const data = await res.json().catch(() => null);
    if (res.status === 401 && session) saveSession(null);
    if (!res.ok || !data) throw Object.assign(Error(data?.error || (res.status === 429 ? 'Bạn thao tác quá nhanh. Chờ một phút rồi thử lại.' : 'Máy chủ đang lỗi, thử lại sau.')), { status: res.status, data });
    return data;
}

export async function loadRisk() {
    const [courses, profile, semester, timetables, exams, attendance] = await Promise.all([
        getAll('student_courses'), getProfile(), getCurrentSemester(), getAll('timetables'), getAll('examinations'), getAll('attendance_logs'),
    ]);
    return { ...assessRisk({ courses, profile: profile || {}, semester, timetables, exams, attendance }), profile, semester, courses, timetables, exams, attendance };
}

export const dateVn = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');

/** In một tờ A4. Trên app Android, WebView không có window.print nên gọi trình in của máy. */
export function printPaper(html, title) {
    document.querySelectorAll('.print-paper').forEach((n) => n.remove());
    const paper = document.createElement('article');
    paper.className = 'print-paper';
    paper.innerHTML = html;
    document.body.append(paper);
    if (window.UedNative?.print) {
        window.UedNative.print(title);
        return;
    }
    const old = document.title;
    document.title = title;
    window.addEventListener('afterprint', () => { paper.remove(); document.title = old; }, { once: true });
    window.print();
}

export async function shareLink(url, title) {
    if (navigator.share) {
        try { await navigator.share({ title, url }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
    }
    await navigator.clipboard.writeText(url);
    return 'copied';
}
