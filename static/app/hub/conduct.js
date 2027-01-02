/** Phiếu điểm rèn luyện: sinh viên tự chấm, lớp trưởng chấm cột "Lớp ĐG", in PDF để ký. */
import { getAll, getById, getCurrentSemester, getProfile, putItem } from '../db.js';
import { calculateAcademicStats } from '../calc-engine.js';
import { confirmDialog, esc, icon, renderIcons, semesterFullLabel, toast } from '../ui.js';
import { syncEvents } from './events.js';
import { dateVn, hubApi, printPaper, shareLink, webOrigin } from './data.js';
import { conductPaper } from './drl-paper.js';
import { bandOf, DISCIPLINES, RUBRICS, defaultRubric, rubricItems, scoreForm, suggestB01 } from './drl-rubric.js';
import { loadMine } from './requests.js';
import { signedStudent } from './session.js';

const identity = { name: 'Họ và tên', id: 'Mã sinh viên', dob: 'Ngày sinh', cls: 'Lớp sinh hoạt', faculty: 'Khoa' };
const FILE_TYPES = 'image/jpeg,image/png,image/webp,image/gif,application/pdf';

export function scoreInput(it, name, value, rubric, readonly = false) {
    if (rubric === 'b01' && it.id === 'p0_5') {
        return `<select class="select" name="${name}" aria-label="${esc(it.label)}" ${readonly ? 'disabled' : ''}>${['Dưới 2,0 hoặc chưa rõ: 0', '2,0 đến 3,19: 2', 'Từ 3,2: 4'].map((o, n) => `<option value="${n * 2}" ${Number(value) === n * 2 ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
    }
    return `<input class="input score-box tabular" type="number" inputmode="numeric" min="0" max="${it.max}" step="1" required name="${name}" aria-label="${esc(it.label)}" value="${esc(value ?? 0)}" ${readonly ? 'disabled' : ''}>`;
}

export async function renderConduct(root, navigate, params = {}) {
    const [profile, semesters, current, activities, courses] = await Promise.all([getProfile(), getAll('semesters'), getCurrentSemester(), getAll('activities'), getAll('student_courses')]);
    const sem = semesters.find((s) => s.semesterId === params.semester) || current;
    const settingId = `conduct:${sem.semesterId}`;
    const draft = await getById('app_settings', settingId) || {};
    const rubric = RUBRICS[params.rubric] ? params.rubric : draft.rubric || (draft.values ? 'b01' : defaultRubric(sem.academicYear));
    // Phiếu từ bản trước lưu điểm B01 chung với thông tin cá nhân trong `values`.
    const mine = { ...(rubric === 'b01' ? draft.values : draft.values40) };
    const me = signedStudent();
    const data = { name: profile.fullName, id: profile.studentId, cls: profile.className, faculty: profile.faculty, ...draft.values, ...(me.name && { name: me.name, id: me.studentId }) };
    const files = draft.files || [];
    let cls = draft.cls?.[rubric] || null;
    let remote = draft.remote?.[rubric] || null;
    const label = semesterFullLabel(sem);
    const termText = semesterFullLabel(sem).replace(' · ', ', ');
    const items = rubricItems(rubric);

    root.innerHTML = `<section class="hero-blue"><div class="hero-meta">Phiếu điểm rèn luyện, ${esc(label)}</div>
        <h1 class="hero-title" id="score"></h1><div class="small" id="clsScore" style="margin-top:6px;"></div></section>
        <div id="finalBox"></div>
        <form id="conduct" class="stack">
        <div class="card form-grid">
            <label>Học kỳ<select class="select" id="term">${semesters.map((s) => `<option value="${esc(s.semesterId)}" ${s.semesterId === sem.semesterId ? 'selected' : ''}>${esc(semesterFullLabel(s))}</option>`).join('')}</select></label>
            <label>Mẫu phiếu<select class="select" id="rubric">${Object.values(RUBRICS).map((r) => `<option value="${r.id}" ${r.id === rubric ? 'selected' : ''}>${r.name}</option>`).join('')}</select></label>
            ${Object.entries(identity).map(([k, l]) => `<label>${l}<input class="input" name="${k}" value="${esc(data[k] || '')}" ${me.name && ['name', 'id'].includes(k) ? 'readonly' : ''}></label>`).join('')}
            <label>Kỷ luật<select class="select" name="discipline">${DISCIPLINES.map((x, i) => `<option value="${i}" ${Number(data.discipline) === i ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        </div>
        <div class="warn-strip">${icon('info')}<span>${rubric === 'tt40'
            ? 'Thông tư 40/2026 áp dụng từ 30/6/2026 nhưng Trường chưa công bố điểm từng ý, nên phiếu này chấm theo năm mục lớn. Lớp vẫn dùng phiếu cũ thì chọn B01.QT824-02.'
            : 'Mẫu B01.QT824-02 dựng theo Thông tư 16/2015, đã được thay từ 30/6/2026. Hỏi lớp trưởng xem học kỳ này lớp dùng mẫu nào.'}</span></div>
        <section class="card stack"><div class="card-title" style="margin:0;"><span>Minh chứng thành tích</span></div>
            <div class="row"><label class="btn btn-soft">+ Giấy chứng nhận<input hidden multiple type="file" accept="${FILE_TYPES}" data-kind="GCN"></label>
            <label class="btn btn-soft">+ Giấy khen<input hidden multiple type="file" accept="${FILE_TYPES}" data-kind="GK"></label>
            ${rubric === 'b01' ? `<button type="button" class="btn btn-outline" id="suggest">${icon('sparkles')} Điền gợi ý từ hồ sơ</button>` : ''}</div>
            <div id="evidence"></div>
            <p class="small muted" style="margin:0;">${activities.length ? `Hồ sơ năng lực đang có ${activities.length} hoạt động. ` : ''}Tệp minh chứng chỉ lưu trên máy này.</p>
        </section>
        ${RUBRICS[rubric].groups.map((g, i) => `<section class="card stack"><div class="score-head"><strong>${esc(g.title)}</strong><span class="xs muted">Bạn</span><span class="xs muted">Lớp</span></div>
            ${g.items.map((it) => `<div class="score-row3"><span>${esc(it.label)} <span class="muted small">(tối đa ${it.max})</span></span>
                ${scoreInput(it, it.id, mine[it.id], rubric)}<output data-cls="${it.id}" class="tabular"></output></div>`).join('')}
            <div class="score-row3 fw-800"><span>Cộng</span><output id="sum${i}" class="tabular"></output><output id="csum${i}" class="tabular"></output></div></section>`).join('')}
        <section class="card stack"><div class="card-title" style="margin:0;"><span>Cột lớp trưởng chấm</span></div><div id="reviewBox"></div></section>
        <div class="card row-between"><strong id="result"></strong><div class="row"><button class="btn btn-outline">Lưu phiếu</button><button type="button" class="btn btn-primary" id="printSheet">${icon('printer')} In hoặc lưu PDF</button></div></div></form>`;

    const form = root.querySelector('#conduct');
    const all = () => Object.fromEntries(new FormData(form));
    const split = () => {
        const d = all();
        const scores = Object.fromEntries(items.map((it) => [it.id, Math.min(it.max, Math.max(0, Math.round(Number(d[it.id])) || 0))]));
        const info = Object.fromEntries([...Object.keys(identity), 'discipline'].map((k) => [k, d[k]]));
        return { scores, info };
    };
    function calculate() {
        const { scores, info } = split();
        const a = scoreForm(rubric, scores, info.discipline);
        const b = cls && scoreForm(rubric, cls.scores, info.discipline);
        a.groups.forEach((v, i) => {
            form.querySelector(`#sum${i}`).textContent = v;
            form.querySelector(`#csum${i}`).textContent = b ? b.groups[i] : '';
        });
        items.forEach((it) => {
            const out = form.querySelector(`[data-cls="${it.id}"]`);
            out.textContent = cls ? cls.scores[it.id] : '';
            out.classList.toggle('differs', Boolean(cls) && Number(cls.scores[it.id]) !== scores[it.id]);
        });
        root.querySelector('#score').textContent = a.total ? `${a.total}/100, ${a.band}` : 'Chưa chấm điểm';
        root.querySelector('#clsScore').textContent = b ? `Lớp chấm ${b.total}/100, ${b.band}` : 'Lớp chưa chấm';
        form.querySelector('#result').textContent = a.total ? `Bạn tự chấm ${a.total}/100, ${a.band}` : 'Bạn chưa chấm điểm';
    }
    async function save(quiet = false) {
        if (!quiet && !form.reportValidity()) return false;
        const { scores, info } = split();
        // Đọc lại để không ghi đè điểm của mẫu phiếu kia.
        const old = await getById('app_settings', settingId) || {};
        const values = rubric === 'b01' ? { ...info, ...scores } : { ...old.values, ...info };
        try {
            await putItem('app_settings', {
                ...old, settingId, rubric, values, values40: rubric === 'tt40' ? scores : old.values40, files,
                cls: { ...old.cls, [rubric]: cls }, remote: { ...old.remote, [rubric]: remote },
            }, true);
            return true;
        } catch { toast('Không lưu được. Hãy kiểm tra dung lượng thiết bị.', 'error'); return false; }
    }

    function evidence(update = false) {
        const box = form.querySelector('#evidence');
        const n = (k) => files.filter((f) => f.kind === k).length;
        box.innerHTML = files.length ? `<p class="small" style="margin:0 0 6px;">${n('GCN')} giấy chứng nhận, ${n('GK')} giấy khen</p>` + files.map((f, i) => `<div class="row-between file-row"><span>${esc(f.name)}</span><span class="row"><button type="button" class="btn btn-soft btn-sm" data-file="${i}">Tải về</button><button type="button" class="btn btn-outline btn-sm" data-remove="${i}">Gỡ</button></span></div>`).join('') : '';
        box.querySelectorAll('[data-file]').forEach((b) => {
            b.onclick = () => {
                const f = files[Number(b.dataset.file)];
                if (!/^data:(?:image\/(?:webp|png|jpeg|gif)|application\/pdf);base64,/i.test(f.url)) { toast('Định dạng chưa hỗ trợ.', 'warning'); return; }
                const link = document.createElement('a');
                link.href = f.url; link.download = f.name; link.click();
            };
        });
        box.querySelectorAll('[data-remove]').forEach((b) => { b.onclick = () => { files.splice(Number(b.dataset.remove), 1); evidence(true); }; });
        if (update && rubric === 'b01') form.elements.p4_3.value = files.length ? 2 : 0;
        calculate();
    }
    form.querySelectorAll('[data-kind]').forEach((input) => {
        input.onchange = async () => {
            for (const file of input.files) {
                if (!FILE_TYPES.split(',').includes(file.type)) { toast('Chọn ảnh JPG, PNG, WebP, GIF hoặc PDF.', 'warning'); continue; }
                if (files.some((f) => f.name === file.name && f.size === file.size)) continue;
                if (file.size > 5 * 1024 * 1024 || files.length >= 20) { toast('Tối đa 20 tệp, mỗi tệp 5 MB.', 'warning'); continue; }
                const url = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(file); });
                files.push({ kind: input.dataset.kind, name: file.name, size: file.size, url });
            }
            input.value = '';
            evidence(true);
        };
    });
    form.querySelector('#suggest')?.addEventListener('click', async () => {
        // Hoạt động vừa điểm danh có thể chưa kịp vào hồ sơ trên máy này.
        if (await syncEvents().catch(() => 0)) activities.splice(0, activities.length, ...await getAll('activities'));
        const gpa = calculateAcademicStats(courses.filter((c) => c.semesterId === sem.semesterId), { cohort: profile.cohort }).semesters[0]?.gpa ?? null;
        const inTerm = activities.filter((a) => a.semesterId === sem.semesterId);
        const tips = suggestB01(gpa, inTerm);
        Object.entries(tips).forEach(([k, v]) => { form.elements[k].value = v; });
        calculate();
        toast(Object.keys(tips).length ? `Đã điền ${Object.keys(tips).length} ý từ điểm học kỳ và ${inTerm.length} hoạt động. Bạn xem lại từng ý nhé.` : 'Học kỳ này chưa có điểm hoặc hoạt động nào để gợi ý.', 'success');
    });

    let mineOnServer = [];
    const sheetTerm = (s) => semesterFullLabel(s).replace(' · ', ', ');
    const total = (f) => ({ sum: Object.values(f.scores).reduce((a, b) => a + b, 0), discipline: f.discipline });
    const locked = () => remote?.status === 'approved' && Boolean(remote.final);

    /** Kết quả giảng viên duyệt, lý do trả lại, và điểm cả năm khi đã đủ các học kỳ. */
    async function finalBox() {
        const box = root.querySelector('#finalBox');
        let html = '';
        if (locked()) {
            const { sum, discipline } = total(remote.final);
            html = `<div class="ok-strip" style="margin-bottom:14px;">${icon('check-circle-2')}<span><strong>Kết quả đã duyệt: ${sum}/100, ${bandOf(rubric, sum, discipline)}.</strong> ${esc(remote.final.by)} duyệt ngày ${dateVn(remote.final.at)}.${remote.final.note ? ` ${esc(remote.final.note)}` : ''} Muốn sửa thì nhờ giảng viên mở lại phiếu.</span></div>`;
        } else if (remote?.status === 'returned' && remote.returned) {
            html = `<div class="warn-strip" style="margin-bottom:14px;">${icon('info')}<span>${esc(remote.returned.by)} trả lại phiếu cho lớp ngày ${dateVn(remote.returned.at)}: ${esc(remote.returned.note)}. Lớp trưởng mở lại liên kết để chấm lại.</span></div>`;
        }
        const year = [];
        for (const s of semesters.filter((x) => x.academicYear === sem.academicYear)) {
            const saved = s.semesterId === sem.semesterId ? { [rubric]: remote } : (await getById('app_settings', `conduct:${s.semesterId}`))?.remote;
            const got = [...mineOnServer.filter((d) => d.term === sheetTerm(s)), ...Object.values(saved || {})].find((r) => r?.status === 'approved' && r.final);
            if (got) year.push({ s, ...total(got.final) });
        }
        if (year.length > 1) {
            const mean = Math.round(year.reduce((n, y) => n + y.sum, 0) / year.length * 100) / 100;
            html += `<div class="card" style="margin-bottom:14px;"><strong>Năm học ${esc(sem.academicYear)}: ${String(mean).replace('.', ',')}/100, ${bandOf(rubric, mean)}</strong><p class="small muted" style="margin:4px 0 0;">Trung bình cộng ${year.map((y) => `${semesterFullLabel(y.s).split(' · ')[0].toLowerCase()} ${y.sum}`).join(' và ')}. Xếp loại năm chưa xét kỷ luật.</p></div>`;
        }
        if (box) { box.innerHTML = html; renderIcons(box); }
    }

    /** Ghép bản trên máy chủ vào phiếu: cột lớp, kết quả duyệt, lý do trả lại. */
    async function take(got) {
        remote = { ...remote, id: got.id, at: remote?.at || got.createdAt, status: got.status, final: got.final || null, returned: got.returned || null };
        if (got.review) cls = got.review;
        await save(true);
        calculate(); reviewBox(); await finalBox();
    }

    /** Mở trang là lấy kết quả mới; đăng nhập trên máy khác thì tìm lại phiếu của học kỳ này. */
    async function sync() {
        const mine = await loadMine();
        mineOnServer = mine?.drl || [];
        const found = mine?.drl.find((d) => d.term === termText && d.rubric === rubric);
        const got = found || (remote?.ownerKey ? await hubApi(`drl/${remote.id}`, { key: remote.ownerKey }).catch(() => null) : null);
        if (!got || !root.contains(form)) return;
        if (remote?.id && remote.id !== got.id) remote = null;
        if (!remote || got.status !== remote.status || (got.review && got.review.at !== cls?.at)) await take(got);
        else await finalBox();
    }

    function reviewBox() {
        const box = form.querySelector('#reviewBox');
        if (locked()) {
            box.innerHTML = `<p style="margin:0;">${cls ? `<strong>${esc(cls.reviewer || 'Lớp trưởng')}</strong> đã chấm ngày ${dateVn(cls.at)}. ` : ''}Giảng viên đã duyệt nên phiếu này đã khóa.</p><div class="row" style="margin-top:10px;"><button type="button" class="btn btn-soft" data-check>Kiểm tra lại</button></div>`;
        } else
        if (cls) {
            box.innerHTML = `<p style="margin:0 0 10px;"><strong>${esc(cls.reviewer || 'Lớp trưởng')}</strong> đã chấm${cls.at ? ` ngày ${dateVn(cls.at)}` : ''}. Ô khác điểm bạn tự chấm được tô vàng.${cls.note ? `<br>Ghi chú: ${esc(cls.note)}` : ''}</p>
                <div class="row">${remote ? '<button type="button" class="btn btn-soft" data-check>Kiểm tra lại</button>' : '<button type="button" class="btn btn-soft" data-send>Gửi lên hệ thống</button>'}${remote?.reviewKey && remote.status !== 'reviewed' ? '<button type="button" class="btn btn-soft" data-share>Gửi lại liên kết</button>' : ''}<button type="button" class="btn btn-outline" data-manual>Sửa cột lớp</button><button type="button" class="btn btn-danger" data-clear>Bỏ cột lớp</button></div>`;
        } else if (remote) {
            box.innerHTML = `<p style="margin:0 0 10px;">Đã tạo liên kết ngày ${dateVn(remote.at)}, đang chờ lớp trưởng chấm. Bạn sửa phiếu sau lúc đó thì gửi liên kết mới.</p>
                <div class="row"><button type="button" class="btn btn-primary" data-check>Lấy điểm lớp chấm</button>${remote.reviewKey ? '<button type="button" class="btn btn-soft" data-share>Gửi lại liên kết</button>' : ''}<button type="button" class="btn btn-outline" data-cancel>Hủy liên kết</button></div>`;
        } else {
            box.innerHTML = `<p style="margin:0 0 10px;">Gửi liên kết để lớp trưởng chấm trên máy của họ, hoặc đưa máy cho lớp trưởng nhập ngay tại đây. Để trống thì bản in chừa cột cho viết tay.</p>
                <div class="row"><button type="button" class="btn btn-primary" data-send>${icon('send')} Gửi cho lớp trưởng</button><button type="button" class="btn btn-soft" data-manual>Nhập tại đây</button></div>
                <p class="xs muted" style="margin:10px 0 0;">Gửi liên kết sẽ đưa họ tên, mã sinh viên và điểm trên phiếu lên máy chủ, tự xóa sau 180 ngày. Phiếu giảng viên đã duyệt được giữ 400 ngày để tính điểm năm học. Tệp minh chứng không được gửi.</p>`;
        }
        renderIcons(box);
        const on = (sel, fn) => box.querySelector(sel)?.addEventListener('click', async (e) => {
            e.target.disabled = true;
            try { await fn(); } catch (err) { toast(err.message, 'error'); } finally { e.target.disabled = false; }
        });
        const link = () => `${webOrigin()}/#conduct-review?id=${encodeURIComponent(remote.id)}&k=${encodeURIComponent(remote.reviewKey)}`;
        const send = async () => { if (await shareLink(link(), 'Phiếu điểm rèn luyện cần chấm') === 'copied') toast('Đã chép liên kết. Dán vào Zalo cho lớp trưởng.', 'success'); };
        on('[data-send]', async () => {
            if (!form.reportValidity()) return;
            const { scores, info } = split();
            const made = await hubApi('drl', { method: 'POST', body: { rubric, term: termText, name: info.name, studentId: info.id, className: info.cls, faculty: info.faculty, discipline: Number(info.discipline), scores, evidence: files.map((f) => f.name) } });
            remote = { ...made, at: new Date().toISOString(), status: 'sent' };
            await save(true);
            reviewBox(); await finalBox();
            await send();
        });
        on('[data-share]', send);
        on('[data-check]', async () => {
            const got = await hubApi(`drl/${remote.id}`, { key: remote.ownerKey });
            await take(got);
            if (got.status === 'approved') toast('Giảng viên đã duyệt phiếu.', 'success');
            else if (got.status === 'returned') toast('Giảng viên trả lại phiếu cho lớp chấm lại.', 'warning');
            else if (!got.review) toast('Lớp trưởng chưa chấm xong.', 'warning');
            else toast('Đã lấy điểm lớp chấm. Đang chờ giảng viên duyệt.', 'success');
        });
        on('[data-cancel]', async () => {
            await hubApi(`drl/${remote.id}`, { method: 'DELETE', key: remote.ownerKey }).catch((e) => { if (e.status !== 404) throw e; });
            remote = null; await save(true); reviewBox(); await finalBox();
        });
        on('[data-clear]', async () => {
            if (!await confirmDialog('Bỏ cột lớp chấm?', 'Điểm lớp trưởng đã chấm trên phiếu này sẽ bị xóa khỏi máy.')) return;
            cls = null; await save(true); calculate(); reviewBox();
        });
        on('[data-manual]', async () => {
            const start = cls?.scores || split().scores;
            box.innerHTML = `<div class="stack" id="manual">${RUBRICS[rubric].groups.map((g) => `<div class="fw-700">${esc(g.title)}</div>${g.items.map((it) => `<div class="score-row"><span style="white-space:normal;">${esc(it.label)} <span class="muted small">(tối đa ${it.max})</span></span>${scoreInput(it, `c_${it.id}`, start[it.id], rubric)}</div>`).join('')}`).join('')}
                <label>Họ tên lớp trưởng<input class="input" name="c_reviewer" value="${esc(cls?.reviewer || '')}"></label>
                <div class="row"><button type="button" class="btn btn-primary" data-done>Xong cột lớp</button><button type="button" class="btn btn-outline" data-back>Hủy</button></div></div>`;
            box.querySelector('[data-back]').onclick = reviewBox;
            box.querySelector('[data-done]').onclick = async () => {
                if (!form.reportValidity()) return;
                const d = all();
                cls = { scores: Object.fromEntries(items.map((it) => [it.id, Number(d[`c_${it.id}`]) || 0])), reviewer: d.c_reviewer.trim(), note: cls?.note || '', at: new Date().toISOString() };
                await save(true); calculate(); reviewBox();
            };
        });
    }

    evidence();
    reviewBox();
    finalBox();
    sync().catch(() => {});
    renderIcons(root);
    form.addEventListener('input', calculate);
    form.onsubmit = async (e) => { e.preventDefault(); if (await save()) toast('Đã lưu phiếu và minh chứng trên máy.', 'success'); };
    form.querySelector('#term').onchange = async (e) => {
        if (await save()) navigate('conduct', { semester: e.target.value }); else e.target.value = sem.semesterId;
    };
    form.querySelector('#rubric').onchange = async (e) => {
        if (await save()) navigate('conduct', { semester: sem.semesterId, rubric: e.target.value }); else e.target.value = rubric;
    };
    form.querySelector('#printSheet').onclick = async () => {
        if (!await save()) return;
        const { scores, info } = split();
        printPaper(conductPaper({ rubric, who: info, term: label, discipline: info.discipline, student: scores, cls: cls?.scores || null, reviewer: cls?.reviewer }), `Phieu ren luyen ${info.id || ''} ${sem.semesterId}`.trim());
    };
}

/** Trang lớp trưởng mở từ liên kết: thấy điểm sinh viên tự chấm, chấm cột lớp rồi gửi lại. */
export async function renderConductReview(root, navigate, params = {}) {
    if (!params.id || !params.k) return classList(root, navigate);
    const sheet = await hubApi(`drl/${encodeURIComponent(params.id)}`, { key: params.k });
    const start = sheet.final?.scores || sheet.review?.scores || sheet.student;
    const mine = scoreForm(sheet.rubric, sheet.student, sheet.discipline);
    root.innerHTML = `<section class="hero-blue"><div class="hero-meta">Chấm cột lớp, ${esc(sheet.term)}</div><h1 class="hero-title">${esc(sheet.name)}</h1>
        <div class="small" style="margin-top:6px;">${esc([sheet.studentId, sheet.className, sheet.faculty].filter(Boolean).join(', '))}. Tự chấm ${mine.total}/100, ${mine.band}</div></section>
        <form id="review" class="stack">
        ${sheet.status === 'approved' ? `<div class="ok-strip">${icon('check-circle-2')}<span>Giảng viên ${esc(sheet.final.by)} đã duyệt phiếu này ngày ${dateVn(sheet.final.at)}, điểm đã khóa.</span></div>`
        : sheet.status === 'returned' ? `<div class="warn-strip">${icon('info')}<span>${esc(sheet.returned.by)} trả lại để chấm lại: ${esc(sheet.returned.note)}</span></div>`
        : sheet.review ? `<div class="ok-strip">${icon('check-circle-2')}<span>Phiếu này đã chấm ngày ${dateVn(sheet.review.at)}. Gửi lại sẽ thay bản cũ.</span></div>` : ''}
        <div class="card"><strong>Minh chứng sinh viên khai</strong><p style="margin:6px 0 0;">${sheet.evidence.length ? sheet.evidence.map(esc).join('<br>') : 'Không khai minh chứng nào.'}</p><p class="xs muted" style="margin:6px 0 0;">Đối chiếu bản gốc khi họp lớp.</p></div>
        ${sheet.events?.length ? `<div class="ok-strip">${icon('badge-check')}<span><strong>Hệ thống ghi nhận đã tham gia ${sheet.events.length} hoạt động trong học kỳ:</strong> ${sheet.events.map((x) => esc(x.title)).join(', ')}.</span></div>` : ''}
        ${RUBRICS[sheet.rubric].groups.map((g, i) => `<section class="card stack"><div class="score-head"><strong>${esc(g.title)}</strong><span class="xs muted">Lớp chấm</span><span class="xs muted">Tự chấm</span></div>
            ${g.items.map((it) => `<div class="score-row3"><span>${esc(it.label)} <span class="muted small">(tối đa ${it.max})</span></span>${scoreInput(it, it.id, start[it.id], sheet.rubric, sheet.status === 'approved')}<output class="tabular">${sheet.student[it.id]}</output></div>`).join('')}
            <div class="score-row3 fw-800"><span>Cộng</span><output id="r${i}" class="tabular"></output><output class="tabular">${mine.groups[i]}</output></div></section>`).join('')}
        <div class="card form-grid"><label>Họ tên người chấm<input class="input" name="reviewer" required maxlength="80" value="${esc(sheet.review?.reviewer || '')}"></label>
            <label>Ghi chú cho sinh viên<input class="input" name="note" maxlength="500" value="${esc(sheet.review?.note || '')}"></label></div>
        <div class="card row-between"><strong id="total"></strong><button class="btn btn-primary" ${sheet.status === 'approved' ? 'disabled' : ''}>Gửi điểm lớp chấm</button></div></form>`;
    const form = root.querySelector('#review');
    const items = rubricItems(sheet.rubric);
    const read = () => Object.fromEntries(items.map((it) => [it.id, Number(form.elements[it.id].value) || 0]));
    const calc = () => { const s = scoreForm(sheet.rubric, read(), sheet.discipline); s.groups.forEach((v, i) => { form.querySelector(`#r${i}`).textContent = v; }); form.querySelector('#total').textContent = `Lớp chấm ${s.total}/100, ${s.band}`; return s; };
    form.oninput = calc;
    calc();
    renderIcons(root);
    form.onsubmit = async (e) => {
        e.preventDefault();
        const btn = form.querySelector('.btn-primary');
        btn.disabled = true;
        try {
            const d = new FormData(form);
            const { review } = await hubApi(`drl/${encodeURIComponent(params.id)}/review`, { method: 'POST', key: params.k, body: { scores: read(), reviewer: d.get('reviewer'), note: d.get('note') } });
            const s = calc();
            await putItem('hub_requests', { requestId: `review:${params.id}`, kind: 'review', id: params.id, reviewKey: params.k, name: sheet.name, studentId: sheet.studentId, className: sheet.className, term: sheet.term, self: mine.total, total: s.total, band: s.band, at: review.at }, true);
            toast('Đã gửi. Sinh viên bấm "Lấy điểm lớp chấm" để nhận.', 'success');
            navigate('conduct-review');
        } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
    };
    return undefined;
}

async function classList(root, navigate) {
    const rows = (await getAll('hub_requests')).filter((r) => r.kind === 'review').sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    root.innerHTML = `<section class="hero-blue"><div class="hero-meta">Dành cho lớp trưởng</div><h1 class="hero-title">${rows.length ? `Đã chấm ${rows.length} phiếu` : 'Chấm điểm rèn luyện cho lớp'}</h1></section>
        <section class="card">${rows.length ? `<div class="card-title"><span>Bảng điểm lớp</span><button class="btn btn-sm btn-soft" id="csv">${icon('download')} Tải bảng tổng hợp</button></div>
            <div style="overflow-x:auto;"><table class="data-table"><thead><tr><th>Mã SV</th><th>Họ tên</th><th>Học kỳ</th><th>Tự chấm</th><th>Lớp chấm</th><th>Xếp loại</th><th></th></tr></thead><tbody>
            ${rows.map((r, i) => `<tr><td class="tabular">${esc(r.studentId)}</td><td>${esc(r.name)}</td><td>${esc(r.term)}</td><td class="tabular">${r.self}</td><td class="tabular"><strong>${r.total}</strong></td><td>${esc(r.band)}</td><td><button class="btn btn-sm btn-outline" data-open="${i}">Sửa</button></td></tr>`).join('')}</tbody></table></div>`
        : '<div class="empty-state"><h4>Chưa có phiếu nào</h4><p>Mở liên kết sinh viên trong lớp gửi cho bạn. Phiếu chấm xong sẽ gom về đây để xuất bảng tổng hợp.</p></div>'}</section>`;
    renderIcons(root);
    root.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => { const r = rows[b.dataset.open]; navigate('conduct-review', { id: r.id, k: r.reviewKey }); }; });
    root.querySelector('#csv')?.addEventListener('click', () => downloadCsv('diem-ren-luyen-lop.csv', [['Mã SV', 'Họ tên', 'Lớp', 'Học kỳ', 'Tự chấm', 'Lớp chấm', 'Xếp loại'], ...rows.map((r) => [r.studentId, r.name, r.className, r.term, r.self, r.total, r.band])]));
}

export function downloadCsv(name, rows) {
    // Ô bắt đầu bằng =, +, -, @ có thể bị Excel chạy như công thức.
    const cell = (v) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([`\ufeff${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
