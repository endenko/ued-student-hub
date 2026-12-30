/** Quét ảnh ngay trên máy sinh viên. Ảnh ở lại trên máy, máy chủ chỉ nhận chữ và vị trí để xếp thành bảng.
 *  Phần nặng nằm trong public/scan và chỉ tải khi quét lần đầu. */
export const SCAN_VERSION = '2';
const SIDE = (navigator.deviceMemory || 4) < 4 ? 3200 : 4000; // như PHOTO_SIDE trên máy chủ, máy ít RAM thì nhỏ hơn
const PHOTO_SIDE = 2200;        // ảnh lớn cỡ này là ảnh chụp; nhỏ hơn thì bộ đọc tự xét, vì ảnh gửi qua Zalo bị thu nhỏ
const QUIET = 180_000;          // máy yếu có thể đọc lâu, nhưng im quá mức này là đã treo
const IDLE = 90_000;            // không quét nữa thì trả lại bộ nhớ

let worker = null, idle = 0, next = 0;

export class CannotScanHere extends Error {}

/** Trình duyệt có đủ thứ cần thiết không. Máy đời cũ quá thì đi thẳng tới cách khác. */
export function canScanHere() {
    if (typeof Worker !== 'function' || typeof WebAssembly !== 'object' || typeof createImageBitmap !== 'function') return false;
    if (navigator.deviceMemory && navigator.deviceMemory < 2) return false;
    // Đoạn wasm nhỏ nhất có lệnh SIMD: máy không chạy được nó thì không chạy được bộ đọc chữ.
    return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
}

/** Lần đầu phải tải bộ đọc chữ, từ lần sau thì không. */
export async function readerSaved() {
    if (window.UED_ORIGIN) return true; // app cài trên máy đã có sẵn
    try {
        const cache = await caches.open(`ued-scan-${SCAN_VERSION}`);
        return (await cache.keys()).length >= 4;
    } catch { return false; }
}

async function pixels(file) {
    let bitmap;
    try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
        throw new Error(/heic|heif/i.test(file.type + file.name)
            ? 'Máy này chưa mở được ảnh HEIC. Hãy lưu ảnh thành JPG, hoặc chụp màn hình bức ảnh rồi quét lại.'
            : 'Không đọc được file ảnh. Hãy gửi JPG hoặc PNG.');
    }
    const long = Math.max(bitmap.width, bitmap.height), scale = Math.min(1, SIDE / long);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    canvas.width = canvas.height = 0; // iPhone giữ bộ nhớ của canvas cũ rất lâu
    return { rgba: data.buffer, width, height, photo: long >= PHOTO_SIDE };
}

function stop() {
    worker?.terminate();
    worker = null;
}

/** Đọc chữ trong ảnh. `tell(bước, phần đã xong)` báo tiến độ. */
export async function readImage(file, mode, tell = () => {}) {
    const image = await pixels(file);
    clearTimeout(idle);
    worker ||= new Worker(`/scan/worker.js?v=${SCAN_VERSION}${window.UED_ORIGIN ? '&bundled' : ''}`);
    const id = ++next, mine = worker;
    try {
        return await new Promise((resolve, reject) => {
            let timer;
            const fail = (why) => reject(new CannotScanHere(why));
            const alive = () => { clearTimeout(timer); timer = setTimeout(() => fail('quá lâu'), QUIET); };
            const listen = ({ data }) => {
                if (data.id !== id) return;
                alive();
                if (data.stage) { tell(data.stage, data.share); return; }
                clearTimeout(timer);
                mine.removeEventListener('message', listen);
                if (data.error) fail(data.error);
                else resolve(data);
            };
            alive();
            mine.addEventListener('message', listen);
            mine.addEventListener('error', (e) => { clearTimeout(timer); fail(e.message || 'không chạy được'); }, { once: true });
            mine.postMessage({ id, ...image, photo: image.photo || mode === 'phone', plain: mode === 'handwriting' }, [image.rgba]);
        });
    } catch (error) {
        stop();
        throw error;
    } finally {
        if (worker) idle = setTimeout(stop, IDLE);
    }
}

/** Đọc ảnh trên máy rồi nhờ máy chủ xếp chữ thành bảng. Kết quả cùng dạng với quét trên máy chủ. */
export async function scanHere(file, mode, tell) {
    const { words, grid, photo } = await readImage(file, mode, tell);
    if (!words.length) throw new Error('Không thấy chữ nào trong ảnh. Hãy chụp gần và rõ hơn.');
    tell?.('table', 0);
    const res = await fetch('/api/ocr/words', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ words, grid, mode, photo }), signal: AbortSignal.timeout(30000),
    }).catch(() => { throw new Error('Đã đọc xong ảnh nhưng mất mạng nên chưa xếp được thành bảng. Có mạng rồi quét lại nhé.'); });
    const json = await res.json().catch(() => ({}));
    if (!json.success) throw new Error(json.error || 'Chưa xếp được bảng từ ảnh này. Hãy thử ảnh rõ hơn.');
    return json;
}
