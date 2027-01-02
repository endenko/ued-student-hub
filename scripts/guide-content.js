/* Nội dung trang Hướng dẫn. Mỗi ảnh có các bước: [chữ, chỗ cần khoanh trên màn hình].
 * scripts/make-guide.js đọc tệp này, chụp ảnh và ghi static/data/guide.json. Sửa chữ ở đây, không sửa tệp JSON. */
const click = (sel) => (p) => p.click(sel);
const fill = (values, then) => async (p) => { for (const [s, v] of Object.entries(values)) await p.fill(s, v); if (then) await then(p); };
const TABLE = 'Học kỳ 1 năm học 2026-2027\n31241022\tCấu trúc dữ liệu và giải thuật\t4\t8,1\tB+\n00101216\tTiếng Anh II\t4\t7,4\tB\n00101220\tXác suất thống kê\t3\t6,8\tC+';

const student = [
    { id: 'bat-dau', title: 'Bắt đầu lần đầu', route: 'dashboard', icon: 'rocket', why: 'Bốn bước, làm một lần. Không cần tài khoản.', pics: [
        { at: 'dashboard', fresh: true, h: 980, steps: [
            ['Bấm **Chọn ngành**, chọn khóa và ngành của bạn. App dùng nó để tính đúng quy chế.', '[data-start=who]'],
            ['Thêm thời khóa biểu: **Chọn ảnh** chụp trang QLHT, hoặc **Dán từ QLHT** nếu đang dùng máy tính.', '[data-start=tt-paste]'],
            ['Thêm bảng điểm theo cách tương tự.', '[data-start=gr-paste]'],
            ['Bấm **Bật nhắc** để điện thoại báo trước giờ học, giờ thi.', '[data-start=bell]'],
            ['Chưa có dữ liệu thì bấm **Xem thử**. App tạo một sinh viên mẫu, xóa lại được bất cứ lúc nào.', '[data-start=demo]'],
        ] }],
        tips: ['Điểm và lịch nằm trên máy bạn. Dùng cả điện thoại và máy tính thì xem bài Đồng bộ hai máy.'] },
    { id: 'cai-app', title: 'Cài app lên điện thoại', icon: 'smartphone', route: '', why: 'Cài xong thì mở được cả khi không có mạng và nhận được nhắc giờ.', pics: [], list: [
        '**Android:** mở [tệp cài đặt APK](https://github.com/endenko/ued-student-hub/releases/download/apk-thu-nghiem/ued-student-hub.apk) bằng Chrome trên điện thoại và tải về.',
        'Mở tệp vừa tải. Nếu máy hỏi, cho phép Chrome **cài ứng dụng từ nguồn này**, rồi bấm **Cài đặt**. Đây là bản thử nghiệm chưa lên Google Play nên máy sẽ hỏi như vậy.',
        'Mở app **Student Hub** và cho phép gửi thông báo.',
        '**iPhone:** mở trang web bằng Safari, bấm nút Chia sẻ, chọn **Thêm vào MH chính**. Bản này nhắc giờ được khi app đang mở.',
        '**Máy tính:** mở trang web bằng Chrome hoặc Edge, bấm biểu tượng cài đặt ở cuối thanh địa chỉ.',
    ], tips: ['Khi có bản mới, app báo ngay ở trang Tổng quan. Cài đè lên bản cũ, không cần gỡ, dữ liệu vẫn còn.'] },
    { id: 'hom-nay', title: 'Xem hôm nay học gì', route: 'dashboard', icon: 'home', why: 'Trang Tổng quan gom buổi học, lịch thi và hạn nộp của bảy ngày tới.', pics: [
        { at: 'dashboard', h: 880, steps: [
            ['Dải xanh cho biết hôm nay còn mấy buổi, vào lúc nào.', 'main .hero-blue'],
            ['Thẻ này là buổi học kế tiếp và phòng học.', 'main .card-yellow'],
            ['Chạm vào một dòng để xem phòng, giảng viên hoặc sửa.', '.ag-card .ag-row'],
            ['Bấm **Hạn nộp** để ghi bài tập, tiểu luận.', '[data-nav=reminders][data-add]'],
        ] }] },
    { id: 'lich-hoc', title: 'Nhập và xem thời khóa biểu', route: 'timetable', also: ['semesters'], icon: 'calendar-days', why: 'Nhập một lần cho cả học kỳ. App tự biết tuần nào có học, tuần nào nghỉ.', pics: [
        { at: 'ocr?type=timetable&paste=1', h: 640, top: 'main details:has(textarea)', steps: [
            ['Trên QLHT, mở thời khóa biểu, bôi đen cả bảng rồi chép. Dán vào ô này.', 'main details textarea'],
            ['Bấm **Đọc bảng**. App hiện các buổi đọc được để bạn soát, đúng thì bấm lưu.', 'main button:has-text("Đọc bảng")'],
        ] },
        { at: 'timetable', h: 780, steps: [
            ['Chạm vào một cột để xem tuần đó. Cột cao là tuần học nhiều.', '[data-week="14"]'],
            ['Thiếu buổi nào thì bấm **Thêm buổi học**.', '#btnAddClass'],
            ['Đổi cách xem: theo tuần, lưới giờ hoặc theo môn.', '[data-view=grid]'],
            ['Chạm vào buổi học để báo nghỉ, dời, đổi phòng, sửa hoặc ghi vắng.', '#ttBody .ag-row, .tt-list .ag-row'],
            ['Nghỉ lễ, nghỉ Tết thì bấm **Ngày nghỉ** và chọn từ ngày nào đến ngày nào.', '#btnDaysOff'],
        ] }], tips: ['Sắp tới ngày lễ có buổi học, app hỏi bạn có được nghỉ không. App không tự bỏ buổi học.', 'Bấm **Đồng bộ lịch** để đưa lịch vào Google Calendar hoặc lịch của iPhone.', 'Tuần 1 bị lệch ngày thì vào Quản lý học kỳ, sửa ngày bắt đầu tuần 1.'] },
    { id: 'quet-anh', title: 'Quét ảnh từ QLHT', route: 'ocr', icon: 'camera', why: 'Chụp màn hình hoặc chụp giấy, app tự đọc thành lịch và điểm.', pics: [
        { at: 'ocr', h: 700, steps: [
            ['Chọn loại ảnh. Không chắc thì để **Tự nhận loại ảnh**.', '[data-mode=auto]'],
            ['Bấm **Chọn ảnh** để lấy ảnh có sẵn, chọn được nhiều ảnh một lần.', 'main label:has-text("Chọn ảnh"):not(:has(label))'],
            ['Hoặc bấm **Chụp ảnh**. Giữ máy thẳng, đủ sáng, thấy hết bảng.', 'main label:has-text("Chụp ảnh"):not(:has(label))'],
        ] }], tips: ['Luôn soát lại kết quả trước khi lưu, nhất là mã phòng và điểm.', 'Ảnh chụp màn hình đọc đúng hơn ảnh chụp bằng máy ảnh. Dùng máy tính thì **Dán từ QLHT** là chắc nhất.', 'Phải chụp bằng máy ảnh thì bật sáng màn hình, để bảng đầy khung hình, thấy cả cột Thứ, giữ chắc tay.', 'Lần quét trước bị sai thì quét lại, app sửa các buổi cũ.', 'Lần quét đầu trên web tải khoảng 20 MB bộ đọc ảnh, nên dùng Wi-Fi.'] },
    { id: 'lich-thi', title: 'Lịch thi và hạn nộp', route: 'exams', also: ['reminders'], icon: 'clock-alert', why: 'Lịch thi, bài tập, tiểu luận nằm chung một danh sách theo ngày.', pics: [
        { at: 'exams', h: 920, steps: [
            ['Thêm một buổi thi: tên môn, ngày, giờ, phòng, số báo danh.', '#btnAddEx'],
            ['Thêm một hạn nộp bài.', '#btnAddTask'],
            ['Bấm **Cần đạt** để biết phải thi mấy điểm.', '[data-need]'],
            ['Thi hoặc nộp xong thì chạm vào ô tròn để đánh dấu.', '[data-toggle-ex]'],
        ] }] },
    { id: 'ghi-nhanh', title: 'Ghi nhanh một câu', route: 'quick', icon: 'zap', why: 'Gõ như nói, app tự tách việc, ngày giờ và môn học. Dùng được với cả tin nhắn dài của lớp.', pics: [
        { at: 'quick', h: 1010, act: async (p) => { await p.fill('#qkText', 'Nộp tiểu luận Tâm lý học thứ 6 tuần sau lúc 17h'); await p.waitForSelector('.qk-card'); }, steps: [
            ['Gõ hoặc dán nội dung. Mỗi dòng thành một mục.', '#qkText'],
            ['Chọn lại loại nếu app đoán chưa đúng: việc cần làm, lịch thi hay khoản chi.', '.qk-kinds'],
            ['Soát ngày và giờ, sửa ngay tại đây.', '[data-f=date]'],
            ['Bấm **Lưu**. Lưu nhầm thì bấm **Hoàn tác**.', '#qkSave'],
        ] }], tips: ['Trong Zalo hoặc Messenger: giữ tin nhắn, chọn **Chia sẻ**, chọn **Student Hub**. Cần cài app Android, hoặc cài bản web lên màn hình chính bằng Chrome.', 'Ô Ghi nhanh cũng có ở trang Tổng quan và trong ô tìm kiếm.', 'Câu bạn gõ được đọc ngay trên máy, không gửi lên máy chủ.', 'Trong **Nhắc nhở** bạn thêm được việc nhỏ bên trong và chọn lặp lại mỗi ngày, mỗi tuần, mỗi tháng.'] },
    { id: 'so-mon', title: 'Sổ môn học', route: 'courses', icon: 'notebook', why: 'Mỗi môn một trang: buổi tới, số tiết vắng, lịch thi, hạn nộp, ghi chú và tài liệu.', pics: [
        { at: 'courses?c=31241022', h: 900, steps: [
            ['Vào **Sổ môn học**, chọn một môn. Bốn ô đầu cho biết buổi tới, vắng, ngày thi và giờ đã tự học, chạm để mở.', 'main .kpi-pair'],
            ['Tính điểm thi cần đạt, xếp lịch ôn hoặc ôn thẻ nhớ của môn.', 'main [data-go=targets]'],
            ['Sau mỗi buổi, bấm **Ghi chú** để viết ý chính hoặc chụp bảng.', '#nNew'],
            ['Ghi chú xếp theo ngày, bấm **Sửa** để thêm hoặc xóa.', '.cr-note'],
        ] }], tips: ['Kéo xuống để thêm hạn nộp, lưu liên kết tài liệu và cách liên hệ giảng viên.', 'Trong Lịch học, chạm vào buổi học rồi bấm **Sổ môn học** cũng tới đây.'] },
    { id: 'bang-diem', title: 'Nhập và xem bảng điểm', route: 'grades', icon: 'graduation-cap', why: 'App tính điểm học kỳ và điểm tích lũy theo quy chế của Trường.', pics: [
        { at: 'grades?add=import', h: 700, act: fill({ '#impText': TABLE }), steps: [
            ['Vào **Bảng điểm**, bấm **Nhập điểm**, chọn **Dán bảng**. Chép bảng điểm trên QLHT rồi dán vào đây.', '#impText'],
            ['Hoặc chọn tệp Excel đã tải từ QLHT.', '#activeModal label:has-text("Chọn tệp")'],
            ['Dòng nào không ghi học kỳ thì được đưa vào học kỳ chọn ở đây.', '#impTerm'],
        ] },
        { at: 'grades', h: 860, steps: [
            ['Điểm tích lũy và số tín chỉ đã đạt.', 'main .hero-blue, main .grade-hero'],
            ['Chọn một học kỳ để xem riêng.', '#scope'],
            ['Lọc môn chưa đạt, môn dưới B hoặc môn học lại.', '[data-filter=fail]'],
            ['Chạm vào môn để sửa điểm.', '[data-edit-c]'],
        ] }], tips: ['So số trên app với QLHT. Lệch thì thường do thiếu môn hoặc môn học lại chưa ghi lần học.'] },
    { id: 'diem-thi', title: 'Phải thi mấy điểm', route: 'targets', icon: 'target', why: 'Nhập điểm quá trình, giữa kỳ rồi chọn điểm chữ mong muốn.', pics: [
        { at: 'targets', h: 760, act: async (p) => { await p.fill('[data-s="0"]', '8'); await p.fill('[data-s="1"]', '7'); await p.waitForTimeout(300); }, steps: [
            ['Nhập điểm quá trình.', '[data-s="0"]'],
            ['Nhập điểm giữa kỳ.', '[data-s="1"]'],
            ['Chọn điểm chữ bạn muốn. App báo điểm thi cần đạt ngay bên cạnh.', 'main [data-goal]'],
            ['Dòng trên cùng là điểm tích lũy nếu đạt hết các mức đã chọn.', '#forecast'],
        ] }], tips: ['Môn nào chia tỷ lệ khác thì sửa số phần trăm cạnh từng ô điểm.'] },
    { id: 'thu-diem', title: 'Thử điểm trước khi quyết định', route: 'simulator', icon: 'calculator', why: 'Xem học lại môn nào thì lợi nhất. Điểm thật không bị thay đổi.', pics: [
        { at: 'simulator', h: 760, act: async (p) => { await p.click('[data-tab=improvement]'); await p.waitForTimeout(300); await p.click('main [data-k]'); }, steps: [
            ['Chọn kiểu tính: mục tiêu, thử điểm, học lại hoặc điểm thi.', '[data-tab=improvement]'],
            ['Chọn điểm bạn nghĩ sẽ đạt khi học lại.', '[data-l="A"]'],
            ['Đánh dấu môn định học lại. Môn lợi nhất xếp trên cùng.', 'label:has([data-k])'],
        ] }] },
    { id: 'xep-tin-chi', title: 'Xếp tín chỉ cho các kỳ tới', route: 'planner', icon: 'sliders-horizontal', why: 'App chia các môn còn thiếu ra từng học kỳ đến khi tốt nghiệp.', pics: [
        { at: 'planner', h: 960, act: async (p) => { if (!await p.locator('#plProgram').isVisible()) await p.locator('main summary').first().click(); await p.waitForTimeout(300); }, steps: [
            ['Chọn chương trình đào tạo của bạn.', '#plProgram'],
            ['Kéo để chọn mỗi kỳ học bao nhiêu tín chỉ.', '#plTarget'],
            ['Mỗi cột là một học kỳ. Chạm để xem môn của kỳ đó.', '[data-bar="0"]'],
            ['Xem **Gợi ý môn** nên học lại hoặc cải thiện.', '[data-ptab=recommend]'],
        ] }], tips: ['Dùng mũi tên cạnh từng môn để chuyển sang kỳ khác.', 'Đây là kế hoạch của riêng bạn. Đăng ký thật vẫn làm trên QLHT.'] },
    { id: 'canh-bao', title: 'Cảnh báo học vụ và tốt nghiệp', route: 'warnings', also: ['roadmap', 'catalog'], icon: 'shield-alert', why: 'Biết sớm nguy cơ bị cảnh báo và còn thiếu gì để ra trường.', pics: [
        { at: 'warnings', h: 1040, steps: [
            ['Kết luận chung: có rủi ro nào hay không.', 'main h1'],
            ['Danh sách điều kiện tốt nghiệp. Tự đánh dấu chứng chỉ đã có.', 'label:has([data-grad=language])'],
            ['Mở kế hoạch tín chỉ để bù phần còn thiếu.', '[data-go=planner]'],
        ] }], tips: ['Kết quả dựa trên điểm bạn đã nhập. Quyết định chính thức là của Trường.'] },
    { id: 'thu-tuc', title: 'Thủ tục và mẫu đơn', route: 'procedures', icon: 'file-text', why: 'Mỗi thủ tục ghi rõ nộp ở đâu, cần giấy gì, mấy ngày có.', pics: [
        { at: 'procedures', h: 640, steps: [
            ['Gõ việc cần làm, không cần dấu.', '#q'],
            ['Hoặc chọn theo nhóm.', '[data-cat=hoc-vu]'],
            ['Chạm vào thủ tục để xem chi tiết.', '[data-id=giay-xac-nhan]'],
        ] },
        { at: 'procedures?id=giay-xac-nhan', h: 760, steps: [
            ['Làm đến đâu đánh dấu đến đó, lần sau mở lại vẫn còn.', 'label:has([data-step="0"])'],
            ['Giấy tờ cần chuẩn bị.', '.card:has(> .card-title:has-text("Cần chuẩn bị"))'],
        ] }] },
    { id: 'ren-luyen', title: 'Chấm điểm rèn luyện', route: 'conduct', also: ['conduct-review'], icon: 'clipboard-check', why: 'Tự chấm trên điện thoại, gửi lớp trưởng, giảng viên duyệt rồi in phiếu.', pics: [
        { at: 'conduct', as: 'an', h: 820, act: async (p) => { for (const [i, v] of [23, 18, 16, 14, 12].entries()) await p.fill(`[name=p${i}_0]`, String(v)); await p.waitForTimeout(400); }, top: '[name=p0_0]', lift: 190, steps: [
            ['Chọn học kỳ, mẫu phiếu và điền thông tin ở đầu trang. Sau đó nhập điểm từng mục, app không cho vượt mức tối đa.', '[name=p0_0]'],
        ] }, { at: 'conduct', as: 'an', h: 620, top: '[data-send]', lift: 150, steps: [
            ['Bấm **Gửi cho lớp trưởng**. App chép sẵn một liên kết, dán vào Zalo của lớp trưởng.', '[data-send]'],
            ['Xong thì in hoặc lưu PDF để nộp.', '#printSheet'],
        ] }], tips: ['Lớp trưởng mở liên kết là chấm được, không cần tài khoản.', 'Giảng viên duyệt rồi thì điểm khóa lại. Cần sửa thì nhờ giảng viên mở phiếu.'] },
    { id: 'cv', title: 'Hồ sơ năng lực và CV', route: 'portfolio', icon: 'id-card', why: 'Ghi hoạt động một lần, dùng cho cả điểm rèn luyện và CV.', pics: [
        { at: 'portfolio', as: 'an', cv: true, h: 860, steps: [
            ['Bấm **Thêm hoạt động**: tên, vai trò, ngày, kèm ảnh minh chứng.', '[data-add]'],
            ['Bấm **Gửi xin xác nhận** để cán bộ Trường duyệt. Kết quả hiện tại đây.', '#sendCv'],
        ] }, { at: 'portfolio', as: 'an', cv: true, h: 700, top: '#cv_skills', lift: 40, steps: [
            ['Điền vị trí mong muốn, liên hệ, kỹ năng.', '#cv_skills'],
            ['Chọn **Chỉ đưa các mục đã xác nhận** nếu nơi tuyển dụng cần chắc chắn.', 'label:has([name=onlyConfirmed])'],
            ['In hoặc lưu CV thành PDF. Mục đã duyệt có mã QR để kiểm tra.', '#printCv'],
        ] }] },
    { id: 'tro-ly', title: 'Hỏi trợ lý và phòng ban', route: 'assistant', icon: 'message-circle', why: 'Trợ lý trả lời ngay về điểm, lịch, quy định. Việc riêng thì hỏi phòng ban.', pics: [
        { at: 'assistant', h: 760, act: async (p) => { await p.click('[data-q="CPA của em bao nhiêu?"]'); await p.waitForTimeout(900); }, steps: [
            ['Gõ câu hỏi như nói chuyện bình thường.', '#msg'],
            ['Chạm vào nút dưới câu trả lời để mở đúng trang.', '[data-act]'],
            ['Chưa đủ thì bấm **Gửi câu hỏi** cho phòng ban. Có thể ẩn tên.', '#newTicket'],
        ] }], tips: ['Điểm của bạn được tính ngay trên máy, không gửi cho máy chủ hay AI.'] },
    { id: 'giang-vien', title: 'Nhắn và hẹn gặp giảng viên', route: 'support', icon: 'users', why: 'Cần đăng nhập bằng tài khoản Nhà trường cấp cho Student Hub.', pics: [
        { at: 'support', as: 'an', h: 900, steps: [
            ['Mở cuộc trao đổi để đọc trả lời của thầy cô.', 'details summary'],
            ['Việc thầy cô giao. Làm xong thì đánh dấu.', '.pt-task'],
            ['Viết trả lời rồi bấm **Gửi**.', '[data-reply] textarea'],
        ] }, { at: 'support', as: 'an', h: 620, top: '#book', steps: [
            ['Chọn một giờ còn trống của giảng viên.', '#sl'],
            ['Ghi việc cần gặp rồi bấm **Đặt giờ này**.', '#book .btn-primary'],
        ] }], tips: ['Không nhập mật khẩu QLHT vào Student Hub.'] },
    { id: 'diem-danh', title: 'Điểm danh sinh hoạt lớp', route: 'rollcall', icon: 'hand', why: 'Nhập mã giảng viên đang chiếu, không cần gọi tên từng người.', pics: [
        { at: 'rollcall', as: 'an', h: 640, steps: [
            ['Nhập 6 số trên màn hình của giảng viên.', '#rcForm [name=code]'],
            ['Bấm **Điểm danh**. Hiện **Bạn đã có mặt** là xong.', '#rcForm .btn-primary'],
        ] }], tips: ['Mã đổi sau mỗi 40 giây. Báo sai thì nhìn lại mã mới.', 'Các buổi đã đóng nằm bên dưới để bạn đối chiếu khi chấm rèn luyện.', 'Quên điện thoại hoặc hết pin thì nhờ giảng viên ghi có mặt giúp.'] },
    { id: 'khao-sat', title: 'Trả lời khảo sát', route: 'surveys', icon: 'clipboard-list', why: 'Góp ý cho giảng viên và Nhà trường ngay trong app.', pics: [
        { at: 'surveys', as: 'an', h: 560, steps: [
            ['Bấm vào khảo sát đang chờ. Có khảo sát mới thì chuông cũng báo.', '[data-sv]'],
        ] }, { at: 'surveys', as: 'an', h: 860, act: async (p) => { await p.click('[data-sv]:has-text("Góp ý")'); await p.waitForSelector('#svForm'); }, steps: [
            ['Xem khảo sát có ẩn danh không trước khi trả lời.', '.sv-paper .ok-strip'],
            ['Chọn mức, chọn ý, rồi bấm **Gửi câu trả lời**. Câu có dấu sao thì cần trả lời.', '.sv-scale'],
        ] }], tips: ['Khảo sát ẩn danh chỉ ghi là bạn đã trả lời, không ghi bạn trả lời gì, nên gửi rồi thì không sửa được.', 'Khảo sát có tên thì sửa được tới khi đóng.', 'Viết dở thì app giữ nháp trên máy.'] },
    { id: 'su-kien', title: 'Đăng ký hoạt động, sự kiện', route: 'events', icon: 'calendar-heart', why: 'Đăng ký trong app, điểm danh tại chỗ. Dự xong thì hoạt động tự vào Hồ sơ năng lực.', pics: [
        { at: 'events', as: 'an', h: 860, steps: [
            ['Chọn **Sắp tới**, **Tôi đăng ký** hoặc **Đã dự**.', '[data-list=mine]'],
            ['Chạm vào một hoạt động để xem và đăng ký. Trùng giờ học hay giờ thi thì app báo trước.', '.ev-row'],
        ] }, { at: 'events', as: 'an', h: 860, act: async (p) => { await p.click('.ev-row:has-text("Nghiệp vụ")'); await p.waitForSelector('#evCode'); }, steps: [
            ['Tới nơi, nhập 6 số ban tổ chức đang chiếu, hoặc quét mã QR bằng máy ảnh.', '#evCode [name=code]'],
            ['Bấm **Điểm danh**.', '#evCode .btn-primary'],
            ['Không đi được thì hủy để nhường chỗ.', '[data-do=leave]'],
        ] }], tips: ['Hết chỗ thì bạn vào danh sách chờ. Có chỗ trống, app báo và chuyển bạn vào theo thứ tự.', 'Chưa đăng ký mà có mặt vẫn điểm danh được.', 'Đã dự mà chưa được ghi nhận thì nhờ ban tổ chức ghi bổ sung.'] },
    { id: 'thong-bao', title: 'Xem thông báo', route: 'inbox', icon: 'bell', why: 'Lời nhắc, cảnh báo học vụ và tin của thầy cô nằm chung một chỗ. Bấm hình chuông ở góc trên để mở, số trên chuông là số tin chưa đọc.', pics: [
        { at: 'inbox', as: 'an', h: 1420, steps: [
            ['Bấm vào một tin để mở đúng chỗ cần xem.', '#inboxList .nt-main'],
            ['Phần **Sắp báo** cho biết điện thoại sẽ báo gì, lúc nào.', '.card:has(#ntOn) .card-title'],
        ] }], tips: ['Việc cần làm có nút **Đã xong** và **Nhắc lại sau 1 giờ**, cả trong app lẫn trên thanh thông báo.', 'Xong hoặc xóa một việc thì lời nhắc của việc đó tự mất.', 'Tin của thầy cô không hiện nội dung ra màn hình khóa.'] },
    { id: 'nhac-gio', title: 'Bật và chỉnh giờ báo', route: 'settings', icon: 'bell-ring', why: 'Điện thoại báo trước giờ học, giờ thi, hạn nộp và khi thầy cô trả lời.', pics: [
        { at: 'settings?at=notify', h: 1000, top: '#notify', steps: [
            ['Vào **Cá nhân**, phần Thông báo, bấm **Bật thông báo** rồi chọn Cho phép.', '#btnToggleNotif'],
            ['Bỏ chọn loại nào không muốn nhận.', '[data-np="kind:class"]'],
            ['Chọn báo trước giờ vào lớp 15 phút, 30 phút hoặc 1 giờ.', '[data-class-lead="30m"]'],
            ['Đặt giờ nhận tóm tắt buổi sáng và báo trước việc ngày mai.', '[data-nt=morning]'],
            ['Đặt giờ yên tĩnh. Lời nhắc rơi vào giờ này được báo sớm lên trước đó.', '[data-nt=quietFrom]'],
            ['Bấm **Gửi thử một thông báo**. Máy phải hiện một thông báo.', '#btnTestNotif'],
        ] }], tips: ['Android 14 trở lên có thể hỏi thêm quyền Chuông báo và lời nhắc. Cho phép thì mới báo đúng phút.', 'App Android hỏi tin của thầy cô khoảng mỗi giờ khi đang đóng, máy bật tiết kiệm pin thì có thể muộn hơn.', 'Không thấy báo: vào Cài đặt của điện thoại, mục Pin, cho Student Hub chạy không giới hạn.', 'Trên trình duyệt, thông báo chỉ hiện khi trang còn mở.'] },
    { id: 'man-hinh-chinh', title: 'Lịch trên màn hình chính', route: 'settings', icon: 'layout-grid', why: 'Xem buổi học kế tiếp mà không cần mở app. Chỉ có trên bản cài Android.', pics: [], list: [
        'Vào **Cá nhân**, phần Giao diện, bấm **Thêm** ở dòng **Lịch trên màn hình chính**.',
        'Máy hỏi thì chọn **Thêm vào màn hình chính**.',
        'Máy không hỏi: giữ ngón tay trên chỗ trống của màn hình chính, chọn **Tiện ích**, tìm **Student Hub** rồi kéo ra.',
        'Chạm vào ô lịch để mở app.',
    ], tips: ['Ô này hiện ba việc sắp tới, hết việc hôm nay thì chuyển sang ngày kế tiếp. Máy làm mới khoảng nửa giờ một lần.', 'App ghi sẵn lịch cho 14 ngày. Lâu không mở app thì mở một lần để cập nhật.'] },
    { id: 'tu-hoc', title: 'Tự học, chuyên cần, học phí', route: 'study', also: ['study/pomodoro', 'study/attendance', 'study/tuition'], icon: 'timer', why: 'Bấm giờ học, đếm số tiết đã vắng, dự toán học phí.', pics: [
        { at: 'study?tab=attendance', h: 760, steps: [
            ['Chọn công cụ ở hàng này. Vuốt ngang để thấy hết.', '[data-tab=attendance]'],
            ['Nghỉ buổi nào thì bấm **Vắng 1 buổi**. App báo khi gần chạm mức tối đa.', '[data-abs-quick]'],
        ] }] },
    { id: 'on-thi', title: 'Kế hoạch ôn thi', route: 'study', tab: 'exam_prep', icon: 'sparkles', why: 'App chia buổi ôn vào giờ bạn rảnh, môn thi trước được ôn trước.', pics: [
        { at: 'study?tab=exam_prep', h: 980, steps: [
            ['Đặt số giờ muốn ôn cho từng môn. Môn nào không cần thì để 0.', '[data-hours]'],
            ['Chọn buổi trong ngày bạn học được.', '.rv-set .row'],
            ['Có giờ làm thêm hay câu lạc bộ thì khai ở **Giờ bận riêng** để app tránh ra.', '#rvBusy'],
            ['Bấm **Xếp lịch ôn**.', '#rvPlan'],
        ] }, { at: 'study?tab=exam_prep', h: 640, top: '#rvList', act: async (p) => { await p.click('#rvPlan'); await p.waitForSelector('#rvList [data-done]'); }, steps: [
            ['Ôn xong buổi nào thì chạm ô vuông. Số giờ đã ôn được trừ vào lần xếp sau.', '#rvList [data-done]'],
        ] }], tips: ['Lỡ vài buổi thì bấm **Xếp lại**, app chia phần còn thiếu vào những ngày còn lại.', 'Buổi ôn hiện trong Tổng quan và được nhắc trước 30 phút nếu đã bật nhắc.'] },
    { id: 'the-nho', title: 'Thẻ nhớ tự nhắc ôn', route: 'study', tab: 'flashcards', icon: 'layers', why: 'Thẻ đã nhớ thì lâu mới hỏi lại, thẻ quên thì hỏi lại ngay.', pics: [
        { at: 'study?tab=flashcards', h: 940, act: async (p) => { await p.click('#fcFlipBox'); await p.waitForSelector('#btnFcKnow'); }, steps: [
            ['Đọc câu hỏi, tự trả lời rồi chạm vào thẻ để xem đáp án.', '#fcFlipBox'],
            ['Chưa nhớ thì thẻ quay lại trong hôm nay.', '#btnFcAgain'],
            ['Nhớ thì thẻ hẹn sau 1 ngày, rồi 3, 8, 20 ngày. Rất dễ thì hẹn xa hơn.', '#btnFcKnow'],
        ] }], tips: ['Bấm **Nhập nhanh nhiều thẻ** để dán cả danh sách từ vựng, định nghĩa.'] },
    { id: 'nhom', title: 'Chia việc bài tập nhóm', route: 'team', icon: 'users-round', why: 'Ai làm gì, hạn ngày nào. Việc của bạn tự vào Nhắc nhở.', pics: [
        { at: 'team', h: 900, act: async (p) => {
            await p.evaluate(async () => { const d = await import('/static/app/db.js'); const t = (id, x, who, due, done) => ({ id, t: x, who, due, done, gone: false, at: 1 }); await d.putItem('teams', { teamId: 'tm_mau', name: 'Tiểu luận Giáo dục học', course: '', due: '2026-12-04', me: 'An', members: ['An', 'Lan', 'Minh'], at: 1, tasks: [t('a', 'Tìm tài liệu', 'Lan', '2026-11-20', true), t('b', 'Viết phần mở đầu', 'An', '2026-11-25', false), t('c', 'Làm slide', 'Minh', '2026-12-01', false)] }); location.hash = '#team?id=tm_mau'; });
            await p.waitForSelector('.tm-task'); await p.waitForTimeout(500);
        }, steps: [
            ['Ghi từng việc, chọn người làm và hạn rồi bấm **Thêm**.', '#taskForm'],
            ['Bấm **Gửi cho nhóm**, gửi liên kết vào nhóm chat. Bạn mở ra là có cùng danh sách.', '#tmShare'],
            ['Xong việc nào thì đánh dấu việc đó.', '.tm-check'],
        ] }], tips: ['Mỗi máy giữ một bản, không tự cập nhật. Sửa xong thì gửi lại liên kết, việc nào sửa sau cùng thì lấy bản đó.', 'Liên kết chứa tên nhóm, tên thành viên và danh sách việc. Chỉ gửi cho người trong nhóm.'] },
    { id: 'gio-ranh', title: 'Tìm giờ rảnh chung', route: 'free', icon: 'calendar-search', why: 'So lịch của cả nhóm để chọn giờ họp hoặc học chung.', pics: [
        { at: 'free', h: 900, steps: [
            ['Bấm **Gửi giờ rảnh của tôi**, gửi liên kết vào nhóm Zalo hoặc cho bạn quét mã.', '#frShare'],
            ['Bạn bè gửi lại liên kết của họ. Chạm vào liên kết, hoặc dán vào đây.', '#frAdd'],
            ['Phần xanh là lúc mọi người cùng rảnh. Chạm vào một khung giờ để đặt lịch họp.', '[data-pick]'],
        ] }], tips: ['Liên kết chỉ có tên bạn đặt và giờ bận hay rảnh, không có tên môn, phòng hay điểm.', 'Lịch của bạn bè dùng được bốn tuần, sau đó nhờ họ gửi lại.'] },
    { id: 'thuc-tap', title: 'Sổ thực tập sư phạm', route: 'practice', icon: 'presentation', why: 'Ghi từng buổi dự giờ, tập giảng, lên lớp, chủ nhiệm để cuối đợt viết báo cáo.', pics: [
        { at: 'practice', h: 820, steps: [
            ['Bấm **Ghi một buổi**, viết điều học được và điều cần sửa.', '#pNew'],
            ['Nhập trường, giáo viên hướng dẫn và số tiết khoa yêu cầu.', '#pSet'],
            ['Bốn ô này đếm số tiết đã làm.', 'main .kpi-pair'],
            ['In hoặc lưu PDF cả sổ.', '#pPrint'],
        ] }], tips: ['Đây là bản tự ghi, không thay mẫu báo cáo của khoa.', 'Đừng ghi họ tên học sinh.'] },
    { id: 'giao-an', title: 'Soạn giáo án và tập giảng', route: 'lessons', icon: 'clipboard-pen', why: 'Khung có sẵn theo Công văn 5512 cho THCS, THPT và Công văn 2345 cho tiểu học.', pics: [
        { at: 'lessons?id=demo_l1', h: 900, steps: [
            ['Vào **Giáo án, tập giảng**, chọn cấp học để tạo giáo án mới rồi điền từng ô. App tự lưu.', '[data-k=title]'],
            ['Tải **Tệp Word** để nộp hoặc chỉnh thêm, hoặc bấm **In**.', '#lWord'],
            ['Bấm **Tập giảng** để đứng lớp thử theo đồng hồ.', '#lRun'],
        ] },
        { at: 'lessons?id=demo_l1&run=1', h: 760, steps: [
            ['Đồng hồ đếm ngược theo số phút của hoạt động. Quá giờ thì số chuyển sang dấu cộng.', '#rClock'],
            ['Bấm **Bắt đầu**, dạy xong phần này thì bấm **Hoạt động sau**.', '#rNext'],
            ['Lời bạn đã soạn hiện chữ to bên dưới.', '#rNote'],
        ] }],
        tips: ['Điện thoại rung khi còn một phút và khi hết giờ. Màn hình được giữ sáng.', 'Tập xong, lưu kết quả vào Sổ thực tập để so lần sau.', 'Khoa có thể dùng mẫu riêng, hỏi giảng viên trước khi nộp.'] },
    { id: 'don-thu', title: 'Viết đơn, viết thư cho thầy cô', route: 'letters', icon: 'mail', why: 'Chọn mẫu, điền vài ô là có tờ đơn hoặc lá thư hoàn chỉnh.', pics: [
        { at: 'letters', h: 940, steps: [
            ['Chọn đơn cần in ra ký tên.', '[data-new=nghi-hoc]'],
            ['Hoặc chọn thư gửi qua email.', '[data-new=hoi-diem]'],
            ['Hoãn thi, phúc khảo, bảo lưu phải dùng mẫu của Trường. Kéo xuống cuối trang để tải.', ''],
        ] }, { at: 'letters?new=nop-muon', h: 1180, act: fill({ '[data-f=what]': 'Tiểu luận cuối kỳ', '[data-f=to2]': '2026-11-25', '[data-f=why]': 'Máy tính hỏng, đang sửa' }), steps: [
            ['Điền các ô. Chọn môn thì app tự điền tên thầy cô có trong lịch học.', '[data-f=what]'],
            ['Muốn nói theo ý mình thì mở **Sửa lời văn**.', '#ltOwnBox summary'],
        ] }], tips: ['Lời văn mẫu do nhóm làm app soạn, không phải mẫu chính thức của Trường.', 'App không tự gửi thư. Bạn chép hoặc mở hộp thư rồi tự gửi.'] },
    { id: 'luyen-de', title: 'Luyện đề trắc nghiệm', route: 'quiz', icon: 'square-check-big', why: 'Dán đề cương có đáp án, app tách câu cho bạn làm thử và nhớ câu sai.', pics: [
        { at: 'quiz', h: 760, act: async (p) => { await p.click('#qzNew'); await p.fill('#qeForm [name=text]', 'Câu 1: Thủ đô Việt Nam?\nA. Huế\nB. Hà Nội\nĐáp án: B\n\nCâu 2: 3 x 3 bằng mấy?\nA. 9\nB. 6\nĐáp án: A'); await p.waitForTimeout(400); }, steps: [
            ['Bấm **Thêm bộ đề**, dán câu hỏi và đáp án vào đây.', '#qeForm [name=text]'],
            ['App báo ngay đọc được bao nhiêu câu, câu nào thiếu đáp án.', '#qeSee'],
        ] }, { at: 'quiz?id=demo_q1', h: 960, steps: [
            ['Chọn **Luyện** để xem đáp án ngay, hoặc **Thi thử** có bấm giờ.', '#qdForm [name=mode]'],
            ['Chỉ làm lại những câu lần trước sai.', '#qdWrong'],
            ['Gửi bộ đề cho bạn cùng lớp bằng liên kết.', '#qdShare'],
        ] }], tips: ['Trên máy tính, bấm phím A, B, C, D để chọn và phím mũi tên để sang câu.', 'Có thẻ nhớ rồi thì tạo đề từ thẻ nhớ.', 'Đáp án đúng hay sai là do đề bạn dán vào, app không tự giải.'] },
    { id: 'khoa-luan', title: 'Làm khóa luận, tiểu luận', route: 'thesis', icon: 'book-marked', why: 'Biết tuần này phải xong phần nào, không quên góp ý của thầy cô.', pics: [
        { at: 'thesis?id=demo_t1', h: 800, steps: [
            ['Thêm đề tài với hạn nộp, app chia sẵn các mốc. Xong mốc nào thì đánh dấu.', '[data-done]'],
            ['Đổi tên hoặc dời ngày của mốc.', '.th-step [data-edit]'],
            ['Sau mỗi lần gặp thầy cô, ghi góp ý ở đây. Việc cần sửa tự thành mốc mới.', '[data-tab=meets]'],
        ] }, { at: 'thesis?id=demo_t1&tab=sources', h: 920, steps: [
            ['Chọn kiểu trích dẫn.', '[data-style=ieee]'],
            ['Đọc tài liệu nào thì thêm vào ngay.', '#srNew'],
            ['Chạm để chép phần trích trong bài.', '[data-cite]'],
            ['Cuối cùng tải cả danh mục, đã xếp sẵn.', '#srWord'],
        ] }], tips: ['Cách ghi theo Phụ lục III của Trường cho đề tài cấp Trường. Khoa có thể yêu cầu khác, hỏi người hướng dẫn trước khi nộp.'] },
    { id: 'gui-de-tai', title: 'Gửi đề tài cho thầy cô', route: 'lecturers', icon: 'send', why: 'Tìm đúng người hướng dẫn, gửi đề tài và nhận góp ý ở một chỗ.', pics: [
        { at: 'lecturers', h: 960, steps: [
            ['Tìm theo tên, khoa hoặc hướng nghiên cứu.', '#lcQ'],
            ['Chạm để gọi hoặc viết email.', '.lc-card a[href^=tel]'],
            ['Bấm để gửi đề tài cho thầy cô này.', '.lc-card [data-send]'],
        ] }, { at: 'thesis?id=demo_t1&tab=send&to=mau-1', h: 900, top: '#tsForm', steps: [
            ['App viết sẵn phần mở đầu. Ghi thêm lý do chọn đề tài và việc đã chuẩn bị.', '#tsForm [name=text]'],
            ['Dán liên kết đề cương nếu có.', '#tsForm [name=link]'],
            ['Thầy cô có tài khoản thì gửi ngay trong app. Người khác thì app mở email đã soạn.', '#tsForm .btn-primary'],
        ] }, { at: 'thesis?id=demo_t1&tab=send', as: 'an', h: 900, top: '#tsFix', lift: 250, steps: [
            ['Thầy cô góp ý thì bạn được báo và đọc ở đây.', '#tsLive .msg:not(.me) .msg-body'],
            ['Sửa xong thì gửi lại.', '#tsFix .btn-primary'],
            ['Mỗi dòng góp ý thành một việc trong Mốc việc.', '#tsTodo'],
        ] }], tips: ['Thẻ ghi **Mẫu** là dữ liệu bịa để thử. Danh bạ thật sẽ thay vào khi Trường cung cấp.', 'Mỗi khóa luận chỉ gửi một thầy cô một lúc. Muốn đổi người thì rút lại trước.', 'Thầy cô đã nhận thì bấm **Viết từ Mốc việc** để báo tiến độ nhanh.'] },
    { id: 'xin-viec', title: 'Theo dõi hồ sơ xin việc', route: 'jobs', icon: 'briefcase', why: 'Mỗi nơi ứng tuyển một thẻ, không lỡ hạn nộp hồ sơ.', pics: [
        { at: 'jobs', h: 900, steps: [
            ['Ghi nơi ứng tuyển cùng hạn nộp. Hạn tự vào Nhắc nhở.', '#jbNew'],
            ['Chuẩn bị xong giấy tờ nào thì đánh dấu.', '[data-paper]'],
            ['Nộp xong thì chuyển sang bước sau.', '[data-next]'],
        ] }], tips: ['Mục **Thi viên chức giáo viên gồm những gì** ở cuối trang tóm tắt hai vòng thi. Mỗi nơi có thông báo riêng, luôn đọc thông báo đó.'] },
    { id: 'thoi-quen', title: 'Giữ thói quen mỗi ngày', route: 'habits', icon: 'repeat', why: 'Đánh dấu mỗi ngày để thấy mình đã làm đều bao lâu.', pics: [
        { at: 'habits', h: 760, steps: [
            ['Thêm việc muốn làm đều, chọn ngày và giờ nhắc.', '#hbNew'],
            ['Chạm vào ô của ngày khi đã làm.', '.hb-day.now'],
            ['Chuỗi ngày và tỉ lệ làm được hiện ở dưới.', '.hb-card p:last-child'],
        ] }], tips: ['Thói quen của hôm nay cũng hiện ở trang Tổng quan, chạm là xong.'] },
    { id: 'tong-ket', title: 'Tổng kết tuần', route: 'week', icon: 'calendar-check', why: 'Một trang cho biết tuần này đã làm được gì và tuần tới cần chuẩn bị gì.', pics: [
        { at: 'week', h: 900, steps: [
            ['Bốn ô: buổi học, việc đến hạn, thẻ nhớ đã ôn, tiền đã chi. Chạm để mở.', 'main .kpi-pair'],
            ['Số phút tự học từng ngày, lấy từ đồng hồ Tự học.', '.wk-bars'],
            ['Xem lại tuần trước.', '#wPrev'],
        ] }] },
    { id: 'chi-tieu', title: 'Sổ chi tiêu', route: 'money', icon: 'wallet', why: 'Biết tháng này còn bao nhiêu và mỗi ngày nên chi dưới mức nào.', pics: [
        { at: 'money', h: 860, steps: [
            ['Đặt mức chi cho mỗi tháng.', '#mBudget'],
            ['Gõ số tiền. 25k là 25.000 đ, 1tr2 là 1.200.000 đ.', '#mForm [name=amount]'],
            ['Chọn khoản rồi bấm **Ghi**. Tiền nhà gửi thì chọn **Tiền nhận được**.', '#mForm .btn'],
        ] }], tips: ['Sổ này chỉ nằm trên máy bạn.'] },
    { id: 'phong-hoc', title: 'Tìm phòng học', route: 'campus', icon: 'map-pin', why: 'Gõ mã phòng để biết khu, tầng và lối đi.', pics: [
        { at: 'campus?room=A5-201', h: 820, steps: [
            ['Gõ mã phòng như trên lịch, ví dụ A5-201.', '#campusRoomInput'],
            ['App chỉ khu nhà, tầng và đường đi từ cổng.', 'main .card:has(#roomNoteInput)'],
            ['Phòng trong lịch của bạn có sẵn ở đây, chạm là tìm.', '[data-pick-room]'],
        ] }] },
    { id: 'dong-bo', title: 'Đồng bộ điện thoại và máy tính', route: 'settings', icon: 'refresh-cw', why: 'Nhập điểm, lịch trên máy tính rồi mở điện thoại là thấy. Dữ liệu được mã hóa trên máy bạn nên máy chủ không đọc được.', pics: [
        { at: 'settings', as: 'an', h: 420, top: '#syncCard', steps: [
            ['Đăng nhập tài khoản sinh viên, vào **Cá nhân**, bấm **Bật đồng bộ**.', '[data-sync=on]'],
        ] }, { at: 'settings', as: 'an', h: 860, act: async (p) => { await p.evaluate(async () => { const m = await import('/static/app/db.js'); await m.putItem('app_settings', { ...await m.getSettings(), demo: false }); await m.putItem('student_profile', { ...await m.getProfile(), studentId: '' }); }); await p.click('[data-sync=on], [data-sync=code]'); await p.waitForSelector('.sync-code'); }, steps: [
            ['Ghi lại mã này. Trên máy kia, đăng nhập cùng tài khoản, bấm **Bật đồng bộ** rồi nhập mã.', '.sync-code'],
            ['Máy kia dùng bản web thì quét mã QR cũng được.', '#syQr'],
        ] }], tips: ['Từ đó sửa ở máy nào thì máy kia tự có, chậm nhất vài phút, hoặc ngay khi bạn mở lại app.', 'Mất hết máy mà không có mã thì không ai mở lại được dữ liệu, kể cả Nhà trường.', 'Ảnh ghi chú môn học và giao diện sáng tối ở lại từng máy.', 'Hai máy cùng sửa một mục thì giữ lần sửa sau.'] },
    { id: 'sao-luu', title: 'Sao lưu và chuyển máy', route: 'settings', icon: 'hard-drive-download', why: 'Nếu chưa bật đồng bộ, dữ liệu chỉ nằm trên máy bạn. Mất máy hoặc gỡ app là mất theo.', pics: [
        { at: 'settings', h: 560, top: '.card-title:has-text("Sao lưu")', steps: [
            ['Bấm **Lưu tệp dự phòng**, cất tệp vào Google Drive hoặc gửi cho chính mình.', 'button:has-text("Lưu tệp dự phòng")'],
            ['Trên máy mới, bấm **Khôi phục từ tệp** và chọn tệp đó.', 'main :is(label,button):has-text("Khôi phục từ tệp")'],
        ] }], tips: ['Khôi phục nhầm thì bấm **Hoàn tác khôi phục**.', 'Nên lưu lại mỗi khi có điểm mới.'] },
];

const lecturer = [
    { id: 'gv-dang-nhap', title: 'Đăng nhập lần đầu', route: 'login', icon: 'log-in', why: 'Tài khoản và mật khẩu tạm do quản trị Nhà trường cấp.', pics: [
        { at: 'login?role=lecturer', wide: true, h: 640, steps: [
            ['Chọn **Giảng viên**.', '[data-role-pick=lecturer]'],
            ['Nhập tên đăng nhập và mật khẩu tạm.', '#lgName'],
            ['Bấm **Đăng nhập**. Lần đầu, app yêu cầu đặt mật khẩu mới từ 10 ký tự.', '#loginForm .btn-yellow'],
        ] }], tips: ['Quên mật khẩu thì nhờ quản trị bấm Cấp lại mật khẩu.'] },
    { id: 'gv-tong-quan', title: 'Việc cần làm hôm nay', route: 'advisor', tab: 'home', icon: 'layout-dashboard', why: 'Một trang cho biết ai cần liên hệ, ai đang chờ trả lời.', pics: [
        { at: 'advisor?tab=home', as: 'gv', h: 700, steps: [
            ['Bấm vào từng ô để mở danh sách tương ứng.', 'main [data-go=cases]'],
            ['Sinh viên có nguy cơ mà chưa được liên hệ trong 60 ngày.', '#msgAll'],
            ['Lịch hẹn sắp tới.', '.card-title:has-text("Lịch hẹn")'],
            ['Phiếu rèn luyện lớp đã chấm, chờ thầy cô duyệt.', '[data-go=conduct]'],
        ] }] },
    { id: 'gv-lop', title: 'Theo dõi và nhắn cả nhóm', route: 'advisor', tab: 'class', icon: 'users', why: 'Lọc sinh viên theo mức học vụ rồi nhắn một lần cho nhiều người.', pics: [
        { at: 'advisor?tab=class', as: 'gv', h: 640, act: async (p) => { await p.check('[data-pick="SVPT11"]'); await p.check('[data-pick="SVPT12"]'); }, steps: [
            ['Lọc theo mức: Khẩn, Cao, Để ý, Bình thường.', '#lv'],
            ['Chỉ hiện người chưa được liên hệ.', '#fresh'],
            ['Đánh dấu những người cần nhắn.', '[data-pick="SVPT11"]'],
            ['Bấm nút này để soạn. Có sẵn mẫu, tên từng người được điền tự động.', '#many'],
            ['Bấm vào tên để xem hồ sơ học vụ.', '[data-student="SVPT10"]'],
        ] }] },
    { id: 'gv-tu-van', title: 'Tư vấn, giao việc, hẹn gặp', route: 'advisor', tab: 'cases', icon: 'messages-square', why: 'Mỗi sinh viên một cuộc trao đổi, có việc cần làm và lịch hẹn.', pics: [
        { at: 'advisor?tab=cases', as: 'gv', h: 860, act: async (p) => { await p.locator('main [data-open]').filter({ hasText: 'Lê Minh An' }).click(); await p.waitForTimeout(500); }, steps: [
            ['Chọn cuộc trao đổi. Nhãn cho biết đang chờ ai.', 'main [data-open]'],
            ['Giao việc kèm hạn. Sinh viên thấy và tự đánh dấu khi xong.', '[data-plan] [name=text]'],
            ['Trả lời sinh viên. Chọn **Ghi chú riêng** thì sinh viên không thấy.', 'main textarea[name=text]'],
            ['In biên bản tư vấn để lưu hồ sơ.', '#print'],
            ['Xong việc thì đánh dấu để danh sách gọn lại.', '#close'],
        ] }], tips: ['Mục **Hẹn gặp** ở cuối trang gửi lời mời kèm giờ và địa điểm. Sinh viên nhận hoặc xin đổi.'] },
    { id: 'gv-khoa-luan', title: 'Nhận và góp ý đề tài khóa luận', route: 'advisor', tab: 'theses', icon: 'book-marked', why: 'Mọi đề tài sinh viên gửi tới nằm một chỗ, kèm tiến độ từng bạn.', pics: [
        { at: 'advisor?tab=theses', as: 'gv', h: 860, steps: [
            ['Điền email, số điện thoại, hướng nhận hướng dẫn và số đề tài nhận tối đa.', '#thMe'],
            ['Chạm vào đề tài để đọc và trả lời.', '[data-th]'],
            ['Tải danh sách để mở bằng Excel.', '#thCsv'],
        ] }, { at: 'advisor?tab=theses', as: 'gv', h: 820, act: async (p) => { await p.locator('[data-th]').first().click(); await p.waitForSelector('#tdForm'); }, steps: [
            ['Ghi góp ý, mỗi ý một dòng, hoặc chạm câu có sẵn.', '[data-say]'],
            ['Nhận hướng dẫn.', '[data-to=accepted]'],
            ['Đề nghị sửa. Sinh viên được báo và gửi lại bản mới.', '[data-to=changes]'],
        ] }], tips: ['Sinh viên lớp nào cũng gửi được, không chỉ lớp thầy cô phụ trách.', 'Đủ số đề tài thì app tự ngừng nhận thêm.', 'Chỉ thầy cô và sinh viên gửi đọc được, quản trị cũng không xem được trong app.'] },
    { id: 'gv-gio-tiep', title: 'Mở giờ tiếp sinh viên', route: 'advisor', tab: 'slots', icon: 'calendar-clock', why: 'Mở một buổi, app chia thành nhiều lượt để sinh viên tự đặt.', pics: [
        { at: 'advisor?tab=slots', as: 'gv', h: 640, steps: [
            ['Chọn ngày và khoảng giờ.', '#od'],
            ['Chọn mỗi lượt bao nhiêu phút.', '#om'],
            ['Ghi địa điểm rồi bấm **Mở giờ**.', '#open .btn-primary'],
            ['Lượt có người đặt hiện tên sinh viên. Bấm để mở cuộc tư vấn.', 'main [data-case]'],
        ] }], tips: ['Trên điện thoại, mục này nằm trong **Menu**.'] },
    { id: 'gv-diem-danh', title: 'Điểm danh bằng mã', route: 'advisor', tab: 'rollcall', icon: 'hand', why: 'Chiếu mã lên màn hình, cả lớp nhập trong một phút.', pics: [
        { at: 'advisor?tab=rollcall', as: 'gv', h: 620, steps: [
            ['Chọn lớp, ghi tên buổi, chọn thời gian nhận mã.', '#rcT'],
            ['Bấm **Mở và hiện mã**.', '#rcNew .btn-primary'],
            ['Tải bảng tổng hợp các buổi của lớp để mở bằng Excel.', '#rcCsv'],
        ] },
        { at: 'advisor?tab=rollcall', as: 'gv', h: 930, act: async (p) => { await p.click('[data-roll]:has(.badge)'); await p.waitForSelector('#rcQr[src]'); }, steps: [
            ['Chiếu mã này. Mã tự đổi sau mỗi 40 giây.', '#rcCode'],
            ['Bấm vào một bạn để ghi có mặt, có phép hoặc vắng.', '[data-who]'],
            ['Đủ người thì đóng.', '#rcShut'],
        ] }], tips: ['Mã đổi liên tục nên khó gửi cho bạn vắng, nhưng không chặn được hẳn. Nên đếm nhanh số người trong phòng.', 'Mỗi lớp chỉ mở một buổi một lúc. Đóng rồi vẫn mở lại thêm 5 phút được.'] },
    { id: 'gv-su-kien', title: 'Đăng hoạt động cho lớp', route: 'advisor', tab: 'events', icon: 'calendar-heart', why: 'Sinh viên lớp bạn đăng ký và điểm danh trong app. Người đã dự hiện ngay khi chấm rèn luyện.', pics: [
        { at: 'advisor?tab=events', as: 'gv', h: 520, steps: [
            ['Bấm **Đăng hoạt động**, ghi giờ, nơi và lớp được đăng ký.', '#evNew'],
            ['Bấm vào hoạt động để xem ai đăng ký và mở điểm danh.', '[data-ev]'],
            ['Xem sinh viên nào đã dự bao nhiêu hoạt động trong học kỳ.', '#evSum'],
        ] }], tips: ['Bạn chỉ đăng được cho lớp mình phụ trách.', 'Đổi giờ, đổi nơi hoặc hủy thì người đã đăng ký được báo.'] },
    { id: 'gv-khao-sat', title: 'Hỏi ý kiến lớp', route: 'advisor', tab: 'surveys', icon: 'clipboard-list', why: 'Biết lớp cần gì mà không phải gom tin nhắn. Kết quả tự cộng.', pics: [
        { at: 'advisor?tab=surveys', as: 'gv', h: 520, steps: [
            ['Bấm **Đăng khảo sát**. Có mẫu góp ý học phần, nhu cầu hỗ trợ và chọn lịch sinh hoạt để dùng ngay.', '#svNew'],
            ['Bấm vào khảo sát để xem kết quả.', '[data-sv]'],
        ] }, { at: 'advisor?tab=surveys', as: 'gv', h: 820, act: async (p) => { await p.click('[data-sv]'); await p.waitForSelector('.sv-result'); }, steps: [
            ['Biểu đồ cập nhật theo số người đã trả lời.', '.sv-result'],
            ['Nhắc người chưa trả lời, mỗi ngày một lần.', '#svRemind'],
            ['Tải kết quả thành bảng.', '#svCsv'],
        ] }], tips: ['Khảo sát ẩn danh: bạn không thấy ai trả lời gì, và kết quả chỉ hiện khi có từ 5 người.', 'Đã có người trả lời thì không sửa câu hỏi được nữa.'] },
    { id: 'gv-bao-cao', title: 'In báo cáo cố vấn học tập', route: 'advisor', tab: 'report', icon: 'file-text', why: 'Số liệu học vụ, tư vấn, sinh hoạt lớp và rèn luyện được gom sẵn, bạn chỉ thêm nhận xét.', pics: [
        { at: 'advisor?tab=report', as: 'gv', h: 980, steps: [
            ['Chọn lớp và khoảng ngày. App gợi ý theo học kỳ hiện tại.', '#rpF'],
            ['Xem số liệu và những em cần quan tâm đã được liên hệ hay chưa.', '#rpBody .pt-tiles'],
            ['Viết nhận xét. Nháp được giữ trên máy này.', '#rp-good'],
            ['In hoặc lưu thành PDF.', '#rpPrint'],
        ] }], tips: ['Mẫu này do app soạn, chưa phải mẫu chính thức của Trường.', 'Chỉ những việc làm trong app mới được đếm.'] },
    { id: 'gv-ren-luyen', title: 'Duyệt phiếu rèn luyện', route: 'advisor', tab: 'conduct', icon: 'clipboard-check', why: 'Lớp trưởng chấm xong thì phiếu về đây.', pics: [
        { at: 'advisor?tab=conduct', as: 'gv', h: 560, steps: [
            ['Bấm **Mở phiếu** để xem từng mục, sửa điểm hoặc trả lại kèm lý do.', '[data-sheet]'],
            ['Đồng ý hết thì duyệt một lần theo điểm lớp chấm.', '#bulk'],
            ['Tải bảng điểm của lớp.', '#csv'],
            ['Xem ai chưa gửi phiếu.', 'main summary'],
        ] }] },
    { id: 'gv-thong-bao', title: 'Đăng thông báo cho lớp', route: 'advisor', tab: 'notices', icon: 'megaphone', why: 'Thông báo hiện trên trang chính của sinh viên trong lớp.', pics: [
        { at: 'advisor?tab=notices', as: 'gv', h: 720, steps: [
            ['Chọn lớp, ghi tiêu đề và nội dung.', '#nt'],
            ['Đặt ngày hết hạn để thông báo tự ẩn.', '#nu'],
            ['Bấm **Đăng**.', 'main form .btn-primary'],
        ] }] },
];

const school = [
    { id: 'nt-du-lieu', title: 'Nhập dữ liệu từ QLHT', route: 'school', tab: 'data', icon: 'database', why: 'Làm đầu tiên. Có dữ liệu thì các trang khác mới có số.', pics: [
        { at: 'school?tab=data', as: 'admin', h: 460, steps: [
            ['Tải tệp mẫu để xem các cột cần có.', '#sample'],
            ['Chọn tệp điểm .xlsx hoặc .csv xuất từ QLHT. App hiện kết quả để xem trước rồi mới lưu.', 'main label:has-text("Chọn tệp")'],
            ['Tệp không có cột khóa học thì điền ở đây.', '#coh'],
        ] }], tips: ['Tệp được đọc ngay trên máy. Điểm từng môn không gửi lên máy chủ, chỉ gửi mức học vụ, điểm tích lũy, số tín chỉ.', 'Nhập lại mỗi học kỳ để có biểu đồ so sánh.'] },
    { id: 'nt-tai-khoan', title: 'Cấp tài khoản, phân lớp', route: 'school', tab: 'accounts', icon: 'user-cog', why: 'Tạo tài khoản cho giảng viên, chuyên viên và sinh viên.', pics: [
        { at: 'school?tab=accounts', as: 'admin', h: 680, steps: [
            ['Chọn vai trò, nhập họ tên và tên đăng nhập.', '#ar'],
            ['Giảng viên thì ghi lớp phụ trách, cách nhau bằng dấu phẩy.', '#ac'],
            ['Bấm **Tạo và tải mật khẩu tạm**. Gửi mật khẩu riêng cho từng người.', '#add .btn-primary'],
            ['Nhiều giảng viên thì dán cả danh sách.', '#paste'],
            ['Quên mật khẩu hoặc nghỉ việc thì xử lý ở đây.', 'main [data-reset]'],
        ] }], tips: ['Tài khoản sinh viên cấp hàng loạt ở mục Dữ liệu học vụ sau khi chọn tệp.', 'Mật khẩu tạm chỉ hiện một lần trong tệp tải về.'] },
    { id: 'nt-bao-cao', title: 'Đọc báo cáo toàn trường', route: 'school', tab: 'home', icon: 'chart-column', why: 'Tình hình học vụ, câu hỏi và hồ sơ trên một trang.', pics: [
        { at: 'school?tab=home', as: 'admin', h: 720, steps: [
            ['Bốn con số chính. Bấm để mở danh sách.', 'main [data-go=students]'],
            ['Số sinh viên theo từng mức học vụ.', '.card-title:has-text("Mức học vụ toàn trường")'],
            ['So sánh qua các học kỳ, theo khoa, theo lớp.', '.card-title:has-text("qua các học kỳ")'],
        ] }], tips: ['Cuối trang có nút **Tải báo cáo** và **In báo cáo**.'] },
    { id: 'nt-tra-cuu', title: 'Tra cứu sinh viên', route: 'school', tab: 'students', icon: 'users', why: 'Lọc theo khoa, lớp, mức học vụ và tình trạng liên hệ.', pics: [
        { at: 'school?tab=students', as: 'admin', h: 640, steps: [
            ['Gõ tên hoặc mã, chọn thêm bộ lọc.', '[name=q]'],
            ['Bấm **Tìm**.', 'main form .btn-primary, main button:has-text("Tìm")'],
            ['Tải danh sách đang lọc thành tệp Excel đọc được.', '#csv'],
            ['Bấm tên để xem quá trình hỗ trợ.', '[data-sv]'],
        ] }], tips: ['Nội dung trao đổi giữa giảng viên và sinh viên không hiện ở đây.'] },
    { id: 'nt-giang-vien', title: 'Theo dõi giảng viên', route: 'school', tab: 'advisors', icon: 'user-check', why: 'Biết lớp nào chưa có người phụ trách, ai còn việc quá hạn.', pics: [
        { at: 'school?tab=advisors', as: 'admin', h: 600, vw: 1280, steps: [
            ['Lớp chưa có giảng viên: chọn người rồi bấm **Phân lớp**.', '[data-assign] select'],
            ['Bảng cho biết đã liên hệ bao nhiêu sinh viên, còn việc nào quá hạn.', 'main table'],
            ['Gửi lời nhắc đến giảng viên.', '[data-nudge]'],
        ] }] },
    { id: 'nt-quy-trinh', title: 'Cập nhật thủ tục', route: 'school', tab: 'process', icon: 'workflow', why: 'Trạng thái và hạn nộp hiện ngay trên trang Thủ tục của sinh viên.', pics: [
        { at: 'school?tab=process', as: 'admin', h: 600, act: click('main summary'), steps: [
            ['Bấm vào thủ tục cần sửa.', 'main summary'],
            ['Chọn trạng thái: đang nhận, tạm dừng.', 'main [name=state]'],
            ['Đặt hạn nộp và ghi chú.', 'main [name=deadline]'],
            ['Bấm nút lưu ở cuối dòng.', 'main details[open] button'],
        ] }] },
    { id: 'nt-cau-hoi', title: 'Trả lời câu hỏi sinh viên', route: 'school', tab: 'tickets', icon: 'inbox', why: 'Mỗi phòng ban thấy câu hỏi gửi cho mình.', pics: [
        { at: 'school?tab=tickets', as: 'ctsv', h: 620, steps: [
            ['Lọc câu chưa trả lời hoặc quá hạn.', '[data-kind=open]'],
            ['Viết câu trả lời rồi bấm **Gửi trả lời**.', '#tk0'],
            ['Không thuộc phòng mình thì chuyển đúng nơi, kèm ghi chú.', 'main summary'],
        ] }], tips: ['Quá ba ngày làm việc chưa trả lời thì tính là quá hạn.'] },
    { id: 'nt-ho-so', title: 'Xác nhận hồ sơ năng lực', route: 'school', tab: 'cv', icon: 'badge-check', why: 'Duyệt hoạt động để CV của sinh viên có mã kiểm tra.', pics: [
        { at: 'school?tab=cv', as: 'ctsv', h: 460, steps: [
            ['Chọn **Xác nhận** hoặc **Từ chối** cho từng hoạt động.', '[name=d0]'],
            ['Từ chối thì ghi lý do để sinh viên biết.', '[name=r0]'],
            ['Bấm **Lưu kết quả duyệt**.', 'main form .btn-primary'],
        ] }], tips: ['Duyệt nhầm thì thu hồi được. Trang kiểm tra bằng mã QR sẽ báo đã thu hồi.'] },
    { id: 'nt-ren-luyen', title: 'Tổng hợp điểm rèn luyện', route: 'school', tab: 'conduct', icon: 'clipboard-check', why: 'Xem lớp nào còn thiếu phiếu, xếp loại toàn trường.', pics: [
        { at: 'school?tab=conduct', as: 'ctsv', h: 460, steps: [
            ['Chọn học kỳ.', '#term'],
            ['Bấm vào lớp để xem từng sinh viên.', '[data-cls]'],
            ['Tải bảng tổng hợp để nộp hoặc lưu.', '#csv'],
        ] }] },
    { id: 'nt-su-kien', title: 'Tổ chức hoạt động, sự kiện', route: 'school', tab: 'events', icon: 'calendar-heart', why: 'Phòng Công tác sinh viên và các khoa đăng hoạt động, điểm danh bằng mã, rồi tải kết quả.', pics: [
        { at: 'school?tab=events', as: 'ctsv', h: 620, steps: [
            ['Bấm **Đăng hoạt động**. Chọn toàn trường, một khoa hoặc một số lớp.', '#evNew'],
            ['Bấm vào hoạt động để mở danh sách và điểm danh.', '[data-ev]'],
        ] }, { at: 'school?tab=events', as: 'ctsv', h: 960, act: async (p) => { await p.click('[data-ev]:has-text("Nghiệp vụ")'); await p.waitForSelector('#rcQr[src]'); }, steps: [
            ['Chiếu mã này cho sinh viên nhập hoặc quét. Mã tự đổi sau mỗi 40 giây.', '#rcCode'],
            ['Đã có danh sách giấy thì dán mã sinh viên vào đây.', '#evPaste'],
            ['Bấm vào tên để ghi hoặc bỏ tham gia.', '#evPeople .pt-row'],
            ['Tải danh sách để nộp hoặc lưu.', '#evCsv'],
        ] }, { at: 'school?tab=events&view=sum', as: 'ctsv', h: 560, steps: [
            ['**Tổng hợp tham gia** đếm số hoạt động của từng sinh viên và tỷ lệ của từng lớp theo học kỳ.', '#esRows'],
        ] }], tips: ['Khi sinh viên xin xác nhận hồ sơ, hoạt động có điểm danh được hệ thống ghi chú sẵn để bạn duyệt nhanh.', 'Khoa chỉ thấy hoạt động do khoa mình đăng.'] },
    { id: 'nt-khao-sat', title: 'Lấy ý kiến sinh viên', route: 'school', tab: 'surveys', icon: 'clipboard-list', why: 'Hỏi toàn trường, một khoa hoặc vài lớp, kết quả tự cộng thành biểu đồ.', pics: [
        { at: 'school?tab=surveys', as: 'ctsv', h: 520, steps: [
            ['Bấm **Đăng khảo sát**, soạn câu hỏi hoặc lấy từ mẫu, chọn ẩn danh nếu cần.', '#svNew'],
            ['Bấm vào khảo sát để xem kết quả, nhắc, đóng hoặc tải bảng.', '[data-sv]'],
        ] }], tips: ['Ẩn danh là thật: hệ thống không lưu sinh viên nào trả lời gì, nên không tra lại được.', 'Mỗi đơn vị chỉ thấy khảo sát mình đăng. Quản trị thấy tất cả.'] },
    { id: 'nt-chuyen-can', title: 'Xem chuyên cần sinh hoạt lớp', route: 'school', tab: 'rolls', icon: 'hand', why: 'Biết lớp nào sinh hoạt đều, lớp nào vắng nhiều.', pics: [
        { at: 'school?tab=rolls', as: 'ctsv', h: 420, steps: [
            ['Lớp có tỷ lệ thấp đứng trước. Cột cuối là số sinh viên vắng từ hai buổi.', 'main table'],
        ] }] },
    { id: 'nt-thong-bao', title: 'Thông báo và nhật ký', route: 'school', tab: 'notices', also: ['school/audit'], icon: 'megaphone', why: 'Gửi cho toàn trường, một lớp hoặc riêng giảng viên.', pics: [
        { at: 'school?tab=notices', as: 'admin', h: 640, steps: [
            ['Chọn nơi nhận.', '#na'],
            ['Ghi tiêu đề, nội dung, ngày hết hạn.', '#nt'],
            ['Bấm **Đăng**.', 'main form .btn-primary'],
        ] }, { at: 'school?tab=audit', as: 'admin', h: 560, steps: [
            ['Mục **Nhật ký** ghi lại ai đã làm gì. Tìm theo người hoặc loại việc.', '[name=q]'],
            ['Tải nhật ký khi cần đối chiếu.', '#csv'],
        ] }] },
];

/** Nhật ký thay đổi, viết cho người dùng. Mới nhất ở trên. */
const log = [
    { date: '2027-01-03', title: 'Gửi đề tài khóa luận cho thầy cô', items: ['Danh bạ thầy cô: email, số điện thoại, hướng nghiên cứu, còn nhận mấy đề tài. Hiện dùng dữ liệu mẫu.', 'Gửi đề tài cho thầy cô ngay trong app hoặc bằng email soạn sẵn. Thầy cô nhận, đề nghị sửa hoặc không nhận, bạn được báo.', 'Góp ý của thầy cô đưa thẳng vào Mốc việc. Báo tiến độ bằng một chạm.', 'Cổng Giảng viên có mục Khóa luận, đề tài: trả lời, xem tiến độ, tải danh sách.'] },
    { date: '2027-01-03', title: 'Đơn thư, luyện đề, khóa luận, xin việc, thói quen', items: ['Viết đơn, viết thư: mười mẫu như xin nghỉ học, hỏi điểm, xin nộp muộn, xin gặp thầy cô, thư xin việc. In, tải Word hoặc chép sang email.', 'Luyện đề trắc nghiệm: dán đề cương, luyện hoặc thi thử có bấm giờ, làm lại câu sai, gửi đề cho bạn.', 'Khóa luận, tiểu luận: chia mốc theo hạn nộp, ghi góp ý của thầy cô, danh mục tài liệu tham khảo kiểu APA hoặc IEEE.', 'Hồ sơ xin việc: theo dõi từng nơi ứng tuyển, giấy tờ, hạn nộp và ngày phỏng vấn.', 'Mục tiêu và thói quen: đánh dấu mỗi ngày, có giờ nhắc riêng.', 'Nút Quay lại của điện thoại từ một mục nay về đúng danh sách của nó, không nhảy ra trang khác.'] },
    { date: '2027-01-02', title: 'Đồng bộ hai máy, khảo sát, báo cáo cố vấn', items: ['Đồng bộ điện thoại và máy tính: điểm, lịch, nhắc nhở, ghi chú đi theo tài khoản. Dữ liệu được mã hóa trên máy bạn, máy chủ không đọc được.', 'Khảo sát: giảng viên và Nhà trường hỏi, sinh viên trả lời trong app, có thể ẩn danh, kết quả tự thành biểu đồ.', 'Báo cáo cố vấn học tập gom sẵn số liệu của lớp trong học kỳ để giảng viên thêm nhận xét và in.', 'Nút nhỏ trên điện thoại được làm to hơn cho dễ bấm.', 'Sửa các chỗ máy chủ báo lỗi khi nhận dữ liệu sai kiểu.'] },
    { date: '2027-01-02', title: 'Hoạt động và sự kiện', items: ['Sinh viên xem, đăng ký hoạt động của Trường, khoa, lớp ngay trong app. Hết chỗ thì vào danh sách chờ, có chỗ được báo.', 'App báo trước khi hoạt động trùng giờ học hoặc giờ thi, và tự nhắc gần tới giờ.', 'Điểm danh bằng mã đổi mỗi 40 giây hoặc mã QR. Dự xong thì hoạt động tự vào Hồ sơ năng lực và hiện trong phiếu rèn luyện.', 'Phòng ban, khoa và giảng viên đăng hoạt động, dán danh sách đã dự, tải kết quả, xem tổng hợp theo học kỳ.', 'Khi xác nhận hồ sơ, Nhà trường thấy ngay hoạt động nào đã có điểm danh.', 'Nhà trường xem được chuyên cần sinh hoạt lớp của từng lớp.'] },
    { date: '2026-12-31', title: 'Ghi nhanh, bài tập nhóm, điểm danh lớp', items: ['Ghi nhanh: gõ một câu như "nộp tiểu luận thứ 6 lúc 17h" thành hạn nộp, lịch thi hoặc khoản chi. Chia sẻ thẳng tin nhắn từ Zalo vào app.', 'Bài tập nhóm: chia việc, gửi nhau bằng liên kết hoặc mã QR, việc của bạn tự vào Nhắc nhở.', 'Nhắc nhở lặp lại mỗi ngày, tuần, tháng và có danh sách việc nhỏ bên trong.', 'Giảng viên mở điểm danh sinh hoạt lớp bằng mã đổi mỗi 40 giây, tải bảng tổng hợp. Sinh viên xem lại các buổi của mình.', 'Chọn cỡ chữ Thường, Lớn hoặc Rất lớn trong Cài đặt.'] },
    { date: '2026-12-31', title: 'Hộp thông báo và nhắc việc theo ý bạn', items: ['Chuông ở góc trên gom lời nhắc, cảnh báo học vụ và tin của thầy cô, có số tin chưa đọc.', 'Buổi sáng tóm tắt việc trong ngày, buổi tối báo trước việc ngày mai và số thẻ cần ôn. Đổi giờ hoặc tắt được.', 'Báo khi giảng viên nhắn, hẹn gặp, giao việc; khi phòng ban trả lời; khi phiếu rèn luyện và hồ sơ được duyệt. App Android báo được cả lúc đang đóng.', 'Bấm Đã xong hoặc Nhắc lại sau 1 giờ ngay trên thông báo.', 'Giờ yên tĩnh ban đêm, chọn loại tin muốn nhận.', 'Bản web trước đây hay lỡ lời nhắc khi trang mở lâu, nay đã sửa.', 'Giảng viên có chuông báo khi sinh viên nhắn hoặc trả lời lịch hẹn.'] },
    { date: '2026-12-31', title: 'Tự kiểm thử, trợ lý hiểu nhiều câu hơn', items: ['Trợ lý trả lời được việc sắp đến hạn, buổi ôn hôm nay, tiền đã chi, đường tới phòng học, lịch của một ngày bất kỳ và của cả tuần.', 'Câu hỏi nợ môn khớp với trang Cảnh báo: có cả thể chất, quốc phòng; môn đã đạt rồi học cải thiện bị F không tính là nợ.', 'Ô chỉ gõ dấu cách, năm gõ nhầm, ngày nghỉ ngoài học kỳ và ngày bắt đầu sai năm học đều bị chặn, không lưu nhầm.', 'Hai bạn cùng gửi giờ rảnh mà không ghi tên không còn đè lên nhau.', 'Máy không cho chép tự động thì app hiện liên kết để bạn tự chép.'] },
    { date: '2026-12-31', title: 'Tính điểm và nhắc việc chính xác hơn', items: ['Điểm thành phần hai chữ số (7,25) và trọng số lẻ (12,5%) được tính nguyên vẹn, chỉ làm tròn một lần ở điểm học phần.', 'Thêm môn từ danh mục, lộ trình, kế hoạch hay ảnh quét: app tự biết đó là lần học thứ mấy và không tạo dòng trùng.', 'Hạn nộp chỉ có ngày được nhắc tới hết ngày đó. Môn thi chưa có giờ không còn bị coi là đã qua, môn đang thi hiện chữ Đang thi.', 'Kế hoạch ôn trải đều tới sát ngày thi thay vì dồn vào mấy hôm đầu.', 'Sổ chi tiêu cho biết hôm nay còn được chi bao nhiêu, đọc được 1.500k và 50 ngàn đồng.', 'Học phí nhớ đơn giá bạn nhập, tự nhận ra môn học lại.'] },
    { date: '2026-12-30', title: 'Nghỉ lễ, học bù và tính điểm đúng hơn', items: ['Báo nghỉ, dời, học bù hoặc đổi phòng cho từng buổi. Lịch, nhắc nhở, tệp lịch và số buổi còn lại đổi theo.', 'App hỏi trước khi tới ngày lễ có buổi học. Thêm được kỳ nghỉ Tết của Trường.', 'Ghi vắng đúng ngày và đúng số tiết của buổi vừa học. Mức gần giới hạn giống nhau ở mọi trang.', 'Môn học lại đổi mã hoặc thiếu mã vẫn được tính là một môn. Môn chỉ xét đạt mà chưa đạt được tính là còn nợ.', 'Tín chỉ đã đạt và đang học không còn đếm hai lần khi học cải thiện.', 'Đồng hồ tự học chạy đúng cả khi tắt màn hình. Học trước 7 giờ sáng được tính đúng ngày.', 'Hai buổi trùng giờ nằm cạnh nhau trong lưới giờ, không che nhau.'] },
    { date: '2026-12-30', title: 'Quét ảnh chụp chính xác hơn, sửa giao diện bị đè', items: ['Ảnh chụp nghiêng, có sọc, ám vàng, ám xanh, chói hay lộn ngược được nắn lại trước khi đọc.', 'Ảnh rung tay hoặc quá tối thì app nói rõ cần chụp lại, không đưa ra bảng sai.', 'Quét lại thì sửa buổi học cũ thay vì thêm buổi mới chồng giờ. Có ô để bỏ các buổi đọc sai lần trước.', 'Quét bảng điểm lần nữa thì môn đang học nhận điểm mới.', 'Giờ, pin và ba nút của điện thoại không còn đè lên nút của app.'] },
    { date: '2026-12-30', title: 'Mở nhanh hơn, chuyển trang êm hơn', items: ['Bản web mở ngay từ bản lưu trên máy, kể cả khi mạng yếu hoặc mất mạng. Bản mới tải ở nền rồi báo để tải lại.', 'Chuyển trang không còn chớp chữ Đang mở.', 'Bấm Quay lại thì về đúng chỗ đang đọc.', 'Phông chữ nằm sẵn trong app nên không có mạng chữ vẫn đúng kiểu.', 'Tìm nhanh trả kết quả kịp theo tay gõ.'] },
    { date: '2026-12-30', title: 'Giáo án, tập giảng, tổng kết tuần', items: ['Soạn giáo án theo khung của Bộ cho tiểu học, THCS, THPT; in hoặc tải tệp Word.', 'Đồng hồ tập giảng theo từng hoạt động, lưu kết quả vào Sổ thực tập.', 'Tổng kết tuần và việc của tuần tới.', 'Tìm nhanh trong ghi chú môn học, Sổ thực tập và giáo án, gõ không dấu cũng được.'] },
    { date: '2026-12-30', title: 'Sáu công cụ mới cho sinh viên', items: ['Sổ môn học: mỗi môn một trang gom lịch, vắng, thi, hạn nộp, ghi chú, ảnh bảng và tài liệu.', 'Kế hoạch ôn thi tự chia buổi vào giờ rảnh, lỡ buổi thì xếp lại.', 'Thẻ nhớ tự hẹn ngày ôn lại.', 'Giờ rảnh chung: gửi liên kết cho bạn, app tìm giờ cả nhóm cùng rảnh.', 'Sổ thực tập sư phạm, in được thành nhật ký.', 'Sổ chi tiêu theo tháng.'] },
    { date: '2026-12-30', title: 'Hướng dẫn có hình', items: ['Thêm trang Hướng dẫn này cho cả ba vai trò và nút dấu hỏi mở đúng bài của trang đang xem.', 'App báo khi có bản cài mới.', 'Thêm ô Lịch hôm nay cho màn hình chính Android.', 'Sinh viên mẫu luôn có lịch đúng ngày hôm nay.', 'Tìm nhanh của giảng viên và Nhà trường chỉ hiện mục của mình.'] },
    { date: '2026-12-29', title: 'Bản cài Android đầu tiên và kiểm tra với QLHT', items: ['Có tệp APK, chạy được khi không có mạng.', 'Sửa cách tính cho khớp QLHT: tín chỉ điều kiện, học kỳ đang học dở, ngày bắt đầu tuần 1.', 'Đọc ảnh ngay trên điện thoại.', 'Bốn bước bắt đầu cho máy mới, xem thử bằng dữ liệu mẫu, nhắc sao lưu.', 'Sửa lỗi bật nhắc giờ làm điện thoại tự mở trang Cài đặt.', 'Giảng viên: nhắn nhiều sinh viên, giao việc có hạn, mở giờ tiếp, in biên bản.', 'Nhà trường: tra cứu toàn trường, theo dõi giảng viên, so sánh qua các học kỳ.'] },
    { date: '2026-12-28', title: 'Ba vai trò và trang sinh viên mới', items: ['Tài khoản riêng cho sinh viên, giảng viên, Nhà trường.', 'Làm lại Tổng quan, lịch học, lịch thi, bảng điểm, trợ lý hỏi đáp, xếp tín chỉ.', 'Chịu được khoảng 1000 người dùng cùng lúc trong bài thử tải.'] },
    { date: '2026-12-27', title: 'Khởi đầu Student Hub', items: ['Kế thừa UEDCalculate: thời khóa biểu, lịch thi, bảng điểm, quét ảnh.', 'Thêm cảnh báo học vụ, thủ tục, điểm rèn luyện, hồ sơ và CV, trợ lý.'] },
];

module.exports = { roles: [{ id: 'student', name: 'Sinh viên', topics: student }, { id: 'lecturer', name: 'Giảng viên', topics: lecturer }, { id: 'school', name: 'Nhà trường', topics: school }], log };
