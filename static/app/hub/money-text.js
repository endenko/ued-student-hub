/** Đọc số tiền viết tắt. Tách riêng để dùng được cả ở Sổ chi tiêu và Ghi nhanh. */
/** "25k", "25.000", "1tr2", "1,5 triệu" thành số đồng. Không đọc được thì trả 0. */
export function parseMoney(text) {
    const s = String(text).toLowerCase().replace(/\s|vnd|đồng|dong|đ/g, '').replace(/(\d)d$/, '$1').replace('trieu', 'tr').replace(/nghin|ngan/, 'k');
    let m = s.match(/^(\d+(?:[.,]\d+)?)(?:tr|triệu|m)(\d{0,3})$/);
    if (m) return Math.round((Number(m[1].replace(',', '.')) + (m[2] ? Number(`0.${m[2]}`) : 0)) * 1e6);
    // "1.500k" là một nghìn rưỡi nghìn đồng, dấu chấm ở đây ngăn hàng nghìn.
    m = s.match(/^(\d{1,3}(?:[.,]\d{3})+)(?:k|nghìn|ngàn)$/);
    if (m) return Number(m[1].replace(/[.,]/g, '')) * 1000;
    m = s.match(/^(\d+(?:[.,]\d+)?)(?:k|nghìn|ngàn)$/);
    if (m) return Math.round(Number(m[1].replace(',', '.')) * 1000);
    return /^\d{1,3}([.,]\d{3})+$|^\d+$/.test(s) ? Number(s.replace(/[.,]/g, '')) : 0;
}
