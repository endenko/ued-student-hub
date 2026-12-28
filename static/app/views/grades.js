/**
 * UED Calculate Grade Dashboard & Multi-Semester GPA/CPA Manager (Bảng điểm)
 * Matches Screenshot 3: Semi-circle SVG CPA Gauge, GPA vs CPA charts,
 * mandatory multi-semester scope selector (credit-weighted, NEVER averaging GPAs!),
 * editable Grade Table & retake management.
 */
import { deleteItem, ensureSemesterExists, getAll, getCurrentSemester, getProfile, putItem, uid } from '../db.js';
import {
    bandsForRule, calculateAcademicStats, formatVnNumber, letterFromScore10,
    requiredGpaForTarget, ruleForCohort,
} from '../calc-engine.js';
import { exportGradesExcel } from '../backup.js';
import {
    attachCourseAutocomplete, closeModal, confirmDialog, esc, icon,
    openModal, renderIcons, semesterFullLabel, semesterShortLabel, toast,
} from '../ui.js';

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

export async function renderGrades(container, navigate, params = {}) {
    const profile = await getProfile();
    const curSem = await getCurrentSemester();
    const state = {
        scopeMode: 'all', // current | single | completed | custom | all
        selectedSemesterIds: new Set(),
        singleSemesterId: curSem?.semesterId || '',
        search: '',
    };

    function openCourseModal(semesters, existing = null) {
        const rule = ruleForCohort(profile?.cohort);
        const bands = bandsForRule(rule);
        const item = existing || {
            semesterId: state.singleSemesterId || curSem?.semesterId || semesters[0]?.semesterId || '',
            courseCode: '',
            courseName: '',
            credits: 3,
            score10: '',
            letterGrade: '',
            simGrade: '',
            courseStatus: 'completed',
            attemptNumber: 1,
            passOnly: false,
        };
        openModal({
            title: existing ? 'Chỉnh sửa học phần & điểm' : 'Thêm học phần / điểm số',
            html: `
                <form id="gradeForm" class="stack">
                    <div class="form-grid">
                        <div class="field" style="grid-column:1/-1;"><label>Tên học phần *</label><input class="input" id="gfName" required value="${esc(item.courseName)}" placeholder="Gõ để tìm học phần UED..." /></div>
                        <div class="field"><label>Mã học phần</label><input class="input tabular" id="gfCode" value="${esc(item.courseCode || '')}" /></div>
                        <div class="field"><label>Số tín chỉ *</label><input class="input tabular" type="number" id="gfCr" min="1" max="15" required value="${esc(item.credits ?? 3)}" /></div>
                        <div class="field"><label>Học kỳ</label>
                            <select class="select" id="gfSem">
                                ${semesters.map((s) => `<option value="${esc(s.semesterId)}" ${s.semesterId === item.semesterId ? 'selected' : ''}>${esc(semesterFullLabel(s))}</option>`).join('')}
                            </select>
                        </div>
                        <div class="field"><label>Lần học</label><input class="input tabular" type="number" id="gfAttempt" min="1" max="6" value="${esc(item.attemptNumber || 1)}" /></div>
                        <div class="field"><label>Điểm hệ 10</label><input class="input tabular" type="number" step="0.1" min="0" max="10" id="gfS10" value="${esc(item.score10 ?? '')}" placeholder="Để trống nếu đang học" /></div>
                        <div class="field"><label>Điểm chữ</label>
                            <select class="select" id="gfLetter">
                                <option value="">— Chưa có —</option>
                                ${bands.map(([l]) => `<option value="${l}" ${item.letterGrade === l ? 'selected' : ''}>${l}</option>`).join('')}
                                <option value="P" ${item.letterGrade === 'P' ? 'selected' : ''}>P (Đạt không tính GPA)</option>
                            </select>
                        </div>
                        <div class="field"><label>Trạng thái</label>
                            <select class="select" id="gfStatus">
                                <option value="completed" ${item.courseStatus === 'completed' ? 'selected' : ''}>Đã hoàn thành</option>
                                <option value="in_progress" ${item.courseStatus === 'in_progress' ? 'selected' : ''}>Đang học</option>
                                <option value="failed" ${item.courseStatus === 'failed' ? 'selected' : ''}>Chưa đạt / Học lại</option>
                                <option value="improved" ${item.courseStatus === 'improved' ? 'selected' : ''}>Học cải thiện</option>
                            </select>
                        </div>
                        <div class="field"><label>Điểm giả lập (tùy chọn)</label>
                            <select class="select" id="gfSim">
                                <option value="">— Không —</option>
                                ${bands.map(([l]) => `<option value="${l}" ${item.simGrade === l ? 'selected' : ''}>${l}</option>`).join('')}
                            </select>
                        </div>
                    </div>
                    <label class="row small" style="cursor:pointer;">
                        <input type="checkbox" id="gfPassOnly" ${item.passOnly ? 'checked' : ''} />
                        Học phần điều kiện (GDTC / GDQP — không tính vào mẫu số GPA/CPA)
                    </label>
                    <div class="row-between">
                        ${existing ? `<button type="button" class="btn btn-danger btn-sm" id="btnDelGr">${icon('trash-2')} Xóa</button>` : '<span></span>'}
                        <div class="row">
                            <button type="button" class="btn btn-outline" data-modal-close>Hủy</button>
                            <button type="submit" class="btn btn-primary">${icon('save')} Lưu</button>
                        </div>
                    </div>
                </form>
            `,
            onMount: (root) => {
                attachCourseAutocomplete(root.querySelector('#gfName'), (picked) => {
                    root.querySelector('#gfName').value = picked.ten_mon;
                    root.querySelector('#gfCode').value = picked.ma_hp || '';
                    if (picked.tin_chi) root.querySelector('#gfCr').value = picked.tin_chi;
                });
                root.querySelector('#gfS10').addEventListener('input', (e) => {
                    const v = e.target.value;
                    if (v !== '' && !Number.isNaN(Number(v))) {
                        const conv = letterFromScore10(Number(v), rule);
                        if (conv.letter) {
                            root.querySelector('#gfLetter').value = conv.letter;
                            root.querySelector('#gfStatus').value = conv.letter === 'F' ? 'failed' : 'completed';
                        }
                    }
                });
                const del = root.querySelector('#btnDelGr');
                if (del) {
                    del.onclick = async () => {
                        const ok = await confirmDialog('Xóa học phần', `Xóa "${item.courseName}" khỏi bảng điểm?`, 'Xóa', true);
                        if (!ok) return;
                        await deleteItem('student_courses', item.recordId);
                        closeModal();
                        toast('Đã xóa học phần', 'success');
                        paint();
                    };
                }
                root.querySelector('#gradeForm').onsubmit = async (ev) => {
                    ev.preventDefault();
                    const semId = root.querySelector('#gfSem').value;
                    const sem = semesters.find((s) => s.semesterId === semId) || await ensureSemesterExists('2026-2027', '1');
                    const s10Raw = root.querySelector('#gfS10').value;
                    const s10 = s10Raw === '' ? null : Number(s10Raw);
                    const letter = root.querySelector('#gfLetter').value;
                    const conv = s10 !== null ? letterFromScore10(s10, rule) : { points: null };
                    await putItem('student_courses', {
                        ...item,
                        recordId: existing ? existing.recordId : uid('sc'),
                        semesterId: sem.semesterId,
                        academicYear: sem.academicYear,
                        semesterType: sem.semesterType,
                        courseCode: root.querySelector('#gfCode').value.trim(),
                        courseName: root.querySelector('#gfName').value.trim(),
                        credits: Number(root.querySelector('#gfCr').value) || 3,
                        attemptNumber: Number(root.querySelector('#gfAttempt').value) || 1,
                        score10: s10,
                        letterGrade: letter,
                        gradePoint: conv.points,
                        simGrade: root.querySelector('#gfSim').value,
                        courseStatus: root.querySelector('#gfStatus').value,
                        passOnly: root.querySelector('#gfPassOnly').checked,
                        source: existing?.source || 'manual',
                    });
                    closeModal();
                    toast(existing ? 'Đã cập nhật điểm' : 'Đã thêm học phần', 'success');
                    paint();
                };
            },
        });
    }

    async function paint() {
        const [semesters, courses, prof] = await Promise.all([
            getAll('semesters'),
            getAll('student_courses'),
            getProfile(),
        ]);
        const sortedSems = semesters.sort((a, b) => a.semesterId.localeCompare(b.semesterId));
        if (!state.singleSemesterId && sortedSems.length) {
            state.singleSemesterId = (sortedSems.find((s) => s.isCurrent) || sortedSems[sortedSems.length - 1]).semesterId;
        }

        // Determine scoped courses based on mandatory semester selection
        let scopedCourses = courses;
        let scopeTitle = 'CPA toàn bộ lịch sử học tập';
        if (state.scopeMode === 'current') {
            const cur = sortedSems.find((s) => s.isCurrent) || sortedSems[sortedSems.length - 1];
            scopedCourses = cur ? courses.filter((c) => c.semesterId === cur.semesterId) : [];
            scopeTitle = cur ? `GPA ${semesterFullLabel(cur)}` : 'GPA học kỳ hiện tại';
        } else if (state.scopeMode === 'single') {
            const target = sortedSems.find((s) => s.semesterId === state.singleSemesterId);
            scopedCourses = courses.filter((c) => c.semesterId === state.singleSemesterId);
            scopeTitle = target ? `GPA ${semesterFullLabel(target)}` : 'GPA học kỳ chọn';
        } else if (state.scopeMode === 'completed') {
            scopedCourses = courses.filter((c) => c.courseStatus !== 'in_progress');
            scopeTitle = 'CPA tất cả học kỳ đã hoàn thành';
        } else if (state.scopeMode === 'custom') {
            scopedCourses = state.selectedSemesterIds.size
                ? courses.filter((c) => state.selectedSemesterIds.has(c.semesterId))
                : [];
            scopeTitle = `CPA phạm vi tùy chọn (${state.selectedSemesterIds.size} học kỳ)`;
        }

        const overallStats = calculateAcademicStats(courses, {
            cohort: prof?.cohort,
            programCredits: prof?.programCredits || 130,
            disciplineCanhCao: prof?.disciplineCanhCao,
        });
        const scopedStats = calculateAcademicStats(scopedCourses, {
            cohort: prof?.cohort,
            programCredits: prof?.programCredits || 130,
            disciplineCanhCao: prof?.disciplineCanhCao,
        });

        const summarySnap = prof?.summarySnapshot;
        const heroCpa = scopedStats.cpa !== null ? scopedStats.cpa : (state.scopeMode === 'all' ? summarySnap?.cpa_4 ?? null : null);
        const heroCredits = scopedStats.accumulatedCredits > 0 ? scopedStats.accumulatedCredits : (state.scopeMode === 'all' ? summarySnap?.accumulated_credits ?? 0 : 0);
        const isSummaryOnly = scopedStats.cpa === null && state.scopeMode === 'all' && summarySnap?.cpa_4 != null;
        const progressPct = Math.min(100, Math.round((heroCredits / (overallStats.programCredits || 130)) * 100));

        // Calculate needed GPA for current semester dashed bar in chart
        const inProgCredits = courses.filter((c) => c.courseStatus === 'in_progress').reduce((acc, c) => acc + (Number(c.credits) || 0), 0);
        const nextReq = (overallStats.cpa !== null && overallStats.nextTier && inProgCredits > 0)
            ? requiredGpaForTarget(overallStats.cpa, overallStats.creditsInGpa, inProgCredits, overallStats.nextTier.target)
            : null;

        const filteredTable = scopedCourses.filter((c) => {
            if (!state.search) return true;
            const q = state.search.toLowerCase();
            return (c.courseName || '').toLowerCase().includes(q) || (c.courseCode || '').toLowerCase().includes(q);
        });

        container.innerHTML = `
            <!-- Hero CPA Gauge Card (Screenshot 3) -->
            <section class="hero-blue">
                <div class="hero-top-row">
                    <div>
                        <div class="hero-meta">${esc(scopeTitle)} ${isSummaryOnly ? '· Nguồn: ảnh chụp tóm tắt' : ''}</div>
                        <h1 class="hero-title">Bảng điểm</h1>
                    </div>
                    <div class="row">
                        <button class="hero-pill-btn" id="btnOcrTr">${icon('camera')} OCR bảng điểm</button>
                        <button class="hero-pill-btn" id="btnOcrCpa">${icon('award')} OCR CPA</button>
                        <button class="hero-pill-btn" id="btnQrGrades">${icon('qr-code')} Mã QR</button>
                    </div>
                </div>
                <div class="cpa-gauge-wrap" style="margin-top:14px;">
                    ${buildCpaGaugeSvg(heroCpa)}
                    <div class="stack" style="gap:6px;flex:1;min-width:190px;">
                        <div><span class="badge badge-yellow">${esc(scopedStats.classification || summarySnap?.classification || 'Chưa xếp loại')}</span></div>
                        <div class="fw-700" style="font-size:15px;">
                            ${scopedStats.nextTier ? `Còn ${formatVnNumber(scopedStats.nextTier.gap)} tới ${esc(scopedStats.nextTier.label)}` : (heroCpa >= 3.6 ? 'Đang ở mức Xuất sắc!' : 'Nhập bảng điểm để phân tích')}
                        </div>
                        <div class="small" style="opacity:0.9;">Dự kiến tốt nghiệp: <strong>${esc(overallStats.finalGraduationRank || '—')}</strong>${overallStats.downgraded ? ' (đã xét hạ bậc >5% học lại)' : ''}</div>
                        <div class="progress-track on-blue" style="margin-top:4px;"><div class="progress-fill yellow" style="width:${progressPct}%;"></div></div>
                        <div class="xs tabular" style="opacity:0.9;">${heroCredits} / ${overallStats.programCredits} tín chỉ tích lũy · ${overallStats.retakeCreditsSecond} TC học lại</div>
                    </div>
                </div>
            </section>

            <!-- Active Regulation Transparency Banner -->
            <div class="card small" style="margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                <div>
                    <strong>Quy chế đang áp dụng:</strong> ${esc(overallStats.ruleLabel)}
                    <div class="xs muted">GPA = điểm trung bình 1 học kỳ · CPA = trung bình có trọng số tín chỉ của các học phần hợp lệ (không lấy trung bình cộng GPA các kỳ).</div>
                </div>
                <button class="btn btn-soft btn-sm" id="btnOpenSim">${icon('calculator')} Tính điểm dự kiến</button>
            </div>

            <!-- Mandatory Multi-Semester Scope Selector -->
            <section class="card" style="margin-bottom:16px;">
                <div class="row-between" style="margin-bottom:10px;">
                    <div class="fw-800">Phạm vi tính điểm (GPA / CPA)</div>
                    <button class="btn btn-outline btn-sm" id="btnManageSem">${icon('layers')} Quản lý học kỳ</button>
                </div>
                <div class="segmented" style="margin-bottom:10px;">
                    <button class="seg-btn ${state.scopeMode === 'current' ? 'active' : ''}" data-scope="current">Kỳ hiện tại (GPA)</button>
                    <button class="seg-btn ${state.scopeMode === 'single' ? 'active' : ''}" data-scope="single">Chọn 1 kỳ (GPA)</button>
                    <button class="seg-btn ${state.scopeMode === 'completed' ? 'active' : ''}" data-scope="completed">Các kỳ đã xong (CPA)</button>
                    <button class="seg-btn ${state.scopeMode === 'custom' ? 'active' : ''}" data-scope="custom">Chọn nhiều kỳ (CPA)</button>
                    <button class="seg-btn ${state.scopeMode === 'all' ? 'active' : ''}" data-scope="all">Toàn bộ lịch sử</button>
                </div>
                ${state.scopeMode === 'single' ? `
                    <select class="select" id="selSingleSem" style="max-width:300px;">
                        ${sortedSems.map((s) => `<option value="${esc(s.semesterId)}" ${s.semesterId === state.singleSemesterId ? 'selected' : ''}>${esc(semesterFullLabel(s))}</option>`).join('')}
                    </select>
                ` : ''}
                ${state.scopeMode === 'custom' ? `
                    <div class="row" style="gap:8px;">
                        ${sortedSems.map((s) => `
                            <button class="chip ${state.selectedSemesterIds.has(s.semesterId) ? 'active' : ''}" data-pick-sem="${esc(s.semesterId)}">${esc(semesterShortLabel(s))}</button>
                        `).join('')}
                    </div>
                    <div class="xs muted" style="margin-top:8px;">Kết quả CPA phạm vi tùy chọn (tính theo trọng số tín chỉ): <strong class="tabular" style="color:var(--accent-text);">${scopedStats.cpa !== null ? formatVnNumber(scopedStats.cpa) : '—'}</strong> trên <strong>${scopedStats.creditsInGpa}</strong> TC</div>
                ` : ''}
            </section>

            <!-- GPA Analytics Strip -->
            ${overallStats.semesters.length ? (() => {
                const sems = overallStats.semesters;
                const curS = sems[sems.length - 1];
                const prevS = sems.length >= 2 ? sems[sems.length - 2] : null;
                const delta = (curS && prevS && curS.gpa !== null && prevS.gpa !== null) ? Math.round((curS.gpa - prevS.gpa) * 100) / 100 : null;
                return `
                    <section class="grid grid-4" style="margin-bottom:16px;">
                        <div class="kpi-card">
                            <div class="kpi-label">GPA kỳ gần nhất</div>
                            <div class="kpi-val tabular" style="color:var(--accent-text);">${curS?.gpa !== null ? formatVnNumber(curS.gpa) : '—'}</div>
                            <div class="kpi-sub">${esc(curS?.academicYear || '')} HK${esc(curS?.semesterType || '')}</div>
                        </div>
                        <div class="kpi-card">
                            <div class="kpi-label">GPA kỳ trước</div>
                            <div class="kpi-val tabular">${prevS?.gpa !== null && prevS ? formatVnNumber(prevS.gpa) : '—'}</div>
                            <div class="kpi-sub">${prevS ? `${esc(prevS.academicYear)} HK${esc(prevS.semesterType)}` : 'Chưa đủ dữ liệu'}</div>
                        </div>
                        <div class="kpi-card">
                            <div class="kpi-label">Xu hướng GPA</div>
                            <div class="kpi-val tabular" style="color:${delta === null ? 'var(--text)' : (delta >= 0 ? 'var(--green)' : 'var(--red)')};">${delta === null ? '—' : `${delta >= 0 ? '▲ +' : '▼ '}${formatVnNumber(delta)}`}</div>
                            <div class="kpi-sub">So với học kỳ trước</div>
                        </div>
                        <div class="kpi-card">
                            <div class="kpi-label">Môn học lại / cải thiện</div>
                            <div class="kpi-val tabular" style="color:${overallStats.retakeCourseCount ? 'var(--orange)' : 'var(--text)'};">${overallStats.retakeCourseCount}</div>
                            <div class="kpi-sub">${overallStats.retakeCreditsSecond} / ${overallStats.fivePercentLimit} TC (ngưỡng 5%)</div>
                        </div>
                    </section>
                `;
            })() : ''}

            <!-- Charts Row (Screenshot 3) -->
            ${overallStats.semesters.length ? `
                <section class="grid grid-2" style="margin-bottom:16px;">
                    <div class="card">
                        <div class="card-title"><span>GPA từng kỳ</span><span class="xs muted">Cột: GPA · Đường: CPA</span></div>
                        <div style="height:230px;position:relative;"><canvas id="gpaTrendCanvas"></canvas></div>
                        ${nextReq && nextReq.feasible ? `<div class="xs muted" style="margin-top:8px;">Cột nét đứt: GPA kỳ này cần đạt (<strong>≥ ${formatVnNumber(nextReq.required)}</strong>) để lên <strong>${esc(overallStats.nextTier.label)}</strong>.</div>` : ''}
                    </div>
                    <div class="card">
                        <div class="card-title"><span>Phân bổ điểm chữ theo tín chỉ</span></div>
                        <div style="height:230px;position:relative;"><canvas id="letterDistCanvas"></canvas></div>
                    </div>
                </section>
            ` : ''}

            <!-- Editable Grade Table -->
            <section class="card">
                <div class="row-between" style="margin-bottom:12px;">
                    <div class="fw-800">Danh sách học phần (${filteredTable.length})</div>
                    <div class="row">
                        <input class="input" id="gradeSearch" style="width:190px;padding:7px 10px;" placeholder="Tìm môn học..." value="${esc(state.search)}" />
                        <button class="btn btn-outline btn-sm" id="btnExportXlsx">${icon('download')} Excel</button>
                        <button class="btn btn-primary btn-sm" id="btnAddCourse">${icon('plus')} Thêm môn</button>
                    </div>
                </div>
                ${filteredTable.length ? `
                    <div class="table-wrap">
                        <table class="data-table pt-table">
                            <thead><tr><th>Mã HP</th><th>Tên học phần</th><th>TC</th><th>Điểm 10</th><th>Chữ</th><th>Hệ 4</th><th>Học kỳ</th><th>Lần</th><th>Trạng thái</th><th>Giả lập</th><th></th></tr></thead>
                            <tbody>
                                ${filteredTable.map((c) => {
                                    const conv = c.score10 !== null && c.score10 !== '' ? letterFromScore10(c.score10, overallStats.rule) : { letter: c.letterGrade || '', points: c.gradePoint };
                                    const isOfficial = overallStats.officialByRecordId.has(c.recordId);
                                    const statusMap = {
                                        completed: ['badge-green', 'Đạt'],
                                        in_progress: ['badge-blue', 'Đang học'],
                                        failed: ['badge-red', 'Trượt / Học lại'],
                                        improved: ['badge-orange', 'Cải thiện'],
                                    };
                                    const [bCls, bLbl] = statusMap[c.courseStatus] || ['badge-muted', 'Chưa rõ'];
                                    return `
                                        <tr>
                                            <td class="tabular xs fw-600">${esc(c.courseCode || '—')}</td>
                                            <td class="fw-700">${esc(c.courseName)}${c.passOnly ? ' <span class="badge badge-muted">ĐK</span>' : ''}${isOfficial ? '' : (c.courseStatus !== 'in_progress' ? ' <span class="xs muted">(không tính CPA)</span>' : '')}</td>
                                            <td class="tabular">${c.credits}</td>
                                            <td class="tabular">${c.score10 !== null && c.score10 !== undefined && c.score10 !== '' ? formatVnNumber(c.score10, 1) : '—'}</td>
                                            <td class="fw-800">${esc(c.letterGrade || conv.letter || '—')}</td>
                                            <td class="tabular">${conv.points !== null && conv.points !== undefined ? formatVnNumber(conv.points, 1) : '—'}</td>
                                            <td class="xs">${esc(c.academicYear || '')} HK${esc(c.semesterType || '1')}</td>
                                            <td class="tabular">${c.attemptNumber || 1}</td>
                                            <td><span class="badge ${bCls}">${bLbl}</span></td>
                                            <td class="tabular">${esc(c.simGrade || '—')}</td>
                                            <td><button class="btn btn-outline btn-sm btn-icon" data-edit-c="${esc(c.recordId)}" aria-label="Sửa">${icon('pencil')}</button></td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                ` : `
                    <div class="empty-state">
                        <div class="empty-icon">${icon('graduation-cap')}</div>
                        <h4>Chưa có điểm học phần nào trong phạm vi này</h4>
                        <p>Chụp ảnh bảng điểm từ cổng thông tin sinh viên hoặc thêm môn học thủ công để tính GPA &amp; CPA.</p>
                        <div class="row" style="justify-content:center;">
                            <button class="btn btn-primary" id="empOcrG">${icon('camera')} Quét bảng điểm</button>
                            <button class="btn btn-soft" id="empAddG">${icon('plus')} Thêm môn học</button>
                        </div>
                    </div>
                `}
            </section>
        `;
        renderIcons(container);

        // Retake / Improvement Management Panel (grouped courses with >= 2 attempts)
        const retakeGroups = new Map();
        courses.forEach((c) => {
            const k = (c.courseCode || c.courseName || '').trim().toLowerCase();
            if (!k) return;
            if (!retakeGroups.has(k)) retakeGroups.set(k, []);
            retakeGroups.get(k).push(c);
        });
        const multiAttempt = Array.from(retakeGroups.values()).filter((arr) => arr.length >= 2);
        if (multiAttempt.length) {
            const rp = document.createElement('section');
            rp.className = 'card';
            rp.style.marginTop = '16px';
            rp.innerHTML = `
                <div class="card-title"><span>Quản lý học lại / cải thiện (${multiAttempt.length} môn)</span><span class="xs muted">${esc(overallStats.ruleLabel)}</span></div>
                <div class="stack" style="gap:10px;">
                    ${multiAttempt.map((arr) => {
                        const sorted = [...arr].sort((a, b) => (Number(a.attemptNumber) || 1) - (Number(b.attemptNumber) || 1));
                        return `
                            <div style="border:1px solid var(--border);border-radius:14px;padding:10px 12px;">
                                <div class="fw-700 small" style="margin-bottom:6px;">${esc(sorted[0].courseName)} (${sorted[0].credits} TC)</div>
                                <div class="row" style="gap:8px;">
                                    ${sorted.map((att) => {
                                        const isOff = overallStats.officialByRecordId.has(att.recordId);
                                        return `<span class="badge ${isOff ? 'badge-green' : 'badge-muted'} tabular">Lần ${att.attemptNumber || 1}: ${esc(att.letterGrade || att.score10 || '—')} ${isOff ? '· Chính thức tính CPA' : ''}</span>`;
                                    }).join('')}
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
            container.appendChild(rp);
        }

        // Academic Warning & Scholarship Card (via /api/advise)
        if (courses.length) {
            const adv = document.createElement('section');
            adv.className = 'card';
            adv.style.marginTop = '16px';
            adv.innerHTML = `<div class="card-title"><span>Cảnh báo học tập &amp; Học bổng</span><button class="btn btn-sm btn-soft" id="btnLoadAdvise">Phân tích</button></div><div id="adviseBody" class="small muted">Nhấn "Phân tích" để kiểm tra điều kiện cảnh báo học vụ và học bổng theo quy chế UED.</div>`;
            container.appendChild(adv);
            adv.querySelector('#btnLoadAdvise').onclick = async () => {
                const box = adv.querySelector('#adviseBody');
                box.textContent = 'Đang phân tích theo quy chế UED...';
                try {
                    const res = await fetch('/api/advise', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            courses: courses.map((c) => ({
                                ten_mon: c.courseName, ma_hp: c.courseCode, tin_chi: c.credits,
                                diem_10: c.score10, diem_he_4: c.letterGrade,
                                nam_hoc: c.academicYear, hoc_ky: c.semesterType, lan: c.attemptNumber,
                            })),
                            program_credits: prof?.programCredits || 130,
                            rule: overallStats.rule,
                        }),
                    });
                    const j = await res.json();
                    if (!res.ok || !j.success) throw new Error(j.error || 'Không phân tích được');
                    const warn = j.warning || {};
                    const sch = j.scholarship || {};
                    box.innerHTML = `
                        <div class="stack" style="gap:8px;">
                            <div class="${warn.warnings_count > 0 ? 'error-strip' : 'warn-strip'}">
                                ${warn.warnings_count > 0 ? `<strong>Cảnh báo học vụ (${warn.warnings_count} kỳ):</strong> ${esc(warn.dismissal_note || warn.message || '')}` : `<strong>Tốt:</strong> Không phát hiện cảnh báo học vụ trên dữ liệu đã nhập.`}
                            </div>
                            ${sch.tier ? `<div class="small">Mức học bổng tham khảo (nếu đạt ĐRL tương ứng): <strong>${esc(sch.tier)}</strong></div>` : `<div class="xs muted">${esc(sch.note || 'Cần nhập thêm điểm rèn luyện để đối chiếu học bổng.')}</div>`}
                        </div>
                    `;
                } catch (_e) {
                    box.textContent = 'Không thể kết nối máy chủ phân tích (có thể đang ngoại tuyến).';
                }
            };
        }

        container.querySelector('#btnOcrTr').onclick = () => navigate('ocr', { type: 'transcript' });
        container.querySelector('#btnOcrCpa').onclick = () => navigate('ocr', { type: 'cpa' });
        container.querySelector('#btnQrGrades').onclick = () => {
            const rank = scopedStats.classification || summarySnap?.classification || 'Chưa xếp loại';
            const lines = [
                `UED Calculate - Tom tat hoc tap`,
                `Sinh vien: ${prof?.fullName || 'SV UED'} (${prof?.cohort || 'K2024'})`,
                `Pham vi: ${scopeTitle}`,
                `CPA/GPA: ${heroCpa !== null ? formatVnNumber(heroCpa) : '-'} / 4.00`,
                `Xep loai: ${rank}`,
                `Tin chi tich luy: ${heroCredits} / ${overallStats.programCredits}`,
                `Tin chi hoc lai: ${overallStats.retakeCreditsSecond}`,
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
        };
        container.querySelector('#btnOpenSim').onclick = () => navigate('simulator');
        container.querySelector('#btnManageSem').onclick = () => navigate('semesters');
        container.querySelector('#btnAddCourse').onclick = () => openCourseModal(sortedSems, null);
        container.querySelector('#btnExportXlsx').onclick = () => exportGradesExcel().then((t) => toast(`Đã xuất bảng điểm (.${t})!`, 'success'));
        const empOcr = container.querySelector('#empOcrG');
        if (empOcr) empOcr.onclick = () => navigate('ocr', { type: 'transcript' });
        const empAdd = container.querySelector('#empAddG');
        if (empAdd) empAdd.onclick = () => openCourseModal(sortedSems, null);

        container.querySelectorAll('[data-scope]').forEach((b) => {
            b.onclick = () => {
                state.scopeMode = b.dataset.scope;
                if (state.scopeMode === 'custom' && !state.selectedSemesterIds.size) {
                    sortedSems.slice(0, 2).forEach((s) => state.selectedSemesterIds.add(s.semesterId));
                }
                paint();
            };
        });
        const selSingle = container.querySelector('#selSingleSem');
        if (selSingle) selSingle.onchange = (e) => { state.singleSemesterId = e.target.value; paint(); };
        container.querySelectorAll('[data-pick-sem]').forEach((b) => {
            b.onclick = () => {
                const id = b.dataset.pickSem;
                if (state.selectedSemesterIds.has(id)) state.selectedSemesterIds.delete(id);
                else state.selectedSemesterIds.add(id);
                paint();
            };
        });
        container.querySelector('#gradeSearch').oninput = (e) => { state.search = e.target.value; paint(); };
        container.querySelectorAll('[data-edit-c]').forEach((btn) => {
            btn.onclick = () => openCourseModal(sortedSems, courses.find((x) => x.recordId === btn.dataset.editC));
        });

        // Draw charts
        if (overallStats.semesters.length && window.Chart) {
            const labels = overallStats.semesters.map((s) => `HK${s.semesterType} ${String(s.academicYear).slice(2, 4)}-${String(s.academicYear).slice(7, 9)}`);
            const gpaData = overallStats.semesters.map((s) => s.gpa);
            const cpaData = overallStats.semesters.map((s) => s.cumulativeCpa);
            const borderDash = overallStats.semesters.map(() => undefined);
            const bgColors = overallStats.semesters.map(() => '#2455D6');
            const bdColors = overallStats.semesters.map(() => '#2455D6');
            if (nextReq && nextReq.feasible) {
                labels.push('Kỳ này');
                gpaData.push(Math.min(4, nextReq.required));
                cpaData.push(null);
                bgColors.push('rgba(36, 85, 214, 0.08)');
                bdColors.push('#2455D6');
                borderDash.push([5, 4]);
            }
            if (gpaTrendChart) gpaTrendChart.destroy();
            gpaTrendChart = new window.Chart(container.querySelector('#gpaTrendCanvas'), {
                type: 'bar',
                data: {
                    labels,
                    datasets: [
                        { label: 'GPA', data: gpaData, backgroundColor: bgColors, borderColor: bdColors, borderWidth: 2, borderRadius: 10 },
                        { type: 'line', label: 'CPA', data: cpaData, borderColor: '#182230', backgroundColor: '#FFE45C', borderWidth: 2.5, pointRadius: 5, tension: 0.2 },
                    ],
                },
                options: { responsive: true, maintainAspectRatio: false, scales: { y: { min: 0, max: 4 } }, plugins: { legend: { position: 'bottom' } } },
            });

            const distOrder = ['A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'F'];
            const distLabels = distOrder.filter((l) => overallStats.letterDistribution[l]);
            if (letterDistChart) letterDistChart.destroy();
            letterDistChart = new window.Chart(container.querySelector('#letterDistCanvas'), {
                type: 'bar',
                data: {
                    labels: distLabels.length ? distLabels : ['Chưa có'],
                    datasets: [{
                        label: 'Tín chỉ',
                        data: distLabels.length ? distLabels.map((l) => overallStats.letterDistribution[l]) : [0],
                        backgroundColor: ['#16A085', '#2455D6', '#3975EE', '#60A5FA', '#FFE45C', '#F59E0B', '#FB923C', '#F87171', '#E05252'],
                        borderRadius: 8,
                    }],
                },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
            });
        }
    }

    await paint();
    if (params.add === 'course') {
        const sems = await getAll('semesters');
        openCourseModal(sems, null);
    }
}
