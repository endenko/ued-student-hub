/** Hộp thông báo: lời nhắc đã báo, cảnh báo học vụ, tin từ thầy cô và Nhà trường, ở một chỗ và biết tin nào chưa đọc. */
import { bulkPut, deleteItem, getAll, getById, getCurrentSemester, getSettings, putItem } from '../db.js';
import { doneText, finishTask } from './tasks.js';
import { esc, icon, planNotices, renderIcons, scheduleNotices, toast } from '../ui.js';
import { dayTitle, localIso } from './agenda.js';
import { hubApi } from './data.js';
import { notifyPrefs } from './notify-plan.js';
import { getSession } from './session.js';

const DAY = 86400000;
const LOOK = { exam: 'clock-alert', task: 'list-checks', snooze: 'list-checks', risk: 'shield-alert', case: 'message-circle', meet: 'calendar-clock', ticket: 'message-circle', cv: 'badge-check', drl: 'clipboard-check', thesis: 'book-marked', roll: 'hand', event: 'calendar-heart', survey: 'clipboard-list', notice: 'megaphone', class: 'calendar-days', digest: 'sun', habit: 'repeat' };
const hhmm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const list = async (now = Date.now()) => (await getAll('inbox')).filter((x) => x.at <= now).sort((a, b) => b.at - a.at);

export async function refreshBadge() {
    const n = (await list()).filter((x) => !x.read).length;
    document.querySelectorAll('[data-inbox-count]').forEach((el) => { el.textContent = n > 99 ? '99+' : n || ''; el.hidden = !n; });
    document.getElementById('btnInbox')?.setAttribute('aria-label', n ? `Thông báo, ${n} tin chưa đọc` : 'Thông báo');
    try { await (n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.()); } catch { /* máy không hỗ trợ số trên biểu tượng */ }
}

async function plan() {
    const [exams, reminders, settings, classes, sem, cards, habits, ticks] = await Promise.all([getAll('examinations'), getAll('reminders'), getSettings(), getAll('timetables'), getCurrentSemester(), getAll('flashcards'), getAll('habits'), getAll('habit_ticks')]);
    return { items: planNotices({ exams, reminders, settings, classes, sem, cards, habits, ticks }), settings, reminders };
}

/** Đặt lại lịch báo của máy và ghi trước các lời nhắc vào hộp: tới giờ thì tự hiện, kể cả khi app đang đóng lúc đó. */
export async function syncNotices() {
    const { items, settings, reminders } = await plan();
    scheduleNotices(items, notifyPrefs(settings).enabled);
    const now = Date.now();
    const open = new Set(reminders.filter((r) => !r.isCompleted).map((r) => r.reminderId));
    const next = new Map(items.filter((i) => ['exam', 'task', 'snooze'].includes(i.kind)).map((i) => {
        const at = i.at - i.lead;
        return [`nhac:${i.id}:${at}`, { noticeId: `nhac:${i.id}:${at}`, at, kind: i.kind, ref: i.ref, title: i.title, body: i.body, url: i.url.slice(1), read: false }];
    }));
    for (const x of await getAll('inbox')) {
        if (next.has(x.noticeId)) { if (x.read) next.delete(x.noticeId); continue; }
        const gone = x.noticeId.startsWith('nhac:') && (x.at > now || (['task', 'snooze'].includes(x.kind) && !open.has(x.ref)));
        if (gone || x.at < now - 30 * DAY) await deleteItem('inbox', x.noticeId, true);
    }
    if (next.size) await bulkPut('inbox', [...next.values()], true);
    await refreshBadge();
}

export async function addNotice(row) {
    if (!await getById('inbox', row.noticeId)) await putItem('inbox', { at: Date.now(), read: false, ...row }, true);
    await refreshBadge();
}

let pulling = null;
/** Hỏi máy chủ có tin mới không. Tin mới thì hiện ngay trong app, hoặc báo ra ngoài khi trang đang ẩn. */
export const pullInbox = () => (pulling ||= pull().catch(() => {}).finally(() => { pulling = null; }));

async function pull() {
    const session = getSession();
    const { events, signed } = await hubApi('inbox');
    if (getSession()?.token !== session?.token) return;
    const who = signed ? session.account.id : 'khach';
    const first = localStorage.getItem('inbox_who') !== who;
    if (first) for (const x of await getAll('inbox')) if (x.server) await deleteItem('inbox', x.noticeId, true);
    localStorage.setItem('inbox_who', who);
    const have = new Set((await getAll('inbox')).map((x) => x.noticeId));
    const fresh = events.filter((e) => !have.has(e.id));
    // Lần đầu trên máy này: tin cũ quá ba ngày coi như đã đọc, để không đổ một loạt tin cũ.
    await bulkPut('inbox', fresh.map((e) => ({ noticeId: e.id, at: Date.parse(e.at), kind: e.kind, title: e.title, body: e.body, text: e.text || '', url: e.url, server: true, read: first && Date.parse(e.at) < Date.now() - 3 * DAY })), true);
    if (fresh.some((e) => e.kind === 'event')) await (await import('./events.js')).syncEvents().catch((e) => console.warn('[events]', e));
    const prefs = notifyPrefs(await getSettings());
    watchClosed(prefs, events);
    await refreshBadge();
    if (fresh.length && document.getElementById('inboxList')) window.dispatchEvent(new Event('hub:inbox'));
    if (first || !fresh.length || prefs.off.includes('people')) return;
    const title = fresh.length === 1 ? fresh[0].title : `Có ${fresh.length} tin mới từ thầy cô và Nhà trường`;
    if (!document.hidden && document.getElementById('inboxList')) return;
    if (!document.hidden) { toast(`${title}. Mở chuông ở góc trên để xem.`, 'info', 6000); return; }
    if (!prefs.enabled || window.UedNotify || globalThis.Notification?.permission !== 'granted') return;
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.showNotification(title, { body: fresh.length === 1 ? fresh[0].body : '', icon: '/static/ued-logo.png', badge: '/static/favicon-32.png', tag: 'tin-moi', data: { url: fresh.length === 1 ? `/${fresh[0].url}` : '/#inbox' } });
}

/** App Android tự hỏi máy chủ mỗi giờ khi đang đóng. Đăng xuất hoặc tắt loại tin này thì dừng hẳn. */
function watchClosed(prefs, events) {
    const session = getSession();
    const on = session && prefs.enabled && !prefs.off.includes('people');
    window.UedNative?.watchInbox?.(on ? JSON.stringify({ url: `${window.UED_ORIGIN}/api/hub/inbox`, token: session.token, seen: events.map((e) => e.id), quietFrom: prefs.quiet ? prefs.quietFrom : '', quietTo: prefs.quietTo }) : '');
}

export function startInbox() {
    let last = 0;
    const check = (gap) => { if (Date.now() - last < gap) return; last = Date.now(); if (navigator.onLine) pullInbox(); syncNotices().catch((e) => console.warn('[inbox]', e)); };
    setTimeout(() => check(0), 2500);
    setInterval(() => check(document.hidden ? 15 * 60000 : 5 * 60000), 60000);
    // Lời nhắc ghi sẵn tới giờ thì chuông phải tăng số ngay, không cần tải lại trang.
    setInterval(() => refreshBadge().catch(() => {}), 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(60000); });
    window.addEventListener('hub:session', () => { if (!getSession()) window.UedNative?.watchInbox?.(''); pullInbox(); });
}

/** Bấm "Đã xong" hoặc "Nhắc lại sau 1 giờ", từ thông báo của máy hay từ trong hộp. */
export async function actOn(act, ref) {
    const task = await getById('reminders', ref);
    if (!task) { toast('Việc này đã được xóa.', 'warning'); return; }
    const until = Date.now() + 3600000;
    if (act === 'done' && task.isCompleted) return;
    const next = act === 'done' ? await finishTask(task) : '';
    if (act !== 'done') await putItem('reminders', { ...task, snoozeUntil: until });
    await syncNotices();
    toast(act === 'done' ? doneText(task, next) : `Sẽ nhắc lại lúc ${hhmm(until)}: ${task.title}`, 'success');
}

const row = (x) => `<article class="nt-row ${x.read ? '' : 'new'}">
    <button class="nt-main" data-open="${esc(x.noticeId)}">${icon(LOOK[x.kind] || 'bell')}<span><strong>${esc(x.title)}</strong>${x.body ? `<span class="small muted">${esc(x.body)}</span>` : ''}${x.text ? `<span class="small nt-text">${esc(x.text)}</span>` : ''}</span><time class="xs muted tabular">${hhmm(x.at)}</time>${x.read ? '' : '<i class="nt-dot" aria-label="Chưa đọc"></i>'}</button>
    ${['task', 'snooze'].includes(x.kind) && x.ref ? `<div class="nt-acts"><button class="btn btn-sm btn-soft" data-act="done" data-ref="${esc(x.ref)}">Đã xong</button><button class="btn btn-sm btn-outline" data-act="later" data-ref="${esc(x.ref)}">Nhắc lại sau 1 giờ</button></div>` : ''}</article>`;

const byDay = (rows, line) => {
    let day = '';
    return rows.map((x) => { const d = localIso(new Date(x.at)); const head = d === day ? '' : `<h3 class="nt-day">${dayTitle(d)}</h3>`; day = d; return head + line(x); }).join('');
};

export async function renderInbox(root, navigate, params = {}) {
    if (['done', 'later'].includes(params.act) && params.ref) {
        history.replaceState(history.state, '', '#inbox'); // tải lại trang không được làm lại việc này
        await actOn(params.act, params.ref);
    }
    let unreadOnly = false;
    const student = document.body.dataset.portal === 'student';
    async function paint() {
        const [all, { items, settings }] = await Promise.all([list(), plan()]);
        if (!root.isConnected) return;
        const prefs = notifyPrefs(settings);
        const unread = all.filter((x) => !x.read);
        const rows = unreadOnly ? unread : all.slice(0, 120);
        const soon = student ? items.map((i) => ({ ...i, at: i.at - i.lead })).filter((i) => i.at > Date.now()).slice(0, 6) : [];
        root.innerHTML = `<section class="hero-blue"><div class="hero-top-row"><div><h1 class="hero-title">Thông báo</h1><p class="small" style="margin:6px 0 0;opacity:.9;">${unread.length ? `${unread.length} tin chưa đọc` : 'Bạn đã đọc hết'}</p></div>${student ? `<button class="hero-pill-btn" id="ntSet">${icon('settings')} Cài đặt</button>` : ''}</div></section>
        <div class="${student ? 'pt-split' : ''}"><section class="card"><div class="row-between" style="flex-wrap:wrap;gap:8px;"><div class="segmented"><button class="seg-btn ${unreadOnly ? '' : 'active'}" data-show="all">Tất cả</button><button class="seg-btn ${unreadOnly ? 'active' : ''}" data-show="new">Chưa đọc (${unread.length})</button></div>
            ${unread.length ? '<button class="btn btn-sm btn-soft" id="ntRead">Đánh dấu đã đọc hết</button>' : ''}</div>
            <div id="inboxList">${byDay(rows, row) || `<div class="empty-state" style="padding:26px 12px;"><h4>${unreadOnly ? 'Không còn tin chưa đọc' : 'Chưa có thông báo'}</h4><p style="margin:0 auto;">${student ? 'Lời nhắc thi, hạn nộp, cảnh báo học vụ và tin của thầy cô sẽ nằm ở đây.' : 'Tin nhắn của sinh viên và thông báo của Trường sẽ nằm ở đây.'}</p></div>`}</div></section>
        ${student ? `<section class="card"><div class="card-title"><span>Sắp báo</span></div>${prefs.enabled ? '' : '<div class="nt-off"><span class="small">Thông báo đang tắt, nên những mục dưới đây chỉ hiện trong app.</span><button class="btn btn-sm btn-primary" id="ntOn">Bật thông báo</button></div>'}
            ${byDay(soon, (x) => `<div class="nt-row nt-soon">${icon(LOOK[x.kind] || 'bell')}<span><strong>${esc(x.title)}</strong><span class="small muted nt-lines">${esc(x.body)}</span></span><time class="small fw-700 tabular">${hhmm(x.at)}</time></div>`) || '<p class="small muted">Chưa có gì để nhắc. Thêm thời khóa biểu, lịch thi hoặc việc cần làm.</p>'}</section>` : ''}</div>`;
        renderIcons(root);
        root.querySelectorAll('[data-show]').forEach((b) => { b.onclick = () => { unreadOnly = b.dataset.show === 'new'; paint(); }; });
        root.querySelector('#ntSet')?.addEventListener('click', () => navigate('settings', { at: 'notify' }));
        root.querySelector('#ntOn')?.addEventListener('click', async () => { await (await import('./start.js')).setReminders(true); await syncNotices(); paint(); });
        root.querySelector('#ntRead')?.addEventListener('click', async () => { await bulkPut('inbox', unread.map((x) => ({ ...x, read: true })), true); await refreshBadge(); paint(); });
        root.querySelectorAll('[data-act]').forEach((b) => { b.onclick = async () => { b.disabled = true; await actOn(b.dataset.act, b.dataset.ref); paint(); }; });
        root.querySelectorAll('[data-open]').forEach((b) => {
            b.onclick = async () => {
                const x = all.find((y) => y.noticeId === b.dataset.open);
                if (!x.read) await putItem('inbox', { ...x, read: true }, true);
                await refreshBadge();
                if (x.url && x.url !== '#inbox') location.hash = x.url; else paint();
            };
        });
    }
    const again = () => { if (root.isConnected) paint(); else window.removeEventListener('hub:inbox', again); };
    window.addEventListener('hub:inbox', again);
    await paint();
    pullInbox();
}
