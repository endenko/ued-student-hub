/** Báo cáo cố vấn học tập: gom số liệu có sẵn của lớp trong một khoảng thời gian, giảng viên thêm nhận xét rồi in. */
import { formatVnNumber } from '../calc-engine.js';
import { esc, icon, renderIcons, toast } from '../ui.js';
import { localIso } from './agenda.js';
import { dateVn, hubApi, printPaper } from './data.js';
import { card, LEVELS } from './portal-ui.js';

/** Học kỳ đang diễn ra: học kỳ 1 từ tháng 8, học kỳ 2 từ tháng 1, hè từ tháng 6. Chỉ là mốc gợi ý, sửa được. */
export function termRange(today) {
    const [y, m] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
    if (m >= 8) return { name: `Học kỳ 1, năm học ${y}-${y + 1}`, from: `${y}-08-01`, to: today };
    if (m === 1) return { name: `Học kỳ 1, năm học ${y - 1}-${y}`, from: `${y - 1}-08-01`, to: today };
    if (m < 6) return { name: `Học kỳ 2, năm học ${y - 1}-${y}`, from: `${y}-01-15`, to: today };
    return { name: `Học kỳ hè, năm học ${y - 1}-${y}`, from: `${y}-06-01`, to: today };
}

const local = (iso) => (iso ? localIso(new Date(iso)) : '');

/** Chỉ đếm việc rơi vào khoảng ngày [from, to], tính theo giờ trên máy. */
export function compile({ students, cases, conduct, rolls, people, surveys, topics, className, from, to }) {
    const inside = (iso) => { const d = local(iso); return d >= from && d <= to; };
    const cls = (x) => !className || x.className === className;
    const mine = students.filter(cls);
    const levels = Object.fromEntries(Object.keys(LEVELS).map((k) => [k, mine.filter((s) => s.level === k).length]));
    const rank = Object.keys(LEVELS);
    const known = mine.filter((s) => s.before && s.before !== 'unknown' && s.level !== 'unknown');
    const talks = cases.filter(cls).map((c) => ({ ...c, msgs: (c.messages || []).filter((m) => m.role !== 'student' && !m.private && inside(m.at)) }));
    const met = talks.filter((c) => c.meeting?.state === 'done' && inside(c.meeting.at));
    const active = talks.filter((c) => c.msgs.length || inside(c.createdAt) || met.includes(c));
    const reached = new Set([...talks.filter((c) => c.msgs.length), ...met].map((c) => c.studentId));
    const need = mine.filter((s) => ['critical', 'high'].includes(s.level));
    const plan = active.flatMap((c) => c.plan || []);
    const shut = rolls.filter((r) => cls(r) && !r.open && inside(r.createdAt));
    const absent = new Map();
    shut.forEach((r) => (r.people || []).forEach((p) => { if (p.state === 'absent') absent.set(p.studentId, { name: p.name, n: (absent.get(p.studentId)?.n || 0) + 1 }); }));
    const seats = shut.reduce((n, r) => n + r.total, 0);
    const sheets = conduct.filter((c) => cls(c) && inside(c.createdAt));
    return {
        total: mine.length, levels,
        better: known.filter((s) => rank.indexOf(s.level) > rank.indexOf(s.before)).length,
        worse: known.filter((s) => rank.indexOf(s.level) < rank.indexOf(s.before)).length,
        need: need.map((s) => ({ id: s.id, name: s.name, className: s.className, level: LEVELS[s.level][0], cpa: s.cpa, debt: s.debt, reason: s.reasons?.[0] || '', reached: reached.has(s.id) })),
        talks: active.length, reached: reached.size, met: met.length, open: active.filter((c) => c.status === 'open').length,
        topics: Object.entries(topics).map(([k, label]) => [label, active.filter((c) => c.topic === k).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]),
        plan: plan.length, planDone: plan.filter((p) => p.done).length,
        rolls: shut.length, present: seats ? Math.round((shut.reduce((n, r) => n + r.present + r.excused, 0) / seats) * 100) : null,
        absent: [...absent.values()].filter((x) => x.n >= 2).sort((a, b) => b.n - a.n),
        sheets: sheets.length, approved: sheets.filter((c) => c.status === 'approved').length,
        joined: people.filter(cls).length, surveys: surveys.filter((s) => inside(s.createdAt) && (!className || s.classes.includes(className))).length,
    };
}

const NOTES = [['good', 'Nhận xét chung về lớp'], ['hard', 'Khó khăn, vướng mắc'], ['next', 'Việc sẽ làm và đề nghị với Khoa, Nhà trường']];

export async function reportTab(body, go, data, by) {
    body.innerHTML = '<div class="card" role="status">Đang gom số liệu…</div>';
    const [{ cases }, { rolls }, sum, { surveys }] = await Promise.all([hubApi('cases?all=1'), hubApi('rolls?full=1'), hubApi('events/summary'), hubApi('surveys/manage')]);
    const range = termRange(localIso(new Date()));
    const key = `advisor_report_${range.name}`;
    let notes = {};
    try { notes = JSON.parse(localStorage.getItem(key)) || {}; } catch { /* nháp hỏng thì viết lại */ }
    const v = { className: data.classes.length === 1 ? data.classes[0] : '', from: range.from, to: range.to, name: range.name };
    body.innerHTML = `<section class="card"><div class="form-grid"><div class="field"><label for="rpN">Tên kỳ báo cáo</label><input class="input" id="rpN" maxlength="80" value="${esc(v.name)}"></div>
        <div class="field"><label for="rpC">Lớp</label><select class="select" id="rpC">${data.classes.length > 1 ? '<option value="">Tất cả lớp phụ trách</option>' : ''}${data.classes.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
        <div class="field"><label for="rpF">Từ ngày</label><input class="input" type="date" id="rpF" value="${v.from}"></div><div class="field"><label for="rpT">Đến hết ngày</label><input class="input" type="date" id="rpT" value="${v.to}"></div></div></section>
        <div class="pt-split" style="margin-top:16px;"><div class="stack" id="rpBody"></div><aside class="card stack"><strong>Nhận xét của bạn</strong>${NOTES.map(([k, l]) => `<div class="field"><label for="rp-${k}">${l}</label><textarea class="textarea" id="rp-${k}" data-note="${k}" rows="4" maxlength="3000">${esc(notes[k] || '')}</textarea></div>`).join('')}
        <p class="xs muted" style="margin:0;">Nhận xét chỉ lưu trên máy này. Hệ thống không tự viết nhận xét.</p><button class="btn btn-primary" id="rpPrint">${icon('printer')} In hoặc lưu PDF</button></aside></div>`;
    let r;
    const draw = () => {
        Object.assign(v, { name: body.querySelector('#rpN').value.trim() || range.name, className: body.querySelector('#rpC').value, from: body.querySelector('#rpF').value, to: body.querySelector('#rpT').value });
        r = v.from && v.to && v.from <= v.to ? compile({ ...data, cases, rolls, people: sum.people, surveys, ...v }) : null;
        body.querySelector('#rpPrint').disabled = !r;
        const box = body.querySelector('#rpBody');
        if (!r) { box.innerHTML = '<div class="card error-strip">Ngày bắt đầu phải trước ngày kết thúc.</div>'; return; }
        const tile = (n, l) => `<div><strong class="tabular">${n}</strong><span>${l}</span></div>`;
        box.innerHTML = `${card('Học vụ', `<div class="pt-tiles">${tile(r.total, 'Sinh viên')}${tile(r.need.length, 'Cần quan tâm')}${tile(r.need.filter((s) => s.reached).length, 'Trong đó đã liên hệ')}</div>${r.need.length ? `<div class="rp-list">${r.need.map((s) => `<div class="pt-row"><span><strong>${esc(s.name)}</strong> <span class="small muted tabular">${esc(s.id)}, ${esc(s.className)}</span><br><span class="small muted">${esc(s.reason || s.level)}</span></span><span class="badge badge-${s.reached ? 'green' : 'orange'}">${s.reached ? 'Đã liên hệ' : 'Chưa liên hệ'}</span></div>`).join('')}</div>` : ''}`)}
            ${card('Tư vấn trong kỳ', `<div class="pt-tiles">${tile(r.talks, 'Cuộc tư vấn')}${tile(r.reached, 'Sinh viên được liên hệ')}${tile(r.met, 'Buổi gặp trực tiếp')}</div>${r.topics.length ? `<p class="small" style="margin:10px 0 0;">Chủ đề: ${r.topics.map(([l, n]) => `${esc(l)} ${n}`).join(', ')}.</p>` : ''}`)}
            ${card('Sinh hoạt lớp, rèn luyện, hoạt động', `<div class="pt-tiles">${tile(r.rolls, 'Buổi điểm danh')}${tile(r.present === null ? 'Chưa có' : `${r.present}%`, 'Có mặt hoặc có phép')}${tile(`${r.approved}/${r.sheets}`, 'Phiếu rèn luyện đã duyệt')}</div><p class="small" style="margin:10px 0 0;">${sum.term ? `${esc(sum.term)}: ${r.joined} sinh viên đã tham gia hoạt động. ` : ''}${r.surveys} khảo sát đã đăng.${r.absent.length ? ` Vắng từ 2 buổi: ${r.absent.map((x) => `${esc(x.name)} (${x.n})`).join(', ')}.` : ''}</p>`)}`;
    };
    body.querySelectorAll('#rpC, #rpF, #rpT').forEach((x) => { x.onchange = draw; });
    body.querySelectorAll('[data-note]').forEach((t) => { t.oninput = () => { notes[t.dataset.note] = t.value; try { localStorage.setItem(key, JSON.stringify(notes)); } catch { toast('Máy hết chỗ lưu nháp. Hãy in trước khi rời trang.', 'warning'); } }; });
    body.querySelector('#rpPrint').onclick = () => { draw(); if (r) printPaper(paper(r, { ...v, notes, by, term: sum.term, classes: data.classes }), 'Báo cáo cố vấn học tập'); };
    draw();
    renderIcons(body);
}

export function paper(r, v) {
    const table = (head, rows) => `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((x) => `<tr>${x.map((c) => `<td>${esc(String(c))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const note = (k) => (v.notes[k]?.trim() ? v.notes[k].trim().split(/\n+/).map((p) => `<p>${esc(p)}</p>`).join('') : '<p>……………………………………………………………………</p>');
    return `<table class="rp-head"><tr><td>ĐẠI HỌC ĐÀ NẴNG<br><b>TRƯỜNG ĐẠI HỌC SƯ PHẠM</b></td><td><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br><b>Độc lập - Tự do - Hạnh phúc</b></td></tr></table>
        <h2 style="text-align:center;margin:14px 0 0;">BÁO CÁO CÔNG TÁC CỐ VẤN HỌC TẬP</h2><p style="text-align:center;margin:4px 0 12px;">${esc(v.name)} (từ ${dateVn(v.from)} đến ${dateVn(v.to)})</p>
        <p>Giảng viên: <b>${esc(v.by)}</b>. Lớp: <b>${esc(v.className || v.classes.join(', '))}</b>. Sĩ số: <b>${r.total}</b>.</p>
        <h3>1. Tình hình học vụ</h3>${table(['Mức', 'Số sinh viên'], Object.entries(LEVELS).map(([k, [l]]) => [l, r.levels[k]]))}<p>So với lần nhập dữ liệu trước: ${r.better} sinh viên tốt lên, ${r.worse} sinh viên nặng hơn.</p>
        ${r.need.length ? `<h3>2. Sinh viên cần quan tâm</h3>${table(['Họ tên', 'Mã SV', 'Lớp', 'Mức', 'Tích lũy', 'Nợ (TC)', 'Trong kỳ'], r.need.map((s) => [s.name, s.id, s.className, s.level, s.cpa === null ? '' : formatVnNumber(s.cpa), s.debt, s.reached ? 'Đã liên hệ' : 'Chưa liên hệ']))}` : '<h3>2. Sinh viên cần quan tâm</h3><p>Không có sinh viên ở mức khẩn hoặc cao.</p>'}
        <h3>3. Tư vấn, hỗ trợ</h3><p>${r.talks} cuộc tư vấn với ${r.reached} sinh viên được liên hệ, ${r.met} buổi gặp trực tiếp, ${r.open} cuộc còn đang mở. Đã giao ${r.plan} việc, xong ${r.planDone} việc.${r.topics.length ? ` Chủ đề: ${r.topics.map(([l, n]) => `${esc(l)} (${n})`).join(', ')}.` : ''}</p>
        <h3>4. Sinh hoạt lớp, rèn luyện, hoạt động</h3><p>${r.rolls} buổi có điểm danh${r.present === null ? '' : `, tỷ lệ có mặt hoặc có phép ${r.present}%`}.${r.absent.length ? ` Vắng từ 2 buổi: ${r.absent.map((x) => `${esc(x.name)} (${x.n} buổi)`).join(', ')}.` : ''} Phiếu rèn luyện: duyệt ${r.approved} trên ${r.sheets} phiếu.${v.term ? ` ${esc(v.term)}: ${r.joined} sinh viên đã tham gia hoạt động.` : ''}</p>
        ${NOTES.map(([k, l], i) => `<h3>${i + 5}. ${l}</h3>${note(k)}`).join('')}
        <div class="signatures"><p><b>Trưởng khoa</b><br>(Ký, ghi rõ họ tên)</p><p>Đà Nẵng, ngày …… tháng …… năm ………<br><b>Cố vấn học tập</b><br>(Ký, ghi rõ họ tên)<br><br><br><br>${esc(v.by)}</p></div>`;
}
