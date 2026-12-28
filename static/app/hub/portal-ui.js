/** Mảnh giao diện dùng chung cho cổng Giảng viên và Nhà trường. */
import { esc, icon } from '../ui.js';

export const LEVELS = {
    critical: ['Khẩn', 'red'], high: ['Cao', 'orange'], medium: ['Để ý', 'yellow'], ok: ['Bình thường', 'green'], unknown: ['Thiếu dữ liệu', 'muted'],
};
export const levelBadge = (l) => `<span class="badge badge-${LEVELS[l][1]}">${LEVELS[l][0]}</span>`;

export const empty = (title, text) => `<div class="empty-state" style="padding:22px 12px;"><h4>${esc(title)}</h4><p style="margin:0;">${esc(text)}</p></div>`;

export const card = (title, body, action = '', cls = '') => `<section class="card pt-card ${cls}"><div class="card-title"><span>${esc(title)}</span>${action}</div>${body}</section>`;

/** Thanh ngang: nhãn, thanh, con số. Mỗi dòng có chữ và số nên không phải đọc bằng màu. */
export function barRows(rows, { suffix = '' } = {}) {
    const max = Math.max(1, ...rows.map((r) => r.value));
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

const MEETING = { proposed: ['Chờ sinh viên trả lời', 'orange'], accepted: ['Sinh viên đã nhận', 'green'], declined: ['Sinh viên xin đổi giờ', 'red'] };
export const meetingLine = (m) => (m ? `<div class="pt-meet">${icon('calendar-clock')}<span><strong>${whenVn(m.at)}</strong><br>${esc(m.place)}</span><span class="badge badge-${MEETING[m.state][1]}">${MEETING[m.state][0]}</span></div>` : '');

export const thread = (messages, mine) => `<div class="pt-thread">${messages.map((m) => `<div class="msg ${m.private ? 'pt-private' : ''} ${(m.role === 'student') === (mine === 'student') ? 'me' : ''}"><div class="msg-body">${esc(m.text)}</div><span class="xs muted">${m.private ? 'Ghi chú riêng, sinh viên không thấy. ' : ''}${esc(m.by)}, ${whenVn(m.at)}</span></div>`).join('')}</div>`;

export function errorCard(root, e) {
    root.innerHTML = `<div class="card error-strip">${esc(e.message)}</div>`;
}
