/** Gắn mã ngẫu nhiên của máy vào lời gọi /api, để cả lớp dùng chung Wi-Fi không bị tính là một người.
 *  Mã không chứa thông tin sinh viên và chỉ dùng cho giới hạn số lần gọi. */
(() => {
    let id;
    try { id = localStorage.getItem('ued_device'); } catch { /* chế độ riêng tư */ }
    if (!/^[a-f0-9]{32}$/.test(id || '')) {
        id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
        try { localStorage.setItem('ued_device', id); } catch { /* dùng tạm cho lần mở này */ }
    }
    const call = window.fetch.bind(window);
    window.fetch = (input, init = {}) => {
        if (typeof input !== 'string' || !input.startsWith('/api/')) return call(input, init);
        const headers = new Headers(init.headers);
        headers.set('X-Ued-Device', id);
        return call(input, { ...init, headers });
    };
})();
