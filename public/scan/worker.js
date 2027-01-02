/* Đọc ảnh bảng điểm, lịch học, lịch thi ngay trên máy sinh viên. Ảnh không rời khỏi máy.
 * Nhận {id, rgba, width, height, photo, plain}, trả {id, words, grid, width, height}. */
/* global cv, ort, Prepare, Reader, Grid, Cells */
const VERSION = new URL(self.location).searchParams.get('v') || '1';
const BUNDLED = self.location.search.includes('bundled'); // nằm sẵn trong app thì không cần lưu thêm bản nữa
const STORE = `ued-scan-${VERSION}`;
const PARTS = { 'opencv.wasm': 7985650, 'ort-wasm-simd-threaded.wasm': 14848852, 'det.onnx': 4819576, 'rec.onnx': 7904513 };
const TOTAL = Object.values(PARTS).reduce((a, b) => a + b, 0);
const say = (id, stage, share) => self.postMessage({ id, stage, share });

/** Tải một tệp, giữ lại trên máy cho lần sau. */
async function load(name, onBytes) {
    const url = new URL(name, self.location).href;
    const cache = BUNDLED ? null : await self.caches?.open(STORE).catch(() => null);
    const kept = await cache?.match(url).catch(() => null);
    if (kept) {
        const data = new Uint8Array(await kept.arrayBuffer());
        if (data.length === PARTS[name]) { onBytes(data.length); return data; }
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`tải ${name}: ${res.status}`);
    const data = new Uint8Array(PARTS[name]);
    let at = 0;
    for (const reader = res.body.getReader(); ;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (at + value.length > data.length) throw new Error(`${name} không đúng cỡ`);
        data.set(value, at);
        at += value.length;
        onBytes(value.length);
    }
    if (at !== data.length) throw new Error(`${name} tải thiếu`);
    await cache?.put(url, new Response(data, { headers: { 'Content-Type': 'application/octet-stream' } })).catch(() => {});
    return data;
}

function startOpenCv(wasmBinary) {
    return new Promise((resolve, reject) => {
        self.cvOptions = {
            wasmBinary,
            // Biến cv tự có hàm then nên không được đưa qua await: gỡ ra trước.
            onRuntimeInitialized() { delete self.cv.then; resolve(); },
            onAbort: reject,
        };
        importScripts('opencv.js');
    });
}

/* Bộ đọc xin giữ chỗ tới 4 GB bộ nhớ, một số iPhone từ chối ngay dù thực tế chỉ dùng vài trăm MB: xin ít dần. */
const Memory = WebAssembly.Memory;
WebAssembly.Memory = function (want) {
    for (let most = want.maximum; ; most = Math.floor(most / 2)) {
        try { return new Memory({ ...want, maximum: most }); } catch (error) { if (!(most / 2 >= 8192)) throw error; }
    }
};
WebAssembly.Memory.prototype = Memory.prototype;

let ready;
async function prepare(id) {
    let got = 0;
    const onBytes = (n) => { got += n; say(id, 'load', got / TOTAL); };
    const [cvWasm, ortWasm, det, rec, letters] = await Promise.all([
        ...Object.keys(PARTS).map((name) => load(name, onBytes)),
        fetch(new URL(`letters.json?v=${VERSION}`, self.location)).then((r) => r.json()),
    ]);
    say(id, 'start', 0);
    await startOpenCv(cvWasm);
    importScripts('ort.wasm.min.js', `prepare.js?v=${VERSION}`, `reader.js?v=${VERSION}`, `grid.js?v=${VERSION}`, `cells.js?v=${VERSION}`);
    ort.env.wasm.wasmBinary = ortWasm.buffer;
    ort.env.wasm.wasmPaths = new URL('.', self.location).href;
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) : 1;
    const options = { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false };
    return { det: await ort.InferenceSession.create(det, options), rec: await ort.InferenceSession.create(rec, options), letters };
}

/** Ảnh đúng chiều thì đọc ra được ít nhất hai mã môn hoặc vài từ của tiêu đề bảng. Như _upright trong app.py. */
function upright(words) {
    const text = words.map((w) => w.text).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
    return (text.match(/\b\d{8}\b/g) || []).length >= 2 || ['hoc phan', 'hoc ky', 'nam hoc', 'ma hp', 'diem', 'trang chu'].filter((k) => text.includes(k)).length >= 2;
}

let queue = Promise.resolve();
self.onmessage = ({ data }) => {
    queue = queue.then(async () => {
        const { id, rgba, width, height, photo, plain } = data;
        const times = {}, clock = (name, from) => { times[name] = Math.round(performance.now() - from); };
        try {
            let t = performance.now();
            const models = await (ready ||= prepare(id));
            clock('load', t);
            say(id, 'prepare', 0);
            t = performance.now();
            const pixels = new Uint8Array(rgba), camera = photo || (!plain && Prepare.fromCamera(pixels, width, height));
            let page = Prepare.run(pixels, width, height, camera, plain), columns = null;
            clock('prepare', t);
            t = performance.now();
            say(id, 'read', 0);
            const tick = (share) => say(id, 'read', share);
            let words = await Reader.read(models, page, tick);
            if (camera && !plain && !upright(words)) { // ảnh có thể bị lộn ngược: đọc lại một lần
                const other = Prepare.run(pixels, width, height, camera, plain, true), again = await Reader.read(models, other, tick), keep = upright(again);
                (keep ? page : other).delete();
                if (keep) [page, words] = [other, again];
            }
            clock('read', t);
            t = performance.now();
            if (!plain) ({ page, words, columns } = await Cells.complete(page, words, (on, boxes) => Reader.crops(models, on, boxes)));
            clock('cells', t);
            t = performance.now();
            const grid = Grid.measure(page, words, columns);
            clock('grid', t);
            // Nắn cột có thể đẩy chữ sát mép ra ngoài ảnh vài điểm: máy chủ chỉ nhận vị trí nằm trong ảnh.
            const inside = (v, top) => Math.min(top, Math.max(0, v));
            for (const w of words) { w.x = inside(w.x, page.cols); w.y = inside(w.y, page.rows); }
            if (grid?.cols) grid.cols = grid.cols.map((edges) => edges.map((x) => inside(x, page.cols)));
            self.postMessage({ id, words, grid, photo: camera, width: page.cols, height: page.rows, times });
            page.delete();
        } catch (error) {
            ready = null;
            self.postMessage({ id, error: String(error?.message || error) });
        }
    });
};
