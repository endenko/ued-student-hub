/**
 * UED Calculate — Smart Credit Planner & Course Recommender (`#planner`)
 * Reuses real UED CTĐT curriculum (roadmap.py) + regulations via POST /api/academic/planner/recommend.
 * Supports credit-load presets (15 / 18 / 22 TC), summer semester packing, moving courses across semesters,
 * local-first saving in IndexedDB v5 (`credit_plans`), and 1-click apply to current semester transcript.
 */
import { getAll, getById, getCurrentSemester, getProfile, putItem, uid } from '../db.js';
import { openModal, closeModal, esc, icon, renderIcons, semesterShortLabel, toast } from '../ui.js';

function loadStatusMeta(credits, isSummer = false) {
    if (isSummer) {
        if (credits > 9) return { cls: 'over', label: 'Vượt chuẩn hè (9 TC)' };
        if (credits >= 7) return { cls: 'heavy', label: 'Hè khá nặng' };
        if (credits >= 3) return { cls: 'ideal', label: 'Hè hợp lý' };
        return { cls: 'low', label: 'Hè nhẹ' };
    }
    if (credits > 24) return { cls: 'over', label: 'Vượt trần 24 TC!' };
    if (credits >= 22) return { cls: 'heavy', label: 'Tăng tốc / Nặng' };
    if (credits >= 14) return { cls: 'ideal', label: 'Cân đối' };
    return { cls: 'low', label: 'Nhẹ (<14 TC)' };
}

function priorityClass(p) {
    return `p${Math.max(1, Math.min(5, Number(p) || 3))}`;
}

export async function renderCreditPlanner(container, navigate) {
    const [profile, courses, curSem, savedPlan] = await Promise.all([
        getProfile(),
        getAll('student_courses'),
        getCurrentSemester(),
        getById('credit_plans', 'main'),
    ]);

    let programs = [];
    let offlineMode = false;
    try {
        const res = await fetch('/api/programs');
        if (res.ok) programs = await res.json();
    } catch (_e) {
        offlineMode = true;
    }

    const state = {
        tab: 'schedule', // schedule | recommend
        nganh: savedPlan?.nganh || profile?.programId || (programs[0]?.nganh || ''),
        targetCredits: Number(savedPlan?.targetCredits) || 18,
        includeSummer: Boolean(savedPlan?.includeSummer),
        semesters: Array.isArray(savedPlan?.semesters) ? savedPlan.semesters : [],
        recommendations: null,
        summary: null,
        loading: false,
    };

    function recalcSem(sem) {
        sem.credits = (sem.courses || []).reduce((s, c) => s + (Number(c.tin_chi) || 0), 0);
        sem.load_status = loadStatusMeta(sem.credits, sem.is_summer).cls;
    }

    function buildOfflineFallback() {
        const failed = courses.filter((c) => c.courseStatus === 'failed' || String(c.letterGrade || '').toUpperCase() === 'F')
            .map((c) => ({
                ma_hp: c.courseCode || '',
                ten_mon: c.courseName,
                tin_chi: Number(c.credits) || 3,
                priority: 1,
                tag: 'Học lại',
                reason: 'Môn chưa đạt (F) — phân tích ngoại tuyến.',
            }));
        const boost = courses.filter((c) => ['D', 'D+', 'C'].includes(String(c.letterGrade || '').toUpperCase()))
            .map((c) => ({
                ma_hp: c.courseCode || '',
                ten_mon: c.courseName,
                tin_chi: Number(c.credits) || 3,
                priority: 4,
                tag: 'Cải thiện',
                reason: `Điểm hiện tại ${c.letterGrade} — cân nhắc học cải thiện.`,
            }));
        state.recommendations = {
            retake_failed: failed,
            overdue_required: [],
            upcoming_required: [],
            gpa_boost_candidates: boost,
            electives_needed: [],
        };
        state.summary = {
            completed_credits: courses.filter((c) => c.courseStatus === 'completed').reduce((s, c) => s + (Number(c.credits) || 0), 0),
            remaining_credits: 0,
            failed_count: failed.length,
            overdue_count: 0,
            elective_remaining_credits: 0,
            estimated_semesters: state.semesters.length,
        };
    }

    async function fetchPlan(overwriteSchedule = true) {
        if (state.loading) return false;
        state.loading = true;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 25000);
        paint();
        try {
            const res = await fetch('/api/academic/planner/recommend', {
                method: 'POST', signal: controller.signal,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nganh: state.nganh,
                    cohort: profile?.cohort || 'K2024',
                    target_credits: state.targetCredits,
                    include_summer: state.includeSummer,
                    courses: courses.map((c) => ({
                        ma_hp: c.courseCode,
                        ten_mon: c.courseName,
                        tin_chi: c.credits,
                        diem_10: c.score10,
                        diem_he_4: c.letterGrade,
                        in_progress: c.courseStatus === 'in_progress',
                        courseStatus: c.courseStatus,
                        lan: c.attemptNumber || 1,
                        pass_only: c.passOnly,
                    })),
                }),
            });
            if (!res.ok) throw new Error('Không thể tải gợi ý từ máy chủ.');
            const json = await res.json();
            if (!json.success) throw new Error(json.error || 'Lỗi tính kế hoạch tín chỉ.');
            offlineMode = false;
            state.recommendations = json.recommendations;
            state.summary = json.summary;
            if (overwriteSchedule) {
                state.semesters = (json.auto_schedule || []).map((b) => ({
                    ...b,
                    courses: [...(b.courses || [])],
                }));
            }
        } catch (_err) {
            offlineMode = true;
            buildOfflineFallback();
        }
        clearTimeout(timeout);
        state.loading = false;
        paint();
        return !offlineMode;
    }

    async function persistPlan() {
        await putItem('credit_plans', {
            planId: 'main',
            nganh: state.nganh,
            targetCredits: state.targetCredits,
            includeSummer: state.includeSummer,
            semesters: state.semesters,
            updatedAt: new Date().toISOString(),
        });
        toast('Đã lưu kế hoạch xếp tín chỉ trên thiết bị!', 'success');
    }

    function addCourseToSemester(item, targetIdx = 0) {
        if (!state.semesters.length) {
            state.semesters.push({ id: uid('ps'), label: 'Kỳ tới', is_summer: false, cap: state.targetCredits, courses: [], credits: 0 });
        }
        const safeIdx = Math.max(0, Math.min(state.semesters.length - 1, targetIdx));
        const sem = state.semesters[safeIdx];
        const key = (item.ma_hp || item.ten_mon || '').trim().toLowerCase();
        if (sem.courses.some((c) => (c.ma_hp || c.ten_mon || '').trim().toLowerCase() === key)) {
            toast(`"${item.ten_mon}" đã có trong ${sem.label}!`, 'warning');
            return;
        }
        sem.courses.push({ ...item });
        recalcSem(sem);
        toast(`Đã xếp "${item.ten_mon}" vào ${sem.label}!`, 'success');
        paint();
    }

    function paint() {
        const sum = state.summary || {};
        const recs = state.recommendations || {};
        const totalPlannedCr = state.semesters.reduce((s, b) => s + (Number(b.credits) || 0), 0);

        const recGroups = [
            { title: '1. Môn trượt cần học lại sớm', items: recs.retake_failed || [], empty: 'Không có môn trượt (F). Rất tốt!' },
            { title: '2. Bắt buộc trễ lộ trình', items: recs.overdue_required || [], empty: 'Bạn không bị trễ học phần bắt buộc nào.' },
            { title: '3. Môn nên cải thiện kéo CPA', items: recs.gpa_boost_candidates || [], empty: 'Chưa có môn điểm D/D+/C cần ưu tiên cải thiện.' },
            { title: '4. Học phần bắt buộc kế tiếp theo CTĐT', items: (recs.upcoming_required || []).slice(0, 14), empty: state.nganh ? 'Đã hoàn thành hoặc xếp đủ môn bắt buộc.' : 'Hãy chọn ngành đào tạo UED để nhận gợi ý CTĐT.' },
            { title: `5. Học phần tự chọn gợi ý (còn thiếu ${sum.elective_remaining_credits || 0} TC)`, items: (recs.electives_needed || []).slice(0, 12), empty: 'Không còn học phần tự chọn cần gợi ý.' },
        ];

        container.innerHTML = `
            <section class="hero-blue">
                <div class="hero-top-row">
                    <div>
                        <div class="hero-meta">Xếp tín chỉ cân bằng &amp; gợi ý môn theo CTĐT UED (${programs.length || 68} ngành)</div>
                        <h1 class="hero-title">Sắp xếp tín chỉ &amp; Gợi ý môn</h1>
                    </div>
                    <div class="row">
                        <span class="badge badge-yellow tabular">${totalPlannedCr} TC đang xếp</span>
                        ${sum.estimated_semesters ? `<span class="badge badge-green tabular">~${sum.estimated_semesters} kỳ còn lại</span>` : ''}
                    </div>
                </div>
                <div class="small" style="opacity:0.92;margin-top:6px;">Tự ưu tiên môn trượt (F) → bắt buộc trễ → đúng lộ trình CTĐT → gợi ý cải thiện kéo CPA &amp; tự chọn.</div>
            </section>

            <!-- Controls -->
            <section class="card stack" style="margin-bottom:16px;">
                <div class="form-grid" style="align-items:end;">
                    <div class="field">
                        <label>Chương trình đào tạo (ngành học)</label>
                        <select class="select" id="plProgramSel">
                            <option value="">— Chỉ xếp môn trượt &amp; cải thiện —</option>
                            ${programs.map((p) => `<option value="${esc(p.nganh)}" ${p.nganh === state.nganh ? 'selected' : ''}>${esc(p.nganh)} (${esc(p.khoa)})</option>`).join('')}
                        </select>
                    </div>
                    <div class="field">
                        <label>Mục tiêu tín chỉ / kỳ chính: <strong class="tabular" id="plTargetLbl">${state.targetCredits} TC</strong></label>
                        <input type="range" id="plTargetRange" min="12" max="24" step="1" value="${state.targetCredits}" />
                        <div class="row" style="gap:6px;margin-top:4px;">
                            ${[[15, 'Nhẹ (15)'], [18, 'Chuẩn (18)'], [22, 'Tăng tốc (22)']].map(([v, lbl]) => `
                                <button type="button" class="chip ${state.targetCredits === v ? 'active' : ''}" data-pl-preset="${v}">${lbl}</button>
                            `).join('')}
                        </div>
                    </div>
                </div>
                <div class="row-between" style="flex-wrap:wrap;gap:10px;padding-top:6px;border-top:1px solid var(--border);">
                    <label class="row small fw-600" style="cursor:pointer;">
                        <input type="checkbox" id="chkPlSummer" ${state.includeSummer ? 'checked' : ''} />
                        Xếp thêm Học kỳ Hè (tối đa 9 TC/kỳ hè)
                    </label>
                    <div class="row" style="gap:8px;">
                        <button type="button" class="btn btn-primary btn-sm" id="btnAutoArrange">${icon('sparkles')} Tự động sắp xếp</button>
                        <button type="button" class="btn btn-soft btn-sm" id="btnSavePlan">${icon('save')} Lưu kế hoạch</button>
                        <button type="button" class="btn btn-success btn-sm" id="btnApplyNextSem">${icon('check')} Đưa Kỳ tới vào Bảng điểm</button>
                    </div>
                </div>
                ${offlineMode ? `<div class="warn-strip xs">${icon('wifi-off')} Đang ngoại tuyến — hiển thị kế hoạch đã lưu và phân tích môn trượt/cải thiện từ dữ liệu trên máy.</div>` : ''}
            </section>

            <!-- Summary KPIs -->
            <section class="grid grid-4" style="margin-bottom:16px;">
                <div class="kpi-card">
                    <div class="kpi-label">TC đã tích lũy</div>
                    <div class="kpi-val tabular" style="color:var(--green);">${sum.completed_credits ?? 0}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">TC còn lại</div>
                    <div class="kpi-val tabular" style="color:var(--accent-text);">${sum.remaining_credits ?? 0}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Học lại / Trễ</div>
                    <div class="kpi-val tabular" style="color:${(sum.failed_count || 0) + (sum.overdue_count || 0) > 0 ? 'var(--red)' : 'var(--text)'};">${(sum.failed_count || 0) + (sum.overdue_count || 0)}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">Tự chọn cần thêm</div>
                    <div class="kpi-val tabular">${sum.elective_remaining_credits ?? 0}<span class="small muted"> TC</span></div>
                </div>
            </section>

            <div class="segmented" style="margin-bottom:14px;">
                <button class="seg-btn ${state.tab === 'schedule' ? 'active' : ''}" data-ptab="schedule">${icon('calendar-range')} Bảng xếp tín chỉ (${state.semesters.length} kỳ)</button>
                <button class="seg-btn ${state.tab === 'recommend' ? 'active' : ''}" data-ptab="recommend">${icon('lightbulb')} Gợi ý môn học</button>
            </div>

            ${state.loading ? `<div class="card empty-state"><p>Đang phân tích CTĐT và tối ưu sắp xếp tín chỉ...</p></div>` : ''}

            ${!state.loading && state.tab === 'schedule' ? `
                <div class="row-between" style="margin-bottom:10px;">
                    <span class="xs muted">Dùng nút ← / → để chuyển môn giữa các kỳ và cân bằng tải tín chỉ.</span>
                    <button type="button" class="btn btn-outline btn-sm" id="btnAddSemSlot">${icon('plus')} Thêm kỳ mới</button>
                </div>
                ${state.semesters.length ? `
                    <div class="grid grid-2" style="gap:14px;">
                        ${state.semesters.map((sem, si) => {
                            const cr = Number(sem.credits) || 0;
                            const cap = sem.is_summer ? 9 : state.targetCredits;
                            const meta = loadStatusMeta(cr, sem.is_summer);
                            const pct = Math.min(100, Math.round((cr / Math.max(1, sem.is_summer ? 9 : 24)) * 100));
                            return `
                                <div class="planner-sem-card">
                                    <div class="row-between">
                                        <div>
                                            <div class="row">
                                                <button class="btn btn-outline btn-sm" data-slot="${si}" data-step="-1" ${!si?'disabled':''}>↑</button>
                                                <button class="btn btn-outline btn-sm" data-slot="${si}" data-step="1" ${si===state.semesters.length-1?'disabled':''}>↓</button>
                                                <button class="btn btn-soft btn-sm" data-slot="${si}" data-step="0">Đổi tên</button>
                                                <button class="btn btn-danger btn-sm" data-slot="${si}" data-step="delete">Xóa kỳ</button>
                                            </div>
                                            <div class="fw-800">${esc(sem.label)} ${sem.is_summer ? '<span class="badge badge-yellow" style="font-size:10px;">Hè</span>' : ''}</div>
                                            <div class="xs muted tabular">${(sem.courses || []).length} học phần · Mục tiêu ≤ ${cap} TC</div>
                                        </div>
                                        <div class="row" style="gap:6px;">
                                            <span class="badge ${meta.cls === 'over' ? 'badge-red' : (meta.cls === 'heavy' ? 'badge-orange' : (meta.cls === 'ideal' ? 'badge-green' : 'badge-muted'))} tabular">${cr} TC · ${meta.label}</span>
                                        </div>
                                    </div>
                                    <div class="load-meter"><div class="load-fill ${meta.cls}" style="width:${pct}%;"></div></div>
                                    <div class="stack" style="gap:6px;">
                                        ${(sem.courses || []).map((c, ci) => `
                                            <div class="planner-course-row">
                                                <div style="min-width:0;flex:1;">
                                                    <div class="row" style="gap:6px;">
                                                        <span class="priority-tag ${priorityClass(c.priority)}">${esc(c.tag || 'Môn')}</span>
                                                        <button class="btn btn-soft btn-sm" style="white-space:normal;text-align:left" data-edit-course="${si}|${ci}">${esc(c.ten_mon)} ✎</button>
                                                    </div>
                                                    <div class="xs muted tabular">${c.ma_hp ? `${esc(c.ma_hp)} · ` : ''}${c.tin_chi} TC</div>
                                                </div>
                                                <div class="row" style="gap:3px;flex-shrink:0;">
                                                    <button type="button" class="btn btn-outline btn-sm" style="padding:2px 6px;" data-mv="${si}|${ci}|-1" ${si === 0 ? 'disabled' : ''} title="Chuyển về kỳ trước">←</button>
                                                    <button type="button" class="btn btn-outline btn-sm" style="padding:2px 6px;" data-mv="${si}|${ci}|1" ${si === state.semesters.length - 1 ? 'disabled' : ''} title="Chuyển sang kỳ sau">→</button>
                                                    <button type="button" class="btn btn-danger btn-sm" style="padding:2px 6px;" data-rm="${si}|${ci}" title="Gỡ khỏi kỳ">×</button>
                                                </div>
                                            </div>
                                        `).join('') || `<div class="xs muted" style="padding:8px 0;">Chưa có môn nào trong kỳ này.</div>`}
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                ` : `
                    <div class="card empty-state">
                        <div class="empty-icon">${icon('sliders-horizontal')}</div>
                        <h4>Chưa có kế hoạch sắp xếp tín chỉ</h4>
                        <p>Chọn ngành học của bạn rồi nhấn <strong>Tự động sắp xếp</strong> để hệ thống chia đều tín chỉ các kỳ còn lại.</p>
                    </div>
                `}
            ` : ''}

            ${!state.loading && state.tab === 'recommend' ? `
                <div class="stack">
                    ${recGroups.map((g, gi) => `
                        <div class="card">
                            <div class="card-title"><span>${esc(g.title)} (${g.items.length})</span></div>
                            ${g.items.length ? `
                                <div class="stack" style="gap:8px;">
                                    ${g.items.map((it, ii) => `
                                        <div class="planner-course-row">
                                            <div style="min-width:0;flex:1;">
                                                <div class="row" style="gap:6px;">
                                                    <span class="priority-tag ${priorityClass(it.priority)}">${esc(it.tag || 'Gợi ý')}</span>
                                                    <strong class="small">${esc(it.ten_mon)}</strong>
                                                    <span class="xs muted tabular">${it.tin_chi} TC</span>
                                                </div>
                                                <div class="xs muted">${esc(it.reason || '')}</div>
                                            </div>
                                            <button type="button" class="btn btn-soft btn-sm" data-rec-add="${gi}|${ii}" style="flex-shrink:0;">+ Xếp Kỳ tới</button>
                                        </div>
                                    `).join('')}
                                </div>
                            ` : `<p class="xs muted" style="margin:0;">${esc(g.empty)}</p>`}
                        </div>
                    `).join('')}
                </div>
            ` : ''}
        `;
        if (state.loading) {
            container.querySelectorAll('input, select, button').forEach(el => { el.disabled = true; });
        }
        renderIcons(container);

        container.querySelector('#plProgramSel').onchange = async (e) => {
            state.nganh = e.target.value;
            if (state.nganh) {
                profile.programId = state.nganh;
                await putItem('student_profile', profile, true);
            }
            await fetchPlan(true);
        };
        const rng = container.querySelector('#plTargetRange');
        rng.oninput = () => {
            state.targetCredits = Number(rng.value) || 18;
            container.querySelector('#plTargetLbl').textContent = `${state.targetCredits} TC`;
        };
        rng.onchange = () => fetchPlan(true);
        container.querySelectorAll('[data-pl-preset]').forEach((b) => {
            b.onclick = () => {
                state.targetCredits = Number(b.dataset.plPreset);
                fetchPlan(true);
            };
        });
        container.querySelector('#chkPlSummer').onchange = (e) => {
            state.includeSummer = e.target.checked;
            fetchPlan(true);
        };
        container.querySelector('#btnAutoArrange').onclick = async () => {
            if (await fetchPlan(true)) toast('Đã tự động sắp xếp tín chỉ cân bằng!', 'success');
            else toast('Không xếp được tín chỉ. Kế hoạch hiện tại được giữ nguyên.', 'warning');
        };
        container.querySelector('#btnSavePlan').onclick = () => persistPlan();
        container.querySelector('#btnApplyNextSem').onclick = async () => {
            const first = state.semesters[0];
            if (!first || !(first.courses || []).length || !curSem) {
                toast('Chưa có học phần nào trong Kỳ tới để đưa vào Bảng điểm.', 'warning');
                return;
            }
            const fresh = await getAll('student_courses');
            let added = 0;
            for (const c of first.courses) {
                const dup = fresh.some((x) =>
                    x.semesterId === curSem.semesterId
                    && ((c.ma_hp && x.courseCode === c.ma_hp) || (x.courseName || '').toLowerCase() === (c.ten_mon || '').toLowerCase())
                );
                if (dup) continue;
                await putItem('student_courses', {
                    recordId: uid('sc'),
                    semesterId: curSem.semesterId,
                    academicYear: curSem.academicYear,
                    semesterType: curSem.semesterType,
                    courseCode: c.ma_hp || '',
                    courseName: c.ten_mon,
                    credits: Number(c.tin_chi) || 3,
                    score10: null,
                    letterGrade: '',
                    gradePoint: null,
                    courseStatus: 'in_progress',
                    attemptNumber: 1,
                    source: 'credit_planner',
                });
                added += 1;
            }
            toast(`Đã thêm ${added} môn từ "${first.label}" vào ${semesterShortLabel(curSem)}!`, 'success');
            if (added > 0) navigate('grades');
        };
        container.querySelectorAll('[data-ptab]').forEach((b) => {
            b.onclick = () => { state.tab = b.dataset.ptab; paint(); };
        });
        const addSlot = container.querySelector('#btnAddSemSlot');
        if (addSlot) {
            addSlot.onclick = () => {
                state.semesters.push({
                    id: uid('ps'),
                    label: `Kỳ +${state.semesters.length + 1}`,
                    is_summer: false,
                    cap: state.targetCredits,
                    courses: [],
                    credits: 0,
                });
                paint();
            };
        }
        container.querySelectorAll('[data-slot]').forEach(btn => btn.onclick = () => {
            const i = +btn.dataset.slot, step = btn.dataset.step, slots = state.semesters;
            if (step === 'delete') {
                if (!confirm(`Xóa ${slots[i].label} cùng ${slots[i].courses.length} môn khỏi kế hoạch? Bảng điểm được giữ nguyên.`)) return;
                slots.splice(i,1);
            } else if (step === '0') {
                const name = prompt('Tên học kỳ', slots[i].label)?.trim();
                if (!name) return;
                slots[i].label = name;
            } else {
                const j = i + Number(step);
                [slots[i],slots[j]] = [slots[j],slots[i]];
            }
            paint();
        });
        container.querySelectorAll('[data-edit-course]').forEach(btn => btn.onclick = () => {
            const [i,j] = btn.dataset.editCourse.split('|').map(Number);
            const sem = state.semesters[i], c = sem.courses[j];
            openModal({title:'Sửa học phần trong kế hoạch', html:`<form class="stack" id="planEdit">
                <label>Mã HP<input class="input" name="code" value="${esc(c.ma_hp||'')}"></label>
                <label>Tên môn<input class="input" required name="subject" value="${esc(c.ten_mon)}"></label>
                <label>Tín chỉ<input class="input" required name="credits" type="number" min="0" max="60" value="${Number(c.tin_chi)}"></label>
                <button class="btn btn-primary">Cập nhật</button></form>`,onMount(root){
                root.querySelector('#planEdit').onsubmit = e => {
                    e.preventDefault();
                    const f = new FormData(e.target);
                    if (!f.get('subject').trim()) return;
                    Object.assign(c,{ma_hp:f.get('code').trim(),ten_mon:f.get('subject').trim(),tin_chi:+f.get('credits')});
                    recalcSem(sem);
                    closeModal();
                    paint();
                };
            }});
        });
        container.querySelectorAll('[data-mv]').forEach((btn) => {
            btn.onclick = () => {
                const [si, ci, dir] = btn.dataset.mv.split('|').map(Number);
                const target = si + dir;
                if (target < 0 || target >= state.semesters.length) return;
                const [moved] = state.semesters[si].courses.splice(ci, 1);
                if (!moved) return;
                state.semesters[target].courses.push(moved);
                recalcSem(state.semesters[si]);
                recalcSem(state.semesters[target]);
                paint();
            };
        });
        container.querySelectorAll('[data-rm]').forEach((btn) => {
            btn.onclick = () => {
                const [si, ci] = btn.dataset.rm.split('|').map(Number);
                state.semesters[si].courses.splice(ci, 1);
                recalcSem(state.semesters[si]);
                paint();
            };
        });
        container.querySelectorAll('[data-rec-add]').forEach((btn) => {
            btn.onclick = () => {
                const [gi, ii] = btn.dataset.recAdd.split('|').map(Number);
                const item = recGroups[gi]?.items[ii];
                if (item) addCourseToSemester(item, 0);
            };
        });
    }

    await fetchPlan(!Array.isArray(savedPlan?.semesters));
}
