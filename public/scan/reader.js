/* Dò dòng chữ rồi đọc từng dòng bằng hai mô hình PP-OCRv5 giống trên máy chủ (rapidocr), chạy trong worker. */
/* global cv, ort, Prepare */
const Reader = (() => {
    const { step, size, warpQuad } = Prepare;
    const LIMIT = 2600;   // như RAPID_LIMIT_SIDE
    const PIXELS = 1_750_000; // như RAPID_DET_PIXELS: dò chữ trên bản nhỏ hơn cho nhẹ máy, còn đọc chữ thì cắt từ bản lớn
    const BATCH = 6;
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const round32 = (n) => Math.max(32, evenRound(Math.floor(n) / 32) * 32);
    /** Làm tròn như Python: ,5 về số chẵn. */
    function evenRound(n) {
        const r = Math.round(n);
        return Math.abs(n % 1) === 0.5 && r % 2 ? r - 1 : r;
    }

    function tensor(mats, height, width) {
        const area = height * width, data = new Float32Array(mats.length * 3 * area);
        mats.forEach((mat, n) => {
            const px = mat.data, base = n * 3 * area;
            for (let y = 0, p = 0; y < mat.rows; y++) {
                for (let x = 0, o = base + y * width; x < mat.cols; x++, o++, p += 3) {
                    data[o] = px[p] / 127.5 - 1;
                    data[o + area] = px[p + 1] / 127.5 - 1;
                    data[o + 2 * area] = px[p + 2] / 127.5 - 1;
                }
            }
        });
        return new ort.Tensor('float32', data, [mats.length, 3, height, width]);
    }

    async function infer(session, input) {
        const out = await session.run({ [session.inputNames[0]]: input });
        input.dispose();
        return out[session.outputNames[0]];
    }

    /** Bốn góc theo thứ tự trên trái, trên phải, dưới phải, dưới trái. */
    function corners({ center, size: s, angle }, grow = 0) {
        const t = angle * Math.PI / 180, w = s.width / 2 + grow, h = s.height / 2 + grow, c = Math.cos(t), n = Math.sin(t);
        const pts = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [center.x + x * c - y * n, center.y + x * n + y * c]).sort((a, b) => a[0] - b[0]);
        const [tl, bl] = pts.slice(0, 2).sort((a, b) => a[1] - b[1]), [tr, br] = pts.slice(2).sort((a, b) => a[1] - b[1]);
        return [tl, tr, br, bl];
    }

    function meanInside(map, w, h, quad) {
        const box = quad.map(([x, y]) => [x, y]);
        const clip = (v, top) => Math.min(top, Math.max(0, v));
        const x0 = clip(Math.floor(Math.min(...box.map((p) => p[0]))), w - 1), x1 = clip(Math.ceil(Math.max(...box.map((p) => p[0]))), w - 1);
        const y0 = clip(Math.floor(Math.min(...box.map((p) => p[1]))), h - 1), y1 = clip(Math.ceil(Math.max(...box.map((p) => p[1]))), h - 1);
        const mask = cv.Mat.zeros(y1 - y0 + 1, x1 - x0 + 1, cv.CV_8U);
        const poly = cv.matFromArray(4, 1, cv.CV_32SC2, box.flatMap(([x, y]) => [Math.trunc(x - x0), Math.trunc(y - y0)]));
        cv.fillConvexPoly(mask, poly, new cv.Scalar(1));
        const m = mask.data, mw = mask.cols;
        let sum = 0, n = 0;
        for (let i = 0; i < m.length; i++) if (m[i]) { sum += map[(y0 + Math.floor(i / mw)) * w + x0 + i % mw]; n++; }
        mask.delete(); poly.delete();
        return n ? sum / n : 0;
    }

    async function detect(session, bgr) {
        const long = Math.max(bgr.rows, bgr.cols), k = Math.min(1, Math.floor(Math.min(LIMIT, long * Math.sqrt(PIXELS / (bgr.rows * bgr.cols)))) / long);
        const w = round32(bgr.cols * k), h = round32(bgr.rows * k), small = new cv.Mat();
        cv.resize(bgr, small, size(w, h), 0, 0, cv.INTER_LINEAR);
        const input = tensor([small], h, w);
        small.delete();
        const out = await infer(session, input), map = out.data;
        const hit = new cv.Mat(h, w, cv.CV_8U), bits = hit.data;
        for (let i = 0; i < bits.length; i++) bits[i] = map[i] > 0.3 ? 255 : 0;
        const k2 = cv.Mat.ones(2, 2, cv.CV_8U);
        cv.dilate(hit, hit, k2);
        const found = new cv.MatVector(), tree = new cv.Mat();
        cv.findContours(hit, found, tree, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
        const boxes = [];
        for (let i = 0; i < Math.min(1000, found.size()); i++) {
            const contour = found.get(i), rect = cv.minAreaRect(contour);
            contour.delete();
            if (Math.min(rect.size.width, rect.size.height) < 3) continue;
            const quad = corners(rect);
            if (meanInside(map, w, h, quad) < 0.5) continue;
            // Nới khung ra: bằng diện tích × 1,6 chia chu vi, như bước "unclip" của mô hình.
            const pts = cv.matFromArray(4, 1, cv.CV_32FC2, quad.flat().map(Math.trunc)), tight = cv.minAreaRect(pts);
            pts.delete();
            const grow = rect.size.width * rect.size.height * 1.6 / (2 * (rect.size.width + rect.size.height));
            if (Math.min(tight.size.width, tight.size.height) + 2 * grow < 5) continue;
            const box = corners(tight, grow).map(([x, y]) => [
                Math.min(bgr.cols - 1, Math.max(0, evenRound(x / w * bgr.cols))),
                Math.min(bgr.rows - 1, Math.max(0, evenRound(y / h * bgr.rows)))]);
            if (Math.floor(dist(box[0], box[1])) > 3 && Math.floor(dist(box[0], box[3])) > 3) boxes.push(box);
        }
        out.dispose();
        [hit, k2, found, tree].forEach((m) => m.delete());
        return boxes;
    }

    function cutOut(bgr, box, flat) {
        const w = Math.floor(Math.max(dist(box[0], box[1]), dist(box[2], box[3])));
        const h = Math.floor(Math.max(dist(box[0], box[3]), dist(box[1], box[2])));
        const out = warpQuad(bgr, box, w, h, (n) => n);
        return !flat && h / w >= 1.5 ? step(out, (a, o) => cv.rotate(a, o, cv.ROTATE_90_COUNTERCLOCKWISE)) : out;
    }

    async function recognise(session, letters, bgr, boxes, tick, flat) {
        const lines = boxes.map((box) => ({ box, wide: dist(box[0], box[1]) / dist(box[0], box[3]) }));
        for (const line of lines) {
            const w = Math.floor(Math.max(dist(line.box[0], line.box[1]), dist(line.box[2], line.box[3])));
            const h = Math.floor(Math.max(dist(line.box[0], line.box[3]), dist(line.box[1], line.box[2])));
            line.wide = !flat && h / w >= 1.5 ? h / w : w / h;
        }
        lines.sort((a, b) => a.wide - b.wide);
        for (let at = 0; at < lines.length; at += BATCH) {
            const part = lines.slice(at, at + BATCH);
            const width = Math.floor(48 * Math.max(320 / 48, ...part.map((l) => l.wide)));
            const mats = part.map((line) => step(cutOut(bgr, line.box, flat), (a, o) =>
                cv.resize(a, o, size(Math.min(width, Math.ceil(48 * a.cols / a.rows)), 48), 0, 0, cv.INTER_LINEAR)));
            const input = tensor(mats, 48, width);
            mats.forEach((m) => m.delete());
            const out = await infer(session, input), [, steps, classes] = out.dims, p = out.data;
            part.forEach((line, n) => {
                let last = 0, text = '', sum = 0, count = 0;
                for (let t = 0; t < steps; t++) {
                    const base = (n * steps + t) * classes;
                    let top = 0;
                    for (let c = 1; c < classes; c++) if (p[base + c] > p[base + top]) top = c;
                    if (top && top !== last) { text += top > letters.length ? ' ' : letters[top - 1]; sum += p[base + top]; count++; }
                    last = top;
                }
                line.text = text.trim();
                line.score = count ? sum / count : 0;
            });
            out.dispose();
            tick(Math.min(1, (at + BATCH) / lines.length));
        }
        return lines;
    }

    /** Từ trên xuống, cùng dòng thì trái sang phải. Khoảng cách dưới 10 điểm ảnh tính là cùng dòng. */
    function inReadingOrder(words) {
        const sorted = words.sort((a, b) => a.y - b.y);
        let line = 0;
        const lines = sorted.map((w, i) => (i && w.y - sorted[i - 1].y >= 10 ? ++line : line));
        return sorted.map((w, i) => [lines[i], w]).sort((a, b) => a[0] - b[0] || a[1].x - b[1].x).map(([, w]) => w);
    }

    async function read({ det, rec, letters }, bgr, tick) {
        // Dải ảnh quá dẹt thì thêm viền trên dưới, bộ dò mới thấy chữ.
        const { rows, cols } = bgr;
        let pad = 0, page = bgr;
        if (rows <= 30 || cols / rows > 8) {
            pad = Math.floor(Math.abs(Math.max(Math.floor(cols / 8), 30) * 2 - rows) / 2);
            page = new cv.Mat();
            cv.copyMakeBorder(bgr, page, pad, pad, 0, 0, cv.BORDER_CONSTANT, new cv.Scalar(0, 0, 0, 0));
        }
        const boxes = await detect(det, page);
        tick(0);
        const lines = await recognise(rec, letters, page, boxes, tick);
        if (page !== bgr) page.delete();
        const words = [];
        for (const { box, text, score } of lines) {
            // Dấu "x" nhỏ trong lưới tuần được giữ ở ngưỡng thấp hơn, như rapid_words trong ocr/engines.py.
            if (!text || score < (/^[xX×]$/.test(text) ? 0.2 : 0.5)) continue;
            const xs = box.map((q) => q[0]), ys = box.map((q) => Math.min(rows, Math.max(0, q[1] - pad)));
            const mean = (l) => l.reduce((a, b) => a + b, 0) / 4;
            words.push({ text, x: mean(xs), y: mean(ys), w: Math.max(...xs) - Math.min(...xs), conf: Math.round(score * 1e4) / 1e4 });
        }
        return inReadingOrder(words);
    }

    /** Đọc các khung [x0, y0, x1, y1] đã biết chỗ, mỗi khung một dòng chữ. Trả về [{text, score}] theo đúng thứ tự. */
    async function crops({ rec, letters }, bgr, rects) {
        const boxes = rects.map(([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
        const lines = await recognise(rec, letters, bgr, boxes, () => {}, true), found = new Map(lines.map((l) => [l.box, l]));
        return boxes.map((box) => found.get(box));
    }

    return { read, crops };
})();
self.Reader = Reader;
