import { getById, putItem } from '../db.js';
import { esc } from '../ui.js';

export async function renderNews(root) {
    root.innerHTML = `<section class="hero-blue"><div class="hero-meta">Trường Đại học Sư phạm · Đại học Đà Nẵng</div><h1 class="hero-title">Tin tức UED</h1></section>
        <div class="card stack"><div class="row">
        <a class="btn btn-soft" target="_blank" rel="noopener" href="https://ued.udn.vn/">Trang trường ↗</a>
        <a class="btn btn-soft" target="_blank" rel="noopener" href="https://ued.udn.vn/about/phong-chuc-nang/phong-chuc-cong-tac-sinh-vien/">Phòng CTSV ↗</a>
        ${[['ueddn','UED'],['CTSV.UED','CTSV']].map(([id,name])=>`<a target="_blank" rel="noopener" class="btn btn-outline" href="https://www.facebook.com/${id}">Facebook ${name} ↗</a>`).join('')}</div>
        <div class="row"><button class="btn btn-outline" id="reload">Tải lại</button><span id="newsState" role="status"></span></div>
        <div class="form-grid"><input class="input" type="search" aria-label="Tìm tin" placeholder="Tìm học bổng, lịch thi, học phí…" id="newsQuery"><select id="category" class="select" aria-label="Chủ đề"></select></div></div>
        <section id="articles" class="stack" style="margin-top:16px"></section>`;
    const box = root.querySelector('#articles'), status = root.querySelector('#newsState');
    const q = root.querySelector('#newsQuery'), category = root.querySelector('#category');
    let posts = [];
    const fold = s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d');
    function paint(){
        const visible = posts.filter(p=>(!category.value || category.value===p.category_label || (category.value==='ctsv' && p.student_affairs)) &&
            fold(p.title+' '+p.excerpt).includes(fold(q.value)));
        box.innerHTML=visible.map(p=>`<article class="card stack">
            <div class="small muted">${esc(p.date)} · ${esc(p.category_label)}</div>
            <strong>${esc(p.title)}</strong><div class="small">${esc(p.excerpt)}</div>
            <a href="${esc(p.url)}" target="_blank" rel="noopener">Đọc toàn văn và tệp đính kèm ↗</a></article>`).join('') || (posts.length ? '<p>Chưa có tin phù hợp.</p>' : '');
    }
    q.oninput=category.onchange=paint;
    async function load(){
        status.textContent='Đang tải tin…';
        let board;
        try {
            const res = await fetch('/api/news',{signal:AbortSignal.timeout(25000)});
            board=await res.json();
            if(!res.ok || !board.posts?.length) throw Error();
            if(!board.stale) await putItem('app_settings',{settingId:'news-cache',posts:board.posts},true);
            status.textContent=board.stale?'Bản lưu trên máy chủ':'Nguồn ued.udn.vn';
        } catch {
            board=await getById('app_settings','news-cache');
            status.textContent=board?'Đang xem bản lưu trên máy':'Không tải được tin. Mở trực tiếp nguồn ở trên.';
        }
        posts=(board?.posts||[]).filter(p=>/^https:\/\/(?:[\w-]+\.)*ued\.udn\.vn\//i.test(p.url));
        category.innerHTML='<option value="">Tất cả chủ đề</option><option value="ctsv">Tin liên quan CTSV</option>'+[...new Set(posts.map(p=>p.category_label))].map(c=>`<option>${esc(c)}</option>`).join('');
        paint();
    }
    root.querySelector('#reload').onclick=load;
    await load();
}
