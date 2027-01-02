/**
 * UED Calculate Searchable UED Course Catalog (Danh mục học phần)
 * Accent-insensitive + RapidFuzz search across all UED faculties via /api/academic/courses.
 */
import { attemptOf, courseKeys, isConditionCourse } from '../calc-engine.js';
import { getAll, getCurrentSemester, putItem, uid } from '../db.js';
import { closeModal, esc, icon, openModal, renderIcons, semesterFullLabel, toast } from '../ui.js';

export async function renderCatalog(container) {
    const semesters = await getAll('semesters');
    const curSem = await getCurrentSemester();
    let requestId = 0;
    const state = { offset: 0, q: '', khoa: '', courses: [], faculties: [], total: 0, loading: false, offline: false };

    async function search(offset=0) {
        const current = ++requestId;
        state.offset = offset;
        state.courses = [];
        state.total = 0;
        state.loading = true;
        paint();
        try {
            const params = new URLSearchParams({ limit: '40', offset: String(offset) });
            if (state.q.trim()) params.set('q', state.q.trim());
            if (state.khoa) params.set('khoa', state.khoa);
            const res = await fetch(`/api/academic/courses?${params.toString()}`);
            if (!res.ok) throw new Error('offline');
            const json = await res.json();
            if (current !== requestId || !container.querySelector("#catQ")) return;
            state.courses = json.courses || [];
            state.faculties = json.faculties || state.faculties;
            state.total = json.total || 0;
            state.offline = false;
        } catch (_e) {
            if (current !== requestId || !container.querySelector("#catQ")) return;
            state.offline = true;
        }
        state.loading = false;
        paint();
    }

    function addCourseModal(course) {
        openModal({
            title: `Thêm: ${course.ten_mon}`,
            html: `
                <form id="catAddForm" class="stack">
                    <div class="field"><label>Học kỳ</label>
                        <select class="select" id="caSem">${semesters.map((s) => `<option value="${esc(s.semesterId)}" ${s.semesterId === curSem?.semesterId ? 'selected' : ''}>${esc(semesterFullLabel(s))}</option>`).join('')}</select>
                    </div>
                    <div class="field"><label>Trạng thái học phần</label>
                        <select class="select" id="caStatus">
                            <option value="in_progress">Đang học</option>
                            <option value="completed">Đã hoàn thành (nhập điểm sau)</option>
                            <option value="failed">Chưa đạt / Học lại</option>
                        </select>
                    </div>
                    <div class="field"><label>Ghi chú cá nhân</label><input class="input" id="caNote" placeholder="Tài liệu, giảng viên gợi ý..." /></div>
                    <div class="row" style="justify-content:flex-end;">
                        <button type="button" class="btn btn-outline" data-modal-close>Hủy</button>
                        <button type="submit" class="btn btn-primary">${icon('plus')} Thêm vào bảng điểm</button>
                    </div>
                </form>
            `,
            onMount: (root) => {
                root.querySelector('#catAddForm').onsubmit = async (ev) => {
                    ev.preventDefault();
                    const sem = semesters.find((s) => s.semesterId === root.querySelector('#caSem').value) || curSem;
                    const fresh = {
                        recordId: uid('sc'),
                        semesterId: sem.semesterId,
                        academicYear: sem.academicYear,
                        semesterType: sem.semesterType,
                        courseCode: course.ma_hp || '',
                        courseName: course.ten_mon,
                        credits: Number(course.tin_chi ?? 3),
                        score10: null,
                        letterGrade: '',
                        gradePoint: null,
                        courseStatus: root.querySelector('#caStatus').value,
                        passOnly: isConditionCourse(course.ten_mon),
                        notes: root.querySelector('#caNote').value.trim(),
                        source: 'catalog',
                    };
                    const courses = await getAll('student_courses');
                    const key = courseKeys([...courses, fresh]);
                    if (courses.some((c) => c.semesterId === sem.semesterId && key(c) === key(fresh))) {
                        toast(`"${course.ten_mon}" đã có trong ${semesterFullLabel(sem)}.`, 'warning');
                        return;
                    }
                    const lan = attemptOf(fresh, courses);
                    await putItem('student_courses', { ...fresh, attemptNumber: lan });
                    closeModal();
                    toast(`Đã thêm "${course.ten_mon}" vào ${semesterFullLabel(sem)}${lan > 1 ? `, tính là học lần ${lan}` : ''}.`, 'success');
                };
            },
        });
    }

    function details(course) {
        return (course.programs||[]).map(program=>{
            const rows = (course.details||[]).filter(d=>d.program===program);
            return `<p><b>${esc(program)}</b>${rows.map(d=>{
                const kind = {bat_buoc:'Bắt buộc',tu_chon:'Tự chọn'}[d.kind] || d.kind || '';
                const source = /^https:\/\/(?:[\w-]+\.)*ued\.udn\.vn\//i.test(d.source) ?
                    `<a href="${esc(d.source)}" target="_blank" rel="noopener">CTĐT gốc ↗</a>` : '';
                return `<br>Khóa ${esc(d.cohort||'—')} · HK ${esc(d.term||'—')} · ${esc(d.credits??'—')} TC · ${esc(kind)} ${esc(d.group||'')} ${source}`;
            }).join('')||'<br>Chưa có kế hoạch chi tiết theo kỳ.'}</p>`;
        }).join('') || 'Chưa có dữ liệu';
    }

    function paint() {
        container.innerHTML = `
            <section class="hero-blue">
                <div class="hero-meta">Tìm kiếm không dấu &amp; khớp mờ toàn bộ chương trình đào tạo UED</div>
                <h1 class="hero-title">Danh mục học phần</h1>
            </section>

            <div class="card" style="margin-bottom:16px;">
                <form id="catSearchForm" class="form-grid" style="align-items:end;">
                    <div class="field">
                        <label>Từ khóa (mã HP hoặc tên môn không dấu)</label>
                        <input class="input" id="catQ" value="${esc(state.q)}" placeholder="vd: giai tich, cau truc du lieu, 31241014..." />
                    </div>
                    <div class="field">
                        <label>Khoa</label>
                        <div class="row" style="flex-wrap:nowrap;">
                            <select class="select" id="catKhoa">
                                <option value="">Tất cả các khoa</option>
                                ${state.faculties.map((f) => `<option value="${esc(f)}" ${state.khoa === f ? 'selected' : ''}>${esc(f)}</option>`).join('')}
                            </select>
                            <button class="btn btn-primary" type="submit">${icon('search')} Tìm</button>
                        </div>
                    </div>
                </form>
                ${state.offline ? `<div class="warn-strip" style="margin-top:10px;">${icon('wifi-off')} Đang ngoại tuyến — không thể tra cứu danh mục trên máy chủ.</div>` : ''}
            </div>

            <div class="card">
                <div class="card-title"><span>Kết quả (${state.total} học phần)</span>
                    ${state.total ? `<div class="row"><button class="btn btn-outline btn-sm" id="prevPage" ${!state.offset?'disabled':''}>← Trước</button>
                    ${state.offset+1}–${state.offset+state.courses.length}
                    <button class="btn btn-soft btn-sm" id="nextPage" ${state.offset+40>=state.total?'disabled':''}>Sau →</button></div>`:''}</div>
                ${state.loading ? `<div class="empty-state"><p>Đang tìm kiếm...</p></div>` : (state.courses.length ? `
                    <div class="table-wrap">
                        <table class="data-table">
                            <thead><tr><th>Mã HP</th><th>Tên học phần</th><th>TC</th><th>Khoa</th><th></th></tr></thead>
                            <tbody>
                                ${state.courses.map((c, i) => `
                                    <tr>
                                        <td class="tabular xs fw-600">${esc(c.ma_hp || '—')}</td>
                                        <td class="fw-700">${esc(c.ten_mon)}
                                        <details class="small muted"><summary>Chương trình đào tạo (${c.programs?.length||0})</summary>
                                        ${details(c)}</details></td>
                                        <td class="tabular">${c.tin_chi ?? '—'}</td>
                                        <td class="small muted">${esc(c.khoa || '')}</td>
                                        <td><button class="btn btn-soft btn-sm" data-add-cat="${i}">${icon('plus')} Thêm</button></td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                ` : `<div class="empty-state"><p>Không tìm thấy học phần phù hợp.</p></div>`)}
            </div>
        `;
        renderIcons(container);

        if (state.total) {
            container.querySelector('#prevPage').onclick = () => search(state.offset-40);
            container.querySelector('#nextPage').onclick = () => search(state.offset+40);
        }
        container.querySelector('#catSearchForm').onsubmit = (e) => {
            e.preventDefault();
            state.q = container.querySelector('#catQ').value;
            state.khoa = container.querySelector('#catKhoa').value;
            search();
        };
        container.querySelector('#catKhoa').onchange = (e) => {
            state.khoa = e.target.value;
            state.q = container.querySelector('#catQ').value;
            search();
        };
        container.querySelectorAll('[data-add-cat]').forEach((btn) => {
            btn.onclick = () => addCourseModal(state.courses[Number(btn.dataset.addCat)]);
        });
    }

    await search();
}
