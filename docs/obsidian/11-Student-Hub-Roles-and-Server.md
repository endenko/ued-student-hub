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
| Phiếu rèn luyện, CV, câu hỏi, trợ lý AI | `hub.py` | `hub/conduct.js`, `hub/portfolio.js`, `hub/assistant.js`, `hub/staff.js` |
| Kho dữ liệu, chỉ mục, kiểm tra đầu vào | `hub_core.py` | `hub/data.js` |
| Bảng điểm: lỗi nhập, học cải thiện, đường tới mục tiêu | không có, tính ở trình duyệt | `hub/grade-insights.js`, `views/grades.js`, `views/simulator.js` |
| Dán bảng điểm từ QLHT, Excel | không có | `hub/transcript-import.js`, `hub/table-file.js`, `views/grade-forms.js` |
| Trợ lý hiểu câu hỏi về điểm và lịch | không có, trả lời trên máy | `hub/assistant-brain.js` (ý định), `hub/knowledge.js` (tìm trong `data/faq.json`) |
| Lịch 7 ngày tới, buổi kế tiếp, đếm ngày | không có | `hub/agenda.js` (tính), `hub/agenda-view.js` (vẽ), dùng ở `views/dashboard.js`, `timetable.js`, `exams.js` |
| Xếp tín chỉ, nhận ngành, trần tín chỉ theo khóa | `api_v2.py` (`academic_planner_recommend`, `_credit_limits`) | `hub/study-path.js`, `views/credit-planner.js`, `views/roadmap.js` |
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
| Trạng thái thủ tục | xem | xem | sửa | sửa |
| Nhập dữ liệu, tài khoản, nhật ký | không | không | không | có |

Quyền kiểm tra bằng `require(...)` ở máy chủ. Giao diện ẩn nút chỉ để gọn. `tests/test_hub_roles.py` thử từng vai trò vào từng đường dẫn quản trị.

## Quyết định cần nhớ

- Trợ lý trả lời câu hỏi về điểm ngay trên máy. Chỉ gửi AI khi sinh viên tự bấm, và chỉ gửi đúng câu đã gõ. Tin nhắn về khủng hoảng tâm lý không được lưu.
- Gợi ý học cải thiện dừng trước 5% chương trình khi mục tiêu là Giỏi hoặc Xuất sắc, vì vượt mức đó thì bị hạ một mức bằng.
- Thêm câu hỏi cho trợ lý: sửa `data/faq.json`. `tests/test_student_ai.py` bắt buộc mỗi câu mẫu phải tìm ra đúng mục của nó.
- Điểm từng môn không rời máy cán bộ. Máy chủ chỉ giữ tóm tắt, xem `students_import`.
- Sinh viên vẫn dùng được mọi mô-đun khi chưa đăng nhập, xem [[02-System-and-Data-Architecture]].
- Không giới hạn theo IP như một người, vì cả trường đi chung một IP khi dùng Wi-Fi.
- Băm mật khẩu có hàng chờ riêng, để lúc đông người đăng nhập các trang khác không chậm.
- Kết quả đo tải và cách chạy lại nằm ở `deploy/aws/hub/README.md`.
- Cách chạy rẻ nhất: `deploy/vps` (Lightsail hoặc VPS Việt Nam, 2 nhân 2 GB), kèm sao lưu mỗi đêm và khôi phục.
- Ngày luôn lấy bằng `localIso` trong `hub/agenda.js`. `toISOString` lùi một ngày trước 7 giờ sáng ở Việt Nam.
- Trần đăng ký: khóa 2021 đến 2024 từ 10 đến 25 TC, khóa 2025 trở đi từ 8 đến 20 TC, xem [[quy-che-nguon]]. CTĐT khóa 2024 không ghi học kỳ và chưa tách tự chọn, nên thứ tự môn mượn của khóa trước cùng ngành và trang có ghi rõ điều đó.
- Kế hoạch tín chỉ tự lưu. Đổi mức tín chỉ không ghi đè phần sinh viên đã sửa tay.
- Kiểm tra trình duyệt: `tests/browser_plan.js` chạy với đồng hồ cố định ở tuần 9 của học kỳ.
- Quét ảnh: đo lại sau mỗi lần sửa bằng `tests/ocr_bench` (dựng 75 ảnh giống QLHT rồi so từng ô). Hai bẫy đã gặp: thu ảnh xuống 960 điểm làm chữ mất nét, và lọc bilateral làm rơi gần một phần năm mã môn.
- Hàng chờ quét ảnh nằm trong bộ nhớ, nên dịch vụ `ocr` chỉ được chạy đúng một tiến trình. Ảnh bị xóa ngay sau khi đọc.
