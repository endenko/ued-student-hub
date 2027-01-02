/* Dữ liệu mẫu cho ảnh trong trang Hướng dẫn. Mọi tên và mã đều là bịa. Chạy trên máy chủ thử có cơ sở dữ liệu trống. */
const { api } = require('../tests/browser_roles_lib');

const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); if (!d.getDay()) d.setDate(d.getDate() + 1); return d.toLocaleDateString('sv-SE'); };
const NAMES = ['Lê Minh An', 'Trần Thu Hà', 'Võ Gia Huy', 'Phạm Ngọc Linh', 'Đỗ Quang Minh', 'Hồ Khánh Vy', 'Bùi Bảo Trân', 'Ngô Nhật Nam'];
const LEVELS = ['critical', 'high', 'high', 'medium', 'ok', 'ok', 'ok', 'ok'];
const CPA = [1.12, 1.76, 1.88, 2.24, 2.91, 3.35, 3.08, 2.76];
const row = (i, cls, shift = 0) => {
    const level = LEVELS[(i + shift) % 8];
    return { studentId: `SV${cls.slice(-3)}${i}`, name: NAMES[(i + shift) % 8], className: cls, faculty: cls === '24SPV1' ? 'Khoa Ngữ văn' : 'Khoa Toán – Tin', cohort: 'K2024', level, cpa: CPA[(i + shift) % 8], credits: 48 + i, debt: level === 'critical' ? 9 : level === 'high' ? 3 : 0, reasons: level === 'ok' ? [] : [level === 'medium' ? 'Điểm học kỳ gần nhất giảm' : 'Tích lũy dưới 2,00'] };
};

async function seed(base) {
    const admin = await api.admin(base);
    const post = (path, who, body) => api.call(base, path, who, body);
    const all = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [row(i, '24SPT1'), row(i, '24SPV1', 3)]);
    await post('admin/students', admin, { last: true, asOf: '2025-2026__hk1', students: all.map((s, i) => ({ ...s, level: i % 3 ? s.level : 'high' })) });
    await post('admin/students', admin, { last: true, asOf: '2025-2026__hk2', students: all });
    const make = (a) => api.account(base, admin, a);
    const gv = await make({ role: 'lecturer', login: 'hoant', name: 'Nguyễn Thị Hoa', classes: ['24SPT1'] });
    await make({ role: 'lecturer', login: 'maitt', name: 'Trần Thị Mai', classes: [] });
    const ctsv = await make({ role: 'staff', login: 'phongctsv', name: 'Trần Văn Phòng', unit: 'ctsv' });
    const an = await make({ role: 'student', login: 'svpt10', studentId: 'SVPT10', name: NAMES[0] });
    const ha = await make({ role: 'student', login: 'svpt11', studentId: 'SVPT11', name: NAMES[1] });

    const c = await post('cases', an.token, { topic: 'hoc-tap', text: 'Em chào cô, em đang nợ Giải tích 1. Kỳ này em nên học lại hay để kỳ sau ạ?' });
    await post(`cases/${c.id}`, gv.token, { text: 'Chào An. Em học lại ngay kỳ này vì môn sau cần Giải tích 1. Cô giao em hai việc bên dưới.' });
    for (const [text, n] of [['Đăng ký học lại Giải tích 1', 5], ['Nộp kế hoạch học kỳ', 9]]) await post(`cases/${c.id}/plan`, gv.token, { text, due: day(n) }).catch((e) => console.log('plan', e.message));
    await post('cases', ha.token, { topic: 'hoc-tap', text: 'Em muốn hỏi cách nâng điểm tích lũy trước khi xét học bổng ạ.' });
    await post('notices', gv.token, { title: 'Sinh hoạt lớp tháng này', text: 'Chiều thứ Sáu tại phòng A5-201. Cả lớp mang theo phiếu rèn luyện.', className: '24SPT1' }).catch((e) => console.log('notice', e.message));
    await post('notices', admin, { title: 'Mở cổng đăng ký học phần', text: 'Sinh viên đăng ký trên QLHT trong tuần này.', audience: 'all' }).catch((e) => console.log('notice2', e.message));
    await post('slots', gv.token, { date: day(3), from: '08:00', to: '10:00', minutes: 20, place: 'A5-201' });
    const { slots } = await post('slots', ha.token);
    await post(`slots/${slots[1].id}/book`, ha.token, { topic: 'hoc-tap', text: 'Em muốn xếp lịch học lại.' });
    const marks = (less) => Object.fromEntries([23, 18, 16, 14, 12].map((v, i) => [`p${i}_0`, v - less]));
    for (const [who, name, less] of [[an, NAMES[0], 0], [ha, NAMES[1], 1]]) {
        const sheet = await post('drl', who.token, { rubric: 'tt40', name, studentId: name === NAMES[0] ? 'SVPT10' : 'SVPT11', className: '24SPT1', term: 'Học kỳ 1 · 2026-2027', discipline: 0, scores: marks(0), evidence: ['Giấy chứng nhận hiến máu'] });
        await fetch(`${base}/api/hub/drl/${sheet.id}/review`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-Key': sheet.reviewKey }, body: JSON.stringify({ scores: marks(less), reviewer: 'Phạm Ngọc Linh', note: '' }) }).then(async (r) => { if (!r.ok) throw Error(await r.text()); });
    }
    const old = await post('rolls', gv.token, { className: '24SPT1', title: 'Sinh hoạt lớp tháng 11', minutes: 10 });
    for (const who of [an, ha]) await post('rolls/checkin', who.token, { code: old.code });
    await post(`rolls/${old.id}`, gv.token, { close: true });
    const roll = await post('rolls', gv.token, { className: '24SPT1', title: 'Sinh hoạt lớp tháng 12', minutes: 30 });
    await post('rolls/checkin', ha.token, { code: roll.code });
    const termOf = (d) => { const [y, m] = d.split('-').map(Number); const from = m >= 8 ? y : y - 1; return `Học kỳ ${m >= 8 ? 1 : 2}, ${from}-${from + 1}`; };
    const event = (who, more) => post('events', who.token, { type: 'academic', place: 'Hội trường A5', text: '', classes: [], term: termOf(more.start), ...more });
    const fair = await event(ctsv, { title: 'Ngày hội Nghiệp vụ sư phạm', org: 'Phòng Công tác sinh viên', start: `${day(2)}T08:00`, end: `${day(2)}T11:00`, capacity: 120, text: 'Mang thẻ sinh viên. Mỗi lớp chuẩn bị một tiết mục giảng thử 10 phút.' });
    await event(ctsv, { title: 'Hiến máu nhân đạo', type: 'volunteer', org: 'Hội Sinh viên', place: 'Sảnh khu A', start: `${day(6)}T07:30`, end: `${day(6)}T11:00` });
    const visit = await event(gv, { title: 'Dự giờ tại trường THPT', org: 'Lớp 24SPT1', place: 'Cổng Trường', start: `${day(4)}T13:30`, end: `${day(4)}T16:30`, classes: ['24SPT1'] });
    for (const who of [an, ha]) await post(`events/${fair.id}/register`, who.token, {});
    await post(`events/${visit.id}/register`, ha.token, {});
    const live = await post(`events/${fair.id}`, ctsv.token, { checkin: 120 });
    await post(`events/${fair.id}/checkin`, ha.token, { code: live.code });
    const ask = (title, kind, options) => ({ kind, title, required: kind !== 'text', ...(options ? { options } : {}) });
    const need = await post('surveys', gv.token, { title: 'Sinh viên đang cần hỗ trợ gì?', text: 'Cô dùng câu trả lời để liên hệ giúp từng bạn.', until: day(7), classes: ['24SPT1'],
        questions: [ask('Bạn đang gặp khó khăn ở đâu?', 'many', ['Học tập, nợ môn', 'Học phí, chi tiêu', 'Định hướng nghề', 'Không có']), ask('Bạn hài lòng với giờ tiếp sinh viên tới mức nào?', 'scale'), ask('Kể thêm nếu bạn muốn', 'text')] });
    await post(`surveys/${need.id}/answer`, ha.token, { answers: { q1: [0, 2], q2: 4, q3: 'Em muốn có thêm giờ tiếp buổi chiều.' } });
    await post('surveys', ctsv.token, { title: 'Góp ý về thủ tục sinh viên', text: 'Giúp Nhà trường rút gọn giấy tờ.', until: day(14), anonymous: true, share: true,
        questions: [ask('Bạn hài lòng với việc xin giấy xác nhận tới mức nào?', 'scale'), ask('Thủ tục nào nên làm trên mạng?', 'many', ['Giấy xác nhận', 'Hoãn thi', 'Bảo lưu'])] });
    await post('tickets', an.token, { office: 'ctsv', question: 'Em xin giấy xác nhận vay vốn ở đâu ạ?' });
    await post('tickets', ha.token, { office: 'ctsv', question: 'Thẻ sinh viên của em bị mất thì làm lại thế nào ạ?' });
    await post('cv', an.token, { name: NAMES[0], studentId: 'SVPT10', items: [{ type: 'volunteer', title: 'Mùa hè xanh 2026', org: 'Đoàn Trường', role: 'Thành viên', date: '07/2026' }] });
    await post('mentors/me', gv.token, { degree: 'TS', unit: 'Toán – Tin', email: 'hoa@giangvien.example', phone: '0100 000 099', office: 'Văn phòng khoa, chiều thứ Ba', topics: ['Dạy học dự án', 'Học liệu số'], max: 5, open: true });
    const topic = (who, more) => post('theses', who.token, { lecturerId: gv.id, kind: 'kltn', due: day(150), ...more });
    const mine = await topic(an, { ref: 'demo_t1', title: 'Dạy học chủ đề mạng máy tính qua dự án ở lớp 10', text: 'Em chào cô, em xin cô hướng dẫn đề tài này. Em đã thử một tiết ở trường thực tập và học sinh rất hứng thú.', link: 'https://vi-du.example/de-cuong' });
    await post(`theses/${mine.id}`, gv.token, { status: 'changes', text: 'Thu hẹp phạm vi còn một chủ đề.\nNêu rõ câu hỏi nghiên cứu.' });
    await topic(ha, { ref: 'th_ha', title: 'Xây dựng học liệu số cho chủ đề Hàm số lớp 10', text: 'Em chào cô, em muốn làm đề tài về học liệu số. Em đã đọc năm bài báo và làm thử hai video ngắn ạ.' });
    return { admin: api.adminLogin(), gv, ctsv, an, ha };
}
module.exports = { seed, day };
