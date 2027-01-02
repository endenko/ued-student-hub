/** Điểm thi cần đạt cho từng mức điểm chữ. Điểm ×100 và trọng số ×100 là số nguyên để không lệch dấu phẩy động. */
import { bandsForRule } from '../calc-engine.js';

/** parts: [{name, weight (%), score|null}], examWeight (%) */
export function examTargets(parts, examWeight, rule = 'qd1586') {
    const w = parts.reduce((a, p) => a + Number(p.weight || 0), 0) + Number(examWeight || 0);
    if (Math.round(w * 100) !== 10000) return { error: `Tổng trọng số đang là ${String(Math.round(w * 100) / 100).replace('.', ',')}%, cần đúng 100%.` };
    if (!(examWeight > 0)) return { error: 'Trọng số thi phải lớn hơn 0.' };
    const known = parts.filter((p) => p.score !== null && p.score !== '' && p.score !== undefined);
    if (known.some((p) => !(Number(p.score) >= 0 && Number(p.score) <= 10))) return { error: 'Điểm thành phần phải từ 0 đến 10.' };
    const missing = parts.filter((p) => !known.includes(p) && Number(p.weight) > 0).map((p) => p.name);
    // Phần chưa có điểm được giả định bằng điểm thi, nên "exam" là mức trung bình cần giữ ở mọi phần còn lại.
    const x100 = (v) => Math.round(Number(v) * 100);
    const open = x100(examWeight) + parts.filter((p) => !known.includes(p)).reduce((a, p) => a + x100(p.weight || 0), 0);
    // điểm ×100, trọng số ×100 -> tổng thang 0..10.000.000
    const base = known.reduce((a, p) => a + x100(p.score) * x100(p.weight || 0), 0);
    const rows = bandsForRule(rule).filter(([l]) => l !== 'F').map(([letter, min10x, pts]) => {
        let exam = null;
        for (let e = 0; e <= 100; e += 1) {
            if (Math.floor((base + e * 10 * open) / 100000 + 0.5) >= min10x) { exam = e / 10; break; }
        }
        return { letter, min: min10x / 10, points: pts / 10000, exam, ok: exam !== null };
    });
    return { rows, missing, base: base / 1e6 };
}
