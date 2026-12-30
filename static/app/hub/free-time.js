/** Giờ rảnh chung: gửi liên kết chỉ có bận hay rảnh, bạn bè mở ra là so được. Không qua máy chủ. */
import { getAll, getById, getCurrentSemester, getProfile, putItem } from '../db.js';
import { weekdayLabel, vnDayFromDate } from '../calc-engine.js';
import { esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { addDays, fromIso, localIso } from './agenda.js';
import { busyEditor } from './busy.js';
import { shareLink, webOrigin } from './data.js';
import { busyBits, clock, commonFree, FREE_DAYS, mondayIso, packBits, unpackBits } from './free-slots.js';

const COLORS = ['#2455D6', '#0AAC23', '#E07B39', '#8E44AD', '#C0392B', '#148F77', '#B7950B', '#34495E'];
const dayMonth = (d) => `${d.getDate()}/${d.getMonth() + 1}`;

/** Đọc liên kết bạn gửi. Trả null khi không phải liên kết giờ rảnh. */
export function readFree(text) {
    const q = new URLSearchParams(String(text).split('#free?')[1] || '');
    const start = q.get('s') || '';
    const bits = unpackBits(q.get('b') || '');
    return /^\d{4}-\d\d-\d\d$/.test(start) && fromIso(start) && bits ? { name: (q.get('n') || 'Bạn cùng lớp').slice(0, 40), start, bits: q.get('b') } : null;
}

export async function renderFree(root, navigate, params = {}) {
    const [profile, classes, exams, sem, busyRow, saved, reminders] = await Promise.all([getProfile(), getAll('timetables'), getAll('examinations'), getCurrentSemester(), getById('app_settings', 'busy'), getById('app_settings', 'friends'), getAll('reminders')]);
    const now = new Date();
    const today = localIso(now);
    let friends = saved?.list || [];
    const save = async () => { await putItem('app_settings', { settingId: 'friends', list: friends }, true); };
    const add = async (link) => {
        // Hai bạn cùng để trống tên không được đè lên nhau.
        const f = { ...link };
        if (f.name === 'Bạn cùng lớp') for (let i = 2; friends.some((x) => x.name === f.name && x.bits !== f.bits); i++) f.name = `Bạn cùng lớp ${i}`;
        friends = [...friends.filter((x) => x.name !== f.name), { ...f, on: true }].slice(-12);
        await save();
        toast(`Đã thêm giờ rảnh của ${f.name}.`, 'success');
    };
    const fromLink = params.b && readFree(`#free?${new URLSearchParams(params)}`);
    if (fromLink) await add(fromLink);
    else if (params.b) toast('Liên kết giờ rảnh bị thiếu. Nhờ bạn gửi lại.', 'warning');

    const start = mondayIso(now);
    const bits = busyBits({ classes, sem, exams, busy: busyRow?.items || [], booked: reminders.filter((r) => r.category !== 'review' && !r.isCompleted) }, start);
    const me = profile?.fullName && profile.fullName !== 'Sinh viên UED' ? profile.fullName : '';
    const link = (name) => `${webOrigin()}/#free?${new URLSearchParams({ n: name || 'Bạn cùng lớp', s: start, b: packBits(bits) })}`;
    let min = 60;
    let week = 0;

    root.innerHTML = `<section class="hero-blue"><h1 class="hero-title">Giờ rảnh chung</h1><p class="small" style="margin:6px 0 12px;opacity:.92;">Tìm lúc cả nhóm cùng rảnh để họp hoặc học chung.</p>
            <div class="row"><button class="btn btn-yellow" id="frShare">${icon('share-2')} Gửi giờ rảnh của tôi</button><button class="hero-pill-btn" id="frAdd">${icon('user-plus')} Dán liên kết của bạn</button></div></section>
        ${classes.length ? '' : `<div class="warn-strip small" style="margin-bottom:14px;">${icon('alert-triangle')}<span>Bạn chưa có thời khóa biểu nên mọi giờ đang tính là rảnh.</span></div>`}
        <section class="card stack" id="frWho" style="margin-bottom:14px;"></section><section class="card" id="frGrid"></section>`;

    const draw = () => {
        const active = friends.filter((f) => f.on);
        root.querySelector('#frWho').innerHTML = `<div class="card-title"><span>Đang so ${active.length + 1} người</span><button class="btn btn-soft btn-sm" id="frBusy">${icon('briefcase')} Giờ bận riêng</button></div>
            <div class="row"><span class="fr-who"><i style="background:${COLORS[0]}"></i>Tôi</span>${friends.map((f, i) => { const old = localIso(addDays(fromIso(f.start), FREE_DAYS)) <= today; return `<span class="fr-who ${f.on ? '' : 'off'}"><button data-on="${i}" aria-pressed="${f.on}"><i style="background:${COLORS[(i + 1) % COLORS.length]}"></i>${esc(f.name)}${old ? ' (đã cũ)' : ''}</button><button data-rm="${i}" aria-label="Xóa ${esc(f.name)}">${icon('x')}</button></span>`; }).join('')}</div>
            ${friends.length ? '<p class="small muted" style="margin:0;">Bấm vào tên để tạm bỏ hoặc thêm lại. Lịch của bạn bè dùng được bốn tuần, sau đó nhờ bạn gửi lại.</p>' : '<p class="small muted" style="margin:0;">Gửi liên kết cho bạn, bạn mở bằng Student Hub rồi gửi lại liên kết của họ cho bạn. Liên kết chỉ cho biết bận hay rảnh, không có tên môn, phòng hay điểm.</p>'}`;
        const people = [{ start, bits }, ...active.map((f) => ({ start: f.start, bits: unpackBits(f.bits) }))];
        const days = Array.from({ length: 7 }, (_, i) => addDays(fromIso(start), week * 7 + i)).filter((d) => localIso(d) >= today);
        const rows = days.map((d) => {
            const iso = localIso(d);
            let free = commonFree(people, iso, min);
            // Hôm nay thì bỏ phần giờ đã qua.
            if (free && iso === today) { const t = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 30) * 30; free = free.map(([a, b]) => [Math.max(a, t), b]).filter(([a, b]) => b - a >= min); }
            return `<div class="fr-day"><strong>${weekdayLabel(vnDayFromDate(d))}<span class="small muted">${dayMonth(d)}</span></strong><div class="fr-bar" aria-hidden="true">${(free || []).map(([a, b]) => `<i style="left:${((a - 360) / 960) * 100}%;width:${((b - a) / 960) * 100}%"></i>`).join('')}</div>
                <div class="row">${free === null ? '<span class="small muted">Có người chưa gửi lịch tuần này</span>' : free.map(([a, b]) => `<button class="chip tabular" data-pick="${iso}|${clock(a)}|${clock(b)}">${clock(a)} đến ${clock(b)}</button>`).join('') || '<span class="small muted">Không có giờ chung</span>'}</div></div>`;
        });
        root.querySelector('#frGrid').innerHTML = `<div class="pt-filters"><select class="select" id="frWeek" aria-label="Tuần">${[0, 1, 2, 3].map((w) => { const a = addDays(fromIso(start), w * 7); return `<option value="${w}" ${w === week ? 'selected' : ''}>${w ? '' : 'Tuần này, '}${dayMonth(a)} đến ${dayMonth(addDays(a, 6))}</option>`; }).join('')}</select>
            <select class="select" id="frMin" aria-label="Thời lượng">${[30, 60, 90, 120, 180].map((n) => `<option value="${n}" ${n === min ? 'selected' : ''}>Ít nhất ${n} phút</option>`).join('')}</select></div>
            <div class="fr-scale small muted" aria-hidden="true"><span>6h</span><span>10h</span><span>14h</span><span>18h</span><span>22h</span></div>${rows.join('') || '<p class="muted">Tuần này đã hết.</p>'}`;
        renderIcons(root);
        root.querySelector('#frBusy').onclick = () => busyEditor(() => renderFree(root, navigate));
        root.querySelector('#frWeek').onchange = (e) => { week = Number(e.target.value); draw(); };
        root.querySelector('#frMin').onchange = (e) => { min = Number(e.target.value); draw(); };
        root.querySelectorAll('[data-on]').forEach((b) => { b.onclick = async () => { friends[b.dataset.on].on = !friends[b.dataset.on].on; await save(); draw(); }; });
        root.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = async () => { friends.splice(Number(b.dataset.rm), 1); await save(); draw(); }; });
        root.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => meet(...b.dataset.pick.split('|')); });
    };
    const meet = (date, from, to) => openModal({
        title: 'Hẹn nhóm vào giờ này',
        html: `<form id="mtForm" class="stack"><div class="field"><label>Việc</label><input class="input" name="title" required maxlength="80" value="Họp nhóm"></div>
            <div class="form-grid"><div class="field"><label>Từ</label><input class="input tabular" type="time" name="from" required value="${from}"></div><div class="field"><label>Đến</label><input class="input tabular" type="time" name="to" required value="${to}"></div></div>
            <div class="field"><label>Ở đâu</label><input class="input" name="place" maxlength="80" placeholder="Thư viện, phòng A5-201, Google Meet"></div><button class="btn btn-primary">Thêm vào lịch của tôi</button></form>`,
        onMount(m) {
            m.querySelector('#mtForm').onsubmit = async (e) => {
                e.preventDefault();
                const f = Object.fromEntries(new FormData(e.target));
                if (f.to <= f.from) return toast('Giờ kết thúc phải sau giờ bắt đầu.', 'warning');
                await putItem('reminders', { title: f.title.trim(), description: f.place.trim(), subject: f.place.trim(), category: 'group_project', dueDate: `${date}T${f.from}`, endTime: f.to, priority: 'medium', isCompleted: false, notificationSettings: { leads: ['3h', '30m'] } });
                m.querySelector('[data-modal-close]').click();
                toast('Đã thêm. Nhớ nhắn giờ này cho cả nhóm.', 'success');
            };
        },
    });
    root.querySelector('#frShare').onclick = () => openModal({
        title: 'Gửi giờ rảnh của tôi',
        html: `<div class="stack"><div class="field"><label>Tên bạn bè nhìn thấy</label><input class="input" id="frName" maxlength="40" value="${esc(me)}" placeholder="Tên của bạn"></div>
            <img id="frQr" alt="Mã QR giờ rảnh" class="fr-qr"><p class="small muted" style="margin:0;">Bạn bè quét mã này bằng máy ảnh, hoặc nhận liên kết qua Zalo.</p><button class="btn btn-primary" id="frSend">${icon('share-2')} Gửi liên kết</button></div>`,
        onMount(m) {
            const name = m.querySelector('#frName');
            const qr = () => { const q = window.qrcode(0, 'L'); q.addData(link(name.value.trim())); q.make(); m.querySelector('#frQr').src = q.createDataURL(4, 12); };
            qr();
            name.oninput = qr;
            m.querySelector('#frSend').onclick = async () => { if (await shareLink(link(name.value.trim()), 'Giờ rảnh của tôi') === 'copied') toast('Đã chép liên kết. Dán vào Zalo để gửi.', 'success'); };
        },
    });
    root.querySelector('#frAdd').onclick = () => openModal({
        title: 'Thêm giờ rảnh của bạn',
        html: '<form id="flForm" class="stack"><div class="field"><label>Liên kết bạn gửi</label><textarea class="textarea" name="link" rows="4" required placeholder="https://…/#free?n=…"></textarea></div><button class="btn btn-primary">Thêm</button></form>',
        onMount(m) {
            m.querySelector('#flForm').onsubmit = async (e) => {
                e.preventDefault();
                const f = readFree(e.target.link.value.trim());
                if (!f) return toast('Đây không phải liên kết giờ rảnh, hoặc liên kết bị thiếu.', 'warning');
                await add(f);
                m.querySelector('[data-modal-close]').click();
                draw();
            };
        },
    });
    draw();
}
