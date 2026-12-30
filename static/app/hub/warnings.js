/** Mô-đun 1: Cảnh báo học vụ và lộ trình tốt nghiệp. */
import { getAll, getProfile, putItem } from '../db.js';
import { formatVnNumber } from '../calc-engine.js';
import { esc, icon, renderIcons, toast } from '../ui.js';
import { localIso } from './agenda.js';
import { dateVn, loadRisk } from './data.js';
import { graduationChecklist } from './risk-engine.js';

const LEVEL = {
    unknown: ['Chưa đủ dữ liệu để kiểm tra', 'Nhập bảng điểm hoặc thời khóa biểu, trang này sẽ tự rà soát.'],
    ok: ['Chưa thấy rủi ro nào', 'Dữ liệu trong máy không chạm ngưỡng cảnh báo.'],
    medium: ['Có việc cần để ý', 'Chưa tới mức cảnh báo, nhưng nên xử lý sớm.'],
    high: ['Có rủi ro cần xử lý', 'Làm theo từng việc bên dưới, việc gấp nằm trên.'],
    critical: ['Cần xử lý ngay', 'Có việc ảnh hưởng tới tư cách sinh viên hoặc quyền dự thi.'],
};
const SEV = { critical: ['Khẩn', 'red'], high: ['Cao', 'orange'], medium: ['Để ý', 'yellow'], info: ['Thông tin', 'blue'] };
const GO = { procedures: 'Xem thủ tục', grades: 'Mở bảng điểm', simulator: 'Mô phỏng điểm', targets: 'Tính điểm thi cần đạt', planner: 'Xếp kế hoạch', ocr: 'Nhập thời khóa biểu', study: 'Xem chuyên cần' };

export async function renderWarnings(root, navigate) {
    const [risk, alerts] = await Promise.all([loadRisk(), getAll('risk_alerts')]);
    const { stats, history, forecast, safe, profile, rule } = risk;
    const [title, sub] = LEVEL[risk.level];
    const check = graduationChecklist(stats, profile || {});
    const pct = Math.min(100, Math.round((stats.accumulatedCredits / stats.programCredits) * 100));
    const mains = history.semesters.filter((s) => s.isMain);
    const alertOf = new Map(alerts.map((a) => [a.alertId, a]));

    root.innerHTML = `
        <section class="hero-blue">
            <div class="hero-top-row"><div>
                <div class="hero-meta">Cảnh báo học vụ và lộ trình tốt nghiệp</div>
                <h1 class="hero-title">${title}</h1>
            </div>${risk.warned ? `<span class="badge badge-yellow">${risk.warned} lần thuộc diện cảnh báo</span>` : ''}</div>
            <p class="small" style="margin:8px 0 0;opacity:.92;">${sub}</p>
        </section>

        <section class="stack" style="margin-bottom:18px;">
            ${risk.items.map((it, i) => {
                const [label, color] = SEV[it.severity];
                const a = alertOf.get(it.id);
                return `<article class="card risk-card risk-${it.severity}">
                    <div class="row-between" style="align-items:flex-start;flex-wrap:nowrap;">
                        <div class="fw-800" style="font-size:16px;">${esc(it.title)}</div><span class="badge badge-${color}">${label}</span>
                    </div>
                    <p style="margin:6px 0;">${esc(it.why)}</p>
                    <p style="margin:0 0 10px;"><strong>Nên làm:</strong> ${esc(it.action)}</p>
                    <div class="row-between">
                        <button class="btn btn-soft btn-sm" data-item="${i}">${GO[it.route] || 'Mở'}</button>
                        <span class="xs muted">${[it.cite && `Căn cứ: ${it.cite}`, a && `Đã nhắc ${a.stage} lần, lần đầu ${dateVn(localIso(new Date(a.firstAt)))}`].filter(Boolean).map(esc).join('. ')}</span>
                    </div>
                    ${a && !a.seen && a.stage < 2 ? `<label class="small row" style="margin-top:10px;gap:8px;"><input type="checkbox" data-seen="${esc(it.id)}"> Mình đã biết, không cần nhắc lại</label>` : ''}
                </article>`;
            }).join('')}
            ${risk.level === 'unknown' ? `<div class="card empty-state">
                <h4>Bắt đầu từ bảng điểm</h4><p>Chụp hoặc nhập bảng điểm các học kỳ đã qua. Dữ liệu ở lại trong máy của bạn.</p>
                <button class="btn btn-primary" data-go="ocr">${icon('scan-line')} Nhập bảng điểm</button></div>` : ''}
        </section>

        <section class="grid grid-2" style="margin-bottom:18px;">
            <div class="card">
                <div class="card-title"><span>Lộ trình tốt nghiệp</span><button class="btn btn-sm btn-soft" data-go="planner">Xếp tín chỉ</button></div>
                <div class="row-between"><span>Đã tích lũy</span><strong class="tabular">${stats.accumulatedCredits} / ${stats.programCredits} tín chỉ</strong></div>
                <div class="progress-track" style="margin:8px 0 14px;"><div class="progress-fill" style="width:${pct}%;"></div></div>
                <dl class="fact-list">
                    <div><dt>Dự kiến xong tín chỉ</dt><dd>${esc(forecast.label)}</dd></div>
                    ${forecast.semestersLeft ? `<div><dt>Tốc độ hiện tại</dt><dd>${formatVnNumber(forecast.pace, 1)} tín chỉ mỗi học kỳ chính</dd></div>
                    <div><dt>Muốn sớm hơn một học kỳ</dt><dd>${forecast.semestersLeft > 1 ? `cần khoảng ${Math.ceil(stats.remainingCredits / (forecast.semestersLeft - 1))} tín chỉ mỗi học kỳ` : 'đã là học kỳ cuối'}</dd></div>` : ''}
                    ${safe ? `<div><dt>Để không bị cảnh báo kỳ này</dt><dd>${safe.feasible ? `trung bình các môn đang học từ ${formatVnNumber(safe.need)}` : 'không đủ chỉ bằng các môn đang học, cần gặp giảng viên đồng hành'}</dd></div>` : ''}
                </dl>
                <p class="xs muted" style="margin:10px 0 0;">Dự kiến theo tốc độ trung bình các học kỳ đã có điểm, chưa tính môn tiên quyết và lịch mở lớp.</p>
            </div>
            <div class="card">
                <div class="card-title"><span>Điều kiện xét tốt nghiệp</span></div>
                <div class="stack" style="gap:4px;">
                    ${check.map((c) => `<label class="check-row"><input type="checkbox" ${c.done ? 'checked' : ''} ${c.auto ? 'disabled' : `data-grad="${c.id}"`}>
                        <span>${esc(c.label)}${c.detail ? `<br><span class="xs muted">${esc(c.detail)}</span>` : ''}</span></label>`).join('')}
                </div>
                <p class="xs muted" style="margin:8px 0 0;">Ba dòng đầu tự tính từ bảng điểm. Các dòng còn lại bạn tự đánh dấu khi đã có chứng chỉ.</p>
            </div>
        </section>

        ${mains.length ? `<section class="card" style="margin-bottom:18px;">
            <div class="card-title"><span>Từng học kỳ</span></div>
            <div style="overflow-x:auto;" tabindex="0" role="region" aria-label="Điểm theo học kỳ"><table class="data-table"><thead><tr><th>Học kỳ</th><th>Điểm học kỳ</th><th>Tích lũy</th><th>Không đạt</th><th>Kết quả rà soát</th></tr></thead><tbody>
                ${mains.map((s) => `<tr class="${s.warning ? 'row-danger' : ''}"><td style="white-space:nowrap;">HK${s.semesterType} ${esc(s.academicYear)}</td><td class="tabular">${formatVnNumber(s.gpa)}</td><td class="tabular">${formatVnNumber(s.cpa)}</td><td class="tabular">${s.failed}/${s.registered} tín chỉ</td><td>${s.warning ? s.reasons.map(esc).join('<br>') : s.exempt ? 'Không xét, đã qua 4 năm chuẩn' : 'Bình thường'}</td></tr>`).join('')}
            </tbody></table></div>
        </section>` : ''}

        <section class="card">
            <div class="field" style="max-width:340px;"><label for="official">Số lần Trường đã cảnh báo chính thức</label>
                <select class="select" id="official">${[0, 1, 2, 3].map((n) => `<option value="${n}" ${Number(profile?.officialWarnings || 0) === n ? 'selected' : ''}>${n === 3 ? 'Từ 3 lần' : `${n} lần`}</option>`).join('')}</select></div>
            <p class="small muted" style="margin:10px 0 0;">Đây là lời nhắc tính trên dữ liệu bạn nhập, theo ${rule === 'qd1473' ? 'QĐ 1473' : rule === 'qd2025' ? 'QĐ 1586 và QĐ 1498' : 'QĐ 1586'}. Quyết định chính thức là của Trường.</p>
        </section>`;
    renderIcons(root);

    root.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => navigate(b.dataset.go, b.dataset.go === 'ocr' ? { type: 'transcript' } : {}); });
    root.querySelectorAll('[data-item]').forEach((b) => { b.onclick = () => { const it = risk.items[b.dataset.item]; navigate(it.route, it.params); }; });
    root.querySelectorAll('[data-seen]').forEach((c) => {
        c.onchange = async () => {
            await putItem('risk_alerts', { ...alertOf.get(c.dataset.seen), seen: c.checked }, true);
            toast(c.checked ? 'Sẽ không nhắc lại việc này.' : 'Sẽ nhắc lại sau 7 ngày nếu chưa xử lý.', 'success');
        };
    });
    root.querySelectorAll('[data-grad]').forEach((c) => {
        c.onchange = async () => {
            const p = await getProfile();
            await putItem('student_profile', { ...p, graduation: { ...p.graduation, [c.dataset.grad]: c.checked } });
        };
    });
    root.querySelector('#official').onchange = async (e) => {
        await putItem('student_profile', { ...(await getProfile()), officialWarnings: Number(e.target.value) });
        renderWarnings(root, navigate);
    };
}
