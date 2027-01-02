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
        // Bấm vào thông báo do máy tự kiểm tra lúc app đóng thì mở đúng chỗ.
        window.UedOpen = () => { const url = native.takeUrl(); if (url) location.hash = url; };
        window.UedOpen();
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
    plugin.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
        const { url, ref } = notification?.extra || {};
        if (ref && ['done', 'later'].includes(actionId)) { location.hash = `#inbox?act=${actionId}&ref=${encodeURIComponent(ref)}`; return; }
        if (typeof url === 'string' && url.includes('#')) location.hash = url.slice(url.indexOf('#'));
    });
    // Mỗi loại một kênh, để tắt tiếng hoặc tắt hẳn từng loại trong Cài đặt của điện thoại.
    const ready = Promise.all([
        ...[['hub-lich', 'Giờ học, giờ thi, hạn nộp', 4], ['hub-tomtat', 'Tóm tắt sáng và tối', 3], ['hub-tin', 'Thầy cô và Nhà trường', 4]]
            .map(([id, name, importance]) => plugin.createChannel({ id, name, importance, visibility: 0 })),
        plugin.registerActionTypes({ types: [{ id: 'viec', actions: [{ id: 'done', title: 'Đã xong' }, { id: 'later', title: 'Nhắc lại sau 1 giờ' }] }] }),
    ]).catch((e) => console.warn('[notify] kênh', e));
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
            await ready;
            await plugin.schedule({ notifications: [{ id: 1.5e9 + Math.floor(Math.random() * 5e8), isExactNotification: false, channelId: 'hub-tin', ...item }] });
        },
        /** Đặt lại toàn bộ lịch nhắc. Chỉ xóa lịch do hàm này đặt (id dưới 1000). */
        async replace(items) {
            const { notifications } = await plugin.getPending();
            const old = notifications.filter((n) => n.id < 1000).map(({ id }) => ({ id }));
            if (old.length) await plugin.cancel({ notifications: old });
            if (!items.length || (await plugin.checkPermissions()).display !== 'granted') return;
            // Đòi báo đúng phút khi chưa có quyền thì plugin tự mở trang Cài đặt, mà hàm này chạy mỗi lần dữ liệu đổi.
            const isExactNotification = await this.exact();
            await ready;
            await plugin.schedule({ notifications: items.slice(0, 200).map((it, i) => ({ id: i + 1, title: it.title, body: it.body, isExactNotification, channelId: it.kind === 'digest' ? 'hub-tomtat' : 'hub-lich', ...(it.body.includes('\n') ? { largeBody: it.body } : {}), ...(['task', 'snooze'].includes(it.kind) ? { actionTypeId: 'viec' } : {}), extra: { url: it.url, ref: it.ref || '' }, schedule: { at: new Date(it.at - it.lead), allowWhileIdle: true } })) });
        },
    };
})();
