/** App điện thoại mang giao diện trong máy nên phải tự hỏi máy chủ xem đã có bản mới chưa.
 *  Bản web mở ngay từ bản lưu trên máy, bản mới tải ở nền rồi báo qua watchWebUpdate. */
import { icon, renderIcons } from '../ui.js';
import { APK_URL, VERSION } from '../version.js';

const number = (v) => Number(/^kt(\d+)$/.exec(v || '')?.[1] || 0);
const LATER = 'hub_update_later';

export async function checkUpdate() {
    if (!window.UED_ORIGIN || document.querySelector('.update-strip')) return;
    const latest = await fetch('/api/hub/status', { signal: AbortSignal.timeout(15000) }).then((r) => r.json()).then((d) => d.app).catch(() => '');
    if (number(latest) <= number(VERSION) || localStorage.getItem(LATER) === latest) return;
    const strip = document.createElement('div');
    strip.className = 'update-strip';
    strip.setAttribute('role', 'status');
    strip.innerHTML = `${icon('download')}<span><strong>Có bản mới của ứng dụng.</strong> Cài đè lên, dữ liệu vẫn còn.</span><span class="row"><a class="btn btn-sm btn-primary" href="${APK_URL}" target="_blank" rel="noopener">Tải về</a><button class="btn btn-sm btn-ghost">Để sau</button></span>`;
    strip.querySelector('button').onclick = () => { localStorage.setItem(LATER, latest); strip.remove(); };
    document.querySelector('.topbar').after(strip);
    renderIcons(strip);
}

/** Bản mới đã nằm sẵn trên máy: vừa mở app và chưa chạm gì thì đổi luôn, đang dùng dở thì để người dùng tự bấm. */
export function watchWebUpdate() {
    let touched = false;
    for (const type of ['pointerdown', 'keydown', 'input']) window.addEventListener(type, () => { touched = true; }, { once: true, capture: true });
    navigator.serviceWorker.addEventListener('message', ({ data }) => {
        if (data?.type !== 'version' || data.version === VERSION || document.querySelector('.update-strip')) return;
        const tried = sessionStorage.getItem('web_update') === data.version;
        sessionStorage.setItem('web_update', data.version);
        if (!touched && !tried && performance.now() < 20000) { location.reload(); return; }
        const strip = document.createElement('div');
        strip.className = 'update-strip';
        strip.setAttribute('role', 'status');
        strip.innerHTML = `${icon('sparkles')}<span><strong>Đã có bản mới.</strong> Tải lại trang để dùng, dữ liệu vẫn còn.</span><span class="row"><button class="btn btn-sm btn-primary">Tải lại</button></span>`;
        strip.querySelector('button').onclick = () => location.reload();
        document.querySelector('.topbar').after(strip);
    });
}
