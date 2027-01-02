/** Đọc một câu ghi nhanh thành việc cần làm, buổi thi hoặc khoản chi. Chỉ tính toán, không đụng tới máy. */
import { parseMoney } from './money-text.js';
import { addDays, fromIso, localIso } from './agenda.js';

const strip = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const pad = (n) => String(n).padStart(2, '0');
const L = '(?<![\\p{L}\\d/.,-])';
const R = '(?![\\p{L}\\d]|[/-]\\d)';
const DAYS = { 2: 'hai', 3: 'ba', 4: 'tư', 5: 'năm', 6: 'sáu', 7: 'bảy' };
const PART = { sáng: [8, 0], trưa: [12, 0], chiều: [14, 0], tối: [19, 0], đêm: [23, 59] };
const PARTS = Object.keys(PART).join('|');
const DOW = `(?:thứ\\s*([2-7]|${Object.values(DAYS).join('|')})|t([2-7])|(chủ\\s*nhật|cn))`;
const CLOCK = '(\\d{1,2})\\s*(?:h|g|giờ|:)\\s*(\\d{2}|rưỡi)?(?:\\s*(?:phút|p))?';
const EVERY = '(?:hằng|hàng|mỗi)';

/** Câu không dấu thì so theo mẫu không dấu, câu có dấu thì so đúng dấu: "tôi" không bị đọc thành "tối". */
function finder(text) {
    const plain = strip(text) === text;
    return (source) => new RegExp(`${L}(?:${plain ? strip(source) : source})${R}`, 'iu');
}

const same = (word, list) => list.find((x) => strip(x) === strip(word.toLowerCase()));

/** Ngày gần nhất tính từ hôm nay rơi vào thứ này. dow: 0 là chủ nhật. */
const nextDow = (now, dow) => addDays(now, (dow - now.getDay() + 7) % 7);

function findDate(text, rx, now) {
    let m = text.match(rx(`(?:(?:từ|vào|trước|hạn|đến|tới)\\s+)?(?:ngày\\s*)?(\\d{1,2})\\s*(?:/|\\s+tháng\\s+)\\s*(\\d{1,2})(?:\\s*(?:/|\\s+năm\\s+)\\s*(\\d{4}|\\d{2}))?`))
        || text.match(rx('(?:ngày\\s*)?(\\d{1,2})[-.](\\d{1,2})[-.](\\d{4})'));
    if (m) {
        const [day, month] = [Number(m[1]), Number(m[2])];
        const make = (y) => { const d = new Date(y, month - 1, day); return d.getMonth() === month - 1 && d.getDate() === day ? d : null; };
        let d = make(m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : now.getFullYear());
        // Không ghi năm mà đã qua hơn hai tháng thì là năm sau.
        if (d && !m[3] && now - d > 60 * 864e5) d = make(now.getFullYear() + 1);
        if (d) return { d, cut: m[0] };
    }
    m = text.match(rx(`(?:(sáng|trưa|chiều|tối|đêm)\\s+)?(hôm\\s*nay|nay|ngày\\s*mai|mai|ngày\\s*kia|mốt|hôm\\s*qua|qua)`));
    if (m) {
        const word = strip(m[2].toLowerCase()).replace(/\s+/g, ' ');
        const bare = ['nay', 'mai', 'qua'].includes(word);
        // "cô Mai", "qua phòng Đào tạo", "một mai" không phải là ngày: chữ trơ trọi phải đi sau buổi, hoặc là "mai" viết thường.
        const before = strip(text.slice(0, m.index).toLowerCase());
        const name = /(co|thay|ban|chi|anh|em|be|cuc|hoa)\s*$/.test(before) || (m[2] === 'Mai' && m.index > 0);
        if (!bare || m[1] || (word === 'mai' && !name)) {
            const n = { 'hom nay': 0, nay: 0, 'ngay mai': 1, mai: 1, 'ngay kia': 2, mot: 2, 'hom qua': -1, qua: -1 }[word];
            return { d: addDays(now, n), cut: m[0], part: m[1] };
        }
    }
    m = text.match(rx(`(?:(sáng|trưa|chiều|tối|đêm)\\s+)?${DOW}(?:\\s*,)?(?:\\s+(tuần\\s*(?:này|sau|tới)|tới|này))?`));
    if (m) {
        const dow = m[4] ? 0 : (Number(m[2] || m[3]) || Number(Object.entries(DAYS).find(([, v]) => v === same(m[2], Object.values(DAYS)))[0])) - 1;
        const when = strip((m[5] || '').toLowerCase()).replace(/\s+/g, ' ');
        const monday = addDays(now, -((now.getDay() + 6) % 7));
        const inWeek = (dow + 6) % 7;
        const d = /^tuan (sau|toi)$/.test(when) ? addDays(monday, 7 + inWeek) : when === 'tuan nay' ? addDays(monday, inWeek) : nextDow(now, dow);
        return { d, cut: m[0], part: m[1], loose: !when };
    }
    m = text.match(rx('(?:(?:trong|sau)\\s+)?(\\d{1,2})\\s+(ngày|tuần|tháng)\\s+(?:nữa|tới)'));
    if (m) {
        const n = Number(m[1]);
        const unit = strip(m[2].toLowerCase());
        return { d: unit === 'thang' ? new Date(now.getFullYear(), now.getMonth() + n, Math.min(now.getDate(), 28)) : addDays(now, unit === 'tuan' ? n * 7 : n), cut: m[0] };
    }
    m = text.match(rx('cuối\\s+(tuần|tháng)(?:\\s+(này|sau|tới))?'));
    if (m) {
        const later = m[2] && strip(m[2].toLowerCase()) !== 'nay';
        const d = strip(m[1].toLowerCase()) === 'tuan' ? addDays(nextDow(now, 0), later ? 7 : 0) : new Date(now.getFullYear(), now.getMonth() + (later ? 2 : 1), 0);
        return { d, cut: m[0] };
    }
    m = text.match(rx('tuần\\s+(?:sau|tới)'));
    if (m) return { d: addDays(now, 7), cut: m[0] };
    m = text.match(rx('ngày\\s+(\\d{1,2})'));
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= 31) {
        const n = Number(m[1]);
        for (let i = n < now.getDate() ? 1 : 0; i < 4; i += 1) {
            const d = new Date(now.getFullYear(), now.getMonth() + i, n);
            if (d.getDate() === n) return { d, cut: m[0] };
        }
    }
    return null;
}

function hour(h, min, part) {
    let n = Number(h);
    const p = part ? same(part, Object.keys(PART)) : '';
    if (n > 24 || Number(min) > 59) return '';
    if (['chiều', 'tối'].includes(p) && n < 12) n += 12;
    else if (p === 'đêm') { if (n === 12) return '23:59'; if (n >= 6 && n < 12) n += 12; } else if (p === 'trưa' && n < 3) n += 12;
    // Không nói buổi thì 1 giờ đến 5 giờ là buổi chiều.
    else if (!p && n >= 1 && n <= 5 && !/^0/.test(h)) n += 12;
    if (n === 24) return '23:59';
    return `${pad(n)}:${min ? (/^\d/.test(min) ? min : '30') : '00'}`;
}

function findTime(text, rx, partOfDay) {
    let m = text.match(rx(`(?:từ\\s+|lúc\\s+|vào\\s+)?${CLOCK}\\s*(${PARTS})?\\s*(?:-|–|đến|tới)\\s*${CLOCK}\\s*(${PARTS})?`));
    if (m) {
        const start = hour(m[1], m[2], m[3] || m[6] || partOfDay);
        let end = hour(m[4], m[5], m[6] || m[3] || partOfDay);
        if (start && end && end < start && Number(end.slice(0, 2)) < 12) end = `${pad(Number(end.slice(0, 2)) + 12)}${end.slice(2)}`;
        if (start && end > start) return { time: start, endTime: end, cut: m[0] };
    }
    m = text.match(rx(`(?:lúc\\s+|vào\\s+|trước\\s+|hạn\\s+)?${CLOCK}(?:\\s*(${PARTS}))?`));
    if (m) { const time = hour(m[1], m[2], m[3] || partOfDay); if (time) return { time, endTime: '', cut: m[0] }; }
    return null;
}

const MONEY = /(?<![\p{L}\d.,/])(\d+(?:[.,]\d+)*\s*(?:tr|triệu|trieu|nghìn|nghin|ngàn|ngan|k)\d{0,3}|\d{1,3}(?:[.,]\d{3})+(?:\s*(?:đồng|dong|đ|vnd))?|\d{4,}\s*(?:đồng|dong|đ|vnd))(?![\p{L}\d])/iu;
const CAT_WORDS = [
    ['food', 'ăn|cơm|phở|bún|mì|bánh|trà|cà phê|cafe|coffee|nước|sữa|chợ|quán|lẩu|xôi|cháo|trưa|sáng|tối'],
    ['rent', 'trọ|tiền điện|tiền nước|điện nước|wifi|internet|phòng trọ|ký túc'],
    ['study', 'sách|vở|bút|photo|in bài|giáo trình|tài liệu|học phí|học|thi|lệ phí'],
    ['move', 'xăng|xe|grab|be|bus|gửi xe|vé|tàu|taxi'],
    ['fun', 'phim|game|chơi|du lịch|quà|sinh nhật|karaoke|đi biển'],
];

function categoryOf(text) {
    const has = (words) => finder(text)(words).test(text);
    if (has('thuyết trình|trình bày|present')) return 'presentation';
    if (has('nhóm')) return 'group_project';
    if (has('học phí|đóng tiền')) return 'tuition';
    if (has('đăng ký (?:học phần|tín chỉ|môn)')) return 'registration';
    if (has('nộp|bài tập|btl|tiểu luận|báo cáo|đồ án|làm bài|bài thu hoạch|deadline')) return 'assignment';
    return 'personal';
}

/** Môn được nhắc tới trong câu: mã môn, tên môn, hai chữ đầu của tên trở lên, hoặc chữ viết tắt như CTDL. */
export function findCourse(text, courses) {
    const plain = strip(text) === text;
    const norm = (s) => (plain ? strip(s) : s).toLowerCase();
    const hay = ` ${norm(text).replace(/[^\p{L}\d]+/gu, ' ')} `;
    let best = null;
    for (const c of courses) {
        const words = norm(c.name).replace(/[^\p{L}\d]+/gu, ' ').trim().split(' ');
        const tries = [];
        if (String(c.code || '').length >= 5) tries.push([norm(c.code), 100]);
        // Tên một chữ như "Toán" vẫn nhận; tên dài thì phải khớp ít nhất hai chữ đầu.
        for (let n = words.length; n >= Math.min(2, words.length); n -= 1) tries.push([words.slice(0, n).join(' '), n * 10]);
        const first = words.filter((w) => !['và', 'va', 'của', 'cua'].includes(w)).map((w) => w[0]).join('');
        for (let n = first.length; n >= 3; n -= 1) tries.push([first.slice(0, n), 20 + n, true]);
        for (const [key, score, upper] of tries) {
            const hit = upper ? new RegExp(`(?<![\\p{L}\\d])${strip(key).toUpperCase()}(?![\\p{L}\\d])`, 'u').test(strip(text)) : hay.includes(` ${key} `);
            if (hit && (!best || score > best.score)) best = { course: c, score };
        }
    }
    return best?.course || null;
}

function tidy(text) {
    let s = ` ${text} `.replace(/\s+/g, ' ');
    // Chữ nối trơ ra sau khi cắt ngày giờ.
    const tail = /\s(?:vào|lúc|trước|hạn|hạn chót|hạn nộp|deadline|ngày|từ|đến|tới|ở|tại|trong|và|là|cho|sang|vao|luc|truoc|han|ngay|tu|den|toi|cho|sang|:|-|,|\(\s*\))+\s*$/iu;
    while (tail.test(s)) s = s.replace(tail, ' ');
    s = s.replace(/\(\s*\)/g, ' ').replace(/\s+([,.;:)])/g, '$1').replace(/^[\s,.;:–-]+|[\s,;:–-]+$/g, '').replace(/\s+/g, ' ').trim().replace(/[.,]$/, '');
    return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Trả về một mục để người dùng soát trước khi lưu. `dated` cho biết trong câu có ngày hay không. */
export function parseQuick(input, { now = new Date(), courses = [] } = {}) {
    const text = String(input).normalize('NFC').replace(/\s+/g, ' ').trim().replace(/^[-•*+]\s*/, '').slice(0, 500);
    const rx = finder(text);
    let rest = text;
    const cut = (part) => { rest = rest.replace(part, ' '); };

    let repeat = '';
    let m = text.match(rx(`(?:vào\\s+)?${EVERY}\\s+tuần(?=\\s+(?:vào\\s+)?(?:thứ|chủ|t[2-7]))|${EVERY}\\s+(?:tuần|ngày|tháng)|${EVERY}(?=\\s+(?:sáng\\s+|chiều\\s+|tối\\s+)?(?:thứ|chủ|t[2-7]|cn))`));
    if (m) {
        const unit = strip(m[0].toLowerCase());
        repeat = /ngay$/.test(unit) ? 'day' : /thang$/.test(unit) ? 'month' : 'week';
        cut(m[0]);
    }
    const found = findDate(rest, rx, now);
    if (found) cut(found.cut);
    const clock = findTime(rest, rx, found?.part);
    if (clock) cut(clock.cut);
    const part = found?.part && same(found.part, Object.keys(PART));
    const time = clock?.time || (part ? PART[part].map(pad).join(':') : '');
    let date = found ? localIso(found.d) : '';
    // "thứ 6 lúc 8h" nói vào chiều thứ 6 là tuần sau.
    if (found?.loose && date === localIso(now) && time && time <= `${pad(now.getHours())}:${pad(now.getMinutes())}`) date = localIso(addDays(found.d, 7));

    const course = findCourse(text, courses);
    const isExam = rx('(?:lịch\\s+)?thi(?!\\s+(?:đua|đấu|công|hành|tuyển))|kiểm tra (?:giữa|cuối) (?:kỳ|kì)').test(text) && !rx('nộp|đăng ký|ôn|học thi|lệ phí|cuộc thi|hội thi').test(text);
    const money = text.match(MONEY);
    const amount = money ? parseMoney(money[1]) : 0;
    const due = rx('nộp|đóng|hạn|trước|trả|nhắc|nhớ').test(text);
    const base = { source: text, date, time, endTime: clock?.endTime || '', repeat, course: course?.name || '', code: course?.code || '', dated: Boolean(found) };

    if (amount >= 500 && !isExam && !(due && (!found || date >= localIso(now)))) {
        const income = rx('nhận|được cho|lương|học bổng|bố mẹ gửi|mẹ gửi|ba gửi|thu').test(text);
        cut(money[0]);
        const note = tidy(rest);
        return { ...base, kind: 'money', date: date && date <= localIso(now) ? date : localIso(now), amount, income, cat: income ? '' : CAT_WORDS.find(([, words]) => rx(words).test(text))?.[0] || 'other', title: note };
    }
    if (isExam) {
        const room = rest.match(/(?:phòng\s+|phong\s+|ở\s+|tại\s+)?(?<![\p{L}\d])([A-Z]{1,3}\d{0,2}[-.]?\d{2,3})(?![\p{L}\d])/u);
        if (room && room[1] !== base.code) cut(room[0]);
        const drop = new RegExp(rx('(?:lịch\\s+)?thi|kiểm tra|môn|học phần|(?:giữa|cuối|kết thúc)\\s+(?:kỳ|kì|học phần|môn)').source, 'giu');
        const name = tidy(rest.replace(drop, ' '));
        return { ...base, kind: 'exam', title: course?.name || name, room: room && room[1] !== base.code ? room[1] : '', midterm: rx('giữa\\s+(?:kỳ|kì)').test(text) };
    }
    return { ...base, kind: 'task', category: categoryOf(text), title: tidy(rest).slice(0, 120) || tidy(text).slice(0, 120) };
}

/** Tin nhắn nhiều dòng của lớp: mỗi dòng có ngày là một việc. Chỉ một dòng có ngày thì cả tin là một việc, phần còn lại thành ghi chú. */
export function parseMany(input, options = {}) {
    const lines = String(input).split(/\n+|;\s+/).map((s) => s.trim()).filter(Boolean).slice(0, 60);
    if (!lines.length) return [];
    if (lines.length === 1) return [parseQuick(lines[0], options)];
    const parsed = lines.map((l) => parseQuick(l, options));
    const hits = parsed.filter((p) => p.dated || p.kind === 'money');
    if (hits.length > 1) return hits.slice(0, 12);
    const main = hits[0] || parsed[0];
    // Dòng chỉ có mỗi ngày giờ thì lấy tên việc ở dòng đầu.
    const lone = main.title.length < 6 || /^(hạn|deadline|thời gian|ngày|lúc)/i.test(main.title);
    const from = lone && parsed[0] !== main ? parsed[0] : main;
    const course = main.course ? main : parsed.find((p) => p.course) || main;
    return [{ ...main, kind: main.kind === 'money' ? 'money' : from.kind === 'exam' ? 'exam' : main.kind, title: from.title, category: from.category || main.category, course: course.course, code: course.code, detail: lines.join('\n').slice(0, 1000) }];
}

export const isPast = (iso, now = new Date()) => Boolean(iso) && fromIso(iso) < addDays(now, 0);
