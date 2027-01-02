/** Mảnh giao diện dùng chung cho cổng Giảng viên và Nhà trường. */
import { esc, icon } from '../ui.js';

export const LEVELS = {
    critical: ['Khẩn', 'red'], high: ['Cao', 'orange'], medium: ['Để ý', 'yellow'], ok: ['Bình thường', 'green'], unknown: ['Thiếu dữ liệu', 'muted'],
};
export const levelBadge = (l) => `<span class="badge badge-${LEVELS[l][1]}">${LEVELS[l][0]}</span>`;

export const empty = (title, text) => `<div class="empty-state" style="padding:22px 12px;"><h4>${esc(title)}</h4><p style="margin:0 auto;">${esc(text)}</p></div>`;

export const card = (title, body, action = '', cls = '') => `<section class="card pt-card ${cls}"><div class="card-title"><span>${esc(title)}</span>${action}</div>${body}</section>`;

/** Thanh ngang: nhãn, thanh, con số. Mỗi dòng có chữ và số nên không phải đọc bằng màu. */
export function barRows(rows, { suffix = '' } = {}) {
    const max = suffix === '%' ? 100 : Math.max(1, ...rows.map((r) => r.value));
    return `<div class="pt-bars" role="table">${rows.map((r) => `<div class="pt-bar" role="row" tabindex="0" ${r.tip ? `data-tip="${esc(r.tip)}"` : ''}><span role="cell" class="pt-bar-label">${esc(r.label)}</span><span class="pt-bar-track"><i style="width:${(r.value / max) * 100}%;${r.color ? `background:var(--st-${r.color});` : ''}"></i></span><strong role="cell" class="tabular">${r.value}${suffix}</strong></div>`).join('')}</div>`;
}

export function levelRows(levels) {
    return barRows(Object.entries(LEVELS).map(([k, [label]]) => ({ label, value: levels[k] || 0, color: k })));
}

/** Cột theo tuần, một dãy số. Ghi số ở cột cao nhất và cột cuối, còn lại xem khi trỏ vào hoặc mở bảng. */
export function weekColumns(weeks, unit) {
    const max = Math.max(1, ...weeks.map((w) => w.count));
    const peak = weeks.findIndex((w) => w.count === max);
    const day = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
    return `<div class="pt-cols" role="img" aria-label="${esc(weeks.map((w) => `tuần từ ${day(w.start)}: ${w.count}`).join(', '))}">${weeks.map((w, i) => `<div class="pt-col" tabindex="0" data-tip="Tuần từ ${day(w.start)}: ${w.count} ${unit}"><b class="tabular">${w.count && (i === peak || i === weeks.length - 1) ? w.count : ''}</b><i style="height:${(w.count / max) * 120}px"></i><span class="tabular">${day(w.start)}</span></div>`).join('')}</div>
        <details class="small"><summary>Xem dạng bảng</summary><table class="data-table"><thead><tr><th>Tuần từ</th><th>Số ${unit}</th></tr></thead><tbody>${weeks.map((w) => `<tr><td>${day(w.start)}</td><td class="tabular">${w.count}</td></tr>`).join('')}</tbody></table></details>`;
}

export const kpi = (label, value, sub, name, attrs = '') => `<button class="kpi-card pt-kpi" ${attrs}><span class="kpi-label">${icon(name)} ${esc(label)}</span><span class="kpi-val tabular">${esc(value)}</span><span class="kpi-sub">${esc(sub)}</span></button>`;

export const whenVn = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return `${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;
};

const MEETING = { proposed: ['Chờ sinh viên trả lời', 'orange'], accepted: ['Sinh viên đã nhận', 'green'], declined: ['Sinh viên xin đổi giờ', 'red'], done: ['Đã gặp', 'green'], missed: ['Sinh viên không đến', 'red'], cancelled: ['Đã hủy lịch', 'muted'] };
/** Lịch còn hiệu lực: chưa gặp, chưa hủy. */
export const meetingLive = (m) => Boolean(m) && ['proposed', 'accepted', 'declined'].includes(m.state);
export const meetingLine = (m) => (m ? `<div class="pt-meet">${icon('calendar-clock')}<span><strong>${whenVn(m.at)}</strong><br>${esc(m.place)}</span><span class="badge badge-${MEETING[m.state][1]}">${MEETING[m.state][0]}</span></div>` : '');

export const thread = (messages, mine) => `<div class="pt-thread">${messages.map((m) => `<div class="msg ${m.private ? 'pt-private' : ''} ${(m.role === 'student') === (mine === 'student') ? 'me' : ''}"><div class="msg-body">${esc(m.text)}</div><span class="xs muted">${m.private ? 'Ghi chú riêng, sinh viên không thấy. ' : ''}${esc(m.by)}, ${whenVn(m.at)}</span></div>`).join('')}</div>`;

export const SHEET = { sent: ['Chờ lớp chấm', 'muted'], reviewed: ['Chờ giảng viên duyệt', 'orange'], returned: ['Đã trả lại lớp', 'red'], approved: ['Đã duyệt', 'green'] };
export const sheetBadge = (s) => `<span class="badge badge-${SHEET[s.status][1]}">${SHEET[s.status][0]}</span>${s.verified ? '' : ' <span class="badge badge-yellow" title="Người gửi chưa đăng nhập nên tên và mã sinh viên là tự khai">Tự khai</span>'}`;

export const noticeLine = (n, canDelete = false) => `<article class="pt-notice"><div class="row-between"><strong>${esc(n.title)}</strong>${n.expired ? '<span class="badge badge-muted">Đã hết hạn</span>' : ''}${canDelete ? `<button class="btn btn-sm btn-outline" data-del="${n.id}">Xóa</button>` : ''}</div>${n.text ? `<p>${esc(n.text)}</p>` : ''}<span class="xs muted">${n.to ? `Gửi riêng ${esc(n.toName)}` : n.forLecturers ? 'Chỉ giảng viên' : n.className ? `Lớp ${esc(n.className)}` : 'Toàn trường'}, ${esc(n.by)}, ${whenVn(n.createdAt)}${n.until ? `. Hiện đến hết ngày ${n.until.split('-').reverse().join('/')}` : ''}</span></article>`;
export const untilField = () => `<div class="field"><label for="nu">Hiện đến hết ngày, để trống nếu không giới hạn</label><input class="input" type="date" id="nu" name="until" min="${new Date().toLocaleDateString('sv-SE')}"></div>`;

export function errorCard(root, e) {
    root.innerHTML = `<div class="card error-strip">${esc(e.message)}</div>`;
}
