/** Đồng bộ điện thoại và máy tính. Dữ liệu được mã hóa trên máy bằng mã riêng của sinh viên, máy chủ không có mã nên không đọc được. */
import { applySync, getAll, getById, deleteItem, KEY_PATHS, putItem } from '../db.js';
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { hubApi, webOrigin } from './data.js';
import { getSession, signedStudent } from './session.js';
import { merge, shared, SKIP } from './sync-core.js';

const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // bỏ 0, O, 1, I vì dễ gõ nhầm
const MAX = 1400000;
const clean = (code) => String(code || '').toUpperCase().replace(/O/g, '0').replace(/[^0-9A-Z]/g, '');
const pretty = (code) => clean(code).match(/.{1,4}/g)?.join('-') || '';
const newCode = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => LETTERS[b % 32]).join('');
const config = () => getById('app_settings', 'sync');
const account = () => (signedStudent().studentId ? getSession().account.id : '');
const busyPage = () => document.getElementById('activeModal') || document.activeElement?.matches?.('input, textarea, select');

const keyCache = new Map();
/** Trả khóa và dấu nhận ra mã. Dấu không suy ngược ra khóa được. */
function unlock(code, id) {
    const name = `${code}|${id}`;
    if (!keyCache.has(name)) {
        keyCache.set(name, (async () => {
            const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
            const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(`student-hub|${id}`), iterations: 210000 }, raw, 384));
            return { key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']), tag: [...bits.slice(32)].map((b) => b.toString(16).padStart(2, '0')).join('') };
        })());
    }
    return keyCache.get(name);
}

const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const toB64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function seal(state, key) {
    const plain = new TextEncoder().encode(JSON.stringify(state));
    const zip = typeof CompressionStream === 'function';
    const body = zip ? await pipe(plain, new CompressionStream('gzip')) : plain;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, body));
    const out = new Uint8Array(13 + sealed.length);
    out[0] = zip ? 1 : 0;
    out.set(iv, 1);
    out.set(sealed, 13);
    return toB64(out);
}

async function open(data, key) {
    const all = fromB64(data);
    const body = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(1, 13) }, key, all.slice(13)));
    return JSON.parse(new TextDecoder().decode(all[0] ? await pipe(body, new DecompressionStream('gzip')) : body));
}

const fail = (message, kind) => Object.assign(Error(message), { kind });

async function round(cfg, join) {
    const { key, tag } = await unlock(cfg.code, cfg.accountId);
    for (let tries = 0; tries < 5; tries += 1) {
        const got = await hubApi(`sync?rev=${join ? '' : cfg.rev || ''}`);
        if (cfg.rev && !got.rev) throw fail('Bản đồng bộ trên tài khoản đã bị tắt từ máy khác.', 'gone');
        if (got.tag && got.tag !== tag) throw fail(join ? 'Mã không đúng. Xem lại mã trên máy đang đồng bộ.' : 'Mã đồng bộ đã được đổi ở máy khác. Hãy nhập mã mới.', 'code');
        const local = Object.fromEntries(await Promise.all(Object.keys(KEY_PATHS).filter((s) => !SKIP.has(s)).map(async (s) => [s, await getAll(s)])));
        // Máy chủ báo không đổi thì bản đã đồng bộ lần trước chính là bản đang có ở đó.
        if (!got.data && got.rev) {
            const probe = merge({ local, base: cfg.base, remote: { rows: {}, gone: {} }, keys: KEY_PATHS });
            const now = probe.stamps;
            const quiet = Object.keys(now).length === Object.keys(cfg.base).length && Object.entries(now).every(([k, v]) => cfg.base[k] === v);
            if (quiet) return { got: got.rev, changed: 0, updatedAt: got.updatedAt };
            Object.assign(got, await hubApi('sync'));
            if (!got.data) continue;
        }
        const remote = got.rev ? await open(got.data, key) : null;
        const result = merge({ local, base: join ? {} : cfg.base, remote, keys: KEY_PATHS, join });
        let rev = got.rev;
        if (result.push) {
            const data = await seal(result.state, key);
            if (data.length > MAX) throw fail('Dữ liệu quá lớn để đồng bộ. Hãy lưu tệp dự phòng.', 'size');
            try { rev = (await hubApi('sync', { method: 'POST', body: { rev, tag, data } })).rev; } catch (e) { if (e.status === 409) continue; throw e; }
        }
        const changed = await applySync(result.put, result.drop);
        await putItem('app_settings', { ...cfg, rev, base: result.stamps, at: Date.now(), error: '' }, true);
        return { got: rev, changed };
    }
    throw fail('Máy khác đang ghi liên tục. Lát nữa app thử lại.', 'busy');
}

let running = null;
/** Mỗi lúc chỉ một lượt, kể cả khi mở nhiều thẻ. Trả { changed } hoặc null khi chưa bật. */
export function syncNow() {
    running ||= (async () => {
        const go = async () => {
            const cfg = await config();
            if (!cfg || cfg.accountId !== account() || !navigator.onLine) return null;
            if ((await getById('app_settings', 'main'))?.demo) return null;
            try { return await round(cfg, false); } catch (e) {
                await putItem('app_settings', { ...cfg, error: e.message, stuck: ['gone', 'code'].includes(e.kind) }, true);
                throw e;
            }
        };
        return navigator.locks ? navigator.locks.request('hub-sync', go) : go();
    })().finally(() => { running = null; window.dispatchEvent(new Event('hub:sync')); });
    return running;
}

/** Tự chạy khi mở app, khi dữ liệu đổi, khi quay lại app và trước khi ẩn app. */
export function startSync(refresh) {
    let timer = null, last = 0, dirty = false;
    const run = async () => {
        clearTimeout(timer);
        timer = null;
        const cfg = await config();
        if (!cfg || cfg.stuck) return;
        last = Date.now();
        dirty = false;
        const r = await syncNow().catch((e) => { console.warn('[sync]', e.message); return null; });
        if (!r?.changed || document.hidden) return;
        if (busyPage()) toast('Đã nhận dữ liệu mới từ máy khác. Mở lại trang để xem.', 'info', 5000); else refresh();
    };
    window.addEventListener('uedcalc:data-changed', (e) => { if (e.detail?.action === 'sync') return; dirty = true; clearTimeout(timer); timer = setTimeout(run, 8000); });
    document.addEventListener('visibilitychange', () => { if (document.hidden ? dirty : Date.now() - last > 30000) run(); });
    window.addEventListener('online', run);
    window.addEventListener('hub:session', () => setTimeout(run, 1500));
    setInterval(() => { if (!document.hidden) run(); }, 5 * 60000);
    setTimeout(run, 2000);
}

const ago = (at) => { const m = Math.round((Date.now() - at) / 60000); return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.round(m / 60)} giờ trước` : `${Math.round(m / 1440)} ngày trước`; };

export async function syncCard() {
    const cfg = await config();
    const on = cfg && cfg.accountId === account();
    return `<section class="card stack" id="syncCard"><div class="card-title" style="margin-bottom:0;"><span>Đồng bộ điện thoại và máy tính</span>${on ? `<span class="badge badge-${cfg.error ? 'orange' : 'green'}">${cfg.error ? 'Chưa đồng bộ được' : 'Đang bật'}</span>` : ''}</div>
        ${on ? `<p class="small" style="margin:0;">${cfg.error ? esc(cfg.error) : `Cập nhật ${ago(cfg.at)}. Sửa ở máy này, máy kia tự có.`}</p>
            <div class="row" style="flex-wrap:wrap;"><button class="btn btn-primary btn-sm" data-sync="now">${icon('refresh-cw')} Đồng bộ ngay</button>${cfg.stuck ? '<button class="btn btn-soft btn-sm" data-sync="again">Thiết lập lại</button>' : `<button class="btn btn-soft btn-sm" data-sync="code">${icon('qr-code')} Thêm máy khác</button>`}<button class="btn btn-outline btn-sm" data-sync="off">Tắt</button></div>`
        : cfg ? '<p class="small" style="margin:0;">Máy này đang đồng bộ với tài khoản khác. Đăng nhập lại tài khoản đó để tiếp tục, hoặc tắt để dùng tài khoản hiện tại.</p><div><button class="btn btn-outline btn-sm" data-sync="forget">Tắt trên máy này</button></div>'
        : `<p class="small" style="margin:0;">Nhập điểm, lịch trên máy tính rồi mở điện thoại là thấy. Dữ liệu được mã hóa trên máy bạn, máy chủ không đọc được.</p>
            <div><button class="btn btn-primary btn-sm" data-sync="${account() ? 'on' : 'login'}">${account() ? 'Bật đồng bộ' : 'Đăng nhập để bật'}</button></div>`}</section>`;
}

function showCode(code) {
    const link = `${webOrigin()}/#settings?sync=${code}`;
    openModal({
        title: 'Thêm máy khác',
        html: `<div class="stack" style="text-align:center;"><p class="small" style="margin:0;text-align:left;">Trên máy kia, đăng nhập đúng tài khoản này, vào <strong>Cá nhân</strong>, bấm <strong>Bật đồng bộ</strong> rồi nhập mã:</p>
            <strong class="sync-code tabular">${pretty(code)}</strong><img id="syQr" class="fr-qr" alt="Mã QR để thêm máy"><p class="small muted" style="margin:0;">Dùng bản web thì quét mã QR này cũng được.</p>
            <div class="warn-strip" style="text-align:left;">${icon('shield-alert')}<span>Ghi mã này vào sổ. Mất hết máy mà không có mã thì không ai mở lại được dữ liệu. Không gửi mã cho người khác.</span></div>
            <button class="btn btn-soft" id="syCopy">${icon('copy')} Chép mã</button></div>`,
        onMount(m) {
            const q = window.qrcode(0, 'M');
            q.addData(link);
            q.make();
            m.querySelector('#syQr').src = q.createDataURL(5, 16);
            m.querySelector('#syCopy').onclick = () => navigator.clipboard.writeText(pretty(code)).then(() => toast('Đã chép mã.', 'success'), () => toast('Máy không cho chép. Bạn ghi tay giúp nhé.', 'warning'));
            renderIcons(m);
        },
    });
}

/** Bật: tài khoản chưa có bản nào thì tạo mã mới, có rồi thì hỏi mã. */
async function turnOn(redraw, given = '') {
    if (!window.isSecureContext || !crypto?.subtle) { toast('Trình duyệt này không mã hóa được. Mở trang bằng https hoặc dùng app.', 'warning', 6000); return; }
    if ((await getById('app_settings', 'main'))?.demo) { toast('Bạn đang xem dữ liệu mẫu. Xóa mẫu trước rồi bật đồng bộ.', 'warning', 5000); return; }
    const id = account();
    const profile = await getById('student_profile', 'default');
    const mine = signedStudent().studentId;
    if (profile?.studentId && profile.studentId.toUpperCase() !== mine.toUpperCase() && !await confirmDialog('Hai mã sinh viên khác nhau', `Hồ sơ trên máy này là ${profile.studentId}, còn tài khoản là ${mine}. Dữ liệu trên máy sẽ vào tài khoản ${mine}.`, 'Vẫn bật')) return;
    let head;
    try { head = await hubApi('sync?head=1'); } catch (e) { toast(e.message, 'error', 5000); return; }
    if (!head.rev) {
        const cfg = { settingId: 'sync', accountId: id, code: newCode(), rev: 0, base: {} };
        try { await round(cfg, false); } catch (e) { toast(e.message, 'error', 5000); return; }
        redraw();
        showCode(cfg.code);
        return;
    }
    const counts = await Promise.all(['student_courses', 'timetables', 'examinations', 'reminders', 'activities', 'expenses', 'course_notes'].map(getAll));
    const have = counts.reduce((n, l) => n + l.length, 0);
    openModal({
        title: 'Nhập mã đồng bộ',
        html: `<form id="syForm" class="stack"><p class="small" style="margin:0;">Tài khoản này đã bật đồng bộ ở máy khác. Trên máy đó, vào Cá nhân, bấm Thêm máy khác để xem mã.</p>
            <input class="input sync-input tabular" name="code" aria-label="Mã đồng bộ" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" placeholder="XXXX-XXXX-XXXX-XXXX" value="${esc(pretty(given))}" required>
            ${have ? `<fieldset class="ev-pick" style="display:grid;gap:8px;"><legend>Máy này đang có ${have} mục</legend><label><input type="radio" name="how" value="both" checked> Gộp vào, môn trùng chỉ giữ một</label><label><input type="radio" name="how" value="cloud"> Bỏ dữ liệu trên máy này, lấy từ tài khoản</label></fieldset>` : ''}
            <button class="btn btn-primary">Bật đồng bộ</button></form><button class="btn btn-outline btn-sm" id="syLost" style="margin-top:10px;">Tôi không còn mã</button>`,
        onMount(m) {
            const f = m.querySelector('#syForm');
            f.onsubmit = async (e) => {
                e.preventDefault();
                const code = clean(f.code.value);
                if (code.length !== 16) { toast('Mã có 16 chữ và số.', 'warning'); return; }
                const btn = f.querySelector('.btn-primary');
                btn.disabled = true;
                try {
                    const { tag } = await unlock(code, id);
                    if (tag !== head.tag) throw Error('Mã không đúng. Xem lại mã trên máy đang đồng bộ.');
                    if (f.how?.value === 'cloud') for (const s of Object.keys(KEY_PATHS)) for (const r of await getAll(s)) if (shared(s, r[KEY_PATHS[s]])) await deleteItem(s, r[KEY_PATHS[s]], true);
                    await round({ settingId: 'sync', accountId: id, code, rev: 0, base: {} }, true);
                    closeModal();
                    toast('Đã bật đồng bộ. Hai máy từ giờ dùng chung dữ liệu.', 'success', 5000);
                    redraw();
                } catch (ex) { toast(ex.message, 'error', 5000); btn.disabled = false; }
            };
            m.querySelector('#syLost').onclick = async () => {
                if (!await confirmDialog('Tạo mã mới từ máy này?', 'Bản đang có trên tài khoản bị xóa hẳn vì không ai mở được nếu thiếu mã. Dữ liệu trên máy này thành bản mới. Các máy khác phải nhập mã mới.', 'Xóa và tạo mới', true)) return;
                try { await hubApi('sync', { method: 'DELETE' }); await turnOn(redraw); } catch (e) { toast(e.message, 'error', 5000); }
            };
        },
    });
}

export function wireSync(root, navigate, redraw, given = '') {
    const act = {
        on: () => turnOn(redraw, given),
        login: () => navigate('login', { role: 'student' }),
        now: async (b) => { b.disabled = true; try { const r = await syncNow(); toast(r ? 'Hai máy đã giống nhau.' : 'Chưa đồng bộ được. Kiểm tra mạng rồi thử lại.', r ? 'success' : 'warning'); } catch (e) { toast(e.message, 'error', 5000); } redraw(); },
        code: async () => showCode((await config()).code),
        again: async () => { await deleteItem('app_settings', 'sync', true); await turnOn(redraw); redraw(); },
        forget: async () => { await deleteItem('app_settings', 'sync', true); redraw(); },
        off: async () => {
            openModal({
                title: 'Tắt đồng bộ', html: `<div class="stack"><p class="small" style="margin:0;">Dữ liệu trên máy này vẫn còn nguyên.</p><button class="btn btn-soft" data-off="here">Chỉ tắt trên máy này</button><button class="btn btn-danger" data-off="all">Tắt hẳn và xóa bản trên tài khoản</button></div>`,
                onMount(m) {
                    m.querySelectorAll('[data-off]').forEach((b) => { b.onclick = async () => {
                        try { if (b.dataset.off === 'all') await hubApi('sync', { method: 'DELETE' }); } catch (e) { toast(e.message, 'error', 5000); return; }
                        await deleteItem('app_settings', 'sync', true);
                        closeModal();
                        toast('Đã tắt đồng bộ.', 'info');
                        redraw();
                    }; });
                },
            });
        },
    };
    root.querySelectorAll('[data-sync]').forEach((b) => { b.onclick = () => act[b.dataset.sync](b); });
    if (given) root.querySelector('[data-sync=on], [data-sync=login]')?.click();
}
