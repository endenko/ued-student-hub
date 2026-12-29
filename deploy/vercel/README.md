# Chạy bản 0 đồng: Vercel Hobby và MongoDB Atlas Free

Ảnh QLHT được đọc ngay trên điện thoại của sinh viên. Máy chủ chỉ nhận chữ và vị trí để xếp thành bảng, không lưu lại.

## Mở bản thử

1. Trên Vercel, tạo dự án mới từ kho `ued-student-hub`. `vercel.json` đã có đủ cấu hình.
2. Chỉ thử quét ảnh thì chưa cần MongoDB. Muốn thử tài khoản ba vai trò thì tạo cụm Atlas **Free**, rồi đặt các biến dưới đây trong Settings, Environment Variables. Không gửi chuỗi kết nối qua chat.
3. Mỗi nhánh có một địa chỉ xem trước riêng. Muốn người ngoài mở được thì tắt Deployment Protection cho bản xem trước.

| Biến | Ý nghĩa |
|---|---|
| `MONGODB_URI` | Chuỗi kết nối Atlas. Thiếu thì dữ liệu tài khoản chỉ nằm tạm trong bộ nhớ và sẽ mất. |
| `HUB_ADMIN_LOGIN`, `HUB_ADMIN_PASSWORD` | Tài khoản quản trị đầu tiên |
| `OCR_ENABLED` | `1`: máy yếu được nhờ máy chủ đọc ảnh. `phone`: máy chủ không bao giờ nhận ảnh. `0`: tắt hẳn quét ảnh |
| `OCR_SERVER_DAILY` | Số ảnh máy chủ đọc hộ mỗi ngày cho cả hệ thống, mặc định 30 để không vượt 4 giờ CPU mỗi tháng của gói Hobby |

## Đã kiểm tra gì (29/12/2026)

- 75 ảnh dựng giống QLHT, đọc trong Chromium: đúng 99,7% số ô. Máy chủ đọc cùng bộ ảnh cũng khoảng 99,7%. Chạy lại: `tests/ocr_bench/phone.js` rồi `tests/ocr_bench/run.py /tmp/ocr --phone --bad`.
- Trên máy thử, một ảnh mất khoảng 7 giây khi dùng một nhân và khoảng 3 giây khi Chrome cho dùng nhiều nhân. Bộ nhớ tăng khoảng 450 MB lúc đọc.
- Lần quét đầu tải khoảng 20 MB rồi giữ lại trên máy. App Android có sẵn phần này.
- Hai bản máy chủ chạy riêng, ổ đĩa chỉ đọc, chung một MongoDB, lần lượt nhận yêu cầu như trên Vercel: luồng sinh viên, giảng viên, nhà trường đều đạt. Khởi động 1,4 đến 2 giây.
- Đã chạy trên Vercel thật tại https://ued-student-hub.vercel.app: quét ảnh mẫu và các cách dự phòng đều đạt. Chưa nối Atlas ở đó.
- **Chưa thử trên điện thoại thật.** Thời gian đọc ở máy yếu và iPhone là điều cần đo trước khi mời 100 người.

## Hướng dẫn cho 5 đến 10 sinh viên thử

Nên có ít nhất hai iPhone và hai máy Android cũ (RAM 3 GB trở xuống).

1. Mở địa chỉ bản thử bằng Safari hoặc Chrome, dùng Wi-Fi cho lần đầu.
2. Vào **Quét ảnh từ QLHT**. Quét ba ảnh: bảng điểm, thời khóa biểu, lịch thi. Mỗi loại thử một ảnh chụp màn hình và một ảnh chụp bằng máy khác.
3. Với mỗi ảnh, ghi lại: tên máy, số giây chờ, số ô sai, có lúc nào trang tự tải lại hoặc đứng không.
4. Che họ tên và mã sinh viên trước khi gửi lại ảnh nào cho nhóm làm app.

Mở cho 100 người khi: không máy nào bị đứng, máy chậm nhất đọc xong dưới 60 giây, và ít nhất 97% số ô đúng.

## Giới hạn cần biết

- Gói Hobby của Vercel chỉ dành cho việc cá nhân, không thương mại. Khi Trường dùng chính thức thì cần gói trả phí hoặc máy chủ riêng, xem [deploy/vps](../vps/README.md).
- Atlas Free chịu khoảng 100 thao tác mỗi giây, đủ cho 100 người thử, không đủ cho cả trường.
- Thư viện dùng trong `public/scan`: OpenCV và mô hình PaddleOCR (Apache 2.0), ONNX Runtime Web (MIT). Dựng lại bằng `scripts/build_scan_assets.py`.
