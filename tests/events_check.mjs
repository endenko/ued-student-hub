/* Hoạt động và sự kiện: học kỳ, trùng lịch, lời nhắc, tự vào hồ sơ, đọc danh sách dán. Chạy: node tests/events_check.mjs */
import assert from 'node:assert/strict';
import { activityOf, clashes, planSync, termOf, termsAround, timeText } from '../static/app/hub/events-core.js';
import { readIds } from '../static/app/hub/events-admin.js';

assert.equal(termOf('2026-12-20T08:00'), 'Học kỳ 1, 2026-2027');
assert.equal(termOf('2027-01-02T08:00'), 'Học kỳ 2, 2026-2027', 'QLHT ghi học kỳ 2 từ 28/12');
assert.equal(termOf('2027-07-01T08:00'), 'Học kỳ hè, 2026-2027');
assert.equal(termOf('2027-08-10T08:00'), 'Học kỳ hè, 2026-2027');
assert.equal(termOf('2027-09-10T08:00'), 'Học kỳ 1, 2027-2028');
assert.deepEqual(termsAround('2027-01-02T08:00'), ['Học kỳ hè, 2025-2026', 'Học kỳ 1, 2026-2027', 'Học kỳ 2, 2026-2027', 'Học kỳ hè, 2026-2027', 'Học kỳ 1, 2027-2028']);

const ev = { id: 'e1', title: 'Hiến máu', org: 'Đoàn Trường', place: 'Sân A', type: 'volunteer', term: 'Học kỳ 2, 2026-2027', start: '2027-01-12T08:00', end: '2027-01-12T10:00', status: 'open', mine: { state: 'joined' } };
assert.equal(timeText(ev), 'Thứ ba 12/1, 08:00 đến 10:00');
assert.equal(timeText({ ...ev, end: '2027-01-13T17:00' }), 'Thứ ba 12/1, 08:00 đến 17:00 thứ tư 13/1');
const exam = { examDate: '2027-01-12', startTime: '09:30', endTime: '11:00', courseName: 'Giải tích' };
assert.deepEqual(clashes(ev, { exams: [exam] }).map((c) => c.name), ['Giải tích']);
assert.equal(clashes(ev, { exams: [{ ...exam, startTime: '10:00' }] }).length, 0, 'kề nhau thì không trùng');
assert.equal(clashes({ ...ev, end: '2027-01-14T10:00' }, { exams: [{ ...exam, examDate: '2027-01-13' }] }).length, 1, 'ngày ở giữa');

const semesters = [{ semesterId: 's2', semesterType: '2', academicYear: '2026-2027' }];
assert.equal(activityOf(ev, semesters, 'x').semesterId, 's2');
assert.equal(activityOf({ ...ev, term: 'Học kỳ hè, 2026-2027' }, semesters, 'x').semesterId, 'x');

const base = { reminders: [], activities: [], semesters, current: 's2', now: '2027-01-02T08:00' };
let p = planSync({ ...base, events: [ev] });
assert.equal(p.put[0].dueDate, ev.start);
const made = { ...p.put[0], updatedAt: 'x' };
assert.equal(planSync({ ...base, events: [ev], seen: p.seen }).put.length, 0, 'sinh viên tự xóa lời nhắc thì không thêm lại');
assert.equal(planSync({ ...base, events: [ev], reminders: [made], seen: p.seen }).put.length, 0, 'không đổi gì thì không ghi');
const moved = planSync({ ...base, events: [{ ...ev, start: '2027-01-12T07:00' }], reminders: [{ ...made, priority: 'high' }], seen: p.seen }).put[0];
assert.deepEqual([moved.dueDate, moved.priority], ['2027-01-12T07:00', 'high'], 'đổi giờ thì dời, giữ phần sinh viên tự chỉnh');
for (const change of [{ status: 'cancelled' }, { mine: null }, { mine: { state: 'waiting' } }]) assert.deepEqual(planSync({ ...base, events: [{ ...ev, ...change }], reminders: [made] }).drop, ['ev_e1']);
assert.deepEqual(planSync({ ...base, events: [], reminders: [made, { reminderId: 'khac', dueDate: '2027-02-01' }] }).drop, ['ev_e1'], 'chỉ đụng lời nhắc của hoạt động');
p = planSync({ ...base, events: [{ ...ev, mine: { state: 'present' } }], reminders: [made] });
assert.deepEqual([p.add.length, p.add[0].eventId, p.put[0].isCompleted], [1, 'e1', true]);
assert.equal(planSync({ ...base, events: [{ ...ev, over: true }], reminders: [made] }).put[0].isCompleted, true, 'qua rồi thì lời nhắc tự xong');
assert.equal(planSync({ ...base, events: [{ ...ev, mine: { state: 'present' } }], seen: p.seen }).add.length, 0, 'sinh viên xóa khỏi hồ sơ thì không thêm lại');

assert.deepEqual(readIds('1\t3120221001\tLê An\t24SPT1\n2\t3120221002\tTrần Bình\t24SPT1\n'), ['3120221001', '3120221002']);
assert.deepEqual(readIds('a1234, B1234\nA1234'), ['A1234', 'B1234']);
assert.deepEqual(readIds('Danh sách ngày 12/1/2027\nHọ tên'), []);
console.log('Đạt');
