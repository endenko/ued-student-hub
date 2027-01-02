/* Bài tập nhóm và việc lặp lại. Chạy: node tests/team_check.mjs */
import assert from 'node:assert/strict';
import { cleanTeam, liveTasks, mergeTeam, packTeam, teamText, unpackTeam } from '../static/app/hub/team-core.js';
import { nextDue, readSteps } from '../static/app/hub/tasks.js';

const team = { teamId: 'tm_1234', name: 'Nhóm 3', course: 'Giáo dục học', due: '2027-01-20', at: 10, me: 'An', members: ['An', 'Bình'], tasks: [{ id: 'aaaa', t: 'Mở đầu', who: 'An', due: '2027-01-10', done: false, gone: false, at: 10 }, { id: 'bbbb', t: 'Làm slide', who: 'Bình', due: '', done: false, gone: false, at: 10 }] };
const back = await unpackTeam(await packTeam(team));
const { me, ...shared } = team;
assert.deepEqual(back, shared, 'đi và về giữ nguyên, không gửi kèm "mình là ai"');
assert.equal(await unpackTeam('khong-phai-lien-ket'), null);
assert.equal(await unpackTeam(''), null);
// Liên kết do người lạ tạo: bỏ trường lạ, cắt chữ dài, bỏ mã trùng
const evil = cleanTeam({ teamId: 'tm_1234', name: 'x'.repeat(500), members: ['A', 'A', 5, null], tasks: [{ id: '"><img', t: 'a', at: 1 }, { id: 'okok', t: 'b', who: 'A', due: '2027-99', at: 9e15, x: 1 }, { id: 'okok', t: 'trùng' }] });
assert.equal(evil.name.length, 80);
assert.deepEqual([evil.members, evil.tasks.length, evil.tasks[0].due, Object.keys(evil.tasks[0]).includes('x')], [['A'], 1, '', false]);
assert.ok(evil.tasks[0].at < Date.now() + 2 * 86400000, 'giờ giả ở tương lai xa không được thắng mãi');
assert.equal(cleanTeam({ teamId: '../x', name: 'a' }), null);

// Hai người cùng sửa: mỗi việc lấy bản mới hơn
const mine = structuredClone(team); mine.tasks[0] = { ...mine.tasks[0], done: true, at: 20 };
const theirs = structuredClone(shared); theirs.tasks[1] = { ...theirs.tasks[1], gone: true, at: 25 }; theirs.tasks.push({ id: 'cccc', t: 'In bài', who: 'An', due: '', done: false, gone: false, at: 30 });
const { team: both, changed } = mergeTeam(mine, theirs);
assert.equal(changed, 2);
assert.equal(both.me, 'An');
assert.deepEqual(liveTasks(both).map((t) => [t.t, t.done]), [['In bài', false], ['Mở đầu', true]]);
assert.equal(mergeTeam(both, shared).changed, 0, 'bản cũ không làm việc đã xóa sống lại');
assert.equal(teamText(team, (d) => d.slice(5)), 'Nhóm 3, nộp 01-20\nĐã xong 0/2 việc\n\nAn:\n- Mở đầu (hạn 01-10)\nBình:\n- Làm slide');

// Việc lặp lại
const now = new Date(2026, 11, 31, 9);
assert.equal(nextDue({ repeat: 'week', dueDate: '2027-01-01T17:00' }, now), '2027-01-08T17:00', 'làm xong sớm thì sang tuần sau');
assert.equal(nextDue({ repeat: 'week', dueDate: '2026-12-04T17:00' }, now), '2027-01-01T17:00', 'bỏ lâu thì tới lần gần nhất');
assert.equal(nextDue({ repeat: 'day', dueDate: '2026-12-31T07:00' }, now), '2027-01-01T07:00');
assert.equal(nextDue({ repeat: 'month', dueDate: '2027-01-31T23:59' }, now), '2027-02-28T23:59');
assert.equal(nextDue({ repeat: 'month', repeatDay: 31, dueDate: '2027-02-28T23:59' }, now), '2027-03-31T23:59');
assert.deepEqual(readSteps('Tìm tài liệu\n\n Viết \nMới', [{ t: 'Viết', done: true }, { t: 'Cũ', done: true }]), [{ t: 'Tìm tài liệu', done: false }, { t: 'Viết', done: true }, { t: 'Mới', done: false }]);
console.log('Đạt');
