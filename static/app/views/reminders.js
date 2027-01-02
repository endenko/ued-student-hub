/**
 * UED Calculate Academic Reminder & Deadline Manager (Nhắc nhở học tập)
 */
import { toMinutes } from '../calc-engine.js';
import { clock } from '../hub/free-slots.js';
import { doneText, finishTask, readSteps, repeatPicker, REPEATS, stepCount, stepList } from '../hub/tasks.js';
import { deleteItem, getAll, putItem, uid } from '../db.js';
import { addDays, localIso, vnDate } from '../hub/agenda.js';
import { closeModal, confirmDialog, esc, formatCountdown, icon, openModal, renderIcons, toast } from '../ui.js';

const CATEGORIES = [
    ['assignment', 'Bài tập'],
    ['group_project', 'Đồ án / Tiểu luận nhóm'],
    ['presentation', 'Thuyết trình'],
    ['midterm', 'Thi giữa kỳ'],
    ['final', 'Thi cuối kỳ'],
    ['registration', 'Đăng ký học phần'],
    ['tuition', 'Đóng học phí'],
    ['review', 'Buổi ôn thi'],
    ['personal', 'Việc cá nhân'],
];

export async function renderReminders(container, navigate, params = {}) {
    const state = { filter: 'active', category: 'all' };

    function openForm(existing = null) {
        const item = existing || {
            title: '',
            description: '',
            subject: '',
            category: 'assignment',
            dueDate: `${localIso(addDays(new Date(), 2))}T23:59`,
            priority: 'medium',
            isCompleted: false,
            notificationSettings: { leads: ['1d', '3h'] },
        };
        openModal({
            title: existing ? 'Chỉnh sửa nhắc nhở' : 'Thêm nhắc nhở mới',
            html: `
                <form id="remForm" class="stack">
                    <div class="field"><label>Tiêu đề *</label><input class="input" id="rfTitle" required value="${esc(item.title)}" placeholder="vd: Nộp bài tập lớn CSDL..." /></div>
                    <div class="form-grid">
                        <div class="field"><label>Loại việc</label>
                            <select class="select" id="rfCat">${CATEGORIES.map(([v, l]) => `<option value="${v}" ${item.category === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
                        </div>
                        <div class="field"><label>Mức độ ưu tiên</label>
                            <select class="select" id="rfPrio">
                                <option value="high" ${item.priority === 'high' ? 'selected' : ''}>Cao</option>
                                <option value="medium" ${item.priority === 'medium' ? 'selected' : ''}>Trung bình</option>
                                <option value="low" ${item.priority === 'low' ? 'selected' : ''}>Thấp</option>
                            </select>
                        </div>
                        <div class="field"><label>Hạn chót</label><input class="input tabular" type="datetime-local" id="rfDue" value="${esc((item.dueDate || '').slice(0, 16))}" /></div>
                        <div class="field"><label>Học phần liên quan</label><input class="input" id="rfSub" value="${esc(item.subject || '')}" /></div>
                    </div>
                    <div class="field"><label>Lặp lại</label>${repeatPicker(item.repeat, 'id="rfRepeat"')}</div>
                    <div class="field"><label>Việc nhỏ bên trong, mỗi dòng một việc</label><textarea class="textarea" id="rfSteps" rows="3" maxlength="2500" placeholder="Tìm tài liệu&#10;Viết dàn ý&#10;Làm slide">${esc((item.steps || []).map((s) => s.t).join('\n'))}</textarea></div>
                    <div class="field"><label>Mô tả / ghi chú</label><textarea class="textarea" id="rfDesc" rows="2">${esc(item.description || '')}</textarea></div>
                    <div class="row-between">
                        ${existing ? `<button type="button" class="btn btn-danger btn-sm" id="btnDelRm">${icon('trash-2')} Xóa</button>` : '<span></span>'}
                        <div class="row">
                            <button type="button" class="btn btn-outline" data-modal-close>Hủy</button>
                            <button type="submit" class="btn btn-primary">${icon('save')} Lưu</button>
                        </div>
                    </div>
                </form>
            `,
            onMount: (root) => {
                const del = root.querySelector('#btnDelRm');
                if (del) {
                    del.onclick = async () => {
                        if (!(await confirmDialog('Xóa nhắc nhở', `Xóa "${item.title}"?`, 'Xóa', true))) return;
                        await deleteItem('reminders', item.reminderId);
                        closeModal();
                        toast('Đã xóa nhắc nhở', 'success');
                        paint();
                    };
                }
                root.querySelector('#remForm').onsubmit = async (ev) => {
                    ev.preventDefault();
                    // Việc có giờ kết thúc (buổi ôn, họp nhóm): đổi giờ bắt đầu thì giữ nguyên độ dài.
                    const due = root.querySelector('#rfDue').value;
                    const repeat = root.querySelector('#rfRepeat').value;
                    if (repeat && !due) return toast('Việc lặp lại cần có hạn chót của lần đầu.', 'warning');
                    const len = item.endTime && due.length >= 16 ? toMinutes(item.endTime) - toMinutes(item.dueDate.slice(11, 16)) : 0;
                    await putItem('reminders', {
                        ...item,
                        ...(due.length < 16 ? { endTime: '' } : {}),
                        ...(len > 0 ? { endTime: clock(Math.min(1439, toMinutes(due.slice(11, 16)) + len)) } : {}),
                        reminderId: existing ? existing.reminderId : uid('rm'),
                        title: root.querySelector('#rfTitle').value.trim(),
                        category: root.querySelector('#rfCat').value,
                        priority: root.querySelector('#rfPrio').value,
                        repeat, repeatDay: repeat === 'month' ? Number(due.slice(8, 10)) : 0,
                        steps: readSteps(root.querySelector('#rfSteps').value, item.steps),
                        dueDate: due,
                        subject: root.querySelector('#rfSub').value.trim(),
                        description: root.querySelector('#rfDesc').value.trim(),
                    });
                    closeModal();
                    toast('Đã lưu nhắc nhở!', 'success');
                    paint();
                };
            },
        });
    }

    async function paint() {
        const all = await getAll('reminders');
        const list = all
            .filter((r) => state.filter === 'all' ? true : (state.filter === 'done' ? r.isCompleted : !r.isCompleted))
            .filter((r) => state.category === 'all' || r.category === state.category)
            .sort((a, b) => String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')));
        const catMap = Object.fromEntries(CATEGORIES);

        container.innerHTML = `
            <section class="hero-blue">
                <div class="hero-top-row">
                    <div>
                        <div class="hero-meta">Bài tập, đồ án, thuyết trình, đăng ký tín chỉ &amp; học phí</div>
                        <h1 class="hero-title">Nhắc nhở học tập</h1>
                    </div>
                    <div class="row"><button class="btn btn-yellow" id="btnQuick">${icon('zap')} Ghi nhanh</button><button class="hero-pill-btn" id="btnAddRm">${icon('plus')} Thêm nhắc nhở</button></div>
                </div>
            </section>

            <div class="row-between" style="margin-bottom:14px;">
                <div class="segmented">
                    <button class="seg-btn ${state.filter === 'active' ? 'active' : ''}" data-flt="active">Chưa xong (${all.filter((x) => !x.isCompleted).length})</button>
                    <button class="seg-btn ${state.filter === 'done' ? 'active' : ''}" data-flt="done">Đã xong (${all.filter((x) => x.isCompleted).length})</button>
                    <button class="seg-btn ${state.filter === 'all' ? 'active' : ''}" data-flt="all">Tất cả</button>
                </div>
                <select class="select" id="rmCatSel" aria-label="Loại nhắc việc" style="width:auto;min-width:160px;">
                    <option value="all">Tất cả loại việc</option>
                    ${CATEGORIES.map(([v, l]) => `<option value="${v}" ${state.category === v ? 'selected' : ''}>${l}</option>`).join('')}
                </select>
            </div>

            ${list.length ? `
                <div class="stack">
                    ${list.map((r) => {
                        const [d, t] = String(r.dueDate || '').split('T');
                        const cd = r.dueDate ? formatCountdown(d, (t || '').slice(0, 5)) : { label: '—', urgency: 'muted' };
                        return `
                            <div class="exam-card" style="opacity:${r.isCompleted ? '0.62' : '1'};">
                                <button class="btn btn-outline btn-icon btn-sm" data-tog="${esc(r.reminderId)}" title="Đánh dấu hoàn thành">${icon(r.isCompleted ? 'check-square' : 'square')}</button>
                                <div style="flex:1;min-width:0;cursor:pointer;" data-edit-rm="${esc(r.reminderId)}">
                                    <div class="row" style="gap:6px;margin-bottom:2px;">
                                        <span class="badge badge-blue">${esc(catMap[r.category] || 'Khác')}</span>
                                        <span class="badge ${r.priority === 'high' ? 'badge-red' : (r.priority === 'low' ? 'badge-muted' : 'badge-orange')}">${r.priority === 'high' ? 'Ưu tiên cao' : (r.priority === 'low' ? 'Thấp' : 'Trung bình')}</span>
                                    </div>
                                    <div class="fw-800" style="text-decoration:${r.isCompleted ? 'line-through' : 'none'};">${esc(r.title)}</div>
                                    <div class="xs muted tabular">${[r.dueDate && `Hạn ${vnDate(r.dueDate)}${r.dueDate.slice(11, 16) ? ` lúc ${r.dueDate.slice(11, 16)}` : ''}`, r.subject, r.repeat && REPEATS[r.repeat], stepCount(r), r.description].filter(Boolean).map(esc).join('. ')}</div>
                                </div>
                                ${!r.isCompleted && r.dueDate ? `<div class="exam-badge-box ${cd.urgency}" style="min-width:52px;padding:6px;"><strong style="font-size:15px;">${esc(cd.label)}</strong><span>${esc(cd.unit || '')}</span></div>` : ''}
                                ${r.isCompleted ? '' : stepList(r)}
                            </div>
                        `;
                    }).join('')}
                </div>
            ` : `
                <div class="card empty-state">
                    <div class="empty-icon">${icon('bell')}</div>
                    <h4>Không có nhắc nhở nào</h4>
                    <p>Thêm hạn bài tập, đồ án nhóm, lịch đóng học phí để không bỏ lỡ deadline quan trọng.</p>
                    <button class="btn btn-primary" id="empAddRm">${icon('plus')} Thêm nhắc nhở</button>
                </div>
            `}
        `;
        renderIcons(container);

        container.querySelector('#btnQuick').onclick = () => navigate('quick');
        container.querySelectorAll('[data-step]').forEach((el) => {
            el.onchange = async () => {
                const [id, i] = el.dataset.step.split('|');
                const rm = all.find((x) => x.reminderId === id);
                rm.steps = rm.steps.map((s, n) => (n === Number(i) ? { ...s, done: el.checked } : s));
                await putItem('reminders', rm);
                if (rm.steps.every((s) => s.done)) toast('Xong hết việc nhỏ. Đánh dấu cả việc này là xong nhé.', 'success');
                paint();
            };
        });
        container.querySelector('#btnAddRm').onclick = () => openForm(null);
        const emp = container.querySelector('#empAddRm');
        if (emp) emp.onclick = () => openForm(null);
        container.querySelectorAll('[data-flt]').forEach((b) => { b.onclick = () => { state.filter = b.dataset.flt; paint(); }; });
        container.querySelector('#rmCatSel').onchange = (e) => { state.category = e.target.value; paint(); };
        container.querySelectorAll('[data-tog]').forEach((btn) => {
            btn.onclick = async () => {
                const rm = all.find((x) => x.reminderId === btn.dataset.tog);
                if (!rm) return;
                if (rm.isCompleted) await putItem('reminders', { ...rm, isCompleted: false });
                else toast(doneText(rm, await finishTask(rm)), 'success');
                paint();
            };
        });
        container.querySelectorAll('[data-edit-rm]').forEach((el) => {
            el.onclick = () => openForm(all.find((x) => x.reminderId === el.dataset.editRm));
        });
    }

    await paint();
    if (params.add === 'reminder') openForm(null);
    if (params.open) {
        const item = (await getAll('reminders')).find((x) => x.reminderId === params.open);
        if (item) openForm(item);
    }
}
