/* Tạo tài khoản thử qua API và đăng nhập trên giao diện, dùng chung cho các bài thử trình duyệt. */
const crypto = require('node:crypto');

async function call(base, path, session, body) {
    const res = await fetch(`${base}/api/hub/${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Ued-Device': crypto.randomUUID(), ...(session ? { 'X-Hub-Session': session } : {}) }, body: body && JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw Error(`${path}: ${res.status} ${JSON.stringify(data)}`);
    return data;
}

/** Đăng nhập rồi đổi mật khẩu tạm, trả mã phiên. */
async function activate(base, login, password) {
    const got = await call(base, 'auth/login', '', { login, password });
    if (!got.account.mustChange) return { token: got.token, login, password };
    const next = `${password}-moi`;
    return { token: (await call(base, 'auth/password', got.token, { old: password, new: next })).token, login, password: next };
}

let admin;
const api = {
    call,
    admin: async (base) => {
        const first = process.env.ADMIN_PASSWORD;
        admin ||= await activate(base, 'quantri', first).catch(() => activate(base, 'quantri', `${first}-moi`));
        return admin.token;
    },
    adminLogin: () => admin,
    account: async (base, token, data) => {
        const { created } = await call(base, 'admin/accounts', token, { accounts: [{ login: `${data.role}${crypto.randomBytes(3).toString('hex')}`, ...data }] });
        return { ...await activate(base, created[0].login, created[0].password), id: created[0].id };
    },
};

async function signIn(page, role, login, password) {
    await page.click(`[data-role-pick="${role}"]`);
    await page.fill('#lgName', login);
    await page.fill('#lgPass', password);
    await page.click('#loginForm .btn-yellow');
}
module.exports = { api, signIn };
