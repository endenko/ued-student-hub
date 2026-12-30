/** Phần cài đặt thông báo ở trang Cá nhân: loại tin, tóm tắt sáng tối, giờ yên tĩnh, gửi thử. */
import { getSettings, putItem } from '../db.js';
import { icon, toast } from '../ui.js';
import { KINDS, notifyPrefs } from './notify-plan.js';
import { allowExact, setReminders } from './start.js';

const LEADS = [['15m', '15 phút'], ['30m', '30 phút'], ['1h', '1 giờ']];
const check = (key, on, text) => `<label class="nt-check"><input type="checkbox" data-np="${key}" ${on ? 'checked' : ''}><span>${text}</span></label>`;

export function notifySettings(settings) {
    const p = notifyPrefs(settings);
    return `<section class="card stack" id="notify">
        <div class="row-between"><div><div class="fw-700">Thông báo</div><div class="xs muted">Nhắc giờ học, giờ thi, hạn nộp và tin của thầy cô</div></div>
            <button class="btn ${p.enabled ? 'btn-success' : 'btn-soft'} btn-sm" id="btnToggleNotif">${p.enabled ? 'Đang bật' : 'Bật thông báo'}</button></div>
        <div class="row-between" style="flex-wrap:wrap;gap:8px;" id="exactRow" hidden><span class="xs muted fw-700">Lời nhắc có thể đến trễ vì máy chưa cho phép báo đúng giờ.</span><button type="button" class="btn btn-soft btn-sm" id="btnExact">Cho phép</button></div>
        <fieldset class="nt-set"><legend>Báo những loại nào</legend>${KINDS.map(([k, label]) => check(`kind:${k}`, !p.off.includes(k), label)).join('')}</fieldset>
        <div class="row-between" style="flex-wrap:wrap;gap:8px;"><span class="small">Báo trước giờ vào lớp</span><div class="row" style="gap:6px;">${LEADS.map(([v, label]) => `<button type="button" class="chip ${p.classLeads.includes(v) ? 'active' : ''}" aria-pressed="${p.classLeads.includes(v)}" data-class-lead="${v}">${label}</button>`).join('')}</div></div>
        <div class="nt-line">${check('morning', p.morning, 'Tóm tắt việc trong ngày')}<input class="input" type="time" data-nt="morning" value="${p.morning || '06:30'}" aria-label="Giờ báo buổi sáng" ${p.morning ? '' : 'disabled'}></div>
        <div class="nt-line">${check('evening', p.evening, 'Báo trước việc ngày mai')}<input class="input" type="time" data-nt="evening" value="${p.evening || '20:00'}" aria-label="Giờ báo buổi tối" ${p.evening ? '' : 'disabled'}></div>
        <div class="nt-line two">${check('quiet', p.quiet, 'Giữ yên tĩnh từ')}<span class="row" style="gap:6px;"><input class="input" type="time" data-nt="quietFrom" value="${p.quietFrom}" aria-label="Yên tĩnh từ" ${p.quiet ? '' : 'disabled'}><span class="small">đến</span><input class="input" type="time" data-nt="quietTo" value="${p.quietTo}" aria-label="Yên tĩnh đến" ${p.quiet ? '' : 'disabled'}></span></div>
        <p class="xs muted" style="margin:0;">Lời nhắc rơi vào giờ yên tĩnh được báo sớm lên trước đó. Giờ vào lớp vẫn báo đúng lúc.${window.UedNotify ? ' Tin của thầy cô được kiểm tra khoảng mỗi giờ khi app đang đóng.' : ' Trên trình duyệt, thông báo chỉ hiện khi trang còn mở. Muốn báo cả lúc đã đóng thì dùng app Android.'}</p>
        <button type="button" class="btn btn-outline btn-sm" id="btnTestNotif">${icon('bell-ring')} Gửi thử một thông báo</button>
    </section>`;
}

export function wireNotifySettings(root, settings, again) {
    const $ = (s) => root.querySelector(s);
    const save = async (change) => {
        const fresh = await getSettings();
        fresh.notificationPreferences = { ...fresh.notificationPreferences, ...change };
        settings.notificationPreferences = fresh.notificationPreferences;
        await putItem('app_settings', fresh);
        again();
    };
    const p = notifyPrefs(settings);
    $('#btnToggleNotif').onclick = async () => { await setReminders(!p.enabled); again(); };
    root.querySelectorAll('[data-class-lead]').forEach((b) => {
        b.onclick = () => {
            const set = new Set(p.classLeads);
            if (!set.delete(b.dataset.classLead)) set.add(b.dataset.classLead);
            if (!set.size) { toast('Giữ ít nhất một mốc. Muốn thôi báo thì bỏ chọn "Giờ vào lớp".', 'info'); return; }
            save({ classLeads: [...set] });
        };
    });
    root.querySelectorAll('[data-np]').forEach((c) => {
        c.onchange = () => {
            const [key, kind] = c.dataset.np.split(':');
            if (kind) save({ off: c.checked ? p.off.filter((k) => k !== kind) : [...p.off, kind] });
            else save({ [key]: key === 'quiet' ? c.checked : c.checked ? $(`[data-nt=${key}]`).value || undefined : '' });
        };
    });
    root.querySelectorAll('[data-nt]').forEach((i) => { i.onchange = () => { if (i.value) save({ [i.dataset.nt]: i.value }); else again(); }; });

    const exactRow = $('#exactRow');
    if (window.UedNotify && p.enabled) window.UedNotify.exact().then((ok) => { exactRow.hidden = ok; }).catch(() => {});
    $('#btnExact').onclick = async () => {
        if (!await allowExact()) return;
        exactRow.hidden = true;
        // Ghi lại cài đặt để lịch nhắc được đặt lại theo quyền mới.
        await putItem('app_settings', await getSettings());
        toast('Điện thoại sẽ báo đúng giờ.', 'success');
    };
    $('#btnTestNotif').onclick = async () => {
        const title = 'Nhắc giờ đã chạy';
        // Trong app điện thoại, thử đúng đường thông báo của máy mà nhắc giờ dùng.
        if (window.UedNotify) {
            if (!await window.UedNotify.allow()) { toast('Máy chưa cho phép thông báo. Bật trong Cài đặt của điện thoại.', 'warning'); return; }
            await window.UedNotify.show({ title, body: 'Điện thoại sẽ báo như thế này trước giờ học, giờ thi.', extra: { url: '#inbox' } });
            toast('Đã gửi. Kéo thanh thông báo xuống để xem.', 'success');
            return;
        }
        const allowed = 'Notification' in window && (Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission) === 'granted';
        const reg = allowed && await navigator.serviceWorker?.getRegistration();
        if (!reg) { toast('Trình duyệt đang chặn thông báo của trang này. Bấm biểu tượng bên trái địa chỉ trang để cho phép.', 'warning', 7000, { force: true }); return; }
        await reg.showNotification(title, { body: 'Trình duyệt sẽ báo như thế này trước giờ học, giờ thi.', icon: '/static/ued-logo.png', badge: '/static/favicon-32.png', tag: 'gui-thu', data: { url: '/#inbox' } });
        toast('Đã gửi thông báo thử.', 'success');
    };
}
