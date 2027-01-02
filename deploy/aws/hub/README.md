# Student Hub trên AWS

> Muốn rẻ nhất thì xem [deploy/vps](../../vps/README.md): cùng phần mềm này trên một máy 2 nhân, từ khoảng 12 USD mỗi tháng. Cách dưới đây dành cho lúc cần ổ dữ liệu tách riêng hoặc đặt máy ở Hà Nội.

Một máy EC2 chạy web, quét ảnh, Redis, MongoDB và HTTPS bằng Docker Compose. MongoDB có thể chuyển sang Atlas. Ổ dữ liệu tách riêng, mã hóa, chụp lại mỗi đêm và giữ 14 bản. Không mở cổng SSH, vào máy bằng SSM Session Manager.

**Chạy template này là bắt đầu tốn tiền.** Mức tiền tùy loại máy và khu vực, xem AWS Pricing Calculator trước khi tạo.

| | Thí điểm, dữ liệu mẫu | Hồ sơ thật |
|---|---|---|
| Nơi đặt | Singapore | Local Zone Hà Nội |
| `Zone` | `ap-southeast-1a` | `ap-southeast-1-han-1a` |
| `BorderGroup` | `ap-southeast-1` | `ap-southeast-1-han-1` |
| `InstanceType` | `c7i.xlarge` | `c7i.xlarge` hoặc `m7i.xlarge`, xem loại máy đang bán ở khu này |

Đặt máy ở Hà Nội chưa trả lời hết câu hỏi pháp lý về nhà cung cấp nước ngoài. Pháp chế của Trường cần xác nhận trước khi đưa hồ sơ thật vào.

## Các bước

1. Nếu dùng Hà Nội, bật Local Zone: `aws ec2 modify-availability-zone-group --region ap-southeast-1 --group-name ap-southeast-1-han-1 --opt-in-status opted-in`
2. Tạo tệp `hub.env` trên máy của bạn, không đưa vào git:

   ```
   MONGO_PASSWORD=<openssl rand -hex 24>
   HUB_ADMIN_LOGIN=quantri
   HUB_ADMIN_PASSWORD=<openssl rand -hex 12>
   OCR_ENABLED=1
   ```

   `MONGO_PASSWORD` chỉ dùng chữ và số vì nằm trong địa chỉ kết nối. Tắt quét ảnh thì đặt `OCR_ENABLED=0`.
3. Cất vào SSM rồi xóa tệp: `aws ssm put-parameter --region ap-southeast-1 --name /ued-hub/env --type SecureString --value file://hub.env`
4. Tạo stack: `aws cloudformation deploy --region ap-southeast-1 --stack-name ued-hub --template-file deploy/aws/hub/template.yml --capabilities CAPABILITY_IAM --parameter-overrides Domain=hub.example.edu.vn`
5. Lấy `ElasticIP` trong phần Outputs, trỏ tên miền về đó. Caddy tự xin chứng chỉ khi tên miền đã trỏ đúng.
6. Mở `https://<tên miền>/health`.

Nhật ký cài đặt nằm ở `/var/log/ued-hub.log` trên máy.

## Chọn MongoDB

- **MongoDB trên chính máy EC2** (mặc định): đặt `MONGO_PASSWORD`. Dữ liệu ở cùng nơi với máy, kể cả Hà Nội.
- **MongoDB Atlas**: đặt `MONGODB_URI=mongodb+srv://...` trong `hub.env`, bỏ `MONGO_PASSWORD`. Đặt cụm ở AWS Singapore và chỉ cho phép địa chỉ `ElasticIP` kết nối. Lúc 1000 người cùng dùng, ứng dụng cần khoảng 150 thao tác mỗi giây: gói Free chỉ cho 100 nên không đủ, gói Flex cho 500 thì đủ, M10 là khi cần khôi phục về từng thời điểm. Atlas không có vùng Việt Nam.

## Sức chịu tải

`tests/load/hub.js` giả lập sinh viên mở app và gửi phiếu, tất cả đi chung một địa chỉ IP như Wi-Fi của Trường. Đo trên máy thử 4 nhân, máy đo chạy chung nên số thật trên AWS cần đo lại:

| | Cấu hình cũ, 1000 người | Cấu hình này, 1000 người | Vừa 1000 người vừa quét 40 ảnh |
|---|---|---|---|
| Yêu cầu lỗi | 28% | 0 trên 37.341 | 0 trên 36.456 |
| Mở app lần đầu, một nửa số người | 26 giây | 0,03 giây | 1,3 giây |
| Đọc dữ liệu, 95% số lần dưới | 30 giây | 0,03 giây | 0,44 giây |

1000 sinh viên có tài khoản cùng bấm đăng nhập trong một giây (`tests/load/login.js`) thì người cuối vào được sau khoảng 32 giây vì băm mật khẩu tốn CPU, và trong lúc đó các trang khác vẫn trả lời trong 0,07 giây. Sinh viên giữ đăng nhập 30 ngày nên việc này hiếm khi lặp lại.

Các con số này chưa tính đường truyền mạng. Quét ảnh mất khoảng 4 giây một ảnh trên 2 nhân và xếp hàng tối đa 200 ảnh, xem [số đo](../../vps/README.md).

Những chỗ đã xử lý:

- Giới hạn số lần gọi đếm theo từng máy, thêm trần theo IP, và đếm chung ở Redis. Đếm theo IP như trước thì cả trường dùng Wi-Fi chung sẽ bị chặn.
- Caddy trả tệp tĩnh đã nén sẵn. Danh mục môn nằm trong bộ nhớ mỗi tiến trình.
- Quét ảnh chạy ở dịch vụ riêng, tối đa 2 nhân, không kéo chậm các trang khác.
- Trang của Trường chậm hoặc sập thì chỉ một luồng chờ, mọi người nhận tin cũ.
- Trợ lý AI có trần số câu cùng lúc và mỗi ngày (`HUB_AI_DAILY`).

Đây vẫn là một máy: máy hỏng thì dịch vụ dừng tới khi AWS khởi động lại máy. Muốn chạy hai máy song song, chuyển MongoDB sang Atlas trước rồi thêm bộ cân bằng tải.

## Cập nhật và khôi phục

- Cập nhật mã, chạy trong Session Manager: `cd /opt/ued-hub && git pull && cd deploy/aws/hub && docker compose -f compose.yml up -d --build`
- Chạy lại CloudFormation có thể thay máy mới khi Ubuntu ra ảnh mới. Ổ dữ liệu vẫn giữ, nhưng hãy chụp một bản trước.
- Khôi phục: tạo ổ từ bản chụp, thay ổ đang gắn ở `/srv/hub`, khởi động lại.
- Xóa stack không xóa ổ dữ liệu. Ổ đó vẫn tính tiền cho tới khi bạn tự xóa.

Đường Lambda, SQS và Atlas trong `deploy/aws/build.py` vẫn dùng được cho nội dung công khai và dữ liệu mẫu.

## Nối API mã sinh viên

Chưa có API thì để trống, hệ thống dùng họ tên và lớp trong tệp QLHT đã nhập. Khi Trường cấp API:

1. Thêm vào `.env` trên máy chủ `STUDENT_API_URL` (địa chỉ https, chỗ điền mã viết là `{id}`) và `STUDENT_API_KEY`. API dùng tiêu đề khác `Authorization` thì ghi tên vào `STUDENT_API_HEADER`.
2. Tên trường trong câu trả lời khác `name`, `className`, `faculty`, `cohort` thì khai ở `STUDENT_API_FIELDS`, ví dụ `{"name": "data.ho_ten", "className": "data.lop"}`.
3. Khởi động lại bằng `docker compose up -d`. `/api/hub/status` trả `"studentApi": true` là đã nhận cấu hình.

Từ lúc đó tài khoản sinh viên mới được đối chiếu mã, họ tên lấy theo hệ thống của Trường, và sinh viên chưa có trong tệp vẫn biết lớp để nhắn giảng viên. API hỏng thì hệ thống chạy tiếp bằng dữ liệu đã nhập.
