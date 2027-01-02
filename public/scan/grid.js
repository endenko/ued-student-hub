/* Đo bảng QLHT trên ảnh: cột nào, ô nào có dấu x. Chỉ những con số này được gửi đi, ảnh thì không.
 * Bản JavaScript của measure_portal_grid trong schedule_ocr.py, sửa bên này thì sửa cả bên kia. */
/* global cv, Prepare */
const Grid = (() => {
    const { median, percentile, blueMask, step } = Prepare;
    const mean = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
    const runs = (list, gap) => list.reduce((out, x) => {
        const last = out[out.length - 1];
        if (last && x - last[last.length - 1] <= gap) last.push(x);
        else out.push([x]);
        return out;
    }, []);

    /** Tách "1 2 3" hay "x x" thành từng dấu, mỗi dấu một vị trí. Như _explode trong schedule_ocr.py. */
    function tokens(words) {
        const out = [];
        for (const word of words) {
            let { text } = word;
            if (/^[xX×]{2,}$/.test(text)) text = [...text].join(' ');
            const parts = [...text.matchAll(/\S+/g)];
            const mark = (m) => /^[xX×]$/.test(m[0]);
            const split = parts.length > 1 && (parts.every((m) => /^(\d{1,2}|[xX×])$/.test(m[0])) || mark(parts[parts.length - 1]));
            if (!split) { out.push({ text, x: word.x, y: word.y }); continue; }
            const w = word.w || Math.max(24, 14 * text.length), left = word.x - w / 2;
            for (const m of parts) out.push({ text: m[0], x: left + (m.index + m[0].length / 2) / text.length * w, y: word.y });
        }
        return out;
    }

    /** `columns`: kết quả của Cells.complete nếu đã biết cột. */
    function measure(bgr, words, columns) {
        const width = bgr.cols, height = bgr.rows, px = bgr.data;
        if (width < 1200 || width < height) return null;
        const anchors = words.filter((w) => /^\d{8}$/.test(w.text) && w.x < width * 0.25).sort((a, b) => a.y - b.y);
        if (!anchors.length) return null;
        const mask = blueMask(bgr), blue = Uint8Array.from(mask.data);
        mask.delete();
        const isBlue = (y, x) => blue[y * width + x] > 0;
        const blueShare = (y) => { let n = 0; for (let x = 0; x < width; x++) n += blue[y * width + x]; return n / width; };
        const top = Math.floor(anchors[0].y), bands = [];
        for (let y = 0; y < Math.min(top, height); y++) if (blueShare(y) > 0.72) bands.push(y);
        if (!bands.length) return null;
        let stop = height;
        for (let y = top; y < height; y++) if (blueShare(y) > 0.72) { stop = y; break; }
        const facts = { width, bottom: bands[bands.length - 1], stop, cols: null };

        const scale = width / 1780, centres = anchors.map((w) => w.y);
        const pitch = Math.min(...centres.slice(1).map((y, i) => y - centres[i]).filter((d) => d > 6), Infinity);
        const rowPitch = Number.isFinite(pitch) ? pitch : 20 * scale;
        let [cols, sure] = columns || [null, true];
        for (const y of columns ? [] : bands.slice(-6).reverse()) {
            const found = [];
            for (let x = 0, from = -1; x <= width; x++) {
                const on = x < width && isBlue(y, x);
                if (on && from < 0) from = x;
                if (!on && from >= 0) { if (x - from > 6 * scale) found.push([from, x]); from = -1; }
            }
            if (found.length >= 30 && found.length <= 53 && found[4][1] - found[4][0] > width * 0.15 && found[21][1] - found[21][0] > width * 0.04) { cols = found; break; }
        }
        if (!cols) {
            const high = facts.bottom, tall = Math.max(8, Math.floor(rowPitch * 0.62));
            const numbers = tokens(words).filter((w) => w.y > high - 1.6 * tall && w.y <= high + 3 && /^([1-9]|[12]\d|30)$/.test(w.text)).map((w) => [Number(w.text), w.x]);
            [cols, sure] = findColumns(px, width, height, Math.max(0, high - tall), Math.max(1, high - 2), numbers, centres, rowPitch * 0.3) || [null, false];
        }
        if (!cols) return facts;
        const [marks, clear] = markedCells(bgr, centres, [...cols.slice(6, 21), ...cols.slice(23)], rowPitch * 0.3);
        return { ...facts, cols, marks, clear: clear && sure };
    }

    /** Vạch trắng dọc trong dòng tiêu đề. */
    function separators(px, width, top, bottom) {
        const strip = [];
        for (let x = 0; x < width; x++) {
            const col = [];
            for (let y = top; y < bottom; y++) col.push(px[3 * (y * width + x) + 2]);
            strip.push(percentile(col, 25));
        }
        const half = Math.max(6, Math.floor(width / 160));
        const rise = strip.map((v, x) => {
            const near = [];
            for (let i = x - half; i <= x + half; i++) near.push(strip[Math.min(width - 1, Math.max(0, i))]);
            return v - median(near);
        });
        const level = Math.max(10, 0.35 * percentile(rise, 98.5));
        const lines = runs(rise.flatMap((v, x) => (v > level ? [x] : [])), 2);
        return [lines.map((run) => run.reduce((s, x) => s + x * rise[x], 0) / run.reduce((s, x) => s + rise[x], 0)), rise];
    }

    function findColumns(px, width, height, top, bottom, numbers, centres, reach) {
        let [lines, rise] = separators(px, width, top, bottom);
        const band = [];
        for (let x = 0; x < width; x++) {
            let n = 0;
            for (let y = top; y < bottom; y++) if (px[3 * (y * width + x)] - px[3 * (y * width + x) + 2] > 38) n++;
            if (n / (bottom - top) > 0.5) band.push(x);
        }
        if (lines.length < 24 || !band.length) return null;
        const left = band[0], right = band[band.length - 1];
        lines = lines.filter((x) => left + 8 < x && x < right - 8);
        const peak = (x) => {
            let best = 0;
            for (let i = Math.max(0, Math.trunc(x) - 2); i < Math.min(width, Math.trunc(x) + 3); i++) best = Math.max(best, rise[i]);
            return Math.min(60, best);
        };
        const dull = (y, x) => { const i = 3 * (y * width + x); return Math.min(px[i], px[i + 1], px[i + 2]); };

        function inkOf(x0, x1) {
            const ink = new Float64Array(width), a = Math.trunc(x0), b = Math.trunc(x1);
            for (const cy of centres) {
                const y0 = Math.max(0, Math.trunc(cy - reach)), y1 = Math.min(height, Math.trunc(cy + reach) + 1), all = [];
                for (let y = y0; y < y1; y++) for (let x = a; x < b; x++) all.push(dull(y, x));
                const paper = median(all);
                for (let x = 0; x < width; x++) {
                    const col = [];
                    for (let y = y0; y < y1; y++) col.push(dull(y, x));
                    ink[x] += paper - percentile(col, 15);
                }
            }
            const cap = Math.max(1e-6, percentile(ink.slice(a, b), 95));
            return ink.map((v) => Math.min(1, Math.max(0, v / cap)));
        }

        function fit(start, end, count, ink) {
            let best = [-1e9, null], chosen = -1e9;
            for (const wider of count > 9 ? [1, 1.05, 1.1, 1.15, 1.2, 1.3] : [1]) {
                const cell = (end - start) / (Math.min(count, 9) + Math.max(0, count - 9) * wider);
                const grid = Array.from({ length: count + 1 }, (_, k) => start + cell * (Math.min(k, 9) + Math.max(0, k - 9) * wider));
                const inner = grid.slice(1, -1), middle = grid.slice(1).map((x, i) => (x + grid[i]) / 2);
                let value = mean(inner.map(peak)) - mean(middle.map(peak));
                if (ink) {
                    const dark = (x) => mean(Array.from(ink.slice(Math.max(0, Math.trunc(x - cell * 0.18)), Math.trunc(x + cell * 0.18) + 1)));
                    value += 60 * (mean(middle.map(dark)) - mean(inner.map(dark)));
                }
                const near = grid.map((want) => lines.reduce((p, q) => (Math.abs(q - want) < Math.abs(p - want) ? q : p)));
                const snapped = near.map((n, i) => Math.abs(n - grid[i]) < cell * 0.15);
                // Hai cách chia gần ngang điểm thì lấy cách khớp nhiều vạch thật hơn.
                const total = value + 30 * mean(snapped.map(Number));
                if (total > chosen) {
                    chosen = total;
                    best = [value, grid.map((want, i) => (snapped[i] ? near[i] : want))];
                }
            }
            return best;
        }

        const usual = median(lines.map(peak).sort((a, b) => b - a).slice(0, 24));
        const strong = lines.filter((x) => peak(x) > 0.55 * usual);
        let [score, periods] = [-1e9, null];
        for (const start of strong.filter((x) => x > 0.25 * width && x < 0.65 * width)) {
            for (const end of strong.filter((x) => x - start > 0.1 * width && x - start < 0.35 * width)) {
                const [value, edges] = fit(start, end, 15, null), total = value + (peak(start) + peak(end)) / 4;
                if (total > score) [score, periods] = [total, edges];
            }
        }
        if (!periods || score < 0.5 * usual) return null;
        const lastPeriod = periods[15], pitch = (lastPeriod - periods[0]) / 15, before = [left], after = [];
        for (const x of strong) if (x - before[before.length - 1] > pitch * 1.2 && x < periods[0] - pitch * 1.2) before.push(x);
        for (const x of strong) if (after.length < 2 && x - (after.length ? after[after.length - 1] : lastPeriod) > pitch * 1.6) after.push(x);
        if (before.length < 6 || after.length < 2) return null;
        const roomEnd = after[1], ink = inkOf(roomEnd, right), marks = numbers.filter(([, x]) => x > roomEnd), scored = [];
        for (let count = 5; count <= 30; count++) {
            const ratio = (right - roomEnd) / count / pitch;
            if (!(ratio > 0.5 && ratio < 2)) continue;
            const [value, edges] = fit(roomEnd, right, count, ink);
            const named = marks.filter(([n, x]) => n <= count && edges[n - 1] < x && x < edges[n]).length;
            scored.push([value + 60 * named / Math.max(4, marks.length), named, edges]);
        }
        if (!scored.length) return null;
        scored.sort((a, b) => b[0] - a[0]);
        const [value, named, weeks] = scored[0];
        const sure = named >= Math.max(4, 0.7 * marks.length) || (value > 15 && (scored.length === 1 || value > 1.25 * scored[1][0]));
        const pairs = (edges) => edges.slice(1).map((x, i) => [edges[i], x]);
        return [[...pairs([...before.slice(-6), periods[0]]), ...pairs(periods), [lastPeriod, after[0]], [after[0], roomEnd], ...pairs(weeks)], sure];
    }

    /** Ô nào có dấu x, xét chung cả bảng: ô có dấu tối hơn hẳn nền của chính nó. */
    function markedCells(bgr, centres, cells, reach) {
        let gray = new cv.Mat();
        cv.cvtColor(bgr, gray, cv.COLOR_BGR2GRAY);
        gray = step(gray, (a, o) => a.convertTo(o, cv.CV_32F));
        // Làm mịn theo cỡ ô: dấu x thành một chấm đậm, hạt nhiễu và sọc màn hình thì tan đi.
        gray = step(gray, (a, o) => cv.GaussianBlur(a, o, new cv.Size(0, 0), Math.max(0.6, 0.085 * median(cells.map(([a0, b0]) => b0 - a0)))));
        const d = gray.data32F, { cols: width, rows: height } = gray, depth = [];
        for (const cy of centres) for (const [a, b] of cells) {
            const inset = Math.max(2, (b - a) * 0.2), box = [], tops = [];
            for (let x = Math.max(0, Math.trunc(a + inset)); x < Math.min(width, Math.trunc(b - inset) + 1); x++) {
                const col = [];
                for (let y = Math.max(0, Math.trunc(cy - reach)); y < Math.min(height, Math.trunc(cy + reach) + 1); y++) col.push(d[y * width + x]);
                if (col.length) { box.push(col); tops.push(percentile(col, 80)); }
            }
            // Cột điểm ảnh tối suốt chiều cao là mép màn hình hoặc vạch kẻ, không phải dấu x.
            const least = Math.max(...tops) - 25, kept = box.filter((_, i) => tops[i] > least).flat();
            depth.push(kept.length ? Math.trunc(Math.min(255, Math.max(0, percentile(kept, 80) - percentile(kept, 6)))) : 0);
        }
        gray.delete();
        const flat = cv.matFromArray(depth.length, 1, cv.CV_8U, depth), none = new cv.Mat();
        const cut = cv.threshold(flat, none, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
        flat.delete(); none.delete();
        const on = depth.filter((v) => v > cut), off = depth.filter((v) => v <= cut);
        // Rõ khi hai nhóm cách nhau hẳn và không ô nào lơ lửng ở giữa.
        const clear = on.length > 0 && off.length > 0 && percentile(on, 10) - percentile(off, 90) > 10
            && Math.min(...on) - Math.max(...off) > 0.12 * (median(on) - median(off));
        return [centres.map((_, i) => cells.flatMap((_c, j) => (depth[i * cells.length + j] > cut ? [j + 1] : []))), clear];
    }

    return { measure, separators };
})();
self.Grid = Grid;
