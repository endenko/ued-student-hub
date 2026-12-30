/* Lịch thông báo: tóm tắt sáng tối, giờ yên tĩnh, nhắc lại. Chạy: node tests/notify_check.mjs */
import assert from 'node:assert/strict';
import { digestItems, keepQuiet, notifyPrefs } from '../static/app/hub/notify-plan.js';
import { localIso } from '../static/app/hub/agenda.js';
import { planNotices } from '../static/app/ui.js';

const now = new Date(2026, 11, 30, 5, 0).getTime(); // thứ Tư, 5 giờ sáng
const fire = (i) => { const d = new Date(i.at - i.lead); return `${localIso(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const sem = { semesterId: 's', weekStartDate: '2026-12-28', totalWeeks: 1 };
const van = { timetableId: 'c', semesterId: 's', courseName: 'Văn', weekday: 5, startTime: '07:00', endTime: '09:00', studyWeeks: [1], classroom: 'A5-101' };
const prefs = notifyPrefs({});
assert.deepEqual([prefs.enabled, prefs.morning, prefs.evening, prefs.quiet, prefs.off], [false, '06:30', '20:00', true, []]);
assert.equal(notifyPrefs({ notificationPreferences: { morning: '', evening: '25:00' } }).morning, '', 'để trống là tắt');
assert.equal(notifyPrefs({ notificationPreferences: { evening: '25:00' } }).evening, '20:00', 'giờ sai thì dùng mặc định');

// Thứ Năm 31/12 có một buổi học: tối thứ Tư báo trước, sáng thứ Năm tóm tắt, ngày khác im lặng
let d = digestItems({ classes: [van], sem, prefs, now });
assert.deepEqual(d.map((x) => [fire(x), x.title]), [['2026-12-30 20:00', 'Ngày mai: 1 buổi học'], ['2026-12-31 06:30', 'Hôm nay: 1 buổi học']]);
assert.equal(d[0].body, '07:00 Văn (A5-101)');
assert.equal(digestItems({ classes: [van], sem: { ...sem, daysOff: [{ from: '2026-12-31' }] }, prefs, now }).length, 0, 'ngày nghỉ không báo');
d = digestItems({ exams: [{ examId: 'e', courseName: 'Toán', examDate: '2026-12-31', startTime: '13:00', classroom: 'B1' }], prefs, now });
assert.match(d[0].title, /1 môn thi/); assert.match(d[0].body, /thẻ sinh viên/);
// Việc quá hạn: nhắc mỗi sáng trong hai tuần rồi thôi
d = digestItems({ reminders: [{ reminderId: 'r', title: 'Nộp bài', dueDate: '2026-12-18' }], prefs, now });
assert.deepEqual(d.map(fire), ['2026-12-30 06:30', '2026-12-31 06:30', '2027-01-01 06:30']);
// Thẻ nhớ đến hạn
d = digestItems({ cards: [{ due: '2026-12-31' }, { due: '2027-01-20' }], prefs, now, days: 2 });
assert.deepEqual(d.map((x) => [fire(x), x.title]), [['2026-12-31 20:00', 'Tối nay có 1 thẻ cần ôn']]);
assert.equal(digestItems({ classes: [van], sem, prefs: { ...prefs, morning: '', evening: '' }, now }).length, 0);
const many = Array.from({ length: 7 }, (_, i) => ({ reminderId: `r${i}`, title: `Việc ${i}`, dueDate: `2026-12-30T1${i}:00` }));
assert.match(digestItems({ reminders: many, prefs, now, days: 1 })[0].body, /và 3 việc nữa/);

// Giờ yên tĩnh 22:30 đến 06:00: báo sớm lên, không dồn hai lần cùng lúc
const task = (at, lead, more = {}) => ({ id: 'a', kind: 'task', at: new Date(...at).getTime(), lead: lead * 3600000, ...more });
const q = (i) => keepQuiet(i, prefs, now).map(fire);
assert.deepEqual(q([task([2026, 11, 31, 23, 59], 24)]), ['2026-12-30 22:30'], '23:59 về 22:30 cùng ngày');
assert.deepEqual(q([task([2027, 0, 2, 7, 0], 3)]), ['2027-01-01 22:30'], '4 giờ sáng về tối hôm trước');
assert.deepEqual(q([task([2027, 0, 2, 7, 0], 3), task([2027, 0, 2, 7, 0], 2)]), ['2027-01-01 22:30'], 'trùng giờ thì một lần');
assert.deepEqual(q([task([2027, 0, 2, 5, 50], 0.25, { kind: 'class' })]), ['2027-01-02 05:35'], 'giờ vào lớp giữ nguyên');
assert.deepEqual(q([task([2026, 11, 30, 8, 0], 2.9)]), ['2026-12-30 05:06'], 'đang trong giờ yên tĩnh thì không còn chỗ dời');
assert.deepEqual(keepQuiet([task([2027, 0, 1, 14, 0], 1)], { ...prefs, quietFrom: '12:00', quietTo: '14:00' }, now).map(fire), ['2027-01-01 12:00'], 'khoảng trong ngày');
assert.deepEqual(keepQuiet([task([2027, 0, 2, 7, 0], 3)], { ...prefs, quiet: false }, now).map(fire), ['2027-01-02 04:00']);

// Tắt từng loại, nhắc lại sau, sắp theo giờ báo
const all = { classes: [van], sem, exams: [{ examId: 'e', courseName: 'Toán', examDate: '2027-01-02', startTime: '09:00' }], reminders: [{ reminderId: 'r', title: 'Nộp bài', dueDate: '2026-12-29', snoozeUntil: now + 3600000 }], now };
const kinds = (settings) => [...new Set(planNotices({ ...all, settings }).map((x) => x.kind))].sort();
assert.deepEqual(kinds({}), ['class', 'digest', 'exam', 'snooze'], 'việc quá hạn vẫn nhắc lại được');
assert.deepEqual(kinds({ notificationPreferences: { off: ['class', 'task'], morning: '', evening: '' } }), ['exam']);
const times = planNotices(all).map((x) => x.at - x.lead);
assert.deepEqual(times, [...times].sort((a, b) => a - b));
assert.equal(planNotices({ ...all, reminders: [{ ...all.reminders[0], isCompleted: true }] }).some((x) => x.kind === 'snooze'), false);
console.log('Đạt');
