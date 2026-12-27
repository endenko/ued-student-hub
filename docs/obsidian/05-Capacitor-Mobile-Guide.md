---
title: Đóng gói app Android bằng Capacitor
date: 2026-12-27
tags: [mobile, capacitor, android]
---

# Đóng gói app Android

App mang sẵn toàn bộ giao diện trong máy nên mở được khi mất mạng. Chỉ quét ảnh, xác nhận hồ sơ, chấm phiếu rèn luyện qua liên kết, gửi câu hỏi và tin tức mới gọi máy chủ.

## Dựng APK

Cách nhanh nhất là tải tệp `ued-student-hub-apk` trong mục Artifacts của lần chạy GitHub Actions. Để app gọi đúng máy chủ, đặt biến `UED_ORIGIN` trong Settings, Secrets and variables, Actions, Variables.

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

Bản APK từ Actions ký bằng khóa thử nghiệm, chỉ để cài thử. Đưa lên Google Play cần khóa ký riêng và tài khoản nhà phát triển.

Lịch nhắc giờ học được đặt trước 14 ngày và đặt lại mỗi lần mở app.

Liên kết: [[00-Index]] · [[02-System-and-Data-Architecture]] · [[04-Test-Report-and-Deployment]]
