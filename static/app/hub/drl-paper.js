/** Tờ in phiếu điểm rèn luyện: cột sinh viên tự chấm và cột lớp chấm. */
import { esc } from '../ui.js';
import { RUBRICS, scoreForm } from './drl-rubric.js';

/** cls = null khi lớp chưa chấm: để trống cột lớp cho viết tay. */
export function conductPaper({ rubric, who, term, discipline = 0, student, cls = null, reviewer = '' }) {
    const r = RUBRICS[rubric];
    const mine = scoreForm(rubric, student, discipline);
    const theirs = cls && scoreForm(rubric, cls, discipline);
    const head = '<tr><th>NỘI DUNG ĐÁNH GIÁ</th><th style="width:11%">SV tự ĐG</th><th style="width:11%">Lớp ĐG</th></tr>';
    const tables = r.groups.map((g, i) => `<tr><th colspan="3">${esc(g.title)} (${g.max} điểm)</th></tr>
        ${g.items.map((it) => `<tr><td>${esc(it.label)}${rubric === 'b01' && it.id === 'p0_5' ? ' (từ 3,2 được 4, từ 2,0 đến dưới 3,2 được 2, dưới 2,0 được 0)' : ''} <i>(${it.max} điểm)</i></td><td>${Number(student[it.id]) || 0}</td><td>${cls ? Number(cls[it.id]) || 0 : ''}</td></tr>`).join('')}
        <tr><th>Cộng mục ${i + 1}</th><th>${mine.groups[i]}</th><th>${theirs ? theirs.groups[i] : ''}</th></tr>`);
    const total = `<tr><th>Tổng số điểm</th><th>${mine.total}</th><th>${theirs ? theirs.total : ''}</th></tr>`;
    const top = `<div class="signatures"><b>ĐẠI HỌC ĐÀ NẴNG<br>TRƯỜNG ĐẠI HỌC SƯ PHẠM</b><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM<br>Độc lập – Tự do – Hạnh phúc</b></div>
        <center><h3>PHIẾU ĐÁNH GIÁ KẾT QUẢ RÈN LUYỆN CỦA SINH VIÊN</h3><b>${esc(term)}</b></center>
        <p>Họ và tên sinh viên: ${esc(who.name)} · MSSV: ${esc(who.id)}${who.dob ? ` · Ngày sinh: ${esc(who.dob)}` : ''}<br>Lớp sinh hoạt: ${esc(who.cls)} · Khoa: ${esc(who.faculty)}</p>`;
    const sign = `<div class="signatures"><div>A. Sinh viên tự xếp loại: ${mine.band}<br>Ngày … / … / …<br><b>Sinh viên</b><br><i>(Ký và ghi rõ họ tên)</i><br><br><br><br>${esc(who.name)}</div>
        <div>B. Xếp loại của tập thể lớp: ${theirs ? theirs.band : '…………'}<br>Ngày … / … / …<br><b>Lớp trưởng</b><br><i>(Ký và ghi rõ họ tên)</i><br><br><br><br>${esc(reviewer)}</div></div>
        <p>C. Ý kiến của giáo viên chủ nhiệm lớp: ............................................................................</p><hr>
        <center>Ngày … / … / …<br><b>Giáo viên chủ nhiệm</b><br><i>(Ký và ghi rõ họ tên)</i></center>`;
    return rubric === 'b01'
        ? `<section>${top}<table>${head}${tables.slice(0, 3).join('')}</table><p>${r.form}</p></section><section><table>${head}${tables.slice(3).join('')}${total}</table>${sign}</section>`
        : `<section>${top}<table>${head}${tables.join('')}${total}</table>${sign}<p>${r.form}. Trường chưa công bố mẫu phiếu mới, hãy hỏi lớp trưởng trước khi nộp.</p></section>`;
}
