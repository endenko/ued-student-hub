/** Tính điểm dự kiến: mục tiêu ra trường, thử điểm từng môn, học cải thiện, điểm thi cần đạt. Không sửa bảng điểm. */
import { getAll, getProfile, putItem } from '../db.js';
import { bandsForRule, formatVnNumber, requiredGpaForTarget, ruleForCohort } from '../calc-engine.js';
import { examTargets } from '../hub/exam-target.js';
import { RANKS, improveOptions, markOf, optionsOf, planForTarget, whatIf } from '../hub/grade-insights.js';
import { esc, icon, renderIcons, toast } from '../ui.js';

const TABS = [['target', 'Mục tiêu'], ['single', 'Thử điểm'], ['improvement', 'Học lại'], ['exam', 'Điểm thi']];
const f = formatVnNumber;
const dec = (v) => { const s = String(v ?? '').trim().replace(',', '.'); return s === '' ? null : Number(s); };
const signed = (v) => `${v < 0 ? '−' : '+'}${f(Math.abs(v))}`;

export async function renderSimulator(root, navigate, params = {}) {
    const [profile, courses] = await Promise.all([getProfile(), getAll('student_courses')]);
    const options = optionsOf(profile);
    const rule = ruleForCohort(profile?.cohort);
    const letters = bandsForRule(rule).map(([l]) => l);
    const { base } = improveOptions(courses, options);
    const snap = profile?.summarySnapshot;
    // Mới chụp ảnh tóm tắt, chưa có điểm từng môn: vẫn tính được mục tiêu từ hai con số tổng.
    const quick = base.cpa === null && snap?.cpa_4 != null ? { cpa: Number(snap.cpa_4), credits: Number(snap.accumulated_credits) || 0 } : null;
    const state = { tab: TABS.some(([k]) => k === params.tab) ? params.tab : 'target', target: Number(params.target) || Number(profile?.targetCPA) || base.nextTier?.target || 3.2, marks: {}, letter: 'A', picked: new Set(), parts: [[null, 20], [null, 30]], examWeight: 50 };

    root.innerHTML = `<section class="hero-blue"><div class="hero-meta">${base.cpa !== null ? `Đang có ${f(base.cpa)} trên ${base.creditsInGpa} tín chỉ` : quick ? `Đang có ${f(quick.cpa)} trên ${quick.credits} tín chỉ, theo ảnh tóm tắt` : 'Chưa có điểm trong máy'}</div><h1 class="hero-title">Tính điểm dự kiến</h1><p class="small" style="margin:6px 0 0;opacity:.9;">Thử thoải mái, bảng điểm thật không đổi.</p></section>
        <div class="sim-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-tab="${k}">${l}</button>`).join('')}</div><div id="simBody"></div>`;
    const body = root.querySelector('#simBody');
    const empty = '<section class="card empty-state"><h4>Cần bảng điểm trước</h4><p>Nhập điểm các môn đã học, trang này sẽ tính được ngay.</p><button class="btn btn-primary" data-go="grades">Mở bảng điểm</button></section>';

    function target() {
        const rem = quick ? Math.max(0, base.programCredits - quick.credits) : 0;
        const p = quick ? null : planForTarget(courses, options, state.target);
        const all = quick ? requiredGpaForTarget(quick.cpa, quick.credits, rem, state.target, rule) : p.all;
        const remaining = quick ? rem : p.remaining;
        const reached = quick ? quick.cpa >= state.target : p.reached;
        const best = quick ? (quick.cpa * quick.credits + 4 * rem) / (quick.credits + rem || 1) : p.best;
        const label = [...RANKS].reverse().find(([, v]) => state.target >= v - 1e-9)?.[0];
        const ok = all ? all.feasible : reached;
        body.innerHTML = `<section class="card stack"><div class="row" style="gap:8px;">${RANKS.map(([l, v]) => `<button class="chip ${Math.abs(v - state.target) < 0.001 ? 'active' : ''}" data-v="${v}">${l}, từ ${f(v, 1)}</button>`).join('')}
                <label class="row small" style="gap:8px;">Mức khác <input class="input tabular" id="tg" inputmode="decimal" style="width:84px;" value="${f(state.target)}"></label></div>
            <div class="sim-out ${ok ? '' : 'no'}">${!all ? `<div class="big">${reached ? 'Đã đạt' : 'Chưa đạt'}</div><p>Bạn đã đủ tín chỉ của chương trình, chỉ còn đường học cải thiện.</p>`
                : all.alreadyReached ? '<div class="big">Đã chắc</div><p>Các môn còn lại chỉ cần đạt là giữ được mức này.</p>'
                    : ok ? `<div class="big">${f(all.required)}</div><p>là điểm trung bình cần giữ ở ${remaining} tín chỉ còn lại${label ? ` để ra trường loại ${label}` : ''}. Tương đương các môn đạt khoảng <strong>${all.equivalentLetter}</strong>.</p>`
                        : `<div class="big">Không kịp</div><p>Dù ${remaining} tín chỉ còn lại đều 4,0 thì cũng chỉ lên tới ${f(best)}. Cần học cải thiện thêm.</p>`}</div>
            ${p ? `${p.now ? `<div class="sim-way"><h3>Riêng các môn đang học (${p.nowCredits} tín chỉ)</h3><p class="small muted">${reached ? `Đang trên mức này. Giữ trung bình từ ${f(p.now.required)} là không bị tụt xuống dưới.` : p.now.feasible ? `Trung bình từ ${f(p.now.required)}, khoảng ${p.now.equivalentLetter} mỗi môn, thì cuối kỳ này đã lên tới nơi.` : 'Một học kỳ chưa đủ để lên mức này, cần chia ra nhiều kỳ.'}</p></div>` : ''}
            ${reached ? '' : `<div class="sim-way"><h3>Nếu chỉ học cải thiện</h3><p class="small muted">${!p.improve.picks.length ? (p.overLimit || !p.retakeLeft ? `Đã học lại ${p.base.retakeCreditsSecond} tín chỉ, thêm nữa sẽ vượt 5% chương trình và bị hạ một mức bằng.` : 'Không còn môn nào cải thiện được trong giới hạn học lại 5% chương trình.') : `Học lại và đạt A ở ${p.improve.picks.map((o) => `<strong>${esc(o.course.courseName)}</strong>`).join(', ')} (${p.improve.credits} tín chỉ) thì ${p.improve.reached ? 'đủ lên' : 'mới lên'} ${f(p.improve.cpa)}.`}</p></div>`}
            ${state.target >= 3.2 ? `<div class="${p.overLimit ? 'error-strip' : 'warn-strip'}">${icon('triangle-alert')}<span>${p.overLimit ? `Tín chỉ học lại đang là ${p.base.retakeCreditsSecond}, quá 5% chương trình (${f(p.limit, 1)}). Hạng Giỏi hoặc Xuất sắc sẽ bị hạ một mức.` : `Còn được học lại tối đa ${p.retakeLeft} tín chỉ. Quá 5% chương trình (${f(p.limit, 1)} tín chỉ) thì hạng Giỏi, Xuất sắc bị hạ một mức. Nguồn: QĐ ${rule === 'qd1473' ? '1473, Điều 25' : '1586, Điều 13 khoản 4'}.`}</span></div>` : ''}` : ''}
            <div class="row"><button class="btn btn-soft" id="keep">${icon('target')} ${Number(profile?.targetCPA) === state.target ? 'Đang là mục tiêu của bạn' : 'Đặt làm mục tiêu'}</button>${courses.some((c) => !markOf(c, rule).letter) ? '<button class="btn btn-outline" data-go="targets">Chia ra điểm thi từng môn</button>' : ''}</div></section>`;
        body.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { state.target = Number(b.dataset.v); paint(); }; });
        body.querySelector('#tg').onchange = (e) => { const v = dec(e.target.value); if (v >= 1 && v <= 4) { state.target = v; paint(); } else { toast('Mục tiêu phải từ 1,00 đến 4,00.', 'error'); e.target.value = f(state.target); } };
        body.querySelector('#keep').onclick = async () => { profile.targetCPA = state.target; await putItem('student_profile', profile, true); toast('Đã lưu mục tiêu.', 'success'); paint(); };
    }

    function result(marks, note = '') {
        const r = whatIf(courses, marks, options);
        const delta = (r.after.cpa ?? 0) - (r.base.cpa ?? 0);
        const lost = r.after.downgraded && !r.base.downgraded && r.after.cpa >= 3.2;
        return `<div class="sim-out"><div class="big">${r.after.cpa === null ? 'Chưa có' : f(r.after.cpa)}</div><p>${marks.length ? `${r.base.cpa === null ? '' : `${signed(delta)} so với hiện tại. `}Xếp loại ${esc(r.after.classification || '')}.` : note}${lost ? ` Nhưng học lại ${r.after.retakeCreditsSecond} tín chỉ là quá 5%, hạng bằng bị hạ còn ${esc(r.after.finalGraduationRank)}.` : ''}</p></div>`;
    }

    function single() {
        const list = [...courses].sort((a, b) => Number(Boolean(markOf(a, rule).letter)) - Number(Boolean(markOf(b, rule).letter)) || String(b.semesterId).localeCompare(String(a.semesterId)));
        const open = list.filter((c) => !c.passOnly);
        const marks = () => Object.entries(state.marks).map(([id, letter]) => ({ course: courses.find((c) => c.recordId === id), letter }));
        body.innerHTML = `<section class="card stack"><div class="sticky-out" id="out"></div><div class="row-between"><p class="small muted" style="margin:0;">Môn đang học lấy điểm bạn chọn. Môn đã có điểm thì tính như học lại.</p><button class="btn btn-sm btn-outline" id="reset">${icon('rotate-ccw')} Đặt lại</button></div>
            <div>${open.map((c) => { const m = markOf(c, rule); return `<div class="sim-row"><span class="gr-name"><b>${esc(c.courseName)}</b><small>${c.credits} tín chỉ, ${m.letter ? `đang là ${m.letter}` : 'đang học'}</small></span><select class="select" data-m="${esc(c.recordId)}" aria-label="Điểm thử ${esc(c.courseName)}"><option value="">Giữ</option>${letters.map((l) => `<option ${state.marks[c.recordId] === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`; }).join('')}</div></section>`;
        const draw = () => { body.querySelector('#out').innerHTML = result(marks(), 'Chọn điểm cho vài môn bên dưới để xem điểm tích lũy đổi thế nào.'); };
        body.querySelectorAll('[data-m]').forEach((s) => { s.onchange = () => { if (s.value) state.marks[s.dataset.m] = s.value; else delete state.marks[s.dataset.m]; draw(); }; });
        body.querySelector('#reset').onclick = () => { state.marks = {}; paint(); };
        draw();
    }

    function improvement() {
        const { list } = improveOptions(courses, options, state.letter);
        const picks = () => list.filter((o) => state.picked.has(o.key)).map((o) => ({ course: o.course, letter: state.letter }));
        body.innerHTML = `<section class="card stack"><div class="sticky-out" id="out"></div>
            <div class="row" style="gap:8px;"><span class="small muted">Nếu học lại và đạt</span>${letters.filter((l) => ['A', 'B+', 'B'].includes(l)).map((l) => `<button class="chip ${state.letter === l ? 'active' : ''}" data-l="${l}">${l}</button>`).join('')}</div>
            <p class="small muted" style="margin:0;">Xếp theo mức tăng điểm tích lũy. Môn F phải học lại nên đứng đầu. ${rule === 'qd1473' ? 'Khóa 2020 trở về trước chỉ cải thiện được môn D.' : 'Môn đã đạt thì giữ điểm cao nhất, học lại không sợ bị thấp đi.'}</p>
            <div>${list.map((o) => `<div class="sim-row"><label><input type="checkbox" data-k="${esc(o.key)}" ${state.picked.has(o.key) ? 'checked' : ''}><span class="gr-name"><b>${esc(o.course.courseName)}</b><small>${o.letter}, ${o.course.credits} tín chỉ${o.debt ? ', đang nợ' : ''}${o.studying ? ', đang học lại' : ''}</small></span></label><strong class="tabular" style="color:${o.gain >= 0.005 ? 'var(--green)' : 'var(--text-2)'};">${signed(Math.round(o.gain * 100) / 100)}</strong></div>`).join('') || '<p>Không còn môn nào thấp hơn mức này.</p>'}</div></section>`;
        const draw = () => { body.querySelector('#out').innerHTML = result(picks(), 'Đánh dấu những môn định học lại.'); };
        body.querySelectorAll('[data-k]').forEach((c) => { c.onchange = () => { if (c.checked) state.picked.add(c.dataset.k); else state.picked.delete(c.dataset.k); draw(); }; });
        body.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => { state.letter = b.dataset.l; paint(); }; });
        draw();
    }

    function exam() {
        const names = ['Quá trình', 'Giữa kỳ'];
        body.innerHTML = `<section class="card"><p class="small muted" style="margin:0;">Tính nhanh cho một môn bất kỳ. Môn đang học trong bảng điểm thì mở <a href="#targets">Điểm thi cần đạt</a> để lưu lại.</p>
            <div class="part-grid">${names.map((n, i) => `<div class="field"><label>${n}</label><div class="part"><input class="input tabular" inputmode="decimal" data-s="${i}" aria-label="Điểm ${n}" placeholder="Điểm" value="${state.parts[i][0] ?? ''}"><input class="input tabular" inputmode="numeric" data-w="${i}" aria-label="Trọng số ${n}" value="${state.parts[i][1]}"><span>%</span></div></div>`).join('')}
            <div class="field"><label>Thi cuối kỳ</label><div class="part"><input class="input" disabled placeholder="Cần tìm" aria-label="Điểm thi"><input class="input tabular" inputmode="numeric" id="ew" aria-label="Trọng số thi" value="${state.examWeight}"><span>%</span></div></div></div><div id="out"></div></section>`;
        const draw = () => {
            state.parts = names.map((_, i) => [dec(body.querySelector(`[data-s="${i}"]`).value), dec(body.querySelector(`[data-w="${i}"]`).value) || 0]);
            state.examWeight = dec(body.querySelector('#ew').value) || 0;
            const r = examTargets(names.map((name, i) => ({ name, score: state.parts[i][0], weight: state.parts[i][1] })), state.examWeight, rule);
            body.querySelector('#out').innerHTML = r.error ? `<div class="error-strip">${esc(r.error)}</div>` : `<p class="small muted">${r.missing.length ? `Chưa có điểm ${r.missing.join(', ').toLowerCase()}, nên số dưới đây là mức trung bình cần giữ ở mọi phần còn lại.` : 'Điểm thi tối thiểu để được từng mức:'}</p><div class="target-strip" role="list">${r.rows.map((x) => `<span role="listitem" class="${x.ok ? '' : 'off'}"><b>${x.letter}</b>${x.ok ? f(x.exam, 1) : 'không thể'}</span>`).join('')}</div>`;
        };
        body.oninput = draw;
        draw();
    }

    function paint() {
        root.querySelectorAll('[data-tab]').forEach((b) => { b.classList.toggle('active', b.dataset.tab === state.tab); b.setAttribute('aria-selected', b.dataset.tab === state.tab); });
        body.oninput = null;
        if (state.tab === 'exam') exam();
        else if (!courses.length && !(quick && state.tab === 'target')) body.innerHTML = empty;
        else ({ target, single, improvement })[state.tab]();
        body.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => navigate(b.dataset.go); });
        renderIcons(body);
    }
    root.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { state.tab = b.dataset.tab; paint(); }; });
    paint();
}
