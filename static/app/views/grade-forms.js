/** Hộp nhập điểm: sửa một môn (kèm điểm thành phần) và nhập cả bảng từ tệp hoặc chữ chép từ QLHT. */
import { bulkPut, deleteItem, getAll, ensureSemesterExists, getProfile, putItem, uid } from '../db.js';
import { bandsForRule, formatVnNumber, letterFromScore10, pointsFromLetter, ruleForCohort, termOrder } from '../calc-engine.js';
import { checkGrades, combineParts, compareWithPortal, optionsOf } from '../hub/grade-insights.js';
import { cohortYear } from '../hub/risk-engine.js';
import { readTable } from '../hub/table-file.js';
import { mergeTranscript, readTranscript, textToRows } from '../hub/transcript-import.js';
import { attachCourseAutocomplete, closeModal, confirmDialog, esc, icon, openModal, renderIcons, semesterFullLabel, toast } from '../ui.js';

const PARTS = { qd1473: [['Bộ phận 1', 10], ['Bộ phận 2', 10], ['Giữa kỳ', 30]] };
const DEFAULT_PARTS = [['Quá trình', 20], ['Giữa kỳ', 30]];
const TERMS = { 1: 'Học kỳ 1', 2: 'Học kỳ 2', he: 'Học kỳ hè' };
const dec = (v) => { const s = String(v ?? '').trim().replace(',', '.'); return s === '' ? null : Number(s); };
const show = (v) => (v === null || v === undefined ? '' : String(v).replace('.', ','));
const validScore = (n) => n === null || (n >= 0 && n <= 10);

/** Mọi học kỳ từ năm nhập học tới nay, kể cả kỳ chưa tạo, để không phải sang trang Quản lý học kỳ. */
export function termChoices(semesters, profile) {
    const now = new Date();
    const thisYear = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
    const known = semesters.map((s) => Number(String(s.academicYear).slice(0, 4))).filter(Boolean);
    const from = Math.min(cohortYear(profile?.cohort) || thisYear, thisYear, ...known);
    const have = new Map(semesters.map((s) => [s.semesterId, s]));
    for (let y = Math.max(from, thisYear - 9); y <= thisYear; y += 1) {
        for (const t of ['1', '2', 'he']) {
            const id = `${y}-${y + 1}__hk${t}`;
            if (!have.has(id)) have.set(id, { semesterId: id, academicYear: `${y}-${y + 1}`, semesterType: t, semesterName: TERMS[t] });
        }
    }
    return [...have.values()].sort((a, b) => termOrder(b.semesterId, b) - termOrder(a.semesterId, a));
}
const termOptions = (list, picked) => list.map((s) => `<option value="${esc(s.semesterId)}" ${s.semesterId === picked ? 'selected' : ''}>${esc(semesterFullLabel(s))}</option>`).join('');

export function openCourseForm({ semesters, profile, semesterId, existing = null, onSaved }) {
    const rule = ruleForCohort(profile?.cohort);
    const letters = bandsForRule(rule).map(([l]) => l);
    const terms = termChoices(semesters, profile);
    const item = existing || { semesterId: semesterId || terms[0]?.semesterId, courseCode: '', courseName: '', credits: 3, score10: null, letterGrade: '', simGrade: '', attemptNumber: 1, passOnly: false };
    const preset = (PARTS[rule] || DEFAULT_PARTS).map(([name, weight]) => ({ name, weight, score: null }));
    const parts = item.gradeParts?.length ? item.gradeParts : preset.map((p, i) => ({ ...p, score: (preset.length === 2 ? [item.bp, item.gk] : [item.bp, null, item.gk])[i] ?? null }));
    const exam = { weight: item.examWeight ?? 50, score: item.examScore ?? item.ck ?? null };
    const partField = (name, k, p) => `<div class="field"><label>${esc(name)}</label><div class="part"><input class="input tabular" inputmode="decimal" data-ps="${k}" aria-label="Điểm ${esc(name)}" placeholder="Điểm" value="${show(p.score)}"><input class="input tabular" inputmode="numeric" data-pw="${k}" aria-label="Trọng số ${esc(name)}" value="${p.weight}"><span>%</span></div></div>`;
    openModal({
        title: existing ? 'Sửa điểm học phần' : 'Thêm học phần',
        html: `<form id="gradeForm" class="stack" novalidate>
            <div class="form-grid">
                <div class="field" style="grid-column:1/-1;"><label for="gfName">Tên học phần</label><input class="input" id="gfName" value="${esc(item.courseName)}" placeholder="Gõ để tìm trong danh mục của Trường" autocomplete="off"></div>
                <div class="field"><label for="gfSem">Học kỳ</label><select class="select" id="gfSem">${termOptions(terms, item.semesterId)}</select></div>
                <div class="field"><label for="gfCr">Số tín chỉ</label><input class="input tabular" id="gfCr" inputmode="decimal" value="${show(item.credits)}"></div>
                <div class="field"><label for="gfS10">Điểm hệ 10</label><input class="input tabular" id="gfS10" inputmode="decimal" value="${show(item.score10)}" placeholder="Để trống nếu đang học"></div>
                <div class="field"><label for="gfLetter">Điểm chữ</label><select class="select" id="gfLetter"><option value="">Chưa có</option>${letters.map((l) => `<option ${item.letterGrade === l ? 'selected' : ''}>${l}</option>`).join('')}${[['P', 'P, đạt không tính điểm'], ['I', 'I, hoãn thi'], ['R', 'R, được miễn']].map(([l, t]) => `<option value="${l}" ${item.letterGrade === l ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
            </div>
            <p class="small" id="gfResult" role="status" style="margin:0;"></p>
            <details class="gf-more" ${parts.some((p) => p.score !== null) || exam.score !== null ? 'open' : ''}><summary>Tính từ điểm thành phần</summary>
                <div class="part-grid">${parts.map((p, i) => partField(p.name, i, p)).join('')}${partField('Thi cuối kỳ', 'x', exam)}</div>
                <p class="xs muted" style="margin:0;">Trọng số ghi trong đề cương. Nhập đủ các cột, điểm hệ 10 ở trên tự điền.</p></details>
            <details class="gf-more"><summary>Mã học phần, lần học, học phần điều kiện</summary>
                <div class="form-grid" style="margin-top:12px;"><div class="field"><label for="gfCode">Mã học phần</label><input class="input tabular" id="gfCode" value="${esc(item.courseCode || '')}"></div>
                <div class="field"><label for="gfAttempt">Lần học</label><input class="input tabular" id="gfAttempt" inputmode="numeric" value="${esc(item.attemptNumber || 1)}"></div></div>
                <label class="row small" style="cursor:pointer;margin-top:12px;"><input type="checkbox" id="gfPassOnly" ${item.passOnly ? 'checked' : ''}> Học phần điều kiện (thể chất, quốc phòng), không tính vào điểm trung bình</label></details>
            <div id="gfErr" role="alert"></div>
            <div class="row-between">${existing ? `<button type="button" class="btn btn-danger btn-sm" id="btnDelGr">${icon('trash-2')} Xóa</button>` : '<span></span>'}
                <div class="row"><button type="button" class="btn btn-outline" data-modal-close>Hủy</button><button class="btn btn-primary">${icon('save')} Lưu</button></div></div></form>`,
        onMount: (root) => {
            const $ = (s) => root.querySelector(s);
            attachCourseAutocomplete($('#gfName'), (picked) => {
                $('#gfName').value = picked.ten_mon;
                $('#gfCode').value = picked.ma_hp || '';
                if (picked.tin_chi) $('#gfCr').value = picked.tin_chi;
                if (/giáo dục (thể chất|quốc phòng)/i.test(picked.ten_mon)) $('#gfPassOnly').checked = true;
            });
            const readParts = () => ({
                list: parts.map((p, i) => ({ name: p.name, weight: dec($(`[data-pw="${i}"]`).value) || 0, score: dec($(`[data-ps="${i}"]`).value) })),
                exam: { name: 'Thi cuối kỳ', weight: dec($('[data-pw="x"]').value) || 0, score: dec($('[data-ps="x"]').value) },
            });
            const result = (text, bad = false) => { $('#gfResult').textContent = text; $('#gfResult').style.color = bad ? 'var(--red)' : ''; };
            const fromScore = () => {
                const s = dec($('#gfS10').value);
                if (s === null) { result(''); return; }
                if (!validScore(s)) { result('Điểm phải từ 0 đến 10.', true); return; }
                const v = letterFromScore10(s, rule);
                if (!['P', 'R'].includes($('#gfLetter').value)) $('#gfLetter').value = v.letter;
                result(`${formatVnNumber(s, 1)} là ${v.letter}, hệ 4 là ${formatVnNumber(v.points, 1)}.${v.letter === 'F' ? ' Môn này cần học lại.' : ''}`);
            };
            const fromParts = () => {
                const p = readParts();
                const all = [...p.list, p.exam];
                if (all.every((x) => x.score === null)) { fromScore(); return; }
                if (all.some((x) => !validScore(x.score))) { result('Điểm thành phần phải từ 0 đến 10.', true); return; }
                const out = combineParts(all, rule);
                if (out.error) { result(out.error, true); return; }
                if (out.score10 !== undefined) { $('#gfS10').value = show(out.score10); fromScore(); } else result('Nhập đủ các cột để có điểm học phần.');
            };
            $('#gfS10').oninput = fromScore;
            $('#gfLetter').onchange = () => { const s = dec($('#gfS10').value); if (s !== null && letterFromScore10(s, rule).letter !== $('#gfLetter').value) { $('#gfS10').value = ''; result('Đã bỏ điểm hệ 10 vì không khớp điểm chữ vừa chọn.'); } };
            root.querySelectorAll('[data-ps],[data-pw]').forEach((el) => { el.oninput = fromParts; });
            if (item.score10 !== null && item.score10 !== undefined) fromScore();
            if ($('#btnDelGr')) {
                $('#btnDelGr').onclick = async () => {
                    if (!await confirmDialog('Xóa học phần', `Xóa "${item.courseName}" khỏi bảng điểm?`, 'Xóa', true)) return;
                    await deleteItem('student_courses', item.recordId);
                    toast('Đã xóa học phần', 'success');
                    onSaved();
                };
            }
            $('#gradeForm').onsubmit = async (ev) => {
                ev.preventDefault();
                const name = $('#gfName').value.trim();
                const credits = dec($('#gfCr').value);
                const s10 = dec($('#gfS10').value);
                const wrong = !name ? 'Nhập tên học phần.' : !(credits > 0 && credits <= 15) ? 'Số tín chỉ phải từ 1 đến 15.' : credits * 2 % 1 ? 'Số tín chỉ chỉ nhận số nguyên hoặc thêm nửa, ví dụ 3 hoặc 2,5.' : !validScore(s10) ? 'Điểm hệ 10 phải từ 0 đến 10.' : '';
                if (wrong) { $('#gfErr').innerHTML = `<div class="error-strip">${esc(wrong)}</div>`; return; }
                const term = terms.find((s) => s.semesterId === $('#gfSem').value);
                const sem = await ensureSemesterExists(term.academicYear, term.semesterType);
                const letter = $('#gfLetter').value || letterFromScore10(s10, rule).letter;
                const scaled = pointsFromLetter(letter, rule);
                const p = readParts();
                const used = [...p.list, p.exam].some((x) => x.score !== null);
                await putItem('student_courses', {
                    ...item, recordId: existing?.recordId || uid('sc'), semesterId: sem.semesterId, academicYear: sem.academicYear, semesterType: sem.semesterType,
                    courseCode: $('#gfCode').value.trim(), courseName: name, credits, attemptNumber: Math.max(1, Math.round(dec($('#gfAttempt').value) || 1)), score10: s10, letterGrade: letter,
                    gradePoint: scaled === null ? null : scaled / 10000, passOnly: $('#gfPassOnly').checked || letter === 'P', source: existing?.source || 'manual',
                    courseStatus: !letter || letter === 'I' ? 'in_progress' : letter === 'F' ? 'failed' : item.courseStatus === 'improved' ? 'improved' : 'completed',
                    ...(used ? { gradeParts: p.list, examWeight: p.exam.weight, examScore: p.exam.score } : {}),
                });
                closeModal();
                toast(existing ? 'Đã cập nhật điểm' : 'Đã thêm học phần', 'success');
                onSaved();
            };
        },
    });
}

const ACTIONS = { add: ['badge-green', 'Thêm'], update: ['badge-orange', 'Cập nhật'], same: ['badge-muted', 'Đã có'] };

/** Bảng chép từ QLHT có dòng tổng kết từng kỳ: tính lại và cho thấy khớp hay lệch trước khi ghi. */
function portalCheck(plan, courses, printed, profile) {
    const incoming = plan.map((p, i) => ({ ...p.course, recordId: p.course.recordId || `new${i}` }));
    const ids = new Set(incoming.map((c) => c.recordId));
    const r = compareWithPortal([...courses.filter((c) => !ids.has(c.recordId)), ...incoming], printed, optionsOf(profile));
    if (!r.rows.length) return '';
    const name = (x) => { const [academicYear, t] = x.semesterId.split('__hk'); return esc(semesterFullLabel({ ...x, academicYear, semesterType: t, semesterName: TERMS[t] })); };
    const n = (v) => (Number.isInteger(v) ? String(v) : formatVnNumber(v));
    const off = r.rows.filter((x) => !x.ok);
    const waiting = r.waiting.filter((x) => x.gpa);
    return `<div class="${off.length ? 'warn-strip' : 'ok-strip'}" id="impPortal" style="margin-bottom:10px;"><span>${off.length
        ? `<b>Lệch với QLHT ở ${off.length}/${r.rows.length} học kỳ.</b><br>${off.slice(0, 4).map((x) => `${name(x)}: ${x.cells.filter((c) => !c.ok).map((c) => `${c.label.toLowerCase()} ${c.app === null ? 'chưa có' : n(c.app)}, QLHT ghi ${n(c.portal)}`).join('; ')}`).join('<br>')}<br>Xem bảng chép có thiếu dòng hay trong máy còn môn nhập sai không.`
        : `<b>Khớp với QLHT cả ${r.rows.length} học kỳ</b>: điểm học kỳ, điểm tích lũy và tín chỉ tích lũy.`}${waiting.length ? `<br>${name(waiting[0])} còn môn chưa có điểm. QLHT tạm tính các môn đó là 0 nên ghi ${n(waiting[0].gpa)}, ứng dụng chỉ tính môn đã có điểm.` : ''}</span></div>`;
}

/** Dán bảng hoặc chọn tệp, xem trước từng dòng rồi mới ghi. */
export function openImport({ semesters, profile, courses, onSaved }) {
    let rule = ruleForCohort(profile?.cohort);
    const terms = termChoices(semesters, profile);
    openModal({
        title: 'Nhập bảng điểm từ Excel hoặc QLHT', wide: true,
        html: `<div class="stack"><p class="small muted" style="margin:0;">Trên trang xem điểm của QLHT, bôi đen cả bảng, chép rồi dán vào đây. Có tệp Excel thì chọn tệp. Mọi thứ được đọc ngay trên máy bạn.</p>
            <textarea class="textarea" id="impText" rows="6" aria-label="Bảng điểm đã chép" placeholder="Học kỳ 1 năm học 2025-2026&#10;31241001	Nhập môn lập trình	3	8,6	A"></textarea>
            <div class="row"><label class="btn btn-soft">${icon('upload')} Chọn tệp .xlsx, .csv<input type="file" id="impFile" accept=".xlsx,.csv,.txt" hidden></label></div>
            <div class="field"><label for="impTerm">Học kỳ, dùng cho dòng không ghi học kỳ</label><select class="select" id="impTerm" style="max-width:320px;">${termOptions(terms, semesters.find((s) => s.isCurrent)?.semesterId)}</select></div>
            <div id="impOut"></div></div>`,
        onMount: (root) => {
            const $ = (s) => root.querySelector(s);
            let rows = [];
            let plan = [];
            let cohort = profile?.cohort;
            const draw = () => {
                const out = $('#impOut');
                if (!rows.length) { out.innerHTML = ''; return; }
                const fallback = terms.find((t) => t.semesterId === $('#impTerm').value);
                let table = readTranscript(rows, { rule, fallback });
                // Kỳ có điểm học kỳ bằng điểm tích lũy là kỳ đầu tiên, nên năm học đó là năm vào trường.
                const start = table.printed[0];
                cohort = !profile?.major && !profile?.studentId && table.printed.length > 1 && start.gpa && start.gpa === start.cpa && start.semesterId.endsWith('hk1') ? `K${start.semesterId.slice(0, 4)}` : profile?.cohort;
                rule = ruleForCohort(cohort);
                table = readTranscript(rows, { rule, fallback });
                const { courses: read, skipped, guessedTerm, printed } = table;
                plan = mergeTranscript(read, courses);
                if (!plan.length) { out.innerHTML = '<div class="error-strip">Chưa nhận ra môn nào. Mỗi dòng cần có tên học phần, số tín chỉ và điểm. Thử chép cả dòng tiêu đề của bảng.</div>'; return; }
                const changed = plan.filter((p) => p.action !== 'same').length;
                out.innerHTML = `${portalCheck(plan, courses, printed, { ...profile, cohort })}${cohort && cohort !== profile?.cohort ? `<p class="small" style="margin:0 0 10px;">Bảng bắt đầu từ năm ${esc(cohort.slice(1))} nên ứng dụng sẽ đặt khóa của bạn là <b>${esc(cohort)}</b>.</p>` : ''}${guessedTerm ? `<div class="warn-strip" style="margin-bottom:10px;">${guessedTerm} môn không ghi học kỳ, đang xếp vào ${esc(semesterFullLabel(fallback))}. Đổi ở ô bên trên nếu chưa đúng.</div>` : ''}
                    ${skipped.length ? `<details class="gf-more" style="margin-bottom:10px;"><summary>${skipped.length} dòng không đọc được</summary><p class="small muted" style="margin:8px 0 0;">${skipped.slice(0, 12).map(esc).join('<br>')}</p></details>` : ''}
                    <div class="imp-list">${plan.map((p, i) => {
                        const [cls, label] = ACTIONS[p.action];
                        const c = p.course;
                        return `<label class="imp-row"><input type="checkbox" data-i="${i}" ${p.action === 'same' ? 'disabled' : 'checked'}><span class="imp-name"><b>${esc(c.courseName)}</b><small>${esc(semesterFullLabel(c))}, ${show(c.credits)} tín chỉ${c.attemptNumber > 1 ? `, học lần ${c.attemptNumber}` : ''}</small></span>
                            <span class="tabular">${p.action === 'update' && p.before.letterGrade ? `<s class="muted">${esc(p.before.letterGrade)}</s> ` : ''}${show(c.score10)} <b>${esc(c.letterGrade || (c.passOnly ? 'chưa có' : 'đang học'))}</b></span><span class="badge ${cls}">${label}</span></label>`;
                    }).join('')}</div>
                    <button class="btn btn-primary" id="impSave" style="margin-top:12px;" ${changed ? '' : 'disabled'}>${changed ? `Ghi ${changed} môn vào bảng điểm` : 'Bảng điểm đã có đủ các môn này'}</button>`;
                const save = $('#impSave');
                const picked = () => plan.filter((_, i) => { const el = out.querySelector(`[data-i="${i}"]`); return el.checked && !el.disabled; });
                out.querySelectorAll('[data-i]').forEach((el) => { el.onchange = () => { const n = picked().length; save.disabled = !n; save.textContent = `Ghi ${n} môn vào bảng điểm`; }; });
                save.onclick = async () => {
                    save.disabled = true;
                    const list = picked();
                    for (const id of new Set(list.map((p) => `${p.course.academicYear}|${p.course.semesterType}`))) await ensureSemesterExists(...id.split('|'));
                    const saved = await bulkPut('student_courses', list.map((p) => ({ ...p.course, recordId: p.course.recordId || uid('sc'), source: p.course.source || 'import' })));
                    // Thêm học kỳ cũ sau học kỳ mới thì số lần học của các lần sau phải tăng theo.
                    const order = checkGrades(await getAll('student_courses'), { rule }).find((x) => x.id === 'attempt')?.fix.put || [];
                    const touched = new Set(saved.map((c) => c.recordId));
                    const shifted = order.filter((c) => !touched.has(c.recordId)).map((c) => courses.find((x) => x.recordId === c.recordId)).filter(Boolean);
                    await bulkPut('student_courses', order);
                    const undo = { remove: saved.filter((_, i) => list[i].action === 'add').map((c) => c.recordId), put: list.filter((p) => p.action === 'update').map((p) => p.before).concat(shifted) };
                    if (cohort && cohort !== profile?.cohort) await putItem('student_profile', { ...(await getProfile()), cohort });
                    closeModal();
                    toast(`Đã ghi ${list.length} môn.`, 'success');
                    onSaved({ ...undo, n: list.length });
                };
            };
            $('#impText').oninput = () => { rows = textToRows($('#impText').value); draw(); };
            $('#impTerm').onchange = draw;
            $('#impFile').onchange = async (e) => {
                const file = e.target.files[0];
                e.target.value = '';
                if (!file) return;
                try { rows = await readTable(file); $('#impText').value = ''; draw(); } catch (err) { rows = []; $('#impOut').innerHTML = `<div class="error-strip">${esc(err.message)}</div>`; }
            };
            renderIcons(root);
        },
    });
}
