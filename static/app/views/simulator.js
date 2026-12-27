/**
 * UED Calculate What-If GPA Simulation & Graduation Prediction (Tính điểm dự kiến)
 * Matches Screenshot 4 with 4 interactive tabs:
 * 1. Mục tiêu CPA  2. Một môn (dynamic override + Reset)  3. Cải thiện điểm  4. Tốt nghiệp
 * NEVER mutates saved student_courses records.
 */
import { getAll, getProfile, putItem, uid } from '../db.js';
import {
    bandsForRule, calculateAcademicStats, formatVnNumber,
    graduationRank, letterFromScore10, nearestLetter, requiredGpaForTarget,
    roundHalfUp1, ruleForCohort,
} from '../calc-engine.js';
import { esc, icon, renderIcons, toast } from '../ui.js';

export async function renderSimulator(container) {
    const [profile, courses, savedSims] = await Promise.all([
        getProfile(),
        getAll('student_courses'),
        getAll('grade_simulations'),
    ]);
    const rule = ruleForCohort(profile?.cohort);
    const bands = bandsForRule(rule);
    const base = calculateAcademicStats(courses, { cohort: profile?.cohort, programCredits: profile?.programCredits || 130 });
    const summaryFallback = profile?.summarySnapshot;
    const baseCpa = base.cpa !== null ? base.cpa : (summaryFallback?.cpa_4 ?? 0);
    const baseCredits = base.creditsInGpa > 0 ? base.creditsInGpa : (summaryFallback?.accumulated_credits ?? 0);
    const inProgCredits = courses.filter((c) => c.courseStatus === 'in_progress').reduce((s, c) => s + (Number(c.credits) || 0), 0);

    const state = {
        tab: 'target', // target | single | improvement | graduation
        targetCpa: Number(profile?.targetCPA || 3.20),
        scope: 'semester', // semester | graduation
        remCredits: inProgCredits > 0 ? inProgCredits : 15,
        overrides: {}, // recordId -> letterGrade
        retakeTarget: 'A',
        retakePicked: new Set(),
        gradTargetLabel: 'Giỏi',
        gradTargetCpa: 3.20,
    };

    function paint() {
        const effRem = state.scope === 'graduation' ? Math.max(1, base.remainingCredits || 45) : Math.max(1, Number(state.remCredits) || 15);
        const targetRes = requiredGpaForTarget(baseCpa, baseCredits, effRem, state.targetCpa);

        container.innerHTML = `
            <section class="hero-blue">
                <div class="hero-meta">CPA hiện tại <strong class="tabular">${formatVnNumber(baseCpa)}</strong> trên <strong class="tabular">${baseCredits}</strong> tín chỉ · ${esc(base.ruleLabel)}</div>
                <h1 class="hero-title">Tính điểm dự kiến</h1>
            </section>

            <div class="segmented" style="margin-bottom:16px;width:100%;justify-content:center;">
                <button class="seg-btn ${state.tab === 'target' ? 'active' : ''}" data-tab="target">Mục tiêu CPA</button>
                <button class="seg-btn ${state.tab === 'single' ? 'active' : ''}" data-tab="single">Một môn</button>
                <button class="seg-btn ${state.tab === 'improvement' ? 'active' : ''}" data-tab="improvement">Cải thiện</button>
                <button class="seg-btn ${state.tab === 'graduation' ? 'active' : ''}" data-tab="graduation">Tốt nghiệp</button>
            </div>

            <div id="simBody"></div>

            ${savedSims.length ? `
                <div class="card" style="margin-top:16px;">
                    <div class="card-title"><span>Kịch bản mô phỏng đã lưu</span></div>
                    <div class="stack" style="gap:8px;">
                        ${savedSims.slice(-5).reverse().map((s) => `
                            <div class="row-between small" style="border:1px solid var(--border);border-radius:12px;padding:8px 12px;">
                                <span><strong>${esc(s.label)}</strong> · Mục tiêu <span class="tabular">${formatVnNumber(s.targetCPA)}</span></span>
                                <span class="xs muted">${esc((s.createdAt || '').slice(0, 10))}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}
        `;
        renderIcons(container);

        container.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { state.tab = b.dataset.tab; paint(); }; });
        const body = container.querySelector('#simBody');

        if (state.tab === 'target') {
            body.innerHTML = `
                <div class="card stack">
                    <div class="field">
                        <label>Mục tiêu</label>
                        <div class="row" style="gap:8px;margin-bottom:8px;">
                            ${[['Khá', 2.5], ['Giỏi', 3.2], ['Xuất sắc', 3.6]].map(([lbl, v]) => `
                                <button class="chip ${Math.abs(state.targetCpa - v) < 0.001 ? 'active' : ''}" data-preset="${v}">${lbl} ${formatVnNumber(v)}</button>
                            `).join('')}
                        </div>
                        <input class="input tabular" id="inpTarget" type="number" step="0.01" min="1" max="4" value="${state.targetCpa}" />
                    </div>
                    <div class="segmented" style="width:100%;">
                        <button class="seg-btn ${state.scope === 'semester' ? 'active' : ''}" data-sc="semester" style="flex:1;">Kỳ này</button>
                        <button class="seg-btn ${state.scope === 'graduation' ? 'active' : ''}" data-sc="graduation" style="flex:1;">Đến khi tốt nghiệp</button>
                    </div>
                    ${state.scope === 'semester' ? `
                        <div class="field">
                            <label>Số tín chỉ chưa có điểm / kỳ này</label>
                            <input class="input tabular" id="inpRemCr" type="number" min="1" max="40" value="${state.remCredits}" />
                        </div>
                    ` : `<div class="small muted">Số tín chỉ còn lại theo CTĐT (${base.programCredits} TC): <strong class="tabular">${effRem} TC</strong></div>`}

                    <div class="card-yellow">
                        <div class="xs fw-800" style="text-transform:uppercase;letter-spacing:0.05em;">GPA ${state.scope === 'semester' ? 'KỲ NÀY' : 'CÁC KỲ CÒN LẠI'} CẦN ĐẠT</div>
                        <div class="tabular" style="font-size:44px;font-weight:800;line-height:1.1;margin:4px 0;">
                            ${targetRes ? (targetRes.feasible ? formatVnNumber(targetRes.required) : `>${formatVnNumber(4)}`) : '—'}
                        </div>
                        <div class="small fw-600">
                            ${!targetRes ? 'Vui lòng nhập số tín chỉ còn lại.'
                                : targetRes.alreadyReached ? 'Bạn đã vượt mục tiêu này!'
                                : targetRes.feasible ? `Tương đương mọi học phần đạt khoảng <strong>${esc(targetRes.equivalentLetter)}</strong>.`
                                : `Chưa khả thi với ${effRem} TC (vượt quá 4,00). Hãy thử cải thiện môn điểm thấp!`}
                        </div>
                        ${targetRes ? `
                            <div class="progress-track" style="margin-top:12px;background:rgba(24,34,48,0.16);height:10px;">
                                <div class="progress-fill" style="width:${Math.min(100, Math.round((targetRes.required / 4) * 100))}%;background:#182230;"></div>
                            </div>
                            <div class="row-between xs tabular fw-700" style="margin-top:4px;"><span>0</span><span>2,0</span><span>3,0</span><span>4,0</span></div>
                        ` : ''}
                    </div>
                    <div class="row-between">
                        <button class="btn btn-outline btn-sm" id="btnVerifyServer">${icon('shield-check')} Kiểm tra Decimal (Server)</button>
                        <button class="btn btn-soft" id="btnSaveSim">${icon('bookmark')} Lưu kịch bản mô phỏng</button>
                    </div>
                    <div id="simServerVerify" class="xs muted"></div>
                </div>
            `;
            renderIcons(body);
            body.querySelectorAll('[data-preset]').forEach((b) => { b.onclick = () => { state.targetCpa = Number(b.dataset.preset); paint(); }; });
            body.querySelectorAll('[data-sc]').forEach((b) => { b.onclick = () => { state.scope = b.dataset.sc; paint(); }; });
            body.querySelector('#inpTarget').onchange = (e) => { state.targetCpa = Number(e.target.value) || 3.2; paint(); };
            const remEl = body.querySelector('#inpRemCr');
            if (remEl) remEl.onchange = (e) => { state.remCredits = Number(e.target.value) || 1; paint(); };
            body.querySelector('#btnVerifyServer').onclick = async () => {
                const vBox = body.querySelector('#simServerVerify');
                vBox.textContent = 'Đang đối chiếu bằng Decimal trên máy chủ...';
                try {
                    const res = await fetch('/api/academic/grades/simulate', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            mode: 'target_cpa',
                            cohort: profile?.cohort,
                            current_cpa: baseCpa,
                            current_credits: baseCredits,
                            remaining_credits: effRem,
                            target_cpa: state.targetCpa,
                        }),
                    });
                    const j = await res.json();
                    if (!res.ok || !j.success) throw new Error(j.error || 'Lỗi máy chủ');
                    vBox.innerHTML = `<span class="badge badge-green">Đã xác thực Decimal</span> Cần GPA <strong>${formatVnNumber(j.required_gpa)}</strong> (${esc(j.status === 'already_reached' ? 'Đã đạt' : (j.feasible ? `≈ ${j.equivalent_letter}` : 'Vượt 4,00'))})`;
                } catch (_e) {
                    vBox.textContent = 'Đang ngoại tuyến — kết quả đang tính bằng công thức số nguyên ×10000 ngay trên máy.';
                }
            };
            body.querySelector('#btnSaveSim').onclick = async () => {
                await putItem('grade_simulations', {
                    simulationId: uid('sim'),
                    label: `${state.scope === 'semester' ? 'Kỳ này' : 'Tốt nghiệp'} (${effRem} TC → cần GPA ${targetRes ? formatVnNumber(targetRes.required) : '—'})`,
                    targetCPA: state.targetCpa,
                    simulatedResults: targetRes,
                });
                savedSims.push({ label: `${state.scope === 'semester' ? 'Kỳ này' : 'Tốt nghiệp'}`, targetCPA: state.targetCpa, createdAt: new Date().toISOString() });
                toast('Đã lưu kịch bản mô phỏng!', 'success');
                paint();
            };
            return;
        }

        if (state.tab === 'single') {
            const simCourses = courses.map((c) => {
                const ov = state.overrides[c.recordId];
                if (!ov) return c;
                return { ...c, score10: null, letterGrade: ov, courseStatus: 'completed' };
            });
            const after = calculateAcademicStats(simCourses, { cohort: profile?.cohort, programCredits: profile?.programCredits || 130 });
            const delta = (after.cpa !== null && base.cpa !== null) ? Math.round((after.cpa - base.cpa) * 100) / 100 : null;

            body.innerHTML = `
                <div class="card stack">
                    <div class="card-yellow row-between">
                        <div>
                            <div class="xs fw-800">CPA SAU MÔ PHỎNG (không lưu đè bảng điểm gốc)</div>
                            <div class="tabular" style="font-size:34px;font-weight:800;">${after.cpa !== null ? formatVnNumber(after.cpa) : '—'} <span class="small">/ 4</span></div>
                            <div class="small fw-600">Chênh lệch: <strong class="tabular">${delta !== null ? `${delta >= 0 ? '+' : ''}${formatVnNumber(delta)}` : '—'}</strong> · Xếp loại: <strong>${esc(after.classification || '—')}</strong></div>
                        </div>
                        <button class="btn btn-outline btn-sm" id="btnResetSim">${icon('rotate-ccw')} Đặt lại</button>
                    </div>
                    ${courses.length ? `
                        <div class="table-wrap">
                            <table class="data-table">
                                <thead><tr><th>Học phần</th><th>TC</th><th>Điểm hiện tại</th><th>Điểm thử nghiệm</th></tr></thead>
                                <tbody>
                                    ${courses.map((c) => `
                                        <tr>
                                            <td class="fw-700">${esc(c.courseName)}</td>
                                            <td class="tabular">${c.credits}</td>
                                            <td><span class="badge ${c.letterGrade ? 'badge-muted' : 'badge-blue'}">${esc(c.letterGrade || 'Đang học')}</span></td>
                                            <td>
                                                <select class="select" data-ov="${esc(c.recordId)}" style="width:110px;padding:6px 8px;">
                                                    <option value="">Giữ nguyên</option>
                                                    ${bands.map(([l]) => `<option value="${l}" ${state.overrides[c.recordId] === l ? 'selected' : ''}>${l}</option>`).join('')}
                                                </select>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    ` : `<div class="empty-state"><p>Hãy thêm ít nhất 1 môn học ở Bảng điểm để thử nghiệm tác động từng môn.</p></div>`}

                    <div style="border-top:1px solid var(--border);padding-top:14px;margin-top:8px;">
                        <div class="fw-800 small" style="margin-bottom:8px;">Tính điểm thi cuối kỳ cần đạt (BP / GK / CK)</div>
                        <form id="compCalcForm" class="stack" style="gap:10px;">
                            <div class="grid grid-3" style="gap:8px;">
                                <div class="field"><label>Điểm BP</label><input class="input tabular" id="ccBp" type="number" step="0.1" min="0" max="10" value="8.0" /></div>
                                <div class="field"><label>Điểm GK</label><input class="input tabular" id="ccGk" type="number" step="0.1" min="0" max="10" value="7.5" /></div>
                                <div class="field"><label>Tỷ trọng (BP/GK/CK)</label><input class="input tabular" id="ccWeights" value="0.2,0.3,0.5" /></div>
                            </div>
                            <button type="submit" class="btn btn-soft btn-sm" style="align-self:flex-start;">${icon('calculator')} Tính điểm CK tối thiểu</button>
                        </form>
                        <div id="compCalcOut" style="margin-top:10px;"></div>
                    </div>
                </div>
            `;
            renderIcons(body);
            body.querySelector('#compCalcForm').onsubmit = async (ev) => {
                ev.preventDefault();
                const bp = Number(body.querySelector('#ccBp').value);
                const gk = Number(body.querySelector('#ccGk').value);
                const ws = body.querySelector('#ccWeights').value.split(',').map((x) => Number(x.trim()));
                const [wBp, wGk, wCk] = ws.length === 3 ? ws : [0.2, 0.3, 0.5];
                const out = body.querySelector('#compCalcOut');
                try {
                    const res = await fetch('/api/components', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            parts: [
                                { name: 'Bộ phận', weight: wBp, score: bp, exam: false },
                                { name: 'Giữa kỳ', weight: wGk, score: gk, exam: false },
                                { name: 'Cuối kỳ', weight: wCk, score: null, exam: true },
                            ],
                        }),
                    });
                    const j = await res.json();
                    if (!res.ok || j.error) throw new Error(j.error || 'offline');
                    out.innerHTML = `<div class="row" style="gap:6px;">${(j.needed || []).map((n) => `<span class="badge ${n.exam_score === null ? 'badge-muted' : 'badge-blue'} tabular">${esc(n.letter)}: ${n.exam_score === null ? 'Không thể' : `≥ ${formatVnNumber(n.exam_score, 1)}`}</span>`).join('')}</div>`;
                } catch (_e) {
                    // Offline fallback matching regulations.component_result
                    const known = bp * wBp + gk * wGk;
                    const pills = bands.filter(([l]) => l !== 'F').map(([l, min10x]) => {
                        let req = null;
                        for (let k = 0; k <= 100; k++) {
                            const scoreCk = k / 10;
                            if (roundHalfUp1(known + scoreCk * wCk) >= min10x / 10) { req = scoreCk; break; }
                        }
                        return `<span class="badge ${req === null ? 'badge-muted' : 'badge-blue'} tabular">${esc(l)}: ${req === null ? 'Không thể' : `≥ ${formatVnNumber(req, 1)}`}</span>`;
                    }).join('');
                    out.innerHTML = `<div class="row" style="gap:6px;">${pills}</div><div class="xs muted" style="margin-top:4px;">Tính ngoại tuyến trên máy.</div>`;
                }
            };
            body.querySelector('#btnResetSim').onclick = () => { state.overrides = {}; paint(); };
            body.querySelectorAll('[data-ov]').forEach((sel) => {
                sel.onchange = () => {
                    if (sel.value) state.overrides[sel.dataset.ov] = sel.value;
                    else delete state.overrides[sel.dataset.ov];
                    paint();
                };
            });
            return;
        }

        if (state.tab === 'improvement') {
            const candidates = courses
                .filter((c) => ['F', 'D', 'D+', 'C', 'C+'].includes(String(c.letterGrade || '').toUpperCase()))
                .sort((a, b) => (Number(b.credits) || 0) - (Number(a.credits) || 0));
            const simList = courses.map((c) => {
                if (!state.retakePicked.has(c.recordId)) return c;
                return { ...c, score10: null, letterGrade: state.retakeTarget, courseStatus: 'completed' };
            });
            const after = calculateAcademicStats(simList, { cohort: profile?.cohort, programCredits: profile?.programCredits || 130 });
            const delta = (after.cpa !== null && base.cpa !== null) ? Math.round((after.cpa - base.cpa) * 100) / 100 : 0;

            body.innerHTML = `
                <div class="card stack">
                    <div class="row-between">
                        <div class="fw-800">Mô phỏng học cải thiện / học lại</div>
                        <div class="row">
                            <span class="small muted">Điểm mục tiêu:</span>
                            ${['B', 'B+', 'A'].map((l) => `<button class="chip ${state.retakeTarget === l ? 'active' : ''}" data-rt="${l}">${l}</button>`).join('')}
                        </div>
                    </div>
                    <div class="card-yellow row-between">
                        <div>
                            <div class="xs fw-800">CPA DỰ KIẾN NẾU CẢI THIỆN ${state.retakePicked.size} MÔN LÊN ${state.retakeTarget}</div>
                            <div class="tabular" style="font-size:32px;font-weight:800;">${after.cpa !== null ? formatVnNumber(after.cpa) : '—'} <span class="small">(+${formatVnNumber(Math.max(0, delta))})</span></div>
                        </div>
                    </div>
                    ${candidates.length ? `
                        <div class="stack" style="gap:8px;">
                            ${candidates.map((c) => `
                                <label class="row-between" style="border:1px solid var(--border);border-radius:14px;padding:10px 14px;cursor:pointer;">
                                    <div class="row">
                                        <input type="checkbox" data-pick="${esc(c.recordId)}" ${state.retakePicked.has(c.recordId) ? 'checked' : ''} />
                                        <div>
                                            <div class="fw-700">${esc(c.courseName)}</div>
                                            <div class="xs muted tabular">${c.credits} TC · Điểm cũ: <strong>${esc(c.letterGrade)}</strong></div>
                                        </div>
                                    </div>
                                    <span class="badge badge-orange">${esc(c.letterGrade)} → ${esc(state.retakeTarget)}</span>
                                </label>
                            `).join('')}
                        </div>
                    ` : `<div class="empty-state"><p>Tuyệt vời! Bạn chưa có môn điểm F/D/D+/C/C+ nào cần gợi ý học cải thiện.</p></div>`}
                </div>
            `;
            body.querySelectorAll('[data-rt]').forEach((b) => { b.onclick = () => { state.retakeTarget = b.dataset.rt; paint(); }; });
            body.querySelectorAll('[data-pick]').forEach((chk) => {
                chk.onchange = () => {
                    if (chk.checked) state.retakePicked.add(chk.dataset.pick);
                    else state.retakePicked.delete(chk.dataset.pick);
                    paint();
                };
            });
            return;
        }

        // Tab: graduation
        const rem = Math.max(0, base.programCredits - baseCredits);
        const totalP = baseCredits + rem;
        const needed = rem > 0 ? requiredGpaForTarget(baseCpa, baseCredits, rem, state.gradTargetCpa) : null;
        const bestCpa = totalP > 0 ? Math.round(((baseCpa * baseCredits + 4.0 * rem) / totalP) * 100) / 100 : 0;
        const realisticRate = Math.min(3.6, Math.max(2.6, baseCpa));
        const realCpa = totalP > 0 ? Math.round(((baseCpa * baseCredits + realisticRate * rem) / totalP) * 100) / 100 : 0;
        const downgraded = base.retakeCreditsSecond > base.programCredits * 0.05;

        body.innerHTML = `
            <div class="card stack">
                <div class="row" style="gap:8px;">
                    ${[['Khá', 2.5], ['Giỏi', 3.2], ['Xuất sắc', 3.6]].map(([lbl, v]) => `
                        <button class="chip ${state.gradTargetLabel === lbl ? 'active' : ''}" data-gl="${lbl}" data-gv="${v}">${lbl} (${formatVnNumber(v)})</button>
                    `).join('')}
                </div>
                ${downgraded ? `<div class="warn-strip">${icon('alert-triangle')}<span>Số tín chỉ học lại (${base.retakeCreditsSecond} TC) đã vượt 5% (${base.fivePercentLimit} TC). Theo QĐ 1586 / QĐ 1473, hạng tốt nghiệp Xuất sắc/Giỏi có thể bị hạ một bậc!</span></div>` : ''}
                <div class="grid grid-3">
                    <div class="kpi-card">
                        <div class="kpi-label">Kịch bản tốt nhất (4,00)</div>
                        <div class="kpi-val tabular" style="color:var(--green);">${formatVnNumber(bestCpa)}</div>
                        <div class="kpi-sub">${esc(graduationRank(bestCpa))}</div>
                    </div>
                    <div class="kpi-card">
                        <div class="kpi-label">Kịch bản thực tế (${formatVnNumber(realisticRate)})</div>
                        <div class="kpi-val tabular" style="color:var(--accent-text);">${formatVnNumber(realCpa)}</div>
                        <div class="kpi-sub">${esc(graduationRank(realCpa))}</div>
                    </div>
                    <div class="kpi-card" style="background:var(--yellow-soft);border-color:var(--yellow);">
                        <div class="kpi-label">Tối thiểu cần đạt (${rem} TC)</div>
                        <div class="kpi-val tabular">${needed ? (needed.feasible ? formatVnNumber(needed.required) : '>4,00') : '—'}</div>
                        <div class="kpi-sub">${needed?.feasible ? `Khoảng ${esc(nearestLetter(needed.required, rule))}` : 'Cần cải thiện điểm'}</div>
                    </div>
                </div>
            </div>
        `;
        renderIcons(body);
        body.querySelectorAll('[data-gl]').forEach((b) => {
            b.onclick = () => { state.gradTargetLabel = b.dataset.gl; state.gradTargetCpa = Number(b.dataset.gv); paint(); };
        });
    }

    paint();
}
