/** Bước đầu cho máy chưa có dữ liệu: ngành, thời khóa biểu, bảng điểm, nhắc giờ. */
import { clearDemoData, getById, getProfile, getSettings, loadDemoData, putItem } from '../db.js';
import { confirmDialog, closeModal, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { signedStudent } from './session.js';
import { matchProgram, yearOf } from './study-path.js';

export const COHORTS = ['K2019', 'K2020', 'K2021', 'K2022', 'K2023', 'K2024', 'K2025', 'K2026'];
const NAME = 'Sinh viên UED';
const short = (nganh) => nganh.replace(/ \(khóa \d{4}\)$/, '');

/** Danh sách ngành, giữ một bản trên máy để mất mạng vẫn chọn được. */
export async function loadPrograms() {
    try {
        const res = await fetch('/api/programs', { signal: AbortSignal.timeout(8000) });
        const list = await res.json();
        if (!res.ok || !list.length) throw Error();
        await putItem('app_settings', { settingId: 'programs-cache', list }, true);
        return list;
    } catch { return (await getById('app_settings', 'programs-cache'))?.list || []; }
}

/** Mỗi ngành chỉ hiện chương trình của đúng khóa. Ngành chưa có bản của khóa đó thì dùng bản còn lại. */
export function programsFor(cohort, programs) {
    const fresh = yearOf(cohort) >= 2024;
    const key = (p) => matchProgram({ major: p.nganh, cohort }, programs) || p.nganh;
    const names = new Set(programs.map(key));
    const list = programs.filter((p) => names.has(p.nganh));
    return list.sort((a, b) => a.khoa.localeCompare(b.khoa, 'vi') || a.nganh.localeCompare(b.nganh, 'vi'))
        .map((p) => ({ ...p, other: /\(khóa \d{4}\)/.test(p.nganh) !== fresh }));
}

/** Ô chọn khóa và ngành, dùng chung cho bước đầu và mục Cá nhân. */
export function programFields(profile) {
    return `<div class="field"><label for="pfCohort">Khóa</label><select class="select" id="pfCohort">${COHORTS.map((k) => `<option ${profile?.cohort === k ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
        <div class="field"><label for="pfProgram">Ngành</label><select class="select" id="pfProgram"></select></div>
        <div class="field" data-own hidden><label for="pfMajor">Tên ngành</label><input class="input" id="pfMajor" maxlength="120" value="${esc(profile?.major || '')}" placeholder="vd: Sư phạm Tin học"></div>
        <div class="field" data-own hidden><label for="pfFaculty">Khoa</label><input class="input" id="pfFaculty" maxlength="120" value="${esc(profile?.faculty || '')}" placeholder="vd: Toán – Tin"></div>`;
}

export function bindProgramFields(root, profile, programs) {
    const [cohort, select] = ['#pfCohort', '#pfProgram'].map((s) => root.querySelector(s));
    const own = root.querySelectorAll('[data-own]');
    const typed = () => { own.forEach((e) => { e.hidden = select.value !== 'own'; }); };
    const fill = (keep) => {
        const list = programsFor(cohort.value, programs);
        // Đổi khóa thì giữ ngành đang chọn, chỉ đổi sang chương trình của khóa mới.
        const chosen = keep === 'own' ? 'own' : matchProgram({ major: keep, cohort: cohort.value }, programs);
        const groups = [...new Set(list.map((p) => p.khoa))];
        select.innerHTML = `<option value="">Chọn ngành</option>${groups.map((k) => `<optgroup label="Khoa ${esc(k)}">${list.filter((p) => p.khoa === k).map((p) => `<option value="${esc(p.nganh)}">${esc(short(p.nganh))}</option>`).join('')}</optgroup>`).join('')}<option value="own">Ngành khác, tự gõ tên</option>`;
        select.value = chosen || (keep ? 'own' : '');
        typed();
    };
    fill(profile?.programId || profile?.major || (programs.length ? '' : 'own'));
    cohort.onchange = () => fill(select.value);
    select.onchange = typed;
    /** Ghi khóa, ngành, khoa vào hồ sơ. */
    return (target) => {
        const pick = programs.find((p) => p.nganh === select.value);
        target.cohort = cohort.value;
        target.programId = pick?.nganh || '';
        target.major = pick ? short(pick.nganh) : select.value === 'own' ? root.querySelector('#pfMajor').value.trim() : '';
        target.faculty = pick ? pick.khoa : select.value === 'own' ? root.querySelector('#pfFaculty').value.trim() : '';
    };
}

/** Hỏi quyền báo đúng phút, có giải thích trước khi mở trang Cài đặt. Trả về true khi đã có quyền. */
export async function allowExact() {
    if (await window.UedNotify.exact()) return true;
    if (!await confirmDialog('Báo đúng giờ', 'Điện thoại cần bạn cho phép "Chuông báo và lời nhắc" thì mới báo đúng phút. Nếu chưa cho phép, lời nhắc vẫn có nhưng có thể đến trễ.', 'Mở Cài đặt')) return false;
    return window.UedNotify.askExact();
}

/** Bật nhắc giờ. Máy chưa cho phép thì vẫn bật phần nhắc trong ứng dụng và nói rõ. */
export async function setReminders(on) {
    const settings = await getSettings();
    if (on && window.UedNotify) {
        if (!await window.UedNotify.allow()) toast('Máy chưa cho phép thông báo. Bật trong Cài đặt của điện thoại.', 'warning');
        else await allowExact();
    } else if (on && 'Notification' in window && Notification.permission !== 'granted') {
        if (await Notification.requestPermission() !== 'granted') toast('Trình duyệt chưa cho phép thông báo. Ứng dụng chỉ nhắc khi đang mở.', 'warning');
    }
    await putItem('app_settings', { ...settings, notificationPreferences: { ...settings.notificationPreferences, enabled: on } });
    toast(on ? 'Đã bật nhắc giờ học, giờ thi.' : 'Đã tắt nhắc giờ.', 'success');
}

export function startSteps({ profile, classes, courses, settings }) {
    return [
        { id: 'who', done: Boolean(profile?.programId || profile?.major), label: 'Ngành và khóa học', why: 'Để tính đúng quy chế và số tín chỉ còn thiếu', acts: [['who', 'Chọn ngành', 'pencil']] },
        { id: 'week', done: classes.length > 0, label: 'Thời khóa biểu', why: 'Để biết hôm nay học gì, ở phòng nào', acts: [['tt-photo', 'Chọn ảnh', 'camera'], ['tt-paste', 'Dán từ QLHT', 'clipboard-paste']] },
        { id: 'marks', done: courses.length > 0 || Boolean(profile?.summarySnapshot), label: 'Bảng điểm', why: 'Để xem điểm tích lũy và điểm thi cần đạt', acts: [['gr-photo', 'Chọn ảnh', 'camera'], ['gr-paste', 'Dán từ QLHT', 'clipboard-paste']] },
        { id: 'bell', done: Boolean(settings?.notificationPreferences?.enabled), label: 'Nhắc giờ học, giờ thi', why: 'Điện thoại báo trước khi vào lớp', acts: [['bell', 'Bật nhắc', 'bell-ring']] },
    ];
}

export function startCard(steps, fresh) {
    const done = steps.filter((s) => s.done).length;
    const next = steps.find((s) => !s.done)?.id;
    return `<section class="card start-card" aria-label="Bắt đầu">
        <div class="card-title"><span>${fresh ? 'Bắt đầu với bốn bước' : `Đã xong ${done} trên ${steps.length} bước`}</span>${fresh ? '' : `<button class="btn btn-outline btn-icon btn-sm" data-start="hide" aria-label="Ẩn các bước">${icon('x')}</button>`}</div>
        <ol class="start-list">${steps.map((s, i) => (!fresh && s.done ? '' : `<li class="${s.done ? 'done' : s.id === next ? 'next' : ''}">
            <span class="start-mark">${s.done ? icon('check') : i + 1}</span>
            <div><strong>${s.label}</strong>${s.done ? '<span class="sr-only">, đã xong</span>' : `<span class="small muted">${s.why}</span>
            <span class="row">${s.acts.map(([id, text, ic], k) => `<button class="btn btn-sm ${s.id === next && !k ? 'btn-primary' : 'btn-soft'}" data-start="${id}">${icon(ic)} ${text}</button>`).join('')}</span>`}</div></li>`)).join('')}</ol>
        ${fresh ? `<div class="start-demo"><span class="small muted">Chưa có sẵn dữ liệu? Xem thử ứng dụng với một sinh viên mẫu.</span><button class="btn btn-sm btn-outline" data-start="demo">${icon('eye')} Xem thử</button></div>
        <div class="start-demo"><span class="small muted">Muốn xem cách làm từng bước?</span><button class="btn btn-sm btn-outline" data-start="guide">${icon('circle-help')} Hướng dẫn có ảnh</button></div>` : ''}
    </section>`;
}

export const demoStrip = () => `<section class="warn-strip demo-strip">${icon('eye')}<span>Đây là dữ liệu của sinh viên mẫu.</span><button class="btn btn-sm btn-outline" data-start="undemo">Xóa mẫu</button></section>`;

export const backupStrip = () => `<section class="card next-card"><span class="quick-icon">${icon('hard-drive-download')}</span><div class="next-text"><strong>Lưu một bản dự phòng</strong><span class="small muted">Điểm và lịch chỉ nằm trên máy này. Mất máy hoặc gỡ ứng dụng là mất theo.</span>
    <span class="row" style="margin-top:8px;"><button class="btn btn-sm btn-soft" data-start="backup">Lưu tệp</button><button class="btn btn-sm btn-ghost" data-start="later">Để sau</button></span></div></section>`;

const DAY = 864e5;
export const wantsBackup = (settings, records, now = Date.now()) => records >= 8 && !settings?.demo
    && now - (settings?.lastBackupAt || 0) > 60 * DAY && now > (settings?.backupLater || 0);

async function whoForm(redraw) {
    const [profile, programs] = await Promise.all([getProfile(), loadPrograms()]);
    const account = signedStudent();
    openModal({
        title: 'Bạn học ngành nào?',
        html: `<form class="stack" id="whoForm">${programFields(profile)}
            <div class="field"><label for="pfName">Họ và tên (không bắt buộc)</label><input class="input" id="pfName" maxlength="120" autocomplete="name" value="${esc(profile.fullName === NAME ? account.name || '' : profile.fullName)}"></div>
            <div class="field"><label for="pfId">Mã sinh viên (không bắt buộc)</label><input class="input tabular" id="pfId" maxlength="20" inputmode="numeric" autocomplete="off" value="${esc(profile.studentId || account.studentId || '')}"></div>
            <p class="xs muted" style="margin:0;">Thông tin này chỉ lưu trên máy bạn.</p>
            <button class="btn btn-primary">Lưu</button></form>`,
        onMount(root) {
            const read = bindProgramFields(root, profile, programs);
            root.querySelector('#whoForm').onsubmit = async (e) => {
                e.preventDefault();
                read(profile);
                if (!profile.major) { toast('Bạn chưa chọn ngành.', 'warning'); return; }
                profile.fullName = root.querySelector('#pfName').value.trim() || NAME;
                profile.studentId = root.querySelector('#pfId').value.trim();
                await putItem('student_profile', profile);
                closeModal();
                redraw();
            };
        },
    });
    renderIcons(document.querySelector('#activeModal') || document);
}

export async function removeDemo() {
    if (!await confirmDialog('Xóa dữ liệu mẫu', 'Môn học, lịch và nhắc nhở mẫu sẽ bị xóa. Những gì bạn tự thêm vẫn còn.', 'Xóa mẫu')) return false;
    await clearDemoData();
    toast('Đã xóa dữ liệu mẫu.', 'success');
    return true;
}

export function bindStart(root, navigate, redraw) {
    const save = async (patch) => { await putItem('app_settings', { ...await getSettings(), ...patch }, true); redraw(); };
    const run = {
        who: () => whoForm(redraw),
        'tt-photo': () => navigate('ocr', { type: 'timetable' }),
        'tt-paste': () => navigate('ocr', { type: 'timetable', paste: true }),
        'gr-photo': () => navigate('ocr', { type: 'transcript' }),
        'gr-paste': () => navigate('grades', { add: 'import' }),
        bell: async () => { await setReminders(true); redraw(); },
        demo: async () => { await loadDemoData(); redraw(); },
        undemo: async () => { if (await removeDemo()) redraw(); },
        guide: () => navigate('guide', { id: 'bat-dau' }),
        hide: () => save({ onboardingDismissed: true }),
        backup: async () => { await (await import('../backup.js')).exportJsonBackup(); toast('Đã lưu tệp. Hãy cất ở Google Drive hoặc gửi cho chính bạn.', 'success'); redraw(); },
        later: () => save({ backupLater: Date.now() + 30 * DAY }),
    };
    root.querySelectorAll('[data-start]').forEach((b) => { b.onclick = () => run[b.dataset.start](); });
}
