/** Mẫu đơn và thư: các ô cần điền, lời văn dựng từ các ô đó. Chỉ tính toán, không đụng tới máy. */
const day = (iso) => (iso ? iso.split('-').reverse().join('/') : '…/…/……');
const or = (v, blank = '………') => (v || '').trim() || blank;
const low = (s) => { const t = (s || '').trim().replace(/[.\s]+$/, ''); return /^\p{Lu}\p{Ll}/u.test(t) ? t[0].toLowerCase() + t.slice(1) : t; };
const range = (v) => (v.to && v.to !== v.from ? `từ ngày ${day(v.from)} đến hết ngày ${day(v.to)}` : `ngày ${day(v.from)}`);
const course = { k: 'course', label: 'Học phần', type: 'course' };
const who = { k: 'to', label: 'Gửi thầy, cô', ph: 'Nguyễn Văn An' };
const reason = (ph) => ({ k: 'why', label: 'Lý do', type: 'area', ph, need: true });
const sir = (v) => `Thầy/Cô ${or(v.to, '')}`.trim();

/** don: đơn in ra ký tên. thu: thư điện tử. */
export const LETTERS = [
    { id: 'nghi-hoc', kind: 'don', icon: 'calendar-off', title: 'Xin nghỉ một buổi học', name: 'ĐƠN XIN NGHỈ HỌC', fields: [course, who, { k: 'from', label: 'Nghỉ từ ngày', type: 'date', need: true }, { k: 'to2', label: 'Đến hết ngày', type: 'date' }, reason('Bị sốt, có giấy khám của trạm y tế'), { k: 'proof', label: 'Giấy tờ kèm theo', ph: 'Giấy khám bệnh' }],
        dear: (v) => `${sir(v)}${v.course ? `, giảng viên học phần ${v.course}` : ''}`,
        body: (v) => `Nay em làm đơn này kính xin Thầy/Cô cho em được nghỉ học${v.course ? ` học phần ${v.course}` : ''} ${range({ from: v.from, to: v.to2 })}.\nLý do: ${or(low(v.why))}.\nEm xin hứa sẽ mượn vở chép bài, tự học lại nội dung đã nghỉ và nộp đủ bài tập Thầy/Cô giao.${v.proof ? `\nGiấy tờ kèm theo: ${v.proof}.` : ''}\nKính mong Thầy/Cô xem xét và chấp thuận.` },
    { id: 'vang-hoat-dong', kind: 'don', icon: 'user-x', title: 'Xin vắng sinh hoạt, hoạt động', name: 'ĐƠN XIN VẮNG MẶT', fields: [{ ...who, label: 'Gửi giảng viên đồng hành' }, { k: 'what', label: 'Hoạt động', ph: 'Sinh hoạt lớp tháng 1', need: true }, { k: 'from', label: 'Ngày', type: 'date', need: true }, reason('Trùng lịch thi học phần khác')],
        dear: (v) => `${sir(v)}, giảng viên đồng hành`,
        body: (v) => `Nay em làm đơn này xin phép được vắng mặt tại hoạt động "${or(v.what)}" ngày ${day(v.from)}.\nLý do: ${or(low(v.why))}.\nEm sẽ liên hệ ban cán sự lớp để nắm nội dung đã triển khai và thực hiện đầy đủ.\nKính mong Thầy/Cô xem xét và chấp thuận.` },
    { id: 'de-nghi', kind: 'don', icon: 'file-text', title: 'Đơn đề nghị tự viết', name: 'ĐƠN ĐỀ NGHỊ', fields: [{ k: 'to', label: 'Kính gửi', ph: 'Phòng Công tác sinh viên', need: true }, { k: 'what', label: 'Về việc', ph: 'xin xác nhận thời gian học tập', need: true }, reason('Bổ sung hồ sơ xin học bổng'), { k: 'proof', label: 'Giấy tờ kèm theo' }],
        dear: (v) => or(v.to), body: (v) => `Nay em làm đơn này kính đề nghị ${or(v.to)} xem xét việc: ${or(low(v.what))}.\nLý do: ${or(low(v.why))}.${v.proof ? `\nGiấy tờ kèm theo: ${v.proof}.` : ''}\nEm cam đoan nội dung trên là đúng sự thật. Kính mong được xem xét, giải quyết.` },
    { id: 'hoi-diem', kind: 'thu', icon: 'badge-help', title: 'Hỏi lại điểm thành phần', fields: [{ ...course, need: true }, who, { k: 'part', label: 'Cột điểm', ph: 'điểm giữa kỳ', need: true }, { k: 'why', label: 'Điều em muốn hỏi', type: 'area', ph: 'Điểm trên hệ thống khác điểm Thầy/Cô đã công bố ở lớp', need: true }],
        subject: (v) => `Hỏi về ${or(v.part, 'điểm thành phần')}, học phần ${or(v.course)}`,
        body: (v) => `Em viết thư này để hỏi về ${or(v.part)} của học phần ${or(v.course)}.\n${or((v.why || '').trim().replace(/[.\s]+$/, ''))}.\nThầy/Cô vui lòng xem lại giúp em khi có thời gian. Nếu cần em gửi thêm bài làm hoặc đến gặp trực tiếp, em xin theo lịch của Thầy/Cô.` },
    { id: 'nop-muon', kind: 'thu', icon: 'clock-alert', title: 'Xin nộp bài muộn', fields: [course, who, { k: 'what', label: 'Bài cần nộp', ph: 'Tiểu luận cuối kỳ', need: true }, { k: 'from', label: 'Hạn ban đầu', type: 'date' }, { k: 'to2', label: 'Xin nộp vào', type: 'date', need: true }, reason('Máy tính hỏng, đang sửa')],
        subject: (v) => `Xin gia hạn nộp ${or(low(v.what), 'bài')}${v.course ? `, học phần ${v.course}` : ''}`,
        body: (v) => `Em viết thư này xin phép được nộp ${or(low(v.what))}${v.course ? ` của học phần ${v.course}` : ''} vào ngày ${day(v.to2)}${v.from ? `, thay cho hạn ngày ${day(v.from)}` : ''}.\nLý do: ${or(low(v.why))}.\nEm xin lỗi vì sự chậm trễ và cam kết nộp đúng ngày trên. Nếu bị trừ điểm theo quy định của lớp, em xin chấp nhận.` },
    { id: 'hen-gap', kind: 'thu', icon: 'calendar-clock', title: 'Xin gặp thầy cô', fields: [who, { k: 'what', label: 'Nội dung cần trao đổi', type: 'area', ph: 'Hướng chọn đề tài khóa luận', need: true }, { k: 'when', label: 'Giờ em có thể đến', ph: 'chiều thứ Ba hoặc sáng thứ Năm' }],
        subject: () => 'Xin lịch gặp Thầy/Cô',
        body: (v) => `Em viết thư này xin được gặp Thầy/Cô để trao đổi về: ${or(low(v.what))}.\n${v.when ? `Em có thể đến vào ${low(v.when)}. Nếu giờ này không tiện, em xin theo lịch của Thầy/Cô.` : 'Em xin theo lịch thuận tiện của Thầy/Cô.'}` },
    { id: 'huong-dan', kind: 'thu', icon: 'graduation-cap', title: 'Xin thầy cô hướng dẫn đề tài', fields: [who, { k: 'kind', label: 'Loại đề tài', ph: 'khóa luận tốt nghiệp', need: true }, { k: 'what', label: 'Đề tài dự kiến', ph: 'Dạy học chủ đề mạng máy tính qua dự án', need: true }, { k: 'why', label: 'Vì sao chọn đề tài, đã chuẩn bị gì', type: 'area', ph: 'Em đã đọc một số tài liệu về dạy học dự án và thử một tiết ở trường thực tập' }],
        subject: (v) => `Xin hướng dẫn ${or(low(v.kind), 'đề tài')}`,
        body: (v) => `Em đang chuẩn bị làm ${or(low(v.kind))} và dự kiến chọn đề tài "${or(v.what)}".${v.why ? `\n${v.why.trim().replace(/[.\s]+$/, '')}.` : ''}\nEm rất mong được Thầy/Cô nhận hướng dẫn. Nếu Thầy/Cô đồng ý, em xin gửi đề cương sơ bộ và đến gặp để nghe góp ý.` },
    { id: 'gioi-thieu', kind: 'thu', icon: 'mail', title: 'Nhờ viết thư giới thiệu', fields: [who, { k: 'what', label: 'Dùng để', ph: 'xin học bổng trao đổi sinh viên', need: true }, { k: 'from', label: 'Cần trước ngày', type: 'date' }, { k: 'why', label: 'Thầy cô biết em qua', ph: 'Học phần Lý luận dạy học, học kỳ 1' }],
        subject: () => 'Nhờ Thầy/Cô viết thư giới thiệu',
        body: (v) => `Em đang chuẩn bị hồ sơ để ${or(low(v.what))} và cần một thư giới thiệu.${v.why ? ` Em từng được Thầy/Cô dạy, hướng dẫn qua: ${low(v.why)}.` : ''}\nEm kính nhờ Thầy/Cô viết giúp em thư này${v.from ? `, nếu được thì trước ngày ${day(v.from)}` : ''}. Em gửi kèm CV và bảng điểm để Thầy/Cô tiện tham khảo.\nNếu Thầy/Cô không tiện, em hoàn toàn hiểu ạ.` },
    { id: 'xin-viec', kind: 'thu', icon: 'briefcase', title: 'Thư xin việc, xin thực tập', fields: [{ k: 'to', label: 'Nơi nhận', ph: 'Ban Giám hiệu Trường THPT A', need: true }, { k: 'what', label: 'Vị trí', ph: 'giáo viên Tin học', need: true }, { k: 'why', label: 'Điểm mạnh, kinh nghiệm', type: 'area', ph: 'Em đã thực tập 8 tuần tại trường THPT, dạy 12 tiết', need: true }, { k: 'when', label: 'Có thể bắt đầu', ph: 'từ tháng 7' }],
        hello: (v) => `Kính gửi ${or(v.to)},`, subject: (v, me) => `Ứng tuyển vị trí ${or(low(v.what))}${me.fullName ? `, ${me.fullName}` : ''}`,
        body: (v, me) => `Em là ${or(me.fullName)}, sinh viên${me.major ? ` ngành ${me.major},` : ''} Trường Đại học Sư phạm, Đại học Đà Nẵng. Em viết thư này để ứng tuyển vị trí ${or(low(v.what))}.\n${or((v.why || '').trim().replace(/[.\s]+$/, ''))}.\nEm gửi kèm CV và bảng điểm.${v.when ? ` Em có thể bắt đầu ${low(v.when)}.` : ''} Rất mong có dịp được trao đổi trực tiếp với Quý đơn vị.`, intro: false },
    { id: 'cam-on', kind: 'thu', icon: 'heart', title: 'Thư cảm ơn', fields: [who, { k: 'what', label: 'Cảm ơn về', ph: 'đã hướng dẫn em trong đợt thực tập', need: true }, { k: 'why', label: 'Điều em nhớ nhất', type: 'area', ph: 'Lời khuyên của Thầy/Cô về cách đặt câu hỏi cho học sinh' }],
        subject: () => 'Lời cảm ơn', body: (v) => `Em viết thư này để cảm ơn Thầy/Cô ${or(low(v.what))}.${v.why ? `\nĐiều em nhớ nhất là: ${low(v.why)}.` : ''}\nEm kính chúc Thầy/Cô nhiều sức khỏe và niềm vui trong công việc.` },
];

export const letterOf = (id) => LETTERS.find((l) => l.id === id) || null;
/** Các ô bắt buộc còn trống. */
export const missing = (l, v) => l.fields.filter((f) => f.need && !(v[f.k] || '').trim()).map((f) => f.label);

/** Thư dạng chữ: tiêu đề và nội dung, dán thẳng vào hộp thư. */
export function mailOf(l, v, me = {}, body = '') {
    const hello = l.hello?.(v, me) || `Kính gửi ${sir(v)},`;
    const intro = l.intro === false || !me.fullName ? '' : `Em là ${me.fullName}${me.studentId ? `, mã sinh viên ${me.studentId}` : ''}${me.className ? `, lớp ${me.className}` : ''}.\n`;
    const sign = ['Em xin trân trọng cảm ơn.', '', or(me.fullName), me.studentId && `Mã sinh viên: ${me.studentId}`, me.className && `Lớp: ${me.className}`, me.phone && `Điện thoại: ${me.phone}`].filter((x) => x || x === '').join('\n');
    return { subject: l.subject(v, me), text: `${hello}\n\n${intro}${body || l.body(v, me)}\n\n${sign}` };
}
