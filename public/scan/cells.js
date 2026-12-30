/* Đọc bù từng ô của bảng QLHT: đã biết dòng và cột thì cắt đúng ô còn trống ra đọc lại.
 * Bản JavaScript của ocr/cells.py, sửa bên này thì sửa cả bên kia. */
/* global cv, Prepare, Grid */
const Cells = (() => {
    const { median, percentile, step, warp } = Prepare;
    // Những thứ mỗi dòng môn chỉ có một, dùng để biết dòng nằm ở đâu và cột có bị xiên không.
    const KINDS = {
        code: /^\d{7,9}$/,
        group: /^\d{2}\s?[-.]?\s?\d{4}$/,
        room: /^[A-Z][\p{L}\p{N}_]?\s?[-. ]\s?\d{3}$/u,
        part: /^(S[aáàä]ng|Chi[eêềéè]u)$/,
    };
    const kindOf = (word) => Object.keys(KINDS).find((k) => KINDS[k].test(word.text.trim())) || null;
    const nearest = (list, want) => list.reduce((p, q) => (Math.abs(q - want) < Math.abs(p - want) ? q : p));
    const pairs = (edges) => edges.slice(1).map((x, i) => [edges[i], x]);

    /** Độ xiên của một cột: trung vị độ dốc của mọi cặp dòng. */
    function slope(ys, xs) {
        const all = [];
        for (let i = 0; i < xs.length; i++) for (let j = 0; j < i; j++) if (Math.abs(ys[j] - ys[i]) > 20) all.push((xs[j] - xs[i]) / (ys[j] - ys[i]));
        return all.length ? median(all) : 0;
    }

    /** Đường thẳng khớp nhất, điểm có nhiều dòng thì nặng hơn (như np.polyfit với w = căn của số dòng). */
    function line(points) {
        const all = points.reduce((s, p) => s + p[2], 0), mx = points.reduce((s, p) => s + p[2] * p[0], 0) / all, my = points.reduce((s, p) => s + p[2] * p[1], 0) / all;
        const turn = points.reduce((s, p) => s + p[2] * (p[0] - mx) * (p[1] - my), 0) / points.reduce((s, p) => s + p[2] * (p[0] - mx) ** 2, 0);
        return [turn, my - turn * mx];
    }

    /** Cột còn xiên sau khi nắn thì dựng lại theo các cột mã, nhóm, phòng. Sửa luôn vị trí chữ. */
    function upright(bgr, words, base) {
        const { rows: height, cols: width } = bgr, tall = height - base, marks = words.filter((w) => w.y > base).map((w) => [w, kindOf(w)]);
        const columns = [];
        for (const kind of Object.keys(KINDS)) {
            let found = marks.filter(([, k]) => k === kind).map(([w]) => w);
            if (!found.length) continue;
            const middle = median(found.map((w) => w.x));
            found = found.filter((w) => Math.abs(w.x - middle) < 0.05 * width);
            const ys = found.map((w) => w.y);
            if (found.length >= 3 && Math.max(...ys) - Math.min(...ys) > 60) columns.push([middle, slope(ys, found.map((w) => w.x)), found.length]);
        }
        let turn = 0, start = 0;
        if (columns.length) {
            const at = columns.map((c) => c[0]);
            if (columns.length > 1 && Math.max(...at) - Math.min(...at) > 0.25 * width) [turn, start] = line(columns);
            else start = columns.reduce((s, c) => s + c[1] * c[2], 0) / columns.reduce((s, c) => s + c[2], 0);
        }
        const left = start * tall, right = (start + turn * width) * tall, falls = [];
        // Dòng cũng có thể xòe dần xuống dưới: so độ cao của mã môn với phòng, nhóm với buổi trên cùng một dòng.
        for (const [one, two] of [['code', 'room'], ['code', 'part'], ['group', 'room']]) {
            for (const [w, k] of marks) {
                if (k !== one) continue;
                const others = marks.filter(([v, kind]) => kind === two && v.x > w.x + 0.2 * width).map(([v]) => v);
                if (!others.length) continue;
                const pair = others.reduce((p, q) => (Math.abs(q.y - w.y) < Math.abs(p.y - w.y) ? q : p));
                if (Math.abs(pair.y - w.y) < 0.008 * width) falls.push([(w.y + pair.y) / 2 - base, (pair.y - w.y) / (pair.x - w.x)]);
            }
        }
        const low = falls.filter(([y]) => y > 0.25 * tall).map(([y, s]) => s / y);
        const fall = falls.length >= 3 && low.length ? median(low) * tall : 0;
        if (Math.max(Math.abs(left), Math.abs(right), Math.abs(fall) * width) < 3 || Math.max(Math.abs(left), Math.abs(right)) > 0.12 * width) return bgr;
        const pin = 0.1 * width;
        const from = cv.matFromArray(4, 1, cv.CV_32FC2, [0, base, width, base, width + right, height + (width - pin) * fall, left, height - pin * fall]);
        const to = cv.matFromArray(4, 1, cv.CV_32FC2, [0, base, width, base, width, height, 0, height]);
        const m = cv.getPerspectiveTransform(from, to), t = [...m.data64F];
        [from, to, m].forEach((mat) => mat.delete());
        for (const w of words) {
            const { x, y } = w, z = t[6] * x + t[7] * y + t[8];
            w.x = (t[0] * x + t[1] * y + t[2]) / z;
            w.y = (t[3] * x + t[4] * y + t[5]) / z;
        }
        return warp(bgr, [t.slice(0, 3), t.slice(3, 6), t.slice(6)], width, height);
    }

    /** Tâm các dòng môn: nơi có mã, nhóm, phòng hoặc buổi. */
    function rowsOf(words, base, stop, width) {
        const marks = words.filter((w) => base < w.y && w.y < stop && kindOf(w)).map((w) => [w.y, kindOf(w)]).sort((a, b) => a[0] - b[0]);
        const groups = [];
        for (const mark of marks) {
            const last = groups[groups.length - 1];
            if (last && mark[0] - last[last.length - 1][0] < 0.0045 * width) last.push(mark);
            else groups.push([mark]);
        }
        return groups.filter((g) => g.length > 1 || g[0][1] === 'code').map((g) => median(g.map((m) => m[0])));
    }

    /** Các dãy vạch cách đều nhau cỡ một ô số. Thiếu một vạch thì tự điền, vạch lạc chen giữa thì bỏ qua. */
    function chainsOf(lines, pitch) {
        let left = [...lines].sort((a, b) => a - b);
        const out = [];
        while (left.length) {
            let best = [];
            for (const start of left) {
                const chain = [start];
                for (let size = pitch, missed = false; ;) {
                    const end = chain[chain.length - 1], want = end + size, near = nearest(left, want);
                    if (Math.abs(near - want) < 0.2 * pitch && near > end) {
                        size = 0.7 * size + 0.3 * (near - end);
                        missed = false;
                        chain.push(near);
                    } else if (!missed && left.some((x) => Math.abs(x - want - size) < 0.25 * pitch)) {
                        chain.push(want);
                        missed = true;
                    } else break;
                }
                if (chain.length > best.length) best = chain;
            }
            if (best.length < 5) break;
            out.push(best);
            left = left.filter((x) => x < best[0] - 1 || x > best[best.length - 1] + 1);
        }
        return out.sort((a, b) => a[0] - b[0]);
    }

    /** Ô đầu tiên của dãy là số mấy, theo số đọc được trong từng ô tiêu đề. Trả về [số, số ô đồng ý]. */
    async function numbered(y0, y1, chain, read) {
        const votes = new Map();
        (await read(pairs(chain).map(([a, b]) => [Math.max(0, Math.trunc(a) + 1), y0, Math.trunc(b), y1]))).forEach(({ text, score }, n) => {
            if (score > 0.5 && /^([1-9]|[12]\d|30)$/.test(text)) votes.set(Number(text) - n, (votes.get(Number(text) - n) || 0) + 1);
        });
        return votes.size ? [...votes].reduce((p, q) => (q[1] > p[1] ? q : p)) : [1, 0];
    }

    /** Dịch dãy sao cho ô đầu là số 1 và có đúng `count` ô (0: giữ mép phải). */
    function shift(chain, first, count) {
        const head = chain[1] - chain[0], tail = chain[chain.length - 1] - chain[chain.length - 2];
        let out = [...chain];
        for (; first > 1; first--) out.unshift(out[0] - head);
        out = out.slice(Math.max(0, 1 - first));
        while (count && out.length < count + 1) out.push(out[out.length - 1] + tail);
        return count ? out.slice(0, count + 1) : out;
    }

    /** Cột của thời khóa biểu: 6 cột mô tả, 15 tiết, giảng viên, phòng, rồi mỗi tuần một ô. Trả về [cột, có chắc không] hoặc null. */
    async function timetableColumns(bgr, words, head, lines, read) {
        const { left, right, top, bottom } = head, width = right - left;
        if (lines.length < 20) return null;
        const near = pairs(lines).map(([a, b]) => b - a).filter((g) => 0.008 * width < g && g < 0.03 * width);
        if (near.length < 12) return null;
        const usual = median(near), chains = chainsOf(right - lines[lines.length - 1] > 0.4 * usual ? [...lines, right] : lines, usual);
        const longest = (list) => list.reduce((p, q) => (!p || q.length > p.length ? q : p), null), mid = (c) => (c[0] + c[c.length - 1]) / 2;
        const one = longest(chains.filter((c) => mid(c) < left + 0.66 * width)), two = longest(chains.filter((c) => mid(c) > left + 0.7 * width));
        if (!one || !two || (left + right) / 2 < one[0] - 0.2 * width) return null;
        const y0 = Math.max(0, Math.trunc(bottom - 0.46 * (bottom - top))), y1 = Math.min(bgr.rows, Math.trunc(bottom + 2));
        const [first, agree] = await numbered(y0, y1, one, read), [begin, again] = await numbered(y0, y1, two, read);
        const periods = shift(one, agree >= 3 ? first : 1, 15), weeks = shift(two, again >= 3 ? begin : 1, 0);
        const sure = (agree >= 5 || one.length === 16) && again >= 5, end = periods[15], pitch = (end - periods[0]) / 15;
        if (weeks[0] - end < 4 * pitch) return null;
        const wide = lines.filter((x) => x < periods[0] - 1.2 * pitch || (end + 1.6 * pitch < x && x < weeks[0] - 1.6 * pitch));

        const place = (kind, middle, half) => {
            const found = words.filter((w) => w.y > bottom && kindOf(w) === kind);
            return found.length ? [median(found.map((w) => w.x)), median(found.map((w) => w.w || 0)) / 2] : [middle, half];
        };
        /** Vạch thật nằm giữa hai cột, không thấy thì dùng chỗ đoán. */
        const split = (low, high, guess) => {
            const inside = wide.filter((x) => low <= x && x <= high);
            return inside.length ? nearest(inside, guess) : guess;
        };
        const [code, half] = place('code', left + 0.055 * width, 0.025 * width);
        const [group, wing] = place('group', code + 0.08 * width, 0.02 * width);
        const [part, arm] = place('part', periods[0] - 0.02 * width, 0.012 * width);
        const size = split(group + wing, group + wing + 0.05 * width, group + wing + 0.02 * width);
        const name = split(size + 1.2 * pitch, size + 3.2 * pitch, size + 2 * pitch);
        const edges = [left, split(left + pitch, code - half + 4, code - half - 8), split(code + half - 4, group - wing + 4, (code + half + group - wing) / 2),
            size, name, split(part - arm - 3 * pitch, part - arm + 4, part - arm - 8), periods[0]];
        const [room, reach] = place('room', weeks[0] - 2.4 * pitch, 1.6 * pitch);
        const desk = split(end + 3 * pitch, room - reach + 4, room - reach - 10);
        return [[...pairs(edges), ...pairs(periods), [end, desk], [desk, weeks[0]], ...pairs(weeks)], sure];
    }

    /** Trả về {page, words, columns} đã dựng thẳng cột và đọc bù ô trống. `read(các khung [x0, y0, x1, y1], ảnh)` trả về [{text, score}]. */
    async function complete(bgr, words, readOn) {
        const head = Prepare.headerLine(bgr);
        if (!head) return { page: bgr, words, columns: null };
        const { left, right, top, bottom } = head, page = upright(bgr, words, bottom), read = (boxes) => readOn(page, boxes);
        const { rows: height, cols: width } = page;
        const from = Math.trunc(Math.max(0, bottom - 0.42 * (bottom - top))), to = Math.trunc(bottom - 2);
        if (to <= from) return { page, words, columns: null };
        const [lines, rise] = Grid.separators(page.data, width, from, to);
        if (!lines.length) return { page, words, columns: null };
        const columns = await timetableColumns(page, words, head, lines, read), rows = rowsOf(words, bottom, height, width);
        if (!rows.length) return { page, words, columns };
        let cells;
        if (columns) {
            cells = [...columns[0].slice(0, 4), columns[0][5], ...columns[0].slice(21, 23)]; // tên môn có thể hai dòng, đã có mã để tra
        } else {
            const peak = (x) => Math.max(0, ...rise.slice(Math.max(0, Math.trunc(x) - 2), Math.trunc(x) + 3));
            const usual = median(lines.map(peak).sort((a, b) => b - a).slice(0, 12));
            cells = pairs([left, ...lines.filter((x) => left + 8 < x && x < right - 8 && peak(x) > 0.5 * usual), right]);
        }
        const pitch = rows.length > 1 ? Math.min(...pairs(rows).map(([a, b]) => b - a)) : 0.014 * width;
        const half = Math.trunc(Math.min(0.5 * pitch, 0.0078 * width));
        let gray = new cv.Mat();
        cv.cvtColor(page, gray, cv.COLOR_BGR2GRAY);
        gray = step(gray, (a, o) => cv.GaussianBlur(a, o, new cv.Size(0, 0), 1));
        const px = gray.data, jobs = [];
        for (const y of rows) {
            for (const [a, b] of cells) {
                const inside = words.filter((w) => {
                    if (Math.abs(w.y - y) >= 0.6 * half + 4) return false;
                    const size = Math.max(1, w.w || 0);
                    return Math.min(b, w.x + size / 2) - Math.max(a, w.x - size / 2) > 0.3 * Math.min(b - a, size);
                });
                if (inside.length > 1 || (inside.length && (inside[0].conf ?? 1) > 0.85)) continue;
                const y0 = Math.max(0, Math.trunc(y - half)), y1 = Math.min(height, Math.trunc(y + half) + 1);
                const x0 = Math.max(0, Math.trunc(a + 4)), x1 = Math.min(width, Math.trunc(b - 4));
                if (x1 <= x0 || (x1 - x0) * (y1 - y0) < 60) continue;
                const box = [];
                for (let v = y0; v < y1; v++) for (let x = x0; x < x1; x++) box.push(px[v * width + x]);
                const paper = percentile(box, 75), ink = [];
                for (let x = x0; x < x1; x++) {
                    const col = [];
                    for (let v = y0; v < y1; v++) col.push(px[v * width + x]);
                    // Cột tối suốt chiều cao là vạch kẻ hoặc mép ảnh, không phải chữ.
                    if (percentile(col, 8) < paper - 38 && percentile(col, 80) > paper - 38) ink.push(x - x0);
                }
                if (ink.length < 3) continue;
                const cut = ink.findIndex((x, i) => i && x - ink[i - 1] > 14);
                if (cut > 0 && ink[0] < 3) ink.splice(0, cut); // mẩu dính mép trái là viền ảnh
                const c0 = Math.max(x0, x0 + ink[0] - 8), c1 = Math.min(x1, x0 + ink[ink.length - 1] + 9);
                if (c1 - c0 >= 8) jobs.push({ y, old: inside[0], box: [c0, y0, c1, y1] });
            }
        }
        gray.delete();
        const gone = new Set(), more = [];
        (await read(jobs.map((j) => j.box))).forEach(({ text, score }, i) => {
            const { y, old, box: [c0, , c1] } = jobs[i];
            if (!/[\p{L}\p{N}_]/u.test(text) || score < 0.55 || (old && score < (old.conf || 0) + 0.03)) return;
            if (old) gone.add(old);
            more.push({ text, x: (c0 + c1) / 2, y, w: c1 - c0, conf: Math.round(score * 1e4) / 1e4 });
        });
        return { page, words: [...words, ...more].filter((w) => !gone.has(w)), columns };
    }

    return { complete };
})();
self.Cells = Cells;
