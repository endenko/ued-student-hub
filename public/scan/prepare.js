/* Chuẩn bị ảnh trước khi đọc chữ, chạy trong worker trên máy sinh viên.
 * Cùng các bước và cùng con số với ocr/prepare.py: sửa bên này thì sửa cả bên kia rồi chạy lại tests/ocr_bench. */
/* global cv */
const Prepare = (() => {
    const SCAN_WIDTH = 1900;
    const SCAN_PIXELS = 1_700_000;

    const size = (w, h) => new cv.Size(Math.max(1, w), Math.max(1, h));
    /** Làm một phép của OpenCV rồi bỏ ảnh cũ, vì bộ nhớ của OpenCV không tự dọn. */
    const step = (src, run) => {
        const out = new cv.Mat();
        run(src, out);
        src.delete();
        return out;
    };
    const kernel = (w, h) => cv.Mat.ones(h, w, cv.CV_8U);
    const median = (list) => {
        const s = Float64Array.from(list).sort();
        return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0;
    };
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

    function points(mat) {
        const d = mat.data32S;
        return Array.from({ length: d.length / 2 }, (_, i) => [d[2 * i], d[2 * i + 1]]);
    }

    function orderQuad(pts) {
        const by = (f) => pts.reduce((a, b) => (f(b) < f(a) ? b : a));
        return [by((p) => p[0] + p[1]), by((p) => p[1] - p[0]), by((p) => -p[0] - p[1]), by((p) => p[0] - p[1])];
    }

    function findQuad(bgr) {
        const scale = Math.min(1, 1000 / Math.max(bgr.rows, bgr.cols));
        const gray = new cv.Mat();
        cv.resize(bgr, gray, size(Math.round(bgr.cols * scale), Math.round(bgr.rows * scale)), 0, 0, cv.INTER_AREA);
        cv.cvtColor(gray, gray, cv.COLOR_BGR2GRAY);
        cv.GaussianBlur(gray, gray, size(5, 5), 0);
        const edges = new cv.Mat(), bright = new cv.Mat(), k3 = kernel(3, 3), k15 = kernel(15, 15);
        cv.Canny(gray, edges, 40, 140);
        cv.dilate(edges, edges, k3);
        cv.threshold(gray, bright, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
        cv.morphologyEx(bright, bright, cv.MORPH_CLOSE, k15);
        const total = gray.rows * gray.cols;
        let best = null, bestArea = 0;
        for (const mask of [edges, bright]) {
            const found = new cv.MatVector(), tree = new cv.Mat();
            cv.findContours(mask, found, tree, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
            for (let i = 0; i < found.size(); i++) {
                const contour = found.get(i);
                const area = cv.contourArea(contour);
                if (area >= 0.18 * total && area <= 0.92 * total && area > bestArea) {
                    const quad = new cv.Mat();
                    cv.approxPolyDP(contour, quad, 0.02 * cv.arcLength(contour, true), true);
                    if (quad.rows === 4 && cv.isContourConvex(quad)) { best = points(quad); bestArea = area; }
                    quad.delete();
                }
                contour.delete();
            }
            found.delete(); tree.delete();
        }
        [gray, edges, bright, k3, k15].forEach((m) => m.delete());
        return best && orderQuad(best).map(([x, y]) => [x / scale, y / scale]);
    }

    function warpQuad(src, quad, w, h, edge) {
        const from = cv.matFromArray(4, 1, cv.CV_32FC2, quad.flat());
        const to = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, edge(w), 0, edge(w), edge(h), 0, edge(h)]);
        const m = cv.getPerspectiveTransform(from, to), out = new cv.Mat();
        cv.warpPerspective(src, out, m, size(w, h), cv.INTER_CUBIC, cv.BORDER_REPLICATE, new cv.Scalar());
        from.delete(); to.delete(); m.delete();
        return out;
    }

    function perspective(bgr) {
        const quad = findQuad(bgr);
        if (!quad) return [bgr, false];
        const [tl, tr, br, bl] = quad;
        const tilt = Math.max(Math.abs(tr[1] - tl[1]), Math.abs(br[1] - bl[1])) / Math.max(1, tr[0] - tl[0]);
        const lean = Math.max(Math.abs(bl[0] - tl[0]), Math.abs(br[0] - tr[0])) / Math.max(1, bl[1] - tl[1]);
        if (Math.max(tilt, lean) < 0.006) return [bgr, false];
        const w = Math.floor(Math.max(dist(br, bl), dist(tr, tl))), h = Math.floor(Math.max(dist(tr, br), dist(tl, bl)));
        if (w < 200 || h < 80) return [bgr, false];
        const out = warpQuad(bgr, quad, w, h, (n) => n - 1);
        bgr.delete();
        return [out, true];
    }

    function polyfit(xs, ys) {
        const n = xs.length;
        let mx = 0, my = 0, a = 0, b = 0;
        for (let i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; }
        mx /= n; my /= n;
        for (let i = 0; i < n; i++) { a += (xs[i] - mx) * (ys[i] - my); b += (xs[i] - mx) ** 2; }
        const slope = b ? a / b : 0;
        return [slope, my - slope * mx];
    }

    /** Dòng tiêu đề xanh của QLHT, không có thì trả về null. */
    function headerLine(bgr) {
        const scale = Math.min(1, 1400 / bgr.cols);
        let mask = new cv.Mat(bgr.rows, bgr.cols, cv.CV_8U);
        const from = bgr.data, to = mask.data;
        for (let i = 0, p = 0; i < to.length; i++, p += 3) {
            const b = from[p], r = from[p + 2];
            to[i] = b - r > 38 && b > r * 1.45 ? 1 : 0;
        }
        mask = step(mask, (a, o) => cv.resize(a, o, size(Math.round(bgr.cols * scale), Math.round(bgr.rows * scale)), 0, 0, cv.INTER_AREA));
        const k = kernel(25, 5);
        mask = step(mask, (a, o) => cv.morphologyEx(a, o, cv.MORPH_CLOSE, k));
        const labels = new cv.Mat(), stats = new cv.Mat(), centres = new cv.Mat();
        const count = cv.connectedComponentsWithStats(mask, labels, stats, centres);
        let pick = 0;
        for (let i = 1; i < count; i++) {
            const [, y, w, h] = stats.intPtr(i);
            if (w > 0.35 * mask.cols && h < 0.45 * w && (!pick || y < stats.intAt(pick, 1))) pick = i;
        }
        let out = null;
        if (pick) {
            const [x, y, w, h] = stats.intPtr(pick), lab = labels.data32S, cols = mask.cols;
            let xs = [], ys = [];
            for (let i = 0; i < w; i++) {
                for (let j = h - 1; j >= 0; j--) if (lab[(y + j) * cols + x + i] === pick) { xs.push(i); ys.push(j); break; }
            }
            let [slope, base] = polyfit(xs, ys);
            for (let round = 0; round < 3; round++) {
                const off = xs.map((v, i) => Math.abs(ys[i] - (slope * v + base)));
                const cap = Math.max(1, median(off) * 2), keep = off.map((v) => v <= cap);
                if (keep.filter(Boolean).length < 20) break;
                xs = xs.filter((_, i) => keep[i]);
                ys = ys.filter((_, i) => keep[i]);
                [slope, base] = polyfit(xs, ys);
            }
            out = { left: x / scale, right: (x + w) / scale, top: y / scale, bottom: (y + h) / scale, slope };
        }
        [mask, k, labels, stats, centres].forEach((m) => m.delete());
        return out;
    }

    function rotate(bgr, angle) {
        const m = cv.getRotationMatrix2D(new cv.Point(bgr.cols / 2, bgr.rows / 2), angle, 1);
        const out = step(bgr, (a, o) => cv.warpAffine(a, o, m, size(a.cols, a.rows), cv.INTER_CUBIC, cv.BORDER_REPLICATE, new cv.Scalar()));
        m.delete();
        return out;
    }

    /** Không có bảng xanh thì dò độ nghiêng theo khối chữ. */
    function deskew(bgr) {
        const thr = new cv.Mat();
        cv.cvtColor(bgr, thr, cv.COLOR_BGR2GRAY);
        cv.threshold(thr, thr, 0, 255, cv.THRESH_BINARY_INV | cv.THRESH_OTSU);
        const d = thr.data, cols = thr.cols;
        let count = 0;
        for (let i = 0; i < d.length; i++) if (d[i]) count++;
        const every = Math.max(1, Math.floor(count / 200000)), pts = [];
        for (let i = 0, n = 0; i < d.length; i++) if (d[i] && n++ % every === 0) pts.push(Math.floor(i / cols), i % cols);
        thr.delete();
        if (count < 200) return [bgr, false];
        const mat = cv.matFromArray(pts.length / 2, 1, cv.CV_32FC2, pts);
        let { angle } = cv.minAreaRect(mat);
        mat.delete();
        if (angle < -45) angle += 90;
        else if (angle > 45) angle -= 90;
        if (Math.abs(angle) < 0.4 || Math.abs(angle) > 15) return [bgr, false];
        return [rotate(bgr, angle), true];
    }

    function level(bgr) {
        const head = headerLine(bgr);
        if (!head) return deskew(bgr);
        const angle = Math.atan(head.slope) * 180 / Math.PI;
        if (Math.abs(angle) < 0.12 || Math.abs(angle) > 20) return [bgr, false];
        return [rotate(bgr, angle), true];
    }

    function crop(bgr, x0, y0, x1, y1) {
        const view = bgr.roi(new cv.Rect(x0, y0, x1 - x0, y1 - y0)), out = view.clone();
        view.delete();
        return out;
    }

    /** Bỏ phần trống quanh bảng để chữ còn lại được đọc ở cỡ lớn hơn. */
    function cropContent(bgr) {
        const head = headerLine(bgr);
        if (!head) return bgr;
        const { left, right, top, bottom } = head, wide = right - left, band = bottom - top;
        const pad = Math.max(8, 0.012 * wide);
        const x0 = Math.floor(Math.max(0, left - pad)), x1 = Math.floor(Math.min(bgr.cols, right + pad));
        const y0 = Math.floor(Math.max(0, top - Math.max(3.5 * band, 0.06 * wide)));
        let gray = crop(bgr, x0, 0, x1, bgr.rows);
        gray = step(gray, (a, o) => cv.cvtColor(a, o, cv.COLOR_BGR2GRAY));
        gray = step(gray, (a, o) => cv.GaussianBlur(a, o, new cv.Size(0, 0), 1.6));
        gray = step(gray, (a, o) => cv.Sobel(a, o, cv.CV_16S, 1, 0));
        const d = gray.data16S, w = gray.cols;
        let last = -1;
        for (let y = gray.rows - 1; y > bottom; y--) {
            let hits = 0;
            for (let i = y * w, end = i + w; i < end; i++) if (d[i] > 45 || d[i] < -45) hits++;
            if (hits / w > 0.008) { last = y; break; }
        }
        gray.delete();
        if (last < 0) return bgr;
        const out = crop(bgr, x0, y0, x1, Math.floor(Math.min(bgr.rows, last + Math.max(12, band * 0.5))));
        bgr.delete();
        return out;
    }

    function fitArea(bgr) {
        const scale = Math.min(SCAN_WIDTH / bgr.cols, Math.sqrt(SCAN_PIXELS / (bgr.rows * bgr.cols)), 3);
        if (scale > 0.95 && scale < 1.05) return bgr;
        return step(bgr, (a, o) => cv.resize(a, o, size(Math.round(a.cols * scale), Math.round(a.rows * scale)), 0, 0, scale < 1 ? cv.INTER_AREA : cv.INTER_CUBIC));
    }

    /** San độ sáng: chia cho nền giấy ước lượng ở bản thu nhỏ. */
    function evenLight(bgr) {
        let paper = new cv.Mat();
        const k = kernel(9, 9);
        cv.cvtColor(bgr, paper, cv.COLOR_BGR2GRAY);
        paper = step(paper, (a, o) => cv.resize(a, o, size(Math.max(8, a.cols >> 3), Math.max(8, a.rows >> 3)), 0, 0, cv.INTER_AREA));
        paper = step(paper, (a, o) => cv.dilate(a, o, k));
        paper = step(paper, (a, o) => cv.GaussianBlur(a, o, new cv.Size(0, 0), 9));
        paper = step(paper, (a, o) => cv.resize(a, o, size(bgr.cols, bgr.rows), 0, 0, cv.INTER_LINEAR));
        const p = paper.data, d = bgr.data;
        const gain = Float32Array.from({ length: 256 }, (_, v) => Math.min(2.2, Math.max(0.8, 235 / Math.max(v, 1))));
        for (let i = 0, j = 0; i < p.length; i++) for (const g = gain[p[i]], end = j + 3; j < end; j++) d[j] = Math.min(255, d[j] * g);
        paper.delete(); k.delete();
        return bgr;
    }

    /** Khử nhiễu nhẹ rồi làm nét. */
    function contrast(bgr) {
        const soft = step(bgr, (a, o) => cv.GaussianBlur(a, o, new cv.Size(0, 0), 1.1)), wide = new cv.Mat();
        cv.GaussianBlur(soft, wide, new cv.Size(0, 0), 2.2);
        const out = new cv.Mat();
        cv.addWeighted(soft, 2.2, wide, -1.2, 0, out);
        soft.delete(); wide.delete();
        return out;
    }

    /** Ảnh RGBA từ canvas thành ảnh BGR đã nắn thẳng, cắt sát bảng và chỉnh sáng. */
    function run(rgba, width, height, photo, plain) {
        const raw = new cv.Mat(height, width, cv.CV_8UC4);
        raw.data.set(rgba);
        let bgr = step(raw, (a, o) => cv.cvtColor(a, o, cv.COLOR_RGBA2BGR)), bent, turned;
        if (!plain) { // ảnh viết tay để nguyên như trên máy chủ
            [bgr, bent] = perspective(bgr);
            [bgr, turned] = level(bgr);
            bgr = cropContent(bgr);
        }
        bgr = fitArea(bgr);
        if (!plain && (photo || bent || turned)) bgr = contrast(evenLight(bgr));
        const side = Math.max(bgr.rows, bgr.cols);
        if (side < 1200) { // ảnh nhỏ phải phóng lên thì bộ dò mới thấy cột điểm
            const scale = Math.min(3, 1600 / side);
            bgr = step(bgr, (a, o) => cv.resize(a, o, size(Math.round(a.cols * scale), Math.round(a.rows * scale)), 0, 0, cv.INTER_CUBIC));
        }
        return bgr;
    }

    return { run, warpQuad, step, size, median };
})();
self.Prepare = Prepare;
