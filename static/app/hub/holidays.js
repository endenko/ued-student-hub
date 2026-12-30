/**
 * Ngày nghỉ lễ của người lao động theo luật, dùng để hỏi sinh viên có nghỉ học hay không.
 * Nguồn 2027: Thông báo 11483/TB-BNV ngày 09/10/2026 (Tết và Quốc khánh), Nghị quyết 28/2026/QH16 (24/11),
 * Bộ luật Lao động sửa đổi thông qua 21/11/2026 (27/7), theo Báo Chính phủ và CareerLink đọc ngày 30/12/2026.
 * Trường có lịch nghỉ riêng nên ứng dụng không tự bỏ buổi học, chỉ hỏi.
 */
export const HOLIDAYS = [
    { from: '2027-01-01', to: '2027-01-01', label: 'Tết Dương lịch' },
    { from: '2027-02-04', to: '2027-02-10', label: 'Tết Nguyên đán' },
    { from: '2027-04-16', to: '2027-04-16', label: 'Giỗ Tổ Hùng Vương' },
    { from: '2027-04-30', to: '2027-05-01', label: '30/4 và 1/5' },
    { from: '2027-07-27', to: '2027-07-27', label: 'Ngày Tổ quốc tri ân' },
    { from: '2027-09-02', to: '2027-09-03', label: 'Quốc khánh' },
    { from: '2027-11-24', to: '2027-11-24', label: 'Ngày Văn hóa Việt Nam' },
];
