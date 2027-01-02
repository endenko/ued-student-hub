/** Trang Hướng dẫn: từng việc một, có ảnh khoanh số. Nội dung ở static/data/guide.json, sinh bởi scripts/make-guide.js. */
import { loadGuide, printPaper, shareLink, webOrigin } from '../hub/data.js';
import { portalOf } from '../hub/session.js';
import { esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { VERSION } from '../version.js';

const fold = (s) => String(s).replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** **chữ đậm** và [chữ](liên kết). */
const fmt = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[(.+?)\]\((https:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
const words = (t) => fold([t.title, t.why, ...t.pics.flatMap((p) => p.steps), ...(t.list || []), ...(t.tips || [])].join(' '));
const vnDay = (iso) => iso.split('-').reverse().join('/');

/** Bài hợp với trang đang mở, tìm trong vai trò của người xem trước. */
export async function guideFor(route, tab) {
    const { roles } = await loadGuide();
    const mine = portalOf();
    const topics = [...roles].sort((a, b) => (b.id === mine) - (a.id === mine)).flatMap((r) => r.topics);
    return topics.find((t) => t.route === route && (t.tab || 'home') === (tab || 'home')) || topics.find((t) => t.also?.includes(tab ? `${route}/${tab}` : route)) || null;
}

function body(t) {
    let n = 1;
    const pics = t.pics.map((p) => {
        const start = n; n += p.steps.length;
        return `<div class="gd-pic ${p.w > p.h ? 'wide' : ''}"><button type="button" class="gd-shot" data-zoom="${p.src}" aria-label="Phóng to ảnh"><img src="${p.src}" width="${p.w}" height="${p.h}" loading="lazy" alt="Ảnh màn hình ${esc(t.title)}, các số khớp với bước ${start} đến ${n - 1}"></button>
            <ol class="gd-steps" start="${start}">${p.steps.map((s, i) => `<li><b aria-hidden="true">${start + i}</b><span>${fmt(s)}</span></li>`).join('')}</ol></div>`;
    }).join('');
    const list = t.list ? `<ul class="gd-list">${t.list.map((s) => `<li>${fmt(s)}</li>`).join('')}</ul>` : '';
    const tips = t.tips?.length ? `<div class="gd-tips">${icon('lightbulb')}<div>${t.tips.map((s) => `<p>${fmt(s)}</p>`).join('')}</div></div>` : '';
    return pics + list + tips;
}

const logHtml = (log) => log.map((d) => `<section class="gd-day"><h3>${esc(d.title)} <span class="small muted">${vnDay(d.date)}</span></h3><ul>${d.items.map((i) => `<li>${fmt(i)}</li>`).join('')}</ul></section>`).join('');

export async function renderGuide(root, navigate, params = {}) {
    const { roles, log } = await loadGuide();
    const mine = portalOf();
    const owner = roles.find((r) => r.topics.some((t) => t.id === params.id));
    let role = owner?.id || (roles.some((r) => r.id === params.role) ? params.role : mine);
    root.innerHTML = `<section class="hero-blue"><h1 class="hero-title">Hướng dẫn sử dụng</h1><p class="small" style="margin:6px 0 12px;opacity:.92;">Mỗi việc một bài. Số trên ảnh khớp với số của từng bước.</p>
            <input class="input" id="gq" type="search" placeholder="Tìm việc cần làm, ví dụ: nhập điểm" aria-label="Tìm trong hướng dẫn"></section>
        <div class="gd-bar"><div class="segmented" role="group" aria-label="Vai trò">${roles.map((r) => `<button type="button" class="seg-btn" data-gd-role="${r.id}">${esc(r.name)}</button>`).join('')}</div>
            <span class="row"><button class="btn btn-sm btn-soft" id="gShare">${icon('share-2')} Gửi cho bạn</button><button class="btn btn-sm btn-soft" id="gPrint">${icon('printer')} In hoặc lưu PDF</button></span></div>
        <div id="gList"></div>
        <details class="card gd-topic" id="nhat-ky"><summary><span class="ag-icon">${icon('history')}</span><span><strong>Nhật ký thay đổi</strong><span class="small muted">Phiên bản đang dùng: ${VERSION}</span></span></summary><div class="gd-body">${logHtml(log)}</div></details>`;
    const box = root.querySelector('#gList');
    const find = root.querySelector('#gq');
    const draw = (open) => {
        const q = fold(find.value.trim());
        root.querySelectorAll('[data-gd-role]').forEach((b) => { b.classList.toggle('active', b.dataset.gdRole === role); b.setAttribute('aria-pressed', String(b.dataset.gdRole === role)); });
        // Đang tìm thì tìm trong cả ba vai trò.
        const shown = q ? roles.flatMap((r) => r.topics.filter((t) => words(t).includes(q)).map((t) => ({ ...t, r }))) : roles.find((r) => r.id === role).topics.map((t) => ({ ...t, r: roles.find((x) => x.id === role) }));
        box.innerHTML = shown.map((t) => `<details class="card gd-topic" id="${t.id}"><summary><span class="ag-icon">${icon(t.icon)}</span><span><strong>${esc(t.title)}</strong><span class="small muted">${q && t.r.id !== mine ? `${esc(t.r.name)}. ` : ''}${esc(t.why)}</span></span></summary><div class="gd-body"></div></details>`).join('')
            || '<div class="card empty-state"><h4>Không có bài nào khớp</h4><p>Thử từ ngắn hơn, hoặc hỏi Trợ lý hỏi đáp.</p></div>';
        box.querySelectorAll('.gd-topic').forEach((d, i) => {
            const t = shown[i];
            d.ontoggle = () => {
                const into = d.querySelector('.gd-body');
                if (!d.open || into.firstChild) return;
                into.innerHTML = body(t) + (t.route && (t.r.id === mine || t.route === 'login') ? `<button class="btn btn-primary btn-sm" data-open>${icon('arrow-right')} Mở trang này</button>` : '');
                into.querySelector('[data-open]')?.addEventListener('click', () => navigate(t.route, t.tab ? { tab: t.tab } : t.id === 'gv-dang-nhap' ? { role: 'lecturer' } : {}));
                renderIcons(into);
            };
        });
        renderIcons(box);
        const target = open && root.querySelector(`#${CSS.escape(open)}`);
        if (target) { target.open = true; requestAnimationFrame(() => target.scrollIntoView({ block: 'start' })); }
    };
    root.onclick = (e) => {
        const zoom = e.target.closest('[data-zoom]');
        if (zoom) openModal({ title: 'Ảnh hướng dẫn', wide: true, html: `<div class="gd-zoom ${zoom.closest(".wide") ? "wide" : ""}"><img src="${zoom.dataset.zoom}" alt="${zoom.firstElementChild.alt}"></div>` });
        const pick = e.target.closest('[data-gd-role]');
        if (pick) { role = pick.dataset.gdRole; find.value = ''; draw(); }
    };
    find.oninput = () => draw();
    root.querySelector('#gShare').onclick = async () => {
        const url = `${webOrigin()}/#guide?role=${role}`;
        if (await shareLink(url, 'Hướng dẫn UED Student Hub').catch(() => { toast(url, 'info', 8000); }) === 'copied') toast('Đã chép liên kết.', 'success');
    };
    root.querySelector('#gPrint').onclick = async () => {
        const r = roles.find((x) => x.id === role);
        toast('Đang chuẩn bị ảnh để in.', 'info');
        await Promise.allSettled(r.topics.flatMap((t) => t.pics).map((p) => { const i = new Image(); i.src = p.src; return i.decode(); }));
        printPaper(guidePaper(r, log), `Hướng dẫn UED Student Hub, ${r.name}`);
    };
    draw(params.id);
}

/** Bản giấy: mọi bài của một vai trò, rồi nhật ký thay đổi. */
export const guidePaper = (r, log) => `<div class="gd-paper"><header><h1>Hướng dẫn UED Student Hub</h1><p>Dành cho ${esc(r.name)}. Bản ${VERSION}, ngày ${vnDay(log[0].date)}. Số trên ảnh khớp với số của từng bước.</p></header>
    ${r.topics.map((t) => `<article><h2>${esc(t.title)}</h2><p>${esc(t.why)}</p>${body(t).replaceAll(' loading="lazy"', '')}</article>`).join('')}<article><h2>Nhật ký thay đổi</h2>${logHtml(log)}</article></div>`;
