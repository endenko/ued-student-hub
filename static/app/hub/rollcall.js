/** Điểm danh sinh hoạt lớp. Giảng viên chiếu mã đổi mỗi 40 giây, sinh viên đăng nhập rồi nhập mã. */
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { downloadCsv } from './conduct.js';
import { hubApi, webOrigin } from './data.js';
import { empty, whenVn } from './portal-ui.js';
import { getSession } from './session.js';

const STATE = { present: ['Có mặt', 'green'], excused: ['Có phép', 'yellow'], absent: ['Vắng', 'red'] };
const badge = (s) => `<span class="badge badge-${STATE[s][1]}">${STATE[s][0]}</span>`;
const spaced = (code) => `${code.slice(0, 3)} ${code.slice(3)}`;

// ---------- sinh viên ----------
export async function renderRollcall(root, navigate, params = {}) {
    const code = String(params.code || '').replace(/\D/g, '').slice(0, 6);
    if (location.hash.includes('code=')) history.replaceState(history.state, '', '#rollcall');
    const hero = '<section class="hero-blue"><h1 class="hero-title">Điểm danh lớp</h1><p class="small" style="margin:6px 0 0;opacity:.92;">Nhập mã giảng viên đang chiếu trong giờ sinh hoạt.</p></section>';
    const session = getSession();
    if (session?.account.role !== 'student') {
        root.innerHTML = `${hero}<section class="card stack"><strong>Đăng nhập bằng tài khoản sinh viên để điểm danh</strong><p class="muted" style="margin:0;">Nhờ vậy giảng viên biết đúng là bạn. Mã đổi liên tục, đăng nhập xong bạn nhập mã mới nhất.</p><button class="btn btn-primary" id="go">Đăng nhập</button></section>`;
        root.querySelector('#go').onclick = () => navigate('login', { role: 'student' });
        return;
    }
    let data;
    try { data = await hubApi('rolls'); } catch (e) { root.innerHTML = `${hero}<div class="card error-strip">${esc(e.message)}</div>`; return; }
    const live = data.rolls.find((r) => r.open);
    const past = data.rolls.filter((r) => !r.open);
    const count = (s) => past.filter((r) => r.state === s).length;
    root.innerHTML = `${hero}
        ${live && live.state ? `<section class="card rc-done">${icon('badge-check')}<span><strong>${live.state === 'present' ? 'Bạn đã có mặt' : `Giảng viên ghi: ${STATE[live.state][0].toLowerCase()}`}</strong><br><span class="small muted">${esc(live.title)}, ${whenVn(live.createdAt)}</span></span></section>`
        : live ? `<form class="card stack" id="rcForm"><div><strong>${esc(live.title)}</strong><br><span class="small muted">${esc(live.by)} đang điểm danh lớp ${esc(data.className)}</span></div>
            <input class="input rc-input tabular" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required placeholder="000 000" aria-label="Mã điểm danh 6 số" value="${code ? spaced(code) : ''}">
            <button class="btn btn-primary">Điểm danh</button><p class="small muted" style="margin:0;">Mã đổi sau mỗi 40 giây. Hết pin hoặc mất mạng thì nhờ giảng viên ghi có mặt giúp.</p></form>`
        : `<section class="card stack"><strong>${data.className ? 'Lớp bạn chưa mở điểm danh' : 'Tài khoản của bạn chưa gắn với lớp nào'}</strong><p class="muted" style="margin:0;">${data.className ? 'Khi giảng viên mở, ô nhập mã sẽ hiện ở đây.' : 'Nhà trường nhập danh sách lớp xong thì bạn điểm danh được.'}</p><button class="btn btn-soft" id="rcAgain">${icon('refresh-cw')} Xem lại</button></section>`}
        <section class="card" style="margin-top:14px;"><div class="card-title"><span>Các buổi trước</span></div>
            ${past.length ? `<p class="small muted" style="margin:0 0 8px;">Có mặt ${count('present')} trên ${past.length} buổi${count('excused') ? `, có phép ${count('excused')}` : ''}${count('absent') ? `, vắng ${count('absent')}` : ''}.</p>${past.map((r) => `<div class="pt-row"><span><strong>${esc(r.title)}</strong><br><span class="small muted">${whenVn(r.createdAt)}</span></span>${badge(r.state)}</div>`).join('')}` : empty('Chưa có buổi nào', 'Buổi đã đóng sẽ nằm ở đây để bạn đối chiếu khi chấm rèn luyện.')}</section>`;
    renderIcons(root);
    root.querySelector('#rcAgain')?.addEventListener('click', () => navigate('rollcall'));
    const form = root.querySelector('#rcForm');
    if (!form) return;
    const send = async () => {
        const btn = form.querySelector('button');
        const value = form.code.value.replace(/\D/g, '');
        if (value.length !== 6) return toast('Mã có đủ 6 số.', 'warning');
        btn.disabled = true;
        try {
            await hubApi('rolls/checkin', { method: 'POST', body: { code: value } });
            toast('Đã điểm danh. Bạn có mặt.', 'success');
            navigate('rollcall');
        } catch (e) { toast(e.message, 'error', 5000); btn.disabled = false; form.code.select(); }
    };
    form.onsubmit = (e) => { e.preventDefault(); send(); };
    form.code.oninput = () => {
        const v = form.code.value.replace(/\D/g, '').slice(0, 6);
        form.code.value = v.length > 3 ? spaced(v) : v;
    };
    if (code.length === 6) send();
}

// ---------- giảng viên ----------
export async function rollTab(body, go, data, params = {}) {
    body.innerHTML = '<div class="card" role="status">Đang tải…</div>';
    try {
        if (params.id) return live(body, go, await hubApi(`rolls/${params.id}`));
        const { rolls } = await hubApi('rolls');
        list(body, go, data, rolls);
    } catch (e) { body.innerHTML = `<div class="card error-strip">${esc(e.message)}</div>`; }
}

function list(body, go, data, rolls) {
    body.innerHTML = `<div class="pt-split"><section class="card"><div class="card-title"><span>Các buổi điểm danh</span>${rolls.length ? `<button class="btn btn-sm btn-soft" id="rcCsv">${icon('download')} Tải bảng</button>` : ''}</div>
            ${rolls.map((r) => `<button class="pt-row" data-roll="${r.id}"><span><strong>${esc(r.title)}</strong> ${r.open ? '<span class="badge badge-green">Đang mở</span>' : ''}<br><span class="small muted">Lớp ${esc(r.className)}, ${whenVn(r.createdAt)}. Có mặt ${r.present} trên ${r.total}${r.excused ? `, có phép ${r.excused}` : ''}</span></span>${icon('chevron-right')}</button>`).join('') || empty('Chưa có buổi nào', 'Mở một buổi, chiếu mã lên màn hình, sinh viên nhập mã trong app.')}</section>
        <form class="card stack" id="rcNew"><strong>Mở điểm danh</strong>
            <div class="field"><label for="rcC">Lớp</label><select class="select" id="rcC" name="className">${data.classes.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
            <div class="field"><label for="rcT">Tên buổi</label><input class="input" id="rcT" name="title" maxlength="100" placeholder="Sinh hoạt lớp tháng này"></div>
            <div class="field"><label for="rcM">Nhận mã trong</label><select class="select" id="rcM" name="minutes">${[5, 10, 15, 30].map((n) => `<option value="${n}" ${n === 10 ? 'selected' : ''}>${n} phút</option>`).join('')}</select></div>
            <button class="btn btn-primary" ${data.classes.length ? '' : 'disabled'}>Mở và hiện mã</button>
            <p class="small muted" style="margin:0;">Mã đổi sau mỗi 40 giây nên khó gửi cho bạn vắng mặt, nhưng không chặn được hẳn. Nên nhìn qua số người trong phòng.</p></form></div>`;
    renderIcons(body);
    body.querySelectorAll('[data-roll]').forEach((b) => { b.onclick = () => go('rollcall', { id: b.dataset.roll }); });
    body.querySelector('#rcNew').onsubmit = async (e) => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(e.target));
        try { go('rollcall', { id: (await hubApi('rolls', { method: 'POST', body: { ...v, minutes: Number(v.minutes) } })).id }); } catch (ex) { toast(ex.message, 'error', 5000); }
    };
    body.querySelector('#rcCsv')?.addEventListener('click', async () => {
        try {
            const { rolls: full } = await hubApi('rolls?full=1');
            const name = body.querySelector('#rcC').value;
            const mine = full.filter((r) => r.className === name && !r.open).reverse();
            if (!mine.length) return toast(`Lớp ${name} chưa có buổi nào đã đóng.`, 'info');
            downloadCsv(`diem-danh-${name}.csv`, table(mine));
        } catch (ex) { toast(ex.message, 'error'); }
    });
}

/** Mỗi sinh viên một dòng, mỗi buổi một cột, cuối dòng là tổng. */
export function table(rolls) {
    const names = new Map(rolls.flatMap((r) => r.people.map((p) => [p.studentId, p.name])));
    const state = rolls.map((r) => new Map(r.people.map((p) => [p.studentId, p.state])));
    return [['Mã SV', 'Họ tên', ...rolls.map((r) => `${r.title} (${whenVn(r.createdAt)})`), 'Có mặt', 'Có phép', 'Vắng'],
        ...[...names].sort((a, b) => a[0].localeCompare(b[0])).map(([id, n]) => {
            const row = state.map((m) => m.get(id));
            return [id, n, ...row.map((s) => (s ? STATE[s][0] : '')), ...['present', 'excused', 'absent'].map((s) => row.filter((x) => x === s).length)];
        })];
}

export const codeStage = (hint) => `<div class="rc-code tabular" id="rcCode" aria-label="Mã điểm danh"></div><div class="rc-left"><i id="rcLeft"></i></div><img id="rcQr" class="fr-qr" alt="Mã QR để điểm danh"><p class="small muted" style="margin:0;">${hint}</p>`;

/** Hiện mã, thanh thời gian còn lại và mã QR của mã đó. */
export function showCode(box, { code, left, step }, link) {
    const el = box.querySelector('#rcCode');
    if (!el || !code) return;
    el.textContent = spaced(code);
    const bar = box.querySelector('#rcLeft');
    bar.style.transition = 'none';
    bar.style.width = `${(left / step) * 100}%`;
    void bar.offsetWidth;
    bar.style.transition = `width ${left}s linear`;
    bar.style.width = '0';
    const img = box.querySelector('#rcQr');
    if (!window.qrcode || img.dataset.code === code) return;
    const q = window.qrcode(0, 'M');
    q.addData(`${webOrigin()}/${link}`);
    q.make();
    img.src = q.createDataURL(5, 12);
    img.dataset.code = code;
}

function live(body, go, roll) {
    let filter = 'all';
    let timer = 0;
    const url = `rolls/${roll.id}`;
    const act = async (more) => { try { roll = await hubApi(url, { method: 'POST', body: more }); paint(); } catch (e) { toast(e.message, 'error'); } };
    const people = () => roll.people.filter((p) => filter === 'all' || p.state === filter);
    const rows = () => people().map((p) => `<button class="pt-row" data-who="${esc(p.studentId)}"><span><strong>${esc(p.name)}</strong><br><span class="small muted">${esc(p.studentId)}${p.at ? `, ${whenVn(p.at)}` : ''}${p.by ? `, ${esc(p.by)} ghi` : ''}</span></span>${badge(p.state)}</button>`).join('') || '<p class="muted small">Không có ai trong nhóm này.</p>';
    function paint() {
        body.innerHTML = `<button class="btn btn-soft btn-sm" id="rcBack">${icon('arrow-left')} Mọi buổi</button><div class="pt-split rc-live" style="margin-top:12px;"><section class="card rc-stage">
                <strong>${esc(roll.title)}</strong><span class="small muted">Lớp ${esc(roll.className)}, ${whenVn(roll.createdAt)}</span>
                ${roll.open ? codeStage('Mở app, vào Điểm danh lớp rồi nhập mã, hoặc quét mã QR bằng máy ảnh.') : '<p class="muted">Buổi này đã đóng.</p>'}
                <p class="rc-count"><b class="tabular" id="rcN">${roll.present}</b> trên ${roll.total} có mặt</p>
                <div class="row" style="justify-content:center;"><button class="btn btn-outline btn-sm" id="rcMore">${roll.open ? 'Thêm 5 phút' : 'Mở lại 5 phút'}</button>${roll.open ? '<button class="btn btn-primary btn-sm" id="rcShut">Đóng điểm danh</button>' : '<button class="btn btn-danger btn-sm" id="rcDel">Xóa buổi này</button>'}</div></section>
            <section class="card"><div class="qk-kinds" role="group" aria-label="Lọc">${[['all', 'Tất cả'], ...Object.entries(STATE).map(([k, [n]]) => [k, n])].map(([k, n]) => `<button class="chip ${filter === k ? 'active' : ''}" data-filter="${k}">${n} <span data-n="${k}"></span></button>`).join('')}</div><p class="small muted">Bấm vào một bạn để ghi tay.</p><div id="rcRows"></div></section></div>`;
        body.querySelector('#rcBack').onclick = () => { clearTimeout(timer); go('rollcall'); };
        body.querySelector('#rcMore').onclick = () => act({ minutes: 5 });
        body.querySelector('#rcShut')?.addEventListener('click', () => act({ close: true }));
        body.querySelector('#rcDel')?.addEventListener('click', async () => {
            if (!(await confirmDialog('Xóa buổi điểm danh', 'Kết quả của cả lớp ở buổi này sẽ mất, không lấy lại được.', 'Xóa', true))) return;
            try { await hubApi(url, { method: 'DELETE' }); toast('Đã xóa.', 'success'); go('rollcall'); } catch (e) { toast(e.message, 'error'); }
        });
        body.querySelectorAll('[data-filter]').forEach((b) => { b.onclick = () => { filter = b.dataset.filter; paint(); }; });
        fill();
        renderIcons(body);
        tick();
    }
    function fill() {
        body.querySelector('#rcN').textContent = roll.present;
        body.querySelectorAll('[data-n]').forEach((el) => { el.textContent = el.dataset.n === 'all' ? roll.total : roll[el.dataset.n]; });
        const list = body.querySelector('#rcRows');
        list.innerHTML = rows();
        list.querySelectorAll('[data-who]').forEach((b) => { b.onclick = () => mark(roll.people.find((p) => p.studentId === b.dataset.who)); });
        if (roll.open) showCode(body, roll, `#rollcall?code=${roll.code}`);
    }
    // Hỏi lại mỗi 5 giây, và ngay khi mã vừa đổi. Rời trang thì dừng.
    function tick() {
        clearTimeout(timer);
        if (!roll.open) return;
        timer = setTimeout(async () => {
            if (!body.isConnected || !body.querySelector('#rcCode')) return;
            if (!document.hidden) {
                try { const was = roll.open; roll = await hubApi(url); if (was !== roll.open) return paint(); fill(); } catch { /* mất mạng thì lần sau hỏi lại */ }
            }
            tick();
        }, Math.min(5, roll.left + 0.3) * 1000);
    }
    function mark(p) {
        openModal({
            title: p.name,
            html: `<div class="stack"><p class="small muted" style="margin:0;">${esc(p.studentId)}, đang ghi: ${STATE[p.state][0].toLowerCase()}</p>${Object.entries(STATE).map(([k, [n]]) => `<button class="btn ${k === p.state ? 'btn-primary' : 'btn-outline'}" data-set="${k}">${n}</button>`).join('')}</div>`,
            onMount(m) { m.querySelectorAll('[data-set]').forEach((b) => { b.onclick = () => { closeModal(); act({ studentId: p.studentId, state: b.dataset.set }); }; }); },
        });
    }
    paint();
}
