/** Gộp kết quả quét với dữ liệu đã lưu: dòng nào mới, dòng nào đã có, dòng nào là bản sửa của buổi cũ.
 *  Quét lại sau một lần đọc sai thì phải sửa buổi cũ, không thì lịch có hai buổi chồng nhau và báo trùng giờ. */
import { toMinutes } from './calc-engine.js';

const low = (v) => String(v ?? '').trim().toLowerCase();
const course = (r) => low(r.courseCode || r.ma_hp || r.courseName || r.ten_mon);
const weeks = (r) => [...new Set(r.studyWeeks || (Array.isArray(r.tuan) ? r.tuan : []))].map(Number).sort((a, b) => a - b);
const start = (r) => r.startTime || r.start || r.gio || '';
const end = (r) => r.endTime || r.end || '';
const day = (r) => Number(r.weekday || r.thu);
const group = (r) => low(r.courseGroup || r.group || r.nhom);
const room = (r) => low(r.classroom || r.phong);
const isoDate = (r) => r.examDate || r.iso_date || (/^\d{2}-\d{2}-\d{4}$/.test(r.ngay || '') ? r.ngay.split('-').reverse().join('-') : '');
const score = (r) => { const v = r.score10 ?? r.diem_10; return v === null || v === undefined || v === '' ? null : Number(v); };
const letter = (r) => low(r.letterGrade || r.diem_he_4);
const attempt = (r) => Number(r.attemptNumber || r.lan) || 1;

const share = (a, b) => !a.length || !b.length || a.some((n) => b.includes(n));
/** Hai buổi học có chạm nhau không: cùng thứ, giờ giao nhau và có tuần chung. */
export function lessonsMeet(a, b) {
    const [s1, e1, s2, e2] = [start(a), end(a), start(b), end(b)].map(toMinutes);
    return day(a) === day(b) && [s1, e1, s2, e2].every((v) => v !== null) && s1 < e2 && s2 < e1 && share(weeks(a), weeks(b));
}

const RULES = {
    timetable: {
        id: 'timetableId',
        same: (a, b) => course(a) === course(b) && day(a) === day(b) && start(a) === start(b) && end(a) === end(b)
            && room(a) === room(b) && group(a) === group(b) && weeks(a).join() === weeks(b).join(),
        // Cùng môn mà chồng giờ nhau trong cùng tuần thì chỉ có thể là một buổi, lần trước đọc thiếu hoặc sai.
        near: (a, b) => course(a) === course(b) && lessonsMeet(a, b),
    },
    exam: {
        id: 'examId',
        same: (a, b) => course(a) === course(b) && isoDate(a) === isoDate(b) && start(a) === start(b) && (!b.phong || room(a) === room(b)),
        // Một môn chỉ thi một lần mỗi kỳ thi: khác ngày, giờ hay phòng là lịch vừa đổi hoặc lần trước đọc sai.
        near: (a, b) => course(a) === course(b) && low(a.examType || 'Cuối kỳ') === low(b.ky_thi || 'Cuối kỳ'),
    },
    transcript: {
        id: 'recordId',
        same: (a, b) => course(a) === course(b) && attempt(a) === attempt(b)
            && ((score(b) === null && !letter(b)) || (score(a) === score(b) && (!letter(b) || letter(a) === letter(b)))),
        near: (a, b) => course(a) === course(b) && attempt(a) === attempt(b), // trước đang học, nay đã có điểm
    },
};

/** Trả về {rows: [{state: 'new' | 'same' | 'update', old}], left}: `left` là các buổi đã lưu mà ảnh này không có. */
export function planMerge(kind, saved, rows) {
    const rule = RULES[kind], free = new Set(saved), plan = rows.map(() => ({ state: 'new', old: null }));
    const twice = new Map();
    for (const r of rows) twice.set(course(r), (twice.get(course(r)) || 0) + 1);
    rows.forEach((r, i) => {
        const old = [...free].find((s) => rule.same(s, r));
        if (old) { free.delete(old); plan[i] = { state: 'same', old }; }
    });
    rows.forEach((r, i) => {
        if (plan[i].state !== 'new' || !course(r)) return;
        const again = rows.slice(0, i).some((x) => (kind === 'transcript' ? rule.near : rule.same)(x, r));
        if (again) { plan[i].state = 'same'; return; } // hai ảnh chồng mép nhau hoặc một dòng đọc hai lần
        if (kind === 'exam' && twice.get(course(r)) > 1) return; // môn thi nhiều ca thì không đoán ca nào thay ca nào
        const old = [...free].find((s) => rule.near(s, r));
        if (old) { free.delete(old); plan[i] = { state: 'update', old }; }
    });
    return { rows: plan, left: [...free] };
}

/** Bản ghi sau khi sửa: giữ mã, ghi chú và thứ người dùng tự đặt, ô quét không ra thì giữ giá trị cũ. */
export function updated(kind, old, fresh, keep = []) {
    const known = Object.entries(fresh).filter(([k, v]) => k !== RULES[kind].id && !keep.includes(k) && v !== '' && v !== null && v !== undefined && !(Array.isArray(v) && !v.length));
    return { ...old, ...Object.fromEntries(known) };
}

/** Các dòng trong cùng một ảnh chồng giờ nhau: thường là do đọc sai một ô, cần xem lại. Trả về tên môn chạm giờ của từng dòng. */
export function clashesInside(rows) {
    return rows.map((r, i) => {
        const other = r._include === false ? null : rows.find((x, j) => j !== i && x._include !== false && lessonsMeet(r, x));
        return other ? other.ten_mon || other.ma_hp || 'dòng khác' : '';
    });
}
