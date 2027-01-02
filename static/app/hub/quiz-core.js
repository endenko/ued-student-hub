/** Bộ đề trắc nghiệm: đọc đề dán vào, chọn câu, chấm điểm. Chỉ tính toán, không đụng tới máy. */
export const MAX_Q = 300;
const LETTER = 'ABCDEF';
const tidy = (s, n = 1000) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const HEAD = /^\s*(?:câu(?:\s+hỏi)?\s*(\d{1,3})\s*[.:)\]-]?|(\d{1,3})\s*[.)\]:])\s*/iu;
const KEY = /^\s*(?:đáp\s*án(?:\s*đúng)?|trả\s*lời|answer|key|đ\/a)\s*(?:là)?\s*[:.\-]?\s*([A-F])(?![\p{L}\d])\s*[.)]?\s*(.*)$/iu;
const WHY = /^\s*(?:giải\s*thích|lời\s*giải|hướng\s*dẫn(?:\s*giải)?|vì)\s*[:.\-]\s*(.+)$/iu;
const OPT = /(^|\s)(\*?)\s*([A-Fa-f])\s*[.)]\s*(\*?)\s*/gu;

/** Tách các lựa chọn trong một dòng, kể cả khi A, B, C, D nằm chung dòng. Chỉ nhận khi chữ cái nối tiếp đúng thứ tự. */
function options(line, from) {
    const hits = [];
    for (const m of line.matchAll(OPT)) {
        const at = m.index + m[1].length;
        const letter = m[3].toUpperCase();
        if (letter !== LETTER[from + hits.length]) continue;
        if (m[3] !== letter && hits.length === 0 && at !== line.search(/\S/)) continue;
        hits.push({ at, end: m.index + m[0].length, star: Boolean(m[2] || m[4]) });
    }
    if (!hits.length || line.slice(0, hits[0].at).trim() && hits.length < 2) return null;
    return { lead: line.slice(0, hits[0].at).trim(), list: hits.map((h, i) => { const raw = line.slice(h.end, hits[i + 1]?.at ?? line.length).trim(); return { t: tidy(raw.replace(/\s*\*$/, ''), 400), star: h.star || /\s*\*$/.test(raw) }; }) };
}

/** Bảng đáp án ở cuối đề: "1.B 2.C 3-A" hoặc "1B, 2C". Trả null nếu dòng có chữ khác. */
function keyRow(line) {
    const body = line.replace(/^\s*(?:bảng\s*)?đáp\s*án\s*[:.\-]?\s*/iu, '');
    const rest = body.replace(/(\d{1,3})\s*[.:)\-]?\s*([A-F])(?![\p{L}])/giu, '').replace(/[\s,;|]+/g, '');
    const pairs = [...body.matchAll(/(\d{1,3})\s*[.:)\-]?\s*([A-F])(?![\p{L}])/giu)];
    return pairs.length >= 2 && !rest ? pairs.map((m) => [Number(m[1]), LETTER.indexOf(m[2].toUpperCase())]) : null;
}

/** Đọc đề. Trả các câu đọc được và những câu cần xem lại. */
export function parseQuiz(text) {
    const out = [];
    const keys = new Map();
    let q = null;
    // Đề ghi "Câu 1" thì số trơn ở đầu dòng thường là ý nhỏ trong câu hỏi, không phải câu mới.
    const named = /^\s*câu(\s+hỏi)?\s*\d/imu.test(String(text || ''));
    const open = (no, t) => { q = { no, q: tidy(t), o: [], a: -1, why: '' }; out.push(q); };
    for (const line of String(text || '').split(/\r?\n/)) {
        if (!line.trim()) continue;
        const row = keyRow(line);
        if (row) { row.forEach(([n, a]) => keys.set(n, a)); continue; }
        if (/^\s*(bảng\s*)?đáp\s*án\s*:?\s*$/iu.test(line)) continue;
        const key = q && line.match(KEY);
        if (key) { q.a = LETTER.indexOf(key[1].toUpperCase()); if (key[2]) q.why = tidy(key[2].replace(WHY, '$1'), 600); continue; }
        const why = q && q.o.length && line.match(WHY);
        if (why) { q.why = tidy(why[1], 600); continue; }
        const head = line.match(HEAD);
        let rest = line;
        if (head && (head[1] || !q || (q.o.length && (!named || Number(head[2]) === q.no + 1)))) { open(Number(head[1] || head[2]), ''); rest = line.slice(head[0].length); }
        else if (q && q.o.length > 1 && !options(line, q.o.length) && /\?\s*$/.test(line)) { open((q.no || 0) + 1, ''); } // đề không đánh số
        const opts = options(rest, q?.o.length || 0);
        if (opts) {
            if (!q) open(1, '');
            if (opts.lead) q.q = tidy(`${q.q} ${opts.lead}`);
            for (const o of opts.list) { if (o.star) q.a = q.o.length; q.o.push(o.t); }
            continue;
        }
        if (!rest.trim()) continue;
        if (!q) { if (/\?\s*$/.test(rest)) open(1, rest); continue; } // tiêu đề của đề
        if (q.o.length) { if (q.why) q.why = tidy(`${q.why} ${rest}`, 600); else q.o[q.o.length - 1] = tidy(`${q.o.at(-1)} ${rest}`, 400); } else q.q = tidy(`${q.q} ${rest}`);
    }
    for (const x of out) if (x.a < 0 && keys.has(x.no)) x.a = keys.get(x.no);
    const problems = [];
    const good = [];
    out.forEach((x, i) => {
        const name = `Câu ${x.no || i + 1}`;
        const full = x.o.filter(Boolean);
        if (!x.q) problems.push(`${name}: không thấy nội dung câu hỏi`);
        else if (full.length < 2 || full.length !== x.o.length) problems.push(`${name}: cần ít nhất hai lựa chọn có chữ`);
        else if (x.a < 0 || x.a >= x.o.length) problems.push(`${name}: chưa có đáp án`);
        else good.push({ q: x.q, o: x.o, a: x.a, why: x.why });
    });
    return { questions: good.slice(0, MAX_Q), problems, found: out.length };
}

/** Dữ liệu từ liên kết hoặc tệp có thể do bất kỳ ai tạo: chỉ giữ đúng phần cần. */
export function cleanQuiz(raw) {
    const title = tidy(raw?.title, 120);
    const qs = (Array.isArray(raw?.qs) ? raw.qs : []).slice(0, MAX_Q).map((x) => ({ q: tidy(x?.q), o: (Array.isArray(x?.o) ? x.o : []).slice(0, 6).map((o) => tidy(o, 400)), a: Number(x?.a), why: tidy(x?.why, 600) }))
        .filter((x) => x.q && x.o.length > 1 && x.o.every(Boolean) && Number.isInteger(x.a) && x.a >= 0 && x.a < x.o.length);
    return title && qs.length ? { title, course: tidy(raw.course, 80), qs } : null;
}

export function shuffle(list, rnd = Math.random) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}

/** Lựa chọn kiểu "Cả A và B" phải đứng yên, trộn lên là sai nghĩa. */
const fixed = (o) => /(cả|tất cả|đều|không có|(^|\s)[A-F]\s*(,|và|hoặc|&)\s*[A-F](\s|$|\.))/iu.test(o) && /(đáp án|phương án|câu trên|ý trên|đều|[A-F]\s*(,|và|hoặc|&)\s*[A-F]|trên)/iu.test(o);

/** Chọn câu cho một lượt. pick: all, wrong (lần gần nhất sai), new (chưa làm). */
export function buildRun(quiz, { pick = 'all', count = 0, mix = true, rnd = Math.random } = {}) {
    const last = quiz.last || {};
    let ids = quiz.qs.map((x, i) => [x.id ?? i, x]).filter(([id]) => (pick === 'wrong' ? last[id] === 0 : pick === 'new' ? last[id] === undefined : true));
    if (mix) ids = shuffle(ids, rnd);
    if (count > 0) ids = ids.slice(0, count);
    return ids.map(([id, x]) => { const order = x.o.map((_, i) => i); return { id, order: mix && !x.o.some(fixed) ? shuffle(order, rnd) : order, pick: -1 }; });
}

export function grade(quiz, items) {
    const byId = new Map(quiz.qs.map((x, i) => [x.id ?? i, x]));
    const right = items.filter((it) => it.pick >= 0 && it.pick === byId.get(it.id)?.a).length;
    return { right, total: items.length, blank: items.filter((it) => it.pick < 0).length, score: items.length ? Math.round((right / items.length) * 100) / 10 : 0 };
}

/** Bộ đề dựng từ thẻ nhớ: mặt sau là đáp án, ba lựa chọn nhiễu lấy từ thẻ khác cùng môn. */
export function fromCards(cards, rnd = Math.random) {
    const backs = [...new Set(cards.map((c) => tidy(c.back, 400)).filter(Boolean))];
    if (backs.length < 3) return [];
    return cards.filter((c) => tidy(c.front) && tidy(c.back)).slice(0, MAX_Q).map((c) => {
        const ok = tidy(c.back, 400);
        const o = shuffle([ok, ...shuffle(backs.filter((b) => b !== ok), rnd).slice(0, 3)], rnd);
        return { q: tidy(c.front), o, a: o.indexOf(ok), why: '' };
    });
}
