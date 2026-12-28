/**
 * UED Calculate Personal Settings, Backup/Restore & UED Utilities (Cá nhân & Cài đặt)
 * Includes profile, cohort regulation selector, notifications, JSON/Excel/ICS backup,
 * optional test demo data loader, clear data, and links to student services.
 */
import {
    clearAllStores, ensureBootstrap, getProfile, getSettings,
    loadDemoData, putItem, exportAllData,
} from '../db.js';
import { ruleForCohort, ruleLabel } from '../calc-engine.js';
import {
    exportGradesExcel, exportIcsCalendar, exportJsonBackup,
    importJsonBackup, restoreLastSnapshot,
} from '../backup.js';
import { confirmDialog, esc, icon, renderIcons, toast } from '../ui.js';
import { bindThemeControls, renderThemeControlsHtml } from '../theme.js';
import { openCalendarSyncModal } from './timetable.js';

export async function renderSettings(container, navigate) {
    const [profile, settings] = await Promise.all([getProfile(), getSettings()]);
    const currentRule = ruleForCohort(profile?.cohort);

    container.innerHTML = `
        <section class="hero-blue">
            <div class="hero-top-row">
                <div>
                    <div class="hero-meta">${esc(profile?.university || 'UED')} · ${esc(profile?.cohort || 'K2024')}</div>
                    <h1 class="hero-title">${esc(profile?.fullName || 'Sinh viên UED')}</h1>
                </div>
                <span class="badge badge-yellow">${icon('shield-check')} Local-first</span>
            </div>
            <div class="small" style="opacity:0.9;margin-top:6px;">Mặc định lưu trên thiết bị. Chỉ gửi bản sao lên Atlas khi bạn chọn sao lưu cá nhân.</div>
        </section>

        <div class="row" style="margin-bottom:16px;flex-wrap:wrap">
            <button class="btn btn-soft" data-go="conduct">Phiếu rèn luyện</button>
            <button class="btn btn-soft" data-go="news">Tin tức UED</button>
            <button class="btn btn-soft" data-go="portfolio">Hồ sơ năng lực</button>
        </div>
        <!-- Quick Nav Cards for Mobile -->
        <div class="grid grid-3" style="margin-bottom:16px;gap:10px;">
            <button class="kpi-card" data-go="ocr"><div class="kpi-label">${icon('scan-text')} OCR thông minh</div><div class="xs muted">TKB, lịch thi, bảng điểm, CPA</div></button>
            <button class="kpi-card" data-go="semesters"><div class="kpi-label">${icon('layers')} Quản lý học kỳ</div><div class="xs muted">Năm học &amp; tuần bắt đầu</div></button>
            <button class="kpi-card" data-go="simulator"><div class="kpi-label">${icon('calculator')} Tính điểm dự kiến</div><div class="xs muted">What-if &amp; tốt nghiệp</div></button>
            <button class="kpi-card" data-go="roadmap"><div class="kpi-label">${icon('map')} Tiến độ CTĐT</div><div class="xs muted">Bắt buộc &amp; tự chọn</div></button>
            <button class="kpi-card" data-go="catalog"><div class="kpi-label">${icon('book-open')} Danh mục học phần</div><div class="xs muted">Tra cứu toàn UED</div></button>
            <button class="kpi-card" data-go="reminders"><div class="kpi-label">${icon('bell')} Nhắc nhở học tập</div><div class="xs muted">Bài tập &amp; hạn chót</div></button>
            <button class="kpi-card" data-go="study"><div class="kpi-label">${icon('timer')} Tự học 40-20 &amp; Thẻ nhớ</div><div class="xs muted">Focus Lock, chuyên cần, học phí</div></button>
            <button class="kpi-card" data-go="campus"><div class="kpi-label">${icon('map-pin')} Bản đồ &amp; Phòng học UED</div><div class="xs muted">459 Tôn Đức Thắng · giải mã phòng</div></button>
            <button class="kpi-card" data-go="planner"><div class="kpi-label">${icon('sliders-horizontal')} Xếp tín chỉ &amp; Gợi ý môn</div><div class="xs muted">Cân bằng tải học kỳ CTĐT</div></button>
        </div>

        <div class="grid grid-2">
            <!-- Profile Form -->
            <section class="card">
                <div class="card-title"><span>Hồ sơ sinh viên</span></div>
                <form id="profileForm" class="stack">
                    <div class="form-grid">
                        <div class="field"><label>Họ và tên</label><input class="input" id="pfName" value="${esc(profile?.fullName || '')}" /></div>
                        <div class="field"><label>Mã sinh viên (tùy chọn)</label><input class="input tabular" id="pfId" value="${esc(profile?.studentId || '')}" /></div>
                        <div class="field"><label>Khoa</label><input class="input" id="pfFaculty" value="${esc(profile?.faculty || '')}" placeholder="vd: Toán – Tin" /></div>
                        <div class="field"><label>Ngành học</label><input class="input" id="pfMajor" value="${esc(profile?.major || '')}" placeholder="vd: Sư phạm Tin học" /></div>
                        <div class="field"><label>Khóa học (chọn quy chế)</label>
                            <select class="select" id="pfCohort">
                                ${['K2019', 'K2020', 'K2021', 'K2022', 'K2023', 'K2024', 'K2025', 'K2026'].map((k) => `<option value="${k}" ${profile?.cohort === k ? 'selected' : ''}>${k}</option>`).join('')}
                            </select>
                        </div>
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
                    <div style="border-top:1px solid var(--border);padding-top:10px;" id="settingsThemePanel">
                        ${renderThemeControlsHtml({ theme: settings?.theme, accentId: settings?.accentId, customColor: settings?.customColor })}
                    </div>
                </section>

                <section class="card stack">
                    <div class="card-title" style="margin-bottom:4px;"><span>Sao lưu &amp; Khôi phục dữ liệu</span></div>
                    <div class="grid grid-2" style="gap:8px;">
                        <button class="btn btn-soft btn-sm" id="btnExpJson">${icon('download')} Xuất JSON</button>
                        <label class="btn btn-soft btn-sm" style="cursor:pointer;">${icon('upload')} Nhập JSON<input type="file" id="fileImpJson" accept="application/json" hidden /></label>
                        <button class="btn btn-outline btn-sm" id="btnExpXlsx">${icon('file-spreadsheet')} Xuất Excel</button>
                        <button class="btn btn-outline btn-sm" id="btnExpIcs">${icon('calendar')} Đồng bộ / .ics</button>
                        <button class="btn btn-outline btn-sm" id="btnRestoreSnap">${icon('history')} Khôi phục tạm</button>
                        <button class="btn btn-outline btn-sm" id="btnLoadDemo">${icon('database')} Nạp mẫu thử</button>
                    </div>
                    <details><summary>Sao lưu cá nhân trên MongoDB Atlas</summary>
                        <p class="small">Dành cho chủ ứng dụng. Dùng khóa riêng do bạn cấu hình trên máy chủ. Lưu hai bản gần nhất, tối đa 3 MB mỗi bản. Tải về rồi chọn Nhập JSON để khôi phục.</p>
                        <input class="input" type="password" autocomplete="off" id="ownerKey" aria-label="Khóa sao lưu cá nhân" placeholder="Khóa sao lưu cá nhân">
                        <div class="row" style="flex-wrap:wrap;margin-top:10px">
                            <button class="btn btn-soft" data-backup="save">Lưu lên Atlas</button>
                            <button class="btn btn-outline" data-backup="download">Tải bản mới</button>
                            <button class="btn btn-outline" data-backup="previous">Tải bản trước</button>
                        </div><p id="cloudState" role="status"></p>
                    </details>
                    <button class="btn btn-danger btn-sm" id="btnClearAll">${icon('trash-2')} Xóa toàn bộ dữ liệu trên máy</button>
                    <div class="xs muted">Chế độ mẫu thử chỉ nạp khi bạn tự bấm để trải nghiệm thử biểu đồ; có thể xóa bất cứ lúc nào.</div>
                </section>
            </div>
        </div>

    `;
    renderIcons(container);

    container.querySelectorAll('[data-go]').forEach((el) => {
        el.onclick = () => navigate(el.dataset.go);
    });

    container.querySelector('#profileForm').onsubmit = async (ev) => {
        ev.preventDefault();
        profile.fullName = container.querySelector('#pfName').value.trim() || 'Sinh viên UED';
        profile.studentId = container.querySelector('#pfId').value.trim();
        profile.faculty = container.querySelector('#pfFaculty').value.trim();
        profile.major = container.querySelector('#pfMajor').value.trim();
        profile.cohort = container.querySelector('#pfCohort').value;
        profile.programCredits = Number(container.querySelector('#pfCr').value) || 130;
        profile.targetCPA = Number(container.querySelector('#pfTarget').value) || 3.2;
        profile.targetClassification = container.querySelector('#pfTargetRank').value;
        await putItem('student_profile', profile);
        toast('Đã lưu hồ sơ sinh viên!', 'success');
        renderSettings(container, navigate);
    };

    container.querySelector('#btnToggleNotif').onclick = async () => {
        const nextEnabled = !settings.notificationPreferences?.enabled;
        if (nextEnabled && window.UedNotify) {
            if (!await window.UedNotify.allow()) toast('Máy chưa cho phép thông báo. Bật trong Cài đặt của điện thoại.', 'warning');
        } else if (nextEnabled && 'Notification' in window && Notification.permission !== 'granted') {
            const perm = await Notification.requestPermission();
            if (perm !== 'granted') {
                toast('Trình duyệt chưa cấp quyền thông báo. Ứng dụng vẫn nhắc bằng biểu ngữ trong app.', 'warning');
            }
        }
        settings.notificationPreferences = { ...(settings.notificationPreferences || {}), enabled: nextEnabled };
        await putItem('app_settings', settings);
        toast(nextEnabled ? 'Đã bật nhắc nhở!' : 'Đã tắt nhắc nhở', 'success');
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

    container.querySelector('#btnTestNotif').onclick = () => {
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
        toast('Thử thông báo trong app: Sắp vào lớp (15p) · Phòng A5-206 (Nhà Khuê Văn · Tầng 2).', 'info', 4500, { force: true });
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

    container.querySelector('#btnExpJson').onclick = () => exportJsonBackup().then(() => toast('Đã xuất file sao lưu JSON!', 'success'));
    container.querySelector('#fileImpJson').onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const ok = await confirmDialog('Khôi phục dữ liệu', 'Thao tác này sẽ thay thế toàn bộ dữ liệu hiện tại bằng file sao lưu JSON (bạn có thể khôi phục tạm nếu đổi ý).', 'Khôi phục');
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
        const ok = await confirmDialog('Nạp dữ liệu mẫu dùng thử', 'Thêm một bộ học kỳ, TKB, lịch thi và bảng điểm mẫu để trải nghiệm thử biểu đồ? Bạn có thể xóa lại bất cứ lúc nào.', 'Nạp mẫu');
        if (!ok) return;
        await loadDemoData();
        toast('Đã nạp dữ liệu mẫu! Hãy mở Tổng quan, Lịch học & Bảng điểm.', 'success');
        navigate('dashboard');
    };
    container.querySelector('#btnClearAll').onclick = async () => {
        const ok = await confirmDialog('Xóa toàn bộ dữ liệu', 'Mọi bảng điểm, thời khóa biểu, lịch thi và nhắc nhở trên thiết bị này sẽ bị xóa vĩnh viễn. Hãy xuất JSON trước nếu cần!', 'Xóa tất cả', true);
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
            status.textContent = save?'Đã lưu lên Atlas, trừ lịch sử OCR và bộ nhớ đệm tin tức.':'Đã tải bản sao. Dữ liệu trên máy vẫn giữ nguyên.';
        } catch (error) {status.textContent=error.message;}
        finally {btn.disabled=false;}
    });
}
