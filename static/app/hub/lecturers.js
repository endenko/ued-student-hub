/** Danh bạ thầy cô: email, số điện thoại, hướng nghiên cứu. Gộp người có tài khoản thật với danh sách mẫu. */
import { esc, icon, renderIcons } from '../ui.js';
import { hubApi, loadLecturers } from './data.js';
import { copyText, plain } from './doc-out.js';
import { empty } from './portal-ui.js';
import { getSession } from './session.js';

export const fullName = (x) => `${x.degree ? `${x.degree.replace(/\.$/, '')}. ` : ''}${x.name}`;
const fold = (s) => plain(s).toLowerCase();

/** Người có tài khoản đứng trước vì nhận được đề tài ngay trong app. real: đọc được danh bạ thật hay chưa. */
export async function directory() {
    const sample = (await loadLecturers()).lecturers;
    if (!getSession()) return { rows: sample, real: false };
    try { return { rows: [...(await hubApi('mentors')).mentors, ...sample], real: true }; } catch { return { rows: sample, real: false }; }
}

export const places = (x) => (!x.accepting ? ['Chưa nhận thêm', 'muted'] : x.max ? [`Còn nhận ${x.max - x.taken} đề tài`, 'green'] : ['Đang nhận đề tài', 'green']);

export const contactRow = (x) => `<div class="lc-ways">${x.phone ? `<a class="btn btn-outline btn-sm" href="tel:${esc(x.phone.replace(/[^\d+]/g, ''))}" aria-label="Gọi ${esc(x.name)}">${icon('phone')} ${esc(x.phone)}</a>` : ''}${x.email ? `<span><a class="btn btn-outline btn-sm" href="mailto:${esc(x.email)}" aria-label="Gửi email cho ${esc(x.name)}">${icon('mail')} ${esc(x.email)}</a><button type="button" class="btn btn-outline btn-icon btn-sm" data-copy="${esc(x.email)}" aria-label="Chép email của ${esc(x.name)}">${icon('copy')}</button></span>` : ''}${x.phone || x.email ? '' : '<span class="small muted">Thầy cô chưa ghi email và số điện thoại.</span>'}</div>`;
export const wireContacts = (box) => box.querySelectorAll('[data-copy]').forEach((b) => { b.onclick = () => copyText(b.dataset.copy, 'Đã chép email.'); });

const cardOf = (x) => `<article class="card lc-card"><div class="row-between"><div><strong>${esc(fullName(x))}</strong>${x.unit ? `<br><span class="small muted">${/^khoa/i.test(x.unit) ? '' : 'Khoa '}${esc(x.unit)}</span>` : ''}</div><span class="badge badge-${x.sample ? 'yellow' : 'blue'}">${x.sample ? 'Mẫu' : 'Có trên app'}</span></div>
    ${x.topics.length ? `<div class="lc-tags">${x.topics.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
    ${x.office || x.note ? `<p class="small" style="margin:0;">${[x.office, x.note].filter(Boolean).map((s) => esc(s.replace(/[.\s]+$/, ''))).join('. ')}.</p>` : ''}${contactRow(x)}
    <div class="row-between"><span class="badge badge-${places(x)[1]}">${places(x)[0]}</span><button class="btn btn-sm ${x.accepting ? 'btn-primary' : 'btn-soft'}" data-send="${esc(x.id)}" ${x.accepting ? '' : 'disabled'}>${icon('send')} Gửi đề tài</button></div></article>`;

/** params.id: đề tài đang chờ chọn người nhận. */
export async function renderLecturers(root, navigate, params = {}) {
    const { rows, real } = await directory();
    const units = [...new Set(rows.map((x) => x.unit).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
    root.innerHTML = `<section class="hero-blue"><h1 class="hero-title">Danh bạ thầy cô</h1><p class="small" style="margin:6px 0 0;opacity:.92;">${params.id ? 'Chọn người bạn muốn gửi đề tài.' : 'Tìm theo tên, khoa hoặc hướng nghiên cứu, rồi gọi, viết email hoặc gửi đề tài.'}</p></section>
        <div class="warn-strip" style="margin-bottom:12px;">${icon('info')}<span>Thẻ ghi <strong>Mẫu</strong> là dữ liệu bịa để thử, gọi hoặc gửi email sẽ không tới ai.${real ? '' : ' Đăng nhập để thấy thầy cô đã có tài khoản.'}</span></div>
        <section class="card lc-find"><input class="input" type="search" id="lcQ" placeholder="Dạy học dự án" aria-label="Tìm thầy cô"><select class="select" id="lcU" aria-label="Khoa"><option value="">Mọi khoa</option>${units.map((u) => `<option>${esc(u)}</option>`).join('')}</select><label class="chip"><input type="checkbox" id="lcO"> Còn nhận đề tài</label></section>
        <p class="small muted" id="lcN" role="status" style="margin:12px 2px;"></p><div class="grid grid-2" id="lcList" style="gap:12px;"></div>`;
    const $ = (s) => root.querySelector(s);
    const draw = () => {
        const words = fold($('#lcQ').value).split(/\s+/).filter(Boolean);
        const list = rows.filter((x) => (!$('#lcU').value || x.unit === $('#lcU').value) && (!$('#lcO').checked || x.accepting) && words.every((w) => fold(`${x.name} ${x.unit} ${x.topics.join(' ')}`).includes(w)));
        $('#lcN').textContent = `${list.length} thầy cô`;
        $('#lcList').innerHTML = list.map(cardOf).join('') || empty('Không tìm thấy', 'Thử từ ngắn hơn hoặc chọn Mọi khoa.');
        renderIcons($('#lcList'));
        wireContacts($('#lcList'));
        root.querySelectorAll('[data-send]').forEach((b) => { b.onclick = () => (params.id ? navigate('thesis', { id: params.id, tab: 'send', to: b.dataset.send }) : navigate('thesis', { to: b.dataset.send })); });
    };
    root.querySelectorAll('.lc-find input, .lc-find select').forEach((el) => { el.oninput = draw; });
    renderIcons(root);
    draw();
}
