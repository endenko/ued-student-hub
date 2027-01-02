/** Ngày nghỉ lễ và báo nghỉ, dời, đổi phòng từng buổi. Ứng dụng chỉ hỏi, không tự bỏ buổi học. */
import { putItem } from '../db.js';
import { toMinutes } from '../calc-engine.js';
import { esc, icon, openModal, closeModal, toast } from '../ui.js';
import { addDays, allMeetings, classesOn, dayOff, fromIso, localIso, skippedOn, vnDate } from './agenda.js';
import { HOLIDAYS } from './holidays.js';

const ASK_AHEAD = 21; // hỏi trước 3 tuần, sớm hơn thì Trường thường chưa có thông báo
const dm = (iso) => `${Number(iso.slice(8))}/${Number(iso.slice(5, 7))}`;
export const rangeText = (x) => (x.to && x.to !== x.from ? `${dm(x.from)} đến ${dm(x.to)}` : dm(x.from));

/** Buổi học theo lịch gốc trong khoảng ngày, chưa trừ ngày nghỉ. */
function meetingsIn(from, to, classes, sem) {
    const out = [];
    for (let d = fromIso(from); d && localIso(d) <= to; d = addDays(d, 1)) out.push(...classesOn(d, classes, { ...sem, daysOff: [] }));
    return out;
}

/** Ngày lễ sắp tới có buổi học mà sinh viên chưa trả lời: { from, to, label, count } hoặc null. */
export function holidayToAsk(classes, sem, now = new Date()) {
    if (!sem?.weekStartDate) return null;
    const today = localIso(now);
    const limit = localIso(addDays(now, ASK_AHEAD));
    for (const h of HOLIDAYS) {
        if (h.to < today || h.from > limit || (sem.holidaysAsked || []).includes(h.from)) continue;
        if ((sem.daysOff || []).some((x) => x.from <= h.from && (x.to || x.from) >= h.to)) continue;
        const count = meetingsIn(h.from, h.to, classes, sem).length;
        if (count) return { ...h, count };
    }
    return null;
}

export function holidayCard(ask) {
    if (!ask) return '';
    return `<section class="card holiday-card" id="holidayCard">
        <span class="quick-icon orange">${icon('calendar-off')}</span>
        <div class="holiday-text"><strong>${esc(ask.label)}, ${rangeText(ask)}: bạn có được nghỉ học không?</strong>
            <span class="small muted">Có ${ask.count} buổi học rơi vào ngày này. Xem thông báo của Trường rồi chọn.</span>
            <div class="row"><button class="btn btn-primary btn-sm" data-hol="off">Được nghỉ</button><button class="btn btn-soft btn-sm" data-hol="edit">Nghỉ ngày khác</button><button class="btn btn-outline btn-sm" data-hol="study">Vẫn học</button></div></div>
    </section>`;
}

export function bindHolidayCard(root, ask, classes, sem, done) {
    root.querySelectorAll('[data-hol]').forEach((b) => {
        b.onclick = async () => {
            if (b.dataset.hol === 'edit') return openDaysOff(classes, sem, done, ask);
            const off = b.dataset.hol === 'off';
            sem.holidaysAsked = [...new Set([...(sem.holidaysAsked || []), ask.from])];
            if (off) sem.daysOff = [...(sem.daysOff || []), { from: ask.from, to: ask.to, label: ask.label }];
            await putItem('semesters', sem);
            toast(off ? `Đã cho nghỉ ${ask.count} buổi. Bấm Ngày nghỉ trong Lịch học để đổi lại.` : 'Vẫn giữ các buổi học.', 'success');
            return done();
        };
    });
}

/** Danh sách kỳ nghỉ của học kỳ, thêm và bỏ. */
export function openDaysOff(classes, sem, done, preset = null) {
    const list = [...(sem.daysOff || [])].sort((a, b) => a.from.localeCompare(b.from));
    openModal({
        title: 'Ngày nghỉ của học kỳ',
        html: `<div class="stack">
            ${list.length ? `<div class="stack" style="gap:8px;">${list.map((x, i) => `<div class="row-between change-row"><span><strong>${esc(x.label || 'Nghỉ học')}</strong><br><span class="small muted">${rangeText(x)}</span></span><button class="btn btn-outline btn-sm" data-off-del="${i}">Bỏ</button></div>`).join('')}</div>` : '<p class="small muted" style="margin:0;">Thêm kỳ nghỉ Tết, nghỉ lễ hoặc tuần cả lớp nghỉ. Buổi học trong những ngày này sẽ không còn trong lịch, nhắc nhở và số buổi còn lại.</p>'}
            <form id="offForm" class="stack">
                <div class="form-grid">
                    <div class="field"><label>Nghỉ từ</label><input class="input tabular" type="date" id="offFrom" required value="${preset?.from || ''}" /></div>
                    <div class="field"><label>Đến hết</label><input class="input tabular" type="date" id="offTo" value="${preset?.to || ''}" /></div>
                    <div class="field" style="grid-column:1/-1;"><label>Lý do</label><input class="input" id="offLabel" maxlength="60" value="${esc(preset?.label || '')}" placeholder="Nghỉ Tết, nghỉ lễ..." /></div>
                </div>
                <button class="btn btn-primary" type="submit">${icon('plus')} Thêm ngày nghỉ</button>
            </form></div>`,
        onMount: (root) => {
            root.querySelectorAll('[data-off-del]').forEach((b) => {
                b.onclick = async () => {
                    const gone = list[Number(b.dataset.offDel)];
                    sem.daysOff = (sem.daysOff || []).filter((x) => x !== gone);
                    // Đã tự tay bỏ thì đừng hỏi lại.
                    sem.holidaysAsked = [...new Set([...(sem.holidaysAsked || []), ...HOLIDAYS.filter((h) => h.from >= gone.from && h.from <= (gone.to || gone.from)).map((h) => h.from)])];
                    await putItem('semesters', sem);
                    closeModal();
                    toast('Đã bỏ ngày nghỉ, các buổi học hiện lại.', 'success');
                    done();
                };
            });
            root.querySelector('#offForm').onsubmit = async (ev) => {
                ev.preventDefault();
                const from = root.querySelector('#offFrom').value;
                const to = root.querySelector('#offTo').value || from;
                if (!from) return toast('Chọn ngày bắt đầu nghỉ.', 'warning');
                if (to < from) return toast('Ngày cuối phải sau ngày đầu.', 'warning');
                if ((fromIso(to) - fromIso(from)) / 86400000 > 60) return toast('Kỳ nghỉ dài quá 60 ngày. Kiểm tra lại năm.', 'warning');
                const lastDay = sem.weekStartDate && localIso(addDays(fromIso(sem.weekStartDate), (Number(sem.totalWeeks) || 16) * 7 - 1));
                if (lastDay && (to < sem.weekStartDate || from > lastDay)) return toast(`Ngày này nằm ngoài học kỳ (${vnDate(sem.weekStartDate)} đến ${vnDate(lastDay)}). Kiểm tra lại ngày.`, 'warning', 6000);
                const count = meetingsIn(from, to, classes, sem).length;
                sem.daysOff = [...(sem.daysOff || []), { from, to, label: root.querySelector('#offLabel').value.trim() }];
                if (preset) sem.holidaysAsked = [...new Set([...(sem.holidaysAsked || []), preset.from])];
                await putItem('semesters', sem);
                closeModal();
                toast(count ? `Đã cho nghỉ ${count} buổi học.` : 'Đã lưu. Không có buổi học nào trong những ngày này.', 'success');
                return done();
            };
        },
    });
}

/** Buổi theo lịch gốc còn đổi được: từ 2 tuần trước tới cuối kỳ, kể cả buổi trúng ngày nghỉ. */
export function changeable(cl, sem, now = new Date()) {
    const from = localIso(addDays(now, -14));
    const used = new Set((cl.changes || []).map((x) => x.date));
    return allMeetings([{ ...cl, changes: [] }], { ...sem, daysOff: [] }).filter((m) => m.date >= from && !used.has(m.date)).map((m) => ({ date: m.date, off: dayOff(m.date, sem) }));
}

const changeText = (x) => (x.kind === 'off' ? 'nghỉ' : x.toDate !== x.date ? `dời sang ${vnDate(x.toDate).toLowerCase()}${x.start ? ` lúc ${x.start}` : ''}` : [x.room && `phòng ${x.room}`, x.start && `lúc ${x.start}`].filter(Boolean).join(', '));

/** Phần "Đổi một buổi" trong bảng chi tiết buổi học. */
export function changePanel(cl, sem, pick = '') {
    const list = changeable(cl, sem);
    const chosen = list.find((x) => x.date === pick)?.date || list.find((x) => x.date >= localIso())?.date || list[0]?.date;
    const done = [...(cl.changes || [])].sort((a, b) => a.date.localeCompare(b.date));
    if (!list.length && !done.length) return '';
    return `<section class="change-box">
        <h4>Nghỉ, dời hoặc đổi phòng một buổi</h4>
        ${done.map((x) => `<div class="row-between change-row"><span class="small"><strong>${esc(vnDate(x.date))}</strong>: ${esc(changeText(x))}${x.note ? `, ${esc(x.note)}` : ''}</span><button class="btn btn-outline btn-sm" data-ch-undo="${x.date}">Hoàn lại</button></div>`).join('')}
        ${list.length ? `<div class="form-grid">
            <div class="field"><label for="chDate">Buổi</label><select class="select" id="chDate">${list.map((x) => `<option value="${x.date}" ${x.date === chosen ? 'selected' : ''}>${esc(vnDate(x.date))}${x.off ? ' (ngày nghỉ)' : ''}</option>`).join('')}</select></div>
            <div class="field"><label for="chKind">Thay đổi</label><select class="select" id="chKind"><option value="off">Nghỉ buổi này</option><option value="moved">Dời hoặc học bù</option><option value="room">Đổi phòng</option></select></div>
            <div class="field" data-when="moved" hidden><label for="chTo">Ngày học bù</label><input class="input tabular" type="date" id="chTo" /></div>
            <div class="field" data-when="moved" hidden><label for="chStart">Giờ học</label><div class="row" style="flex-wrap:nowrap;"><input class="input tabular" type="time" id="chStart" aria-label="Giờ bắt đầu" value="${esc(cl.startTime || '')}" /><input class="input tabular" type="time" id="chEnd" aria-label="Giờ kết thúc" value="${esc(cl.endTime || '')}" /></div></div>
            <div class="field" data-when="moved room" hidden><label for="chRoom">Phòng</label><input class="input" id="chRoom" value="${esc(cl.classroom || '')}" /></div>
        </div>
        <button class="btn btn-soft" id="chSave">${icon('check')} Lưu thay đổi</button>` : ''}
    </section>`;
}

/** Thay đổi sẽ lưu, hoặc câu báo lỗi. */
export function readChange({ kind, date, toDate, start, end, room }, cl) {
    if (!date) return { error: 'Chọn buổi cần đổi.' };
    if (kind === 'off') return { change: { date, kind: 'off' } };
    if (kind === 'room') return room && room !== cl.classroom ? { change: { date, kind: 'moved', toDate: date, room } } : { error: 'Nhập phòng mới.' };
    const [s, e] = [toMinutes(start), toMinutes(end)];
    if (!toDate) return { error: 'Chọn ngày học bù.' };
    if (s === null || e === null || e <= s) return { error: 'Giờ kết thúc phải sau giờ bắt đầu.' };
    if (toDate === date && start === cl.startTime && end === cl.endTime) return { error: 'Ngày và giờ chưa đổi.' };
    return { change: { date, kind: 'moved', toDate, start, end, ...(room && room !== cl.classroom ? { room } : {}) } };
}

export function bindChangePanel(root, cl, classes, sem, done) {
    const at = (id) => root.querySelector(`#${id}`);
    const save = async (changes, text, type = 'success') => {
        await putItem('timetables', { ...cl, changes });
        closeModal();
        toast(text, type);
        done();
    };
    root.querySelectorAll('[data-ch-undo]').forEach((b) => {
        b.onclick = () => save((cl.changes || []).filter((x) => x.date !== b.dataset.chUndo), 'Buổi học trở lại như lịch gốc.');
    });
    if (!at('chSave')) return;
    at('chKind').onchange = () => root.querySelectorAll('[data-when]').forEach((el) => { el.hidden = !el.dataset.when.split(' ').includes(at('chKind').value); });
    at('chSave').onclick = () => {
        const { change, error } = readChange({
            kind: at('chKind').value, date: at('chDate').value, toDate: at('chTo').value,
            start: at('chStart').value, end: at('chEnd').value, room: at('chRoom').value.trim(),
        }, cl);
        if (error) return toast(error, 'warning');
        const next = [...(cl.changes || []), change];
        const to = change.toDate && fromIso(change.toDate);
        const mine = [toMinutes(change.start || cl.startTime), toMinutes(change.end || cl.endTime)];
        const clash = to && classesOn(to, classes.filter((c) => c.timetableId !== cl.timetableId), sem).find((c) => toMinutes(c.startTime) < mine[1] && toMinutes(c.endTime) > mine[0]);
        if (clash) return save(next, `Đã lưu, nhưng trùng giờ với ${clash.courseName}.`, 'warning');
        return save(next, change.kind === 'off' ? 'Đã báo nghỉ buổi này.' : change.toDate === change.date ? 'Đã đổi buổi này.' : `Đã dời sang ${vnDate(change.toDate).toLowerCase()}.`);
    };
}

/** Dòng cho buổi nghỉ hoặc đã dời, để sinh viên biết vì sao lịch trống. */
export const skippedRows = (date, classes, sem) => skippedOn(date, classes, sem).map((c) => `<button class="ag-row ag-off" data-ag="class|${esc(c.timetableId)}|${localIso(date)}">
    <span class="ag-time tabular">${esc(c.startTime || '')}</span><span class="ag-icon">${icon('calendar-off')}</span>
    <span class="ag-main"><s>${esc(c.courseName)}</s><span class="small muted">${c.skipped.kind === 'moved' ? `Dời sang ${esc(vnDate(c.skipped.toDate).toLowerCase())} lúc ${esc(c.skipped.start)}` : `Nghỉ${c.skipped.label ? `, ${esc(c.skipped.label)}` : ''}`}</span></span></button>`).join('');
