/** Chạy trước mã của web app, chỉ có trong bản đóng gói điện thoại. */
(() => {
    const { UED_ORIGIN: origin, UedNative: native } = window;
    const webFetch = window.fetch.bind(window);
    window.fetch = (input, init) => webFetch(typeof input === 'string' && input.startsWith('/api/') ? origin + input : input, init);

    // Tệp đã nằm trong app nên không cần service worker; nhắc nhở dùng thông báo của máy.
    try { Object.defineProperty(Navigator.prototype, 'serviceWorker', { get: () => undefined, configurable: true }); } catch { /* WebView cũ */ }

    if (native) {
        // WebView Android bỏ qua <a download> với blob: và data:, nên lưu qua mã của máy.
        const click = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function save() {
            if (!this.hasAttribute('download') || !/^(blob|data):/.test(this.href)) { click.call(this); return; }
            const name = this.download || 'student-hub';
            webFetch(this.href).then((r) => r.blob()).then((blob) => new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(native.saveFile(name, blob.type, String(reader.result).split(',')[1] || ''));
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            })).catch((e) => console.error('[native] save', e));
        };
        navigator.share = async ({ title = '', text = '', url = '' }) => { native.share(title, [text, url].filter(Boolean).join('\n')); };
    }

    // Nút quay lại của điện thoại hỏi ở đây trước: đang mở hộp thoại thì chỉ đóng hộp thoại.
    window.UedBack = () => {
        if (!document.querySelector('#activeModal')) return false;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        return true;
    };

    const plugin = window.capacitorLocalNotifications?.LocalNotifications;
    if (!plugin || !window.Capacitor?.isNativePlatform?.()) return;
    plugin.addListener('localNotificationActionPerformed', ({ notification }) => {
        const url = notification?.extra?.url;
        if (typeof url === 'string' && url.includes('#')) location.hash = url.slice(url.indexOf('#'));
    });
    window.UedNotify = {
        async allow() {
            const now = await plugin.checkPermissions();
            return (now.display === 'granted' ? now : await plugin.requestPermissions()).display === 'granted';
        },
        /** Từ Android 14 quyền "Chuông báo và lời nhắc" mặc định tắt; thiếu nó thì lời nhắc có thể đến trễ. */
        async exact() { return (await plugin.checkExactNotificationSetting()).exact_alarm === 'granted'; },
        async askExact() { return (await plugin.changeExactNotificationSetting()).exact_alarm === 'granted'; },
        async show(item) {
            if ((await plugin.checkPermissions()).display !== 'granted') return;
            await plugin.schedule({ notifications: [{ id: 1.5e9 + Math.floor(Math.random() * 5e8), isExactNotification: false, ...item }] });
        },
        /** Đặt lại toàn bộ lịch nhắc. Chỉ xóa lịch do hàm này đặt (id dưới 1000). */
        async replace(items) {
            const { notifications } = await plugin.getPending();
            const old = notifications.filter((n) => n.id < 1000).map(({ id }) => ({ id }));
            if (old.length) await plugin.cancel({ notifications: old });
            if (!items.length || (await plugin.checkPermissions()).display !== 'granted') return;
            // Đòi báo đúng phút khi chưa có quyền thì plugin tự mở trang Cài đặt, mà hàm này chạy mỗi lần dữ liệu đổi.
            const isExactNotification = await this.exact();
            await plugin.schedule({ notifications: items.slice(0, 200).map((it, i) => ({ id: i + 1, title: it.title, body: it.body, isExactNotification, extra: { url: it.url }, schedule: { at: new Date(it.at - it.lead), allowWhileIdle: true } })) });
        },
    };
})();
