/**
 * UED Calculate Academic Progress & UED Curriculum Roadmap (Tiến độ học tập)
 * Reuses /api/programs & /api/academic/roadmap backed by ke_hoach_dao_tao.json.
 */
import { getAll, getCurrentSemester, getProfile, putItem, uid } from '../db.js';
import { calculateAcademicStats } from '../calc-engine.js';
import { newCredits } from '../hub/risk-engine.js';
import { matchProgram } from '../hub/study-path.js';
import { esc, icon, renderIcons, semesterShortLabel, toast } from '../ui.js';

const fold = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

export async function renderRoadmap(container, navigate) {
    const [profile, courses, curSem] = await Promise.all([getProfile(), getAll('student_courses'), getCurrentSemester()]);
    let programs = [];
    let road = null;
    let offlineErr = '';
    let filter = 'missing';
    let guessed = false;

    try {
        const res = await fetch('/api/programs');
        if (res.ok) programs = await res.json();
    } catch (_e) {
        offlineErr = 'Đang ngoại tuyến — cần kết nối mạng để tải danh sách 68 chương trình đào tạo UED.';
    }

    async function loadProgram(nganh) {
        if (!nganh) { road = null; paint(); return; }
        if (!guessed) {
            profile.programId = nganh;
            await putItem('student_profile', profile, true);
        }
        try {
            const res = await fetch('/api/academic/roadmap', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nganh,
                    courses: courses.map((c) => ({
                        ma_hp: c.courseCode,
                        ten_mon: c.courseName,
                        tin_chi: c.credits,
                        diem_10: c.score10,
                        diem_he_4: c.letterGrade,
                        in_progress: c.courseStatus === 'in_progress',
                        pass_only: c.passOnly,
                    })),
                }),
            });
            if (res.ok) road = await res.json();
        } catch (_e) {
            offlineErr = 'Không thể tải lộ trình CTĐT khi ngoại tuyến.';
        }
        paint();
    }

    function paint() {
        const selected = road?.nganh || profile?.programId || '';
        const regList = [];
        const stats = calculateAcademicStats(courses, { cohort: profile?.cohort, programCredits: profile?.programCredits });
        const target = Number(road?.tin_chi_toi_thieu || profile?.programCredits) || 130;
        const done = stats.accumulatedCredits;
        const studying = newCredits(courses.filter((c) => c.courseStatus !== 'in_progress' || !curSem || c.semesterId === curSem.semesterId), stats.rule);
        const left = Math.max(0, target - done - studying);
        const all = road?.found ? (road.semesters?.length ? road.semesters.map((g) => [`Học kỳ ${g.hoc_ky}`, [...(g.bat_buoc || []), ...(g.tu_chon || [])]]) : [['Trong chương trình', [...(road.missing || []), ...(road.studying || []), ...(road.done || [])]]]) : [];
        const rows = all.flatMap(([, list]) => list);
        const kinds = [['missing', 'Còn thiếu', (r) => !['dat', 'dang_hoc'].includes(r.status)], ['now', 'Đang học', (r) => r.status === 'dang_hoc'], ['done', 'Đã đạt', (r) => r.status === 'dat'], ['all', 'Tất cả', () => true]];
        const keep = kinds.find(([k]) => k === filter)[2];
        container.innerHTML = `
            <section class="hero-blue">
                <div class="hero-meta">${esc(selected || 'Đối chiếu bảng điểm với chương trình đào tạo')}</div>
                <h1 class="hero-title">${road?.found ? `Đã đạt ${done} trên ${target} tín chỉ` : 'Tiến độ học tập'}</h1>
                ${road?.found ? `<div class="rm-bar" role="img" aria-label="Đã đạt ${done}, đang học ${studying}, còn ${left} tín chỉ"><i style="width:${Math.min(100, done / target * 100)}%"></i><i class="now" style="width:${Math.min(100 - Math.min(100, done / target * 100), studying / target * 100)}%"></i></div>
                <div class="small rm-legend"><span><i></i>Đã đạt ${done}</span><span><i class="now"></i>Đang học ${studying}</span><span>Còn ${left}</span></div>` : ''}
            </section>

            <div class="card" style="margin-bottom:16px;">
                <div class="form-grid" style="align-items:end;">
                    <div class="field">
                        <label>Chọn chương trình đào tạo (ngành học)</label>
                        <select class="select" id="rmProgramSel">
                            <option value="">— Chọn ngành đào tạo UED —</option>
                            ${programs.map((p) => `<option value="${esc(p.nganh)}" ${p.nganh === selected ? 'selected' : ''}>${esc(p.nganh)} (${esc(p.khoa)})</option>`).join('')}
                        </select>
                    </div>
                    <div class="field">
                        <label>Tổng tín chỉ yêu cầu (tự động hoặc tùy chỉnh)</label>
                        <div class="row">
                            <input class="input tabular" id="rmTargetCr" type="number" value="${esc(road?.tin_chi_toi_thieu || profile?.programCredits || 130)}" />
                            <button class="btn btn-soft btn-sm" id="btnSaveCr">Lưu</button>
                        </div>
                    </div>
                </div>
                ${guessed ? `<div class="warn-strip small" style="margin-top:10px;">${icon('info')}<span>Đã chọn theo ngành trong hồ sơ của bạn. Hãy kiểm tra lại đúng khóa.</span></div>` : ''}
                ${offlineErr ? `<div class="warn-strip" style="margin-top:10px;">${icon('wifi-off')} ${esc(offlineErr)}</div>` : ''}
            </div>

            ${road && road.found ? `
                <div class="row-between plan-head">
                    <div class="segmented">${kinds.map(([k, l, t]) => `<button class="seg-btn ${filter === k ? 'active' : ''}" data-rmf="${k}">${l} ${rows.filter(t).length}</button>`).join('')}</div>
                    <button type="button" class="btn btn-primary btn-sm" id="btnGoPlanner">${icon('sliders-horizontal')} Xếp vào các học kỳ</button>
                </div>
                ${rows.length > 12 ? `<input class="input" id="rmFind" type="search" placeholder="Tìm tên hoặc mã học phần" aria-label="Tìm học phần" style="margin-bottom:12px;">` : ''}
                <div class="stack" id="rmList">
                    ${all.map(([title, list]) => [title, list, list.filter(keep)]).filter(([, , shown]) => shown.length).map(([title, list, shown], gi) => {
                        const got = list.filter((r) => r.status === 'dat').reduce((n, r) => n + (Number(r.tin_chi) || 0), 0);
                        return `<details class="card plan-sem" ${gi === 0 ? 'open' : ''}>
                            <summary><span class="plan-sem-name">${esc(title)}</span><span class="small muted">${shown.length} môn</span><strong class="tabular plan-sem-cr">${got}/${list.reduce((n, r) => n + (Number(r.tin_chi) || 0), 0)} TC</strong>${icon('chevron-down')}</summary>
                            <ul class="plan-list two">${shown.map((row) => {
                                const st = { dat: ['badge-green', 'Đã đạt'], dang_hoc: ['badge-blue', 'Đang học'] }[row.status];
                                const idx = st ? -1 : regList.push(row) - 1;
                                return `<li><div class="plan-course"><strong>${esc(row.ten_mon)}</strong><span class="xs muted">${[row.ma_hp, `${row.tin_chi} TC`, row.loai === 'tu_chon' && 'tự chọn'].filter(Boolean).map(esc).join(', ')}</span></div>${st ? `<span class="badge ${st[0]}">${st[1]}</span>` : curSem ? `<button class="btn btn-outline btn-sm" data-reg-idx="${idx}" aria-label="Thêm ${esc(row.ten_mon)} vào học kỳ này">${icon('plus')} Kỳ này</button>` : ''}</li>`;
                            }).join('')}</ul></details>`;
                    }).join('') || '<div class="card empty-state"><p>Không có môn nào ở mục này.</p></div>'}
                </div>
                <p class="xs muted" style="margin:12px 2px 0;">${esc(road.note)} Môn trong bảng điểm được ghép theo mã hoặc tên học phần.${road.nguon ? ` <a href="${esc(road.nguon)}" target="_blank" rel="noopener">Xem CTĐT gốc của trường</a>` : ''}</p>
            ` : `
                <div class="card empty-state">
                    <div class="empty-icon">${icon('map')}</div>
                    <h4>Chọn ngành học của bạn để xem tiến độ tốt nghiệp</h4>
                    <p>Mỗi ngành tại UED có cấu trúc tín chỉ bắt buộc &amp; tự chọn khác nhau. Hệ thống sẽ đối chiếu chính xác với bảng điểm của bạn.</p>
                </div>
            `}
        `;
        renderIcons(container);

        const find = container.querySelector('#rmFind');
        if (find) find.oninput = () => {
            const q = fold(find.value.trim());
            container.querySelectorAll('#rmList details').forEach((d) => {
                let hits = 0;
                d.querySelectorAll('li').forEach((li) => { li.hidden = !fold(li.textContent).includes(q); hits += li.hidden ? 0 : 1; });
                d.hidden = !hits;
                if (q) d.open = true;
            });
        };
        container.querySelectorAll('[data-rmf]').forEach((b) => { b.onclick = () => { filter = b.dataset.rmf; paint(); }; });
        container.querySelector('#rmProgramSel').onchange = (e) => { guessed = false; loadProgram(e.target.value); };
        container.querySelector('#btnGoPlanner')?.addEventListener('click', () => navigate && navigate('planner'));
        container.querySelectorAll('[data-reg-idx]').forEach((btn) => {
            btn.onclick = async () => {
                const row = regList[Number(btn.dataset.regIdx)];
                if (!row || !curSem) return;
                const fresh = await getAll('student_courses');
                const dup = fresh.some((c) =>
                    c.semesterId === curSem.semesterId
                    && ((row.ma_hp && c.courseCode === row.ma_hp) || (c.courseName || '').toLowerCase() === (row.ten_mon || '').toLowerCase())
                );
                if (dup) {
                    toast(`Học phần "${row.ten_mon}" đã có trong ${semesterShortLabel(curSem)}!`, 'warning');
                    return;
                }
                const rec = {
                    recordId: uid('sc'),
                    semesterId: curSem.semesterId,
                    academicYear: curSem.academicYear,
                    semesterType: curSem.semesterType,
                    courseCode: row.ma_hp || '',
                    courseName: row.ten_mon,
                    credits: Number(row.tin_chi) || 3,
                    score10: null,
                    letterGrade: '',
                    gradePoint: null,
                    courseStatus: 'in_progress',
                    attemptNumber: courses.filter((c) => c.semesterId !== curSem.semesterId && ((row.ma_hp && c.courseCode === row.ma_hp) || (c.courseName || '').toLowerCase() === (row.ten_mon || '').toLowerCase())).length + 1,
                    source: 'roadmap_plan',
                };
                await putItem('student_courses', rec);
                courses.push(rec);
                toast(`Đã thêm "${row.ten_mon}" vào ${semesterShortLabel(curSem)}!`, 'success');
                await loadProgram(road.nganh);
            };
        });
        container.querySelector('#btnSaveCr').onclick = async () => {
            profile.programCredits = Number(container.querySelector('#rmTargetCr').value) || 130;
            await putItem('student_profile', profile);
            toast('Đã cập nhật tổng tín chỉ chương trình!', 'success');
        };
    }

    const start = matchProgram(profile, programs) || profile?.programId;
    guessed = Boolean(start) && !profile?.programId;
    if (start) {
        await loadProgram(start);
    } else {
        paint();
    }
}
