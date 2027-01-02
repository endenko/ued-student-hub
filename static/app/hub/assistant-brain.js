/**
 * Hiểu câu hỏi về điểm, lịch, lịch thi và chuyên cần của chính sinh viên, trả lời từ dữ liệu trong máy.
 * Không gọi mạng, không đụng DOM. Trả null khi câu hỏi thuộc về quy định chung, để phần FAQ trả lời.
 * Mọi con số đi qua calc-engine và grade-insights nên luôn khớp với trang Bảng điểm.
 */
import {
    bandsForRule, calculateAcademicStats, courseKey, currentWeekNumber, formatVnNumber as f, graduationRank, letterFromScore10, toMinutes, vnDayFromDate, weekdayLabel,
} from '../calc-engine.js';
import { examTargets } from './exam-target.js';
import { combineParts, improveOptions, markOf, officialList, optionsOf, planForTarget, scholarship, whatIf } from './grade-insights.js';
import { buildAgenda, classesOn as classesOfDay } from './agenda.js';
import { attendanceOf, currentLogs } from './attendance.js';
import { fold } from './knowledge.js';
import { monthSum, vnd } from './money.js';
import { isDue } from './srs.js';
import { decodeUedRoom } from '../ued-campus.js';
import { CUM_WARN, owedCourses, yearStanding } from './risk-engine.js';

const SLANG = [
    [/\b(ko|k|kh|hok|hong|hem|khum)\b/g, 'khong'], [/\b(dc|duoc k)\b/g, 'duoc'], [/\b(bn|bnhieu|bnh|baonhieu)\b/g, 'bao nhieu'], [/\bntn\b/g, 'nhu the nao'],
    [/\b(mk|mik|mik)\b/g, 'minh'], [/\bj\b/g, 'gi'], [/\btkb\b/g, 'thoi khoa bieu lich hoc'], [/\bki\b/g, 'ky'], [/\bhk\s?([123])\b/g, 'hoc ky $1'], [/\bhk\b/g, 'hoc ky'],
    [/\b(tc|tin)\b(?! hoc)/g, 'tin chi'], [/\bqt\b/g, 'qua trinh'], [/\bgk\b/g, 'giua ky'], [/\bck\b/g, 'cuoi ky'], [/\bcc\b/g, 'chuyen can'], [/\bqua mon\b/g, 'dat mon'],
    [/\b(tach|truot|tot mon)\b/g, 'rot'], [/\bvs\b/g, 'va'], [/\bh\b/g, 'gio'], [/\b(cn)\b/g, 'chu nhat'],
];
const ROMAN = { i: '1', ii: '2', iii: '3', iv: '4' };
const plain = (s) => fold(s).replace(/[^a-z0-9+.,%/ -]+/g, ' ').replace(/\s+/g, ' ').trim();
const words = (s) => plain(s).replace(/[^a-z0-9+]+/g, ' ').trim().split(' ').filter(Boolean).map((w) => ROMAN[w] || w);
// Từ quá thường gặp: một mình nó không đủ để biết là môn nào.
const COMMON = new Set(('hoc ky tin chi diem trinh so giao duc the phong tap nghiem nang ly luan thi luong co ban tich truc truong mon nhap toan nganh day phap phuong va cua cho trong bai lam den duoc dat thuc hanh ung dung he '
    + 'tinh dai so tuyen xet bao thong viet nam anh tieng kinh te chinh tri dai cuong con lich su chu quan ket cuoi giua qua muc dich do an cap lop tuan tiet ngay gio').split(' '));
const num = (s) => Number(String(s).replace(',', '.'));
const signed = (v) => `${v < 0 ? 'giảm' : 'tăng'} ${f(Math.abs(v))}`;
const vn = (iso) => String(iso || '').slice(0, 10).split('-').reverse().join('/');
const nameOf = (c) => c.courseName || c.courseCode || 'Môn chưa có tên';
const go = (label, route, params = {}) => ({ type: 'route', label, route, params });
const ask = (label, q = label) => ({ type: 'ask', label, q });

/** Chuẩn hóa một câu: bỏ dấu, viết đầy đủ chữ tắt, giữ lại bản có dấu để phân biệt "thì" với "thi". */
export function parse(text) {
    const raw = String(text || '').normalize('NFC');
    let s = plain(raw);
    SLANG.forEach(([re, to]) => { s = s.replace(re, to); });
    const rawWords = raw.toLowerCase().split(/[^\p{L}\p{N}+]+/u).filter(Boolean);
    return { raw, s, accented: rawWords.some((w) => fold(w) !== w), rawWords: new Set(rawWords) };
}
// Người gõ có dấu thì phải đúng từ đó ("khá" chứ không phải "khả"); gõ không dấu thì chấp nhận dạng gộp.
const says = (q, word) => (q.accented && fold(word) !== word ? q.rawWords.has(word) : new RegExp(`\\b${fold(word)}\\b`).test(q.s));
const isMine = (q) => ['em', 'mình', 'tôi', 'tui', 'tớ'].some((w) => says({ ...q, s: q.s.replace(/\btoi (da|thieu|nay|mai)\b/g, '') }, w));
const saysExam = (q) => (q.accented ? q.rawWords.has('thi') || q.rawWords.has('kiểm') : /\bthi\b/.test(q.s));

/** Điểm chữ người hỏi nhắc tới. Chữ thường chỉ tính khi đứng sau một từ như "được", "điểm", tránh nhầm "a" là "ạ". */
export function letterIn(text) {
    const up = /(?:^|[\s,(:])([ABCDF]\+?)(?=$|[\s,.?!):])/.exec(text);
    if (up) return up[1];
    const low = /(?:được|đc|dc|đạt|điểm|con|duoc|dat|diem|toàn|toan|hết|lên)\s+([abcdf]\+?)(?=$|[\s,.?!)])/i.exec(text) || /(?:^|\s)([abcd]\+)(?=$|[\s,.?!)])/i.exec(text);
    return low ? low[1].toUpperCase() : null;
}

function allCourses(d) {
    const map = new Map();
    [...d.courses, ...d.timetables, ...d.exams].forEach((c) => {
        const name = words(c.courseName || '').join(' ');
        if (!name && !c.courseCode) return;
        const k = name || courseKey(c);
        if (!map.has(k)) map.set(k, { key: k, name: nameOf(c), code: String(c.courseCode || '').toLowerCase(), words: name.split(' ') });
    });
    return [...map.values()];
}

/** Các môn khớp nhất với câu hỏi: mã học phần, tên đầy đủ, cụm từ riêng hoặc chữ viết tắt (xstk, ctdl). */
export function findCourses(q, list) {
    const asked = words(q.s);
    const line = ` ${asked.join(' ')} `;
    const owners = (w) => list.filter((c) => c.words.includes(w)).length;
    const scored = list.map((c) => {
        if (c.code && c.code.length >= 5 && line.includes(` ${c.code} `)) return { c, score: 1000 };
        if (c.words.length > 1 && line.includes(` ${c.words.join(' ')} `)) return { c, score: 500 + c.words.length };
        const initials = c.words.filter((w) => w !== 'va').map((w) => w[0]).join('');
        if (asked.some((w) => w.length >= 3 && !COMMON.has(w) && initials.startsWith(w))) return { c, score: 300 };
        let best = 0;
        for (let i = 0; i < c.words.length; i += 1) {
            for (let j = c.words.length; j > i; j -= 1) {
                const part = c.words.slice(i, j);
                if (!line.includes(` ${part.join(' ')} `)) continue;
                const rare = part.some((w) => !COMMON.has(w) && w.length >= 3 && (part.length > 1 || (w.length >= 4 && owners(w) === 1)));
                const phrase = part.length >= 2 && /(tieng anh|kinh te|chinh tri|the chat|tieng viet|thuc tap|lich su|toan cao)/.test(part.join(' '));
                if (rare || phrase) best = Math.max(best, part.length * 10 + part.join('').length / 100 + (i === 0 ? 0.5 : 0));
                break;
            }
        }
        return { c, score: best };
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
    if (!scored.length) return [];
    const top = scored[0].score;
    return scored.filter((x) => Math.floor(x.score) === Math.floor(top)).map((x) => x.c);
}

/** Đọc "quá trình 8, giữa kỳ 7,5, cuối kỳ 6" và tỉ lệ nếu có. */
export function partsIn(q) {
    const weights = [...q.s.matchAll(/(\d{1,3})\s*%/g)].map((m) => Number(m[1]));
    const triple = /\b(\d{2})\s*[-/]\s*(\d{2})(?:\s*[-/]\s*(\d{2}))?\b/.exec(q.s);
    const s = q.s.replace(/\(?\d{1,3}\s*%\)?/g, ' ').replace(triple?.[0] || '\u0000', ' ');
    const grab = (names) => { const m = new RegExp(`(?:${names})[^0-9,.]{0,14}(\\d+(?:[.,]\\d+)?)`).exec(s); return m ? num(m[1]) : null; };
    const process = grab('qua trinh|chuyen can|thuong xuyen');
    const mid = grab('giua ky');
    const asking = /\bthi\b[^0-9]*\b(can|phai|bao nhieu|may|de)\b/.test(s);
    const final = grab('cuoi ky|ket thuc') ?? (asking ? null : grab('\\bthi'));
    const w = triple ? [triple[1], triple[2], triple[3]].filter(Boolean).map(Number) : weights;
    return { process, mid, final, weights: w.length >= 2 ? w : null };
}

function dayIn(q, now) {
    const at = (n) => { const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
    if (/\bhom qua\b/.test(q.s)) return at(-1);
    if (/\b(hom nay|toi nay|sang nay|chieu nay|bua nay)\b/.test(q.s)) return at(0);
    if (/\b(ngay kia|ngay mot|mot)\b/.test(q.s) && says(q, /mốt/.test(q.raw.toLowerCase()) ? 'mốt' : 'kia')) return at(2);
    if (/\b(ngay mai|sang mai|chieu mai|toi mai|mai)\b/.test(q.s)) return at(1);
    // "ngày 5/1", "ngày 5 tháng 1", "hôm 5-1-2027". Không ghi năm thì lấy ngày gần hôm nay nhất.
    const dm = /\b(?:ngay|hom|mung|mong) (\d{1,2})(?: ?[/-] ?| thang )(\d{1,2})(?:(?: ?[/-] ?| nam )(20\d\d))?\b/.exec(q.s);
    if (dm) {
        const make = (y) => new Date(y, Number(dm[2]) - 1, Number(dm[1]), 12);
        const y = now.getFullYear();
        const best = dm[3] ? make(Number(dm[3])) : [y - 1, y, y + 1].map(make).sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0];
        return best.getDate() === Number(dm[1]) && best.getMonth() === Number(dm[2]) - 1 ? best : null;
    }
    const m = /\bthu (2|3|4|5|6|7|hai|ba|tu|nam|sau|bay)\b/.exec(q.s);
    const day = /\bchu nhat\b/.test(q.s) ? 8 : m ? ({ hai: 2, ba: 3, tu: 4, nam: 5, sau: 6, bay: 7 }[m[1]] || Number(m[1])) : null;
    if (!day) return null;
    const diff = (day - vnDayFromDate(now) + 7) % 7;
    return at(diff + (/\b(tuan sau|tuan toi)\b/.test(q.s) && vnDayFromDate(now) <= day ? 7 : 0));
}

const classesOn = (d, day) => classesOfDay(day, d.timetables, d.semester);
const classLine = (t) => `- ${t.startTime || ''} đến ${t.endTime || ''}: ${nameOf(t)}, phòng ${t.classroom || 'chưa có'}`;
const examTime = (e) => new Date(`${e.examDate}T${e.startTime || '23:59'}`);
const upcoming = (d) => d.exams.filter((e) => (e.status || 'upcoming') === 'upcoming' && examTime(e) >= d.now).sort((a, b) => examTime(a) - examTime(b));
const daysTo = (d, date) => { const a = new Date(d.now); a.setHours(0, 0, 0, 0); const b = new Date(date); b.setHours(0, 0, 0, 0); return Math.round((b - a) / 86400000); };
const inDays = (n) => (n <= 0 ? 'hôm nay' : n === 1 ? 'ngày mai' : `còn ${n} ngày`);
const examLine = (d, e) => `- ${nameOf(e)}: ${vn(e.examDate)} (${inDays(daysTo(d, examTime(e)))}), ${e.startTime || 'chưa rõ giờ'}, phòng ${e.classroom || 'chưa có'}`;
const sameCourse = (c, key) => words(c.courseName || '').join(' ') === key || courseKey(c) === key;
const recordsOf = (d, course) => d.courses.filter((c) => sameCourse(c, course.key));
const openRecord = (d, course) => recordsOf(d, course).find((c) => !markOf(c, d.rule).letter);
const NO_GRADES = { text: 'Máy chưa có bảng điểm của bạn. Bạn dán điểm từ QLHT hoặc chụp ảnh bảng điểm rồi hỏi lại nhé.', actions: [go('Nhập bảng điểm', 'grades', { add: 'import' })] };

function targetText(rows, wanted, missing, exam) {
    const must = missing.length ? `trung bình ở ${missing.join(', ').toLowerCase()} và bài thi` : 'điểm thi';
    if (wanted) {
        const row = rows.find((r) => r.letter === wanted);
        if (!row) return `Khóa của bạn không dùng mức ${wanted}.`;
        if (!row.ok) { const top = rows.find((r) => r.ok); return `Không kịp được ${wanted} nữa, kể cả thi 10 điểm. Cao nhất còn có thể là ${top?.letter || 'F'}.`; }
        return `Để được ${wanted}, ${must} cần từ ${f(row.exam, 1)} trở lên, với tỉ lệ thi ${exam}%.`;
    }
    const pass = rows[rows.length - 1];
    return `Để qua môn (${pass.letter}) thì ${pass.exam === 0 ? 'điểm đang có đã đủ, bạn chỉ cần dự thi' : `${must} cần từ ${pass.ok ? f(pass.exam, 1) : 'hơn 10'}`}.\n${rows.filter((r) => r.ok && r !== pass).slice(-6).reverse().map((r) => `- ${r.letter}: từ ${f(r.exam, 1)}`).join('\n')}`;
}

const HANDLERS = {
    convert(q, d) {
        const nums = [...q.s.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => num(m[0]));
        const letter = letterIn(q.raw);
        const bands = bandsForRule(d.rule);
        const range = (l) => { const i = bands.findIndex(([x]) => x === l); return i < 0 ? null : { min: bands[i][1] / 10, max: i ? (bands[i - 1][1] - 1) / 10 : 10, points: bands[i][2] / 10000 }; };
        if (nums.length === 1 && nums[0] <= 10 && !/(he 4|thang 4|cpa|gpa|tich luy|bang gi|loai gi|xep loai)/.test(q.s)) {
            const v = letterFromScore10(nums[0], d.rule);
            const i = bands.findIndex(([l]) => l === v.letter);
            const next = i > 0 ? bands[i - 1] : null;
            const wants = letter && letter !== v.letter && range(letter);
            return { text: `${f(nums[0], 1)} là ${v.letter}, tính ${f(v.points, 1)} trên hệ 4.${wants ? ` ${letter} cần từ ${f(wants.min, 1)}.` : next && v.points < 4 ? ` Thêm ${f(next[1] / 10 - Math.round(nums[0] * 10) / 10, 1)} điểm nữa là lên ${next[0]}.` : ''}`, actions: [ask('Xem cả bảng quy đổi', 'Thang điểm chữ quy đổi thế nào?')] };
        }
        if (nums.length === 1 && nums[0] <= 4 && /(loai|bang|hang)/.test(q.s)) return { text: `${f(nums[0])} trên thang 4 là loại ${graduationRank(nums[0]).toLowerCase()}.`, actions: [ask('Xếp hạng tốt nghiệp và hạ bậc ra sao?')] };
        if (letter && !nums.length) {
            const r = range(letter);
            if (!r) return { text: `Khóa của bạn không dùng mức ${letter}. Các mức đang dùng là ${bands.map(([l]) => l).join(', ')}.`, actions: [] };
            return { text: `${letter} là từ ${f(r.min, 1)} đến ${f(r.max, 1)} điểm, tính ${f(r.points, 1)} trên hệ 4.`, actions: [ask('Xem cả bảng quy đổi', 'Thang điểm chữ quy đổi thế nào?')] };
        }
        return null;
    },

    parts(q, d, ctx) {
        const p = q.parts;
        const course = q.course || (ctx.wait || q.follow ? ctx.course : null);
        const rec = course && openRecord(d, course);
        const defaults = d.rule === 'qd1473' ? [20, 30, 50] : [20, 30, 50];
        const saved = rec?.gradeParts?.length === 2 ? [Number(rec.gradeParts[0].weight), Number(rec.gradeParts[1].weight), Number(rec.examWeight ?? 50)] : null;
        let w = p.weights || saved || defaults;
        if (w.length === 2) w = p.process !== null && p.mid !== null ? [w[0], w[1], 100 - w[0] - w[1]] : [w[0], 0, 100 - w[0]];
        const list = [{ name: 'Quá trình', weight: w[0], score: p.process }, { name: 'Giữa kỳ', weight: w[1], score: p.mid }].filter((x) => x.weight > 0);
        const by = `Tỉ lệ đang tính là ${w.filter(Boolean).join('/')}${p.weights ? '' : saved ? ', theo môn đã lưu' : ', đề cương môn khác thì bạn gõ thêm, ví dụ 30/20/50'}.`;
        const name = course ? `${course.name}: ` : '';
        if (p.final !== null) {
            const r = combineParts([...list, { weight: w[2], score: p.final }], d.rule);
            if (r.score10 === undefined) return { text: r.error || 'Còn thiếu một điểm thành phần. Bạn gõ đủ quá trình, giữa kỳ và điểm thi nhé.', actions: [] };
            return { text: `${name}điểm học phần là ${f(r.score10, 1)}, tức ${r.letter}, tính ${f(r.points, 1)} trên hệ 4.\n${by}`, actions: course ? [ask(`Nếu được ${r.letter} thì CPA bao nhiêu?`, `Nếu ${course.name} được ${r.letter} thì CPA bao nhiêu?`)] : [], ctx: { intent: 'whatif', course } };
        }
        const r = examTargets(list, w[2], d.rule);
        if (r.error) return { text: r.error, actions: [] };
        const wanted = letterIn(q.raw) || (ctx.wait && !/dat mon/.test(q.s) ? ctx.letter : null);
        return { text: `${name}${targetText(r.rows, wanted, r.missing, w[2])}\n${by}`, actions: [go('Lưu và theo dõi từng môn', 'targets')], ctx: { intent: 'need', course, letter: wanted, parts: p } };
    },

    need(q, d, ctx) {
        const letter = letterIn(q.raw) || (q.follow ? ctx.letter : null);
        const course = q.course;
        if (q.follow && ctx.parts && (!course || course.key === ctx.course?.key)) return HANDLERS.parts({ ...q, parts: ctx.parts, course: ctx.course }, d, ctx);
        const open = d.courses.filter((c) => !markOf(c, d.rule).letter && !c.passOnly);
        if (!course) {
            return { text: 'Bạn cho mình điểm đã có, ví dụ: "quá trình 8, giữa kỳ 7, muốn được B+ thì thi bao nhiêu". Mình tính ngay.', actions: [...open.slice(0, 4).map((c) => ask(nameOf(c), `${nameOf(c)} cần thi bao nhiêu điểm${letter ? ` để được ${letter}` : ''}?`)), go('Mở trang điểm thi', 'targets')], ctx: { intent: 'need', letter, wait: true } };
        }
        const rec = openRecord(d, course);
        if (!rec) {
            const done = officialList(d.courses, d.options).find((o) => sameCourse(o.course, course.key) && o.letter);
            if (done) return HANDLERS.grade(q, d, ctx);
        }
        const parts = rec?.gradeParts || [];
        if (!parts.some((p) => p.score !== null && p.score !== undefined && p.score !== '')) {
            return { text: `${course.name}: mình chưa có điểm quá trình và giữa kỳ của môn này. Bạn gõ tiếp, ví dụ "quá trình 8 giữa kỳ 7".`, actions: [go('Nhập ở trang điểm thi', 'targets')], ctx: { intent: 'need', course, letter, wait: true } };
        }
        const w = Number(rec.examWeight ?? 50);
        const r = examTargets(parts, w, d.rule);
        if (r.error) return { text: `${course.name}: ${r.error}`, actions: [go('Sửa tỉ lệ', 'targets')] };
        return { text: `${course.name}: ${targetText(r.rows, letter, r.missing, w)}`, actions: [go('Mở trang điểm thi', 'targets')], ctx: { intent: 'need', course, letter } };
    },

    whatif(q, d, ctx) {
        if (!d.courses.length) return NO_GRADES;
        const marks = [];
        const list = allCourses({ ...d, timetables: [], exams: [] });
        const letterOf = (text) => {
            const l = letterIn(text);
            if (l) return l;
            const n = /(\d+(?:[.,]\d+)?)\s*(?:diem)?/.exec(parse(text).s.replace(/\b(1|2|3|4)\b(?= )/, (m) => (list.some((c) => c.words.includes(m)) ? ' ' : m)));
            if (n && num(n[1]) <= 10) return letterFromScore10(num(n[1]), d.rule).letter;
            return /\b(rot|khong dat)\b/.test(parse(text).s) ? 'F' : null;
        };
        const studying = d.courses.filter((c) => !markOf(c, d.rule).letter && !c.passOnly);
        if (/\b(toan|het|deu|tat ca|cac mon)\b/.test(q.s) && /\b(ky nay|dang hoc|tat ca|cac mon|toan|deu)\b/.test(q.s) && !q.course) {
            const l = letterOf(q.raw);
            if (l) studying.forEach((c) => marks.push({ course: c, letter: l }));
        } else {
            q.raw.split(/[,;]|\s+(?:và|va|còn|vs)\s+/i).forEach((part) => {
                const c = findCourses(parse(part), list);
                const l = letterOf(part);
                if (c.length === 1 && l) marks.push({ course: recordsOf(d, c[0])[0], letter: l });
            });
            if (!marks.length) {
                const course = q.course || (q.follow || !q.many.length ? ctx.course : null);
                const l = letterOf(q.raw);
                if (course && l && recordsOf(d, course).length) marks.push({ course: recordsOf(d, course)[0], letter: l });
                else if (course && recordsOf(d, course).length) return { text: `Bạn muốn thử ${course.name} được điểm nào?`, actions: ['A', 'B+', 'B', 'C'].map((x) => ask(x, `Nếu ${course.name} được ${x} thì CPA bao nhiêu?`)), ctx: { intent: 'whatif', course } };
            }
        }
        if (!marks.length) return null;
        const r = whatIf(d.courses, marks, d.options);
        const head = marks.length > 3 ? `Nếu cả ${marks.length} môn đang học đều được ${marks[0].letter}` : `Nếu ${marks.map((m) => `${nameOf(m.course)} ${m.letter === 'F' ? 'bị' : 'được'} ${m.letter}`).join(', ')}`;
        const lost = r.after.downgraded && !r.base.downgraded && r.after.cpa >= 3.2;
        return {
            text: `${head} thì CPA là ${f(r.after.cpa)}${r.base.cpa === null ? '' : r.after.cpa === r.base.cpa ? ', không đổi so với hiện tại' : `, ${signed(r.after.cpa - r.base.cpa)} so với ${f(r.base.cpa)} hiện tại`}. Xếp loại ${r.after.classification.toLowerCase()}.${marks.some((m) => m.letter === 'F') ? ' Ứng dụng không đưa môn F vào CPA, nhưng bạn sẽ nợ tín chỉ và GPA học kỳ bị kéo xuống.' : ''}${r.retakes ? ' Môn đã có điểm được tính như học lại.' : ''}${lost ? ' Lưu ý tín chỉ học lại sẽ vượt 5% chương trình nên hạng bằng bị hạ một mức.' : ''}`,
            actions: [go('Thử nhiều môn cùng lúc', 'simulator', { tab: 'single' })], ctx: { intent: 'whatif', course: marks.length === 1 ? allCourses(d).find((c) => sameCourse(marks[0].course, c.key)) : null },
        };
    },

    goal(q, d) {
        if (d.stats.cpa === null) return NO_GRADES;
        const n = [...q.s.matchAll(/\b([1-4](?:[.,]\d{1,2})?)\b/g)].map((m) => num(m[1])).find((v) => v >= 2 && v <= 4);
        const target = says(q, 'xuất') ? 3.6 : says(q, 'giỏi') ? 3.2 : says(q, 'khá') ? 2.5 : n;
        if (!target) return null;
        const rank = graduationRank(target);
        const p = planForTarget(d.courses, d.options, target);
        const lines = [];
        const label = [2.5, 3.2, 3.6].includes(target) ? `loại ${rank.toLowerCase()} (từ ${f(target, 1)})` : f(target);
        if (p.reached) lines.push(`CPA của bạn đang là ${f(p.base.cpa)}, đã trên mức ${label}.${p.all && !p.all.alreadyReached ? ` Giữ trung bình từ ${f(p.all.required)} ở ${p.remaining} tín chỉ còn lại là không bị tụt.` : ''}`);
        else if (p.all?.feasible) lines.push(`Được. CPA đang là ${f(p.base.cpa)}. Để tới ${label}, bạn cần trung bình ${f(p.all.required)} ở ${p.remaining} tín chỉ còn lại, tức các môn khoảng ${p.all.equivalentLetter}.`);
        else lines.push(`Chỉ học các môn còn lại thì không tới được ${label}: dù ${p.remaining} tín chỉ đều 4,0 cũng chỉ lên ${f(p.best)}.`);
        if (!p.reached && p.improve.picks.length) lines.push(`${p.improve.reached ? 'Đường ngắn hơn: học lại' : 'Học lại'} ${p.improve.picks.slice(0, 4).map((o) => nameOf(o.course)).join(', ')} và đạt A thì ${p.improve.reached ? 'đủ lên' : 'mới lên'} ${f(p.improve.cpa)}${p.improve.reached ? '' : p.all?.feasible ? ', chưa đủ nhưng giúp các môn còn lại nhẹ hơn' : ', vẫn chưa tới, nên cần làm cả hai'}.`);
        if (target >= 3.2) lines.push(p.overLimit ? `Bạn đã học lại ${p.base.retakeCreditsSecond} tín chỉ, quá 5% chương trình, nên hạng này sẽ bị hạ một mức.` : `Chỉ nên học lại thêm tối đa ${p.retakeLeft} tín chỉ, quá 5% chương trình thì bị hạ một mức bằng.`);
        return { text: lines.join('\n'), actions: [go('Xem chi tiết và đổi mục tiêu', 'simulator', { target }), ask('Em nên học lại môn nào?')], ctx: { intent: 'goal' } };
    },

    improve(q, d) {
        if (d.stats.cpa === null) return NO_GRADES;
        const { base, list } = improveOptions(d.courses, d.options);
        if (q.course) {
            const o = list.find((x) => sameCourse(x.course, q.course.key));
            if (!o) return recordsOf(d, q.course).some((c) => markOf(c, d.rule).letter) ? { text: `${q.course.name} đã ở mức cao nhất hoặc khóa của bạn không được học cải thiện môn này.`, actions: [], ctx: { intent: 'improve' } } : { text: `${q.course.name} chưa có điểm nên chưa tính được học lại.`, actions: [] };
            return { text: `${q.course.name} đang là ${o.letter}. Học lại và được A thì CPA từ ${f(base.cpa)} lên ${f(o.cpaAfter)}.${o.debt ? ' Môn này chưa đạt nên bắt buộc học lại hoặc học môn thay thế.' : ' Môn đã đạt thì giữ điểm cao nhất, học lại không sợ thấp đi.'}`, actions: [go('So sánh các môn', 'simulator', { tab: 'improvement' })], ctx: { intent: 'improve', course: q.course } };
        }
        if (!list.length) return { text: 'Bạn không có môn nào cần học lại để tăng điểm.', actions: [] };
        const debt = list.filter((o) => o.debt);
        const rest = list.filter((o) => !o.debt).slice(0, 4);
        return { text: `${debt.length ? `Trước hết là môn chưa đạt: ${debt.map((o) => nameOf(o.course)).join(', ')}.\n` : ''}${rest.length ? `Nếu học lại và được A, các môn lợi nhất là:\n${rest.map((o) => `- ${nameOf(o.course)} (${o.letter}, ${o.course.credits} tín chỉ): CPA lên ${f(o.cpaAfter)}`).join('\n')}` : ''}`, actions: [go('Chọn môn và xem tổng', 'simulator', { tab: 'improvement' }), ask('Học lại thì tính điểm nào?')], ctx: { intent: 'improve' } };
    },

    debts(q, d) {
        if (!d.courses.length) return NO_GRADES;
        // Cùng cách tính với trang Cảnh báo: gồm môn điều kiện chưa đạt, bỏ môn từng đạt rồi học cải thiện bị F.
        const list = owedCourses(d.courses, d.rule).map((o) => ({ ...o, course: o.list[0] }));
        if (!list.length) return { text: 'Bạn không nợ môn nào trong bảng điểm trên máy.', actions: [go('Mở bảng điểm', 'grades')] };
        return { text: `Bạn còn ${list.length} môn chưa đạt, ${list.reduce((a, o) => a + Number(o.course.credits), 0)} tín chỉ:\n${list.map((o) => `- ${nameOf(o.course)} (${o.course.credits} tín chỉ)${o.studying ? ', đang học lại' : ''}`).join('\n')}`, actions: [go('Xếp môn học lại', 'planner'), ask('Học lại thì tính điểm nào?')] };
    },

    events() {
        return { text: 'Các hoạt động đang nhận đăng ký nằm ở mục Hoạt động và sự kiện. Bạn đăng ký ở đó, tới nơi thì nhập mã điểm danh, hoạt động tự vào Hồ sơ năng lực và được tính khi chấm rèn luyện.', actions: [go('Xem hoạt động', 'events'), go('Mở hồ sơ năng lực', 'portfolio')] };
    },

    scholarship(q, d) {
        if (!d.courses.length) return NO_GRADES;
        const s = scholarship(d.stats);
        if (!s) return { text: 'Chưa có học kỳ chính nào có điểm để xem xét học bổng.', actions: [go('Mở bảng điểm', 'grades')] };
        const term = termName(s.semester);
        return { text: s.tier ? `GPA ${term} của bạn là ${f(s.semester.gpa)}, đạt mức ${s.tier.toLowerCase()} về học tập. Cần thêm rèn luyện loại ${s.conduct}.${s.failed ? ` Kỳ đó còn ${s.failed} tín chỉ chưa đạt, bạn hỏi Phòng Công tác sinh viên xem có ảnh hưởng không.` : ''} Danh sách thật do Trường xét theo quỹ và số suất.` : `GPA ${term} của bạn là ${f(s.semester.gpa)}, còn thiếu ${f(s.short)} để đạt mức khá 2,50 về học tập.`, source: 'Nghị định 84/2020/NĐ-CP, Điều 8', actions: [ask('Điều kiện học bổng khuyến khích học tập?'), go('Mở phiếu rèn luyện', 'conduct')] };
    },

    risk(q, d) {
        if (!d.courses.length) return NO_GRADES;
        const { stats } = d;
        const standing = yearStanding(stats.accumulatedCredits, d.rule);
        const cut = CUM_WARN[standing];
        const last = [...d.history.semesters].reverse().find((s) => s.isMain && !s.pending && s.registered > 0);
        const lines = [];
        lines.push(last?.warning ? `Học kỳ gần nhất của bạn thuộc diện cảnh báo: ${last.reasons.join('. ').toLowerCase()}.` : 'Theo điểm trên máy, bạn chưa thuộc diện cảnh báo học tập.');
        if (stats.cpa !== null) lines.push(`CPA ${f(stats.cpa)}, ngưỡng cảnh báo của năm thứ ${standing} là ${f(cut, 1)}, ${stats.cpa >= cut ? `còn cách ${f(stats.cpa - cut)}` : `đang thấp hơn ${f(cut - stats.cpa)}`}.`);
        if (d.safe) lines.push(`Kỳ này giữ trung bình từ ${f(d.safe.need)} là an toàn.`);
        const other = d.items.filter((i) => !i.id.startsWith('warning')).slice(0, 3);
        if (other.length) lines.push(`Việc khác cần để ý: ${other.map((i) => i.title.toLowerCase()).join('; ')}.`);
        return { text: lines.join('\n'), source: d.rule === 'qd1473' ? 'QĐ 1473, Điều 16' : 'QĐ 1586/QĐ-ĐHSP, Điều 10', actions: [go('Xem cảnh báo của mình', 'warnings'), ask('Khi nào bị cảnh báo học tập?')] };
    },

    attendance(q, d, ctx) {
        const logs = currentLogs(d.attendance, d.semester).filter((l) => (l.absences || []).length || l.totalPeriods);
        const info = (l, name) => { const { max, used } = attendanceOf(l); return `${name}: đã vắng ${used} tiết, ${used > max ? `vượt mức ${max} tiết` : `còn được vắng ${max - used} trong ${max} tiết`}`; };
        const note = 'Tính theo mức 20% số tiết. Đề cương từng môn có thể chặt hơn, bạn hỏi giảng viên cho chắc.';
        const actions = [go('Ghi buổi vắng', 'study', { tab: 'attendance' })];
        if (q.course) {
            const l = currentLogs(d.attendance, d.semester).find((x) => sameCourse(x, q.course.key)) || { credits: recordsOf(d, q.course)[0]?.credits };
            return { text: `${info(l, q.course.name)}.\n${note}`, actions, ctx: { intent: 'attendance', course: q.course } };
        }
        return { text: logs.length ? `${logs.map((l) => `- ${info(l, nameOf(l))}`).join('\n')}\n${note}` : `Bạn chưa ghi buổi vắng nào. Môn 3 tín chỉ (45 tiết) thì vắng tối đa 9 tiết.\n${note}`, actions, ctx: { intent: 'attendance' } };
    },

    exams(q, d) {
        const all = upcoming(d);
        const actions = [go('Mở lịch thi', 'exams')];
        if (q.course) {
            const mine = all.filter((e) => sameCourse(e, q.course.key));
            const past = d.exams.filter((e) => sameCourse(e, q.course.key) && !mine.includes(e)).pop();
            return { text: mine.length ? mine.map((e) => `${examLine(d, e).slice(2)}${e.sbd ? `, số báo danh ${e.sbd}` : ''}${e.examMethod ? `, hình thức ${e.examMethod.toLowerCase()}` : ''}.`).join('\n') : past ? `${q.course.name} đã thi ngày ${vn(past.examDate)}.` : `Máy chưa có lịch thi môn ${q.course.name}.`, actions, ctx: { intent: 'exams', course: q.course } };
        }
        const day = dayIn(q, d.now);
        const week = /\btuan (nay|sau|toi)\b/.exec(q.s);
        let list = all;
        let when = 'sắp tới';
        if (day && !week) { list = all.filter((e) => e.examDate === iso(day)); when = `${weekdayLabel(vnDayFromDate(day)).toLowerCase()} ${vn(iso(day))}`; }
        else if (week) { const left = 8 - vnDayFromDate(d.now); const from = week[1] === 'nay' ? 0 : left + 1; const to = week[1] === 'nay' ? left : left + 7; list = all.filter((e) => { const n = daysTo(d, examTime(e)); return n >= from && n <= to; }); when = week[1] === 'nay' ? 'tuần này' : 'tuần sau'; }
        if (!list.length) return { text: `Máy chưa có lịch thi nào ${when}.${all.length && when !== 'sắp tới' ? `\nGần nhất là:\n${examLine(d, all[0])}` : ''}`, actions: all.length ? actions : [go('Nhập lịch thi từ ảnh', 'ocr', { type: 'exam' }), ...actions], ctx: { intent: 'exams' } };
        return { text: `Lịch thi ${when}:\n${list.slice(0, 5).map((e) => examLine(d, e)).join('\n')}${list.length > 5 ? `\nCòn ${list.length - 5} môn nữa.` : ''}`, actions, ctx: { intent: 'exams' } };
    },

    timetable(q, d) {
        const actions = [go('Mở thời khóa biểu', 'timetable')];
        const mine = d.timetables.filter((t) => t.semesterId === d.semester?.semesterId);
        if (!mine.length) return { text: 'Máy chưa có thời khóa biểu của học kỳ này.', actions: [go('Nhập từ ảnh', 'ocr', { type: 'timetable' }), ...actions] };
        const ctx = { intent: 'timetable', course: q.course || null };
        if (q.course) {
            const list = mine.filter((t) => sameCourse(t, q.course.key)).sort((a, b) => a.weekday - b.weekday);
            return { text: list.length ? `${q.course.name} học:\n${list.map((t) => `- ${weekdayLabel(t.weekday)}, ${t.startTime || ''} đến ${t.endTime || ''}, phòng ${t.classroom || 'chưa có'}${t.lecturer ? `, ${t.lecturer}` : ''}`).join('\n')}` : `Thời khóa biểu kỳ này không có môn ${q.course.name}.`, actions, ctx };
        }
        if (/(tiep theo|sap hoc|tiet toi|buoi toi|mon toi|ke tiep)/.test(q.s)) {
            const nowMin = d.now.getHours() * 60 + d.now.getMinutes();
            for (let n = 0; n < 14; n += 1) {
                const day = new Date(d.now); day.setDate(day.getDate() + n);
                const next = classesOn(d, day).find((t) => n > 0 || (toMinutes(t.startTime) || 0) > nowMin);
                if (next) return { text: `Buổi học tới là ${nameOf(next)}, ${n === 0 ? 'hôm nay' : n === 1 ? 'ngày mai' : `${weekdayLabel(next.weekday).toLowerCase()} ${vn(iso(day))}`} lúc ${next.startTime}, phòng ${next.classroom || 'chưa có'}.`, actions, ctx };
            }
            return { text: 'Hai tuần tới bạn không có buổi học nào trên máy.', actions, ctx };
        }
        if (/\btuan (nay|sau|toi)\b/.test(q.s) && !/\b(thu|chu nhat|hom nay|mai)\b/.test(q.s)) {
            const shift = /tuan nay/.test(q.s) ? 0 : 7;
            const monday = new Date(d.now); monday.setDate(monday.getDate() - (vnDayFromDate(d.now) - 2) + shift);
            const rows = [];
            for (let n = 0; n < 7; n += 1) { const day = new Date(monday); day.setDate(day.getDate() + n); const l = classesOn(d, day); if (l.length) rows.push(`${weekdayLabel(vnDayFromDate(day))} ${vn(iso(day)).slice(0, 5)}\n${l.map(classLine).join('\n')}`); }
            return { text: rows.length ? rows.join('\n') : `Tuần ${shift ? 'sau' : 'này'} bạn không có lịch học trên máy.`, actions, ctx };
        }
        const day = dayIn(q, d.now) || new Date(d.now);
        const list = classesOn(d, day);
        const began = !d.semester?.weekStartDate || iso(day) >= d.semester.weekStartDate;
        const week = currentWeekNumber(d.semester?.weekStartDate, day);
        const name = `${weekdayLabel(vnDayFromDate(day))} ${vn(iso(day))}${began && week <= (Number(d.semester?.totalWeeks) || 52) ? ` (tuần ${week})` : ', ngoài học kỳ đang chọn,'}`;
        const exams = upcoming(d).filter((e) => e.examDate === iso(day));
        return { text: `${list.length ? `${name} bạn học:\n${list.map(classLine).join('\n')}` : `${name} bạn không có lịch học trên máy.`}${exams.length ? `\nHôm đó có thi:\n${exams.map((e) => examLine(d, e)).join('\n')}` : ''}`, actions, ctx };
    },

    semester(q, d) {
        if (!d.courses.length) return NO_GRADES;
        const list = d.stats.semesters;
        const m = /hoc ky (1|2|3|he)|ky (1|2|he|thu|xuan)/.exec(q.s);
        const y = /(20\d\d)/.exec(q.s);
        const type = m ? ({ thu: '1', xuan: '2', 3: 'he' }[m[1] || m[2]] || m[1] || m[2]) : null;
        const graded = list.filter((s) => s.gpa !== null);
        let s;
        if (/ky nay|hien tai/.test(q.s)) s = list.find((x) => x.semesterId === d.semester?.semesterId);
        else if (type) s = graded.filter((x) => String(x.semesterType) === type && (!y || String(x.academicYear).startsWith(y[1]))).pop();
        else s = graded.filter((x) => x.semesterId !== d.semester?.semesterId).pop();
        const table = graded.map((x) => `- ${termName(x)}: ${f(x.gpa)} (${x.credits} tín chỉ)`).join('\n');
        if (!s || s.gpa === null) return { text: `${s || /ky nay/.test(q.s) ? 'Học kỳ này chưa có điểm.' : 'Mình không thấy học kỳ đó trong bảng điểm.'}${graded.length ? `\nCác kỳ đã có điểm:\n${table}` : ''}`, actions: [go('Mở bảng điểm', 'grades')], ctx: { intent: 'semester' } };
        const prev = graded[graded.indexOf(s) - 1];
        return { text: `GPA ${termName(s)} của bạn là ${f(s.gpa)} trên ${s.credits} tín chỉ${s.failedCredits ? `, có ${s.failedCredits} tín chỉ chưa đạt` : ''}.${prev ? ` Kỳ trước đó là ${f(prev.gpa)}.` : ''}`, actions: [go('Mở bảng điểm', 'grades'), ask('CPA của em bao nhiêu?')], ctx: { intent: 'semester' } };
    },

    extreme(q, d) {
        const list = officialList(d.courses, d.options).filter((o) => o.points !== null);
        if (!list.length) return NO_GRADES;
        const low = /(thap|te|kem) nhat/.test(q.s);
        const score = (o) => o.points * 100 + (Number(o.course.score10) || 0);
        const top = [...list].sort((a, b) => (low ? score(a) - score(b) : score(b) - score(a))).slice(0, 3);
        return { text: `Điểm ${low ? 'thấp' : 'cao'} nhất của bạn:\n${top.map((o) => `- ${nameOf(o.course)}: ${o.letter}${o.course.score10 !== null && o.course.score10 !== undefined && o.course.score10 !== '' ? ` (${f(o.course.score10, 1)})` : ''}`).join('\n')}`, actions: low ? [ask('Em nên học lại môn nào?')] : [go('Mở bảng điểm', 'grades')] };
    },

    grade(q, d) {
        const o = officialList(d.courses, d.options).find((x) => sameCourse(x.course, q.course.key) && x.letter);
        const open = openRecord(d, q.course);
        const ctx = { intent: 'grade', course: q.course };
        if (!o) return { text: `${q.course.name} chưa có điểm trên máy${open ? ', đang ở danh sách môn đang học' : ''}.`, actions: open ? [ask('Cần thi bao nhiêu điểm?', `${q.course.name} cần thi bao nhiêu điểm?`)] : [go('Nhập điểm', 'grades', { add: 'course' })], ctx };
        const s = o.course.score10;
        return { text: `${q.course.name}: ${o.letter}${s !== null && s !== undefined && s !== '' ? `, ${f(s, 1)} điểm` : ''}, ${o.course.credits} tín chỉ.${o.letter === 'F' ? ' Môn này chưa đạt.' : ''}${o.attempts > 1 ? ` Bạn đã có ${o.attempts} lần học, đây là lần được tính.` : ''}${o.studying ? ' Bạn đang học lại môn này.' : ''}`, actions: o.points !== null && o.points < 4 ? [ask('Học lại thì tăng bao nhiêu?', `Học lại ${q.course.name} thì tăng bao nhiêu điểm?`), go('Mở bảng điểm', 'grades')] : [go('Mở bảng điểm', 'grades')], ctx };
    },

    cpa(q, d) {
        const { stats } = d;
        if (stats.cpa === null) {
            const snap = d.profile?.summarySnapshot;
            if (snap?.cpa_4 != null) return { text: `Theo ảnh tóm tắt bạn đã quét, CPA là ${f(snap.cpa_4)}, ${snap.accumulated_credits || 0} tín chỉ. Nhập điểm từng môn để mình tính được nhiều hơn.`, actions: [go('Nhập bảng điểm', 'grades', { add: 'import' })] };
            return NO_GRADES;
        }
        return { text: `CPA của bạn là ${f(stats.cpa)} trên thang 4, xếp loại ${stats.classification.toLowerCase()}, đã tích lũy ${stats.accumulatedCredits} tín chỉ.${stats.nextTier ? ` Còn ${f(stats.nextTier.target - stats.cpa)} nữa là lên ${graduationRank(stats.nextTier.target).toLowerCase()}.` : ''}`, actions: [go('Mở bảng điểm', 'grades'), ...(stats.nextTier ? [ask(`Muốn lên ${graduationRank(stats.nextTier.target).toLowerCase()} thì cần gì?`, `Em muốn ra trường loại ${graduationRank(stats.nextTier.target).toLowerCase()}`)] : [])], ctx: { intent: 'cpa' } };
    },

    credits(q, d) {
        const { stats, forecast } = d;
        if (!d.courses.length) return NO_GRADES;
        const now = d.courses.filter((c) => c.semesterId === d.semester?.semesterId);
        if (/\b(ky nay|hoc ky nay|dang hoc)\b/.test(q.s)) {
            return { text: now.length ? `Kỳ này bạn có ${now.length} môn, ${now.reduce((a, c) => a + (Number(c.credits) || 0), 0)} tín chỉ:\n${now.map((c) => `- ${nameOf(c)} (${c.credits} tín chỉ)`).join('\n')}` : 'Kỳ này chưa có môn nào trong bảng điểm trên máy.', actions: [go('Mở bảng điểm', 'grades')] };
        }
        return { text: `Bạn đã có ${stats.accumulatedCredits}/${stats.programCredits} tín chỉ, còn ${stats.remainingCredits}.${forecast.semestersLeft ? ` Theo tốc độ ${f(forecast.pace, 1)} tín chỉ mỗi kỳ thì xong vào ${forecast.label.toLowerCase()}.` : ''}`, actions: [go('Xem lộ trình tốt nghiệp', 'warnings'), ask('Điều kiện tốt nghiệp gồm những gì?')] };
    },

    todo(q, d) {
        const span = /\bhom nay\b/.test(q.s) ? 1 : /\bmai\b/.test(q.s) ? 2 : 7;
        const a = buildAgenda({ exams: d.exams, reminders: d.reminders, sem: d.semester, now: d.now, span });
        const items = a.days.flatMap((x) => x.items);
        const line = (x) => `- ${x.kind === 'exam' ? 'Thi ' : ''}${x.title || 'Việc chưa có tên'}: ${vn(x.date)}${x.time ? ` lúc ${x.time}` : ''} (${daysTo(d, `${x.date}T12:00`) < 0 ? 'quá hạn' : inDays(daysTo(d, `${x.date}T12:00`))})`;
        const lines = [];
        if (a.overdue.length) lines.push(`Đã quá hạn:\n${a.overdue.slice(-4).map(line).join('\n')}`);
        const when = span === 1 ? 'Hôm nay' : span === 2 ? 'Từ nay đến hết ngày mai' : '7 ngày tới';
        lines.push(items.length ? `${when} bạn có:\n${items.slice(0, 8).map(line).join('\n')}` : `${when} bạn không có việc đến hạn hay lịch thi trên máy.`);
        if (!items.length && a.later.length) lines.push(`Gần nhất là:\n${line(a.later[0])}`);
        return { text: lines.join('\n'), actions: [go('Mở nhắc nhở', 'reminders'), go('Mở lịch thi', 'exams')] };
    },

    review(q, d) {
        const today = iso(d.now);
        const plan = d.reminders.filter((r) => !r.isCompleted && r.category === 'review' && String(r.dueDate || '').startsWith(today));
        const cards = d.flashcards.filter((c) => isDue(c, today)).length;
        const next = upcoming(d)[0];
        const lines = [plan.length ? `Hôm nay bạn có ${plan.length} buổi ôn:\n${plan.map((r) => `- ${r.title}${r.dueDate.slice(11, 16) ? `, ${r.dueDate.slice(11, 16)}` : ''}${r.endTime ? ` đến ${r.endTime}` : ''}`).join('\n')}` : 'Hôm nay bạn chưa xếp buổi ôn nào.'];
        if (cards) lines.push(`Có ${cards} thẻ nhớ đến hạn ôn.`);
        if (next) lines.push(`Môn thi gần nhất:\n${examLine(d, next)}`);
        return { text: lines.join('\n'), actions: [...(cards ? [go('Ôn thẻ nhớ', 'study', { tab: 'flashcards' })] : []), go('Xếp lịch ôn', 'study', { tab: 'exam_prep' })] };
    },

    money(q, d) {
        const actions = [go('Mở sổ chi tiêu', 'money')];
        if (!d.expenses.length) return { text: 'Bạn chưa ghi khoản chi nào trên máy.', actions };
        const today = iso(d.now);
        const m = monthSum(d.expenses, today.slice(0, 7), d.budget, today);
        const left = !d.budget ? 'Đặt mức chi mỗi tháng thì mình tính được số còn lại.' : m.left < 0 ? `Bạn đã chi quá mức ${vnd(-m.left)}.` : `Còn lại ${vnd(m.left)}${m.perDay ? `, tức khoảng ${vnd(m.perDay)} mỗi ngày` : ''}.`;
        return { text: `Tháng ${d.now.getMonth() + 1} bạn đã chi ${vnd(m.out)}, riêng hôm nay ${vnd(m.todayOut)}. ${left}`, actions };
    },

    room(q) {
        const r = decodeUedRoom(roomIn(q));
        return { text: `Phòng ${r.normalized || r.raw}: ${r.summary}.${r.hint ? `\n${r.hint}` : ''}`, actions: [go('Xem trên bản đồ', 'campus', { room: r.normalized || r.raw })] };
    },

    hello: () => ({ text: 'Chào bạn. Mình xem được điểm, lịch học, lịch thi trên máy của bạn và trả lời theo quy định của Trường. Bạn cần gì?', actions: [ask('CPA của em bao nhiêu?'), ask('Hôm nay em học gì?'), ask('Em nên học lại môn nào?')] }),
    thanks: () => ({ text: 'Không có gì. Cần gì bạn cứ hỏi tiếp nhé.', actions: [] }),
    help: () => ({ text: 'Mình giúp được những việc này:\n- Điểm: CPA, GPA từng kỳ, điểm một môn, thử điểm, môn nên học lại, đường lên loại giỏi.\n- Thi: điểm thi cần đạt, lịch thi, phòng thi.\n- Lịch học, số tiết còn được vắng, đường tới phòng học.\n- Việc sắp đến hạn, buổi ôn hôm nay, tiền đã chi tháng này.\n- Quy định và thủ tục của Trường, có dẫn nguồn.\nĐiểm và lịch được đọc ngay trên máy, không gửi đi.', actions: [ask('Quá trình 8, giữa kỳ 7 thì thi bao nhiêu để được B+?'), ask('Nếu kỳ này toàn A thì CPA bao nhiêu?'), ask('Em có bị cảnh báo không?')] }),
};

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const termName = (s) => `${String(s.semesterType) === 'he' ? 'học kỳ hè' : `học kỳ ${s.semesterType}`} năm ${s.academicYear}`;
const GENERAL = /(la gi\b(?! )|tinh (nhu )?the nao|cach tinh|cong thuc|quy dinh|quy che|dieu kien|khac (nhau|gi)|tinh diem nao|lay diem nao|co bi ha|dang ky (nhu|o dau|the nao)|thu tuc|giay to|don xin|nop don)/;

const roomIn = (q) => (/\b(?:tc|[a-d][1-9]?)[ .-]?\d{3}\b/i.exec(q.raw)?.[0] || '').replace(/^(tc|[a-d][1-9]?)[ .-]?(\d{3})$/i, '$1-$2').toUpperCase();

function detect(q, d) {
    const { parts } = q;
    // "thời tiết" không phải tiết học.
    const s = q.s.replace(/\bthoi tiet\b/g, 'troi');
    const mine = isMine(q);
    const course = q.course || q.many.length > 0;
    const exam = saysExam(q);
    const letter = letterIn(q.raw);
    const nums = s.match(/\d+(?:[.,]\d+)?/g) || [];
    if (/^(chao|hello|hi|alo|xin chao|hey)\b/.test(s) && s.length < 30) return 'hello';
    if ((/^(cam on|thank|thanks|ok|oke|tks)\b/.test(s) && s.length < 30 && !nums.length) || /^(da|vang|da vang|vang a)$/.test(s)) return 'thanks';
    if (/(ban|may|tro ly|bot) (la ai|lam duoc gi|biet gi|giup duoc gi)|hoi duoc gi/.test(s)) return 'help';
    if (parts.process !== null || parts.mid !== null) return 'parts';
    if (roomIn(q) && /(o dau|cho nao|toa nao|nha nao|tang may|duong (toi|den)|di (toi|den)|di the nao)/.test(s)) return 'room';
    if (/(deadline|den han|sap het han|han nop|nhac nho|viec (gi )?(can|phai)|viec (gi|nao)|can lam gi|phai lam gi|bai tap (nao|gi))/.test(s) && !/(hoc phi|hoc bong|don|ho so|thu tuc|canh bao|dang ky|bi |tot nghiep|rot|neu |khi |de |mat |hoc lai|thuc tap|nghi hoc)/.test(s)) return 'todo';
    if (/\b(tieu|chi tieu|xai|da chi|chi (het|bao nhieu))\b/.test(s) && /(bao nhieu|may|het|thang nay|hom nay)/.test(s) && !/(chi tieu tuyen|muc tieu|tieu (chi|chuan|luan|hoc|de))/.test(s)) return 'money';
    if (/\bcon\b.*\btien\b/.test(s) && mine && !/(ho tro|hoc phi|hoc bong|boi hoan)/.test(s)) return 'money';
    if (/\b(hom nay|toi nay)\b/.test(s) && /\b(on|the nho|flashcard)\b/.test(s)) return 'review';
    if (/(hoat dong|su kien) (nao|gi|sap toi|sap dien ra)|(co|dang ky|tham gia|xem) (cac )?(hoat dong|su kien)/.test(s) && !/(ren luyen|diem|cau lac bo|clb|hoc phan|mon)/.test(s)) return 'events';
    if (/hoc bong/.test(s)) return (mine || /(ky nay|ky truoc|du khong|duoc khong|dat khong)/.test(s)) && !/(dieu kien|dang ky|thu tuc|nop)/.test(s) ? 'scholarship' : null;
    if ((/\b(neu|gia su|lo ma|nho ma)\b/.test(s) || (q.accented && says(q, 'thử'))) && (letter || nums.length || /\brot\b/.test(s)) && (course || /(ky nay|toan|deu|tat ca)/.test(s)) && !/cuoi ky/.test(s)) return 'whatif';
    if (/\brot\b/.test(s) && course && /(cpa|gpa|tich luy|con bao nhieu)/.test(s)) return 'whatif';
    if (exam && /\b(can|phai|bao nhieu|may)\b/.test(s) && /(diem|bao nhieu|may)/.test(s) && /\b(de|can|phai)\b/.test(s) && !/(may gio|bao gio|khi nao|ngay|phong|can gi|mang)/.test(s) && !(GENERAL.test(s) && !course)) return 'need';
    if (course && letter && /\b(de|muon|can)\b/.test(s) && /(bao nhieu|may|gi)/.test(s)) return 'need';
    if (!course && (letter || nums.length === 1) && /(la (diem |chu )?(gi|may|bao nhieu)|(diem|chu) (gi|chu|nao)|quy (doi|ra)|he 4|bang may|tu may|can may|tu bao nhieu|duoc (a|b|c|d|f)\b|loai gi|bang gi)/.test(s) && !/(tin chi|tiet|cpa em|ky nay|gio|ngay)/.test(s)) return 'convert';
    const rank = says(q, 'giỏi') || says(q, 'khá') || (says(q, 'xuất') && says(q, 'sắc'));
    const gradeNum = /\b[2-4][.,]\d{1,2}\b/.test(s) || /\b(cpa|gpa)\b.*\b[2-4]\b/.test(s);
    if ((rank || gradeNum) && !/ren luyen/.test(s) && !course && (/\b(muon|kip|len|len duoc|lam sao|kha nang|co the|co duoc|toi duoc)\b/.test(s) || (mine && /(can|phai|bang|ra truong|tot nghiep)/.test(s)))) return 'goal';
    if (/(cai thien|hoc lai|nang diem|keo (diem|cpa)|tang (cpa|gpa|diem)|go diem|nang cpa|nang gpa)/.test(s) && !GENERAL.test(s)
        && (course || /(mon nao|mon gi|nen|uu tien|loi nhat|lam sao|cach nao|the nao|keo|nang|tang)/.test(s))) return 'improve';
    if (/(no (may |bao nhieu |nhung )?(mon|tin chi)|con no|dang no|(rot|khong dat|chua dat) (mon nao|may mon|bao nhieu|nhung)|mon nao (bi )?(rot|f\b|khong dat|chua dat))/.test(s) && !/(thi sao|co bi|co duoc)/.test(s)) return 'debts';
    if ((mine && /(canh bao|nguy co|rui ro|thoi hoc|duoi hoc|an toan)/.test(s) && !GENERAL.test(s) && !/(khi nao|truong hop|bao nhieu thi)/.test(s)) || /(cach|gan) (nguong )?canh bao/.test(s)) return 'risk';
    if (/\b(vang|nghi|diem danh|cup)\b/.test(s) && /(may|bao nhieu|duoc nghi|duoc vang|con duoc|them)/.test(s) && !/(tam thoi|bao luu|nghi (tet|le|he)|cam thi|co phep)/.test(s) && (mine || course || /(con duoc|da vang|da nghi|nua)/.test(s))) return 'attendance';
    if (exam && !/(hoan thi|thi ho|vang thi|bo thi|phuc khao|khong (di )?thi|quy che thi|xem lich thi o dau|di thi can|mang)/.test(s)
        && (/(lich thi|sap thi|thi (mon )?(gi|nao)|(khi nao|bao gio|ngay nao|hom nao|may gio).*thi|thi.*(khi nao|bao gio|ngay nao|hom nao|may gio|o dau|phong nao|ngay may|thu may)|phong thi|(tuan|ngay|hom) \w+.*\bthi\b|may ngay nua)/.test(s))) return 'exams';
    if (/(lich hoc|thoi khoa bieu|tiep theo|tiet toi|buoi toi|mon toi)/.test(s) && !/(dang ky|quoc gia|nghi)/.test(s)) return 'timetable';
    if (/\btuan (nay|sau|toi)\b/.test(s) && /\b(hoc|mon|tiet|lop|lich|phong)\b/.test(s) && !exam && !/(nop|hoc phi|lam viec|mo cua|dang ky)/.test(s)) return 'timetable';
    if (dayIn(q, d.now) && /\b(hoc|mon|tiet|lop|lich|phong|nghi)\b/.test(s) && !/(nop|hoc phi|lam viec|mo cua)/.test(s)) return 'timetable';
    if (course && /(thu may|hoc (o dau|phong nao|may gio|ngay nao|hom nao|luc nao)|phong nao|o phong|may gio|ai day)/.test(s)) return 'timetable';
    if (/(cao|thap|te|tot|kem) nhat/.test(s) && /(mon|diem)/.test(s) && !/(lay diem|tinh|xep loai)/.test(s)) return 'extreme';
    if (/(tin chi|may mon|bao nhieu mon|mon gi|nhung mon)/.test(s) && /\b(ky nay|dang hoc)\b/.test(s) && !/(dang ky (duoc|toi)|toi da|toi thieu)/.test(s)) return 'credits';
    if (/(con|thieu|da|duoc|tich luy) .*tin chi|bao nhieu tin chi|may tin chi/.test(s) && mine) return 'credits';
    if (/(khi nao|bao gio|may nam nua|bao lau nua|kip|nam nao).*(ra truong|tot nghiep)/.test(s) && !/(xet tot nghiep|nhan bang|le tot)/.test(s)) return 'credits';
    if (/(gpa|diem trung binh|diem|trung binh|ket qua)/.test(s) && /(ky (nay|truoc|vua|1|2|he|thu|xuan|gan)|tung ky|cac ky)/.test(s) && !GENERAL.test(s) && !/(giua|cuoi) ky/.test(s) && !/ren luyen/.test(s) && !course) return 'semester';
    if (course && /(diem|duoc may|bao nhieu|\bmay\b|dat chua|rot chua|qua chua|ket qua)/.test(s) && !GENERAL.test(s) && !/(hoc phi|giao trinh|tai lieu)/.test(s)) return 'grade';
    if (/(cpa|gpa|tich luy|xep loai|hoc luc)/.test(s) && !GENERAL.test(s) && !/(duoi|bi |canh bao|ren luyen|tin chi)/.test(s) && !/\bla gi\b/.test(s) && (mine || /(bao nhieu|may|hien tai|xem|loai gi)/.test(s))) return 'cpa';
    if (mine && /(diem trung binh)/.test(s)) return 'cpa';
    return null;
}

/** Các ý cần môn học cụ thể: nếu khớp nhiều môn thì hỏi lại. */
const PER_COURSE = ['need', 'parts', 'whatif', 'improve', 'attendance', 'exams', 'timetable', 'grade'];

/**
 * @param text câu người dùng gõ
 * @param data kết quả loadRisk(), kèm attendance và now
 * @param last ngữ cảnh của câu trước: { intent, course, letter }
 * @returns null hoặc { intent, text, source?, actions, ctx }
 */
export function respond(text, data, last = {}) {
    const d = { attendance: [], items: [], reminders: [], flashcards: [], expenses: [], budget: 0, ...data, now: data.now || new Date() };
    d.options = optionsOf(d.profile || {});
    d.rule = d.rule || calculateAcademicStats([], d.options).rule;
    const q = parse(text);
    if (!q.s) return null;
    const catalog = allCourses(d);
    const found = findCourses(q, catalog);
    Object.assign(q, { parts: partsIn(q), course: found.length === 1 ? found[0] : null, many: found.length > 1 ? found : [], follow: false });

    let intent = detect(q, d);
    // Câu nối: "còn môn Java thì sao", "thế ngày mai?", "còn được B thì sao".
    const short = words(q.s).length <= 9;
    const joins = /^(con|the|vay|the con|vay con|a con)\b/.test(q.s) || /\bthi sao\b/.test(q.s);
    const bare = found.length > 0 && words(q.s).filter((w) => !['mon', 'hoc', 'phan', 'a', 'thi', 'con', 'sao', 'the'].includes(w)).length <= (q.course?.words.length || 6);
    if (last.intent && short && (!intent || (joins && ['grade', 'timetable', 'convert'].includes(intent)))) {
        const day = dayIn(q, d.now) || /\btuan (nay|sau|toi)\b/.test(q.s);
        if ((joins || bare) && found.length && PER_COURSE.includes(last.intent)) intent = last.intent === 'parts' ? 'need' : last.intent;
        else if (day && ['timetable', 'exams'].includes(last.intent)) intent = last.intent;
        else if (letterIn(q.raw) && ['whatif', 'need'].includes(last.intent) && (last.course || last.parts)) { intent = last.intent; q.course = last.course; }
        else if (joins && last.intent === 'semester' && /\bky\b/.test(q.s)) intent = 'semester';
        if (intent) q.follow = true;
    }
    if (!intent && bare && q.course) intent = recordsOf(d, q.course).length ? 'grade' : 'timetable';
    if (!intent) return null;
    // Hỏi lịch thi thì chỉ xét môn có lịch thi, hỏi điểm thi thì chỉ xét môn chưa có điểm.
    if (q.many.length > 1) {
        const fits = { exams: (c) => d.exams.some((e) => sameCourse(e, c.key)), timetable: (c) => d.timetables.some((t) => sameCourse(t, c.key)), need: (c) => openRecord(d, c), attendance: (c) => openRecord(d, c), grade: (c) => recordsOf(d, c).length, improve: (c) => recordsOf(d, c).some((x) => markOf(x, d.rule).letter) }[intent];
        const left = fits ? q.many.filter(fits) : q.many;
        if (left.length === 1) { [q.course] = left; q.many = []; } else if (left.length) q.many = left;
    }
    if (q.many.length && PER_COURSE.includes(intent) && !(intent === 'whatif' && /[,;]| va /.test(q.raw + q.s))) {
        const rest = (c) => (intent === 'need' ? `${c.name} cần thi bao nhiêu điểm${letterIn(q.raw) ? ` để được ${letterIn(q.raw)}` : ''}?` : intent === 'improve' ? `Học lại ${c.name} thì tăng bao nhiêu điểm?` : intent === 'exams' ? `${c.name} thi ngày nào?` : intent === 'timetable' ? `${c.name} học thứ mấy?` : intent === 'attendance' ? `${c.name} còn được vắng mấy tiết?` : intent === 'whatif' ? `Nếu ${c.name} được ${letterIn(q.raw) || 'A'} thì CPA bao nhiêu?` : `Điểm ${c.name} bao nhiêu?`);
        if (intent !== 'parts') return { intent, text: 'Bạn hỏi môn nào?', actions: q.many.slice(0, 5).map((c) => ask(c.name, rest(c))), ctx: last };
    }
    const out = HANDLERS[intent](q, d, last);
    return out && { intent, ctx: { intent }, ...out };
}
