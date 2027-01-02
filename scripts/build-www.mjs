/** Gom web app vào www/ để Capacitor đóng gói. App mở được khi không có mạng;
 *  phần cần máy chủ (OCR, xác nhận hồ sơ, gửi câu hỏi) gọi tới UED_ORIGIN. */
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const origin = (process.env.UED_ORIGIN || 'https://d31hwn3ijas21t.cloudfront.net').replace(/\/+$/, '');
if (!/^https:\/\/[\w.-]+(:\d+)?$/.test(origin)) throw Error('UED_ORIGIN phải là địa chỉ https, ví dụ https://hub.example.edu.vn');

await rm('www', { recursive: true, force: true });
await mkdir('www/native', { recursive: true });
await cp('static', 'www/static', { recursive: true });
await cp('public/scan', 'www/scan', { recursive: true }); // bộ đọc ảnh nằm sẵn trong app, khỏi tải lần đầu
await cp('node_modules/@capacitor/core/dist/capacitor.js', 'www/native/capacitor.js');
await cp('node_modules/@capacitor/local-notifications/dist/plugin.js', 'www/native/local-notifications.js');
await cp('scripts/native-bridge.js', 'www/native/bridge.js');

const html = (await readFile('templates/index.html', 'utf8'))
    .replace(/^.*rel="manifest".*\n/m, '')
    .replace('<head>', `<head>
  <script>window.UED_ORIGIN = ${JSON.stringify(origin)};</script>
  <script src="/native/capacitor.js"></script>
  <script src="/native/local-notifications.js"></script>
  <script src="/native/bridge.js"></script>`);
if (/\{\{|\{%/.test(html)) throw Error('index.html có cú pháp Jinja, bản đóng gói sẽ hỏng.');
await writeFile('www/index.html', html);
console.log(`www/ sẵn sàng, máy chủ: ${origin}`);
