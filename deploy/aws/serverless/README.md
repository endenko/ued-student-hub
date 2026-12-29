# Student Hub trên AWS, chạy ở địa chỉ phụ

Bộ này tách hẳn khỏi trang `uedcalculategrade.id.vn` (stack `ued-grade-staging`). Chỉ dùng chung tài khoản AWS và cụm MongoDB Atlas, còn cơ sở dữ liệu là `ued_student_hub` riêng.

| Phần | Việc |
|---|---|
| CloudFront | Địa chỉ `https` duy nhất. `/static/*` và `/scan/*` lấy từ S3, còn lại chuyển tới Lambda |
| S3 (không công khai) | Giao diện và bộ đọc ảnh chạy trên điện thoại |
| HTTP API, Lambda Python 3.12 | Trang và API. Chỉ nhận yêu cầu có mã bí mật do CloudFront gắn |
| MongoDB Atlas | Tài khoản ba vai trò, thông báo, hỏi đáp, bộ đếm giới hạn |

Máy chủ chạy `OCR_ENABLED=phone`: điện thoại tự đọc ảnh, ảnh không bao giờ lên máy chủ. Máy không tự đọc được thì dán bảng từ QLHT.

## Đưa bản mới lên

```bash
python deploy/aws/serverless/build.py /tmp/hub      # hub.zip, site.json.gz, template.yaml
```

1. Lần đầu tạo stack `ued-student-hub` với `CodeKey` trống để có kho S3 (`SiteBucket`).
2. Tải `hub.zip` lên `_deploy/hub-<mã>.zip`. Mỗi bản một tên, nếu không Lambda sẽ không đổi mã.
3. Đưa từng tệp trong `site.json.gz` lên đúng khóa, kèm `ContentType`, `CacheControl`, `ContentEncoding` ghi trong đó.
4. Cập nhật stack với `CodeKey` mới, các tham số khác giữ nguyên. Lần đầu có mã thì điền `MongoUri`, `AdminPassword` (từ 12 ký tự), `OriginSecret` (chuỗi ngẫu nhiên dài).
5. Xóa đệm CloudFront `/*`.

Tên miền riêng: xin chứng chỉ ACM ở `us-east-1`, thêm bản ghi DNS, rồi điền `Domain` và `CertificateArn`.

## Giới hạn cần biết

- Tài khoản AWS này chỉ được chạy **10 Lambda cùng lúc cho mọi trang**, kể cả trang đang chạy. HTTP API ở đây chặn ở 20 yêu cầu mỗi giây để bớt lấn trang cũ. Đủ cho nhóm thử 5 đến 10 người. Trước khi mời 100 người, hãy xin AWS nâng "Concurrent executions" (miễn phí).
- Lần mở đầu tiên trên một cơ sở dữ liệu trống mất khoảng một phút vì phải nạp danh mục môn, trong lúc đó trang báo lỗi. Sau đó khởi động nguội mất chừng 2 giây.
- Mật khẩu quản trị đầu tiên nằm ở Parameter Store, tên `/ued-student-hub/admin-password`, tên đăng nhập `quantri`. Phải đổi ngay lần đăng nhập đầu.
- Người dùng IAM hiện tại bị cấm gắn quyền cho role, nên Lambda chạy với role không có quyền nào và **chưa ghi nhật ký**. Khi quản trị tài khoản AWS cho phép, đặt `Logs=yes`.
- Nếu sau này chuyển `uedcalculategrade.id.vn` sang Student Hub, phải bỏ nhánh `cloudOcr` dành riêng cho tên miền đó trong `static/app/views/ocr-center.js`.
