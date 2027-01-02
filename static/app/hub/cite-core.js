/** Trích dẫn tài liệu theo APA hoặc IEEE như Phụ lục III của Trường ĐH Sư phạm, ĐH Đà Nẵng
 *  (hướng dẫn cho đề tài cấp Trường, kh-htqt.ued.udn.vn, xem ngày 03/01/2027). Chỉ tính toán. */
export const CITE_SOURCE = 'https://kh-htqt.ued.udn.vn/uploads/news/2023_05/221116-bieu-mau-phu-luc-3_1.docx';
const P = { publisher: ['Nhà xuất bản', 'Nxb Giáo dục Việt Nam'], city: ['Nơi xuất bản', 'Hà Nội'], pages: ['Trang', '45-60'] };
/** Ô cần điền của từng loại: [mã, nhãn, ví dụ]. */
export const TYPES = {
    book: { name: 'Sách, giáo trình', title: 'Tên sách', fields: [['publisher', ...P.publisher], ['city', ...P.city], ['edition', 'Lần xuất bản', '2']] },
    chapter: { name: 'Chương trong sách', title: 'Tên chương', fields: [['editors', 'Chủ biên', 'Trần Thị Bình'], ['inside', 'Tên sách', ''], ['pages', ...P.pages], ['publisher', ...P.publisher], ['city', ...P.city]] },
    article: { name: 'Bài tạp chí', title: 'Tên bài', fields: [['inside', 'Tên tạp chí', 'Tạp chí Giáo dục'], ['volume', 'Tập', '24'], ['issue', 'Số', '3'], ['pages', ...P.pages], ['doi', 'DOI', '10.1234/abc']] },
    conference: { name: 'Bài kỷ yếu hội thảo', title: 'Tên bài', fields: [['inside', 'Tên kỷ yếu', 'Kỷ yếu Hội thảo quốc gia'], ['city', 'Nơi tổ chức', 'Đà Nẵng'], ['pages', ...P.pages], ['publisher', ...P.publisher]] },
    thesis: { name: 'Luận văn, luận án, khóa luận', title: 'Tên đề tài', fields: [['degree', 'Loại', 'Luận văn Thạc sĩ'], ['publisher', 'Nơi đào tạo', 'Trường Đại học Sư phạm, Đại học Đà Nẵng']] },
    news: { name: 'Bài báo', title: 'Tên bài', fields: [['inside', 'Tên tờ báo', 'Báo Giáo dục và Thời đại'], ['date', 'Ngày đăng', ''], ['pages', 'Trang', '5']] },
    web: { name: 'Trang web, văn bản trên mạng', title: 'Tên tài liệu', fields: [['url', 'Địa chỉ', 'https://'], ['seen', 'Ngày truy cập', '']] },
};
const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const SURNAMES = new Set('nguyen tran le pham hoang huynh phan vu vo dang bui do ho ngo duong ly dinh trinh doan mai dao lam truong ha cao luong luu chau ta phung to quach thai tang tong kieu nghiem van la mac chu cu khuong trieu quan dam ong giap bach ton lu diep au ninh tu than thach kim'.split(' '));
const ORG = /^(bộ|trường|sở|viện|ủy ban|uỷ ban|chính phủ|quốc hội|thủ tướng|ban|cục|tổng cục|hội|trung tâm|đại học|liên|unesco|oecd|world|ministry|university|department)(\s|$)/iu;
const initials = (words) => words.map((w) => `${w[0].toUpperCase()}.`);

/** Mỗi dòng một tác giả. Người Việt giữ tên, người nước ngoài giữ họ, cơ quan giữ nguyên. "Smith, John" là họ trước. */
export function person(line) {
    const t = String(line || '').replace(/\s+/g, ' ').trim();
    if (!t) return null;
    if (ORG.test(t) || /^[A-Z]{3,}$/.test(t)) return { org: true, main: t, rest: [] };
    if (t.includes(',')) { const [last, first = ''] = t.split(',').map((x) => x.trim()); return { main: last, rest: initials(first.split(/[\s.]+/).filter(Boolean)), foreign: true }; }
    const w = t.split(' ');
    if (w.length === 1) return { org: true, main: t, rest: [] };
    if (SURNAMES.has(plain(w[0]))) return { main: w.at(-1), rest: initials(w.slice(0, -1)) };
    return { main: w.at(-1), rest: initials(w.slice(0, -1).flatMap((x) => x.split('.').filter(Boolean))), foreign: true };
}
const people = (text) => String(text || '').split('\n').map(person).filter(Boolean);
const apaName = (p) => (p.org ? p.main : `${p.main}, ${p.rest.join(' ')}`);
const ieeeName = (p) => (p.org ? p.main : `${p.rest.join('')} ${p.main}`);
/** Từ sáu tác giả: ba người đầu, dấu ba chấm, người cuối. */
function joined(list, name, and) {
    if (list.length > 5) return `${list.slice(0, 3).map(name).join(', ')}, … ${name(list.at(-1))}`;
    return list.length < 2 ? list.map(name).join('') : `${list.slice(0, -1).map(name).join(', ')}${and}${name(list.at(-1))}`;
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const day = (iso) => (/^\d{4}-\d\d-\d\d$/.test(iso || '') ? iso.split('-').map(Number).reverse().join('/') : '');
const end = (s) => (/[.?!…]$/.test(s.replace(/<[^>]+>/g, '')) ? s : `${s}.`);
const pub = (s) => [s.city, s.publisher].filter(Boolean).map(esc).join(': ');
const pages = (p) => esc(String(p || '').replace(/^\s*(tr|trang|pp?)\s*\.?\s*/i, '').replace(/\s*[-–]\s*/g, '-'));

/** Một dòng trong danh mục, dạng HTML có in nghiêng. */
export function entry(s, style = 'apa', no = 1) {
    const a = people(s.authors);
    const t = esc((s.title || '').trim().replace(/\.$/, ''));
    const year = esc(s.year || 'không năm');
    const i = (x) => `<i>${x}</i>`;
    if (style === 'ieee') {
        const who = a.length ? `${esc(joined(a, ieeeName, ' và '))}, ` : '';
        const q = `“${t},”`;
        const body = {
            book: () => `${who}${i(t)}${s.edition ? `, tái bản lần ${esc(s.edition)}` : ''}. ${[pub(s), year].filter(Boolean).join(', ')}`,
            chapter: () => `${who}${q} trong ${i(esc(s.inside))}${s.editors ? `, ${esc(joined(people(s.editors), ieeeName, ' và '))}, Chủ biên` : ''}. ${[pub(s), year, s.pages && `tr. ${pages(s.pages)}`].filter(Boolean).join(', ')}`,
            article: () => `${who}${q} ${[i(esc(s.inside)), s.volume && `tập ${esc(s.volume)}`, s.issue && `số ${esc(s.issue)}`, s.pages && `tr. ${pages(s.pages)}`, year].filter(Boolean).join(', ')}${s.doi ? `. DOI: ${esc(s.doi)}` : ''}`,
            conference: () => `${who}${q} trong ${[i(esc(s.inside)), esc(s.city), esc(s.publisher), year, s.pages && `tr. ${pages(s.pages)}`].filter(Boolean).join(', ')}`,
            thesis: () => `${who}${q} ${[esc(s.degree), esc(s.publisher), year].filter(Boolean).join(', ')}`,
            news: () => `${who}${q} ${[i(esc(s.inside)), s.pages && `tr. ${pages(s.pages)}`, day(s.date) || year].filter(Boolean).join(', ')}`,
            web: () => `${who}“${t},” ${year}. [Trực tuyến]${s.url ? `. Địa chỉ: ${esc(s.url)}` : ''}${day(s.seen) ? `. [Truy cập ${day(s.seen)}]` : ''}`,
        }[s.type || 'book']();
        return `[${no}] ${end(body)}`;
    }
    const who = a.length ? `${end(esc(joined(a, apaName, ', & ')))} (${s.type === 'news' && day(s.date) ? `${year}, tháng ${Number(s.date.slice(5, 7))} ngày ${Number(s.date.slice(8))}` : year}). ` : '';
    // Không có tác giả thì tên tài liệu đứng đầu, năm theo sau.
    const head = (x) => (a.length ? `${who}${x}` : `${x} (${year})`);
    const range = s.pages ? ` (tr. ${pages(s.pages)})` : '';
    const body = {
        book: () => `${head(`${i(t)}${s.edition ? ` (tái bản lần ${esc(s.edition)})` : ''}`)}. ${pub(s)}`,
        chapter: () => `${head(t)}. Trong ${s.editors ? `${esc(joined(people(s.editors), apaName, ', & '))} (Chủ biên), ` : ''}${i(esc(s.inside))}${range}. ${pub(s)}`,
        article: () => `${head(t)}. ${i([esc(s.inside), esc(s.volume)].filter(Boolean).join(', '))}${s.issue ? `${s.volume ? '' : ', '}(${esc(s.issue)})` : ''}${s.pages ? `, ${pages(s.pages)}` : ''}${s.doi ? `. DOI: ${esc(s.doi)}` : ''}`,
        conference: () => `${head(t)}. ${i([s.inside, s.city, s.year].filter(Boolean).map(esc).join(', '))}${range}${s.publisher ? `. ${pub(s)}` : ''}`,
        thesis: () => `${head(i(t))} (${[s.degree, s.publisher].filter(Boolean).map(esc).join(', ')})`,
        news: () => `${head(t)}. ${i(esc(s.inside))}${s.pages ? `, ${pages(s.pages)}` : ''}`,
        web: () => [head(i(t)), [day(s.seen) && `Truy cập ${day(s.seen)}`, s.url && `${day(s.seen) ? 'từ' : 'Từ'} ${esc(s.url)}`].filter(Boolean).join(', ')].filter(Boolean).join('. '),
    }[s.type || 'book']();
    const text = body.replace(/\.\s*$/, '').replace(/\s*\(\)/g, '');
    return s.type === 'web' || (s.type === 'article' && s.doi) ? text : end(text);
}

/** Chỗ ghi trong bài: (Hùng, 2020), (Liệu & Tuấn, 2005), (Liên và nnk., 1999) hoặc [3]. */
export function inText(s, style = 'apa', no = 1) {
    if (style === 'ieee') return `[${no}]`;
    const a = people(s.authors);
    const year = s.year || 'không năm';
    if (!a.length) return `(${(s.title || '').trim().split(/\s+/).slice(0, 5).join(' ')}, ${year})`;
    return `(${a.length > 2 ? `${a[0].main} và nnk.` : a.map((p) => p.main).join(' & ')}, ${year})`;
}

/** APA xếp theo chữ cái đầu, IEEE theo thứ tự xuất hiện trong bài. */
export function bibliography(list, style = 'apa') {
    const key = (s) => people(s.authors)[0]?.main || s.title || '';
    const rows = style === 'ieee' ? [...list].sort((a, b) => (a.order || 0) - (b.order || 0)) : [...list].sort((a, b) => key(a).localeCompare(key(b), 'vi') || String(a.year).localeCompare(String(b.year)));
    return rows.map((s, i) => ({ source: s, html: entry(s, style, i + 1), cite: inText(s, style, i + 1) }));
}
export const flat = (html) => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
