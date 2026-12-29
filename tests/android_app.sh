#!/usr/bin/env bash
# Chạy máy chủ tạm (dữ liệu trong bộ nhớ) rồi thử APK trên máy ảo hoặc điện thoại đang nối adb.
set -euo pipefail
mkdir -p out
export ADMIN_PASSWORD=thu-nghiem-001 BASE=http://localhost:5055 OUT=out
OCR_LIGHT=1 HUB_ADMIN_LOGIN=quantri HUB_ADMIN_PASSWORD=$ADMIN_PASSWORD python -c "
from app import app, limiter
limiter.enabled = False
app.run(port=5055, threaded=True)" > out/server.log 2>&1 &
trap 'kill $! 2>/dev/null || true; adb logcat -d -t 3000 > out/logcat.txt || true' EXIT
# Màn hình chính của máy ảo hay bị đơ và hộp báo của nó che mất app. Lỗi của app vẫn được bài cuối đọc từ logcat.
adb shell settings put global hide_error_dialogs 1
curl -fsS --retry 30 --retry-delay 1 --retry-all-errors -o /dev/null $BASE/
APK=$(ls apk/*.apk | head -1) node tests/android_app.js
