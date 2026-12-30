/**
 * Xếp tín chỉ các học kỳ còn lại theo CTĐT (`#planner`).
 * Kế hoạch nằm trên máy (IndexedDB `credit_plans`) và tự lưu sau mỗi thay đổi.
 */
import { ensureSemesterExists, getAll, getById, getCurrentSemester, getProfile, putItem, uid } from '../db.js';
import { attemptOf, calculateAcademicStats, isConditionCourse, ruleForCohort } from '../calc-engine.js';
import { officialList } from '../hub/grade-insights.js';
import { newCredits, owedCourses } from '../hub/risk-engine.js';
import { creditLimits, loadLevel, matchProgram, nextTerm, termNumber } from '../hub/study-path.js';
import { openModal, closeModal, confirmDialog, esc, icon, renderIcons, semesterShortLabel, toast } from '../ui.js';

const keyOf = (c) => String(c.ma_hp || c.ten_mon || '').trim().toLowerCase();
const clone = (x) => JSON.parse(JSON.stringify(x));
const sumCredits = (list) => (list || []).reduce((s, c) => s + (Number(c.tin_chi) || 0), 0);

export async function renderCreditPlanner(container, navigate) {
    const [profile, courses, curSem, savedPlan] = await Promise.all([getProfile(), getAll('student_courses'), getCurrentSemester(), getById('credit_plans', 'main')]);
    let programs = [];
    let offline = false;
    try {
        const res = await fetch('/api/programs');
        if (res.ok) programs = await res.json();
    } catch { offline = true; }

    const limits = creditLimits(profile?.cohort);
    const term = nextTerm(curSem);
    const matched = matchProgram(profile, programs);
    const state = {
        tab: 'schedule', open: 0, loading: false, undo: null,
        nganh: savedPlan?.nganh || matched,
        guessed: !savedPlan?.nganh && !profile?.programId && Boolean(matched),
        target: Math.max(limits.min, Math.min(limits.max, Number(savedPlan?.targetCredits) || 18)),
        summer: Boolean(savedPlan?.includeSummer),
        semesters: Array.isArray(savedPlan?.semesters) ? savedPlan.semesters : [],
        edited: Boolean(savedPlan?.edited), stale: false, recs: null, summary: null, hasPlan: true,
    };

    const save = () => putItem('credit_plans', {
        planId: 'main', nganh: state.nganh, targetCredits: state.target, includeSummer: state.summer,
        semesters: state.semesters, edited: state.edited, updatedAt: new Date().toISOString(),
    });
    /** Mọi thay đổi tay đi qua đây: nhớ bản trước để hoàn tác, tính lại tín chỉ, tự lưu. */
    async function edit(change) {
        const before = { semesters: clone(state.semesters), edited: state.edited };
        if (change() === false) return;
        state.undo = before;
        state.edited = true;
        state.semesters.forEach((s) => { s.credits = sumCredits(s.courses); });
        await save();
        paint();
    }

    function offlineAdvice() {
        const rec = (c, priority, tag, reason) => ({ ma_hp: c.courseCode || '', ten_mon: c.courseName, tin_chi: Number(c.credits) || 3, priority, tag, reason });
        const stats = calculateAcademicStats(courses, { cohort: profile?.cohort, programCredits: profile?.programCredits });
        const failed = owedCourses(courses, stats.rule).filter((x) => !x.studying).map(({ list }) => rec(list[0], 1, 'Học lại', 'Môn chưa đạt, cần học lại.'));
        state.recs = {
            retake_failed: failed, overdue_required: [], upcoming_required: [], electives_needed: [],
            gpa_boost_candidates: officialList(courses, { cohort: profile?.cohort }).filter((o) => (stats.rule === 'qd1473' ? ['D'] : ['D', 'D+', 'C']).includes(o.letter) && !o.studying).map((o) => rec(o.course, 4, 'Cải thiện', `Điểm hiện tại ${o.letter}, có thể học cải thiện.`)),
        };
        state.summary = {
            completed_credits: stats.accumulatedCredits,
            failed_count: failed.length, overdue_count: 0, elective_remaining_credits: 0,
        };
    }

    async function fetchPlan(rearrange) {
        if (state.loading) return false;
        state.loading = true;
        paint();
        try {
            const res = await fetch('/api/academic/planner/recommend', {
                method: 'POST', signal: AbortSignal.timeout(25000), headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nganh: state.nganh, cohort: profile?.cohort || 'K2024', target_credits: state.target, include_summer: state.summer,
                    next_semester_type: term?.type, next_academic_year: term?.academicYear, current_semester_no: termNumber(profile?.cohort, term),
                    courses: courses.map((c) => ({
                        ma_hp: c.courseCode, ten_mon: c.courseName, tin_chi: c.credits, diem_10: c.score10, diem_he_4: c.letterGrade,
                        in_progress: c.courseStatus === 'in_progress', courseStatus: c.courseStatus, lan: c.attemptNumber || 1, pass_only: c.passOnly,
                    })),
                }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) throw Error();
            offline = false;
            Object.assign(state, { recs: json.recommendations, summary: json.summary, hasPlan: json.has_plan });
            if (rearrange) {
                if (state.semesters.length) state.undo = { semesters: clone(state.semesters), edited: state.edited };
                Object.assign(state, { semesters: json.auto_schedule || [], edited: false, stale: false, open: 0 });
                await save();
            }
        } catch {
            offline = true;
            offlineAdvice();
        }
        state.loading = false;
        paint();
        return !offline;
    }

    /** Đổi mức tín chỉ hoặc học kỳ hè: không ghi đè kế hoạch đã sửa tay. */
    async function optionsChanged() {
        if (state.edited) { state.stale = true; await save(); paint(); } else await fetchPlan(true);
    }

    const recGroups = () => {
        const r = state.recs || {};
        return [
            { title: 'Học lại sớm', items: r.retake_failed || [], empty: 'Bạn không có môn trượt.' },
            { title: 'Bắt buộc, đã trễ so với CTĐT', items: r.overdue_required || [], empty: 'Bạn không trễ học phần bắt buộc nào.' },
            { title: 'Bắt buộc kế tiếp', items: r.upcoming_required || [], empty: state.nganh ? 'Bạn đã học đủ học phần bắt buộc.' : 'Chọn ngành để nhận gợi ý theo CTĐT.' },
            { title: 'Học cải thiện để kéo CPA', items: r.gpa_boost_candidates || [], empty: 'Bạn chưa có môn điểm D, D+ hoặc C.' },
            { title: `Tự chọn, còn thiếu ${state.summary?.elective_remaining_credits || 0} TC`, items: r.electives_needed || [], empty: 'Không còn học phần tự chọn cần gợi ý.' },
        ];
    };

    function semesterCard(sem, si) {
        const list = sem.courses || [];
        const [level, warn] = loadLevel(sem.credits, sem.is_summer, limits);
        const last = state.semesters.length - 1;
        return `
            <details class="card plan-sem" data-sem="${si}" ${state.open === si ? 'open' : ''}>
                <summary>
                    <span class="plan-sem-name">${esc(sem.label)}</span>
                    <span class="small muted tabular">${list.length} môn</span>
                    ${warn ? `<span class="badge ${level === 'over' ? 'badge-red' : level === 'heavy' ? 'badge-orange' : 'badge-muted'}">${esc(warn)}</span>` : ''}
                    <strong class="tabular plan-sem-cr">${sem.credits} TC</strong>${icon('chevron-down')}
                </summary>
                <ul class="plan-list">${list.map((c, ci) => `
                    <li>
                        <button class="plan-course" data-course="${si}|${ci}"><strong>${esc(c.ten_mon)}</strong><span class="xs muted tabular">${[esc(c.ma_hp || ''), `${Number(c.tin_chi) || 0} TC`].filter(Boolean).join(', ')}</span></button>
                        ${[1, 2, 4].includes(c.priority) ? `<span class="priority-tag p${c.priority}">${esc(c.tag)}</span>` : ''}
                        <span class="plan-move">
                            <button class="btn btn-outline btn-icon btn-sm" data-mv="${si}|${ci}|-1" ${si ? '' : 'disabled'} aria-label="Chuyển ${esc(c.ten_mon)} về kỳ trước">${icon('chevron-up')}</button>
                            <button class="btn btn-outline btn-icon btn-sm" data-mv="${si}|${ci}|1" ${si === last ? 'disabled' : ''} aria-label="Chuyển ${esc(c.ten_mon)} sang kỳ sau">${icon('chevron-down')}</button>
                        </span>
                    </li>`).join('') || '<li class="small muted">Kỳ này chưa có môn nào.</li>'}</ul>
                <div class="row plan-sem-tools">
                    <button class="btn btn-soft btn-sm" data-copy="${si}" ${list.length ? '' : 'disabled'}>${icon('copy')} Sao chép danh sách đăng ký</button>
                    <button class="btn btn-outline btn-sm" data-add="${si}">${icon('plus')} Thêm môn</button>
                    <button class="btn btn-outline btn-sm" data-del="${si}">Xóa kỳ</button>
                </div>
            </details>`;
    }

    function paint() {
        const sum = state.summary || {};
        const studying = newCredits(courses.filter((c) => c.courseStatus !== 'in_progress' || !curSem || c.semesterId === curSem.semesterId), ruleForCohort(profile?.cohort));
        const need = Math.max(0, (Number(profile?.programCredits) || 130) - (sum.completed_credits || 0) - studying);
        const last = state.semesters[state.semesters.length - 1];
        const top = Math.max(limits.max, ...state.semesters.map((s) => s.credits || 0));
        const first = state.semesters[0];
        const planned = sumCredits(state.semesters.flatMap((s) => s.courses || []));

        container.innerHTML = `
            <section class="hero-blue">
                <div class="hero-meta">${esc(state.nganh || 'Chưa chọn chương trình đào tạo')}</div>
                <h1 class="hero-title">${!last ? 'Xếp tín chỉ' : state.hasPlan ? `Học xong vào ${esc(last.label)}` : `Còn cần ${need} tín chỉ`}</h1>
                <div class="small" style="opacity:.92;margin-top:4px;">${last ? `Đã đạt ${sum.completed_credits ?? 0} TC, đang học ${studying} TC${state.hasPlan ? `, còn cần ${need} TC để đủ ${Number(profile?.programCredits) || 130}` : ''}. Kế hoạch đang xếp ${planned} TC trong ${state.semesters.length} kỳ.` : 'Chọn ngành để ứng dụng chia các môn còn lại vào từng học kỳ.'}</div>
                ${state.semesters.length ? `<div class="plan-bars" role="list">${state.semesters.map((s, i) => `
                    <button role="listitem" class="plan-bar ${state.open === i ? 'on' : ''}" data-bar="${i}" aria-label="${esc(s.label)}: ${s.credits} tín chỉ"><b class="tabular">${s.credits}</b><i style="height:${Math.max(4, Math.round((s.credits / top) * 54))}px"></i><span>${esc(s.label).replace(/^(HK \S+|Kỳ) /, '$1<br>')}</span></button>`).join('')}</div>` : ''}
            </section>

            <details class="card plan-options" ${state.nganh && !state.guessed ? '' : 'open'}>
                <summary><strong>Ngành và mức tín chỉ</strong><span class="small muted">${state.target} TC mỗi kỳ${state.summer ? ', có học hè' : ''}</span>${icon('chevron-down')}</summary>
                ${state.guessed ? `<div class="warn-strip small">${icon('info')}<span>Đã chọn theo ngành trong hồ sơ của bạn. Hãy kiểm tra lại đúng khóa.</span></div>` : ''}
                <div class="form-grid">
                    <div class="field"><label for="plProgram">Chương trình đào tạo</label>
                        <select class="select" id="plProgram"><option value="">Chưa chọn, chỉ gợi ý học lại và cải thiện</option>${programs.map((p) => `<option ${p.nganh === state.nganh ? 'selected' : ''} value="${esc(p.nganh)}">${esc(p.nganh)}</option>`).join('')}</select></div>
                    <div class="field"><label for="plTarget">Mức mong muốn mỗi kỳ chính: <strong class="tabular" id="plTargetLbl">${state.target} TC</strong></label>
                        <input type="range" id="plTarget" min="${limits.min}" max="${limits.max}" value="${state.target}">
                        <span class="xs muted">Khóa của bạn được đăng ký ${limits.min} đến ${limits.max} TC mỗi học kỳ chính (${esc(limits.source)}). ${esc(limits.note)}</span></div>
                </div>
                <label class="plan-check small"><input type="checkbox" id="plSummer" ${state.summer ? 'checked' : ''}> Xếp thêm học kỳ hè, tối đa 9 TC${limits.summer ? ` (trường cho phép ${limits.summer} TC)` : ''}</label>
            </details>

            ${offline ? `<div class="warn-strip small">${icon('wifi-off')}<span>Đang ngoại tuyến. Bạn vẫn sửa được kế hoạch đã lưu trên máy.</span></div>` : ''}
            ${state.stale ? `<div class="warn-strip small plan-stale">${icon('info')}<span>Bạn đã sửa tay kế hoạch này nên mức mới chưa được áp dụng.</span><button class="btn btn-sm btn-soft" data-rearrange>Xếp lại</button></div>` : ''}
            ${!state.hasPlan && state.nganh && !offline ? `<div class="warn-strip small">${icon('info')}<span>CTĐT khóa này chưa ghi học kỳ và chưa tách môn tự chọn, nên kế hoạch có thể dư môn. Thứ tự môn dựa theo khóa trước cùng ngành. Hãy gỡ môn bạn không học.</span></div>` : ''}

            <div class="row-between plan-head">
                <div class="segmented">
                    <button class="seg-btn ${state.tab === 'schedule' ? 'active' : ''}" data-ptab="schedule">Kế hoạch</button>
                    <button class="seg-btn ${state.tab === 'recommend' ? 'active' : ''}" data-ptab="recommend">Gợi ý môn</button>
                </div>
                <div class="row">
                    ${state.undo ? `<button class="btn btn-outline btn-sm" id="plUndo">${icon('undo-2')} Hoàn tác</button>` : ''}
                    <button class="btn btn-soft btn-sm" data-rearrange>${icon('refresh-cw')} Xếp lại</button>
                </div>
            </div>
            ${state.loading ? '<div class="card empty-state"><p>Đang xếp môn vào các học kỳ.</p></div>' : state.tab === 'schedule' ? `
                <div class="stack">
                    ${state.semesters.map(semesterCard).join('') || `<div class="card empty-state"><div class="empty-icon">${icon('sliders-horizontal')}</div><h4>Chưa có kế hoạch</h4><p>Chọn ngành ở trên, hoặc thêm một học kỳ rồi tự xếp môn.</p></div>`}
                    <div class="row">
                        <button class="btn btn-outline btn-sm" id="plAddSem">${icon('plus')} Thêm học kỳ</button>
                        ${first?.courses?.length && term ? `<button class="btn btn-outline btn-sm" id="plApply">${icon('graduation-cap')} Đưa ${esc(first.label)} vào bảng điểm</button>` : ''}
                    </div>
                    <p class="xs muted" style="margin:0;">Kế hoạch tự lưu trên máy. Trước khi đăng ký, hãy xem học phần nào thật sự được mở trong thông báo của trường.</p>
                </div>` : `
                <div class="stack">${recGroups().map((g, gi) => `
                    <details class="card plan-sem" ${gi < 3 && g.items.length ? 'open' : ''}>
                        <summary><span class="plan-sem-name">${esc(g.title)}</span><strong class="tabular plan-sem-cr">${g.items.length} môn</strong>${icon('chevron-down')}</summary>
                        <ul class="plan-list">${g.items.map((it, ii) => {
                            const at = state.semesters.find((s) => (s.courses || []).some((c) => keyOf(c) === keyOf(it)));
                            return `<li><div class="plan-course"><strong>${esc(it.ten_mon)}</strong><span class="xs muted">${Number(it.tin_chi)} TC. ${esc(it.reason || '')}</span></div>${at ? `<span class="badge badge-blue">${esc(at.label)}</span>` : `<button class="btn btn-soft btn-sm" data-rec="${gi}|${ii}">Thêm</button>`}</li>`;
                        }).join('') || `<li class="small muted">${esc(g.empty)}</li>`}</ul>
                    </details>`).join('')}</div>`}`;
        if (state.loading) container.querySelectorAll('input, select, button').forEach((el) => { el.disabled = true; });
        renderIcons(container);
        wire(first);
    }

    function wire(first) {
        const on = (sel, fn, ev = 'onclick') => container.querySelectorAll(sel).forEach((el) => { el[ev] = () => fn(el); });
        const nums = (s) => s.split('|').map(Number);
        on('#plProgram', async (el) => {
            if (state.edited && !(await confirmDialog('Đổi ngành', 'Đổi ngành sẽ xếp lại toàn bộ kế hoạch bạn đã sửa.', 'Đổi và xếp lại'))) { el.value = state.nganh; return; }
            state.nganh = el.value;
            state.guessed = false;
            profile.programId = el.value;
            await putItem('student_profile', profile, true);
            await fetchPlan(true);
        }, 'onchange');
        const range = container.querySelector('#plTarget');
        range.oninput = () => { state.target = Number(range.value); container.querySelector('#plTargetLbl').textContent = `${state.target} TC`; };
        range.onchange = optionsChanged;
        on('#plSummer', (el) => { state.summer = el.checked; optionsChanged(); }, 'onchange');
        on('[data-rearrange]', async () => {
            if (state.edited && !(await confirmDialog('Xếp lại kế hoạch', 'Các chỉnh sửa tay sẽ được thay bằng kế hoạch mới. Bạn vẫn bấm Hoàn tác được.', 'Xếp lại'))) return;
            toast(await fetchPlan(true) ? 'Đã xếp lại kế hoạch.' : 'Không kết nối được máy chủ, kế hoạch giữ nguyên.', offline ? 'warning' : 'success');
        });
        on('#plUndo', async () => { Object.assign(state, state.undo, { undo: null }); await save(); paint(); });
        on('[data-ptab]', (el) => { state.tab = el.dataset.ptab; paint(); });
        on('[data-bar]', (el) => {
            state.tab = 'schedule';
            state.open = Number(el.dataset.bar);
            paint();
            container.querySelector(`[data-sem="${state.open}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
        on('details[data-sem]', (el) => {
            if (el.open) {
                state.open = Number(el.dataset.sem);
                container.querySelectorAll('details[data-sem]').forEach((d) => { if (d !== el) d.open = false; });
            } else if (state.open === Number(el.dataset.sem)) state.open = -1;
            container.querySelectorAll('[data-bar]').forEach((b) => b.classList.toggle('on', Number(b.dataset.bar) === state.open));
        }, 'ontoggle');
        on('[data-mv]', (el) => edit(() => {
            const [si, ci, dir] = nums(el.dataset.mv);
            const [c] = state.semesters[si].courses.splice(ci, 1);
            state.semesters[si + dir].courses.push(c);
            toast(`Đã chuyển ${c.ten_mon} sang ${state.semesters[si + dir].label}.`, 'success');
        }));
        on('[data-course]', (el) => courseForm(...nums(el.dataset.course)));
        on('[data-add]', (el) => courseForm(Number(el.dataset.add), -1));
        on('[data-copy]', async (el) => {
            const s = state.semesters[Number(el.dataset.copy)];
            const text = [`Đăng ký ${s.label} (${s.credits} TC)`, ...s.courses.map((c) => [c.ma_hp, c.ten_mon, `${c.tin_chi} TC`].filter(Boolean).join('\t'))].join('\n');
            try { await navigator.clipboard.writeText(text); toast('Đã sao chép. Dán vào ghi chú để mở khi đăng ký.', 'success'); } catch { openModal({ title: `Danh sách ${s.label}`, html: `<textarea class="textarea" rows="10" readonly>${esc(text)}</textarea>` }); }
        });
        on('[data-del]', (el) => {
            const s = state.semesters[Number(el.dataset.del)];
            edit(() => { state.semesters.splice(Number(el.dataset.del), 1); state.open = 0; toast(`Đã xóa ${s.label}. Bấm Hoàn tác nếu xóa nhầm.`, 'success'); });
        });
        on('#plAddSem', () => edit(() => {
            const prev = [...state.semesters].reverse().find((s) => !s.is_summer && s.academic_year);
            const t = prev ? nextTerm({ academicYear: prev.academic_year, semesterType: prev.semester_type }) : term;
            state.semesters.push({ id: uid('ps'), label: t ? `HK ${t.type} ${t.academicYear.slice(2, 4)}–${t.academicYear.slice(7)}` : `Kỳ +${state.semesters.length + 1}`, academic_year: t?.academicYear, semester_type: t?.type, is_summer: false, courses: [], credits: 0 });
            state.open = state.semesters.length - 1;
        }));
        on('[data-rec]', (el) => {
            const [gi, ii] = nums(el.dataset.rec);
            const item = recGroups()[gi].items[ii];
            edit(() => {
                if (!state.semesters.length) state.semesters.push({ id: uid('ps'), label: term ? `HK ${term.type} ${term.academicYear.slice(2, 4)}–${term.academicYear.slice(7)}` : 'Kỳ tới', academic_year: term?.academicYear, semester_type: term?.type, is_summer: false, courses: [], credits: 0 });
                state.semesters[0].courses.push({ ...item });
                toast(`Đã thêm ${item.ten_mon} vào ${state.semesters[0].label}.`, 'success');
            });
        });
        on('#plApply', () => applyToTranscript(first));
    }

    function courseForm(si, ci) {
        const sem = state.semesters[si];
        const c = ci >= 0 ? sem.courses[ci] : { ma_hp: '', ten_mon: '', tin_chi: 3 };
        openModal({
            title: ci >= 0 ? 'Học phần trong kế hoạch' : `Thêm môn vào ${sem.label}`,
            html: `<form class="stack" id="planEdit">
                ${c.reason ? `<p class="small muted" style="margin:0;">${esc(c.reason)}</p>` : ''}
                <div class="field"><label for="peName">Tên môn</label><input class="input" id="peName" required value="${esc(c.ten_mon)}"></div>
                <div class="form-grid"><div class="field"><label for="peCode">Mã học phần</label><input class="input" id="peCode" value="${esc(c.ma_hp || '')}"></div>
                <div class="field"><label for="peCr">Tín chỉ</label><input class="input" id="peCr" required type="number" min="0" max="20" value="${Number(c.tin_chi)}"></div></div>
                <div class="field"><label for="peSem">Học kỳ</label><select class="select" id="peSem">${state.semesters.map((s, i) => `<option value="${i}" ${i === si ? 'selected' : ''}>${esc(s.label)}, đang có ${s.credits} TC</option>`).join('')}</select></div>
                <div class="row-between">${ci >= 0 ? `<button type="button" class="btn btn-danger btn-sm" id="peDel">${icon('trash-2')} Gỡ khỏi kế hoạch</button>` : '<span></span>'}<button class="btn btn-primary">Lưu</button></div></form>`,
            onMount(root) {
                root.querySelector('#planEdit').onsubmit = (e) => {
                    e.preventDefault();
                    const next = { ...c, ten_mon: root.querySelector('#peName').value.trim(), ma_hp: root.querySelector('#peCode').value.trim(), tin_chi: Number(root.querySelector('#peCr').value) };
                    const to = Number(root.querySelector('#peSem').value);
                    if (!next.ten_mon) return;
                    const at = state.semesters.find((s, i) => (s.courses || []).some((x, j) => keyOf(x) === keyOf(next) && !(i === si && j === ci)));
                    if (at) { toast(`${next.ten_mon} đã có trong ${at.label}.`, 'warning'); return; }
                    closeModal();
                    edit(() => {
                        if (ci < 0) state.semesters[to].courses.push(next);
                        else if (to === si) sem.courses[ci] = next;
                        else { sem.courses.splice(ci, 1); state.semesters[to].courses.push(next); }
                        state.open = to;
                    });
                };
                const del = root.querySelector('#peDel');
                if (del) del.onclick = () => { closeModal(); edit(() => { sem.courses.splice(ci, 1); }); };
            },
        });
    }

    async function applyToTranscript(first) {
        const year = first.academic_year || term.academicYear;
        const type = first.semester_type || term.type;
        if (!(await confirmDialog(`Đưa ${first.label} vào bảng điểm`, `${first.courses.length} môn sẽ được thêm vào bảng điểm học kỳ đó ở trạng thái đang học. Học kỳ hiện tại không đổi.`, 'Thêm vào bảng điểm'))) return;
        const sem = await ensureSemesterExists(year, type);
        const all = await getAll('student_courses');
        const had = all.filter((x) => x.semesterId === sem.semesterId);
        let added = 0;
        for (const c of first.courses) {
            if (had.some((x) => (c.ma_hp && x.courseCode === c.ma_hp) || (x.courseName || '').toLowerCase() === c.ten_mon.toLowerCase())) continue;
            const fresh = {
                recordId: uid('sc'), semesterId: sem.semesterId, academicYear: sem.academicYear, semesterType: sem.semesterType,
                courseCode: c.ma_hp || '', courseName: c.ten_mon, credits: Number(c.tin_chi) || 3, score10: null, letterGrade: '', gradePoint: null,
                courseStatus: 'in_progress', passOnly: isConditionCourse(c.ten_mon), source: 'credit_planner',
            };
            await putItem('student_courses', { ...fresh, attemptNumber: attemptOf(fresh, all) });
            added += 1;
        }
        toast(added ? `Đã thêm ${added} môn vào ${semesterShortLabel(sem)}.` : `Các môn này đã có trong ${semesterShortLabel(sem)}.`, 'success');
        if (added) navigate('grades');
    }

    await fetchPlan(!Array.isArray(savedPlan?.semesters));
}
