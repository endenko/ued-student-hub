/** Phiên đăng nhập. Sinh viên nhớ lâu trên máy mình; giảng viên nhớ lâu trong app điện thoại; còn lại chỉ nhớ tới khi đóng tab vì hay dùng máy chung. */
const KEY = 'hub_session';

export const ROLE_NAMES = { student: 'Sinh viên', lecturer: 'Giảng viên', staff: 'Chuyên viên', admin: 'Quản trị Nhà trường' };

export function getSession() {
    try { return JSON.parse(sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || 'null'); } catch { return null; }
}

export function saveSession(session) {
    sessionStorage.removeItem(KEY);
    localStorage.removeItem(KEY);
    if (session) (session.account.role === 'student' || (session.account.role === 'lecturer' && window.UED_ORIGIN) ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(session));
    applyRole();
    window.dispatchEvent(new CustomEvent('hub:session'));
}

/** Họ tên và mã sinh viên của tài khoản đang đăng nhập, rỗng khi chưa đăng nhập. Máy chủ luôn dùng hai giá trị này. */
export const signedStudent = () => { const a = getSession()?.account; return a?.role === 'student' ? { name: a.name, studentId: a.studentId } : {}; };

/** Nhóm giao diện: sinh viên (kể cả chưa đăng nhập), giảng viên, nhà trường. */
export function portalOf(session = getSession()) {
    const role = session?.account.role;
    return role === 'lecturer' ? 'lecturer' : ['staff', 'admin'].includes(role) ? 'school' : 'student';
}

export const homeOf = (session = getSession()) => ({ lecturer: 'advisor', school: 'school', student: 'dashboard' })[portalOf(session)];

export function applyRole() {
    const s = getSession();
    document.body.dataset.portal = portalOf(s);
    document.body.dataset.role = s?.account.role || 'guest';
    document.querySelectorAll('[data-account]').forEach((el) => {
        el.textContent = s ? s.account.name : 'Đăng nhập';
    });
    document.querySelectorAll('[data-account-role]').forEach((el) => { el.textContent = s ? ROLE_NAMES[s.account.role] : ''; });
    document.querySelectorAll('[data-account-initials]').forEach((el) => { el.textContent = initials(s?.account.name); });
}

export const initials = (name = '') => name.trim().split(/\s+/).slice(-2).map((w) => w[0] || '').join('').toUpperCase() || 'SV';
