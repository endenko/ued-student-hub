/** Mô-đun 5: Điểm thi cần đạt cho từng môn đang học, gắn với lịch thi và thời khóa biểu. */
import { getAll, getCurrentSemester, getProfile, putItem } from '../db.js';
import { calculateAcademicStats, currentWeekNumber, formatVnNumber, ruleForCohort, shortDayLabel } from '../calc-engine.js';
import { localIso } from './agenda.js';
import { esc, formatCountdown, icon, renderIcons, semesterFullLabel, toast } from '../ui.js';
import { dateVn } from './data.js';
import { examTargets } from './exam-target.js';

const PRESETS = {
    qd1586: { parts: [['Quá trình', 20], ['Giữa kỳ', 30]], exam: 50 },
    qd1473: { parts: [['Bộ phận 1', 10], ['Bộ phận 2', 10], ['Giữa kỳ', 30]], exam: 50 },
};
const match = (a, b) => (a.courseCode && b.courseCode ? a.courseCode === b.courseCode : a.courseName === b.courseName);
const num = (v) => { const s = String(v ?? '').trim().replace(',', '.'); return s === '' ? null : Number(s); };

export async function renderTargets(root, navigate) {
    const [all, profile, sem, exams, classes] = await Promise.all([getAll('student_courses'), getProfile(), getCurrentSemester(), getAll('examinations'), getAll('timetables')]);
    const rule = ruleForCohort(profile.cohort);
    const options = { cohort: profile.cohort, programCredits: profile.programCredits || 130 };
    const today = localIso();
    const week = currentWeekNumber(sem?.weekStartDate);
    const info = (c) => ({
        exam: exams.filter((e) => e.semesterId === c.semesterId && match(e, c) && e.examDate >= today && e.status === 'upcoming' && e.examType !== 'Giữa kỳ').sort((a, b) => a.examDate.localeCompare(b.examDate))[0],
        left: classes.filter((t) => t.semesterId === c.semesterId && match(t, c)).reduce((n, t) => n + (t.studyWeeks || []).filter((w) => w >= week).length, 0),
        days: classes.filter((t) => t.semesterId === c.semesterId && match(t, c)).sort((a, b) => a.weekday - b.weekday),
    });
    const list = all.filter((c) => c.courseStatus === 'in_progress' && (!sem || c.semesterId === sem.semesterId)).map((c) => ({ c, ...info(c) }))
        .sort((a, b) => (a.exam?.examDate || '9999').localeCompare(b.exam?.examDate || '9999'));
    const parts = (c) => c.gradeParts || structuredClone(PRESETS[rule === 'qd1473' ? 'qd1473' : 'qd1586'].parts).map(([name, weight]) => ({ name, weight, score: null }));
    const weight = (c) => c.examWeight ?? 50;

    root.innerHTML = `
        <section class="hero-blue"><div class="hero-meta">Điểm thi cần đạt, ${esc(semesterFullLabel(sem))}</div>
            <h1 class="hero-title" id="forecast"></h1><div class="small" id="forecastSub" style="margin-top:6px;"></div></section>
        <div class="stack">${list.map(({ c, exam, left, days }, i) => {
            const cd = exam && formatCountdown(exam.examDate, exam.startTime);
            return `<section class="card target-card" data-i="${i}">
                <div class="row-between" style="align-items:flex-start;"><div><strong style="font-size:17px;">${esc(c.courseName)}</strong>
                    <div class="small muted">${c.credits} tín chỉ${days.length ? `, học ${days.map((d) => `${shortDayLabel(d.weekday)} ${esc(d.startTime)}`).join(', ')}` : ''}${left ? `, còn ${left} buổi` : ''}</div></div>
                    ${exam ? `<button class="btn btn-sm btn-soft" data-go="exams">${icon('calendar-clock')} Thi ${dateVn(exam.examDate).slice(0, 5)}, ${cd.sub.toLowerCase()}</button>` : '<button class="btn btn-sm btn-outline" data-go="exams">Thêm lịch thi cuối kỳ</button>'}</div>
                <div class="part-grid">${parts(c).map((p, k) => `<div class="field"><label>${esc(p.name)}</label><div class="part"><input class="input tabular" inputmode="decimal" data-s="${k}" aria-label="Điểm ${esc(p.name)}" placeholder="Điểm" value="${String(p.score ?? '').replace('.', ',')}"><input class="input tabular" inputmode="numeric" data-w="${k}" aria-label="Trọng số ${esc(p.name)}" value="${p.weight}"><span>%</span></div></div>`).join('')}
                    <div class="field"><label>Thi cuối kỳ</label><div class="part"><select class="select" data-goal aria-label="Mức điểm muốn đạt"></select><input class="input tabular" inputmode="numeric" data-ew aria-label="Trọng số thi" value="${weight(c)}"><span>%</span></div></div></div>
                <div data-out></div></section>`;
        }).join('') || `<div class="card empty-state"><h4>Chưa có môn nào đang học</h4><p>Thêm môn của học kỳ này vào bảng điểm với trạng thái "Đang học", trang này sẽ tính điểm thi cần đạt cho từng môn.</p><button class="btn btn-primary" data-go="grades">Mở bảng điểm</button></div>`}</div>`;

    const plan = new Map();
    function draw(card) {
        const { c } = list[card.dataset.i];
        const ps = parts(c).map((p, k) => ({ name: p.name, score: num(card.querySelector(`[data-s="${k}"]`).value), weight: num(card.querySelector(`[data-w="${k}"]`).value) || 0 }));
        const ew = num(card.querySelector('[data-ew]').value) || 0;
        const res = examTargets(ps, ew, rule);
        const goalEl = card.querySelector('[data-goal]');
        const out = card.querySelector('[data-out]');
        if (res.error) { out.innerHTML = `<div class="error-strip">${esc(res.error)}</div>`; plan.delete(c.recordId); return { ps, ew, valid: false }; }
        const goal = goalEl.value || c.targetLetter || 'B';
        goalEl.innerHTML = res.rows.map((r) => `<option ${r.letter === goal ? 'selected' : ''}>${r.letter}</option>`).join('');
        const row = res.rows.find((r) => r.letter === goalEl.value);
        const rest = res.missing.length;
        const need = `<strong>${formatVnNumber(row.exam, 1)}</strong>`;
        const line = !row.ok ? `Không còn đạt được ${row.letter}, kể cả ${rest ? 'mọi phần còn lại' : 'thi'} 10 điểm`
            : row.exam === 0 ? `Đã chắc ${row.letter}`
                : rest ? `Cần trung bình ${need} ở ${esc([...res.missing, 'bài thi'].join(', ').toLowerCase())} để được ${row.letter}`
                    : `Cần thi từ ${need} để được ${row.letter}`;
        out.innerHTML = `<p class="target-line ${row.ok ? '' : 'no'}">${line}</p>
            <div class="target-strip" role="list" tabindex="0" aria-label="Điểm cần đạt theo từng mức">${res.rows.map((r) => `<span role="listitem" class="${r.letter === row.letter ? 'on' : ''} ${r.ok ? '' : 'off'}"><b>${r.letter}</b>${r.ok ? formatVnNumber(r.exam, 1) : 'không thể'}</span>`).join('')}</div>`;
        plan.set(c.recordId, row.ok ? row : null);
        return { ps, ew, valid: true, goal: row.letter };
    }
    function total() {
        const base = calculateAcademicStats(all, options);
        const picked = list.filter(({ c }) => plan.get(c.recordId));
        const h = root.querySelector('#forecast');
        const sub = root.querySelector('#forecastSub');
        if (!picked.length) { h.textContent = list.length ? 'Đặt mục tiêu cho từng môn' : 'Chưa có môn đang học'; sub.textContent = ''; return; }
        const after = calculateAcademicStats(all.map((c) => (plan.get(c.recordId) ? { ...c, courseStatus: 'completed', letterGrade: plan.get(c.recordId).letter, score10: plan.get(c.recordId).min, gradePoint: null } : c)), options);
        h.textContent = `Điểm tích lũy sẽ là ${formatVnNumber(after.cpa)}`;
        sub.textContent = `Nếu đạt mục tiêu ở ${picked.length}/${list.length} môn.${base.cpa === null ? '' : ` Hiện tại ${formatVnNumber(base.cpa)}.`}`;
    }
    root.querySelectorAll('.target-card').forEach((card) => {
        draw(card);
        card.addEventListener('input', () => { draw(card); total(); });
        card.addEventListener('change', async () => {
            const s = draw(card);
            if (!s.valid) return;
            const item = list[card.dataset.i];
            item.c = await putItem('student_courses', { ...item.c, gradeParts: s.ps, examWeight: s.ew, targetLetter: s.goal }, true).catch(() => { toast('Không lưu được trên máy.', 'error'); return item.c; });
        });
    });
    total();
    root.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => navigate(b.dataset.go); });
    renderIcons(root);
}
