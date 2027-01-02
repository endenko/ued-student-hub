/** Giờ bận hằng tuần ngoài giờ học: làm thêm, câu lạc bộ, đón em. */
import { getById, putItem } from '../db.js';
import { toMinutes, weekdayLabel } from '../calc-engine.js';
import { closeModal, esc, icon, openModal, renderIcons, toast } from '../ui.js';

export async function busyEditor(done) {
    const items = (await getById('app_settings', 'busy'))?.items || [];
    const save = async () => { await putItem('app_settings', { settingId: 'busy', items: items.sort((a, b) => a.day - b.day || a.from.localeCompare(b.from)) }); };
    const list = () => items.map((b, i) => `<div class="rv-row"><span class="tabular">${weekdayLabel(Number(b.day))}, ${esc(b.from)} đến ${esc(b.to)}</span><strong>${esc(b.label || 'Bận')}</strong><button type="button" class="btn btn-outline btn-icon btn-sm" data-del="${i}" aria-label="Xóa">${icon('trash-2')}</button></div>`).join('') || '<p class="small muted" style="margin:0;">Chưa có giờ bận nào. Giờ học đã được tính sẵn từ thời khóa biểu.</p>';
    const modal = openModal({
        title: 'Giờ bận riêng mỗi tuần',
        html: `<div id="bzList" class="stack" style="gap:8px;margin-bottom:14px;"></div>
            <form id="bzForm" class="stack"><div class="form-grid"><div class="field"><label>Việc</label><input class="input" name="label" maxlength="40" placeholder="Làm thêm"></div>
            <div class="field"><label>Thứ</label><select class="select" name="day">${[2, 3, 4, 5, 6, 7, 8].map((d) => `<option value="${d}">${weekdayLabel(d)}</option>`).join('')}</select></div>
            <div class="field"><label>Từ</label><input class="input tabular" type="time" name="from" required value="18:00"></div><div class="field"><label>Đến</label><input class="input tabular" type="time" name="to" required value="21:00"></div></div>
            <div class="row"><button class="btn btn-soft">${icon('plus')} Thêm</button><button type="button" class="btn btn-primary" id="bzDone">Xong</button></div></form>`,
        onMount(root) {
            const draw = () => {
                const box = root.querySelector('#bzList');
                box.innerHTML = list();
                renderIcons(box);
                box.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { items.splice(Number(b.dataset.del), 1); await save(); draw(); }; });
            };
            draw();
            root.querySelector('#bzForm').onsubmit = async (e) => {
                e.preventDefault();
                const f = Object.fromEntries(new FormData(e.target));
                if (toMinutes(f.to) <= toMinutes(f.from)) return toast('Giờ kết thúc phải sau giờ bắt đầu.', 'warning');
                items.push({ day: Number(f.day), from: f.from, to: f.to, label: f.label.trim() });
                await save();
                draw();
            };
            root.querySelector('#bzDone').onclick = closeModal;
        },
    });
    modal.addEventListener('modalclose', () => done?.());
}
