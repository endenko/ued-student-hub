/** Gộp dữ liệu hai máy. Chỉ tính toán, không chạm IndexedDB hay mạng. */
export const SKIP = new Set(['inbox', 'ocr_jobs', 'risk_alerts', 'courses']);
const OWN_SETTINGS = new Set(['main', 'sync', 'programs-cache', 'news-cache']);
const KEEP_GONE = 180 * 86400000;

/** Giao diện, thông báo và bộ nhớ đệm là chuyện riêng của từng máy. */
export const shared = (store, id) => !SKIP.has(store) && !(store === 'app_settings' && OWN_SETTINGS.has(id));

/** Ảnh ghi chú nặng nên ở lại máy đã chụp, máy khác chỉ biết là có ảnh. */
export function lite(store, row) {
    if (store !== 'course_notes' || !row.photo) return row;
    const { photo, ...rest } = row;
    return { ...rest, photo: '', photoOn: true };
}

const text = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? `[${v.map(text)}]` : `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${k}:${text(v[k])}`)}}`) : JSON.stringify(v) ?? 'null');
/** Dấu của nội dung, không tính giờ sửa: nhiều chỗ ghi lại y nguyên một bản ghi, như vậy không phải là sửa. */
export function mark(row) {
    const s = text({ ...row, updatedAt: 0, createdAt: 0 });
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const fold = (s) => String(s ?? '').trim().toLowerCase();

/** Hai máy nhập cùng một môn thì mã bản ghi khác nhau. Nhận ra nhau qua nội dung để khỏi thành hai dòng. */
function likeness(store, r) {
    const pick = { student_courses: [r.semesterId, r.courseCode || r.courseName, r.attemptNumber || 1], timetables: [r.semesterId, r.courseName, r.weekday, r.startTime],
        examinations: [r.courseName, r.examDate, r.examType], reminders: [r.title, r.dueDate], expenses: [r.date, r.amount, r.note], activities: [r.title, r.date, r.org] }[store];
    return pick ? pick.map(fold).join('|') : null;
}

/**
 * local, remote.rows: { kho: [bản ghi] }; keys: { kho: tên khóa }; base: { "kho/mã": dấu nội dung ở lần đồng bộ trước }.
 * join: lần đầu máy này vào. Khi đó bản trên tài khoản thắng, vì hồ sơ trống vừa tạo trên máy mới luôn có giờ sửa muộn hơn.
 */
export function merge({ local, base = {}, remote, keys, join = false, now = Date.now() }) {
    const rows = {}, gone = {}, put = [], drop = [];
    let push = !remote;
    for (const [k, at] of Object.entries(remote?.gone || {})) if (now - Date.parse(at) < KEEP_GONE) gone[k] = at;
    for (const store of Object.keys(keys)) {
        if (SKIP.has(store)) continue;
        const key = keys[store];
        const mine = new Map((local[store] || []).filter((r) => shared(store, r[key])).map((r) => [String(r[key]), r]));
        const theirs = new Map((remote?.rows?.[store] || []).filter((r) => shared(store, r[key])).map((r) => [String(r[key]), r]));
        const out = rows[store] = [];
        const twins = new Map();
        if (join) for (const r of theirs.values()) { const k = likeness(store, r); if (k) twins.set(k, r); }
        const take = (r, had) => { out.push(r); put.push({ store, row: r.photoOn && had?.photo ? { ...r, photo: had.photo } : r, was: had?.updatedAt }); };
        for (const [id, r] of mine) {
            const k = `${store}/${id}`;
            const small = lite(store, r);
            const other = theirs.get(id);
            const edited = mark(small) !== base[k];
            if (other) {
                if (mark(small) === mark(other)) { out.push(other); continue; }
                if (join || !edited || (mark(other) !== base[k] && other.updatedAt > r.updatedAt)) take(other, r);
                else { out.push(small); push = true; }
                continue;
            }
            const twin = join && !theirs.has(id) && twins.get(likeness(store, r));
            if (twin) {
                // Giữ dòng trên tài khoản, điền thêm ô nào nó còn trống.
                const extra = Object.entries(small).filter(([f, v]) => v !== '' && v != null && (twin[f] === '' || twin[f] == null));
                if (extra.length) { Object.assign(twin, Object.fromEntries(extra), { updatedAt: new Date(now).toISOString() }); push = true; }
                drop.push({ store, id: r[key], was: r.updatedAt });
                continue;
            }
            if (gone[k] && (!edited || gone[k] > r.updatedAt)) { drop.push({ store, id: r[key], was: r.updatedAt }); continue; }
            delete gone[k];
            out.push(join && r.isCurrent && theirs.size ? { ...small, isCurrent: false } : small);
            if (join && r.isCurrent && theirs.size) put.push({ store, row: { ...r, isCurrent: false }, was: r.updatedAt });
            push = true;
        }
        for (const [id, r] of theirs) {
            if (mine.has(id)) continue;
            const k = `${store}/${id}`;
            if (base[k] && mark(r) === base[k]) { gone[k] = new Date(now).toISOString(); push = true; } else take(r);
        }
        // Hai máy cùng chuyển học kỳ thì chỉ giữ một học kỳ hiện tại, lấy lần đổi sau.
        const on = out.filter((r) => r.isCurrent === true).sort((a, b) => String(b.updatedAt).localeCompare(a.updatedAt));
        for (const r of on.slice(1)) {
            const next = { ...r, isCurrent: false };
            out[out.indexOf(r)] = next;
            const p = put.find((x) => x.store === store && x.row[key] === r[key]);
            if (p) p.row = { ...p.row, isCurrent: false }; else put.push({ store, row: next, was: mine.get(String(r[key]))?.updatedAt });
            push = true;
        }
    }
    const stamps = {};
    for (const [store, list] of Object.entries(rows)) for (const r of list) stamps[`${store}/${r[keys[store]]}`] = mark(r);
    return { state: { rows, gone }, put, drop, push, stamps };
}
