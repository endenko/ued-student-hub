# Student Hub trên AWS

Một máy EC2 chạy web, MongoDB và HTTPS bằng Docker Compose. Ổ dữ liệu tách riêng, mã hóa, chụp lại mỗi đêm và giữ 14 bản. Không mở cổng SSH, vào máy bằng SSM Session Manager.

**Chạy template này là bắt đầu tốn tiền.** Mức tiền tùy loại máy và khu vực, xem AWS Pricing Calculator trước khi tạo.

| | Thí điểm, dữ liệu mẫu | Hồ sơ thật |
|---|---|---|
| Nơi đặt | Singapore | Local Zone Hà Nội |
| `Zone` | `ap-southeast-1a` | `ap-southeast-1-han-1a` |
| `BorderGroup` | `ap-southeast-1` | `ap-southeast-1-han-1` |
| `InstanceType` | `t3.medium` | `m7i.large`, xem loại máy đang bán ở khu này |

Đặt máy ở Hà Nội chưa trả lời hết câu hỏi pháp lý về nhà cung cấp nước ngoài. Pháp chế của Trường cần xác nhận trước khi đưa hồ sơ thật vào.

## Các bước

1. Nếu dùng Hà Nội, bật Local Zone: `aws ec2 modify-availability-zone-group --region ap-southeast-1 --group-name ap-southeast-1-han-1 --opt-in-status opted-in`
2. Tạo tệp `hub.env` trên máy của bạn, không đưa vào git:

   ```
   MONGO_PASSWORD=<openssl rand -hex 24>
   HUB_STAFF_KEY=<openssl rand -hex 24>
   OCR_ENABLED=0
   ```

   `MONGO_PASSWORD` chỉ dùng chữ và số vì nằm trong địa chỉ kết nối. Bật quét ảnh thì đặt `OCR_ENABLED=1`.
3. Cất vào SSM rồi xóa tệp: `aws ssm put-parameter --region ap-southeast-1 --name /ued-hub/env --type SecureString --value file://hub.env`
4. Tạo stack: `aws cloudformation deploy --region ap-southeast-1 --stack-name ued-hub --template-file deploy/aws/hub/template.yml --capabilities CAPABILITY_IAM --parameter-overrides Domain=hub.example.edu.vn`
5. Lấy `ElasticIP` trong phần Outputs, trỏ tên miền về đó. Caddy tự xin chứng chỉ khi tên miền đã trỏ đúng.
6. Mở `https://<tên miền>/health`.

Nhật ký cài đặt nằm ở `/var/log/ued-hub.log` trên máy.

## Cập nhật và khôi phục

- Cập nhật mã, chạy trong Session Manager: `cd /opt/ued-hub && git pull && cd deploy/aws/hub && docker compose -f compose.yml up -d --build`
- Chạy lại CloudFormation có thể thay máy mới khi Ubuntu ra ảnh mới. Ổ dữ liệu vẫn giữ, nhưng hãy chụp một bản trước.
- Khôi phục: tạo ổ từ bản chụp, thay ổ đang gắn ở `/srv/hub`, khởi động lại.
- Xóa stack không xóa ổ dữ liệu. Ổ đó vẫn tính tiền cho tới khi bạn tự xóa.

Đường Lambda, SQS và Atlas trong `deploy/aws/build.py` vẫn dùng được cho nội dung công khai và dữ liệu mẫu.
