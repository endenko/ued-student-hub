/** Tổng kết tuần: tuần này đã làm được gì, tuần tới có gì. Chỉ đọc dữ liệu trên máy. */
import { getAll, getById, getCurrentSemester } from '../db.js';
import { esc, icon, renderIcons } from '../ui.js';
import { addDays, buildAgenda, classesOn, dayTitle, fromIso, localIso } from './agenda.js';
import { vnd } from './money.js';

const NAMES = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const hours = (m) => (m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60}` : ''}`);

/** Số liệu của tuần bắt đầu từ Thứ Hai `start`. */
export function weekFacts({ start, classes, sem, logs, sessions, reminders, cards, notes, practice, expenses }) {
    const monday = fromIso(start);
    const days = Array.from({ length: 7 }, (_, i) => localIso(addDays(monday, i)));
    const inside = (iso) => iso >= days[0] && iso <= days[6];
    const local = (stamp) => (stamp ? localIso(new Date(stamp)) : '');
    const minutes = days.map((d) => sessions.filter((s) => local(s.completedAt) === d).reduce((n, s) => n + (Number(s.durationMin) || 0), 0));
    const due = reminders.filter((r) => r.dueDate && inside(r.dueDate.slice(0, 10)));
    return {
        days, minutes, total: minutes.reduce((a, b) => a + b, 0),
        classes: days.reduce((n, d) => n + classesOn(fromIso(d), classes, sem).length, 0),
        absent: logs.flatMap((l) => l.absences || []).filter((a) => inside(String(a.date || '').slice(0, 10))).reduce((n, a) => n + (Number(a.periods) || 0), 0),
        tasks: due.length, done: due.filter((r) => r.isCompleted).length,
        cards: cards.filter((c) => inside(local(c.lastReviewedAt))).length,
        notes: notes.filter((n) => n.kind === 'note' && inside(n.date)).length,
        practice: practice.filter((x) => inside(x.date)).length,
        spent: expenses.filter((x) => x.kind === 'out' && inside(x.date)).reduce((n, x) => n + x.amount, 0),
    };
}

export async function renderWeek(root, navigate, params = {}) {
    const [classes, sem, logs, sessions, reminders, exams, cards, notes, practice, expenses, budget] = await Promise.all([getAll('timetables'), getCurrentSemester(), getAll('attendance_logs'), getAll('study_sessions'), getAll('reminders'), getAll('examinations'), getAll('flashcards'), getAll('course_notes'), getAll('practice_logs'), getAll('expenses'), getById('app_settings', 'money')]);
    const now = new Date();
    const thisWeek = localIso(addDays(now, -((now.getDay() + 6) % 7)));
    const start = params.w && params.w < thisWeek ? params.w : thisWeek;
    const data = { classes, sem, logs, sessions, reminders, cards, notes, practice, expenses };
    const f = weekFacts({ ...data, start });
    const prev = weekFacts({ ...data, start: localIso(addDays(fromIso(start), -7)) });
    const diff = f.total - prev.total;
    const next = addDays(fromIso(thisWeek), 7);
    const ahead = buildAgenda({ classes, exams, reminders, sem, now: next, span: 7 }).days.flatMap((d) => d.items).filter((x) => x.kind !== 'class');
    const nextClasses = weekFacts({ ...data, start: localIso(next) }).classes;
    const top = Math.max(...f.minutes, 30);
    const short = (iso) => `${Number(iso.slice(8))}/${Number(iso.slice(5, 7))}`;
    const kpi = (label, val, sub, go, tab) => `<button class="kpi-card cr-kpi" data-go="${go}" ${tab ? `data-tab2="${tab}"` : ''}><span class="kpi-label">${label}</span><span class="kpi-val tabular">${val}</span><span class="kpi-sub">${sub}</span></button>`;
    root.innerHTML = `<section class="hero-blue"><div class="hero-top-row"><div><div class="hero-meta">${short(f.days[0])} đến ${short(f.days[6])}</div><h1 class="hero-title">${start === thisWeek ? 'Tuần này' : 'Tổng kết tuần'}</h1></div>
            <div class="row"><button class="hero-pill-btn" id="wPrev" aria-label="Tuần trước">${icon('chevron-left')}</button><button class="hero-pill-btn" id="wNext" aria-label="Tuần sau" ${start === thisWeek ? 'disabled' : ''}>${icon('chevron-right')}</button></div></div>
            <p class="small" style="margin:8px 0 0;opacity:.95;">Tự học ${hours(f.total)}${prev.total || f.total ? `, ${diff === 0 ? 'bằng' : diff > 0 ? `hơn ${hours(diff)} so với` : `kém ${hours(-diff)} so với`} tuần trước` : ''}.</p></section>
        <div class="grid grid-4 kpi-pair" style="margin-bottom:14px;">${kpi('Buổi học', f.classes, f.absent ? `Vắng ${f.absent} tiết` : 'Không vắng tiết nào', 'study', 'attendance')}${kpi('Việc đến hạn', `${f.done}/${f.tasks}`, f.tasks ? 'đã xong' : 'Không có việc nào', 'reminders')}${kpi('Thẻ nhớ đã ôn', f.cards, f.notes ? `${f.notes} ghi chú mới` : 'Chưa có ghi chú mới', 'study', 'flashcards')}${kpi('Đã chi', f.spent ? vnd(f.spent) : '0 đ', budget?.budget ? `Mức tháng ${vnd(budget.budget)}` : 'Chưa đặt mức chi', 'money')}</div>
        <div class="grid grid-2"><section class="card"><div class="card-title"><span>Giờ tự học mỗi ngày</span></div><div class="wk-bars">${f.minutes.map((m, i) => `<div class="wk-bar"><span class="tabular">${m || ''}</span><i style="height:${Math.round((m / top) * 100)}px"></i><strong>${NAMES[i]}</strong></div>`).join('')}</div><p class="small muted" style="margin:10px 0 0;">${f.total ? 'Số phút theo đồng hồ tự học.' : 'Mở Tự học và bấm giờ, phút học sẽ hiện ở đây.'}</p>${f.practice ? `<p class="small" style="margin:8px 0 0;">Đã ghi ${f.practice} buổi vào Sổ thực tập.</p>` : ''}</section>
        <section class="card stack"><div class="card-title"><span>Tuần tới, ${short(localIso(next))} đến ${short(localIso(addDays(next, 6)))}</span></div><p style="margin:0;">${nextClasses ? `${nextClasses} buổi học` : 'Không có buổi học'}${ahead.length ? ` và ${ahead.length} việc cần nhớ:` : ', chưa có lịch thi hay hạn nộp.'}</p>
            ${ahead.slice(0, 12).map((x) => `<div class="rv-row"><span class="ag-icon">${icon(x.kind === 'exam' ? 'file-clock' : 'circle-check')}</span><strong>${esc(x.title)}</strong><span class="small muted">${esc(dayTitle(x.date, now))}${x.time ? ` ${esc(x.time)}` : ''}</span></div>`).join('')}${ahead.length > 12 ? `<p class="small muted" style="margin:0;">Và ${ahead.length - 12} việc nữa.</p>` : ''}
            <div class="row"><button class="btn btn-soft btn-sm" data-go="reminders">${icon('plus')} Thêm việc</button><button class="btn btn-soft btn-sm" data-go="study" data-tab2="exam_prep">${icon('sparkles')} Xếp lịch ôn</button></div></section></div>`;
    renderIcons(root);
    const step = (n) => navigate('week', { w: localIso(addDays(fromIso(start), n)) });
    root.querySelector('#wPrev').onclick = () => step(-7);
    root.querySelector('#wNext').onclick = () => step(7);
    root.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => navigate(b.dataset.go, b.dataset.tab2 ? { tab: b.dataset.tab2 } : {}); });
}
