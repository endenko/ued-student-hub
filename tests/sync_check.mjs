/** Gộp dữ liệu hai máy. Chạy bởi tests/test_schedule_logic.py. */
import assert from 'node:assert/strict';
import { mark, merge, shared } from '../static/app/hub/sync-core.js';

const keys = { student_profile: 'profileId', student_courses: 'recordId', semesters: 'semesterId', course_notes: 'noteId', reminders: 'reminderId', app_settings: 'settingId', inbox: 'noticeId' };
/** Một máy giả: kho trong bộ nhớ, ghi kết quả như applySync. */
const phone = (rows = {}) => ({
    db: structuredClone(rows), base: {},
    sync(cloud, join = false, now) {
        const r = merge({ local: structuredClone(this.db), base: this.base, remote: cloud && structuredClone(cloud), keys, join, now });
        for (const p of r.put) { const l = this.db[p.store] ||= []; const i = l.findIndex((x) => x[keys[p.store]] === p.row[keys[p.store]]); if (i < 0) l.push(p.row); else l[i] = p.row; }
        for (const d of r.drop) this.db[d.store] = this.db[d.store].filter((x) => x[keys[d.store]] !== d.id);
        this.base = r.stamps;
        return r;
    },
    get(s, id) { return (this.db[s] || []).find((x) => x[keys[s]] === id); },
});
const course = (id, code, at, more) => ({ recordId: id, courseCode: code, courseName: code, semesterId: 'hk1', attemptNumber: 1, updatedAt: at, ...more });
const view = (p, s) => (p.db[s] || []).map(({ updatedAt, ...r }) => JSON.stringify(r, Object.keys(r).sort())).sort();

// Máy tính đưa lên, điện thoại có sẵn hồ sơ trống (giờ sửa muộn hơn) vào sau
const pc = phone({ student_profile: [{ profileId: 'default', fullName: 'An', updatedAt: '2027-01-01' }], student_courses: [course('a', 'TOAN1', '2027-01-01', { score: 8 })], semesters: [{ semesterId: 'hk1', isCurrent: true, updatedAt: '2027-01-01' }], app_settings: [{ settingId: 'main', theme: 'dark', updatedAt: '1' }] });
let cloud = pc.sync(null).state;
assert.ok(!cloud.rows.app_settings.length, 'giao diện của máy không đưa lên');
const dt = phone({ student_profile: [{ profileId: 'default', fullName: '', updatedAt: '2027-01-02' }], student_courses: [course('b', 'toan1 ', '2027-01-02', { score: '', room: 'B3' }), course('c', 'LY1', '2027-01-02')], semesters: [{ semesterId: 'hk2', isCurrent: true, updatedAt: '2027-01-02' }] });
let r = dt.sync(cloud, true);
cloud = r.state;
assert.equal(dt.get('student_profile', 'default').fullName, 'An', 'hồ sơ trống không đè hồ sơ thật');
assert.deepEqual(dt.db.student_courses.map((x) => x.recordId).sort(), ['a', 'c'], 'môn trùng chỉ còn một');
assert.equal(dt.get('student_courses', 'a').score, 8);
assert.equal(dt.get('student_courses', 'a').room, 'B3', 'ô còn trống được điền thêm');
assert.deepEqual(dt.db.semesters.filter((x) => x.isCurrent).map((x) => x.semesterId), ['hk1']);
pc.sync(cloud);
for (const s of ['student_courses', 'semesters', 'student_profile']) assert.deepEqual(view(pc, s), view(dt, s), s);
assert.ok(!pc.sync(cloud).push && !dt.sync(cloud).push, 'không đổi gì thì không gửi lại');

// Ghi lại y nguyên thì không tính là sửa
pc.get('student_courses', 'a').updatedAt = '2027-02-01';
assert.ok(!pc.sync(cloud).push);

// Hai máy sửa hai môn khác nhau: giữ cả hai. Cùng một môn: lần sửa sau thắng
Object.assign(pc.get('student_courses', 'a'), { score: 9, updatedAt: '2027-02-02' });
Object.assign(dt.get('student_courses', 'c'), { score: 7, updatedAt: '2027-02-03' });
cloud = pc.sync(cloud).state; cloud = dt.sync(cloud).state; pc.sync(cloud);
assert.equal(dt.get('student_courses', 'a').score, 9);
assert.equal(pc.get('student_courses', 'c').score, 7);
Object.assign(pc.get('student_courses', 'a'), { score: 5, updatedAt: '2027-02-05' });
Object.assign(dt.get('student_courses', 'a'), { score: 6, updatedAt: '2027-02-04' });
cloud = dt.sync(cloud).state; cloud = pc.sync(cloud).state; dt.sync(cloud);
assert.equal(dt.get('student_courses', 'a').score, 5);
assert.equal(pc.get('student_courses', 'a').score, 5);

// Xóa lan sang máy kia, nhưng không xóa mất bản vừa được sửa sau đó
const t = Date.parse('2027-03-01');
pc.db.student_courses = pc.db.student_courses.filter((x) => x.recordId !== 'c');
cloud = pc.sync(cloud, false, t).state;
dt.sync(cloud, false, t);
assert.ok(!dt.get('student_courses', 'c'));
pc.db.student_courses = [];
Object.assign(dt.get('student_courses', 'a'), { score: 10, updatedAt: '2027-04-01' });
cloud = pc.sync(cloud, false, t).state;
cloud = dt.sync(cloud, false, t).state;
assert.ok(dt.get('student_courses', 'a'), 'sửa sau khi xóa thì giữ lại');
pc.sync(cloud, false, t);
assert.equal(pc.get('student_courses', 'a').score, 10);

// Ảnh ghi chú ở lại máy chụp
pc.db.course_notes = [{ noteId: 'n', text: 'bảng', photo: 'data:x', updatedAt: '2027-03-01' }];
cloud = pc.sync(cloud).state;
assert.ok(!JSON.stringify(cloud).includes('data:x'));
dt.sync(cloud);
Object.assign(dt.get('course_notes', 'n'), { text: 'bảng 2', updatedAt: '2027-03-02' });
cloud = dt.sync(cloud).state; pc.sync(cloud);
assert.equal(pc.get('course_notes', 'n').photo, 'data:x');
assert.equal(pc.get('course_notes', 'n').text, 'bảng 2');
assert.ok(!pc.sync(cloud).push);

assert.ok(!shared('inbox', 'x') && !shared('app_settings', 'sync') && shared('app_settings', 'khac'));
assert.notEqual(mark({ a: 1 }), mark({ a: 2 }));
assert.equal(mark({ a: 1, b: undefined, updatedAt: 5 }), mark({ b: undefined, a: 1 }));

// Nhiều lượt ngẫu nhiên trên ba máy: cuối cùng giống hệt nhau
let seed = 7;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
for (let round = 0; round < 40; round += 1) {
    const all = [phone(), phone(), phone()];
    let c = all[0].sync(null).state, clock = 1e12;
    for (let i = 0; i < 60; i += 1) {
        const p = all[rnd(3)], list = p.db.reminders ||= [], id = `r${rnd(6)}`, at = new Date(clock += 1000).toISOString();
        const old = list.find((x) => x.reminderId === id);
        if (rnd(4) === 0) p.db.reminders = list.filter((x) => x.reminderId !== id);
        else if (old) Object.assign(old, { title: `t${i}`, updatedAt: at }); else list.push({ reminderId: id, title: `t${i}`, updatedAt: at });
        if (rnd(3) === 0) c = p.sync(c, false, clock).state;
    }
    for (let k = 0; k < 2; k += 1) for (const p of all) c = p.sync(c, false, clock += 1000).state;
    assert.deepEqual(view(all[0], 'reminders'), view(all[1], 'reminders'));
    assert.deepEqual(view(all[1], 'reminders'), view(all[2], 'reminders'));
    assert.ok(all.every((p) => !p.sync(c, false, clock).push));
}
console.log('Đạt');
