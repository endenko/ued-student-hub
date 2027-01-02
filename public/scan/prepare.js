/* Chuẩn bị ảnh trước khi đọc chữ, chạy trong worker trên máy sinh viên.
 * Cùng các bước và cùng con số với ocr/prepare.py: sửa bên này thì sửa cả bên kia rồi chạy lại tests/ocr_bench. */
/* global cv */
const Prepare = (() => {
    const SCAN_WIDTH = 2600;
    const SCAN_PIXELS = 3_200_000;
    const SIDE = 4000;
    const BLUR = (sigma) => [new cv.Size(0, 0), sigma];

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
    const percentile = (list, q) => {
        const s = Float64Array.from(list).sort(), at = (s.length - 1) * q / 100, lo = Math.floor(at);
        return s.length ? s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (at - lo) : 0;
    };
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

    function warpQuad(src, quad, w, h, edge) {
        const from = cv.matFromArray(4, 1, cv.CV_32FC2, quad.flat());
        const to = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, edge(w), 0, edge(w), edge(h), 0, edge(h)]);
        const m = cv.getPerspectiveTransform(from, to), out = new cv.Mat();
        cv.warpPerspective(src, out, m, size(w, h), cv.INTER_CUBIC, cv.BORDER_REPLICATE, new cv.Scalar());
        from.delete(); to.delete(); m.delete();
        return out;
    }

    /** Các nét thẳng dài: mép màn hình, dải tiêu đề, vạch kẻ, chân chữ. Tìm trên bản thu nhỏ. */
    function segments(bgr, shortest) {
        const scale = Math.min(1, 1200 / Math.max(bgr.rows, bgr.cols));
        let gray = new cv.Mat();
        cv.resize(bgr, gray, size(Math.round(bgr.cols * scale), Math.round(bgr.rows * scale)), 0, 0, cv.INTER_AREA);
        gray = step(gray, (a, o) => cv.cvtColor(a, o, cv.COLOR_BGR2GRAY));
        const clahe = new cv.CLAHE(2, new cv.Size(8, 8));
        gray = step(gray, (a, o) => clahe.apply(a, o));
        clahe.delete();
        gray = step(gray, (a, o) => cv.GaussianBlur(a, o, ...BLUR(1.4)));
        gray = step(gray, (a, o) => cv.Canny(a, o, 30, 90));
        const found = new cv.Mat();
        cv.HoughLinesP(gray, found, 1, Math.PI / 360, Math.max(30, shortest - 10), shortest, 6);
        const d = found.data32S, out = [];
        for (let i = 0; i + 3 < d.length; i += 4) out.push([d[i] / scale, d[i + 1] / scale, d[i + 2] / scale, d[i + 3] / scale]);
        gray.delete(); found.delete();
        return out;
    }

    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const unit = (a) => { const n = Math.hypot(...a) || 1; return a.map((v) => v / n); };

    /** Véc tơ riêng ứng với giá trị riêng nhỏ nhất của ma trận đối xứng 3 × 3 (phép quay Jacobi). */
    function flattest(m) {
        const a = m.map((r) => [...r]), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
        for (let round = 0; round < 40; round++) {
            let p = 0, q = 1;
            for (const [i, j] of [[0, 2], [1, 2]]) if (Math.abs(a[i][j]) > Math.abs(a[p][q])) [p, q] = [i, j];
            if (Math.abs(a[p][q]) < 1e-14 * (Math.abs(a[0][0]) + Math.abs(a[1][1]) + Math.abs(a[2][2]))) break;
            const t = Math.atan2(2 * a[p][q], a[q][q] - a[p][p]) / 2, c = Math.cos(t), n = Math.sin(t);
            for (let k = 0; k < 3; k++) [a[k][p], a[k][q]] = [c * a[k][p] - n * a[k][q], n * a[k][p] + c * a[k][q]];
            for (let k = 0; k < 3; k++) [a[p][k], a[q][k]] = [c * a[p][k] - n * a[q][k], n * a[p][k] + c * a[q][k]];
            for (let k = 0; k < 3; k++) [v[k][p], v[k][q]] = [c * v[k][p] - n * v[k][q], n * v[k][p] + c * v[k][q]];
        }
        const least = [0, 1, 2].reduce((x, y) => (a[y][y] < a[x][x] ? y : x));
        return [v[0][least], v[1][least], v[2][least]];
    }

    /** Điểm tụ của các nét gần ngang (hoặc gần dọc), kèm phần nét đồng ý với nó. */
    function vanish(lines, upright, [cx, cy], focal) {
        const set = [];
        for (const [x0, y0, x1, y1] of lines) {
            const a = [(x0 - cx) / focal, (y0 - cy) / focal], b = [(x1 - cx) / focal, (y1 - cy) / focal];
            const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy), angle = Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI;
            if (!(upright ? angle > 62 : angle < 28)) continue;
            const nx = dy / length, ny = -dx / length;
            set.push({ length, nx, ny, row: [nx, ny, -(nx * a[0] + ny * a[1])], mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 });
        }
        if (set.length < 4) return [null, 0];
        const off = (l, p) => {
            const tx = p[0] - p[2] * l.mx, ty = p[1] - p[2] * l.my;
            return Math.abs(tx * l.nx + ty * l.ny) / (Math.hypot(tx, ty) + 1e-9);
        };
        const long = [...set].sort((a, b) => b.length - a.length).slice(0, 60);
        let best = null, vote = -1;
        long.forEach((one, n) => {
            for (const two of long.slice(0, n)) {
                const p = cross(one.row, two.row);
                if (Math.hypot(...p) < 1e-9) continue;
                const point = unit(p);
                let score = 0;
                for (const l of set) score += l.length * Math.max(0, 1 - off(l, point) / 0.008);
                if (score > vote) { best = point; vote = score; }
            }
        });
        if (!best) return [null, 0];
        for (let round = 0; round < 4; round++) {
            const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
            for (const l of set) {
                if (off(l, best) >= 0.008) continue;
                for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[i][j] += l.length * l.row[i] * l.row[j];
            }
            best = flattest(m);
        }
        return [best, vote / set.reduce((s, l) => s + l.length, 0)];
    }

    /** Nắn ảnh chụp nghiêng về như nhìn thẳng, không cần thấy đủ bốn góc màn hình. Ảnh vốn đã thẳng thì để nguyên. */
    function straighten(bgr) {
        const height = bgr.rows, width = bgr.cols, centre = [width / 2, height / 2], focal = 0.74 * Math.max(height, width);
        const lines = segments(bgr, 70);
        let [across] = vanish(lines, false, centre, focal);
        if (!across) return [bgr, false];
        let [down, trust] = vanish(lines, true, centre, focal);
        if (!down || trust < 0.3) [down, trust] = vanish(segments(bgr, 36), true, centre, focal);
        across = unit(across).map((v) => v * (across[0] < 0 ? -1 : 1));
        // Trên trang thật, ngang và dọc vuông góc. Lệch nhiều là nét dọc bị nhận nhầm (chữ, vân màn hình).
        if (down && Math.abs(dot(across, unit(down))) > 0.1) down = null;
        if (!down || trust < 0.3) down = [0, 1, 0].map((v, i) => v - across[i] * across[1]);
        down = unit(down).map((v) => v * (down[1] < 0 ? -1 : 1));
        if (Math.max(Math.abs(across[1]), Math.abs(across[2]), Math.abs(down[0]), Math.abs(down[2])) < 0.004) return [bgr, false];
        const lens = [[focal, 0, centre[0]], [0, focal, centre[1]], [0, 0, 1]];
        const back = inverse(multiply(lens, [[across[0], down[0], 0], [across[1], down[1], 0], [across[2], down[2], 1]]));
        const corner = [[0, 0], [width, 0], [width, height], [0, height]].map(([x, y]) => back.map((r) => r[0] * x + r[1] * y + r[2]));
        const deepest = Math.max(...corner.map((c) => Math.abs(c[2])));
        if (corner.some((c) => c[2] <= 0.3 * deepest)) return [bgr, false];
        const xs = corner.map((c) => c[0] / c[2]), ys = corner.map((c) => c[1] / c[2]);
        const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
        const scale = Math.min(focal, SIDE / Math.max(w, h));
        const move = multiply([[scale, 0, -x0 * scale], [0, scale, -y0 * scale], [0, 0, 1]], back);
        return [warp(bgr, move, Math.trunc(w * scale), Math.trunc(h * scale)), true];
    }

    const multiply = (a, b) => a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
    function inverse(m) {
        const rows = [cross(m[1], m[2]), cross(m[2], m[0]), cross(m[0], m[1])], det = dot(m[0], rows[0]);
        return [0, 1, 2].map((i) => rows.map((r) => r[i] / det));
    }

    /** Đưa ảnh qua phép chiếu 3 × 3 rồi bỏ ảnh cũ. */
    function warp(bgr, move, w, h) {
        const m = cv.matFromArray(3, 3, cv.CV_64F, move.flat());
        const out = step(bgr, (a, o) => cv.warpPerspective(a, o, m, size(w, h), cv.INTER_CUBIC, cv.BORDER_REPLICATE, new cv.Scalar()));
        m.delete();
        return out;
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

    /** Màu xanh của dòng tiêu đề QLHT, so với độ sáng chung nên chịu được ảnh chụp tối hoặc ám màu. */
    function blueMask(bgr) {
        const { rows, cols, data: d } = bgr, green = [];
        for (let y = 0; y < rows; y += 8) for (let x = 0; x < cols; x += 8) green.push(d[3 * (y * cols + x) + 1]);
        const least = Math.max(14, 0.16 * percentile(green, 95)), mask = new cv.Mat(rows, cols, cv.CV_8U), to = mask.data;
        for (let i = 0, p = 0; i < to.length; i++, p += 3) to[i] = d[p] - d[p + 2] > least && d[p] > d[p + 2] * 1.35 ? 1 : 0;
        return mask;
    }

    /** Dòng tiêu đề xanh của bảng, không có thì trả về null.
     *  Trang QLHT còn có biểu ngữ và thanh menu cùng màu nằm trên: tiêu đề bảng là dải có chữ trải khắp bề ngang bên dưới. */
    function headerLine(bgr) {
        const scale = Math.min(1, 1400 / bgr.cols);
        let small = new cv.Mat();
        cv.resize(bgr, small, size(Math.round(bgr.cols * scale), Math.round(bgr.rows * scale)), 0, 0, cv.INTER_AREA);
        small = evenLight(step(small, (a, o) => cv.medianBlur(a, o, 3)));
        let mask = blueMask(small);
        // Bỏ viền màu mảnh quanh mép màn hình trước, không thì nó nối tiêu đề với mọi thứ khác.
        for (const [kind, w, h] of [[cv.MORPH_CLOSE, 5, 5], [cv.MORPH_OPEN, 9, 9], [cv.MORPH_CLOSE, 25, 3]]) {
            const k = kernel(w, h);
            mask = step(mask, (a, o) => cv.morphologyEx(a, o, kind, k));
            k.delete();
        }
        const labels = new cv.Mat(), stats = new cv.Mat(), centres = new cv.Mat();
        const count = cv.connectedComponentsWithStats(mask, labels, stats, centres), bands = [];
        for (let i = 1; i < count; i++) {
            const [x, y, w, h] = stats.intPtr(i);
            if (w > 0.35 * mask.cols && h < 0.45 * w) bands.push({ i, x, y, w, h });
        }
        bands.sort((a, b) => a.y - b.y);
        let pick = 0;
        if (bands.length) {
            let gray = new cv.Mat();
            cv.cvtColor(small, gray, cv.COLOR_BGR2GRAY);
            gray = step(gray, (a, o) => cv.GaussianBlur(a, o, ...BLUR(1)));
            gray = step(gray, (a, o) => cv.Sobel(a, o, cv.CV_16S, 1, 0));
            const edge = gray.data16S, on = mask.data, cols = mask.cols;
            pick = bands[0].i;
            let most = -1;
            bands.forEach((band, n) => {
                const stop = n + 1 < bands.length ? bands[n + 1].y : Math.min(mask.rows, band.y + band.h + Math.trunc(0.3 * band.w));
                let filled = 0;
                // chia bề ngang thành 24 khoang, đếm khoang có chữ
                for (let part = 0, x = 0; part < 24; part++) {
                    const wide = Math.floor(band.w / 24) + (part < band.w % 24 ? 1 : 0);
                    let hits = 0;
                    for (let end = x + wide; x < end; x++) {
                        for (let y = band.y + band.h + 2; y < stop; y++) {
                            const at = y * cols + band.x + x;
                            if ((edge[at] > 45 || edge[at] < -45) && !on[at]) { hits++; break; }
                        }
                    }
                    if (hits / wide > 0.12) filled++;
                }
                if (filled > most + 4) { pick = band.i; most = filled; }
            });
            gray.delete();
        }
        small.delete();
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
        [mask, labels, stats, centres].forEach((m) => m.delete());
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
        // Không dùng clone(): bản opencv.js này trả về mảnh nằm chung bộ nhớ với ảnh lớn, đọc .data sẽ lệch dòng.
        const view = bgr.roi(new cv.Rect(x0, y0, x1 - x0, y1 - y0)), out = new cv.Mat();
        view.copyTo(out);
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
        const keep = (y1) => { const out = crop(bgr, x0, y0, x1, y1); bgr.delete(); return out; };
        // Hàng cuối còn chữ: đếm nét dọc trên bản thu nhỏ đã san sáng, so với nền nhiễu của chính ảnh.
        const scale = Math.min(1, 1400 / wide), from = Math.trunc(bottom);
        if (bgr.rows - from < 2) return keep(bgr.rows);
        let gray = crop(bgr, Math.trunc(left), from, Math.min(bgr.cols, Math.trunc(right)), bgr.rows);
        gray = step(gray, (a, o) => cv.resize(a, o, size(Math.round(a.cols * scale), Math.round(a.rows * scale)), 0, 0, cv.INTER_AREA));
        if (gray.rows < 12) { gray.delete(); return keep(bgr.rows); }
        gray = evenLight(step(gray, (a, o) => cv.medianBlur(a, o, 3)));
        gray = step(gray, (a, o) => cv.cvtColor(a, o, cv.COLOR_BGR2GRAY));
        gray = step(gray, (a, o) => cv.GaussianBlur(a, o, ...BLUR(1.2)));
        gray = step(gray, (a, o) => cv.Sobel(a, o, cv.CV_16S, 1, 0));
        const d = gray.data16S, w = gray.cols, stroke = Array.from({ length: gray.rows }, (_, y) => {
            let hits = 0;
            for (let i = y * w, end = i + w; i < end; i++) if (d[i] > 45 || d[i] < -45) hits++;
            return hits / w;
        });
        gray.delete();
        const least = percentile(stroke, 10) + 0.01, inked = stroke.flatMap((v, y) => (v > least ? [y] : []));
        if (!inked.length) return keep(bgr.rows);
        // Chữ của bảng nằm liền nhau: gặp khoảng trống lớn (mép màn hình, mặt bàn) thì dừng.
        const gap = inked.findIndex((y, i) => i + 1 < inked.length && inked[i + 1] - y > Math.max(60, 3.5 * band * scale));
        const last = gap >= 0 ? inked[gap] : inked[inked.length - 1];
        return keep(Math.trunc(Math.min(bgr.rows, bottom + last / scale + Math.max(12, band * 0.5))));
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
        const gain = Float32Array.from({ length: 256 }, (_, v) => Math.min(3.2, Math.max(0.8, 235 / Math.max(v, 1))));
        for (let i = 0, j = 0; i < p.length; i++) for (const g = gain[p[i]], end = j + 3; j < end; j++) d[j] = Math.min(255, d[j] * g);
        paper.delete(); k.delete();
        return bgr;
    }

    /** Bỏ ám vàng, ám xanh: nền trang là phần sáng nhất nên phải trắng. */
    function neutral(bgr) {
        const { rows, cols, data: d } = bgr, tops = [], spots = [];
        for (let y = 0; y < rows; y += 8) {
            for (let x = 0; x < cols; x += 8) {
                const p = 3 * (y * cols + x);
                spots.push(p);
                tops.push(Math.max(d[p], d[p + 1], d[p + 2]));
            }
        }
        const low = percentile(tops, 72), high = percentile(tops, 98), light = spots.filter((_, i) => tops[i] >= low && tops[i] <= high);
        const paper = [0, 1, 2].map((c) => median(light.map((p) => d[p + c]))), most = Math.max(...paper);
        const gain = paper.map((v) => Math.min(2.5, Math.max(1, most / Math.max(v, 1))));
        if (Math.max(...gain) < 1.05) return bgr;
        for (let p = 0; p < d.length; p += 3) for (let c = 0; c < 3; c++) if (gain[c] > 1) d[p + c] = Math.min(255, d[p + c] * gain[c]);
        return bgr;
    }

    /** Ảnh nằm ngang mà máy không ghi hướng chụp: thử xoay để dải tiêu đề xanh nằm ngang. */
    function turn(bgr) {
        const scale = Math.min(1, 1200 / Math.max(bgr.rows, bgr.cols)), small = new cv.Mat();
        cv.resize(bgr, small, size(Math.round(bgr.cols * scale), Math.round(bgr.rows * scale)), 0, 0, cv.INTER_AREA);
        let way = -1;
        if (!headerLine(small)) {
            for (const each of [cv.ROTATE_90_COUNTERCLOCKWISE, cv.ROTATE_90_CLOCKWISE]) {
                const side = new cv.Mat();
                cv.rotate(small, side, each);
                const head = headerLine(side);
                side.delete();
                if (head && head.top < 0.55 * small.cols) { way = each; break; } // bảng nằm dưới tiêu đề nên tiêu đề ở nửa trên
            }
        }
        small.delete();
        return way < 0 ? bgr : step(bgr, (a, o) => cv.rotate(a, o, way));
    }

    /** Bớt sọc chéo do lưới điểm ảnh màn hình (moiré): trong từng ô, sọc là vài đỉnh nhọn lệch trục của phổ tần số. */
    function unripple(light) {
        const tile = 256, half = 128, cols = half + 1, { rows: height, cols: width } = light;
        const more = (n) => ((-n % half) + half) % half + half;
        const page = new cv.Mat();
        cv.copyMakeBorder(light, page, half, more(height), half, more(width), cv.BORDER_REFLECT_101, new cv.Scalar());
        const from = page.data, wide = page.cols, tall = page.rows, sum = new Float32Array(from.length);
        const ramp = Float32Array.from({ length: tile }, (_, i) => Math.sin(Math.PI * (i + 0.5) / tile));
        const freq = (i) => Math.min(i, tile - i) / tile;
        const free = new Uint8Array(tile * cols);
        for (let y = 0; y < tile; y++) for (let x = 0; x < cols; x++) free[y * cols + x] = Math.hypot(freq(x), freq(y)) > 0.055 && freq(x) > 0.02 && freq(y) > 0.02 ? 1 : 0;
        const cell = new cv.Mat(tile, tile, cv.CV_32F), spec = new cv.Mat(), back = new cv.Mat();
        const power = new cv.Mat(tile, cols, cv.CV_32F), around = new cv.Mat(), peak = new cv.Mat(tile, cols, cv.CV_32F), near = new cv.Mat();
        const k5 = kernel(5, 5), k17 = new cv.Size(17, 17), middle = new cv.Point(-1, -1);
        for (let y0 = 0; y0 + tile <= tall; y0 += half) {
            for (let x0 = 0; x0 + tile <= wide; x0 += half) {
                const c = cell.data32F;
                for (let y = 0, i = 0; y < tile; y++) for (let x = 0, p = (y0 + y) * wide + x0; x < tile; x++, i++, p++) c[i] = from[p] * ramp[y] * ramp[x];
                cv.dft(cell, spec, cv.DFT_COMPLEX_OUTPUT);
                const s = spec.data32F, m = power.data32F;
                for (let y = 0, i = 0; y < tile; y++) for (let x = 0, p = 2 * y * tile; x < cols; x++, i++, p += 2) m[i] = Math.hypot(s[p], s[p + 1]);
                cv.blur(power, around, k17, middle, cv.BORDER_REFLECT_101);
                const a = around.data32F, q = peak.data32F;
                let any = false;
                for (let i = 0; i < q.length; i++) { q[i] = free[i] && m[i] > 2500 && m[i] > 4.5 * a[i] ? 1 : 0; any ||= q[i] > 0; }
                let result = c;
                if (any) {
                    cv.dilate(peak, near, k5);
                    cv.GaussianBlur(near, near, ...BLUR(1));
                    const n = near.data32F;
                    for (let y = 0; y < tile; y++) {
                        for (let x = 0; x < tile; x++) {
                            const at = x < cols ? y * cols + x : ((tile - y) % tile) * cols + tile - x;
                            const g = 1 - Math.min(1, n[at] * 1.1), p = 2 * (y * tile + x);
                            if (g < 1) { s[p] *= g; s[p + 1] *= g; }
                        }
                    }
                    cv.dft(spec, back, cv.DFT_INVERSE | cv.DFT_REAL_OUTPUT | cv.DFT_SCALE);
                    result = back.data32F;
                }
                for (let y = 0, i = 0; y < tile; y++) for (let x = 0, p = (y0 + y) * wide + x0; x < tile; x++, i++, p++) sum[p] += result[i] * ramp[y] * ramp[x];
            }
        }
        const to = light.data;
        for (let y = 0, i = 0; y < height; y++) for (let x = 0, p = (y + half) * wide + half; x < width; x++, i++, p++) to[i] = Math.min(255, Math.max(0, sum[p]));
        [page, cell, spec, back, power, around, peak, near, k5].forEach((mat) => mat.delete());
        return light;
    }

    /** Khử nhiễu nhẹ rồi làm nét phần sáng tối. Màu thì làm mịn mạnh: vân màn hình và nhiễu ảnh tối chủ yếu nằm ở màu. */
    function contrast(bgr) {
        const all = step(bgr, (a, o) => cv.cvtColor(a, o, cv.COLOR_BGR2YCrCb)), parts = new cv.MatVector();
        cv.split(all, parts);
        all.delete();
        const [y, cr, cb] = [0, 1, 2].map((i) => parts.get(i));
        parts.delete();
        const soft = step(unripple(y), (a, o) => cv.GaussianBlur(a, o, ...BLUR(1.4))), wide = new cv.Mat(), sharp = new cv.Mat();
        cv.GaussianBlur(soft, wide, ...BLUR(2.2));
        cv.addWeighted(soft, 2.2, wide, -1.2, 0, sharp);
        const planes = [sharp, step(cr, (a, o) => cv.GaussianBlur(a, o, ...BLUR(5))), step(cb, (a, o) => cv.GaussianBlur(a, o, ...BLUR(5)))];
        const whole = new cv.MatVector();
        planes.forEach((p) => whole.push_back(p));
        const out = new cv.Mat();
        cv.merge(whole, out);
        [soft, wide, whole, ...planes].forEach((m) => m.delete());
        return step(out, (a, o) => cv.cvtColor(a, o, cv.COLOR_YCrCb2BGR));
    }

    /** Ảnh chụp màn hình có phần lớn điểm cạnh nhau giống hệt nhau, ảnh từ máy ảnh (kể cả gửi qua Zalo) thì không. */
    function fromCamera(rgba, width, height) {
        if (Math.max(width, height) >= 2200) return true;
        const gray = (p) => Math.floor((rgba[p] * 299 + rgba[p + 1] * 587 + rgba[p + 2] * 114) / 1000);
        let same = 0, all = 0;
        for (let y = 0; y < height; y += 7) {
            let last = gray(4 * y * width);
            for (let x = 1; x < width; x++, all++) {
                const now = gray(4 * (y * width + x));
                if (now === last) same++;
                last = now;
            }
        }
        return all > 0 && same / all < 0.6;
    }

    /** Ảnh RGBA từ canvas thành ảnh BGR đã nắn thẳng, cắt sát bảng và chỉnh sáng. */
    function run(rgba, width, height, photo, plain, flip) {
        const raw = new cv.Mat(height, width, cv.CV_8UC4);
        raw.data.set(rgba);
        let bgr = step(raw, (a, o) => cv.cvtColor(a, o, cv.COLOR_RGBA2BGR)), bent, turned;
        if (!plain) { // ảnh viết tay để nguyên như trên máy chủ
            if (photo) bgr = turn(neutral(bgr));
            if (flip) bgr = step(bgr, (a, o) => cv.rotate(a, o, cv.ROTATE_180));
            [bgr, bent] = straighten(bgr);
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

    return { run, fromCamera, warpQuad, warp, headerLine, blueMask, polyfit, step, size, median, percentile };
})();
self.Prepare = Prepare;
