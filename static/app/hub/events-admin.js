/** Đăng và theo dõi hoạt động, tổng hợp tham gia, chuyên cần sinh hoạt lớp. Dùng cho Nhà trường và giảng viên. */
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { localIso } from './agenda.js';
import { downloadCsv } from './conduct.js';
import { dateVn, hubApi } from './data.js';
import { ACTIVITY_TYPES } from './drl-rubric.js';
import { termOf, termsAround, timeText } from './events-core.js';
import { barRows, card, empty, whenVn } from './portal-ui.js';
import { codeStage, showCode } from './rollcall.js';

const TYPES = ACTIVITY_TYPES.filter((t) => !['award', 'certificate'].includes(t.id));
const who = (ev) => (ev.classes.length ? `Lớp ${ev.classes.join(', ')}` : ev.faculty ? `Khoa ${ev.faculty}` : 'Toàn trường');
const clean = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);

/** classes: lớp giảng viên phụ trách. Nhà trường thì để null và chọn được toàn trường, khoa, lớp. */
export async function eventsTab(body, go, { classes = null, params = {} } = {}) {
    if (params.view === 'sum') return summary(body, go, params);
    if (params.id) return detail(body, go, await hubApi(`events/${params.id}`), classes);
    const data = await hubApi('events/manage');
    const KINDS = { next: ['Sắp tới', (e) => !e.over && e.status === 'open'], past: ['Đã xong', (e) => e.over && e.status === 'open'], off: ['Đã hủy', (e) => e.status === 'cancelled'] };
    let kind = 'next';
    body.innerHTML = `<section class="card"><div class="row-between" style="flex-wrap:wrap;gap:10px;"><div class="qk-kinds" role="group" aria-label="Lọc">${Object.entries(KINDS).map(([k, [n, test]]) => `<button class="chip" data-kind="${k}">${n}: ${data.events.filter(test).length}</button>`).join('')}</div>
        <div class="row"><button class="btn btn-soft btn-sm" id="evSum">${icon('chart-column')} Tổng hợp tham gia</button><button class="btn btn-primary btn-sm" id="evNew">${icon('plus')} Đăng hoạt động</button></div></div><div id="evRows" style="margin-top:8px;"></div></section>`;
    const draw = () => {
        const rows = data.events.filter(KINDS[kind][1]);
        if (kind === 'next') rows.reverse();
        body.querySelectorAll('[data-kind]').forEach((b) => b.classList.toggle('active', b.dataset.kind === kind));
        const box = body.querySelector('#evRows');
        box.innerHTML = rows.map((e) => `<button class="pt-row" data-ev="${esc(e.id)}"><span><strong>${esc(e.title)}</strong> ${e.checking ? '<span class="badge badge-green">Đang điểm danh</span>' : ''}<br><span class="small muted">${timeText(e)}, ${esc(e.place)}. ${esc(who(e))}</span><br><span class="small">${e.over ? `${e.present} người tham gia, ${e.joined} đã đăng ký` : `${e.joined}${e.capacity ? ` trên ${e.capacity} chỗ` : ' đăng ký'}${e.waiting ? `, ${e.waiting} đang chờ` : ''}`}</span></span>${icon('chevron-right')}</button>`).join('')
            || empty({ next: 'Chưa có hoạt động sắp tới', past: 'Chưa có hoạt động nào đã xong', off: 'Không có hoạt động bị hủy' }[kind], kind === 'next' ? 'Đăng một hoạt động, sinh viên được báo và đăng ký ngay trong app.' : 'Mục này sẽ tự cập nhật.');
        renderIcons(box);
        box.querySelectorAll('[data-ev]').forEach((b) => { b.onclick = () => go('events', { id: b.dataset.ev }); });
    };
    body.querySelectorAll('[data-kind]').forEach((b) => { b.onclick = () => { kind = b.dataset.kind; draw(); }; });
    body.querySelector('#evSum').onclick = () => go('events', { view: 'sum' });
    body.querySelector('#evNew').onclick = () => form({ classes, data, done: (ev) => go('events', { id: ev.id }) });
    draw();
    renderIcons(body);
}

/** old: đang sửa. copy: lấy nội dung cũ để đăng một lần mới, ngày giờ phải chọn lại. */
function form({ old = null, copy = null, classes, data, done }) {
    const from = old || copy || {};
    const scope = from.classes?.length ? 'classes' : from.faculty ? 'faculty' : 'all';
    const tomorrow = localIso(new Date(Date.now() + 864e5));
    const start = old?.start || `${tomorrow}T08:00`;
    const val = (k) => esc(from[k] ?? '');
    openModal({
        title: old ? 'Sửa hoạt động' : 'Đăng hoạt động', wide: true,
        html: `<form id="evForm" class="stack"><div class="field"><label for="efT">Tên hoạt động *</label><input class="input" id="efT" name="title" required maxlength="160" value="${val('title')}" placeholder="Ngày hội Nghiệp vụ sư phạm"></div>
            <div class="form-grid"><div class="field"><label for="efK">Loại</label><select class="select" id="efK" name="type">${TYPES.map((t) => `<option value="${t.id}" ${t.id === (from.type || 'volunteer') ? 'selected' : ''}>${t.label}</option>`).join('')}</select></div>
            <div class="field"><label for="efO">Đơn vị tổ chức *</label><input class="input" id="efO" name="org" required maxlength="120" value="${val('org') || esc(data?.unit || '')}" placeholder="Đoàn Trường"></div>
            <div class="field"><label for="efS">Bắt đầu *</label><input class="input" id="efS" name="start" type="datetime-local" required value="${start}"></div>
            <div class="field"><label for="efE">Kết thúc *</label><input class="input" id="efE" name="end" type="datetime-local" required value="${old?.end || `${tomorrow}T11:00`}"></div>
            <div class="field"><label for="efP">Địa điểm *</label><input class="input" id="efP" name="place" required maxlength="160" value="${val('place')}" placeholder="Hội trường A5"></div>
            <div class="field"><label for="efH">Tính vào học kỳ</label><select class="select" id="efH" name="term"></select></div>
            <div class="field"><label for="efD">Hạn đăng ký, để trống là tới lúc bắt đầu</label><input class="input" id="efD" name="deadline" type="datetime-local" value="${old?.deadline || ''}"></div>
            <div class="field"><label for="efC">Số chỗ, để trống là không giới hạn</label><input class="input" id="efC" name="capacity" type="number" min="1" max="20000" value="${from.capacity || ''}"></div></div>
            ${classes ? `<fieldset class="ev-pick"><legend>Lớp được đăng ký</legend>${classes.map((c) => `<label class="chip"><input type="checkbox" name="cls" value="${esc(c)}" ${!from.classes || from.classes.includes(c) ? 'checked' : ''}> ${esc(c)}</label>`).join('')}</fieldset>`
        : `<div class="form-grid"><div class="field"><label for="efW">Ai được đăng ký</label><select class="select" id="efW" name="scope"><option value="all">Sinh viên toàn trường</option><option value="faculty">Một khoa</option><option value="classes">Một số lớp</option></select></div>
            <div class="field" data-when="faculty"><label for="efF">Khoa</label><input class="input" id="efF" name="faculty" maxlength="80" list="efFs" value="${val('faculty')}"><datalist id="efFs">${(data?.faculties || []).map((f) => `<option value="${esc(f)}">`).join('')}</datalist></div>
            <div class="field" data-when="classes"><label for="efL">Các lớp, cách nhau bằng dấu phẩy</label><input class="input" id="efL" name="list" value="${esc((from.classes || []).join(', '))}" placeholder="24SPT1, 24SPT2"></div></div>`}
            <div class="field"><label for="efX">Nội dung, yêu cầu, người liên hệ</label><textarea class="textarea" id="efX" name="text" rows="4" maxlength="2000">${val('text')}</textarea></div>
            ${old && (old.joined || old.waiting) ? '<p class="small muted" style="margin:0;">Đổi giờ hoặc địa điểm thì người đã đăng ký được báo.</p>' : ''}
            <button class="btn btn-primary" style="justify-self:end;">${old ? 'Lưu thay đổi' : 'Đăng'}</button></form>`,
        onMount(m) {
            const f = m.querySelector('#evForm');
            const el = f.elements;
            const terms = (chosen) => { const at = el.start.value || start; const all = termsAround(at); const pick = all.includes(chosen) ? chosen : termOf(at); el.term.innerHTML = all.map((t) => `<option ${t === pick ? 'selected' : ''}>${t}</option>`).join(''); };
            terms(old?.term);
            let gap = Math.max(0, new Date(el.end.value) - new Date(el.start.value));
            const local = (d) => `${localIso(d)}T${d.toTimeString().slice(0, 5)}`;
            el.start.onchange = () => { if (!el.start.value) return; terms(); el.end.value = local(new Date(new Date(el.start.value).getTime() + gap)); };
            el.end.onchange = () => { gap = Math.max(0, new Date(el.end.value) - new Date(el.start.value)) || gap; };
            if (el.scope) {
                const show = () => m.querySelectorAll('[data-when]').forEach((b) => { const on = b.dataset.when === el.scope.value; b.hidden = !on; b.querySelector('input').required = on; });
                el.scope.value = scope;
                el.scope.onchange = show;
                show();
            }
            f.onsubmit = async (e) => {
                e.preventDefault();
                const v = Object.fromEntries(new FormData(f));
                const body = { title: v.title, type: v.type, org: v.org, start: v.start, end: v.end, place: v.place, term: v.term, deadline: v.deadline, text: v.text, capacity: Number(v.capacity) || 0,
                    classes: classes ? new FormData(f).getAll('cls') : v.scope === 'classes' ? v.list.split(/[,;\s]+/).filter(Boolean) : [], faculty: v.scope === 'faculty' ? v.faculty : '' };
                const btn = f.querySelector('.btn-primary');
                btn.disabled = true;
                try {
                    const ev = await hubApi(old ? `events/${old.id}` : 'events', { method: 'POST', body });
                    closeModal();
                    toast(old ? 'Đã lưu.' : 'Đã đăng. Sinh viên được báo trong app.', 'success');
                    done(ev);
                } catch (ex) { toast(ex.message, 'error', 5000); btn.disabled = false; }
            };
        },
    });
}

function detail(body, go, first, classes) {
    let ev = first;
    let filter = 'all';
    let q = '';
    let timer = 0;
    const url = `events/${ev.id}`;
    const call = async (more, text) => {
        try { ev = await hubApi(url, { method: 'POST', body: more }); if (text) toast(text, 'success'); paint(); return ev; } catch (e) { toast(e.message, 'error', 5000); return null; }
    };
    const FILTERS = { all: ['Tất cả', () => true], present: ['Đã tham gia', (p) => p.state === 'present'], left: ['Chưa điểm danh', (p) => p.state !== 'present' && !p.waiting], wait: ['Đang chờ chỗ', (p) => p.waiting && p.state !== 'present'] };

    function paint() {
        const off = ev.status === 'cancelled';
        body.innerHTML = `<button class="btn btn-soft btn-sm" id="evBack">${icon('arrow-left')} Mọi hoạt động</button><div class="pt-split ${ev.checking ? 'ev-live' : ''}" style="margin-top:12px;"><div class="stack">
            <section class="card stack"><div class="row-between" style="align-items:flex-start;gap:10px;"><h2 class="ev-title">${esc(ev.title)}</h2>${off ? '<span class="badge badge-red">Đã hủy</span>' : ''}</div>
                ${off ? `<p style="margin:0;">Lý do: ${esc(ev.reason)}</p>` : ''}<p class="muted" style="margin:0;">${timeText(ev)}<br>${esc(ev.place)}<br>${esc(ev.org)}. ${esc(who(ev))}. ${esc(ev.term)}.</p>
                ${ev.text ? `<details><summary class="small">Nội dung đã đăng</summary><p class="ev-text">${esc(ev.text)}</p></details>` : ''}
                <div class="row">${off ? '' : `<button class="btn btn-soft btn-sm" id="evEdit">${icon('pencil')} Sửa</button>`}<button class="btn btn-soft btn-sm" id="evCopy">${icon('copy')} Đăng lần nữa</button>${off || ev.present ? '' : '<button class="btn btn-outline btn-sm" id="evCancel">Hủy hoạt động</button>'}${off || !ev.people.length ? '<button class="btn btn-danger btn-sm" id="evDel">Xóa</button>' : ''}</div></section>
            <section class="card"><div class="row-between" style="flex-wrap:wrap;gap:8px;"><div class="qk-kinds" role="group" aria-label="Lọc danh sách">${Object.entries(FILTERS).map(([k, [n]]) => `<button class="chip ${filter === k ? 'active' : ''}" data-filter="${k}">${n} <span data-n="${k}"></span></button>`).join('')}</div>
                ${ev.people.length ? `<button class="btn btn-sm btn-soft" id="evCsv">${icon('download')} Tải danh sách</button>` : ''}</div><input class="input" type="search" id="evFind" value="${esc(q)}" placeholder="Tìm tên, mã sinh viên, lớp" aria-label="Tìm trong danh sách" style="margin:10px 0;"><div id="evPeople" class="ev-people"></div></section></div>
            ${off ? '' : `<section class="card rc-stage"><strong>Điểm danh</strong>${ev.checking ? codeStage('Mở app, vào Hoạt động và sự kiện rồi nhập mã, hoặc quét mã QR bằng máy ảnh.') : '<p class="small muted" style="margin:0;">Khi bắt đầu, mở nhận mã rồi chiếu lên màn hình. Người không đăng ký trước vẫn điểm danh được.</p>'}
                <p class="rc-count"><b class="tabular" id="evN">${ev.present}</b> người tham gia</p>
                ${ev.checking ? `<span class="small muted">Nhận mã tới ${whenVn(ev.until).slice(0, 5)}</span><button class="btn btn-primary btn-sm" id="evShut">Đóng điểm danh</button>` : `<div class="row" style="justify-content:center;"><select class="select" id="evMin" aria-label="Nhận mã trong" style="width:auto;">${[10, 20, 30, 60, 120].map((n) => `<option value="${n}" ${n === 20 ? 'selected' : ''}>${n} phút</option>`).join('')}</select><button class="btn btn-primary" id="evStart">Mở điểm danh</button></div>`}
                <button class="btn btn-soft btn-sm" id="evPaste">${icon('clipboard-paste')} Dán danh sách đã dự</button></section>`}</div>`;
        const on = (id, fn) => body.querySelector(id)?.addEventListener('click', fn);
        on('#evBack', () => { clearTimeout(timer); go('events'); });
        on('#evEdit', async () => form({ old: ev, classes, data: classes ? null : await hubApi('events/manage').catch(() => null), done: (next) => { ev = next; paint(); } }));
        on('#evCopy', async () => form({ copy: ev, classes, data: classes ? null : await hubApi('events/manage').catch(() => null), done: (next) => go('events', { id: next.id }) }));
        on('#evCancel', cancel);
        on('#evDel', async () => {
            if (!await confirmDialog('Xóa hoạt động?', 'Hoạt động và danh sách đăng ký mất hẳn, không lấy lại được.', 'Xóa', true)) return;
            try { await hubApi(url, { method: 'DELETE' }); toast('Đã xóa.', 'success'); go('events'); } catch (e) { toast(e.message, 'error', 5000); }
        });
        on('#evStart', () => call({ checkin: Number(body.querySelector('#evMin').value) }));
        on('#evShut', () => call({ checkin: 0 }, 'Đã đóng điểm danh.'));
        on('#evPaste', paste);
        on('#evCsv', () => downloadCsv(`hoat-dong-${clean(ev.title)}.csv`, [['Mã SV', 'Họ tên', 'Lớp', 'Kết quả', 'Ghi nhận lúc', 'Đăng ký lúc', 'Ghi chú'], ...ev.people.map((p) => [p.studentId, p.name, p.className, p.state === 'present' ? 'Đã tham gia' : p.waiting ? 'Đang chờ chỗ' : ev.over ? 'Không tham gia' : 'Đã đăng ký', whenVn(p.markAt), p.walkIn ? '' : whenVn(p.at), p.walkIn ? 'Không đăng ký trước' : ''])]));
        body.querySelectorAll('[data-filter]').forEach((b) => { b.onclick = () => { filter = b.dataset.filter; body.querySelectorAll('[data-filter]').forEach((x) => x.classList.toggle('active', x === b)); fill(); }; });
        body.querySelector('#evFind').oninput = (e) => { q = e.target.value.trim().toLowerCase(); fill(); };
        fill();
        renderIcons(body);
        tick();
    }

    function fill() {
        const box = body.querySelector('#evPeople');
        const rows = ev.people.filter(FILTERS[filter][1]).filter((p) => !q || `${p.name} ${p.studentId} ${p.className}`.toLowerCase().includes(q));
        body.querySelectorAll('[data-n]').forEach((s) => { s.textContent = ev.people.filter(FILTERS[s.dataset.n][1]).length; });
        const n = body.querySelector('#evN');
        if (n) n.textContent = ev.present;
        box.innerHTML = rows.slice(0, 300).map((p) => `<button class="pt-row" data-who="${esc(p.studentId)}" ${ev.status === 'cancelled' ? 'disabled' : ''}><span><strong>${esc(p.name)}</strong><br><span class="small muted">${esc([p.studentId, p.className].filter(Boolean).join(', '))}${p.markAt ? `, ${whenVn(p.markAt)}${p.by ? `, ${esc(p.by)} ghi` : ''}` : ''}${p.walkIn ? ', không đăng ký trước' : ''}</span></span>${p.state === 'present' ? '<span class="badge badge-green">Đã tham gia</span>' : p.waiting ? '<span class="badge badge-yellow">Chờ chỗ</span>' : `<span class="badge badge-muted">${ev.over ? 'Không tham gia' : 'Đã đăng ký'}</span>`}</button>`).join('')
            + (rows.length > 300 ? `<p class="small muted">Đang hiện 300 trên ${rows.length} người. Dùng ô tìm, hoặc tải danh sách.</p>` : '') || `<p class="muted small">${ev.people.length ? 'Không có ai trong nhóm này.' : 'Chưa có ai đăng ký.'}</p>`;
        box.querySelectorAll('[data-who]').forEach((b) => { b.onclick = () => mark(ev.people.find((p) => p.studentId === b.dataset.who)); });
        if (ev.checking) showCode(body, ev, `#events?id=${ev.id}&code=${ev.code}`);
    }

    // Hỏi lại mỗi 5 giây khi đang điểm danh, và ngay khi mã vừa đổi. Rời trang thì dừng.
    function tick() {
        clearTimeout(timer);
        if (!ev.checking) return;
        timer = setTimeout(async () => {
            if (!body.isConnected || !body.querySelector('#rcCode')) return;
            if (!document.hidden) {
                try { const next = await hubApi(url); const shut = ev.checking !== next.checking; ev = next; if (shut) { paint(); return; } fill(); } catch { /* mất mạng thì lần sau hỏi lại */ }
            }
            tick();
        }, Math.min(5, ev.left + 0.3) * 1000);
    }

    async function mark(p) {
        const was = p.state === 'present';
        if (!await confirmDialog(p.name, was ? `Bỏ ghi nhận tham gia của ${p.name} (${p.studentId})?` : `Ghi ${p.name} (${p.studentId}) đã tham gia hoạt động này?`, was ? 'Bỏ ghi nhận' : 'Ghi đã tham gia', was)) return;
        call({ studentId: p.studentId, state: was ? '' : 'present' });
    }

    function paste() {
        openModal({
            title: 'Dán danh sách đã dự',
            html: `<form id="evIds" class="stack"><p class="small muted" style="margin:0;">Dán cột mã sinh viên từ Excel hoặc tờ ký tên. Mỗi dòng một mã, cột khác đi kèm cũng được.</p><textarea class="textarea" name="ids" rows="8" required aria-label="Mã sinh viên"></textarea><button class="btn btn-primary">Ghi đã tham gia</button></form>`,
            onMount(m) {
                m.querySelector('form').onsubmit = async (e) => {
                    e.preventDefault();
                    const ids = readIds(e.target.elements.ids.value);
                    if (!ids.length) { toast('Không thấy mã sinh viên nào.', 'warning'); return; }
                    const got = await call({ present: ids });
                    if (!got) return;
                    closeModal();
                    if (!got.unknown.length) { toast(`Đã ghi ${got.marked} sinh viên.`, 'success'); return; }
                    openModal({ title: `Đã ghi ${got.marked} sinh viên`, html: `<p>${got.unknown.length} mã không có trong dữ liệu Nhà trường đã nhập nên chưa ghi được:</p><p class="tabular" style="overflow-wrap:anywhere;">${got.unknown.map(esc).join(', ')}</p>` });
                };
            },
        });
    }

    function cancel() {
        openModal({
            title: 'Hủy hoạt động',
            html: `<form class="stack"><p style="margin:0;">${ev.people.length ? `${ev.people.length} người đã đăng ký sẽ được báo kèm lý do.` : 'Hoạt động sẽ không còn hiện với sinh viên.'} Không mở lại được.</p><div class="field"><label for="ecR">Lý do</label><input class="input" id="ecR" name="reason" required maxlength="200" placeholder="Dời sang tuần sau vì mưa bão"></div><button class="btn btn-danger">Hủy hoạt động</button></form>`,
            onMount(m) { m.querySelector('form').onsubmit = async (e) => { e.preventDefault(); if (await call({ cancel: e.target.elements.reason.value }, 'Đã hủy.')) closeModal(); }; },
        });
    }
    paint();
}

/** Mã sinh viên trong đoạn dán: từ đầu tiên có số và dài từ 5 ký tự trên mỗi dòng. Bỏ số thứ tự và tên. */
export function readIds(text) {
    return [...new Set(text.split(/\r?\n/).flatMap((line) => {
        const words = line.split(/[\s,;|]+/).filter((w) => /^[a-z0-9.\-_]{5,20}$/i.test(w) && /\d/.test(w) && !/^\d{1,2}[-.]\d/.test(w));
        // Một dòng toàn mã cách nhau bằng dấu phẩy thì lấy hết.
        return words.length > 1 && words.length === line.split(/[\s,;|]+/).filter(Boolean).length ? words : words.slice(0, 1);
    }).map((w) => w.toUpperCase()))];
}

async function summary(body, go, params) {
    const r = await hubApi(`events/summary${params.term ? `?term=${encodeURIComponent(params.term)}` : ''}`);
    const by = new Map();
    r.people.forEach((p) => by.set(p.className, (by.get(p.className) || 0) + 1));
    const rows = [...new Set([...by.keys(), ...Object.keys(r.sizes)])].filter(Boolean).map((c) => ({ c, n: by.get(c) || 0, size: r.sizes[c] || 0 }));
    const pct = (x) => (x.size ? Math.min(100, Math.round((x.n / x.size) * 100)) : 0);
    body.innerHTML = `<button class="btn btn-soft btn-sm" id="evBack">${icon('arrow-left')} Mọi hoạt động</button>
        ${r.terms.length ? `<section class="card" style="margin:12px 0 16px;"><div class="row-between" style="flex-wrap:wrap;gap:10px;"><div class="field"><label for="esT">Học kỳ</label><select class="select" id="esT">${r.terms.map((t) => `<option ${t === r.term ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
            <span>${r.events} hoạt động, ${r.people.length} sinh viên đã tham gia</span><button class="btn btn-soft btn-sm" id="esCsv" ${r.people.length ? '' : 'disabled'}>${icon('download')} Tải bảng</button></div></section>
        <div class="pt-split">${card('Từng sinh viên', r.people.length ? `<input class="input" type="search" id="esQ" placeholder="Tìm tên, mã sinh viên, lớp" aria-label="Tìm sinh viên" style="margin-bottom:8px;"><div id="esRows" class="ev-people"></div>` : empty('Chưa có ai tham gia', 'Điểm danh xong một hoạt động của học kỳ này thì bảng sẽ có số liệu.'))}
        ${card('Tỷ lệ tham gia theo lớp', rows.length ? barRows(rows.sort((a, b) => pct(b) - pct(a)).slice(0, 20).map((x) => ({ label: x.c, value: pct(x), tip: `${x.n} trên ${x.size} sinh viên` })), { suffix: '%' }) : empty('Chưa có dữ liệu lớp', 'Nhà trường nhập danh sách lớp thì biểu đồ sẽ hiện.'))}</div>` : `<section class="card" style="margin-top:12px;">${empty('Chưa có hoạt động nào', 'Đăng hoạt động và điểm danh thì bảng tổng hợp sẽ có số liệu.')}</section>`}`;
    body.querySelector('#evBack').onclick = () => go('events');
    body.querySelector('#esT')?.addEventListener('change', (e) => go('events', { view: 'sum', term: e.target.value }));
    body.querySelector('#esCsv')?.addEventListener('click', () => downloadCsv(`tham-gia-${clean(r.term)}.csv`, [['Mã SV', 'Họ tên', 'Lớp', 'Số hoạt động', 'Các hoạt động'], ...r.people.map((p) => [p.studentId, p.name, p.className, p.titles.length, p.titles.join('; ')])]));
    const find = body.querySelector('#esQ');
    const draw = () => {
        const q = find.value.trim().toLowerCase();
        const list = r.people.filter((p) => !q || `${p.name} ${p.studentId} ${p.className}`.toLowerCase().includes(q));
        body.querySelector('#esRows').innerHTML = list.slice(0, 200).map((p) => `<div class="pt-row"><span><strong>${esc(p.name)}</strong> <span class="small muted tabular">${esc([p.studentId, p.className].filter(Boolean).join(', '))}</span><br><span class="small muted">${esc(p.titles.join('. '))}</span></span><strong class="tabular">${p.titles.length}</strong></div>`).join('') || '<p class="muted small">Không có ai khớp.</p>';
    };
    if (find) { find.oninput = draw; draw(); }
    renderIcons(body);
}

/** Nhà trường xem lớp nào sinh hoạt đều, ai vắng nhiều. Số liệu lấy từ các buổi giảng viên đã đóng. */
export async function rollsReport(body) {
    const r = await hubApi('admin/rolls');
    const pct = (c) => (c.seats ? Math.round(((c.present + c.excused) / c.seats) * 100) : 0);
    const rows = [...r.classes].sort((a, b) => pct(a) - pct(b));
    body.innerHTML = rows.length ? `<section class="card"><div class="row-between" style="flex-wrap:wrap;gap:8px;"><p class="muted" style="margin:0;">Lớp có tỷ lệ thấp đứng trước. Vắng có phép không bị tính là vắng.</p><button class="btn btn-sm btn-soft" id="rrCsv">${icon('download')} Tải bảng</button></div>
        <div class="table-wrap"><table class="data-table pt-table"><thead><tr><th>Lớp</th><th>Số buổi</th><th>Tỷ lệ</th><th>Buổi gần nhất</th><th>Giảng viên</th><th>Vắng từ 2 buổi</th></tr></thead><tbody>${rows.map((c) => `<tr><td><strong>${esc(c.className)}</strong></td><td class="tabular">${c.rolls}</td><td class="tabular"><strong>${pct(c)}%</strong></td><td class="tabular">${dateVn(localIso(new Date(c.last)))}</td><td>${esc(c.by)}</td><td>${c.away.length ? `<details><summary>${c.away.length} sinh viên</summary>${c.away.map((a) => `<div class="small">${esc(a.name)}, ${esc(a.studentId)}: ${a.times} buổi</div>`).join('')}</details>` : 'Không có'}</td></tr>`).join('')}</tbody></table></div></section>
        ${r.none.length ? `<section class="card" style="margin-top:16px;"><strong>${r.none.length} lớp chưa điểm danh buổi nào trong app</strong><p class="muted" style="margin:6px 0 0;">${r.none.map(esc).join(', ')}</p></section>` : ''}`
        : `<section class="card">${empty('Chưa có buổi nào', 'Giảng viên mở điểm danh sinh hoạt lớp ở cổng của mình, đóng buổi xong thì số liệu hiện ở đây.')}</section>`;
    body.querySelector('#rrCsv')?.addEventListener('click', () => downloadCsv('chuyen-can-sinh-hoat-lop.csv', [['Lớp', 'Số buổi', 'Tỷ lệ có mặt hoặc có phép (%)', 'Buổi gần nhất', 'Giảng viên', 'Vắng từ 2 buổi'], ...rows.map((c) => [c.className, c.rolls, pct(c), dateVn(localIso(new Date(c.last))), c.by, c.away.map((a) => `${a.name} (${a.studentId}): ${a.times}`).join('; ')])]));
}
