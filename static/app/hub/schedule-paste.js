/** Đọc thời khóa biểu và lịch thi chép từ QLHT hoặc tệp Excel. Chạy trên máy, dùng khi không quét được ảnh. */
import { PERIODS } from '../calc-engine.js';
import { norm, parseCsv } from './table-file.js';

const CODE = /^\d{8}$/;
const MARK = /^[xX×✓]$/;
const DAYS = { hai: 2, ba: 3, tu: 4, nam: 5, sau: 6, bay: 7, cn: 8, 'chu nhat': 8 };
const text = (v) => String(v ?? '').trim();

function dayOf(value) {
    const s = norm(value).replace(/^(thu|t)\s*/, '');
    return /^[2-7]$/.test(s) ? Number(s) : DAYS[s] || null;
}

/** "1-3, 5" thành [1, 2, 3, 5]. */
export function numbersIn(value, max) {
    const out = new Set();
    for (const [, a, b] of text(value).matchAll(/(\d{1,2})(?:\s*[-–—]\s*(\d{1,2}))?/g)) {
        for (let n = Number(a); n <= Math.min(max, Number(b || a)); n++) if (n > 0) out.add(n);
    }
    return [...out].sort((a, b) => a - b);
}

function runs(list) {
    return list.reduce((out, n) => {
        if (out.length && n === out.at(-1).at(-1) + 1) out.at(-1).push(n);
        else out.push([n]);
        return out;
    }, []);
}

/** Vị trí từng cột theo tên trong dòng tiêu đề. */
function headerOf(rows, names) {
    for (const row of rows) {
        const cells = row.map(norm);
        const at = Object.fromEntries(Object.entries(names).map(([k, test]) => [k, cells.findIndex((c) => test.test(c))]));
        if (Object.values(at).filter((i) => i >= 0).length >= 3) return at;
    }
    return {};
}

function timetable(rows) {
    const at = headerOf(rows, {
        day: /^thu$/, code: /^ma (hp|hoc phan|mon)/, name: /^ten (hp|hoc phan|mon)/, group: /^nhom/, periods: /^tiet/, teacher: /^(giang vien|gv|can bo)/, room: /^phong/, weeks: /^tuan/, credits: /^(tc|so tc|tin chi|so tin chi)$/,
    });
    const out = [];
    for (const row of rows) {
        const code = row.findIndex((c) => CODE.test(c));
        if (code < 0) continue;
        const get = (i) => (i >= 0 ? text(row[i]) : '');
        // Bảng của QLHT: thứ, mã, nhóm, sĩ số, tên, buổi, 15 ô tiết, giảng viên, phòng, rồi mỗi tuần một ô.
        const grid = row.length > code + 21 && row.slice(code + 5, code + 20).every((c) => !c || MARK.test(c));
        const marked = (from, to) => row.slice(from, to).flatMap((c, i) => (MARK.test(c) ? [i + 1] : []));
        const item = grid
            ? { thu: dayOf(get(code - 1)), nhom: get(code + 1), si_so: get(code + 2), ten_mon: get(code + 3), buoi: get(code + 4), giang_vien: get(code + 20), phong: get(code + 21), tuan: marked(code + 22) }
            : { thu: dayOf(get(at.day ?? -1)), nhom: get(at.group ?? -1), ten_mon: get(at.name ?? code + 1), giang_vien: get(at.teacher ?? -1), phong: get(at.room ?? -1), tin_chi: Number(get(at.credits ?? -1)) || null, tuan: numbersIn(get(at.weeks ?? -1), 30) };
        const periods = grid ? marked(code + 5, code + 20) : numbersIn(get(at.periods ?? -1), 15);
        for (const span of periods.length ? runs(periods) : [[]]) {
            const missing = [[item.thu, 'thứ'], [span.length, 'tiết học'], [item.tuan.length, 'tuần học']].filter(([ok]) => !ok).map(([, name]) => name);
            out.push({ ma_hp: row[code], ...item, tiet: span, start: PERIODS[span[0]]?.[0] || '', end: PERIODS[span.at(-1)]?.[1] || '', confidence: missing.length ? 60 : 99, missing_fields: missing });
        }
    }
    return out;
}

function exam(rows) {
    const at = headerOf(rows, {
        name: /^(ten (hp|hoc phan|mon)|mon thi)/, seat: /^(sbd|so bao danh)/, form: /^hinh thuc/, shift: /^buoi/, group: /^nhom hoc/, team: /^nhom thi/, room: /^phong/,
    });
    return rows.flatMap((row) => {
        const code = row.findIndex((c) => CODE.test(c)), whole = row.join(' ');
        const date = whole.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d\d)\b/), time = whole.match(/\b(\d{1,2})\s*[:hg]\s*([0-5]\d)\b/);
        if (code < 0 || (!date && !time)) return [];
        const get = (i) => (i >= 0 ? text(row[i]) : '');
        const missing = [[date, 'ngày thi'], [time, 'giờ thi']].filter(([ok]) => !ok).map(([, name]) => name);
        return [{
            ma_hp: row[code], ten_mon: get(at.name ?? -1) || row.slice(code + 1).find((c) => /\p{L}{3,}/u.test(c)) || '',
            iso_date: date ? `${date[3]}-${date[2].padStart(2, '0')}-${date[1].padStart(2, '0')}` : '', gio: time ? `${time[1].padStart(2, '0')}:${time[2]}` : '',
            phong: get(at.room ?? -1) || row.find((c) => /^[A-Z]\d[-.]\d{3}$/i.test(c)) || '', sbd: get(at.seat ?? -1), hinh_thuc: get(at.form ?? -1), buoi: get(at.shift ?? -1), nhom: get(at.group ?? -1), nhom_thi: get(at.team ?? -1),
            confidence: missing.length ? 60 : 99, missing_fields: missing,
        }];
    });
}

/** Trả kết quả cùng dạng với quét ảnh để dùng chung màn hình kiểm tra. */
export function readSchedule(rows, kind) {
    const clean = rows.map((r) => r.map(text));
    const all = clean.flat().join(' ');
    const start = all.match(/tuần\s*1\s*bắt đầu[^\d]*(\d{1,2})[-/.](\d{1,2})[-/.](20\d\d)/iu);
    const year = all.match(/(20\d\d)\s*[-–]\s*(20\d\d)/), term = norm(all).match(/hoc ky\s*(he|\d)/);
    return {
        success: true, mode: kind, rows: kind === 'exam' ? exam(clean) : timetable(clean), warnings: [],
        meta: { nam_hoc: year ? `${year[1]}-${year[2]}` : '', hoc_ky: term?.[1] || '', week_start: start ? `${start[3]}-${start[2].padStart(2, '0')}-${start[1].padStart(2, '0')}` : '' },
    };
}

/**
 * QLHT luôn ghi "Tuần 1 bắt đầu từ" của học kỳ hiện hành, kể cả khi đang xem học kỳ khác.
 * Chỉ nhận ngày đó khi nó rơi đúng mùa của học kỳ được chọn, không thì cả thời khóa biểu lệch nhiều tháng.
 */
export function weekStartFits(iso, sem) {
    const m = String(iso || '').match(/^(\d{4})-(\d\d)/), first = Number(String(sem?.academicYear || '').slice(0, 4));
    if (!m || !first) return false;
    const month = (Number(m[1]) - first) * 12 + Number(m[2]), type = String(sem.semesterType);
    return type === '1' ? month >= 7 && month <= 10 : type === '2' ? month >= 12 && month <= 15 : month >= 17 && month <= 20;
}

/** Bảng thời khóa biểu không ghi học kỳ. Nếu phần lớn mã môn đã có trong bảng điểm của một học kỳ thì là học kỳ đó. */
export function semesterOfCodes(rows, courses) {
    const codes = [...new Set(rows.map((r) => r.ma_hp).filter(Boolean))];
    const hits = new Map();
    courses.forEach((c) => { if (codes.includes(c.courseCode)) hits.set(c.semesterId, (hits.get(c.semesterId) || new Set()).add(c.courseCode)); });
    const [best, next] = [...hits].map(([id, set]) => [id, set.size]).sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]));
    return best && best[1] * 2 >= codes.length && best[1] > (next?.[1] || 0) ? best[0] : '';
}

export const pastedRows = (value) => parseCsv(text(value).replace(/\u00a0/g, ' '));
