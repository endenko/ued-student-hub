---
title: Đóng gói app Android bằng Capacitor
date: 2026-12-27
tags: [mobile, capacitor, android]
---

# Đóng gói app Android

App mang sẵn toàn bộ giao diện trong máy nên mở được khi mất mạng. Chỉ quét ảnh, xác nhận hồ sơ, chấm phiếu rèn luyện qua liên kết, gửi câu hỏi và tin tức mới gọi máy chủ.

## Dựng APK

Tải bản thử mới nhất: <https://github.com/endenko/ued-student-hub/releases/download/apk-thu-nghiem/ued-student-hub.apk>. GitHub Actions chỉ thay tệp này khi mọi bài kiểm thử đều đạt, trong đó có bài cài app lên Android 15 ảo rồi bấm thử cả ba vai trò (`tests/android_app.sh`, ảnh chụp trong `anh-kiem-thu.zip`).

App gọi máy chủ AWS thử nghiệm `https://d31hwn3ijas21t.cloudfront.net`. Muốn đổi, đặt biến `UED_ORIGIN` trong Settings, Secrets and variables, Actions, Variables.

Dựng trên máy cần Node 24, Java 21 và Android SDK:

```bash
npm install
UED_ORIGIN=https://hub.example.edu.vn npm run apk
```

Máy chủ phải chạy mã của kho này, vì bản UEDCalculate cũ chưa có `/api/hub`.

## Phần mã của máy

- `scripts/build-www.mjs` gom giao diện vào `www/`.
- `scripts/native-bridge.js` chuyển lời gọi `/api/` tới máy chủ, đặt lịch nhắc, nối các hàm bên dưới.
- `NativeBridge.java`: in A4 hoặc lưu PDF, lưu tệp vào Tải về, chia sẻ liên kết sang Zalo.

Bản APK từ Actions ký bằng khóa thử nghiệm `android/app/thu-nghiem.keystore`, có trong kho nên không bí mật và chỉ để cài thử. Tên gói có đuôi `.thu` để nằm cạnh bản chính thức sau này. Bản mới cài đè lên bản cũ, dữ liệu còn nguyên. Đưa lên Google Play cần khóa ký riêng và tài khoản nhà phát triển.

Lịch nhắc giờ học được đặt trước 14 ngày và đặt lại mỗi lần mở app.

Liên kết: [[00-Index]] · [[02-System-and-Data-Architecture]] · [[04-Test-Report-and-Deployment]]
