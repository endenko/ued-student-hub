/**
 * UED Calculate Shared UI Helpers: escaping, icons, toast, focus-lock, modal/bottom-sheet, autocomplete, notifications.
 */
import { ICONS } from './icons.js';
import { decodeUedRoom } from './ued-campus.js';
import { classesOn } from './hub/agenda.js';

export function setFocusLock(active, untilMs = 0, allowUrgent = true) {
    window.__uedFocusLock = {
        active: Boolean(active),
        until: active ? (Number(untilMs) || Date.now() + 3600000) : 0,
        allowUrgent: allowUrgent !== false,
    };
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
            type: 'focus_lock',
            active: Boolean(active),
            until: window.__uedFocusLock.until,
            allowUrgent: window.__uedFocusLock.allowUrgent,
        });
    }
    window.dispatchEvent(new CustomEvent('uedcalc:focus-lock', { detail: window.__uedFocusLock }));
}
export function esc(val) {
    return String(val ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
}

export function icon(name, cls = '') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide lucide-${esc(name)} ${esc(cls)}">${ICONS[name] || ''}</svg>`;
}

/** Biểu tượng viết sẵn trong HTML tĩnh dạng <i data-lucide>. Phần do icon() tạo ra đã là hình sẵn. */
export function renderIcons(root = document) {
    root.querySelectorAll('i[data-lucide]').forEach((el) => {
        const box = document.createElement('template');
        box.innerHTML = icon(el.dataset.lucide, el.className);
        const svg = box.content.firstChild;
        for (const { name, value } of el.attributes) if (!['class', 'data-lucide'].includes(name)) svg.setAttribute(name, value);
        el.replaceWith(svg);
    });
}

/** Thư viện vẽ biểu đồ nặng 200 KB, chỉ tải khi có trang cần. */
let chartLib;
export function loadChart() {
    chartLib ||= new Promise((ok, fail) => {
        const s = document.createElement('script');
        s.src = '/static/vendor/chart.umd.min.js';
        s.onload = () => ok(window.Chart);
        s.onerror = () => { chartLib = null; s.remove(); fail(Error('Chưa tải được biểu đồ.')); };
        document.head.append(s);
    });
    return chartLib;
}

export function toast(message, type = 'info', duration = 3200, opts = {}) {
    const fl = window.__uedFocusLock;
    if (fl && fl.active && Date.now() < fl.until && !opts.force && type !== 'error' && !opts.urgent) {
        // Mute non-urgent popups while Focus Lock (DND) is active
        return;
    }
    let stack = document.getElementById('toastStack');
    if (!stack) {
        stack = document.createElement('div');
        stack.id = 'toastStack';
        stack.className = 'toast-stack';
        document.body.appendChild(stack);
    }
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
        el.style.opacity = '0';
        el.style.transition = 'opacity 0.22s';
        setTimeout(() => el.remove(), 250);
    }, duration);
}

export function openModal({ title, html, wide = false, onMount = null }) {
    closeModal();
    const backdrop = document.createElement('div');
    backdrop.id = 'activeModal';
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
        <div class="modal-sheet ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
            <div class="modal-header">
                <h3>${esc(title)}</h3>
                <button class="btn btn-outline btn-icon" data-modal-close aria-label="Đóng">${icon('x')}</button>
            </div>
            <div class="modal-body">${html}</div>
        </div>
    `;
    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop || e.target.closest('[data-modal-close]')) closeModal();
    });
    document.body.appendChild(backdrop);
    renderIcons(backdrop);
    if (typeof onMount === 'function') onMount(backdrop);
    return backdrop;
}

export function closeModal() {
    const existing = document.getElementById('activeModal');
    if (!existing) return;
    existing.remove();
    existing.dispatchEvent(new Event('modalclose'));
}

globalThis.document?.addEventListener?.('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

export function confirmDialog(title, message, confirmText = 'Xác nhận', danger = false) {
    return new Promise((resolve) => {
        const modal = openModal({
            title,
            html: `
                <p style="margin:0 0 18px;color:var(--text-2);">${esc(message)}</p>
                <div class="row" style="justify-content:flex-end;">
                    <button class="btn btn-outline" data-cancel>Hủy</button>
                    <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(confirmText)}</button>
                </div>
            `,
            onMount: (root) => {
                root.querySelector('[data-cancel]').onclick = closeModal;
                root.querySelector('[data-ok]').onclick = () => { resolve(true); closeModal(); };
            },
        });
        // Bấm X, bấm ra ngoài, phím Esc hay chuyển trang đều là không đồng ý.
        modal.addEventListener('modalclose', () => resolve(false));
    });
}

/**
 * Attach live UED course autocomplete (/api/academic/courses?q=...) to a text input.
 */
export function attachCourseAutocomplete(inputEl, onPick) {
    if (!inputEl || inputEl.dataset.acBound) return;
    inputEl.dataset.acBound = '1';
    const wrap = inputEl.parentElement;
    if (wrap && !wrap.classList.contains('ac-wrap')) wrap.classList.add('ac-wrap');
    let timer = null;
    let listEl = null;

    const removeList = () => { if (listEl) { listEl.remove(); listEl = null; } };

    inputEl.addEventListener('input', () => {
        clearTimeout(timer);
        const q = inputEl.value.trim();
        if (q.length < 2) { removeList(); return; }
        timer = setTimeout(async () => {
            try {
                const res = await fetch(`/api/lookup?q=${encodeURIComponent(q)}&limit=8`);
                if (!res.ok) return;
                const items = await res.json();
                removeList();
                if (!Array.isArray(items) || !items.length) return;
                listEl = document.createElement('div');
                listEl.className = 'ac-list';
                listEl.innerHTML = items.map((it, i) => `
                    <div class="ac-item" data-i="${i}">
                        <div class="fw-700">${esc(it.ten_mon)}</div>
                        <div class="xs muted">${esc(it.ma_hp || '—')} · ${esc(it.tin_chi ?? 3)} TC · ${esc(it.khoa || '')}</div>
                    </div>
                `).join('');
                listEl.querySelectorAll('.ac-item').forEach((node) => {
                    node.addEventListener('mousedown', (ev) => {
                        ev.preventDefault();
                        const chosen = items[Number(node.dataset.i)];
                        if (onPick) onPick(chosen);
                        removeList();
                    });
                });
                wrap.appendChild(listEl);
            } catch (_e) { /* offline */ }
        }, 180);
    });
    inputEl.addEventListener('blur', () => setTimeout(removeList, 160));
}

export function formatCountdown(targetDateStr, targetTimeStr = '00:00') {
    if (!targetDateStr) return { label: '—', days: null, hours: null, urgency: 'muted', past: false, sub: '' };
    const dt = new Date(`${targetDateStr}T${targetTimeStr || '00:00'}:00`);
    if (Number.isNaN(dt.getTime())) return { label: '—', days: null, hours: null, urgency: 'muted', past: false, sub: '' };
    const diffMs = dt.getTime() - Date.now();
    if (diffMs <= 0) return { label: 'ĐÃ QUA', days: 0, hours: 0, urgency: 'green', past: true, sub: 'Đã diễn ra' };
    const totalHours = Math.floor(diffMs / 3600000);
    if (totalHours < 1) {
        const mins = Math.max(1, Math.floor(diffMs / 60000));
        return { label: `${mins}`, unit: 'PHÚT', days: 0, hours: 0, urgency: 'red', past: false, sub: `Còn ${mins} phút` };
    }
    if (totalHours < 24) {
        return { label: `${totalHours}`, unit: 'GIỜ', days: 0, hours: totalHours, urgency: 'red', past: false, sub: `Còn ${totalHours} giờ` };
    }
    // Đếm theo tờ lịch: chiều 28 nhìn sang sáng 30 là 2 ngày, không phải 1 ngày 16 giờ.
    const today = new Date();
    const days = Math.round((new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()) - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
    const urgency = days <= 3 ? 'orange' : days <= 7 ? 'blue' : 'muted';
    return { label: `${days}`, unit: 'NGÀY', days, hours: totalHours % 24, urgency, past: false, sub: `Còn ${days} ngày` };
}

export function semesterShortLabel(sem) {
    if (!sem) return 'Chưa chọn kỳ';
    const typeLabel = sem.semesterType === 'he' ? 'HK Hè' : sem.semesterType === 'phu' ? 'HK Phụ' : `HK ${sem.semesterType}`;
    const shortYear = String(sem.academicYear || '').replace(/20(\d{2})-20(\d{2})/, '$1–$2');
    return `${typeLabel} ${shortYear}`;
}

export function semesterFullLabel(sem) {
    if (!sem) return 'Chưa chọn học kỳ';
    const typeLabel = sem.semesterType === 'he' ? 'Học kỳ hè' : sem.semesterType === 'phu' ? 'Học kỳ phụ' : `Học kỳ ${sem.semesterType}`;
    return `${typeLabel} · ${sem.academicYear || ''}`;
}

export function syncServiceWorkerReminders(exams = [], reminders = [], settings = null, classes = [], currentSem = null) {
    // App điện thoại đặt lịch vào hệ thống nên nhắc được cả khi đã đóng app; web nhờ service worker.
    const phone = window.UedNotify;
    if (!phone && !navigator.serviceWorker?.controller) return;
    if (settings && settings.notificationPreferences && !settings.notificationPreferences.enabled) {
        phone?.replace([]).catch(() => {});
        return;
    }
    const leadMsMap = {
        '7d': 7 * 86400000,
        '3d': 3 * 86400000,
        '1d': 86400000,
        '3h': 3 * 3600000,
        '1h': 3600000,
        '30m': 30 * 60000,
        '15m': 15 * 60000,
    };
    const items = [];
    for (const ex of exams) {
        if (ex.status === 'completed' || ex.status === 'absent' || !ex.examDate) continue;
        const at = new Date(`${ex.examDate}T${ex.startTime || '07:30'}:00`).getTime();
        if (Number.isNaN(at) || at < Date.now()) continue;
        const roomDec = decodeUedRoom(ex.classroom);
        const roomText = ex.classroom ? `Phòng ${ex.classroom}${roomDec.matched && !roomDec.isOnline ? ` (${roomDec.summary})` : ''}` : 'Chưa rõ phòng';
        const leads = Array.isArray(ex.reminderLeads) ? ex.reminderLeads : ['1d', '3h'];
        leads.forEach((l) => {
            if (leadMsMap[l]) {
                items.push({
                    id: ex.examId,
                    title: `Sắp thi: ${ex.courseName}`,
                    body: `${ex.examDate} ${ex.startTime || ''} · ${roomText}`,
                    at,
                    lead: leadMsMap[l],
                    url: '/#campus',
                    urgent: true,
                });
            }
        });
    }
    // Pre-class room reminders for today and tomorrow (strictly honoring active studyWeeks)
    if (Array.isArray(classes) && classes.length) {
        const classLeads = (settings?.notificationPreferences?.classLeads) || ['15m'];
        for (let dayOffset = 0; dayOffset <= (phone ? 13 : 1); dayOffset++) {
            const targetDate = new Date();
            targetDate.setDate(targetDate.getDate() + dayOffset);
            const dateStr = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}-${String(targetDate.getDate()).padStart(2, '0')}`;
            for (const cl of classesOn(targetDate, classes, currentSem)) {
                if (!cl.startTime) continue;
                const [hh, mm] = String(cl.startTime).split(':').map(Number);
                const at = new Date(`${dateStr}T${String(hh || 7).padStart(2, '0')}:${String(mm || 0).padStart(2, '0')}:00`).getTime();
                if (Number.isNaN(at) || at < Date.now()) continue;
                const dec = decodeUedRoom(cl.classroom);
                const loc = cl.classroom ? `Phòng ${cl.classroom}${dec.matched ? ` · ${dec.summary}` : ''}` : 'Xem TKB';
                classLeads.forEach((l) => {
                    if (leadMsMap[l]) {
                        const lbl = l === '15m' ? '15p' : (l === '30m' ? '30p' : l);
                        items.push({
                            id: `cl_${cl.timetableId}_${dateStr}`,
                            title: `Sắp vào lớp (${lbl}): ${cl.courseName}`,
                            body: `${loc} · ${cl.startTime}–${cl.endTime || ''}`,
                            at,
                            lead: leadMsMap[l],
                            url: '/#campus',
                            urgent: true,
                        });
                    }
                });
            }
        }
    }
    for (const rm of reminders) {
        if (rm.isCompleted || !rm.dueDate) continue;
        const at = new Date(rm.dueDate).getTime();
        if (Number.isNaN(at) || at < Date.now()) continue;
        const leads = (rm.notificationSettings && rm.notificationSettings.leads) || ['1d', '3h'];
        leads.forEach((l) => {
            if (leadMsMap[l]) {
                items.push({
                    id: rm.reminderId,
                    title: `Nhắc hạn: ${rm.title}`,
                    body: rm.subject || rm.description || '',
                    at,
                    lead: leadMsMap[l],
                    url: '/#reminders',
                    urgent: rm.priority === 'high',
                });
            }
        });
    }
    if (phone) {
        phone.replace(items.filter((i) => i.at - i.lead > Date.now()).sort((a, b) => (a.at - a.lead) - (b.at - b.lead))).catch((e) => console.warn('[notify]', e));
        return;
    }
    navigator.serviceWorker.controller.postMessage({ type: 'reminders', items });
}
