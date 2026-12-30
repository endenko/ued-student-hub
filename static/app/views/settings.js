/**
 * UED Calculate Personal Settings, Backup/Restore & UED Utilities (Cá nhân & Cài đặt)
 * Includes profile, cohort regulation selector, notifications, JSON/Excel/ICS backup,
 * optional test demo data loader, clear data, and links to student services.
 */
import {
    clearAllStores, ensureBootstrap, getProfile, getSettings,
    loadDemoData, putItem, exportAllData,
} from '../db.js';
import { allowExact, bindProgramFields, loadPrograms, programFields, removeDemo, setReminders } from '../hub/start.js';
import { canPin, syncWidget } from '../hub/widget.js';
import { ruleForCohort, ruleLabel } from '../calc-engine.js';
import {
    exportGradesExcel, exportIcsCalendar, exportJsonBackup,
    importJsonBackup, restoreLastSnapshot,
} from '../backup.js';
import { confirmDialog, esc, icon, renderIcons, toast } from '../ui.js';
import { bindThemeControls, renderThemeControlsHtml } from '../theme.js';
import { openCalendarSyncModal } from './timetable.js';

export async function renderSettings(container, navigate) {
    const [profile, settings, programs] = await Promise.all([getProfile(), getSettings(), loadPrograms()]);
    const currentRule = ruleForCohort(profile?.cohort);

    container.innerHTML = `
        <section class="hero-blue">
            <div class="hero-top-row">
                <div>
                    <div class="hero-meta">${esc(profile?.university || 'UED')} · ${esc(profile?.cohort || 'K2024')}</div>
                    <h1 class="hero-title">${esc(profile?.fullName || 'Sinh viên UED')}</h1>
                </div>
                <span class="badge badge-yellow">${icon('shield-check')} Lưu trên máy</span>
            </div>
            <div class="small" style="opacity:0.9;margin-top:6px;">Điểm và lịch chỉ nằm trên máy này. Đổi máy thì lưu tệp dự phòng ở cuối trang.</div>
        </section>

        <nav class="me-links" aria-label="Các trang khác">
            <button data-go="conduct"><span class="ag-icon">${icon('clipboard-check')}</span><span><strong>Điểm rèn luyện</strong><span class="xs muted">Phiếu tự đánh giá</span></span></button>
            <button data-go="portfolio"><span class="ag-icon">${icon('id-card')}</span><span><strong>Hồ sơ và CV</strong><span class="xs muted">Hoạt động, minh chứng</span></span></button>
            <button data-go="semesters"><span class="ag-icon">${icon('layers')}</span><span><strong>Học kỳ</strong><span class="xs muted">Năm học, tuần bắt đầu</span></span></button>
            <button data-go="roadmap"><span class="ag-icon">${icon('map')}</span><span><strong>Tiến độ học tập</strong><span class="xs muted">Môn đã đạt, còn thiếu</span></span></button>
            <button data-go="catalog"><span class="ag-icon">${icon('book-open')}</span><span><strong>Danh mục học phần</strong><span class="xs muted">Tra cứu toàn trường</span></span></button>
            <button data-go="reminders"><span class="ag-icon">${icon('bell')}</span><span><strong>Nhắc nhở</strong><span class="xs muted">Bài tập, hạn nộp</span></span></button>
            <button data-go="study"><span class="ag-icon">${icon('timer')}</span><span><strong>Tự học</strong><span class="xs muted">Bấm giờ, chuyên cần, học phí</span></span></button>
            <button data-go="campus"><span class="ag-icon">${icon('map-pin')}</span><span><strong>Bản đồ, phòng học</strong><span class="xs muted">459 Tôn Đức Thắng</span></span></button>
            <button data-go="ocr"><span class="ag-icon">${icon('scan-text')}</span><span><strong>Quét ảnh</strong><span class="xs muted">Lịch học, lịch thi, bảng điểm</span></span></button>
            <button data-go="news"><span class="ag-icon">${icon('newspaper')}</span><span><strong>Tin tức UED</strong><span class="xs muted">Thông báo của trường</span></span></button>
            <button data-go="guide"><span class="ag-icon">${icon('circle-help')}</span><span><strong>Hướng dẫn</strong><span class="xs muted">Từng bước, có ảnh</span></span></button>
        </nav>

        <div class="grid grid-2">
            <!-- Profile Form -->
            <section class="card">
                <div class="card-title"><span>Hồ sơ sinh viên</span></div>
                <form id="profileForm" class="stack">
                    <div class="form-grid">
                        <div class="field"><label>Họ và tên</label><input class="input" id="pfName" value="${esc(profile?.fullName || '')}" /></div>
                        <div class="field"><label>Mã sinh viên (tùy chọn)</label><input class="input tabular" id="pfId" value="${esc(profile?.studentId || '')}" /></div>
                        ${programFields(profile)}
                        <div class="field"><label>Tổng tín chỉ CTĐT</label><input class="input tabular" type="number" id="pfCr" min="60" max="220" value="${esc(profile?.programCredits || 130)}" /></div>
                        <div class="field"><label>CPA mục tiêu</label><input class="input tabular" type="number" step="0.01" min="2" max="4" id="pfTarget" value="${esc(profile?.targetCPA || 3.20)}" /></div>
                        <div class="field"><label>Xếp loại mục tiêu</label>
                            <select class="select" id="pfTargetRank">
                                ${['Khá', 'Giỏi', 'Xuất sắc'].map((r) => `<option value="${r}" ${profile?.targetClassification === r ? 'selected' : ''}>${r}</option>`).join('')}
                            </select>
                        </div>
                    </div>
                    <div class="xs muted">Quy chế áp dụng: <strong>${esc(ruleLabel(currentRule))}</strong></div>
                    <button class="btn btn-primary" type="submit">${icon('save')} Lưu hồ sơ</button>
                </form>
            </section>

            <!-- Backup, Restore & Preferences -->
            <div class="stack">
                <section class="card stack">
                    <div class="card-title" style="margin-bottom:4px;"><span>Thông báo &amp; Giao diện</span></div>
                    <div class="row-between">
                        <div><div class="fw-700 small">Thông báo nhắc lịch thi / học</div><div class="xs muted">Nhắc tự động kèm phòng học &amp; khu nhà UED</div></div>
                        <button class="btn ${settings?.notificationPreferences?.enabled ? 'btn-success' : 'btn-soft'} btn-sm" id="btnToggleNotif">
                            ${settings?.notificationPreferences?.enabled ? 'Đang bật' : 'Bật thông báo'}
                        </button>
                    </div>
                    <div class="row-between" style="flex-wrap:wrap;gap:8px;">
                        <span class="xs muted fw-700">Nhắc trước giờ vào lớp:</span>
                        <div class="row" style="gap:6px;">
                            ${[['15m', '15 phút'], ['30m', '30 phút'], ['1h', '1 giờ']].map(([v, lbl]) => {
                                const leads = settings?.notificationPreferences?.classLeads || ['15m'];
                                return `<button type="button" class="chip ${leads.includes(v) ? 'active' : ''}" data-class-lead="${v}">${lbl}</button>`;
                            }).join('')}
                            <button type="button" class="btn btn-outline btn-sm" id="btnTestNotif">${icon('bell-ring')} Gửi thử</button>
                        </div>
                    </div>
                    <div class="row-between" style="flex-wrap:wrap;gap:8px;" id="exactRow" hidden>
                        <span class="xs muted fw-700">Lời nhắc có thể đến trễ vì máy chưa cho phép báo đúng giờ.</span>
                        <button type="button" class="btn btn-soft btn-sm" id="btnExact">Cho phép</button>
                    </div>
                    ${canPin() ? `<div class="row-between" style="flex-wrap:wrap;gap:8px;">
                        <span><span class="fw-700 small">Lịch trên màn hình chính</span><br><span class="xs muted">Xem buổi học kế tiếp mà không cần mở app</span></span>
                        <button type="button" class="btn btn-soft btn-sm" id="btnPin">Thêm</button>
                    </div>` : ''}
                    <div style="border-top:1px solid var(--border);padding-top:10px;" id="settingsThemePanel">
                        ${renderThemeControlsHtml({ theme: settings?.theme, accentId: settings?.accentId, customColor: settings?.customColor })}
                    </div>
                </section>

                <section class="card stack">
                    <div class="card-title" style="margin-bottom:4px;"><span>Sao lưu &amp; Khôi phục dữ liệu</span></div>
                    <div class="grid grid-2" style="gap:8px;">
                        <button class="btn btn-soft btn-sm" id="btnExpJson">${icon('download')} Lưu tệp dự phòng</button>
                        <label class="btn btn-soft btn-sm" style="cursor:pointer;">${icon('upload')} Khôi phục từ tệp<input type="file" id="fileImpJson" accept="application/json" hidden /></label>
                        <button class="btn btn-outline btn-sm" id="btnExpXlsx">${icon('file-spreadsheet')} Xuất Excel</button>
                        <button class="btn btn-outline btn-sm" id="btnExpIcs">${icon('calendar')} Đưa vào Lịch</button>
                        <button class="btn btn-outline btn-sm" id="btnRestoreSnap">${icon('history')} Hoàn tác khôi phục</button>
                        <button class="btn btn-outline btn-sm" id="btnLoadDemo">${settings?.demo ? `${icon('trash-2')} Xóa dữ liệu mẫu` : `${icon('eye')} Xem thử dữ liệu mẫu`}</button>
                    </div>
                    <details><summary>Sao lưu cá nhân trên MongoDB Atlas</summary>
                        <p class="small">Dành cho chủ ứng dụng. Dùng khóa riêng do bạn cấu hình trên máy chủ. Lưu hai bản gần nhất, tối đa 3 MB mỗi bản. Tải về rồi chọn Khôi phục từ tệp.</p>
                        <input class="input" type="password" autocomplete="off" id="ownerKey" aria-label="Khóa sao lưu cá nhân" placeholder="Khóa sao lưu cá nhân">
                        <div class="row" style="flex-wrap:wrap;margin-top:10px">
                            <button class="btn btn-soft" data-backup="save">Lưu lên Atlas</button>
                            <button class="btn btn-outline" data-backup="download">Tải bản mới</button>
                            <button class="btn btn-outline" data-backup="previous">Tải bản trước</button>
                        </div><p id="cloudState" role="status"></p>
                    </details>
                    <button class="btn btn-danger btn-sm" id="btnClearAll">${icon('trash-2')} Xóa toàn bộ dữ liệu trên máy</button>
                </section>
            </div>
        </div>

    `;
    renderIcons(container);

    container.querySelectorAll('[data-go]').forEach((el) => {
        el.onclick = () => navigate(el.dataset.go);
    });

    const readProgram = bindProgramFields(container, profile, programs);
    container.querySelector('#profileForm').onsubmit = async (ev) => {
        ev.preventDefault();
        profile.fullName = container.querySelector('#pfName').value.trim() || 'Sinh viên UED';
        profile.studentId = container.querySelector('#pfId').value.trim();
        readProgram(profile);
        profile.programCredits = Number(container.querySelector('#pfCr').value) || 130;
        profile.targetCPA = Number(container.querySelector('#pfTarget').value) || 3.2;
        profile.targetClassification = container.querySelector('#pfTargetRank').value;
        await putItem('student_profile', profile);
        toast('Đã lưu hồ sơ sinh viên!', 'success');
        renderSettings(container, navigate);
    };

    container.querySelector('#btnToggleNotif').onclick = async () => {
        await setReminders(!settings.notificationPreferences?.enabled);
        renderSettings(container, navigate);
    };

    container.querySelectorAll('[data-class-lead]').forEach((btn) => {
        btn.onclick = async () => {
            const v = btn.dataset.classLead;
            const prefs = { ...(settings.notificationPreferences || {}) };
            const cur = new Set(Array.isArray(prefs.classLeads) ? prefs.classLeads : ['15m']);
            if (cur.has(v)) {
                if (cur.size > 1) cur.delete(v);
            } else {
                cur.add(v);
            }
            prefs.classLeads = Array.from(cur);
            settings.notificationPreferences = prefs;
            await putItem('app_settings', settings);
            toast('Đã cập nhật mốc nhắc trước giờ học!', 'success');
            renderSettings(container, navigate);
        };
    });

    const exactRow = container.querySelector('#exactRow');
    if (window.UedNotify && settings?.notificationPreferences?.enabled) window.UedNotify.exact().then((ok) => { exactRow.hidden = ok; }).catch(() => {});
    container.querySelector('#btnExact').onclick = async () => {
        if (!await allowExact()) return;
        exactRow.hidden = true;
        // Ghi lại cài đặt để lịch nhắc được đặt lại theo quyền mới.
        await putItem('app_settings', await getSettings());
        toast('Điện thoại sẽ báo đúng giờ.', 'success');
    };
    container.querySelector('#btnPin')?.addEventListener('click', async () => {
        await syncWidget();
        if (!window.UedNative.pinWidget()) toast('Máy không cho thêm từ đây. Giữ ngón tay trên màn hình chính, chọn Tiện ích, tìm Student Hub.', 'warning', 8000);
    });
    container.querySelector('#btnTestNotif').onclick = async () => {
        // Trong app điện thoại, thử đúng đường thông báo của máy mà nhắc giờ dùng.
        if (window.UedNotify) {
            if (!await window.UedNotify.allow()) { toast('Máy chưa cho phép thông báo. Bật trong Cài đặt của điện thoại.', 'warning'); return; }
            await window.UedNotify.show({ title: 'Nhắc giờ đã chạy', body: 'Điện thoại sẽ báo như thế này trước giờ học, giờ thi.', extra: { url: '#dashboard' } });
            toast('Đã gửi. Kéo thanh thông báo xuống để xem.', 'success');
            return;
        }
        if ('Notification' in window && Notification.permission === 'granted') {
            try {
                new Notification('UED Calculate — Thử thông báo', {
                    body: 'Nhắc trước giờ vào lớp & giờ thi đã sẵn sàng (kèm khu nhà & tầng UED).',
                    icon: '/static/ued-logo.png',
                });
                toast('Đã gửi thông báo thử ra hệ thống!', 'success');
                return;
            } catch (_e) { /* fallback */ }
        }
        toast('Thử thông báo trong app: Vào lớp sau 15 phút. Phòng A5-206 (Nhà Khuê Văn, tầng 2).', 'info', 4500, { force: true });
    };

    const themePanel = container.querySelector('#settingsThemePanel');
    if (themePanel) {
        bindThemeControls(themePanel, settings, async (next) => {
            settings.theme = next.theme;
            settings.accentId = next.accentId;
            settings.customColor = next.customColor;
            await putItem('app_settings', settings, true);
        });
    }

    container.querySelector('#btnExpJson').onclick = () => exportJsonBackup().then(() => toast('Đã lưu tệp dự phòng. Hãy cất ở Google Drive hoặc gửi cho chính bạn.', 'success'));
    container.querySelector('#fileImpJson').onchange = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = ''; // chọn lại đúng tệp đó lần nữa vẫn chạy
        if (!file) return;
        try {
            const ok = await confirmDialog('Khôi phục dữ liệu', 'Thao tác này sẽ thay thế toàn bộ dữ liệu hiện tại bằng tệp dự phòng. Đổi ý thì bấm Hoàn tác khôi phục.', 'Khôi phục');
            if (!ok) return;
            await importJsonBackup(file, 'replace');
            toast('Đã khôi phục dữ liệu thành công!', 'success');
            renderSettings(container, navigate);
        } catch (err) {
            toast(err.message, 'error');
        }
    };
    container.querySelector('#btnExpXlsx').onclick = () => exportGradesExcel().then((t) => toast(`Đã xuất file .${t}!`, 'success'));
    container.querySelector('#btnExpIcs').onclick = () => openCalendarSyncModal();
    container.querySelector('#btnRestoreSnap').onclick = async () => {
        try {
            await restoreLastSnapshot();
            toast('Đã khôi phục bản chụp tạm!', 'success');
            renderSettings(container, navigate);
        } catch (err) {
            toast(err.message, 'warning');
        }
    };
    container.querySelector('#btnLoadDemo').onclick = async () => {
        if (settings?.demo) { if (await removeDemo()) navigate('dashboard'); return; }
        const ok = await confirmDialog('Xem thử dữ liệu mẫu', 'Ứng dụng thêm một sinh viên mẫu có lịch, điểm và nhắc nhở. Dữ liệu của bạn vẫn còn, bấm Xóa mẫu là trở lại như cũ.', 'Xem thử');
        if (!ok) return;
        await loadDemoData();
        toast('Đã thêm dữ liệu mẫu.', 'success');
        navigate('dashboard');
    };
    container.querySelector('#btnClearAll').onclick = async () => {
        const ok = await confirmDialog('Xóa toàn bộ dữ liệu', 'Mọi bảng điểm, thời khóa biểu, lịch thi và nhắc nhở trên thiết bị này sẽ bị xóa vĩnh viễn. Hãy lưu tệp dự phòng trước nếu cần.', 'Xóa tất cả', true);
        if (!ok) return;
        await clearAllStores();
        localStorage.removeItem('ued_chat_v1');
        await ensureBootstrap(true);
        toast('Đã xóa sạch dữ liệu cục bộ.', 'success');
        navigate('dashboard');
    };

    const key = container.querySelector('#ownerKey');
    const status = container.querySelector('#cloudState');
    container.querySelectorAll('[data-backup]').forEach(btn => btn.onclick = async () => {
        if (!window.isSecureContext || !navigator.onLine) return toast('Cần kết nối HTTPS trực tuyến.','warning');
        if (key.value.length < 32) return toast('Nhập khóa sao lưu cá nhân.','warning');
        const save = btn.dataset.backup === 'save';
        if (save && !confirm('Gửi dữ liệu học tập cá nhân và minh chứng lên Atlas? Bản thứ ba cũ nhất sẽ bị thay thế.')) return;
        const token = key.value;
        key.value = '';
        btn.disabled = true;
        status.textContent = 'Đang xử lý…';
        try {
            const body = save ? {action:'save',snapshot:await exportAllData()} : {action:'download',previous:btn.dataset.backup==='previous'};
            if (save) {
                body.snapshot.stores.ocr_jobs = [];
                body.snapshot.stores.app_settings = body.snapshot.stores.app_settings.filter(x=>x.settingId!=='news-cache');
                if (new Blob([JSON.stringify(body.snapshot)]).size > 3*1024**2) throw Error('Bản sao quá 3 MB. Hãy dùng Xuất JSON.');
            }
            const res = await fetch('/api/personal/backup',{method:'POST',cache:'no-store',redirect:'error',
                headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});
            const result = await res.json();
            if (!res.ok) throw Error(result.error || 'Máy chủ chưa hỗ trợ sao lưu.');
            if (!save) {
                if (result.app !== 'UED Calculate' || !result.stores) throw Error('Sai định dạng bản sao.');
                const link = document.createElement('a');
                link.href = URL.createObjectURL(new Blob([JSON.stringify(result)],{type:'application/json'}));
                link.download = 'ued-personal.json';
                link.click();
                setTimeout(()=>URL.revokeObjectURL(link.href),30000);
            }
            status.textContent = save?'Đã lưu lên Atlas, trừ lịch sử quét ảnh và bộ nhớ đệm tin tức.':'Đã tải bản sao. Dữ liệu trên máy vẫn giữ nguyên.';
        } catch (error) {status.textContent=error.message;}
        finally {btn.disabled=false;}
    });
}
