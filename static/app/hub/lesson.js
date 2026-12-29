/** Soạn giáo án theo khung Phụ lục IV Công văn 5512 (THCS, THPT) hoặc Phụ lục 3 Công văn 2345 (tiểu học), rồi tập giảng theo đồng hồ. */
import { deleteItem, getAll, getById, getProfile, putItem, uid } from '../db.js';
import { confirmDialog, esc, icon, renderIcons, toast } from '../ui.js';
import { fromIso, localIso } from './agenda.js';
import { dateVn, printPaper } from './data.js';

const act = (name, min) => ({ name, min, goal: '', content: '', product: '', steps: '' });
export const FRAMES = {
    thpt: { name: 'THCS, THPT', law: 'Công văn 5512, Phụ lục IV', period: 45, acts: () => [act('Mở đầu', 5), act('Hình thành kiến thức mới', 20), act('Luyện tập', 12), act('Vận dụng', 8)] },
    th: { name: 'Tiểu học', law: 'Công văn 2345, Phụ lục 3', period: 35, acts: () => [act('Khởi động, kết nối', 5), act('Hình thành kiến thức mới', 14), act('Luyện tập, thực hành', 11), act('Vận dụng, trải nghiệm', 5)] },
};
const HEAD = {
    thpt: [['knowledge', 'Về kiến thức', 'Học sinh nêu được, giải thích được điều gì'], ['skill', 'Về năng lực', 'Năng lực chung và năng lực riêng của môn'], ['virtue', 'Về phẩm chất', 'Chăm chỉ, trách nhiệm, trung thực'], ['tools', 'Thiết bị dạy học và học liệu', 'Máy chiếu, phiếu học tập, sách giáo khoa']],
    th: [['knowledge', 'Yêu cầu cần đạt', 'Học sinh làm được gì, vận dụng vào đâu, hình thành phẩm chất, năng lực nào'], ['tools', 'Đồ dùng dạy học', 'Tranh, thẻ số, bảng con']],
};
const FIELDS = [['goal', 'Mục tiêu'], ['content', 'Nội dung'], ['product', 'Sản phẩm'], ['steps', 'Tổ chức thực hiện']];
const total = (p) => p.acts.reduce((n, a) => n + (Number(a.min) || 0), 0);
const allowed = (p) => FRAMES[p.level].period * (Number(p.periods) || 1);
const mmss = (s) => `${s < 0 ? '+' : ''}${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`;
const lines = (t) => esc(t || '').replace(/\n/g, '<br>');

export async function renderLessons(root, navigate, params = {}) {
    if (params.id) {
        const plan = await getById('lesson_plans', params.id);
        if (plan) return params.run ? rehearse(root, navigate, plan) : edit(root, navigate, plan);
    }
    const plans = (await getAll('lesson_plans')).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    root.innerHTML = `<section class="hero-blue"><h1 class="hero-title">Giáo án và tập giảng</h1><p class="small" style="margin:6px 0 12px;opacity:.92;">Soạn theo khung của Bộ, tập giảng theo đồng hồ, in hoặc tải tệp Word.</p>
            <div class="row"><button class="btn btn-yellow" data-new="thpt">${icon('plus')} THCS, THPT</button><button class="hero-pill-btn" data-new="th">${icon('plus')} Tiểu học</button></div></section>
        <div class="stack">${plans.map((p) => `<article class="card row-between ls-card"><button data-open="${esc(p.planId)}"><strong>${esc(p.title || 'Giáo án chưa đặt tên')}</strong><span class="small muted">${[p.subject, p.cls && `lớp ${p.cls}`, dateVn(p.date), `${total(p)} phút`].filter(Boolean).map(esc).join(', ')}</span></button>
            <button class="btn btn-soft btn-sm" data-run="${esc(p.planId)}">${icon('timer')} Tập giảng</button></article>`).join('') || `<div class="card empty-state"><div class="empty-icon">${icon('presentation')}</div><h4>Chưa có giáo án nào</h4><p>Chọn cấp học ở trên. Bốn hoạt động đã có sẵn, bạn chỉ cần điền.</p></div>`}</div>`;
    renderIcons(root);
    root.querySelectorAll('[data-new]').forEach((b) => { b.onclick = async () => {
        const level = b.dataset.new;
        const planId = uid('ls');
        await putItem('lesson_plans', { planId, level, title: '', subject: '', cls: '', periods: 1, date: localIso(), knowledge: '', skill: '', virtue: '', tools: '', after: '', acts: FRAMES[level].acts() });
        navigate('lessons', { id: planId });
    }; });
    root.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => navigate('lessons', { id: b.dataset.open }); });
    root.querySelectorAll('[data-run]').forEach((b) => { b.onclick = () => navigate('lessons', { id: b.dataset.run, run: 1 }); });
}

function edit(root, navigate, p) {
    const f = FRAMES[p.level];
    let timer;
    let saving = Promise.resolve();
    const flush = () => { clearTimeout(timer); saving = saving.then(() => putItem('lesson_plans', { ...p }, true)); return saving; };
    const save = () => { clearTimeout(timer); timer = setTimeout(flush, 500); };
    const area = (key, label, hint, value, at = '') => `<div class="field"><label>${label}</label><textarea class="textarea" rows="${key === 'steps' ? 5 : 2}" maxlength="6000" data-k="${key}" ${at} placeholder="${esc(hint)}">${esc(value || '')}</textarea></div>`;
    const draw = () => {
        root.innerHTML = `<section class="hero-blue"><button class="hero-pill-btn" id="lBack">${icon('arrow-left')} Mọi giáo án</button><h1 class="hero-title" id="lTitle" style="margin-top:12px;">${esc(p.title || 'Giáo án mới')}</h1><p class="small" style="margin:6px 0 12px;opacity:.92;">Khung ${esc(f.law)}. Tự lưu trên máy khi bạn gõ.</p>
                <div class="row"><button class="btn btn-yellow" id="lRun">${icon('timer')} Tập giảng</button><button class="hero-pill-btn" id="lWord">${icon('download')} Tệp Word</button><button class="hero-pill-btn" id="lPrint">${icon('printer')} In</button></div></section>
            <section class="card stack"><div class="form-grid"><div class="field" style="grid-column:1/-1;"><label>Tên bài dạy</label><input class="input" data-k="title" maxlength="160" value="${esc(p.title)}"></div>
                <div class="field"><label>Môn học</label><input class="input" data-k="subject" maxlength="60" value="${esc(p.subject)}"></div><div class="field"><label>Lớp</label><input class="input" data-k="cls" maxlength="20" value="${esc(p.cls)}"></div>
                <div class="field"><label>Số tiết</label><input class="input tabular" type="number" min="1" max="12" data-k="periods" value="${esc(p.periods)}"></div><div class="field"><label>Ngày dạy</label><input class="input tabular" type="date" data-k="date" value="${esc(p.date)}"></div></div>
                ${HEAD[p.level].map(([k, l, h]) => area(k, l, h, p[k])).join('')}</section>
            <div class="ls-time" id="lTime" role="status"></div>
            <div class="stack">${p.acts.map((a, i) => `<section class="card stack"><div class="ls-act"><span class="ls-num">${i + 1}</span><input class="input" data-i="${i}" data-k="name" maxlength="120" value="${esc(a.name)}" aria-label="Tên hoạt động ${i + 1}"><label class="rv-hours"><input class="input tabular" type="number" min="0" max="300" data-i="${i}" data-k="min" value="${esc(a.min)}" aria-label="Số phút hoạt động ${i + 1}"> phút</label></div>
                ${FIELDS.map(([k, l]) => area(k, l, { goal: 'Học sinh đạt được gì sau hoạt động', content: 'Câu hỏi, bài tập, nhiệm vụ giao cho học sinh', product: 'Câu trả lời, phiếu học tập, sản phẩm mong đợi', steps: 'Giao nhiệm vụ, học sinh thực hiện, báo cáo thảo luận, kết luận' }[k], a[k], `data-i="${i}"`)).join('')}
                <div class="row">${i ? `<button class="btn btn-outline btn-sm" data-up="${i}">${icon('arrow-up')} Lên trước</button>` : ''}${p.acts.length > 1 ? `<button class="btn btn-outline btn-sm" data-rm="${i}">${icon('trash-2')} Bỏ</button>` : ''}</div></section>`).join('')}
                <button class="btn btn-soft" id="lAdd">${icon('plus')} Thêm hoạt động</button>
                <section class="card">${area('after', p.level === 'th' ? 'Điều chỉnh sau bài dạy' : 'Ghi chú sau tiết dạy', 'Điều cần sửa cho lần sau', p.after)}</section>
                <div class="row"><button class="btn btn-outline" id="lCopy">${icon('copy')} Nhân bản</button><button class="btn btn-danger" id="lDel">${icon('trash-2')} Xóa giáo án</button></div></div>`;
        renderIcons(root);
        const time = () => { const n = total(p) - allowed(p); root.querySelector('#lTime').innerHTML = `<strong class="tabular">${total(p)} / ${allowed(p)} phút</strong> <span>${n > 0 ? `Dư ${n} phút, bớt một hoạt động.` : n < 0 ? `Còn trống ${-n} phút.` : 'Vừa đủ thời gian.'}</span>`; root.querySelector('#lTime').classList.toggle('over', n > 0); };
        time();
        root.querySelectorAll('[data-k]').forEach((el) => { el.oninput = () => {
            const num = ['min', 'periods'].includes(el.dataset.k);
            (el.dataset.i ? p.acts[el.dataset.i] : p)[el.dataset.k] = num ? Math.max(0, Number(el.value) || 0) : el.value;
            if (el.dataset.k === 'title') root.querySelector('#lTitle').textContent = el.value || 'Giáo án mới';
            if (num) time();
            save();
        }; el.onchange = flush; });
        const again = async () => { const y = scrollY; await flush(); draw(); scrollTo(0, y); };
        root.querySelectorAll('[data-up]').forEach((b) => { b.onclick = () => { const i = Number(b.dataset.up); [p.acts[i - 1], p.acts[i]] = [p.acts[i], p.acts[i - 1]]; again(); }; });
        root.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = async () => { const a = p.acts[b.dataset.rm]; if (FIELDS.some(([k]) => a[k]) && !await confirmDialog('Bỏ hoạt động', `Bỏ "${a.name}" cùng nội dung đã viết?`, 'Bỏ', true)) return; p.acts.splice(b.dataset.rm, 1); again(); }; });
        root.querySelector('#lAdd').onclick = () => { p.acts.push(act('Hoạt động mới', 5)); again(); };
        root.querySelector('#lBack').onclick = async () => { await flush(); navigate('lessons'); };
        root.querySelector('#lRun').onclick = async () => { await flush(); navigate('lessons', { id: p.planId, run: 1 }); };
        root.querySelector('#lPrint').onclick = async () => printPaper(lessonPaper(p, await getProfile()), 'Giao an');
        root.querySelector('#lWord').onclick = async () => {
            const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>@page{size:21cm 29.7cm;margin:2cm 2cm 2cm 3cm}body{font:13pt "Times New Roman"}h1{font-size:15pt;text-align:center}h2{font-size:13pt}h3{font-size:13pt;font-style:italic}</style></head><body>${lessonPaper(p, await getProfile())}</body></html>`;
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob(['\ufeff', html], { type: 'application/msword' }));
            a.download = `Giao-an-${(p.title || 'moi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/[^a-z0-9]+/gi, '-').slice(0, 50)}.doc`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 10000);
            toast('Đã tải tệp Word. Mở bằng Word để chỉnh thêm.', 'success');
        };
        root.querySelector('#lCopy').onclick = async () => { await flush(); const planId = uid('ls'); const { createdAt, ...rest } = structuredClone(p); await putItem('lesson_plans', { ...rest, planId, title: `${p.title || 'Giáo án'} (bản sao)`, date: localIso() }); navigate('lessons', { id: planId }); };
        root.querySelector('#lDel').onclick = async () => { if (!await confirmDialog('Xóa giáo án', `Xóa "${p.title || 'giáo án này'}"?`, 'Xóa', true)) return; clearTimeout(timer); await saving; await deleteItem('lesson_plans', p.planId); navigate('lessons'); };
    };
    draw();
}

export const lessonPaper = (p, me) => {
    const th = p.level === 'th';
    const head = HEAD[p.level];
    const acts = p.acts.map((a, i) => `<h3>${th ? '' : `${i + 1}. `}Hoạt động ${i + 1}: ${esc(a.name)} (${Number(a.min) || 0} phút)</h3>${FIELDS.map(([k, l], n) => `<p><b>${'abcd'[n]}) ${l}:</b> ${lines(a[k])}</p>`).join('')}`).join('');
    return `<div class="pr-paper ls-paper"><p>Trường: ....................................<br>Giáo viên: ${esc(me?.fullName || '')}</p><h1>KẾ HOẠCH BÀI DẠY<br>${esc((p.title || '').toUpperCase())}</h1>
        <p style="text-align:center">Môn học: ${esc(p.subject)}; lớp: ${esc(p.cls)}<br>Thời gian thực hiện: ${Number(p.periods) || 1} tiết${fromIso(p.date) ? `, ngày ${dateVn(p.date)}` : ''}</p>
        ${th ? `<h2>1. Yêu cầu cần đạt</h2><p>${lines(p.knowledge)}</p><h2>2. Đồ dùng dạy học</h2><p>${lines(p.tools)}</p><h2>3. Các hoạt động dạy học chủ yếu</h2>${acts}<h2>4. Điều chỉnh sau bài dạy</h2><p>${lines(p.after)}</p>`
        : `<h2>I. Mục tiêu</h2>${head.slice(0, 3).map(([k, l], i) => `<p><b>${i + 1}. ${l}:</b> ${lines(p[k])}</p>`).join('')}<h2>II. Thiết bị dạy học và học liệu</h2><p>${lines(p.tools)}</p><h2>III. Tiến trình dạy học</h2>${acts}`}</div>`;
};

/** Đồng hồ dựa vào giờ máy, nên tắt màn hình hay chuyển app vẫn đúng. */
function rehearse(root, navigate, p) {
    const used = p.acts.map(() => 0);
    let at = 0;
    let from = 0;
    let awake = null;
    let warned = new Set();
    const spent = (i) => used[i] + (i === at && from ? Date.now() - from : 0);
    const hold = async () => { awake = await navigator.wakeLock?.request('screen').catch(() => null); };
    const stop = () => { if (from) used[at] += Date.now() - from; from = 0; awake?.release().catch(() => {}); awake = null; };
    root.innerHTML = `<section class="hero-blue ls-stage"><div class="row-between"><button class="hero-pill-btn" id="rBack">${icon('arrow-left')} Giáo án</button><span class="small tabular" id="rAll"></span></div>
            <p class="small" id="rStep" style="margin:18px 0 0;"></p><h1 class="hero-title" id="rName"></h1><div class="ls-clock tabular" id="rClock" role="timer"></div><div class="mn-bar"><i id="rBar"></i></div>
            <div class="row" style="justify-content:center;margin-top:16px;"><button class="btn btn-yellow" id="rGo"></button><button class="hero-pill-btn" id="rNext"></button></div></section>
        <section class="card" id="rNote"></section>`;
    const $ = (id) => root.querySelector(id);
    const tick = () => {
        const a = p.acts[at];
        const left = Math.round((Number(a.min) || 0) * 60 - spent(at) / 1000);
        $('#rClock').textContent = mmss(left);
        $('#rClock').classList.toggle('over', left < 0);
        $('#rBar').style.width = `${Math.min(100, a.min ? spent(at) / a.min / 600 : 100)}%`;
        $('#rAll').textContent = `${mmss(Math.round(p.acts.reduce((n, _, i) => n + spent(i), 0) / 1000))} / ${total(p)} phút`;
        for (const [mark, buzz] of [[60, 200], [0, [200, 100, 200]]]) if (from && left <= mark && a.min * 60 > mark && !warned.has(`${at}|${mark}`)) { warned.add(`${at}|${mark}`); navigator.vibrate?.(buzz); }
    };
    const draw = () => {
        const a = p.acts[at];
        $('#rStep').textContent = `Hoạt động ${at + 1} trong ${p.acts.length}`;
        $('#rName').textContent = a.name;
        $('#rGo').innerHTML = `${icon(from ? 'pause' : 'play')} ${from ? 'Tạm dừng' : spent(at) || at ? 'Tiếp tục' : 'Bắt đầu'}`;
        $('#rNext').innerHTML = at < p.acts.length - 1 ? `${icon('arrow-right')} Hoạt động sau` : `${icon('check')} Kết thúc`;
        $('#rNote').innerHTML = FIELDS.filter(([k]) => a[k] && k !== 'goal').map(([k, l]) => `<h3>${l}</h3><p class="ls-read">${lines(a[k])}</p>`).join('') || '<p class="muted" style="margin:0;">Hoạt động này chưa có nội dung.</p>';
        renderIcons(root);
        tick();
    };
    const beat = setInterval(() => { if (!$('#rClock')?.isConnected) { clearInterval(beat); stop(); return; } if (from && !awake && document.visibilityState === 'visible') hold(); if (awake?.released) awake = null; tick(); }, 500);
    $('#rGo').onclick = () => { if (from) stop(); else { from = Date.now(); hold(); } draw(); };
    $('#rBack').onclick = async () => { if (used.some((x) => x > 5000) || from) { if (!await confirmDialog('Dừng tập giảng', 'Thời gian của lần tập này sẽ không được lưu.', 'Dừng', true)) return; } clearInterval(beat); stop(); navigate('lessons', { id: p.planId }); };
    $('#rNext').onclick = () => {
        const on = Boolean(from);
        stop();
        if (at < p.acts.length - 1) { at += 1; if (on) { from = Date.now(); hold(); } draw(); scrollTo(0, 0); return; }
        clearInterval(beat);
        const all = Math.round(used.reduce((a, b) => a + b, 0) / 1000);
        root.innerHTML = `<section class="hero-blue"><h1 class="hero-title">Tập xong trong ${mmss(all)}</h1><p class="small" style="margin:6px 0 0;opacity:.92;">Kế hoạch ${total(p)} phút.</p></section>
            <section class="card stack"><div class="card-title"><span>Từng hoạt động</span></div>${p.acts.map((a, i) => { const d = Math.round(used[i] / 1000) - (Number(a.min) || 0) * 60; return `<div class="rv-row"><strong>${esc(a.name)}</strong><span class="tabular">${mmss(Math.round(used[i] / 1000))} / ${Number(a.min) || 0} phút</span>${Math.abs(d) > 60 ? `<span class="badge ${d > 0 ? 'badge-red' : 'badge-orange'}">${d > 0 ? 'Dài' : 'Ngắn'} ${mmss(Math.abs(d))}</span>` : '<span class="badge badge-green">Đúng giờ</span>'}</div>`; }).join('')}
            <div class="field"><label>Điều cần sửa</label><textarea class="textarea" id="rFix" rows="3" maxlength="2000"></textarea></div>
            <div class="row"><button class="btn btn-primary" id="rSave">${icon('save')} Lưu vào Sổ thực tập</button><button class="btn btn-soft" id="rAgain">${icon('rotate-ccw')} Tập lại</button></div></section>`;
        renderIcons(root);
        $('#rSave').onclick = async () => {
            await putItem('practice_logs', { logId: uid('pr'), kind: 'rehearse', date: localIso(), title: p.title || 'Tập giảng', cls: p.cls, periods: 1, teacher: '', good: `Tập ${mmss(all)} trên kế hoạch ${total(p)} phút: ${p.acts.map((a, i) => `${a.name} ${mmss(Math.round(used[i] / 1000))}`).join(', ')}.`, fix: $('#rFix').value.trim() });
            toast('Đã lưu vào Sổ thực tập.', 'success');
            navigate('practice');
        };
        $('#rAgain').onclick = () => rehearse(root, navigate, p);
    };
    draw();
}
