# Chạy Student Hub trên máy rẻ

Một máy Ubuntu, một lệnh cài. Cùng phần mềm với `deploy/aws/hub`, chỉ khác nơi đặt máy.

## Chọn máy

Đo ngày 28/12/2026 bằng `tests/load/hub.js`: 1000 sinh viên cùng mở app rồi cứ vài giây lại tra môn, gửi phiếu hoặc gửi câu hỏi, tất cả chung một địa chỉ IP. Cả hệ thống bị giới hạn số nhân và 1,7 GB RAM, quét ảnh tắt.

| Máy | Yêu cầu lỗi | Mở app, một nửa số người | Đọc dữ liệu, 95% số lần dưới |
|---|---|---|---|
| 2 nhân | 0 trên 36.859 | 0,12 giây | 0,4 giây |
| 2 nhân, MongoDB cách 40 ms (máy ở Việt Nam, Atlas ở Singapore) | 0 trên 37.021 | 0,14 giây | 0,33 giây |
| 1 nhân | 0 trên 28.814 | 8,3 giây | 4,2 giây |
| 0,4 nhân (Lightsail 12 hoặc 24 USD khi đã dùng hết phần tăng tốc) | 6,9% | 44 giây | 25 giây |

1000 tài khoản cùng bấm đăng nhập trong một giây trên máy 2 nhân (`tests/load/login.js`): tất cả vào được, một nửa sau 29 giây, người cuối sau 56 giây. Trong lúc đó các trang khác trả lời trong 0,03 giây. Sinh viên giữ đăng nhập 30 ngày nên việc này hiếm khi lặp lại.

Vì vậy cần **2 nhân và 2 GB RAM trở lên**. Nhân của máy thuê có thể yếu hơn máy đo, nên hãy chạy lại bài đo trên máy thật trước khi mở cho cả trường.

### Quét ảnh cho 100 người dùng thử

Đo cùng ngày bằng `tests/load/scan.js` chạy chung với `hub.js` (100 người dùng bình thường ở nền), ảnh là ảnh chụp màn hình bằng điện thoại, máy 2 nhân và 1,7 GB RAM, MongoDB nằm trên máy:

| | 30 người gửi ảnh trong 10 giây | 100 người gửi ảnh trong 60 giây |
|---|---|---|
| Đọc một ảnh | 4 giây | 3,8 giây |
| Chờ kết quả, một nửa số người / người cuối | 58 giây / 1 phút 55 | 2 phút 43 / 5 phút 32 |
| Yêu cầu lỗi | 0 | 0 |
| Trang khác, 95% số lần dưới | 0,01 giây | 0,01 giây |
| RAM cao nhất của cả hệ thống | 989 MB | 1.026 MB |

Máy 2 nhân 2 GB đủ cho cả quét ảnh, mỗi phút khoảng 15 ảnh. Tắt quét ảnh thì đặt `OCR_ENABLED=0`.
Khi Lightsail đã dùng hết phần tăng tốc (0,4 nhân), 20 người cùng gửi ảnh vẫn không lỗi nhưng mỗi ảnh mất 24 giây và người cuối chờ 8 phút. Trang khác vẫn trả lời trong 0,2 giây. VPS cho dùng hết nhân liên tục thì không gặp cảnh này.
Lightsail 12 và 24 USD chạy hết 2 nhân nhờ phần tăng tốc tích lũy, còn mức chạy liên tục chỉ là 20% mỗi nhân. Phần tích lũy đầy đủ tương đương 24 giờ ở mức 20%, ước tính được khoảng 9 giờ liền có 1000 người dùng dồn dập như bài đo (bài đo dùng 1,4 nhân). Gói Compute 42 USD không có giới hạn này.

## Cài

1. Tạo máy Ubuntu 24.04. Mở cổng 80 và 443 (TCP) và 443 (UDP). Trên Lightsail, gắn thêm IP tĩnh và chỉ cho cổng 22 từ địa chỉ của bạn.
2. Trỏ bản ghi A của tên miền về IP của máy.
3. Nếu dùng Atlas: tạo cụm ở Singapore, thêm IP của máy vào Network Access, lấy địa chỉ kết nối.
4. Vào máy rồi chạy:

   ```
   curl -fsSLO https://raw.githubusercontent.com/endenko/ued-student-hub/main/deploy/vps/install.sh
   sudo bash install.sh
   ```

   Bộ cài hỏi tên miền và địa chỉ MongoDB. Để trống địa chỉ MongoDB thì dữ liệu nằm ngay trên máy.

Chạy lại `sudo bash /opt/ued-hub/deploy/vps/install.sh` để cập nhật. Cấu hình nằm ở `/opt/ued-hub/deploy/aws/hub/.env`.

## Chọn MongoDB

| | Dùng khi | Giới hạn |
|---|---|---|
| Trên máy | Muốn rẻ nhất, hoặc dữ liệu phải ở Việt Nam | Máy hỏng thì phải khôi phục từ bản sao lưu |
| Atlas Free | Dùng thử, vài trăm người | 100 thao tác mỗi giây, 0,5 GB, không có sao lưu tự động |
| Atlas Flex | Mở cho cả trường | 500 thao tác mỗi giây, 5 GB, chụp lại mỗi ngày |

Bài đo 1000 người cần khoảng 150 thao tác mỗi giây.

## Sao lưu

Mỗi đêm 1:30 giờ Việt Nam máy chép toàn bộ dữ liệu vào `/srv/hub/backup` và giữ 14 bản, kể cả khi dùng Atlas. Nếu MongoDB chạy trên máy thì bản sao nằm cùng ổ đĩa, nên phải bật thêm chụp máy tự động của nhà cung cấp (Lightsail: Snapshots, Automatic snapshots).

Khôi phục, ghi đè dữ liệu hiện có: `sudo bash /opt/ued-hub/deploy/vps/backup.sh restore /srv/hub/backup/<tệp>`
