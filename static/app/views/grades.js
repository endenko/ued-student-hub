/**
 * Bảng điểm: điểm tích lũy, danh sách môn theo học kỳ, lỗi cần sửa, môn nên cải thiện.
 * Toàn bộ tính trên máy, không gửi điểm đi đâu.
 */
import { bulkPut, deleteItem, getAll, getCurrentSemester, getProfile } from '../db.js';
import { calculateAcademicStats, formatVnNumber, requiredGpaForTarget, termOrder } from '../calc-engine.js';
import { exportGradesExcel } from '../backup.js';
import { checkGrades, improveOptions, markOf, optionsOf, scholarship } from '../hub/grade-insights.js';
import { fold } from '../hub/knowledge.js';
import { warningHistory } from '../hub/risk-engine.js';
import { closeModal, confirmDialog, esc, icon, loadChart, openModal, renderIcons, semesterFullLabel, semesterShortLabel, toast } from '../ui.js';
import { openCourseForm, openImport } from './grade-forms.js';

let gpaTrendChart = null;
let letterDistChart = null;

function buildCpaGaugeSvg(cpa) {
    const clamped = cpa === null ? 0 : Math.max(0, Math.min(4, Number(cpa)));
    const pct = clamped / 4;
    // Semi-circle path centered at (100, 102) radius 78
    const r = 78;
    const cx = 100;
    const cy = 100;
    const pt = (p) => {
        const ang = Math.PI - p * Math.PI;
        return [cx + r * Math.cos(ang), cy - r * Math.sin(ang)];
    };
    const arc = (p0, p1) => {
        const [x0, y0] = pt(p0);
        const [x1, y1] = pt(p1);
        return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    };
    const [tx, ty] = pt(pct);
    return `
        <svg viewBox="0 0 220 132" class="cpa-gauge-svg" aria-label="Biểu đồ CPA">
            <path d="${arc(0, 2.5 / 4)}" fill="none" stroke="#FF8FA3" stroke-width="14" stroke-linecap="round"/>
            <path d="${arc(2.5 / 4, 3.2 / 4)}" fill="none" stroke="#FFE45C" stroke-width="14"/>
            <path d="${arc(3.2 / 4, 3.6 / 4)}" fill="none" stroke="#2DD4BF" stroke-width="14"/>
            <path d="${arc(3.6 / 4, 1)}" fill="none" stroke="#A78BFA" stroke-width="14" stroke-linecap="round"/>
            ${cpa !== null ? `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="9" fill="#FFFFFF" stroke="#2455D6" stroke-width="4"/>` : ''}
            <text x="100" y="92" text-anchor="middle" fill="#FFFFFF" font-size="30" font-weight="800" style="font-variant-numeric:tabular-nums;">${cpa !== null ? formatVnNumber(cpa) : '—'}</text>
            <text x="100" y="112" text-anchor="middle" fill="rgba(255,255,255,0.85)" font-size="11.5" font-weight="600">CPA / 4</text>
            <text x="132" y="14" fill="rgba(255,255,255,0.9)" font-size="10.5" font-weight="700">2,5</text>
            <text x="176" y="42" fill="rgba(255,255,255,0.9)" font-size="10.5" font-weight="700">3,2</text>
            <text x="188" y="78" fill="rgba(255,255,255,0.9)" font-size="10.5" font-weight="700">3,6</text>
        </svg>
    `;
}

const FILTERS = [['', 'Tất cả'], ['studying', 'Đang học'], ['fail', 'Chưa đạt'], ['low', 'Dưới B'], ['retake', 'Học lại']];
const vn = (v, d = 1) => (v === null || v === undefined || v === '' ? '' : formatVnNumber(v, d));
const tone = (p) => (p === null ? 'none' : p >= 3.5 ? 'high' : p >= 2.5 ? 'mid' : p >= 1 ? 'low' : 'fail');

export async function renderGrades(root, navigate, params = {}) {
    const state = { scope: 'all', picked: new Set(), search: '', filter: '', undo: null };

    async function paint() {
        const [semesters, courses, profile, current] = await Promise.all([getAll('semesters'), getAll('student_courses'), getProfile(), getCurrentSemester()]);
        const options = optionsOf(profile);
        const terms = [...new Map([...semesters, ...courses.map((c) => ({ semesterId: c.semesterId, academicYear: c.academicYear, semesterType: c.semesterType }))].filter((s) => s.semesterId).map((s) => [s.semesterId, s])).values()]
            .filter((s) => s.isCurrent || courses.some((c) => c.semesterId === s.semesterId)).sort((a, b) => termOrder(b.semesterId, b) - termOrder(a.semesterId, a));
        if (state.scope !== 'all' && state.scope !== 'custom' && !terms.some((s) => s.semesterId === state.scope)) state.scope = 'all';
        const inScope = (c) => state.scope === 'all' || (state.scope === 'custom' ? state.picked.has(c.semesterId) : c.semesterId === state.scope);
        const one = terms.find((s) => s.semesterId === state.scope);
        const all = calculateAcademicStats(courses, options);
        const scoped = calculateAcademicStats(courses.filter(inScope), options);
        const scopeTitle = one ? `Điểm trung bình ${semesterFullLabel(one).toLowerCase()}` : state.scope === 'custom' ? `Điểm trung bình ${state.picked.size} học kỳ đã chọn` : 'Điểm tích lũy toàn khóa';
        // Lấy điểm học kỳ (có tính môn F) khi xem một kỳ, điểm tích lũy khi xem nhiều kỳ.
        const snap = profile?.summarySnapshot;
        const fromPhoto = state.scope === 'all' && scoped.cpa === null && snap?.cpa_4 != null;
        const hero = {
            cpa: fromPhoto ? snap.cpa_4 : one ? scoped.semesters[0]?.gpa ?? null : scoped.cpa,
            credits: fromPhoto ? snap.accumulated_credits ?? 0 : scoped.accumulatedCredits,
        };
        const issues = checkGrades(courses, options, current);
        const { list: improve } = improveOptions(courses, options, 'A');
        const history = warningHistory(courses, options);
        const lastMain = [...history.semesters].reverse().find((s) => s.isMain && !s.pending && s.gpa !== null);
        const money = scholarship(all);
        const mains = all.semesters.filter((s) => s.gpa !== null);
        const [prev, last] = [mains[mains.length - 2], mains[mains.length - 1]];
        const delta = prev && last ? Math.round((last.gpa - prev.gpa) * 100) / 100 : null;
        const studying = courses.filter((c) => c.courseStatus === 'in_progress' && !markOf(c, all.rule).letter).reduce((a, c) => a + (Number(c.credits) || 0), 0);
        const nextReq = all.cpa !== null && all.nextTier && studying > 0 ? requiredGpaForTarget(all.cpaExact, all.creditsInGpa, studying, all.nextTier.target, all.rule) : null;
        const pct = Math.min(100, Math.round((hero.credits / all.programCredits) * 100));

        root.innerHTML = `
            <section class="hero-blue">
                <div class="hero-top-row"><div><div class="hero-meta">${esc(scopeTitle)}${fromPhoto ? ', lấy từ ảnh chụp tóm tắt' : ''}</div><h1 class="hero-title">Bảng điểm</h1></div>
                    <div class="row"><button class="hero-pill-btn" id="btnAddGrades">${icon('plus')} Nhập điểm</button><button class="hero-pill-btn" id="btnQrGrades">${icon('qr-code')} Mã QR</button></div></div>
                <div class="cpa-gauge-wrap" style="margin-top:14px;">${buildCpaGaugeSvg(hero.cpa)}
                    <div class="stack" style="gap:6px;flex:1;min-width:190px;">
                        <div><span class="badge badge-yellow">${esc((one ? null : scoped.classification) || (fromPhoto && snap.classification) || (hero.cpa === null ? 'Chưa có điểm' : 'Học kỳ này'))}</span></div>
                        ${one ? '' : `<div class="fw-700" style="font-size:15px;">${scoped.nextTier ? `Còn ${formatVnNumber(scoped.nextTier.gap)} tới ${esc(scoped.nextTier.label)}` : hero.cpa >= 3.6 ? 'Đang ở mức Xuất sắc' : 'Nhập bảng điểm để phân tích'}</div>`}
                        ${all.cpa === null ? '' : `<div class="small" style="opacity:0.9;">Hạng tốt nghiệp nếu giữ mức này: <strong>${esc(all.finalGraduationRank)}</strong>${all.downgraded ? ', đã hạ một mức' : ''}</div>`}
                        <div class="progress-track on-blue" style="margin-top:4px;"><div class="progress-fill yellow" style="width:${pct}%;"></div></div>
                        <div class="xs tabular" style="opacity:0.9;">${one ? `${hero.credits} tín chỉ đạt trong kỳ` : `${hero.credits} / ${all.programCredits} tín chỉ tích lũy`}${all.debtCredits ? `, đang nợ ${all.debtCredits}` : ''}</div>
                    </div></div>
            </section>
            ${state.undo ? `<div class="ok-strip" style="margin-bottom:14px;justify-content:space-between;"><span>Đã ghi ${state.undo.n} môn vào bảng điểm.</span><button class="btn btn-sm btn-outline" id="btnUndo">Hoàn tác</button></div>` : ''}
            ${issues.length ? `<section class="card gr-check" style="margin-bottom:14px;"><div class="card-title"><span>${issues.length} chỗ nên kiểm tra lại</span></div>
                ${issues.map((it, i) => `<div class="gr-issue ${it.level}"><div><strong>${esc(it.title)}</strong><p class="small muted">${esc(it.detail)}</p></div>
                    <button class="btn btn-sm ${it.fix ? 'btn-soft' : 'btn-outline'}" data-fix="${i}">${esc(it.fix?.label || 'Xem môn')}</button></div>`).join('')}</section>` : ''}
            <div class="gr-cols"><div class="stack">
                <section class="card">
                    <div class="gr-tools"><select class="select" id="scope" aria-label="Phạm vi tính điểm"><option value="all">Toàn khóa</option>${terms.map((s) => `<option value="${esc(s.semesterId)}" ${state.scope === s.semesterId ? 'selected' : ''}>${esc(semesterFullLabel(s))}</option>`).join('')}<option value="custom" ${state.scope === 'custom' ? 'selected' : ''}>Chọn nhiều kỳ</option></select>
                        <input class="input" id="gradeSearch" placeholder="Tìm môn học" aria-label="Tìm môn học" value="${esc(state.search)}"></div>
                    ${state.scope === 'custom' ? `<div class="row" style="gap:8px;margin-top:10px;">${terms.map((s) => `<button class="chip ${state.picked.has(s.semesterId) ? 'active' : ''}" data-pick-sem="${esc(s.semesterId)}">${esc(semesterShortLabel(s))}</button>`).join('')}</div>` : ''}
                    <div class="row gr-filters">${FILTERS.map(([k, l]) => `<button class="chip ${state.filter === k ? 'active' : ''}" data-filter="${k}">${l}</button>`).join('')}</div>
                    <div id="gradeList"></div>
                    ${courses.length ? `<div class="row-between" style="margin-top:14px;"><button class="btn btn-outline btn-sm" id="btnManageSem">${icon('layers')} Quản lý học kỳ</button><button class="btn btn-outline btn-sm" id="btnExportXlsx">${icon('download')} Xuất Excel</button></div>` : ''}
                </section>
                ${all.semesters.length ? `<section class="grid grid-2">
                    <div class="card"><div class="card-title"><span>Điểm từng học kỳ</span></div><div style="height:230px;position:relative;"><canvas id="gpaTrendCanvas" role="img" aria-label="Biểu đồ điểm trung bình từng học kỳ"></canvas></div>
                        ${nextReq?.feasible ? `<div class="xs muted" style="margin-top:8px;">Cột nhạt: điểm học kỳ này cần đạt, từ <strong>${formatVnNumber(nextReq.required)}</strong>, để lên ${esc(all.nextTier.label)}.</div>` : ''}</div>
                    <div class="card"><div class="card-title"><span>Số tín chỉ theo điểm chữ</span></div><div style="height:230px;position:relative;"><canvas id="letterDistCanvas" role="img" aria-label="Biểu đồ số tín chỉ theo điểm chữ"></canvas></div></div></section>` : ''}
            </div>
            <aside class="stack">
                ${last ? `<section class="card gr-facts">
                    <div><span>Kỳ gần nhất có điểm</span><b class="tabular">${formatVnNumber(last.gpa)}</b><small>${esc(semesterShortLabel(last))}${last.pendingCredits ? `, còn ${vn(last.pendingCredits, 0)} tín chỉ chưa có điểm` : ''}</small></div>
                    <div><span>So với kỳ trước</span><b class="tabular" style="color:${delta === null ? 'inherit' : delta < 0 ? 'var(--red)' : 'var(--green)'};">${delta === null ? 'Chưa có' : `${delta >= 0 ? '+' : ''}${formatVnNumber(delta)}`}</b><small>${prev ? esc(semesterShortLabel(prev)) : 'cần hai học kỳ'}</small></div>
                    <div><span>Tín chỉ học lại</span><b class="tabular" style="color:${all.retakeCreditsSecond > all.programCredits * 0.05 ? 'var(--red)' : 'inherit'};">${all.retakeCreditsSecond}</b><small>quá ${vn(all.fivePercentLimit)} là bị hạ bằng Giỏi, Xuất sắc</small></div></section>` : ''}
                ${improve.length ? `<section class="card"><div class="card-title"><span>Học lại môn nào thì lợi nhất</span></div>
                    ${improve.slice(0, 4).map((o) => `<div class="gr-up"><span><b>${esc(o.course.courseName)}</b><small>${esc(o.letter)}, ${o.course.credits} tín chỉ${o.studying ? ', đang học lại' : o.debt ? ', bắt buộc học lại' : ''}</small></span><span class="tabular ${o.gain > 0 ? 'up' : ''}">${o.gain >= 0.005 ? `+${formatVnNumber(o.gain)}` : o.debt ? 'trả nợ' : '+0,00'}</span></div>`).join('')}
                    <p class="xs muted" style="margin:10px 0;">Mức tăng điểm tích lũy nếu đạt A.</p>
                    <button class="btn btn-soft btn-sm" id="btnImprove">${icon('trending-up')} Chọn môn và tính thử</button></section>` : ''}
                ${all.cpa === null ? '' : `<section class="card"><div class="card-title"><span>Muốn lên hạng?</span></div><p class="small muted" style="margin:0 0 10px;">Tính điểm cần giữ ở các môn còn lại để ra trường loại Khá, Giỏi hoặc Xuất sắc.</p>
                    <div class="row"><button class="btn btn-soft btn-sm" id="btnOpenSim">${icon('calculator')} Lập mục tiêu</button>${studying ? `<button class="btn btn-outline btn-sm" id="btnTargets">${icon('target')} Điểm thi cần đạt</button>` : ''}</div></section>`}
                ${lastMain ? `<section class="card"><div class="card-title"><span>Cảnh báo và học bổng</span></div>
                    <div class="${lastMain.warning ? 'error-strip' : 'ok-strip'}">${icon(lastMain.warning ? 'triangle-alert' : 'circle-check')}<span>${lastMain.warning ? `${esc(semesterShortLabel(lastMain))} thuộc diện cảnh báo: ${esc(lastMain.reasons.join('. '))}.` : `${esc(semesterShortLabel(lastMain))} không thuộc diện cảnh báo học tập.`}</span></div>
                    ${money ? `<p class="small" style="margin:12px 0 0;">${money.tier ? `Điểm học kỳ ${formatVnNumber(money.semester.gpa)} đạt mức học bổng <strong>${money.tier}</strong> về học tập, cần rèn luyện loại ${money.conduct}.${money.failed ? ' Kỳ này có môn chưa đạt, nhiều trường không xét khi có môn F, hãy đọc thông báo của Trường.' : ''}` : `Điểm học kỳ cần thêm ${formatVnNumber(money.short)} để đạt mức Khá, mức thấp nhất được xét học bổng khuyến khích.`}</p><p class="xs muted" style="margin:6px 0 0;">Nghị định 84/2020, Điều 8. Trường xét theo quỹ và danh sách từng kỳ.</p>` : ''}
                    <button class="btn btn-outline btn-sm" id="btnWarn" style="margin-top:12px;">Xem lộ trình học vụ</button></section>` : ''}
                <p class="xs muted" style="margin:0;">Đang tính theo ${esc(all.ruleLabel)}. Điểm học kỳ tính cả môn F. Điểm tích lũy lấy các môn đã đạt, theo tín chỉ. Số liệu chính thức là trên QLHT.</p>
            </aside></div>`;

        const list = root.querySelector('#gradeList');
        const byTerm = new Map(all.semesters.map((s) => [s.semesterId, s]));
        const tries = new Map();
        courses.forEach((c) => { const k = c.courseCode || c.courseName; tries.set(k, (tries.get(k) || 0) + 1); });
        function drawList() {
            const q = fold(state.search).trim();
            const rows = courses.filter(inScope).filter((c) => {
                if (q && !fold(`${c.courseName} ${c.courseCode}`).includes(q)) return false;
                const m = markOf(c, all.rule);
                if (state.filter === 'studying') return !m.letter;
                if (state.filter === 'fail') return m.letter === 'F';
                if (state.filter === 'low') return m.points !== null && m.points < 3;
                if (state.filter === 'retake') return tries.get(c.courseCode || c.courseName) > 1;
                return true;
            });
            if (!rows.length) {
                list.innerHTML = courses.length ? '<p class="small muted" style="margin:18px 0 6px;">Không có môn nào khớp. Đổi bộ lọc hoặc phạm vi học kỳ.</p>'
                    : `<div class="empty-state"><div class="empty-icon">${icon('graduation-cap')}</div><h4>Chưa có điểm nào</h4><p>Chép bảng điểm từ QLHT rồi dán vào, chọn tệp Excel hoặc chụp ảnh. Cả khóa chỉ mất một phút.</p><button class="btn btn-primary" id="empAddG">${icon('plus')} Nhập điểm</button></div>`;
                list.querySelector('#empAddG')?.addEventListener('click', chooser);
                renderIcons(list);
                return;
            }
            const blocks = terms.map((s) => [s, rows.filter((c) => c.semesterId === s.semesterId)]).filter(([, r]) => r.length);
            const loose = rows.filter((c) => !c.semesterId);
            if (loose.length) blocks.push([null, loose]);
            list.innerHTML = blocks.map(([s, items]) => {
                const st = s && byTerm.get(s.semesterId);
                return `<section class="gr-term"><header><h3>${s ? esc(semesterFullLabel(s).replace(' · ', ', ')) : 'Chưa gắn học kỳ'}</h3><span class="small muted tabular">${st?.gpa != null ? `Học kỳ <b>${formatVnNumber(st.gpa)}</b>, tích lũy <b>${formatVnNumber(st.cumulativeCpa)}</b>` : 'Chưa có điểm'}</span></header>
                    ${items.map((c) => {
                        const m = markOf(c, all.rule);
                        const notes = [`${vn(c.credits, Number.isInteger(Number(c.credits)) ? 0 : 1)} tín chỉ`];
                        if (!m.letter) notes.push('đang học');
                        if (Number(c.attemptNumber) > 1) notes.push(`học lần ${c.attemptNumber}`);
                        if (c.passOnly) notes.push('điều kiện'); else if (m.points !== null && !all.officialByRecordId.has(c.recordId)) notes.push('không tính vào tích lũy');
                        return `<button class="gr-row" data-edit-c="${esc(c.recordId)}"><span class="gr-name"><b>${esc(c.courseName || c.courseCode)}</b><small>${esc(notes.join(', '))}</small></span>
                            <span class="gr-num tabular">${vn(c.score10)}</span><span class="gr-num gr-four tabular">${m.points === null ? '' : vn(m.points)}</span><span class="gr-letter ${tone(m.points)}" ${m.letter ? '' : 'hidden'}>${esc(m.letter)}</span></button>`;
                    }).join('')}</section>`;
            }).join('');
            list.querySelectorAll('[data-edit-c]').forEach((b) => { b.onclick = () => openCourseForm({ semesters, profile, existing: courses.find((c) => c.recordId === b.dataset.editC), onSaved: paint }); });
        }
        const addOne = () => openCourseForm({ semesters, profile, semesterId: one?.semesterId || current?.semesterId, onSaved: paint });
        const importMany = () => openImport({ semesters, profile, courses, onSaved: (undo) => { state.undo = undo; paint(); } });
        function chooser() {
            const ways = [['table', 'clipboard-paste', 'Dán bảng hoặc chọn tệp Excel', 'Nhanh nhất, đọc được cả khóa'], ['photo', 'camera', 'Chụp hoặc chọn ảnh bảng điểm', 'Nhận diện môn, tín chỉ và điểm'], ['one', 'pencil', 'Nhập từng môn', 'Có ô tính từ điểm thành phần'], ['cpa', 'award', 'Chụp ảnh tóm tắt điểm tích lũy', 'Khi chưa cần điểm từng môn']];
            openModal({
                title: 'Nhập điểm bằng cách nào?', html: `<div class="stack" style="gap:8px;">${ways.map(([k, ic, t, d]) => `<button class="gr-way" data-way="${k}"><span class="quick-icon">${icon(ic)}</span><span><b>${t}</b><small>${d}</small></span></button>`).join('')}</div>`,
                onMount: (box) => box.querySelectorAll('[data-way]').forEach((b) => {
                    b.onclick = () => {
                        closeModal();
                        ({ table: importMany, one: addOne, photo: () => navigate('ocr', { type: 'transcript' }), cpa: () => navigate('ocr', { type: 'cpa' }) })[b.dataset.way]();
                    };
                }),
            });
        }
        const on = (sel, fn) => root.querySelector(sel)?.addEventListener('click', fn);
        on('#btnAddGrades', chooser);
        on('#btnUndo', async () => { for (const id of state.undo.remove) await deleteItem('student_courses', id, true); await bulkPut('student_courses', state.undo.put); state.undo = null; toast('Đã trả bảng điểm về như trước.', 'success'); paint(); });
        on('#btnOpenSim', () => navigate('simulator'));
        on('#btnTargets', () => navigate('targets'));
        on('#btnImprove', () => navigate('simulator', { tab: 'improvement' }));
        on('#btnWarn', () => navigate('warnings'));
        on('#btnManageSem', () => navigate('semesters'));
        on('#btnExportXlsx', () => exportGradesExcel().then((t) => toast(`Đã xuất bảng điểm (.${t}).`, 'success')));
        on('#btnQrGrades', () => {
            const rank = scoped.classification || snap?.classification || 'Chưa xếp loại';
            const lines = [
                `UED Calculate - Tom tat hoc tap`,
                `Sinh vien: ${profile?.fullName || 'SV UED'} (${profile?.cohort || 'K2024'})`,
                `Pham vi: ${scopeTitle}`,
                `CPA/GPA: ${hero.cpa !== null ? formatVnNumber(hero.cpa) : '-'} / 4.00`,
                `Xep loai: ${rank}`,
                `Tin chi tich luy: ${hero.credits} / ${all.programCredits}`,
                `Tin chi hoc lai: ${all.retakeCreditsSecond}`,
            ];
            const plain = lines.join('\n').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
            openModal({
                title: 'Mã QR tóm tắt kết quả học tập',
                html: `
                    <div class="stack" style="align-items:center;text-align:center;">
                        <div class="qr-share-box" id="grQrShare"></div>
                        <pre class="xs muted" style="text-align:left;width:100%;white-space:pre-wrap;background:var(--muted);padding:10px;border-radius:12px;margin:0;">${esc(lines.join('\n'))}</pre>
                        <div class="xs muted">Tạo ngoại tuyến 100% trên thiết bị — tiện chia sẻ nhanh với phụ huynh hoặc bạn bè.</div>
                    </div>
                `,
                onMount: (root) => {
                    const box = root.querySelector('#grQrShare');
                    if (window.qrcode && box) {
                        try {
                            const qr = window.qrcode(0, 'L');
                            qr.addData(plain.slice(0, 600));
                            qr.make();
                            box.innerHTML = qr.createImgTag(4, 8);
                        } catch (_e) {
                            box.textContent = 'Không thể tạo mã QR.';
                        }
                    }
                },
            });
        });
        root.querySelectorAll('[data-fix]').forEach((b) => {
            b.onclick = async () => {
                const it = issues[b.dataset.fix];
                if (!it.fix) { openCourseForm({ semesters, profile, existing: courses.find((c) => c.recordId === it.rows[0].recordId), onSaved: paint }); return; }
                if (it.fix.remove && !await confirmDialog(it.fix.label, it.detail, 'Xóa bản thừa', true)) return;
                for (const id of it.fix.remove || []) await deleteItem('student_courses', id, true);
                await bulkPut('student_courses', it.fix.put || []);
                toast('Đã sửa.', 'success');
                paint();
            };
        });
        root.querySelector('#scope').onchange = (e) => {
            state.scope = e.target.value;
            if (state.scope === 'custom' && !state.picked.size) terms.slice(0, 2).forEach((s) => state.picked.add(s.semesterId));
            paint();
        };
        root.querySelectorAll('[data-pick-sem]').forEach((b) => { b.onclick = () => { const id = b.dataset.pickSem; if (!state.picked.delete(id)) state.picked.add(id); paint(); }; });
        root.querySelectorAll('[data-filter]').forEach((b) => { b.onclick = () => { state.filter = b.dataset.filter; root.querySelectorAll('[data-filter]').forEach((x) => x.classList.toggle('active', x === b)); drawList(); }; });
        root.querySelector('#gradeSearch').oninput = (e) => { state.search = e.target.value; drawList(); };
        drawList();
        renderIcons(root);

        if (all.semesters.length) loadChart().then((Chart) => {
            if (!root.querySelector('#gpaTrendCanvas')?.isConnected) return;
            const labels = all.semesters.map((s) => `HK${s.semesterType} ${String(s.academicYear).slice(2, 4)}-${String(s.academicYear).slice(7, 9)}`);
            const gpaData = all.semesters.map((s) => s.gpa);
            const cpaData = all.semesters.map((s) => s.cumulativeCpa);
            const borderDash = all.semesters.map(() => undefined);
            const bgColors = all.semesters.map(() => '#2455D6');
            const bdColors = all.semesters.map(() => '#2455D6');
            if (nextReq && nextReq.feasible) {
                labels.push('Kỳ này');
                gpaData.push(Math.min(4, nextReq.required));
                cpaData.push(null);
                bgColors.push('rgba(36, 85, 214, 0.08)');
                bdColors.push('#2455D6');
                borderDash.push([5, 4]);
            }
            if (gpaTrendChart) gpaTrendChart.destroy();
            gpaTrendChart = new Chart(root.querySelector('#gpaTrendCanvas'), {
                type: 'bar',
                data: {
                    labels,
                    datasets: [
                        { label: 'Học kỳ', data: gpaData, backgroundColor: bgColors, borderColor: bdColors, borderWidth: 2, borderRadius: 6, maxBarThickness: 44 },
                        { type: 'line', label: 'Tích lũy', data: cpaData, borderColor: '#182230', backgroundColor: '#FFE45C', borderWidth: 2.5, pointRadius: 5, tension: 0.2 },
                    ],
                },
                options: { responsive: true, maintainAspectRatio: false, scales: { y: { min: 0, max: 4 } }, plugins: { legend: { position: 'bottom' } } },
            });

            const distOrder = ['A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'F'];
            const distLabels = distOrder.filter((l) => all.letterDistribution[l]);
            if (letterDistChart) letterDistChart.destroy();
            letterDistChart = new Chart(root.querySelector('#letterDistCanvas'), {
                type: 'bar',
                data: {
                    labels: distLabels.length ? distLabels : ['Chưa có'],
                    datasets: [{
                        label: 'Tín chỉ',
                        data: distLabels.length ? distLabels.map((l) => all.letterDistribution[l]) : [0],
                        backgroundColor: '#3975EE',
                        maxBarThickness: 44,
                        borderRadius: 8,
                    }],
                },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
            });
        }).catch((e) => console.warn('[chart]', e));
        return { addOne, importMany };
    }

    const ready = await paint();
    if (params.add === 'course') ready.addOne();
    if (params.add === 'import') ready.importMany();
}
