/* Ghi nhanh: câu tiếng Việt thành việc, buổi thi, khoản chi. Chạy: node tests/quick_check.mjs */
import assert from 'node:assert/strict';
import { parseMany, parseQuick } from '../static/app/hub/quick-parse.js';

const now = new Date(2026, 11, 31, 10, 0); // thứ Năm
const courses = [{ name: 'Tâm lý học đại cương', code: '31511234' }, { name: 'Cấu trúc dữ liệu và giải thuật', code: '31241022' }, { name: 'Toán', code: '' }, { name: 'Triết học Mác - Lênin', code: '21221501' }];
const q = (s) => parseQuick(s, { now, courses });
const task = (s, title, date, time = '', more = {}) => {
    const r = q(s);
    assert.deepEqual([r.kind, r.title, r.date, r.time], ['task', title, date, time], s);
    for (const [k, v] of Object.entries(more)) assert.equal(r[k], v, `${s}: ${k}`);
};
task('Nộp tiểu luận Tâm lý học thứ 6 tuần sau lúc 17h', 'Nộp tiểu luận Tâm lý học', '2027-01-08', '17:00', { course: 'Tâm lý học đại cương', category: 'assignment' });
task('nop tieu luan tam ly hoc thu 6 tuan sau luc 17h', 'Nop tieu luan tam ly hoc', '2027-01-08', '17:00', { course: 'Tâm lý học đại cương', category: 'assignment' });
task('Nộp bài CTDL trước 23h59 ngày 5/1', 'Nộp bài CTDL', '2027-01-05', '23:59', { code: '31241022' });
task('mai họp nhóm 2h chiều', 'Họp nhóm', '2027-01-01', '14:00', { category: 'group_project' });
task('tối mai thuyết trình Triết học', 'Thuyết trình Triết học', '2027-01-01', '19:00', { category: 'presentation', course: 'Triết học Mác - Lênin' });
task('Gặp cô Mai lúc 9h30 thứ hai', 'Gặp cô Mai', '2027-01-04', '09:30');
task('Gặp cô Mai', 'Gặp cô Mai', '');
task('Họp lớp T7 từ 8h đến 10h', 'Họp lớp', '2027-01-02', '08:00', { endTime: '10:00' });
task('Họp CLB chiều thứ 7 2h-4h', 'Họp CLB', '2027-01-02', '14:00', { endTime: '16:00' });
task('Trả sách thư viện 3 ngày nữa', 'Trả sách thư viện', '2027-01-03');
task('đóng học phí 5tr trước 15/1', 'Đóng học phí 5tr', '2027-01-15', '', { category: 'tuition' });
task('Nộp báo cáo ngày 15', 'Nộp báo cáo', '2027-01-15');
task('Nộp báo cáo 30-01-2027', 'Nộp báo cáo', '2027-01-30');
task('Nộp minh chứng rèn luyện cuối tháng sau', 'Nộp minh chứng rèn luyện', '2027-01-31');
task('Đọc chương 3 mỗi tối chủ nhật', 'Đọc chương 3', '2027-01-03', '19:00', { repeat: 'week' });
task('Nộp nhật ký thực tập hằng tuần vào thứ 6', 'Nộp nhật ký thực tập', '2027-01-01', '', { repeat: 'week' });
task('uống thuốc mỗi ngày lúc 7h sáng', 'Uống thuốc', '', '07:00', { repeat: 'day' });
task('sinh hoạt lớp thứ 5 lúc 9h', 'Sinh hoạt lớp', '2027-01-07', '09:00'); // hôm nay thứ Năm, 9h đã qua
task('sinh hoạt lớp thứ 5 lúc 15h', 'Sinh hoạt lớp', '2026-12-31', '15:00');
task('Tôi cần mua sách', 'Tôi cần mua sách', '');
task('Qua phòng Đào tạo lấy giấy', 'Qua phòng Đào tạo lấy giấy', '');
task('Đọc bài 3.2 trang 45', 'Đọc bài 3.2 trang 45', '');
task('Họp lúc 25h', 'Họp lúc 25h', '');
task('Nộp bài 31/2', 'Nộp bài 31/2', '');

let r = q('Thi Triết học 12/1 7h30 phòng A5-201');
assert.deepEqual([r.kind, r.title, r.date, r.time, r.room, r.code], ['exam', 'Triết học Mác - Lênin', '2027-01-12', '07:30', 'A5-201', '21221501']);
r = q('thi giữa kỳ môn Giải tích sáng thứ 3 tuần sau');
assert.deepEqual([r.kind, r.title, r.date, r.time, r.midterm], ['exam', 'Giải tích', '2027-01-05', '08:00', true]);
assert.equal(q('Thi đua chào mừng 26/3').kind, 'task');
assert.equal(q('Ôn thi Toán tối nay').kind, 'task');
assert.equal(q('Đăng ký thi lại trước 5/1').kind, 'task');

r = q('cơm trưa 35k');
assert.deepEqual([r.kind, r.amount, r.cat, r.title, r.date], ['money', 35000, 'food', 'Cơm trưa', '2026-12-31']);
r = q('hôm qua đổ xăng 50.000đ');
assert.deepEqual([r.kind, r.amount, r.cat, r.date], ['money', 50000, 'move', '2026-12-30']);
r = q('mẹ gửi 1tr5');
assert.deepEqual([r.kind, r.amount, r.income], ['money', 1500000, true]);

// Tin nhắn dán từ Zalo
let many = parseMany('Thông báo lớp:\n- Nộp bài tập Toán thứ 2\n- Thi Tâm lý học 10/1 lúc 13h\n- Nhớ mang thẻ', { now, courses });
assert.deepEqual(many.map((x) => [x.kind, x.date]), [['task', '2027-01-04'], ['exam', '2027-01-10']]);
many = parseMany('Các em nộp tiểu luận Tâm lý học đại cương\nHạn: 23h59 ngày 8/1\nFile Word, tối đa 10 trang', { now, courses });
assert.equal(many.length, 1);
assert.deepEqual([many[0].title, many[0].date, many[0].time, many[0].course], ['Các em nộp tiểu luận Tâm lý học đại cương', '2027-01-08', '23:59', 'Tâm lý học đại cương']);
assert.match(many[0].detail, /tối đa 10 trang/);
assert.deepEqual(parseMany('  \n '), []);
console.log('Đạt');
