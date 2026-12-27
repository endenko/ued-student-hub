/**
 * Khung điểm rèn luyện, tách khỏi giao diện để đổi được khi Trường ra phiếu mới.
 * - b01: phiếu B01.QT824-02 của Trường (theo Thông tư 16/2015), có điểm từng ý.
 * - tt40: Thông tư 40/2026, Điều 17–18. Thông tư chỉ ấn định trần từng mặt; Trường chưa công bố điểm từng ý.
 */
const B01 = [
    ['I. Ý thức tham gia học tập', [
        ['Đi học chuyên cần, đúng giờ, nghiêm túc và đủ điều kiện dự thi tất cả học phần',4],
        ['Tham gia câu lạc bộ học thuật và hoạt động học thuật, ngoại khóa',2],
        ['Đăng ký, thực hiện, báo cáo đề tài NCKH đúng tiến độ hoặc dự kỳ thi sinh viên giỏi các cấp',2],
        ['Không vi phạm quy chế thi và kiểm tra',6],
        ['Được tập thể lớp công nhận có tinh thần vượt khó, phấn đấu vươn lên trong học tập',2],
        ['Điểm trung bình chung học kỳ',4]]],
    ['II. Ý thức chấp hành nội quy, quy chế trong nhà trường', [
        ['Chấp hành văn bản chỉ đạo của ngành, cấp trên và ĐHĐN được triển khai trong nhà trường',6],
        ['Tham gia đầy đủ, đạt yêu cầu các cuộc vận động và sinh hoạt chính trị theo quy định',4],
        ['Chấp hành nội quy, quy chế và quy định của nhà trường',10],
        ['Đóng học phí và các khoản thu khác đầy đủ, đúng hạn',5]]],
    ['III. Hoạt động chính trị – xã hội, văn nghệ, thể thao, phòng chống tội phạm và tệ nạn xã hội', [
        ['Tham gia đầy đủ, đạt yêu cầu Tuần sinh hoạt công dân sinh viên đầu khóa, năm học và cuối khóa',10],
        ['Tham gia đầy đủ, nghiêm túc hoạt động chính trị, xã hội, văn hóa, văn nghệ, thể thao do trường và ĐHĐN tổ chức, điều động',6],
        ['Tham gia hoạt động công ích, tình nguyện và công tác xã hội trong nhà trường',2],
        ['Tuyên truyền, phòng chống tội phạm và các tệ nạn xã hội',2]]],
    ['IV. Ý thức công dân trong quan hệ với cộng đồng', [
        ['Chấp hành, tuyên truyền chủ trương của Đảng, chính sách, pháp luật của Nhà nước',4],
        ['Tham gia bảo hiểm y tế bắt buộc',10],
        ['Chấp hành, tuyên truyền quy định về an toàn giao thông và văn hóa giao thông',5],
        ['Tham gia hoạt động xã hội có thành tích được ghi nhận, biểu dương, khen thưởng',4],
        ['Chia sẻ, giúp đỡ người gặp khó khăn, hoạn nạn',2]]],
    ['V. Công tác cán bộ lớp, đoàn thể, tổ chức trong trường hoặc thành tích trong học tập, rèn luyện', [
        ['Có ý thức, uy tín và hoàn thành tốt nhiệm vụ quản lý lớp, chức vụ Đảng, Đoàn, Hội và tổ chức khác trong trường',3],
        ['Có kỹ năng tổ chức, quản lý lớp, các tổ chức Đảng, Đoàn, Hội và tổ chức khác trong trường',2],
        ['Hỗ trợ và tham gia tích cực hoạt động chung của lớp, tập thể, khoa, trường và Đại học Đà Nẵng',3],
        ['Đạt thành tích trong học tập, rèn luyện được tặng bằng khen, giấy khen, chứng nhận hoặc thư khen các cấp',2]]]
];
const TT40 = [
    ['I. Chấp hành pháp luật và nội quy, quy chế', [
        ['Chấp hành pháp luật, văn bản chỉ đạo của Bộ, ngành; chấp hành nội quy, quy chế của nhà trường', 25]]],
    ['II. Trách nhiệm, tinh thần, thái độ trong học tập', [
        ['Thái độ học tập, nghiên cứu khoa học; tinh thần khi tham gia kỳ thi, cuộc thi; tinh thần vượt khó, vươn lên', 20]]],
    ['III. Hoạt động chính trị – xã hội, văn hóa, văn nghệ, thể thao, phòng chống tội phạm và tệ nạn xã hội', [
        ['Tham gia hoạt động rèn luyện; công ích, tình nguyện, công tác xã hội; tuyên truyền phòng chống tội phạm, tệ nạn', 20]]],
    ['IV. Trách nhiệm công dân trong quan hệ cộng đồng', [
        ['Tuyên truyền chủ trương, chính sách, pháp luật; hoạt động xã hội được ghi nhận, biểu dương, khen thưởng', 15]]],
    ['V. Công tác cán bộ lớp, đoàn thể, tổ chức khác hoặc thành tích', [
        ['Hoàn thành nhiệm vụ quản lý lớp, Đảng, Đoàn, Hội; hỗ trợ hoạt động chung; thành tích nghiên cứu, cuộc thi, sáng kiến, khởi nghiệp', 20]]],
];

// Mã từng ý là p<mục>_<ý>, giữ như phiếu đã lưu trên máy sinh viên từ bản trước.
const build = (list) => list.map(([title, items], i) => ({
    title, max: items.reduce((a, [, max]) => a + max, 0), items: items.map(([label, max], j) => ({ id: `p${i}_${j}`, label, max })),
}));

export const RUBRICS = {
    tt40: {
        id: 'tt40', name: 'Thông tư 40/2026', form: 'Theo Thông tư 40/2026/TT-BGDĐT',
        bands: [[90, 'Xuất sắc'], [80, 'Tốt'], [70, 'Khá'], [50, 'Trung bình'], [0, 'Yếu']], groups: build(TT40),
    },
    b01: {
        id: 'b01', name: 'Phiếu B01.QT824-02', form: 'B01.QT824-02',
        bands: [[90, 'Xuất sắc'], [80, 'Tốt'], [65, 'Khá'], [50, 'Trung bình'], [35, 'Yếu'], [0, 'Kém']], groups: build(B01),
    },
};

// Thứ tự khớp giá trị 0–4 đã lưu trong phiếu.
export const DISCIPLINES = ['Không', 'Khiển trách', 'Cảnh cáo', 'Đình chỉ', 'Buộc thôi học'];

/** Học kỳ từ năm học 2026–2027 kết thúc sau 30/6/2026 nên mặc định dùng khung mới. */
export function defaultRubric(academicYear) {
    return Number(String(academicYear || '').slice(0, 4)) >= 2026 ? 'tt40' : 'b01';
}

export function rubricItems(rubricId) {
    return RUBRICS[rubricId].groups.flatMap((g, i) => g.items.map((it) => ({ ...it, group: i })));
}

export function bandOf(rubricId, total, discipline = 0) {
    const { bands } = RUBRICS[rubricId];
    if (Number(discipline) >= 3) return 'Không đánh giá';
    const raw = bands.find(([min]) => total >= min)[1];
    const cap = Number(discipline) === 1 ? 'Khá' : Number(discipline) === 2 ? 'Trung bình' : null;
    if (!cap) return raw;
    const names = bands.map((b) => b[1]);
    return names[Math.max(names.indexOf(raw), names.indexOf(cap))];
}

/** scores: {itemId: số}. Bỏ trống khác 0: complete=false khi còn ô chưa chấm. */
export function scoreForm(rubricId, scores = {}, discipline = 0) {
    let total = 0;
    let filled = 0;
    const items = rubricItems(rubricId);
    const groups = RUBRICS[rubricId].groups.map(() => 0);
    for (const it of items) {
        const raw = scores[it.id];
        if (raw === '' || raw === null || raw === undefined) continue;
        const v = Math.min(it.max, Math.max(0, Math.round(Number(raw)) || 0));
        filled += 1;
        total += v;
        groups[it.group] = groups[it.group] + v;
    }
    return { total, groups, filled, count: items.length, complete: filled === items.length, band: filled ? bandOf(rubricId, total, discipline) : null };
}

export const ACTIVITY_TYPES = [
    { id: 'academic', label: 'Học thuật, nghiên cứu', icon: 'flask-conical', b01: 'p0_2', cv: 'Nghiên cứu và học thuật' },
    { id: 'club', label: 'Câu lạc bộ', icon: 'users', b01: 'p0_1', cv: 'Hoạt động' },
    { id: 'volunteer', label: 'Tình nguyện, công ích', icon: 'heart-handshake', b01: 'p2_2', cv: 'Hoạt động' },
    { id: 'culture', label: 'Văn nghệ, thể thao', icon: 'music', b01: 'p2_1', cv: 'Hoạt động' },
    { id: 'civic', label: 'Sinh hoạt công dân, tuyên truyền', icon: 'landmark', b01: 'p2_0', cv: '' },
    { id: 'community', label: 'Hoạt động cộng đồng được ghi nhận', icon: 'hand-heart', b01: 'p3_3', cv: 'Hoạt động' },
    { id: 'leader', label: 'Cán bộ lớp, Đoàn, Hội', icon: 'flag', b01: 'p4_0', cv: 'Vai trò và trách nhiệm' },
    { id: 'award', label: 'Khen thưởng, giải thưởng', icon: 'trophy', b01: 'p4_3', cv: 'Thành tích' },
    { id: 'teaching', label: 'Kiến tập, thực tập sư phạm', icon: 'presentation', b01: '', cv: 'Kinh nghiệm giảng dạy' },
    { id: 'certificate', label: 'Chứng chỉ', icon: 'badge-check', b01: '', cv: 'Chứng chỉ' },
];

/** Gợi ý điểm cho phiếu B01 từ GPA học kỳ và hoạt động đã lưu. Sinh viên vẫn phải tự xem lại. */
export function suggestB01(semesterGpa, activities = []) {
    const out = {};
    if (semesterGpa !== null && semesterGpa !== undefined) out.p0_5 = semesterGpa >= 3.2 ? 4 : semesterGpa >= 2 ? 2 : 0;
    const max = Object.fromEntries(rubricItems('b01').map((i) => [i.id, i.max]));
    for (const a of activities) {
        const t = ACTIVITY_TYPES.find((x) => x.id === a.type);
        if (t?.b01) out[t.b01] = max[t.b01];
    }
    return out;
}
