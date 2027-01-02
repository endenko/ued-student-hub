/** Xuất tệp từ trình duyệt: tên tệp không dấu, tệp Word, tệp bất kỳ, chép chữ. */
import { openModal, toast, esc } from '../ui.js';

export const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
export const slug = (s, or = 'tep') => plain(s).replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 50) || or;

export function saveFile(parts, type, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(parts, { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/** Word mở được HTML có phần đầu này. Chữ 13, lề theo thói quen trình bày văn bản ở Việt Nam. */
export function saveWord(body, name, css = '') {
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>@page{size:21cm 29.7cm;margin:2cm 2cm 2cm 3cm}body{font:13pt "Times New Roman"}h1{font-size:15pt;text-align:center}h2{font-size:13pt}h3{font-size:13pt;font-style:italic}${css}</style></head><body>${body}</body></html>`;
    saveFile(['\ufeff', html], 'application/msword', `${slug(name)}.doc`);
    toast('Đã tải tệp Word. Mở bằng Word để chỉnh thêm.', 'success');
}

/** Chép chữ, kèm bản có in nghiêng nếu có. Máy chặn chép thì hiện ra để tự chép. */
export async function copyText(text, done = 'Đã chép.', html = '') {
    try {
        if (html && window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]);
        else await navigator.clipboard.writeText(text);
        toast(done, 'success');
    } catch {
        openModal({ title: 'Chép nội dung', html: `<p class="small">Máy không cho chép tự động. Giữ vào ô dưới để chép.</p><textarea class="textarea" rows="8" readonly aria-label="Nội dung để chép">${esc(text)}</textarea>`, onMount: (m) => m.querySelector('textarea').select() });
    }
}
