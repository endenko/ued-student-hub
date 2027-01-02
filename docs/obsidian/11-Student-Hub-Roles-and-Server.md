---
title: Student Hub – ba vai trò và máy chủ 1000 người
date: 2026-12-28
tags:
  - student-hub
  - architecture
aliases:
  - Student Hub
---

# Student Hub: ba vai trò và máy chủ

> [!tip] Đọc ít mà đủ
> Tìm việc cần sửa trong bảng dưới rồi chỉ mở tệp đó. Muốn biết ai gọi một hàm, tra `graphify-out/graph.json` hoặc `GRAPH_REPORT.md` trước khi đọc cả thư mục.

## Bản đồ tệp

| Việc | Máy chủ | Giao diện |
|---|---|---|
| Đăng nhập, tài khoản, quyền | `hub_auth.py` | `hub/session.js`, `hub/login.js` |
| Lớp, tư vấn, thông báo, thủ tục, báo cáo | `hub_people.py` | `hub/advisor.js`, `hub/school.js`, `hub/support.js` |
| Nhắn nhiều sinh viên, việc cần làm, giờ tiếp, in biên bản | `hub_advising.py` | `hub/advising.js` |
| Tra cứu sinh viên, theo dõi giảng viên, thêm nhiều giảng viên, in báo cáo | `hub_advising.py` | `hub/school-people.js` |
| Phiếu rèn luyện, CV, câu hỏi, trợ lý AI | `hub.py` | `hub/conduct.js`, `hub/portfolio.js`, `hub/assistant.js`, `hub/staff.js` |
| Duyệt và tổng hợp điểm rèn luyện | `hub_conduct.py` | `hub/advisor.js` (giảng viên), `hub/school.js` (CTSV), `hub/conduct.js` (sinh viên, lớp trưởng) |
| Tra mã sinh viên, chỗ nối API của Trường | `student_directory.py` | không có |
| Yêu cầu của sinh viên trên nhiều máy | `GET /api/hub/mine` | `hub/requests.js` |
| Kho dữ liệu, chỉ mục, kiểm tra đầu vào | `hub_core.py` | `hub/data.js` |
| Bảng điểm: lỗi nhập, học cải thiện, đường tới mục tiêu | không có, tính ở trình duyệt | `hub/grade-insights.js`, `views/grades.js`, `views/simulator.js` |
| Dán bảng điểm từ QLHT, Excel | không có | `hub/transcript-import.js`, `hub/table-file.js`, `views/grade-forms.js` |
| Trợ lý hiểu câu hỏi về điểm và lịch | không có, trả lời trên máy | `hub/assistant-brain.js` (ý định), `hub/knowledge.js` (tìm trong `data/faq.json`) |
| Lịch 7 ngày tới, buổi kế tiếp, đếm ngày | không có | `hub/agenda.js` (tính), `hub/agenda-view.js` (vẽ), dùng ở `views/dashboard.js`, `timetable.js`, `exams.js` |
| Xếp tín chỉ, nhận ngành, trần tín chỉ theo khóa | `api_v2.py` (`academic_planner_recommend`, `_credit_limits`) | `hub/study-path.js`, `views/credit-planner.js`, `views/roadmap.js` |
| Đọc ảnh trên điện thoại | `static/app/scan.js` gọi `public/scan/worker.js` (`prepare.js`, `reader.js`, `cells.js`, `grid.js` là bản JavaScript của phần Python cùng tên), rồi `POST /api/ocr/words` xếp bảng. Dán bảng: `static/app/hub/schedule-paste.js`. Bản 0 đồng: `deploy/vercel/README.md` |
| Quét ảnh QLHT | `ocr/prepare.py` (nắn thẳng, cắt, chỉnh sáng), `ocr/engines.py`, `schedule_ocr.py` (lịch), `ocr_summary.py`, `app.py` (bảng điểm), `ocr_queue.py` (hàng chờ) | `views/ocr-center.js`, `image-editor.js` |
| Tính mức học vụ | không có, tính ở trình duyệt | `hub/risk-engine.js` |
| Thẻ, biểu đồ dùng chung | | `hub/portal-ui.js`, `css/portal.css` |
| Giới hạn số lần gọi | `limits_config.py` | `device.js` |

## Quyền

| | Sinh viên | Giảng viên | Chuyên viên | Quản trị |
|---|---|---|---|---|
| Tóm tắt học vụ | không | lớp mình | không | tất cả |
| Trao đổi tư vấn | của mình, trừ ghi chú riêng | lớp mình | không | đọc tất cả |
| Câu hỏi | của mình | không | đơn vị mình | tất cả |
| Xác nhận CV | không | không | chỉ Phòng CTSV | có |
| Điểm rèn luyện | của mình | duyệt lớp mình | xem tổng hợp, chỉ Phòng CTSV | tất cả |
| Trạng thái thủ tục | xem | xem | sửa phần đơn vị mình | sửa |
| Mở giờ tiếp, giao việc | đặt giờ, đánh dấu xong | lớp mình | không | không |
| Tra cứu sinh viên, theo dõi giảng viên | không | không | không | có, không hiện nội dung trao đổi |
| Nhập dữ liệu, tài khoản, nhật ký | không | không | không | có |

Quyền kiểm tra bằng `require(...)` ở máy chủ. Giao diện ẩn nút chỉ để gọn. `tests/test_hub_roles.py` thử từng vai trò vào từng đường dẫn quản trị.

## Các bước công việc

- **Rèn luyện**: `sent` → `reviewed` (lớp chấm) → `approved` (giảng viên duyệt, khóa điểm). Giảng viên trả lại thì `returned`, lớp chấm lại. Mở lại phiếu đã duyệt phải có lý do và được ghi nhật ký. Mỗi sinh viên một phiếu được duyệt mỗi học kỳ. Duyệt nhiều phiếu bỏ qua phiếu gửi khi chưa đăng nhập.
- **Câu hỏi**: `open` → `answered`, hỏi tiếp thì về `open`. Chuyển phòng giữ nguyên lúc bắt đầu chờ. Quá hạn là hơn 3 ngày làm việc. Cán bộ gửi kèm `seen` để không ghi đè câu trả lời của nhau.
- **Lịch hẹn**: `proposed` → `accepted` hoặc `declined` → `done`, `missed` hoặc `cancelled`. Qua giờ mà chưa ghi kết quả thì tính là chờ giảng viên. Hai lịch của một giảng viên cách nhau ít nhất 30 phút.
- **Giờ tiếp**: giảng viên mở một buổi, chia thành giờ 15 đến 60 phút (`hub_slots`), giờ trùng lịch hẹn bị bỏ qua. Sinh viên đặt thì mở một cuộc tư vấn có lịch hẹn `accepted`. Sinh viên xin đổi giờ thì giờ đó trống lại.
- **Việc cần làm**: nằm trong `plan` của cuộc tư vấn. Giảng viên thêm và xóa, cả hai bên đánh dấu xong.
- **Đã liên hệ**: có tin nhắn của giảng viên hoặc buổi gặp trong 60 ngày (`CONTACT_DAYS`, số này do nhóm làm chọn, Trường chưa quy định). Ghi chú riêng không được tính.
- **So sánh học kỳ**: mỗi lần nhập có `asOf` ghi một bản đếm mức vào `hub_snapshots`. Không có học kỳ thì không ghi.
- **Dữ liệu lớp**: nhập lại cùng học kỳ (`asOf`) giữ mốc so sánh. Sinh viên đổi lớp thì cuộc tư vấn đang mở và phiếu chưa duyệt đi theo. Lớp chưa có giảng viên hiện ở báo cáo và sinh viên được chỉ sang phòng ban.

## Quyết định cần nhớ

- Yêu cầu tải về từ tài khoản không ghi xuống máy, để máy dùng chung không giữ lại sau khi đăng xuất.
- Luồng giữa ba vai trò thử bằng `tests/browser_workflow.js` và `tests/browser_advising.js`, máy chủ thử bằng `tests/test_hub_workflow.py` và `tests/test_hub_advising.py`.

- Trợ lý trả lời câu hỏi về điểm ngay trên máy. Chỉ gửi AI khi sinh viên tự bấm, và chỉ gửi đúng câu đã gõ. Tin nhắn về khủng hoảng tâm lý không được lưu.
- Gợi ý học cải thiện dừng trước 5% chương trình khi mục tiêu là Giỏi hoặc Xuất sắc, vì vượt mức đó thì bị hạ một mức bằng.
- Thêm câu hỏi cho trợ lý: sửa `data/faq.json`. `tests/test_student_ai.py` bắt buộc mỗi câu mẫu phải tìm ra đúng mục của nó.
- Điểm từng môn không rời máy cán bộ. Máy chủ chỉ giữ tóm tắt, xem `students_import`.
- Sinh viên vẫn dùng được mọi mô-đun khi chưa đăng nhập, xem [[02-System-and-Data-Architecture]].
- Không giới hạn theo IP như một người, vì cả trường đi chung một IP khi dùng Wi-Fi.
- Băm mật khẩu có hàng chờ riêng, để lúc đông người đăng nhập các trang khác không chậm.
- Kết quả đo tải và cách chạy lại nằm ở `deploy/aws/hub/README.md`.
- Cách chạy rẻ nhất: `deploy/vps` (Lightsail hoặc VPS Việt Nam, 2 nhân 2 GB), kèm sao lưu mỗi đêm và khôi phục.
- AWS ở địa chỉ phụ: `deploy/aws/serverless` (CloudFront, S3, Lambda, chung cụm Atlas nhưng cơ sở dữ liệu riêng). Biến `db.SERVERLESS` bật cho cả Vercel và Lambda.
- Ngày luôn lấy bằng `localIso` trong `hub/agenda.js`. `toISOString` lùi một ngày trước 7 giờ sáng ở Việt Nam.
- Trần đăng ký: khóa 2021 đến 2024 từ 10 đến 25 TC, khóa 2025 trở đi từ 8 đến 20 TC, xem [[quy-che-nguon]]. CTĐT khóa 2024 không ghi học kỳ và chưa tách tự chọn, nên thứ tự môn mượn của khóa trước cùng ngành và trang có ghi rõ điều đó.
- Khớp với QLHT (đối chiếu trang thật 29/12/2026, mẫu ẩn danh trong `tests/test_portal_real_layout.py`):
  - Thể chất và quốc phòng không cộng vào tín chỉ tích lũy. Dòng "Chứng chỉ ... Điểm đạt" 0 tín chỉ báo rằng các học phần đó đã xong.
  - QLHT tính môn chưa có điểm là 0 trong điểm học kỳ đang dở. Ứng dụng bỏ qua môn đó và chưa xét cảnh báo, học bổng cho kỳ đó.
  - Dòng "Tuần 1 bắt đầu từ" luôn là của học kỳ hiện hành dù đang xem học kỳ khác, nên `weekStartFits` chỉ nhận khi đúng mùa.
  - Học kỳ 2 năm 2026-2027 bắt đầu 28/12/2026. `advanceSemester` tự chuyển học kỳ hiện tại một lần khi tới ngày.
- Kiểm thử dữ liệu trên máy: `tests/browser_data.js` (sao lưu, tệp lịch, nhập tay, ngày giao học kỳ); máy chủ nhận dữ liệu bậy: `tests/test_bad_requests.py`; 600 bảng điểm ngẫu nhiên: `tests/test_calc_parity.py`.
  - Khôi phục sao lưu xóa và ghi trong một giao dịch, tệp hỏng thì dữ liệu cũ còn nguyên.
  - Ngày tuần 1 luôn đưa về Thứ Hai (`mondayOf`). Mọi nơi hỏi "hôm nay học gì" dùng chung `classesOn`, trước ngày vào học kỳ trả rỗng.
  - `body` phải là `overflow-x: clip`. Đặt `hidden` thì mọi phần `position: sticky` (thanh trên cùng, ô hỏi trợ lý, dải kết quả) mất tác dụng.
- Máy mới: `hub/start.js` lo bốn bước đầu, ô chọn ngành theo khóa (dùng chung với Cá nhân), nhắc sao lưu. Dữ liệu mẫu có mã bắt đầu bằng `demo_`; `clearDemoData` chỉ xóa phần đó và trả lại hồ sơ, học kỳ cũ.
- Kế hoạch tín chỉ tự lưu. Đổi mức tín chỉ không ghi đè phần sinh viên đã sửa tay.
- Kiểm tra trình duyệt: `tests/browser_plan.js` chạy với đồng hồ cố định ở tuần 9 của học kỳ.
- Quét ảnh: đo lại sau mỗi lần sửa bằng `tests/ocr_bench` (dựng 75 ảnh giống QLHT rồi so từng ô). Hai bẫy đã gặp: thu ảnh xuống 960 điểm làm chữ mất nét, và lọc bilateral làm rơi gần một phần năm mã môn.
- Đọc ảnh trên điện thoại: sửa `measure_portal_grid`, `prepare.py`, `cells.py` thì sửa cả bản JavaScript rồi chạy `tests/ocr_bench/phone.js`. Đổi tệp trong `public/scan` thì tăng `SCAN_VERSION`. Bẫy đã gặp: chia cột tiết lệch vài điểm ảnh làm mất một dấu x, nên khi hai cách chia ngang điểm phải chọn cách khớp nhiều vạch kẻ hơn. Đừng bật COEP vì mất bản đồ OpenStreetMap, dùng `Document-Isolation-Policy`.
- Máy chủ mới mở nhiều bản cùng lúc trên MongoDB trống: `db.ensure_catalog` khóa để chỉ một bản nạp danh mục môn.
- Hàng chờ quét ảnh nằm trong bộ nhớ, nên dịch vụ `ocr` chỉ được chạy đúng một tiến trình. Ảnh bị xóa ngay sau khi đọc.

### Nhắc giờ trên Android 14 trở lên

Quyền "Chuông báo và lời nhắc" mặc định tắt. Plugin thông báo tự mở trang Cài đặt mỗi lần được yêu cầu đặt lịch đúng phút mà chưa có quyền, trong khi app đặt lại lịch mỗi lần dữ liệu đổi. Vì vậy `scripts/native-bridge.js` chỉ yêu cầu đúng phút khi đã có quyền; app hỏi quyền một lần lúc bật nhắc, và trong Cá nhân có nút Cho phép. Thử bằng `tests/browser_notify.js` và `tests/android_app.js`.

Hộp thông báo (`#inbox`): `static/app/hub/notify-plan.js` tính lịch báo (tóm tắt sáng tối, giờ yên tĩnh), `static/app/hub/inbox.js` ghi trước lời nhắc vào kho `inbox` và lấy tin từ `GET /api/hub/inbox` (`hub_inbox.py`, chỉ gom từ dữ liệu có sẵn, không lưu thêm). Tiêu đề tin không được chứa nội dung trao đổi vì hiện cả trên màn hình khóa. Khi app Android đang đóng, `InboxJob.java` hỏi đường dẫn đó mỗi giờ, trừ giờ yên tĩnh. Trên web, trang gửi lại lịch cho service worker mỗi 20 giây vì trình duyệt tắt service worker rảnh. Thử bằng `tests/browser_inbox.js`, `tests/notify_check.mjs`, `tests/test_hub_inbox.py`.

## Hướng dẫn sử dụng và ô lịch

- Trang `#guide`, mọi vai trò. Lời viết và chỗ khoanh số nằm ở `scripts/guide-content.js`; `static/data/guide.json` và `static/help/*.webp` là bản sinh ra, không sửa tay.
- Đổi giao diện thì chụp lại, máy chủ phải có cơ sở dữ liệu trống: `BASE=http://localhost:5057 node scripts/make-guide.js [mã bài]`. Lệnh báo tên chỗ khoanh nào không còn trên trang.
- Bản PDF: `BASE=... OUT=thư-mục node scripts/make-guide-pdf.js`.
- Đổi `VERSION` trong `static/app/version.js` mỗi lần phát hành. App Android so số này với `/api/hub/status` để báo có bản mới, nên phát hành APK trước, đưa máy chủ lên sau.
- Sau khi đổi `VERSION`, tăng số `CACHE` trong `static/sw.js` rồi chạy `python scripts/build_shell.py`. **Quên bước này thì máy đã mở app sẽ dùng mãi bản cũ**, vì service worker lấy giao diện từ bản lưu, không hỏi máy chủ từng tệp. `tests/test_app_shell.py` bắt lỗi danh sách tệp cũ, không bắt được lỗi quên tăng số.
- Dùng biểu tượng Lucide mới thì chạy `node scripts/build-icons.mjs`; `static/app/icons.js` chỉ chứa các hình đang dùng.

## Mở nhanh, chuyển trang êm

- `static/sw.js`: mỗi bản phát hành là một bộ tệp trọn vẹn. Thiếu tệp hoặc lẫn bản thì bỏ, giữ bản cũ. Cài xong gửi `version` cho trang: chưa chạm gì thì tự tải lại, đang dùng thì hiện dải "Đã có bản mới".
- `/static/` có `s-maxage` để CDN giữ gần người dùng. Trên AWS phải xóa đệm CloudFront sau mỗi lần đưa lên.
- `main.js`: `swap()` giữ trang cũ tới khi trang mới vẽ xong (tối đa 250 ms) bằng View Transitions; chỗ cuộn nhớ theo `history.state.n`.
- Thư viện biểu đồ chỉ tải khi trang có biểu đồ (`loadChart` trong `ui.js`). Phông Be Vietnam Pro ở `static/fonts`, không gọi Google.
- Kiểm: `BASE=... node tests/browser_smooth.js`.
- Ô "Lịch hôm nay": `static/app/hub/widget.js` ghi lịch 14 ngày, `TodayWidget.java` tự chọn ngày để vẽ.

## Công cụ học tập thêm ngày 30/12/2026

- Chỉ chạy trên máy sinh viên, không gửi gì lên máy chủ. IndexedDB bản 7 thêm `course_notes`, `practice_logs`, `expenses`.
- `hub/free-slots.js` tính giờ rảnh (giờ học, giờ thi, giờ bận riêng, việc đã hẹn có `endTime`), dùng chung cho `review-plan.js` và `free-time.js`.
- Buổi ôn là một `reminders` có `category: 'review'`, `examRefId`, `endTime`. Xếp lại chỉ thay các buổi chưa xong.
- Liên kết giờ rảnh `#free?n=&s=&b=` chỉ chứa tên tự đặt và 28 ngày bận hay rảnh, mỗi ô 30 phút.
- `hub/srs.js` hẹn ngày ôn thẻ: 1, 3, 8, 20, 50 ngày.
- Sổ thực tập là bản tự ghi, chưa có mẫu của khoa. Có mẫu thì sửa `practicePaper`.
- Thử bằng `tests/browser_tools.js`.
- `hub/lesson.js`: giáo án (kho `lesson_plans`, IndexedDB bản 8) theo Phụ lục IV Công văn 5512 hoặc Phụ lục 3 Công văn 2345, và đồng hồ tập giảng. Hướng dẫn năm học 2026-2027 của Bộ vẫn dẫn Công văn 5512, chưa thấy khung thay thế (tra ngày 30/12/2026).
- `hub/week.js`: tổng kết tuần, chỉ đọc. Thử hai phần này bằng `tests/browser_teaching.js`.

## Ghi nhanh, bài tập nhóm, điểm danh lớp (kt17)

- `hub/quick-parse.js` tách câu tiếng Việt thành việc, lịch thi hoặc khoản chi, chạy trên máy, không gọi AI. Thêm cách nói mới thì thêm ca vào `tests/quick_check.mjs`.
- Chia sẻ vào app: web dùng `share_target` và `sw.js` chặn POST `/chia-se` ngay trên máy; Android dùng `ACTION_SEND` qua `NativeBridge.takeUrl()`. Máy chủ không đọc nội dung chia sẻ.
- `hub/tasks.js`: mọi nơi đánh dấu xong phải đi qua `finishTask`, vì việc lặp lại phải dời sang lần sau.
- `hub/team-core.js`: nhóm nằm trong kho `teams` (IndexedDB bản 10) và trong liên kết `#team?d=`. Gộp theo từng việc, bản sửa sau thắng. Việc của mình chép sang `reminders` với mã `tm_<nhóm>_<việc>`.
- `hub_rollcall.py`: mã 6 số tính từ khóa riêng của buổi và khung 40 giây, nhận cả mã ngay trước. Mỗi sinh viên một bản ghi `buổi:mã SV` nên không ghi trùng. Sai 10 lần thì phải nhờ giảng viên ghi tay. Giữ 365 ngày. Danh sách lớp chụp lại lúc mở buổi.
- Cỡ chữ: `data-size` trên `<html>`, phóng bằng CSS `zoom`, lưu chung với giao diện.
- Thử: `tests/test_hub_rollcall.py`, `tests/browser_quick.js`, `tests/team_check.mjs`.

## Hoạt động và sự kiện (kt18)

- `hub_events.py`: đăng, đăng ký, danh sách chờ, điểm danh bằng mã (dùng chung `_code` của `hub_rollcall.py`), tổng hợp. Người đăng: quản trị và phòng CTSV thấy tất cả, khoa chỉ thấy của khoa mình, giảng viên chỉ đăng cho lớp mình.
- Còn chỗ hay phải chờ được tính từ thứ tự đăng ký, không lưu sẵn. Ai được lên chỗ thì ghi `promotedAt` để báo. Giờ lưu theo giờ Việt Nam. Giữ 1500 ngày để đủ cả khóa học.
- `static/app/hub/events-core.js` (`planSync`): việc đã đăng ký vào `reminders` với `eventId`, dự xong thì vào `activities`. Sinh viên đã xóa khỏi hồ sơ thì không tự thêm lại. Hoạt động qua giờ không tính là việc quá hạn.
- Có điểm danh không tự thành xác nhận của Trường: cán bộ vẫn phải duyệt hồ sơ, hệ thống chỉ ghi chú `event` cho từng mục.
- Nhà trường xem chuyên cần sinh hoạt lớp qua `GET /api/hub/admin/rolls`, gồm số tổng và tên sinh viên vắng từ hai buổi.
- Thử: `tests/test_hub_events.py`, `tests/events_check.mjs`, `tests/browser_events.js`.

## Đồng bộ hai máy, khảo sát, báo cáo cố vấn (kt19)

- Đồng bộ: `hub_sync.py` giữ một khối đã mã hóa cho mỗi sinh viên, số bản `rev` chống ghi đè, `tag` nhận ra mã. Trình duyệt tạo mã 16 ký tự (80 bit), dẫn khóa bằng PBKDF2, mã hóa AES-GCM trong `static/app/hub/sync.js`. Quy tắc gộp nằm riêng ở `sync-core.js`: bản ghi sửa sau thắng, xóa lan sang máy kia, ghi lại y nguyên không tính là sửa, lần đầu vào thì bản trên tài khoản thắng. Giao diện, hộp thông báo, ảnh ghi chú ở lại từng máy.
- Khảo sát: `hub_surveys.py`. Ẩn danh dùng hai sổ không nối được với nhau: `hub_survey_done` (ai đã trả lời) và `hub_survey_answers` (câu trả lời, `_id` ngẫu nhiên, không giờ gửi). Dưới 5 người trả lời thì không hiện kết quả.
- Báo cáo cố vấn: `static/app/hub/advisor-report.js`, chỉ gom số liệu sẵn có. Mẫu in do dự án soạn, chưa phải mẫu chính thức của Trường.
- Bài kiểm: `tests/sync_check.mjs`, `tests/test_hub_sync.py`, `tests/test_hub_surveys.py`, `tests/test_hub_garbage.py`, `tests/browser_sync.js`, `tests/browser_surveys.js`.

## Đơn thư, luyện đề, khóa luận, xin việc, thói quen (kt20)

- Năm trang chạy trên máy, không gọi máy chủ: `letters.js`, `quiz.js`, `thesis.js`, `jobs.js`, `habits.js`. Phần tính toán tách ở các tệp `*-core.js`. IndexedDB bản 11 thêm tám kho, đồng bộ và sao lưu tự nhận vì đọc từ `KEY_PATHS`.
- Lời văn đơn, thư do dự án soạn. Việc đã có mẫu của Trường thì dẫn sang Thủ tục, không tự soạn mẫu khác.
- `quiz-core.js` đọc đề dán vào. Gặp kiểu đề mới thì thêm ca vào `tests/study_check.mjs`. Đề ngắn gửi bằng liên kết `#quiz?d=`, đề dài gửi bằng tệp JSON. Dữ liệu nhận về đi qua `cleanQuiz`.
- Mốc khóa luận là bản ghi trong `reminders` có `thesisId`, chỉ có một nơi lưu. Hạn nộp và ngày phỏng vấn của `jobs` là `reminders` mã `<jobId>_han`, `<jobId>_hen`.
- Trích dẫn theo Phụ lục III của Trường (đề tài cấp Trường). Chưa có quy định riêng cho khóa luận của từng khoa.
- Thi tuyển viên chức: Nghị định 93/2026/NĐ-CP, tra ngày 03/01/2027. Luật đổi thì sửa cuối `jobs.js`.
- `main.js`: mở một mục (`id`, `new`, `c`) cũng là một bước trong lịch sử, tham số nằm ở `history.state.params`.
- Thử: `tests/study_check.mjs`, `tests/browser_study.js`.

## Gửi đề tài cho thầy cô, danh bạ giảng viên (kt21)

- `hub_theses.py`: `hub_mentors` (thông tin giảng viên tự điền, chỉ người đã đăng nhập xem), `hub_theses` (đề tài, tình trạng, trao đổi), `hub_thesis_locks` (một khóa luận chỉ gửi một thầy cô một lúc, chặn bấm hai lần). Tách khỏi `hub_cases` vì người hướng dẫn có thể không phụ trách lớp.
- Tình trạng: `sent` → `changes` → `sent` → `accepted` → `done`, hoặc `declined`, `withdrawn`. Đề tài đã nhận thì sinh viên không tự rút, trừ khi tài khoản giảng viên đã khóa. Giữ 1095 ngày. Quản trị không có đường đọc.
- `ref` là `thesisId` trên máy sinh viên, nhờ vậy máy khác lấy lại được đề tài.
- Danh bạ mẫu ở `static/data/lecturers.json`: tên có chữ Mẫu, email đuôi `.example`, số đầu 0100 không còn dùng. Có danh bạ thật thì thay tệp này hoặc để giảng viên tự điền, rồi bỏ `sample`.
- Thầy cô chưa có tài khoản, hoặc máy chủ không có MongoDB (Vercel): app soạn email, sinh viên tự ghi kết quả vào `contact` của đề tài.
- Giao diện: `lecturers.js`, `thesis-send.js`, `theses-admin.js`.
- Thử: `tests/test_hub_theses.py`, `tests/browser_theses.js`.
