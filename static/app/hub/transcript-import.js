/** Đọc bảng điểm sinh viên chép từ QLHT hoặc Excel. Chạy trên máy, không gửi đi đâu. */
import { courseKey, isConditionCourse, letterFromScore10, pointsFromLetter, termOrder } from '../calc-engine.js';
import { fold } from './knowledge.js';
import { findHeader, norm, parseCsv } from './table-file.js';

const LETTER = /^(A\+|A|B\+|B|C\+|C|D\+|D|F|P|I|X|R)$/;
const CODE = /^(\d{6,12}|[A-Z]{2,6}[.\-_]?\d{2,8}[A-Z]?)$/i;
const TERM = { 1: '1', i: '1', thu: '1', 2: '2', ii: '2', xuan: '2', 3: 'he', iii: 'he', he: 'he', phu: 'phu' };
const TOTAL = /^(tong|diem trung binh|trung binh|so tin chi|xep loai|gpa|cpa|ghi chu|diem ren luyen)/;
const HEADING = /^(stt|ma hp|ma hoc phan|lan [12])$/;
const PASSED = /^(diem )?dat$/;
const toNum = (v) => { const s = String(v ?? '').trim().replace(',', '.'); return /^\d{1,3}(\.\d+)?$/.test(s) ? Number(s) : null; };

const PRINTED = {
    gpa: /trung binh hoc ky he 4 (\d[\d.,]*)/, cpa: /trung binh tich luy he 4 (\d[\d.,]*)/, credits: /so tin chi tich luy (\d[\d.,]*)/, conduct: /diem ren luyen (\d[\d.,]*)/,
};
const kindOf = (name) => (/(quoc phong|gdqp)/.test(norm(name)) ? 'qp' : 'tc');

function yearOf(text) {
    const m = String(text).match(/(20\d\d)\s*[-–/_]\s*(20\d\d)/) || String(text).match(/\b(\d\d)\s*[-–]\s*(\d\d)\b/);
    if (!m) return '';
    const [a, b] = [m[1], m[2]].map((x) => (x.length === 2 ? 2000 + Number(x) : Number(x)));
    return b === a + 1 ? `${a}-${b}` : '';
}
export function termOf(text) {
    const s = norm(text);
    const m = s.match(/\b(?:hoc ky|hoc ki|hk|ky|ki)\s*(phu|thu|xuan|he|iii|ii|i|[123])\b/) || s.match(/^(phu|thu|xuan|he|iii|ii|i|[123])$/);
    return m ? TERM[m[1]] : '';
}

/** Dòng chỉ ghi học kỳ, ví dụ "Học kỳ 1 - Năm học 2025-2026". */
function sectionOf(cells) {
    const text = cells.filter(Boolean).join(' ');
    if (text.length > 90) return null;
    const year = yearOf(text);
    const term = termOf(text);
    if (!year && !term) return null;
    if (cells.some((c) => LETTER.test(c.toUpperCase()) && c.length <= 2) && cells.filter(Boolean).length > 3) return null;
    return /(hoc k|hk|nam hoc|\bky\b)/.test(norm(text)) ? { year, term } : null;
}

function guessRow(cells, rule) {
    const full = cells.map((c) => String(c ?? '').trim());
    const nameAt = full.reduce((best, c, i) => (/\p{L}{2,}/u.test(c) && !CODE.test(c) && c.length > (full[best]?.length || 3) ? i : best), -1);
    if (nameAt < 0) return null;
    const code = full.slice(0, nameAt).reverse().find((c) => CODE.test(c)) || full.slice(nameAt + 1).find((c) => /[A-Z]/i.test(c) && CODE.test(c)) || '';
    const rest = full.slice(nameAt + 1);
    const letter = rest.map((c) => c.toUpperCase()).filter((c) => LETTER.test(c)).pop() || (rest.some((c) => PASSED.test(norm(c))) ? 'P' : '');
    const nums = rest.map(toNum).filter((n) => n !== null);
    const credits = nums.shift();
    if (!(credits > 0 || (credits === 0 && isConditionCourse(full[nameAt]))) || credits > 15) return null;
    const marks = nums.filter((n) => n <= 10);
    let score10 = null;
    if (letter && !['P', 'I', 'X', 'R'].includes(letter)) {
        const same = marks.filter((n) => letterFromScore10(n, rule).letter === letter);
        score10 = same.length ? same[same.length - 1] : null;
    } else if (marks.length) {
        const last = marks[marks.length - 1];
        const prev = marks[marks.length - 2];
        // Cột cuối có thể là điểm hệ 4 của cột đứng trước nó.
        score10 = prev !== undefined && letterFromScore10(prev, rule).points === last ? prev : last;
    }
    return { code, name: full[nameAt], credits, score10, letter };
}

/** Chữ chép từ trang web hay PDF: tách cột bằng tab, hoặc từ hai dấu cách trở lên. */
export function textToRows(text) {
    const s = String(text || '').replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n');
    if (s.includes('\t') || /^[^\n]*;[^\n]*;/m.test(s)) return parseCsv(s).map((r) => r.map((c) => c.trim()));
    return s.split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
        // Dòng của QLHT khi mất dấu tab: số thứ tự, mã, tên, nhóm "23-0101" (học phần bảo lưu không có nhóm), tín chỉ, điểm.
        const portal = line.match(/^(?:(\d{1,2})\s+)?(\d{6,12})\s+(.+?)\s+(\d\d-\d{3,5}[A-Z]?)\s+(\d{1,2})(?=\s|$)(.*)$/i) || line.match(/^(?:(\d{1,2})\s+)?(\d{6,12})\s+(.+?)()\s+(\d{1,2})\s+(Điểm đạt.*)$/i);
        if (portal) return [portal[1] || '', portal[2], portal[3], portal[4], portal[5], ...(/đạt/i.test(portal[6]) ? ['Điểm đạt'] : portal[6].trim().split(/\s+/).filter(Boolean))];
        if (/^(stt\s|lần 1\s|điểm |tổng |số tín chỉ)/i.test(line)) return [line];
        const wide = line.split(/\s{2,}|\s*\|\s*/).filter(Boolean);
        if (wide.length > 2) return wide;
        // Chỉ có một dấu cách: tách số ở hai đầu, phần giữa là tên môn.
        const m = line.match(/^((?:\S*\d\S*\s+)*)(.+?)((?:\s+\d{1,3}(?:[.,]\d+)?)(?:\s+(?:\d{1,3}(?:[.,]\d+)?|A\+|B\+|C\+|D\+|[A-DFPIXR]))*)$/i);
        if (!m) return [line];
        const tail = m[3].trim().split(/\s+/);
        // "Giải tích 1 3 7,5": số 1 thuộc tên môn, số 3 mới là tín chỉ.
        const numbered = /^[1-4]$/.test(tail[0]) && /^[1-5]$/.test(tail[1] || '');
        return [...m[1].trim().split(/\s+/), numbered ? `${m[2]} ${tail.shift()}` : m[2], ...tail].filter(Boolean);
    });
}

/**
 * rows: mảng dòng ô chữ. fallback: { academicYear, semesterType } dùng khi tệp không ghi học kỳ.
 * Trả { courses, skipped, guessedTerm }.
 */
export function readTranscript(rows, { rule = 'qd1586', fallback = {} } = {}) {
    const clean = rows.map((r) => r.map((c) => String(c ?? '').trim()));
    const head = findHeader(clean);
    const mapped = head.map?.course !== undefined && head.map?.credits !== undefined && (head.map.score !== undefined || head.map.letter !== undefined);
    let year = '';
    let term = '';
    let guessedTerm = 0;
    const skipped = [];
    const courses = [];
    const printed = new Map();
    const certificates = new Set();
    clean.forEach((cells, at) => {
        if (!cells.some(Boolean) || (mapped && at === head.at)) return;
        if (cells.filter((c) => HEADING.test(norm(c))).length > 1) return;
        const line = fold(cells.filter(Boolean).join(' '));
        if (year && term && TOTAL.test(norm(line))) {
            const id = `${year}__hk${term}`;
            const got = printed.get(id) || { semesterId: id, gpa: null, cpa: null, credits: null, conduct: null };
            Object.entries(PRINTED).forEach(([key, test]) => { const m = line.match(test); if (m) got[key] = Number(m[1].replace(',', '.')); });
            printed.set(id, got);
        }
        let row = null;
        if (mapped && at > head.at) {
            const get = (k) => (head.map[k] === undefined ? '' : cells[head.map[k]] || '');
            const credits = toNum(get('credits'));
            const score = toNum(get('score'));
            const letter = get('letter').toUpperCase();
            if (get('course') && credits !== null && credits > 0) row = { code: get('code'), name: get('course'), credits, score10: score !== null && score <= 10 ? score : null, letter: LETTER.test(letter) ? letter : '', year: yearOf(get('year')), term: termOf(get('term')) };
        } else if (!mapped) row = guessRow(cells, rule);
        if (row && TOTAL.test(norm(row.name))) return;
        const condition = row && isConditionCourse(row.name);
        // "Chứng chỉ GDQP, 0 tín chỉ, Điểm đạt" không phải một môn: nó cho biết các học phần thể chất hay quốc phòng đã xong.
        if (condition && row.credits === 0) { if (row.letter === 'P') certificates.add(kindOf(row.name)); return; }
        if (!row) {
            const sec = sectionOf(cells);
            if (sec) { year = sec.year || year; term = sec.term || term; } else if (cells.filter(Boolean).length > 2 && !(head.hit > 1 && at === head.at) && /\p{L}{3,}/u.test(cells.join(' ')) && !TOTAL.test(norm(cells.find(Boolean)))) skipped.push(cells.filter(Boolean).join(' ').slice(0, 90));
            return;
        }
        const academicYear = row.year || year || fallback.academicYear || '';
        const semesterType = row.term || term || fallback.semesterType || '1';
        if (!(row.year || year) || !(row.term || term)) guessedTerm += 1;
        const conv = row.score10 === null ? null : letterFromScore10(row.score10, rule);
        const letter = row.letter || conv?.letter || '';
        const scaled = conv ? conv.pointsScaled : pointsFromLetter(letter, rule);
        courses.push({
            courseCode: row.code, courseName: row.name.replace(/\s+/g, ' ').replace(/\s*\(\*\)$/, ''), credits: row.credits, score10: row.score10, letterGrade: letter,
            gradePoint: scaled === null ? null : scaled / 10000, passOnly: letter === 'P' || (condition && !letter), academicYear, semesterType, semesterId: `${academicYear}__hk${semesterType}`,
            courseStatus: !letter ? 'in_progress' : letter === 'F' ? 'failed' : 'completed',
        });
    });
    courses.forEach((c) => {
        if (!c.letterGrade && c.passOnly && certificates.has(kindOf(c.courseName))) Object.assign(c, { letterGrade: 'P', courseStatus: 'completed' });
    });
    return { courses, skipped, guessedTerm, printed: [...printed.values()] };
}

/**
 * So với bảng điểm đang có: môn mới thì thêm, môn đang học hoặc lệch điểm thì cập nhật, giống hệt thì bỏ qua.
 * Môn đã có ở học kỳ khác được coi là một lần học nữa.
 */
export function mergeTranscript(incoming, existing) {
    const byName = new Map(existing.map((c) => [norm(c.courseName), c]));
    const pool = [...existing];
    return [...incoming].sort((a, b) => termOrder(a.semesterId, a) - termOrder(b.semesterId, b)).map((row) => {
        const c = { ...row };
        if (!c.courseCode) c.courseCode = byName.get(norm(c.courseName))?.courseCode || '';
        const same = pool.filter((x) => courseKey(x) === courseKey(c) || norm(x.courseName) === norm(c.courseName));
        const here = same.find((x) => x.semesterId === c.semesterId);
        if (here) {
            const equal = String(here.score10 ?? '') === String(c.score10 ?? '') && String(here.letterGrade || '') === c.letterGrade && Number(here.credits) === Number(c.credits);
            const poorer = !c.letterGrade && here.letterGrade;
            return { action: equal || poorer ? 'same' : 'update', before: here, course: { ...here, ...c, courseCode: here.courseCode || c.courseCode, passOnly: here.passOnly || c.passOnly, attemptNumber: here.attemptNumber || 1 } };
        }
        const made = { ...c, attemptNumber: same.filter((x) => termOrder(x.semesterId, x) <= termOrder(c.semesterId, c)).length + 1, simGrade: '' };
        pool.push(made);
        return { action: 'add', course: made };
    });
}
