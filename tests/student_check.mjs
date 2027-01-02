/** Điểm, nhắc việc, kế hoạch ôn, chi tiêu, lần học. Chạy bởi tests/test_schedule_logic.py. */
import assert from 'node:assert/strict';
import { attemptOf, calculateAcademicStats } from '../static/app/calc-engine.js';
import { buildIcsText } from '../static/app/backup.js';
import { examTargets } from '../static/app/hub/exam-target.js';
import { combineParts } from '../static/app/hub/grade-insights.js';
import { monthSum, parseMoney } from '../static/app/hub/money.js';
import { planReview } from '../static/app/hub/review-plan.js';
import { formatCountdown, reminderItems } from '../static/app/ui.js';
import { localIso } from '../static/app/hub/agenda.js';

// Điểm thành phần hai chữ số và trọng số lẻ không bị làm tròn trước khi nhân
assert.equal(combineParts([{ score: 7.25, weight: 50 }, { score: 7.25, weight: 50 }]).score10, 7.3);
assert.equal(combineParts([{ score: 8.44, weight: 50 }, { score: 8.44, weight: 50 }]).letter, 'B+', '8,44 làm tròn 8,4, chưa phải A');
assert.equal(combineParts([{ score: 6.94, weight: 100 }]).letter, 'C+');
assert.equal(combineParts([{ score: 8, weight: 12.5 }, { score: 6, weight: 87.5 }]).score10, 6.3);
assert.match(combineParts([{ score: 8, weight: 12.4 }, { score: 6, weight: 87.5 }]).error, /99,9%/);
const need = (parts, w, letter) => examTargets(parts, w).rows.find((r) => r.letter === letter);
// Vét cạn: mức app báo vừa đủ, thấp hơn 0,1 thì chưa đủ
for (const [a, b, wa, wb] of [[7.25, 6.75, 20, 30], [5.05, 9.95, 12.5, 37.5], [0, 10, 10, 40]]) {
    for (const r of examTargets([{ name: 'a', score: a, weight: wa }, { name: 'b', score: b, weight: wb }], 100 - wa - wb).rows) {
        const at = (e) => combineParts([{ score: a, weight: wa }, { score: b, weight: wb }, { score: e, weight: 100 - wa - wb }]).score10;
        if (r.ok) { assert.ok(at(r.exam) >= r.min); if (r.exam > 0) assert.ok(at(Math.round(r.exam * 10 - 1) / 10) < r.min); } else assert.ok(at(10) < r.min);
    }
}
// Hai cột trùng tên, một cột đã có điểm
assert.equal(need([{ name: 'KT', score: 8, weight: 20 }, { name: 'KT', score: null, weight: 30 }], 50, 'B').exam, 6.7);

// Miễn môn (P) rồi vẫn học lấy điểm: tín chỉ tính một lần
const row = (id, more) => ({ recordId: id, courseCode: 'X1', courseName: 'Tin học', credits: 3, semesterId: '2024-2025__hk1', academicYear: '2024-2025', semesterType: '1', courseStatus: 'completed', ...more });
const later = { semesterId: '2025-2026__hk1', academicYear: '2025-2026' };
let s = calculateAcademicStats([row('1', { letterGrade: 'P' }), row('2', { letterGrade: 'B', ...later })], {});
assert.deepEqual([s.accumulatedCredits, s.counts.completed], [3, 1]);
s = calculateAcademicStats([row('1', { letterGrade: 'P' }), row('2', { letterGrade: 'F', ...later })], {});
assert.deepEqual([s.accumulatedCredits, s.debtCredits], [3, 0]);

// Lần học
const past = [row('1', { letterGrade: 'F' })];
assert.equal(attemptOf(row('n', later), past), 2);
assert.equal(attemptOf(row('n', { ...later, courseCode: '', courseName: 'TIN HOC' }), past), 2, 'thiếu mã, mất dấu vẫn là môn đó');
assert.equal(attemptOf(row('n', { ...later, courseCode: 'Y', courseName: 'Khác' }), past), 1);
assert.equal(attemptOf(row('n'), past), 1, 'cùng học kỳ không phải học lại');

// Nhắc việc
const now = new Date(2026, 11, 30, 8, 0).getTime();
const at = (i) => { const d = new Date(i.at - i.lead); return `${localIso(d)} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
let list = reminderItems({ now, reminders: [{ reminderId: 'a', title: 'Nộp bài', dueDate: '2026-12-31', notificationSettings: { leads: ['1d', '3h'] } }] });
assert.deepEqual(list.map(at), ['2026-12-30 23:59', '2026-12-31 20:59'], 'hạn chỉ có ngày thì tới hết ngày');
assert.equal(reminderItems({ now, reminders: [{ reminderId: 'a', title: 'Nộp bài', dueDate: '2026-12-30', notificationSettings: { leads: ['3h'] } }] }).length, 1, 'đến hạn hôm nay vẫn nhắc');
list = reminderItems({ now, exams: [{ examId: 'e', courseName: 'Toán', examDate: '2027-01-02' }] });
assert.equal(list.length, 1, 'chưa rõ giờ thi thì không nhắc theo giờ');
assert.match(list[0].body, /Thứ Bảy 2\/1, chưa rõ giờ/);
const cls = { timetableId: 'c', semesterId: 's', courseName: 'Văn', weekday: 5, startTime: '7:00', endTime: '09:00', studyWeeks: [1], classroom: 'A5-101' };
const sem = { semesterId: 's', weekStartDate: '2026-12-28', totalWeeks: 4 };
list = reminderItems({ now, classes: [cls], sem });
assert.deepEqual([at(list[0]), list[0].title], ['2026-12-31 6:45', 'Vào lớp sau 15 phút: Văn']);
assert.equal(reminderItems({ now, classes: [cls], sem: { ...sem, daysOff: [{ from: '2026-12-31', to: '2026-12-31' }] } }).length, 0);

// Đếm ngược: môn thi chưa có giờ không bị coi là đã qua trong ngày
const today = localIso();
assert.equal(formatCountdown(today, '').past, false);
assert.equal(formatCountdown('2020-01-01', '').past, true);
const real = Date.now;
Date.now = () => new Date(`${today}T08:00:00`).getTime();
assert.deepEqual([formatCountdown(today, '07:30', '09:00').past, formatCountdown(today, '07:30').past, formatCountdown(today, '06:00', '07:30').past], [false, true, true]);
Date.now = real;

// Tệp lịch: hạn chỉ có ngày nằm đúng ngày đó, buổi ôn giữ đúng độ dài
const ics = buildIcsText({ semesters: [], classes: [], exams: [], reminders: [{ reminderId: 'a', title: 'Nộp', dueDate: '2026-12-31' }, { reminderId: 'b', title: 'Ôn', dueDate: '2026-12-31T19:00', endTime: '20:30' }] });
assert.match(ics, /DTSTART[^\r]*20261231T(233000|163000Z)/);
assert.match(ics, /DTEND[^\r]*20261231T(203000|133000Z)/);

// Kế hoạch ôn: trải đều tới sát ngày thi, không dồn vào mấy hôm đầu
const ex = (id, d) => ({ examId: id, courseName: id, examDate: d, startTime: '07:30' });
const prefs = { parts: ['afternoon', 'evening'], length: 60, perDay: 2 };
const plan = (needs, p = prefs) => planReview({ needs, source: {}, prefs: p, now: new Date(now) });
let r = plan([{ exam: ex('A', '2027-01-13'), sessions: 4 }]);
assert.equal(r.sessions.length, 4);
assert.equal(new Set(r.sessions.map((x) => x.date)).size, 4);
assert.equal(r.sessions.at(-1).date, '2027-01-12');
assert.ok(plan([{ exam: ex('A', '2027-03-01'), sessions: 6 }]).sessions[0].date >= '2027-02-08');
// Đủ chỗ thì môn thi trước không bị môn thi sau chiếm giờ; thiếu chỗ thì báo thiếu đúng số
r = plan([{ exam: ex('B', '2027-01-03'), sessions: 4 }, { exam: ex('A', '2027-01-01'), sessions: 4 }]);
assert.deepEqual([r.short.length, r.sessions.length], [0, 8]);
assert.ok(r.sessions.every((x) => x.date < x.exam.examDate));
assert.equal(plan([{ exam: ex('A', '2027-01-01'), sessions: 9 }]).short[0].todo, 5);
r = plan([{ exam: ex('A', '2027-01-05'), sessions: 6 }, { exam: ex('B', '2027-01-05'), sessions: 6 }]);
assert.equal(new Set(r.sessions.map((x) => `${x.date}${x.from}`)).size, 12);
assert.ok(r.sessions.every((x, i, a) => !i || a[i - 1].date !== x.date || a[i - 1].exam !== x.exam), 'hai buổi liền trong ngày là hai môn');

// Tiền
assert.deepEqual(['25k', '1.500k', '1tr2', '2tr500', '1,5 trieu', '200 nghin', '25000d', '25.000đ', '50 ngàn đồng', '3tr', 'abc'].map(parseMoney), [25000, 1500000, 1200000, 2500000, 1500000, 200000, 25000, 25000, 50000, 3000000, 0]);
const m = monthSum([{ date: '2026-12-30', kind: 'out', amount: 60000 }], '2026-12', 200000, '2026-12-30');
assert.deepEqual([m.perDay, m.todayLeft], [100000, 40000], 'hai ngày, 200.000 đ: mỗi ngày 100.000 đ, hôm nay đã tiêu 60.000 đ');
