/** Đăng nhập cho ba vai trò, đổi mật khẩu, đăng xuất. */
import { esc, icon, renderIcons, toast } from '../ui.js';
import { hubApi } from './data.js';
import { getSession, homeOf, ROLE_NAMES, saveSession } from './session.js';

const ROLES = [
    ['student', 'graduation-cap', 'Sinh viên', 'Xem học vụ, lịch học, thủ tục, CV và AI.', 'Mã sinh viên'],
    ['lecturer', 'users', 'Giảng viên', 'Theo dõi lớp, tư vấn học tập, hỗ trợ sinh viên.', 'Tên đăng nhập'],
    ['school', 'landmark', 'Nhà trường', 'Quản trị dữ liệu, quy trình, báo cáo và xác thực.', 'Tên đăng nhập'],
];

export async function renderLogin(root, navigate, params = {}) {
    const session = getSession();
    if (session?.account.mustChange) return changePassword(root, navigate, true);
    if (session) return accountPage(root, navigate, session);
    let role = ROLES.some(([id]) => id === params.role) ? params.role : 'student';
    root.innerHTML = `<div class="login-wrap"><section class="login-art"><img src="/static/ued-logo.png" alt=""><h1>UED Student Hub</h1><p>Trường Đại học Sư phạm, Đại học Đà Nẵng</p></section>
        <section class="card login-card"><div class="login-roles" role="radiogroup" aria-label="Bạn là">${ROLES.map(([id, ic, name, text]) => `<button type="button" role="radio" data-role-pick="${id}">${icon(ic)}<span><strong>${name}</strong><small>${text}</small></span></button>`).join('')}</div>
        ${params.error ? `<div class="error-strip">${esc(params.error)}</div>` : ''}
        <form class="stack" id="loginForm"><div class="field"><label for="lgName" id="lgLabel"></label><input class="input" id="lgName" name="login" autocomplete="username" autocapitalize="none" required maxlength="60"></div>
            <div class="field"><label for="lgPass">Mật khẩu</label><input class="input" id="lgPass" name="password" type="password" autocomplete="current-password" required maxlength="200"></div><div id="lgErr" role="alert"></div>
            <button class="btn btn-yellow btn-lg">Đăng nhập</button><p class="small muted" style="margin:0;">Tài khoản do Nhà trường cấp riêng cho Student Hub. Không nhập mật khẩu QLHT ở đây.</p></form>
        <button class="btn btn-soft" id="guest">Dùng không cần tài khoản</button><button class="btn btn-ghost" id="help">Xem hướng dẫn</button></section></div>`;
    const pick = (id) => {
        role = id;
        root.querySelectorAll('[data-role-pick]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.rolePick === id)));
        root.querySelector('#lgLabel').textContent = ROLES.find(([r]) => r === id)[4];
        root.querySelector('#guest').hidden = id !== 'student';
    };
    root.querySelectorAll('[data-role-pick]').forEach((b) => { b.onclick = () => pick(b.dataset.rolePick); });
    pick(role);
    root.querySelector('#help').onclick = () => navigate('guide', role === 'student' ? {} : { role });
    root.querySelector('#guest').onclick = () => navigate('dashboard');
    root.querySelector('#loginForm').onsubmit = async (e) => {
        e.preventDefault();
        const button = e.target.querySelector('.btn-yellow');
        button.disabled = true;
        try {
            const body = Object.fromEntries(new FormData(e.target));
            let got;
            // Đông người đăng nhập cùng lúc thì máy chủ báo bận, tự thử lại trong khoảng hai phút rưỡi.
            for (let i = 0; !got; i += 1) {
                try { got = await hubApi('auth/login', { method: 'POST', body }); } catch (ex) {
                    if (ex.status !== 503 || i >= 30) throw ex;
                    root.querySelector('#lgErr').innerHTML = `<div class="warn-strip">${esc(ex.message)}</div>`;
                    await new Promise((ok) => { setTimeout(ok, 3000 + Math.random() * 4000); });
                }
            }
            saveSession(got);
            if (got.account.mustChange) navigate('login'); else navigate(homeOf());
        } catch (ex) {
            root.querySelector('#lgErr').innerHTML = `<div class="error-strip">${esc(ex.status === 429 ? 'Bạn nhập sai quá nhiều lần. Chờ 15 phút rồi thử lại.' : ex.message)}</div>`;
            button.disabled = false;
        }
    };
    renderIcons(root);
    return undefined;
}

function changePassword(root, navigate, first) {
    root.innerHTML = `<form class="card stack" style="max-width:460px;margin:24px auto;"><h1 style="font-size:20px;margin:0;">${first ? 'Đặt mật khẩu của riêng bạn' : 'Đổi mật khẩu'}</h1>
        ${first ? '<p class="muted" style="margin:0;">Mật khẩu tạm chỉ dùng cho lần đăng nhập này.</p>' : ''}
        <div class="field"><label for="old">${first ? 'Mật khẩu tạm' : 'Mật khẩu hiện tại'}</label><input class="input" id="old" name="old" type="password" autocomplete="current-password" required></div>
        <div class="field"><label for="new">Mật khẩu mới, ít nhất 10 ký tự</label><input class="input" id="new" name="new" type="password" autocomplete="new-password" minlength="10" required></div>
        <div class="field"><label for="again">Nhập lại mật khẩu mới</label><input class="input" id="again" name="again" type="password" autocomplete="new-password" required></div><div id="err" role="alert"></div>
        <button class="btn btn-primary">Lưu mật khẩu</button>${first ? '<button type="button" class="btn btn-outline" id="out">Đăng xuất</button>' : ''}</form>`;
    root.querySelector('#out')?.addEventListener('click', () => logout(navigate));
    root.querySelector('form').onsubmit = async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target));
        const fail = (text) => { root.querySelector('#err').innerHTML = `<div class="error-strip">${esc(text)}</div>`; };
        if (f.new !== f.again) { fail('Hai lần nhập mật khẩu mới chưa giống nhau.'); return; }
        try {
            saveSession(await hubApi('auth/password', { method: 'POST', body: { old: f.old, new: f.new } }));
            toast('Đã lưu mật khẩu mới.', 'success');
            navigate(homeOf());
        } catch (ex) { fail(ex.message); }
    };
}

export async function logout(navigate) {
    await hubApi('auth/logout', { method: 'POST', body: {} }).catch(() => {});
    saveSession(null);
    navigate('login');
}

function accountPage(root, navigate, session) {
    const a = session.account;
    root.innerHTML = `<section class="card stack" style="max-width:560px;margin:0 auto 16px;"><h1 style="font-size:20px;margin:0;">${esc(a.name)}</h1><dl class="fact-list"><div><dt>Vai trò</dt><dd>${ROLE_NAMES[a.role]}</dd></div><div><dt>Tên đăng nhập</dt><dd>${esc(a.login)}</dd></div>${a.classes ? `<div><dt>Lớp phụ trách</dt><dd>${esc(a.classes.join(', ') || 'Chưa phân lớp')}</dd></div>` : ''}</dl>
        <div class="row"><button class="btn btn-primary" id="home">Về trang chính</button><button class="btn btn-outline" id="pw">Đổi mật khẩu</button><button class="btn btn-danger" id="out">Đăng xuất</button></div></section>`;
    root.querySelector('#home').onclick = () => navigate(homeOf());
    root.querySelector('#pw').onclick = () => changePassword(root, navigate, false);
    root.querySelector('#out').onclick = () => logout(navigate);
}
