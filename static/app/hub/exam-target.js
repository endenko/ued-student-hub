/** Điểm thi cần đạt cho từng mức điểm chữ. Số nguyên ×100 để không lệch dấu phẩy động. */
import { bandsForRule } from '../calc-engine.js';

/** parts: [{name, weight (%), score|null}], examWeight (%) */
export function examTargets(parts, examWeight, rule = 'qd1586') {
    const w = parts.reduce((a, p) => a + Number(p.weight || 0), 0) + Number(examWeight || 0);
    if (Math.round(w) !== 100) return { error: `Tổng trọng số đang là ${Math.round(w)}%, cần đúng 100%.` };
    if (!(examWeight > 0)) return { error: 'Trọng số thi phải lớn hơn 0.' };
    const known = parts.filter((p) => p.score !== null && p.score !== '' && p.score !== undefined);
    if (known.some((p) => !(Number(p.score) >= 0 && Number(p.score) <= 10))) return { error: 'Điểm thành phần phải từ 0 đến 10.' };
    const missing = parts.filter((p) => !known.includes(p) && Number(p.weight) > 0).map((p) => p.name);
    // Phần chưa có điểm được giả định bằng điểm thi, nên "exam" là mức trung bình cần giữ ở mọi phần còn lại.
    const open = Math.round(examWeight) + parts.filter((p) => missing.includes(p.name)).reduce((a, p) => a + Math.round(Number(p.weight)), 0);
    // điểm ×10, trọng số nguyên -> tổng thang 0..10000
    const base = known.reduce((a, p) => a + Math.round(Number(p.score) * 10) * Math.round(Number(p.weight)), 0);
    const rows = bandsForRule(rule).filter(([l]) => l !== 'F').map(([letter, min10x, pts]) => {
        let exam = null;
        for (let e = 0; e <= 100; e += 1) {
            if (Math.floor((base + e * open) / 100 + 0.5) >= min10x) { exam = e / 10; break; }
        }
        return { letter, min: min10x / 10, points: pts / 10000, exam, ok: exam !== null };
    });
    return { rows, missing, base: base / 1000 };
}
