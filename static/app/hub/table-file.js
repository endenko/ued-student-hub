/** Đọc bảng điểm lớp xuất từ QLHT (.xlsx hoặc .csv) ngay trên máy cán bộ, không gửi đi đâu. */
import { fold } from './knowledge.js';

const MAX_ROWS = 60000;

export function parseCsv(text) {
    const s = text.replace(/^\ufeff/, '');
    // Dòng đầu có thể chỉ là tiêu đề, nên đếm dấu tách trên nhiều dòng. Dấu phẩy xếp sau vì còn dùng trong "7,5".
    const lines = s.split(/\r\n?|\n/, 15);
    const used = (d) => lines.filter((l) => l.split(d).length > 2).length;
    const sep = ['\t', ';', ','].sort((a, b) => used(b) - used(a) || lines[0].split(b).length - lines[0].split(a).length)[0];
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < s.length; i += 1) {
        const ch = s[i];
        if (quoted) {
            if (ch === '"' && s[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') quoted = false; else cell += ch;
        } else if (ch === '"') quoted = true;
        else if (ch === sep) { row.push(cell); cell = ''; }
        else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && s[i + 1] === '\n') i += 1;
            row.push(cell); cell = '';
            if (row.some((c) => c.trim())) rows.push(row);
            row = [];
        } else cell += ch;
    }
    row.push(cell);
    if (row.some((c) => c.trim())) rows.push(row);
    return rows;
}

async function unzip(buffer) {
    const view = new DataView(buffer);
    let end = buffer.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
    if (end < 0) throw Error('Tệp không phải .xlsx hợp lệ. Mở bằng Excel rồi lưu lại dạng .xlsx.');
    const files = new Map();
    let at = view.getUint32(end + 16, true);
    for (let n = view.getUint16(end + 10, true); n > 0; n -= 1) {
        const nameLen = view.getUint16(at + 28, true);
        const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLen));
        files.set(name, { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), full: view.getUint32(at + 24, true), offset: view.getUint32(at + 42, true) });
        at += 46 + nameLen + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    return async (name) => {
        const f = files.get(name);
        if (!f) return null;
        if (f.full > 200 * 1024 * 1024) throw Error('Tệp quá lớn.');
        const start = f.offset + 30 + view.getUint16(f.offset + 26, true) + view.getUint16(f.offset + 28, true);
        const raw = new Blob([new Uint8Array(buffer, start, f.size)]);
        const text = f.method === 0 ? await raw.text() : await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
        return new DOMParser().parseFromString(text, 'application/xml');
    };
}

export async function parseXlsx(buffer) {
    const read = await unzip(buffer);
    const strings = [...((await read('xl/sharedStrings.xml'))?.getElementsByTagName('si') || [])].map((si) => [...si.getElementsByTagName('t')].filter((t) => t.parentNode.nodeName !== 'rPh').map((t) => t.textContent).join(''));
    const book = await read('xl/workbook.xml');
    const rels = await read('xl/_rels/workbook.xml.rels');
    const relId = book?.getElementsByTagName('sheet')[0]?.getAttribute('r:id');
    const target = [...(rels?.getElementsByTagName('Relationship') || [])].find((r) => r.getAttribute('Id') === relId)?.getAttribute('Target') || 'worksheets/sheet1.xml';
    const sheet = await read(target.startsWith('/') ? target.slice(1) : `xl/${target}`);
    if (!sheet) throw Error('Không đọc được trang tính đầu tiên.');
    return [...sheet.getElementsByTagName('row')].slice(0, MAX_ROWS).map((row) => {
        const out = [];
        [...row.getElementsByTagName('c')].forEach((c) => {
            const col = [...(c.getAttribute('r') || '').replace(/\d/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
            const type = c.getAttribute('t');
            const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
            out[col < 0 ? out.length : col] = type === 's' ? strings[Number(v)] ?? '' : type === 'inlineStr' ? c.getElementsByTagName('t')[0]?.textContent ?? '' : v;
        });
        return Array.from(out, (x) => x ?? '');
    }).filter((r) => r.some((c) => String(c).trim()));
}

const COLUMNS = {
    studentId: ['ma sv', 'mssv', 'ma sinh vien', 'masv'], name: ['ho ten', 'ho va ten', 'ten sinh vien', 'hoten'], className: ['lop', 'lop sinh hoat', 'ten lop'],
    cohort: ['khoa hoc', 'khoa tuyen sinh', 'nien khoa', 'nam nhap hoc'], email: ['email', 'thu dien tu'], faculty: ['khoa quan ly', 'ten khoa', 'don vi', 'khoa'], year: ['nam hoc'], term: ['hoc ky', 'hk'],
    code: ['ma hp', 'ma hoc phan', 'ma mon', 'mahp', 'ma lop hoc phan', 'ma mon hoc'], course: ['ten hp', 'ten hoc phan', 'ten mon', 'hoc phan', 'mon hoc', 'ten mon hoc', 'ten lop hoc phan'], credits: ['so tc', 'so tin chi', 'tin chi', 'stc', 'tc'],
    score: ['diem hp', 'diem he 10', 'diem 10', 'diem hoc phan', 'diem tong ket', 'tkhp', 'tk 10', 'tk10', 'diem tk 10', 'diem so', 'tong ket', 'diem 10 hp', 'thang 10', 'he 10', 'diem'], letter: ['diem chu', 'chu', 'xep loai chu', 'tk ch', 'tk chu', 'diem tk chu'],
};
const NAMES = { studentId: 'Mã SV', name: 'Họ tên', year: 'Năm học', term: 'Học kỳ', course: 'Tên học phần', credits: 'Số tín chỉ' };

export const norm = (v) => fold(v).replace(/[^a-z0-9]+/g, ' ').trim();

/** Dòng tiêu đề là dòng khớp nhiều tên cột nhất trong 15 dòng đầu. */
export function findHeader(rows) {
    let best = { hit: 0 };
    rows.slice(0, 15).forEach((row, at) => {
        const cells = row.map(norm);
        const map = {};
        Object.entries(COLUMNS).forEach(([key, names]) => { const i = cells.findIndex((c) => names.includes(c)); if (i >= 0) map[key] = i; });
        const hit = Object.keys(map).length;
        if (hit > best.hit) best = { hit, at, map };
    });
    return best;
}

/** Gom học phần theo sinh viên. */
export function toStudents(rows) {
    const best = findHeader(rows);
    const missing = Object.keys(NAMES).filter((k) => best.map?.[k] === undefined);
    if (best.map?.score === undefined && best.map?.letter === undefined) missing.push('mark');
    if (missing.length) throw Error(`Tệp thiếu cột: ${missing.map((k) => NAMES[k] || 'Điểm hệ 10 hoặc Điểm chữ').join(', ')}.`);
    const get = (row, key) => (best.map[key] === undefined ? '' : String(row[best.map[key]] ?? '').trim());
    const students = new Map();
    let skipped = 0;
    rows.slice(best.at + 1).forEach((row, i) => {
        const id = get(row, 'studentId');
        const year = get(row, 'year').match(/(20\d\d)\D+(20\d\d)/);
        const term = norm(get(row, 'term')).match(/he|3|2|1/)?.[0];
        const credits = Number(get(row, 'credits').replace(',', '.'));
        if (!id || !year || !term || !(credits >= 0) || !get(row, 'course')) { skipped += 1; return; }
        const type = term === '3' ? 'he' : term;
        const academicYear = `${year[1]}-${year[2]}`;
        if (!students.has(id)) students.set(id, { studentId: id, name: get(row, 'name'), className: get(row, 'className'), cohort: get(row, 'cohort'), email: get(row, 'email'), faculty: get(row, 'faculty'), courses: [] });
        const raw = get(row, 'score').replace(',', '.');
        const score10 = raw !== '' && Number(raw) >= 0 && Number(raw) <= 10 ? Number(raw) : null;
        const letterGrade = get(row, 'letter').toUpperCase();
        students.get(id).courses.push({ recordId: `f${i}`, semesterId: `${academicYear}__hk${type}`, academicYear, semesterType: type, courseCode: get(row, 'code'), courseName: get(row, 'course'), credits, score10, letterGrade, gradePoint: null, courseStatus: score10 === null && !letterGrade ? 'in_progress' : 'completed', attemptNumber: 1 });
    });
    return { students: [...students.values()], skipped };
}

export async function readTable(file) {
    if (file.size > 30 * 1024 * 1024) throw Error('Tệp quá 30 MB. Hãy xuất theo từng khoa.');
    if (/\.xls$/i.test(file.name)) throw Error('Tệp .xls đời cũ chưa đọc được. Mở bằng Excel rồi lưu dạng .xlsx.');
    return /\.xlsx$/i.test(file.name) ? parseXlsx(await file.arrayBuffer()) : parseCsv(await file.text());
}
