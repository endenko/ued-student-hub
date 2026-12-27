/** Nhắc sớm khi có rủi ro học vụ: tối đa hai lần cho mỗi việc. */
import { bulkPut, getAll } from '../db.js';
import { toast } from '../ui.js';
import { loadRisk } from './data.js';
import { planAlerts } from './risk-engine.js';

async function push(item) {
    const title = item.stage === 2 ? `Nhắc lần 2: ${item.title}` : item.title;
    const native = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.LocalNotifications;
    if (native) {
        await native.schedule({ notifications: [{ id: Math.floor(Math.random() * 2e9), title, body: item.action, extra: { url: '#warnings' } }] });
    } else if ('Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(title, { body: item.action, icon: '/static/ued-logo.png', tag: item.id, data: { url: '/#warnings' } });
    }
}

export async function refreshAlerts() {
    const [risk, saved] = await Promise.all([loadRisk(), getAll('risk_alerts')]);
    const { save, notify } = planAlerts(risk.items, saved);
    if (save.length) await bulkPut('risk_alerts', save, true);
    const count = risk.items.filter((i) => ['critical', 'high'].includes(i.severity)).length;
    document.querySelectorAll('[data-risk-count]').forEach((n) => { n.textContent = count || ''; n.hidden = !count; });
    const serious = notify.filter((i) => ['critical', 'high'].includes(i.severity));
    if (serious.length) toast(serious.length === 1 ? serious[0].title : `Có ${serious.length} cảnh báo học vụ mới. Mở mục Cảnh báo học vụ để xem.`, 'warning');
    for (const item of serious.slice(0, 3)) await push(item).catch(() => {});
    return risk;
}
