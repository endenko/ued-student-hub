/**
 * UED Calculate Semester Manager (Quản lý học kỳ & năm học)
 */
import { deleteItem, ensureSemesterExists, getAll, putItem, setCurrentSemester } from '../db.js';
import { mondayOf, vnDate } from '../hub/agenda.js';
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, semesterFullLabel, toast } from '../ui.js';

/** Ngày bắt đầu tuần 1 phải nằm trong năm học, tránh gõ nhầm năm làm sai cả số tuần lẫn thời khóa biểu. */
const outside = (iso, academicYear) => {
    const [a, b] = String(academicYear).split('-');
    return Boolean(a && b) && (iso < `${a}-07-01` || iso > `${b}-10-31`) ? `Ngày bắt đầu không thuộc năm học ${academicYear}. Kiểm tra lại năm.` : '';
};

export async function renderSemesters(container, navigate) {
    async function paint() {
        const [years, semesters, courses, classes, exams] = await Promise.all([
            getAll('academic_years'),
            getAll('semesters'),
            getAll('student_courses'),
            getAll('timetables'),
            getAll('examinations'),
        ]);
        const sortedYears = years.sort((a, b) => b.name.localeCompare(a.name));
        const grouped = new Map();
        sortedYears.forEach((y) => grouped.set(y.name, []));
        semesters.forEach((s) => {
            if (!grouped.has(s.academicYear)) grouped.set(s.academicYear, []);
            grouped.get(s.academicYear).push(s);
        });

        container.innerHTML = `
            <section class="hero-blue">
                <div class="hero-top-row">
                    <div>
                        <div class="hero-meta">Quản lý năm học, học kỳ chính, học kỳ hè &amp; ngày bắt đầu Tuần 1</div>
                        <h1 class="hero-title">Quản lý học kỳ</h1>
                    </div>
                    <button class="hero-pill-btn" id="btnNewSem">${icon('plus')} Thêm học kỳ</button>
                </div>
            </section>

            <div class="stack">
                ${Array.from(grouped.entries()).map(([yearName, list]) => {
                    const order = { '1': 1, '2': 2, he: 3, phu: 4 };
                    list.sort((a, b) => (order[a.semesterType] || 9) - (order[b.semesterType] || 9));
                    return `
                        <div class="card">
                            <div class="card-title"><span>Năm học ${esc(yearName)}</span><span class="badge badge-muted">${list.length} học kỳ</span></div>
                            <div class="grid grid-3" style="gap:12px;">
                                ${list.map((s) => {
                                    const nC = courses.filter((c) => c.semesterId === s.semesterId).length;
                                    const nT = classes.filter((c) => c.semesterId === s.semesterId).length;
                                    const nE = exams.filter((e) => e.semesterId === s.semesterId).length;
                                    return `
                                        <div style="border:${s.isCurrent ? '2px solid var(--blue)' : '1px solid var(--border)'};background:${s.isCurrent ? 'var(--blue-light)' : 'var(--card)'};border-radius:16px;padding:14px;">
                                            <div class="row-between">
                                                <strong style="font-size:15px;">${esc(s.semesterName)}</strong>
                                                ${s.isCurrent ? `<span class="badge badge-yellow">Hiện tại</span>` : ''}
                                            </div>
                                            <div class="xs muted tabular" style="margin:6px 0;">Tuần 1: ${s.weekStartDate ? esc(s.weekStartDate.split('-').reverse().join('/')) : 'chưa đặt'} · ${s.totalWeeks || 16} tuần</div>
                                            <div class="row xs muted" style="gap:8px;margin-bottom:10px;">
                                                <span>${nC} môn</span> · <span>${nT} buổi TKB</span> · <span>${nE} lịch thi</span>
                                            </div>
                                            <div class="row" style="gap:6px;">
                                                ${!s.isCurrent ? `<button class="btn btn-primary btn-sm" data-setcur="${esc(s.semesterId)}">Đặt hiện tại</button>` : ''}
                                                <button class="btn btn-outline btn-sm" data-edit="${esc(s.semesterId)}">${icon('pencil')} Sửa</button>
                                                ${!s.isCurrent && nC === 0 && nT === 0 && nE === 0 ? `<button class="btn btn-danger btn-sm btn-icon" aria-label="Xóa học kỳ" data-del="${esc(s.semesterId)}">${icon('trash-2')}</button>` : ''}
                                            </div>
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
        renderIcons(container);

        container.querySelector('#btnNewSem').onclick = () => {
            openModal({
                title: 'Thêm học kỳ mới',
                html: `
                    <form id="semForm" class="stack">
                        <div class="form-grid">
                            <div class="field"><label>Năm học (vd: 2024-2025)</label><input class="input tabular" id="sfYear" required value="${esc(semesters.find(s => s.isCurrent)?.academicYear || sortedYears[0]?.name || '')}" pattern="\\d{4}-\\d{4}" /></div>
                            <div class="field"><label>Học kỳ</label>
                                <select class="select" id="sfType">
                                    <option value="1">Học kỳ 1</option>
                                    <option value="2">Học kỳ 2</option>
                                    <option value="he">Học kỳ hè</option>
                                    <option value="phu">Học kỳ phụ</option>
                                </select>
                            </div>
                            <div class="field"><label>Ngày bắt đầu Tuần 1</label><input class="input tabular" type="date" id="sfStart" /></div>
                            <div class="field"><label>Tổng số tuần</label><input class="input tabular" type="number" min="4" max="24" id="sfWeeks" value="16" /></div>
                        </div>
                        <div class="row" style="justify-content:flex-end;">
                            <button type="button" class="btn btn-outline" data-modal-close>Hủy</button>
                            <button type="submit" class="btn btn-primary">${icon('plus')} Tạo học kỳ</button>
                        </div>
                    </form>
                `,
                onMount: (root) => {
                    root.querySelector('#semForm').onsubmit = async (ev) => {
                        ev.preventDefault();
                        const year = root.querySelector('#sfYear').value.trim();
                        const type = root.querySelector('#sfType').value;
                        const [start, end] = year.split('-').map(Number);
                        if (end !== start + 1) return toast('Năm kết thúc phải liền sau năm bắt đầu.', 'warning');
                        if (semesters.some(s => s.academicYear === year && String(s.semesterType) === type)) {
                            return toast('Học kỳ đã tồn tại. Chọn Sửa để cập nhật ngày và số tuần.', 'warning');
                        }
                        const stDate = root.querySelector('#sfStart').value;
                        const wrong = stDate && outside(stDate, year);
                        if (wrong) return toast(wrong, 'warning');
                        const sem = await ensureSemesterExists(year, type);
                        if (stDate) sem.weekStartDate = mondayOf(stDate);
                        sem.totalWeeks = Number(root.querySelector('#sfWeeks').value) || 16;
                        await putItem('semesters', sem);
                        closeModal();
                        toast(`Đã thêm ${semesterFullLabel(sem)}`, 'success');
                        paint();
                    };
                },
            });
        };

        container.querySelectorAll('[data-setcur]').forEach((btn) => {
            btn.onclick = async () => {
                await setCurrentSemester(btn.dataset.setcur);
                toast('Đã chuyển học kỳ hiện tại', 'success');
                paint();
            };
        });
        container.querySelectorAll('[data-edit]').forEach((btn) => {
            btn.onclick = () => {
                const s = semesters.find((x) => x.semesterId === btn.dataset.edit);
                if (!s) return;
                openModal({
                    title: `Sửa ${semesterFullLabel(s)}`,
                    html: `
                        <form id="semEdit" class="stack">
                            <div class="field"><label>Ngày bắt đầu Tuần 1 (Thứ Hai)</label><input class="input tabular" type="date" id="seDate" value="${esc(s.weekStartDate || '')}" /></div>
                            <div class="field"><label>Số tuần trong học kỳ</label><input class="input tabular" type="number" min="4" max="24" id="seWeeks" value="${esc(s.totalWeeks || 16)}" /></div>
                            <div class="row" style="justify-content:flex-end;">
                                <button type="button" class="btn btn-outline" data-modal-close>Hủy</button>
                                <button type="submit" class="btn btn-primary">${icon('save')} Lưu</button>
                            </div>
                        </form>
                    `,
                    onMount: (root) => {
                        root.querySelector('#semEdit').onsubmit = async (ev) => {
                            ev.preventDefault();
                            const picked = root.querySelector('#seDate').value;
                            if (!picked) return toast('Chọn ngày bắt đầu tuần 1.', 'warning');
                            const wrong = outside(picked, s.academicYear);
                            if (wrong) return toast(wrong, 'warning');
                            s.weekStartDate = mondayOf(picked);
                            s.totalWeeks = Number(root.querySelector('#seWeeks').value) || 16;
                            await putItem('semesters', s);
                            closeModal();
                            toast(s.weekStartDate === picked ? 'Đã cập nhật học kỳ' : `Đã lưu. Tuần 1 tính từ ${vnDate(s.weekStartDate)}.`, 'success');
                            paint();
                        };
                    },
                });
            };
        });
        container.querySelectorAll('[data-del]').forEach((btn) => {
            btn.onclick = async () => {
                const ok = await confirmDialog('Xóa học kỳ', 'Xóa học kỳ trống này?', 'Xóa', true);
                if (!ok) return;
                await deleteItem('semesters', btn.dataset.del);
                toast('Đã xóa học kỳ', 'success');
                paint();
            };
        });
    }
    await paint();
}
