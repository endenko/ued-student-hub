/** Lịch học thật: nghỉ, dời, đổi phòng, ngày lễ, chuyên cần. Chạy bởi tests/test_schedule_logic.py. */
import assert from 'node:assert/strict';
import { allMeetings, buildAgenda, classesOn, fromIso, meetingsLeft, nextClass, skippedOn } from '../static/app/hub/agenda.js';
import { attendanceOf, currentLogs, lastMeeting, periodsOf } from '../static/app/hub/attendance.js';
import { changeable, holidayToAsk, readChange } from '../static/app/hub/days-off.js';
import { buildIcsText } from '../static/app/backup.js';
import { detectExamConflictsWithTimetable } from '../static/app/calc-engine.js';
import { newCredits, owedCourses } from '../static/app/hub/risk-engine.js';
import { feedClasses, lanes } from '../static/app/views/timetable.js';
import { updated } from '../static/app/scan-merge.js';

// Tuần 1 bắt đầu Thứ Hai 28/12/2026; Thứ Sáu tuần 1 là 1/1/2027.
const sem = { semesterId: 's', weekStartDate: '2026-12-28', totalWeeks: 4 };
const toan = { timetableId: 'a', semesterId: 's', courseName: 'Toán', weekday: 6, startTime: '07:00', endTime: '09:45', studyWeeks: [1, 2, 3], classroom: 'A5-101' };
const van = { timetableId: 'b', semesterId: 's', courseName: 'Văn', weekday: 2, startTime: '13:00', endTime: '14:45', studyWeeks: [2, 3] };
const now = new Date(2026, 11, 30, 10, 0);
const dates = (classes, s = sem) => allMeetings(classes, s).map((m) => `${m.timetableId}${m.date.slice(5)}`);

assert.deepEqual(dates([toan, van]), ['a01-01', 'b01-04', 'a01-08', 'b01-11', 'a01-15']);

// Nghỉ lễ: hỏi trước, không tự bỏ
const ask = holidayToAsk([toan, van], sem, now);
assert.equal(ask.from, '2027-01-01');
assert.equal(ask.count, 1);
assert.equal(holidayToAsk([van], sem, now), null, 'không có buổi học thì không hỏi');
assert.equal(holidayToAsk([toan], { ...sem, holidaysAsked: ['2027-01-01'] }, now), null);
const off = { ...sem, daysOff: [{ from: ask.from, to: ask.to, label: ask.label }] };
assert.equal(holidayToAsk([toan], off, now), null);
assert.deepEqual(dates([toan, van], off), ['b01-04', 'a01-08', 'b01-11', 'a01-15']);
assert.equal(skippedOn(fromIso('2027-01-01'), [toan], off)[0].skipped.label, 'Tết Dương lịch');
assert.equal(nextClass([toan, van], off, now).courseName, 'Văn');
assert.equal(meetingsLeft([toan], sem, now), 3);
assert.equal(meetingsLeft([toan], off, now), 2);

// Học bù cho buổi trúng ngày lễ, sang tuần không có trong lịch gốc
assert.ok(changeable(toan, off, now).find((x) => x.date === '2027-01-01').off);
const { change } = readChange({ kind: 'moved', date: '2027-01-01', toDate: '2027-01-24', start: '13:00', end: '15:45', room: 'B3-201' }, toan);
const bu = { ...toan, changes: [change, readChange({ kind: 'off', date: '2027-01-08' }, toan).change] };
assert.deepEqual(dates([bu], off), ['a01-15', 'a01-24']);
const [makeup] = classesOn(fromIso('2027-01-24'), [bu], off);
assert.deepEqual([makeup.weekday, makeup.startTime, makeup.classroom], [8, '13:00', 'B3-201']);
assert.equal(skippedOn(fromIso('2027-01-01'), [bu], off)[0].skipped.kind, 'moved');
assert.ok(!changeable(bu, off, now).some((x) => x.date === '2027-01-08'), 'buổi đã đổi thì không đổi chồng');

// Đổi phòng: vẫn ngày đó, giờ đó
const phong = { ...toan, changes: [readChange({ kind: 'room', date: '2027-01-08', room: 'C1-1' }, toan).change] };
assert.deepEqual(dates([phong]), dates([toan]));
assert.equal(classesOn(fromIso('2027-01-08'), [phong], sem)[0].classroom, 'C1-1');
assert.equal(skippedOn(fromIso('2027-01-08'), [phong], sem).length, 0);
assert.ok(readChange({ kind: 'moved', date: '2027-01-08', toDate: '2027-01-09', start: '09:00', end: '08:00' }, toan).error);
assert.match(buildAgenda({ classes: [phong], sem, now: new Date(2027, 0, 8, 6) }).days[0].items[0].note, /đổi phòng/);

// Tệp lịch và liên kết đăng ký cùng một kết quả
const ics = buildIcsText({ classes: [bu], ...off });
assert.equal(ics.match(/BEGIN:VEVENT/g).length, 2);
assert.ok(ics.includes('20270124T130000') && !ics.includes('20270108T') && !ics.includes('20270101T'));
const feed = feedClasses([bu], off);
assert.deepEqual(feed.map((x) => [x.day, x.start, x.weeks]), [[6, '07:00', [3]], [8, '13:00', [4]]]);
assert.equal(new Set(feed.map((x) => x.id)).size, 2);

// Trùng giờ thi tính theo buổi học thật
const exam = [{ examId: 'e', examDate: '2027-01-08', startTime: '08:00', endTime: '09:00', courseName: 'Lý' }];
const on = (classes) => (iso) => classesOn(fromIso(iso), classes, off);
assert.ok(detectExamConflictsWithTimetable(exam, [toan], sem.weekStartDate, on([toan])).e);
assert.ok(!detectExamConflictsWithTimetable(exam, [bu], sem.weekStartDate, on([bu])).e);

// Lưới giờ: hai buổi giao nhau nằm hai cột, buổi sau vẫn rộng đủ
const box = lanes([{ startTime: '07:00', endTime: '09:00' }, { startTime: '08:00', endTime: '10:00' }, { startTime: '10:00', endTime: '11:00' }]);
assert.deepEqual(box.map((x) => [x.lane, x.of]), [[0, 2], [1, 2], [0, 1]]);

// Quét lại ảnh không xóa các lần báo nghỉ
assert.equal(updated('timetable', bu, { ...toan, timetableId: 'x', classroom: 'D1' }, []).changes.length, 2);

// Chuyên cần
assert.equal(periodsOf(toan), 3);
assert.deepEqual([lastMeeting([toan], sem, new Date(2027, 0, 10)).date, lastMeeting([toan], sem, new Date(2027, 0, 10)).count], ['2027-01-08', 3]);
assert.equal(lastMeeting([bu], off, new Date(2027, 0, 10)), null);
assert.deepEqual(['ok', 'near', 'over'], [3, 7, 10].map((n) => attendanceOf({ credits: 3, absences: [{ periods: n }] }).state));
assert.equal(attendanceOf({ credits: 2, absences: [] }).max, 6);
assert.equal(currentLogs([{ semesterId: 'cu' }, { semesterId: 's' }, {}], sem).length, 2);

// Tín chỉ đang học: bỏ môn học cải thiện và môn điều kiện; môn đạt/không đạt chỉ bỏ khỏi điểm trung bình
const c = (name, extra) => ({ recordId: name, courseCode: name, courseName: name, credits: 3, attemptNumber: 1, semesterId: 's1', academicYear: '2025-2026', semesterType: '1', ...extra });
const list = [c('A', { letterGrade: 'C', score10: 6, courseStatus: 'completed' }), c('A', { courseStatus: 'in_progress', semesterId: 's' }), c('B', { courseStatus: 'in_progress', semesterId: 's' }), c('C', { courseStatus: 'in_progress', semesterId: 's', passOnly: true }), c('F', { letterGrade: 'F', score10: 2, courseStatus: 'failed' })];
assert.equal(newCredits(list, 'qd1586'), 6);
assert.equal(newCredits(list, 'qd1586', true), 3);
assert.deepEqual(owedCourses(list, 'qd1586').map((x) => x.list[0].courseName), ['F']);
console.log('ok');
