---
title: UED Student Hub
emoji: 🎓
colorFrom: blue
colorTo: yellow
sdk: docker
app_port: 7860
pinned: false
---

# UED Student Hub

Hệ thống cho sinh viên Trường Đại học Sư phạm – Đại học Đà Nẵng, gồm web app và app Android, phát triển tiếp từ [UEDCalculate](https://github.com/endenko/UEDCalculate) và giữ nguyên giao diện của nó.

## Ba vai trò

| Vai trò | Màn hình | Việc làm được |
|---|---|---|
| Sinh viên | `#dashboard` và năm mô-đun bên dưới, `#support` | Xem học vụ, lịch học, thủ tục, CV và AI. Có tài khoản thì nhắn được cho giảng viên phụ trách, nhận lịch hẹn và thông báo của lớp. |
| Giảng viên | `#advisor` | Theo dõi mức học vụ của các lớp mình phụ trách, tư vấn, hẹn gặp, ghi chú riêng, xem phiếu rèn luyện, đăng thông báo cho lớp. |
| Nhà trường | `#school` | Nhập dữ liệu từ tệp QLHT, đặt trạng thái và hạn của thủ tục, báo cáo, trả lời câu hỏi, xác nhận hồ sơ, cấp tài khoản, xem nhật ký. |

Tài khoản do quản trị cấp kèm mật khẩu tạm, người dùng phải đổi ở lần đăng nhập đầu. Quản trị đầu tiên lấy từ `HUB_ADMIN_LOGIN` và `HUB_ADMIN_PASSWORD` (ít nhất 12 ký tự), chỉ có tác dụng khi chưa có quản trị nào. Chuyên viên chỉ thấy câu hỏi của đơn vị mình; chỉ Phòng Công tác sinh viên và quản trị xác nhận được hồ sơ.

## Năm mô-đun

| Mô-đun | Màn hình | Việc làm được |
|---|---|---|
| 1. Cảnh báo học vụ | `#warnings` | Soi điểm, lịch thi, chuyên cần theo ngưỡng của quy chế từng khóa. Nhắc tối đa hai lần cho mỗi rủi ro. Dự kiến học kỳ tốt nghiệp. |
| 2. Thủ tục sinh viên | `#procedures` | 25 thủ tục có nơi nhận, các bước, hồ sơ, mẫu đơn, nguồn. |
| 3. Hồ sơ năng lực và rèn luyện | `#portfolio`, `#conduct`, `#conduct-review` | CV có mã QR kiểm tra mục đã được Trường xác nhận. Phiếu rèn luyện hai cột, lớp trưởng chấm cột lớp qua liên kết. |
| 4. Trợ lý hỏi đáp | `#assistant` | Trả lời theo nội dung có nguồn, chuyển câu khó cho phòng ban, có thể ẩn tên. AI là tùy chọn. |
| 5. UED Calculate | `#targets` và các màn hình cũ | Điểm thi cần đạt cho từng mức điểm chữ, đặt cạnh lịch học và lịch thi. |

Trang `#staff` rà soát tệp điểm ngay trên máy, không cần đăng nhập và không gửi gì đi.

### Dữ liệu nằm ở đâu

Điểm, lịch, hoạt động và tệp minh chứng nằm trên máy sinh viên. Máy chủ chỉ nhận phiếu rèn luyện, hồ sơ xin xác nhận và câu hỏi khi sinh viên bấm gửi, rồi tự xóa sau `HUB_RETENTION_DAYS` ngày (mặc định 180).

Khi quản trị bấm "Lưu vào hệ thống", máy chủ nhận thêm bản tóm tắt của từng sinh viên: mã, họ tên, lớp, khoa, mức học vụ, điểm tích lũy, số tín chỉ và lý do. Điểm từng môn ở lại trên máy cán bộ. Bản tóm tắt giữ 400 ngày kể từ lần nhập cuối, trao đổi tư vấn và nhật ký giữ 365 ngày. Giảng viên chỉ xem được lớp mình phụ trách. Trợ lý AI không được gửi điểm hay lịch.

### Còn phải chốt với Trường

- Căn cứ và sự đồng ý để lưu tóm tắt học vụ của sinh viên trên máy chủ, và nơi đặt máy chủ. Trước khi chốt chỉ dùng dữ liệu mẫu.
- Mẫu phiếu rèn luyện theo Thông tư 40/2026. Hiện mẫu này chấm theo năm mục lớn, mẫu B01.QT824-02 vẫn chọn được.
- Cột trong tệp QLHT thật. Trình đọc đang nhận các tên cột thường gặp, bấm "Tải tệp mẫu" để xem.

## Phần kế thừa từ UED Calculate

- **Local-first & Không cần tài khoản**: Mọi dữ liệu học tập (bảng điểm, thời khóa biểu, lịch thi, nhắc nhở, kịch bản mô phỏng) lưu trực tiếp trong **IndexedDB** (`ued_calculate_db`, 11 stores) ngay trên thiết bị. SQLite trên server chỉ phục vụ danh mục học phần & CTĐT UED.
- **OCR đa loại có bước kiểm tra & xác nhận trước khi lưu**:
  - Thời khóa biểu (nhận diện thứ, tiết, **tuần học rời rạc**, phòng học).
  - Lịch thi (ngày thi, giờ, phòng, SBD, hình thức thi).
  - Bảng điểm học kỳ / tích lũy (đối chiếu danh mục UED & fuzzy matching).
  - Tóm tắt GPA/CPA (chỉ trích xuất chỉ số tổng kết — **không tự bịa môn học**).
  - Điểm thành phần học phần (chuyên cần, BP, GK, CK).
- **Trình chỉnh sửa ảnh tích hợp**: Cắt vùng chọn, xoay trái/phải 90° & xoay mịn, phóng to, chỉnh độ sáng/tương phản trực tiếp trên trình duyệt trước khi gửi OCR.
- **Thời khóa biểu đúng tuần học**: Lưới lịch Tuần / Ngày / Toàn học kỳ, thanh cột giờ học theo tuần, phát hiện trùng lịch học (có xét tuần học rời rạc), đường giờ hiện tại và xuất `.ics` chuẩn RFC 5545.
- **Lịch thi & Hạn có đếm ngược**: 4 chế độ xem (Danh sách, Đếm ngược, Tuần, Tháng), cảnh báo trùng giờ với thời khóa biểu, nhắc nhiều mốc (7 ngày, 3 ngày, 1 ngày, 3 giờ, 30 phút).
- **Quản lý nhiều học kỳ & Tính GPA / CPA chuẩn quy chế UED**:
  - Tách biệt rõ **GPA học kỳ** vs **CPA tích lũy** (luôn tính theo trọng số tín chỉ, **không** lấy trung bình cộng GPA các kỳ).
  - Chọn nhiều học kỳ tùy ý để tính CPA theo phạm vi.
  - Hỗ trợ đúng quy chế theo khóa: **QĐ 1473** (khóa ≤ 2020), **QĐ 1586** (khóa 2021–2024), **QĐ 1586 + QĐ 1498** (khóa 2025+).
  - Tính toán bằng `Decimal` (backend) & số nguyên tỷ lệ `×10000` (offline client-side).
- **Mô phỏng What-If (4 chế độ)**: Mục tiêu CPA, Thử điểm từng môn (không làm đổi bảng điểm gốc), Học cải thiện, Dự đoán tốt nghiệp (có xét quy tắc hạ bậc khi học lại > 5%).
- **Tiến độ CTĐT & Danh mục học phần**: Kết nối 68 chương trình đào tạo UED (`data/ke_hoach_dao_tao.json`) & tìm kiếm không dấu toàn bộ học phần.
- **PWA Offline-first**: Cài ra màn hình chính điện thoại, Service Worker v3 lưu sẵn app shell & biểu ngữ nhắc nhở không trùng lặp.
- **Sao lưu & Khôi phục**: Xuất/nhập JSON đầy đủ, xuất Excel (`.xlsx`), xuất lịch `.ics`, khôi phục bản chụp tạm, xóa toàn bộ dữ liệu.
- **Tiện ích UED bổ sung**: Tính Điểm rèn luyện (Thông tư 16/2015) & tin tức công khai `ued.udn.vn`.

## Chạy nhanh trên máy local

```bash
python -m venv .venv
.venv\Scripts\activate      # Windows
# source .venv/bin/activate # macOS / Linux

pip install -r requirements.txt
python seed_db.py

set OCR_LIGHT=1             # Windows CMD (PowerShell: $env:OCR_LIGHT="1")
python app.py
```

Mở trình duyệt tại `http://127.0.0.1:5000`.

## Kiểm thử tự động

```bash
# Backend & OCR tests
$env:OCR_LIGHT="1"
.venv\Scripts\python.exe -m pytest -q --ignore=tests/test_queue_gunicorn.py -k "not test_consumer_survives_fork"
```

Kiểm tra trên trình duyệt (cần Playwright):

```bash
HUB_ADMIN_LOGIN=quantri HUB_ADMIN_PASSWORD=mat-khau-thu-001 PORT=5055 OCR_LIGHT=1 python app.py
ADMIN_PASSWORD=mat-khau-thu-001 node tests/browser_roles.js
ADMIN_PASSWORD=mat-khau-thu-001 node tests/browser_hub.js
npm run build:www && node tests/browser_app_shell.js
```

## Cấu trúc dự án

- `hub.py`: API của Student Hub. `static/app/hub/`: giao diện và bộ máy tính của năm mô-đun. `static/data/`: nội dung thủ tục và hỏi đáp.

- `app.py` — Flask server, OCR queue, legacy routes (`/legacy` giữ giao diện cũ).
- `api_v2.py` — Blueprint API v2 (`/api/academic/*`, `/api/timetable/*`, `/api/examinations/*`, `/api/reminders/*`, `/api/calendar/ics`).
- `ocr_summary.py` — Parser OCR tóm tắt GPA/CPA & điểm thành phần.
- `schedule_ocr.py` — Parser OCR thời khóa biểu (tuần rời rạc & định dạng mobile) và lịch thi.
- `regulations.py`, `solver.py`, `advising.py`, `roadmap.py`, `db.py`, `calendar_feed.py`, `export_xlsx.py` — Core logic kế thừa từ `CaculateGradeUED`.
- `static/app/` — Frontend module ES6 local-first (`db.js`, `calc-engine.js`, `backup.js`, `ui.js`, `image-editor.js`, `main.js`, `views/*`).
- `static/css/uedcalculate.css` — Design system UED Calculate (`Be Vietnam Pro`, `#2455D6`, `#FFE45C`, Responsive Desktop/Mobile).
- `static/manifest.webmanifest`, `static/sw.js` — PWA Manifest & Service Worker v3.
- `docs/obsidian/` — Tài liệu kiến trúc chuẩn Obsidian Flavored Markdown.
- `graphify-out/` — Đồ thị phụ thuộc mã nguồn (Graphify AST).

## Triển khai

- **Vercel và MongoDB Atlas miễn phí**: xem [deploy/vercel](deploy/vercel/README.md). Ảnh QLHT được đọc ngay trên điện thoại, máy chủ chỉ xếp chữ thành bảng.
- **AWS không máy chủ (CloudFront, S3, Lambda, MongoDB Atlas)**: xem [deploy/aws/serverless](deploy/aws/serverless/README.md). Chạy ở địa chỉ phụ, tách khỏi trang UED Calculate đang có.
- **Docker / Cloud Run / Hugging Face Spaces (Full PaddleOCR + VietOCR)**: `docker build -t uedcalculate . && docker run -p 7860:7860 uedcalculate`.
- **Rẻ nhất (Lightsail hoặc VPS Việt Nam, một lệnh cài)**: xem `deploy/vps/README.md`.
- **AWS (một máy EC2, đặt được ở Hà Nội)**: xem `deploy/aws/hub/README.md`.
- **Android**: GitHub Actions dựng APK ở mỗi pull request, tải trong mục Artifacts. Xem `docs/obsidian/05-Capacitor-Mobile-Guide.md`.

## Bảo mật & Quyền riêng tư

- Ứng dụng **không** yêu cầu đăng ký tài khoản.
- Trên iOS/Android, ứng dụng chỉ xử lý ảnh bạn chọn từ thư viện ảnh hoặc camera (tuân thủ OS sandboxing, không tự đọc màn hình ứng dụng khác).
- Ảnh gốc OCR chỉ được lưu khi bạn chủ động tick chọn "Lưu giữ ảnh gốc trong lịch sử OCR trên máy".
