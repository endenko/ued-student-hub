/** Trả lời theo kịch bản của Trường: tìm trong FAQ và thủ tục, chạy ngay trên máy. */
export function fold(s) {
    return String(s || '').replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
// Có dấu thì lọc theo từ có dấu ("thì" bị bỏ, "thi" được giữ); gõ không dấu thì lọc theo dạng gộp.
const STOP_VN = new Set('là gì thì có không em mình bạn cho của và để được bị khi nào như thế ở đâu ạ à ơi với mấy bao nhiêu phải làm sao xin hỏi thầy cô trường sinh viên về một các những tôi muốn cần hay rồi vậy nếu này đó ra đi ai'.split(' '));
const STOP = new Set([...[...STOP_VN].map(fold), 'a']);
const SYN = [
    [/\bdrl\b/g, 'diem ren luyen'], [/\bktx\b/g, 'ky tuc xa'], [/\bbhyt\b/g, 'bao hiem y te'], [/\bcpa\b/g, 'diem tich luy'], [/\bgdqp\b/g, 'giao duc quoc phong'],
    [/\b(rot|truot|tach)\b/g, 'khong dat hoc lai'], [/\bbao luu\b/g, 'nghi hoc tam thoi bao luu'], [/\b(tc|tin)\b/g, 'tin chi'], [/\bhp\b/g, 'hoc phi'], [/\bcdr\b/g, 'chuan dau ra'],
    [/\bduoi hoc\b/g, 'buoc thoi hoc'],
];

const rawWords = (text) => String(text || '').normalize('NFC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export function tokens(text) {
    const raw = rawWords(text);
    const accented = raw.some((w) => fold(w) !== w);
    let s = raw.filter((w) => (accented ? !STOP_VN.has(w) : !STOP.has(w))).map(fold).join(' ');
    SYN.forEach(([re, to]) => { s = s.replace(re, to); });
    return s.split(' ').filter(Boolean);
}

export function buildIndex(faq, procedures) {
    const docs = [];
    const add = (kind, ref, title, body) => docs.push({ kind, ref, title: tokens(title), body: tokens(body), raw: new Set(rawWords(`${title} ${body}`)) });
    faq.entries.forEach((e) => add('faq', e, [e.question, ...e.variants].join(' '), e.answer));
    procedures.procedures.forEach((p) => add('procedure', p, `${p.title} ${p.keywords}`, [p.office, p.note, ...p.documents, ...p.steps].join(' ')));
    const df = new Map();
    docs.forEach((d) => new Set([...d.title, ...d.body]).forEach((t) => df.set(t, (df.get(t) || 0) + 1)));
    return { docs, idf: (t) => Math.log(1 + docs.length / (df.get(t) || 0.5)) };
}

const grams = (list) => list.slice(1).map((t, i) => `${list[i]} ${t}`);

export function search(index, query, limit = 4) {
    const list = tokens(query);
    const q = [...new Set(list)];
    if (!q.length) return [];
    const qg = grams(list);
    // Từ người hỏi gõ có dấu mà tài liệu chỉ có từ khác dấu ("giỏi" với "giới") thì gần như không tính.
    const accents = new Map(rawWords(query).filter((w) => fold(w) !== w).map((w) => [fold(w), w]));
    const best = q.reduce((a, t) => a + index.idf(t), 0);
    return index.docs.map((d) => {
        const title = new Set(d.title);
        const body = new Set(d.body);
        const pairs = new Set(grams(d.title));
        let s = 0;
        q.forEach((t) => {
            const w = accents.has(t) && !d.raw.has(accents.get(t)) ? 0.25 : 1;
            if (title.has(t)) s += index.idf(t) * w; else if (body.has(t)) s += index.idf(t) * 0.3 * w;
        });
        const hit = qg.filter((g) => pairs.has(g)).length;
        const score = (s / best) * 0.65 + (qg.length ? (hit / qg.length) * 0.35 : (s / best) * 0.35);
        return { kind: d.kind, ref: d.ref, score };
    }).filter((r) => r.score > 0.24).sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Câu hỏi về số liệu cá nhân được trả lời từ dữ liệu trong máy, không gửi đi đâu. */
export function personalIntent(query) {
    const s = fold(query);
    const mine = /\b(em|minh|toi|cua)\b/.test(s);
    if (/(hom nay|ngay mai|mai) .*(hoc|lich)|(hoc|lich) .*(hom nay|ngay mai)/.test(s)) return /mai/.test(s) ? 'tomorrow' : 'today';
    if (/(sap thi|lich thi|thi mon gi|khi nao thi)/.test(s) && !/(hoan|xem lich thi o dau)/.test(s)) return 'exams';
    if (mine && /(cpa|gpa|diem tich luy|diem trung binh)/.test(s) && /(bao nhieu|may|hien tai|xem)/.test(s)) return 'cpa';
    if (mine && /(con thieu|con bao nhieu|con may) .*(tin chi|tin)/.test(s)) return 'credits';
    if (mine && /(co bi canh bao|nguy co|rui ro)/.test(s)) return 'risk';
    return null;
}

export const CRISIS = /(tu tu|tu sat|khong muon song|muon chet|tu hai|ket thuc cuoc doi|chan song)/;
