/**
 * UED Calculate OCR Smart Center & Review Screen
 * Supports Auto-Detect + 5 screenshot types: timetable, examination, transcript, cpa summary, grade summary.
 * Supports single-image editor AND multi-image batch queue (up to 6 screenshots).
 * NEVER automatically saves extracted OCR results without explicit user confirmation!
 */
import {
    bulkPut, deleteItem, ensureSemesterExists, getAll, getCurrentSemester,
    getProfile, putItem, uid,
} from '../db.js';
import { PERIODS, attemptOf, courseKeys, isConditionCourse, letterFromScore10, ruleForCohort } from '../calc-engine.js';
import { pastedRows, readSchedule, semesterOfCodes, weekStartFits } from '../hub/schedule-paste.js';
import { parseXlsx } from '../hub/table-file.js';
import { mountImageEditor, shrinkForUpload } from '../image-editor.js';
import { clashesInside, planMerge, updated } from '../scan-merge.js';
import { CannotScanHere, canScanHere, readerSaved, scanHere } from '../scan.js';
import { attachCourseAutocomplete, confirmDialog, esc, icon, renderIcons, semesterFullLabel, toast } from '../ui.js';

const OCR_MODES = [
    { id: 'auto', endpoint: '/api/ocr/auto', title: 'Tự nhận loại ảnh', desc: 'App tự biết đó là thời khóa biểu, lịch thi hay bảng điểm.', ic: 'sparkles' },
    { id: 'timetable', endpoint: '/api/ocr/timetable', title: 'Thời khóa biểu', desc: 'Đọc thứ, tiết, phòng và từng tuần học, kể cả tuần nghỉ.', ic: 'calendar-days' },
    { id: 'exam', endpoint: '/api/ocr/examination', title: 'Lịch thi', desc: 'Đọc ngày, giờ, phòng, số báo danh và hình thức thi.', ic: 'file-clock' },
    { id: 'transcript', endpoint: '/api/ocr/transcript', title: 'Bảng điểm', desc: 'Đọc môn học, số tín chỉ, điểm hệ 10 và điểm chữ.', ic: 'graduation-cap' },
    { id: 'cpa', endpoint: '/api/ocr/cpa', title: 'Tóm tắt GPA/CPA', desc: 'Chỉ đọc các con số tổng kết ở cuối bảng điểm.', ic: 'award' },
    { id: 'grade_summary', endpoint: '/api/ocr/grade-summary', title: 'Điểm thành phần', desc: 'Đọc điểm chuyên cần, bộ phận, giữa kỳ và cuối kỳ của một môn.', ic: 'percent' },
];

const SOURCE_MODES = [
    { id: 'computer', label: 'Ảnh màn hình' },
    { id: 'phone', label: 'Chụp điện thoại' },
    { id: 'handwriting', label: 'Viết tay' },
];

function modeMetaById(id) {
    return OCR_MODES.find((m) => m.id === id) || OCR_MODES[0];
}

/** [2,3,4,6] thành "2-4, 6" để nhìn ra tuần nghỉ. */
function weekRanges(weeks) {
    const runs = [];
    for (const w of [...weeks].sort((a, b) => a - b)) {
        if (runs.length && w === runs.at(-1)[1] + 1) runs.at(-1)[1] = w;
        else runs.push([w, w]);
    }
    return runs.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(', ');
}

const REQUIRED = {
    timetable: { ten_mon: 'tên môn', thu: 'thứ', tiet: 'tiết', tuan: 'tuần học' },
    exam: { ten_mon: 'tên môn', iso_date: 'ngày thi', gio: 'giờ thi' },
    transcript: { ten_mon: 'tên môn', tin_chi: 'số tín chỉ' },
};

/** Cột ít cần sửa, điện thoại giấu đến khi bấm Xem thêm. */
const EXTRA = ['si_so', 'buoi', 'giang_vien', 'start', 'end', 'nhom', 'nhom_thi', 'hoan', 'ly_do', 'duyet', 'ngay_duyet', 'hinh_thuc'];

/** Gắn tên cột vào từng ô (điện thoại xếp mỗi dòng thành một thẻ) và chỉ ra ô bắt buộc còn trống. */
function markReviewTable(body, mode) {
    const heads = [...body.querySelectorAll('thead th')].map((th) => th.textContent);
    body.querySelectorAll('tbody tr').forEach((tr) => {
        [...tr.children].forEach((td, i) => {
            td.dataset.th = heads[i] || '';
            td.classList.toggle('review-extra', EXTRA.includes(td.querySelector('[data-f]')?.dataset.f));
        });
        if (tr.querySelector('.review-extra')) {
            const more = document.createElement('button');
            more.type = 'button';
            more.className = 'btn btn-soft btn-sm review-more';
            more.textContent = 'Xem thêm';
            more.onclick = () => { more.textContent = tr.classList.toggle('open') ? 'Thu gọn' : 'Xem thêm'; };
            tr.lastElementChild.prepend(more);
        }
        const check = () => {
            const missing = Object.entries(REQUIRED[mode]).filter(([f]) => {
                const input = tr.querySelector(`[data-f="${f}"]`);
                const empty = input && !input.value.trim();
                input?.classList.toggle('input-missing', Boolean(empty));
                return empty;
            }).map(([, label]) => label);
            note.textContent = missing.length ? `Còn thiếu ${missing.join(', ')}` : '';
        };
        const note = document.createElement('div');
        note.className = 'review-missing';
        tr.querySelector('[data-f="ten_mon"]').closest('td').append(note);
        tr.addEventListener('input', check);
        check();
    });
}

/** Máy đã thử mà không đọc nổi, và người dùng đã đồng ý gửi ảnh: nhớ tới khi đóng app. */
let cannotHere = false;
let serverAllowed = false;

const OTHER_WAY = {
    computer: 'Vào Kết quả học tập, bấm Nhập điểm rồi dán bảng điểm chép từ QLHT hoặc chọn tệp Excel.',
    timetable: 'Chọn loại ảnh Thời khóa biểu rồi bấm Dán bảng từ QLHT để nhập thời khóa biểu không cần ảnh.',
    auto: 'Thời khóa biểu và lịch thi: chọn đúng loại ảnh rồi bấm Dán bảng từ QLHT. Bảng điểm: vào Kết quả học tập, bấm Nhập điểm.',
    exam: 'Chọn loại ảnh Lịch thi rồi bấm Dán bảng từ QLHT để nhập lịch thi không cần ảnh.',
};

export async function renderOcrCenter(container, navigate, params = {}) {
    const [semesters, profile] = await Promise.all([getAll('semesters'), getProfile()]);
    const currentSem = await getCurrentSemester();

    const state = {
        mode: OCR_MODES.some((m) => m.id === params.type) ? params.type : 'auto',
        resolvedMode: OCR_MODES.some((m) => m.id === params.type && m.id !== 'auto') ? params.type : 'timetable',
        sourceMode: 'computer', // computer | phone | handwriting (for transcript)
        step: 'pick', // pick | edit | loading | review
        rawFile: null,
        processedFile: null,
        result: null,
        error: '',
        keepImage: false,
        targetSemesterId: currentSem?.semesterId || (semesters[0]?.semesterId || ''),
        editedRows: [],
        editedSummary: null,
        batchQueue: [], // [{ id, file, name, status: pending|scanning|ready|saved|error, result, resolvedMode, editedRows, editedSummary, targetSemesterId, error }]
        activeQueueId: null,
    };

    function activeEffectiveMode() {
        return state.mode === 'auto' ? (state.resolvedMode || 'transcript') : state.mode;
    }

    async function readAsDataUrl(file) {
        return new Promise((resolve) => {
            const fr = new FileReader();
            fr.onload = () => resolve(fr.result);
            fr.onerror = () => resolve(null);
            fr.readAsDataURL(file);
        });
    }

    async function markDuplicatesFor(modeKey, semId, rows) {
        if (!Array.isArray(rows)) return;
        const store = { timetable: 'timetables', exam: 'examinations', transcript: 'student_courses' }[modeKey];
        if (!store) return;
        const plan = planMerge(modeKey, (await getAll(store)).filter((x) => x.semesterId === semId), rows);
        rows.forEach((r, i) => {
            r._duplicate = plan.rows[i].state === 'same';
            r._update = plan.rows[i].state === 'update';
            r._include = !r._duplicate;
        });
        state.leftover = modeKey === 'timetable' ? plan.left.length : 0;
        state.replaceAll = false;
    }

    let roster;
    function addLookup(stage) {
        const box = document.createElement('details');
        box.className = 'card';
        box.style.marginBottom = '14px';
        box.innerHTML = `<summary style="cursor:pointer;font-weight:700">Tra lịch UED theo mã môn, nhóm, lớp, giảng viên hoặc phòng</summary>
        <p class="small muted">Học kỳ Thu 2026–2027 · <a target="_blank" rel="noopener" href="https://ued.udn.vn/wp-content/uploads/2026/07/TKB-du-kien-HK-Thu-26-27.xlsx">Lịch dự kiến</a> · <a target="_blank" rel="noopener" href="https://ued.udn.vn/wp-content/uploads/2026/10/TKB_KyThu_26-27_khoa232425_update.pdf">Bản cập nhật khóa 2023–2025</a>. Đối chiếu cổng sinh viên trước khi lưu. Tuần học cần xác nhận riêng.</p>
        <input class="input" type="search" placeholder="Ví dụ 31621056, A1-201, thứ 2…" aria-label="Tra lịch dự kiến UED">
        <div class="small" aria-live="polite" style="max-height:320px;overflow:auto"></div>`;
        stage.before(box);
        // Tệp dữ liệu này chỉ có trên bản triển khai cũ. Không có thì chỉ giữ hai liên kết tới lịch của trường.
        fetch('/static/ued-thu-2026.json', { method: 'HEAD' }).then((r) => { if (!r.ok) throw 0; }).catch(() => {
            if (state.step !== 'pick') return box.remove();
            box.querySelector('summary').textContent = 'Xem lịch dự kiến của trường';
            box.querySelectorAll('input, div').forEach((el) => el.remove());
        });
        if(state.step==='review' && !state.editedRows.length) box.open=true;
        const input = box.querySelector('input'), result = box.querySelector('div');
        const fold = x => String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d');
        input.oninput = async () => {
            const q = fold(input.value.trim()).replace(/^t([2-7])$/, 'thu $1');
            if (q.length < 2) { result.textContent = 'Nhập ít nhất hai ký tự.'; return; }
            result.textContent = 'Đang tra lịch…';
            try {
                roster ||= fetch('/static/ued-thu-2026.json').then(r=>r.json());
                const rows = await roster;
                if (q !== fold(input.value.trim()).replace(/^t([2-7])$/, 'thu $1')) return;
                const found = rows.filter(r=>fold([...r,'thứ '+r[7]].join(' ')).includes(q));
                result.textContent = found.length + ' kết quả' + (found.length>20 ? ' · Hiện 20 dòng đầu, hãy nhập thêm để lọc' : '');
                for (const [code,name,group,tc,gv,cls,room,day,shift,start,count] of found.slice(0,20)) {
                    const b=document.createElement('button');
                    b.type='button'; b.style.cssText='display:block;width:100%;padding:12px 4px;text-align:left;color:inherit;background:transparent;border:0;border-bottom:1px solid #8884;cursor:pointer';
                    const last=Number(start)+Number(count)-1;
                    b.textContent=code+' · '+name+' · '+tc+' TC · '+group+' · '+cls+' · '+gv+' · Thứ '+day+' · '+shift+' · Tiết '+start+'–'+last+' · '+room+'  ＋ Thêm vào bản nháp';
                    b.onclick=()=>{
                        if (!PERIODS[start] || !PERIODS[last] || Number(count)<1) return toast('Kiểm tra lại tiết học trong bản gốc.', 'error');
                        if(state.step==='pick'){
                            state.mode='timetable'; state.resolvedMode='timetable'; state.result={mode:'timetable',warnings:[]};
                            state.editedRows=[]; state.step='review'; state.rawFile=null; state.processedFile=null;
                        }
                        state.editedRows.push({ma_hp:code,ten_mon:name,nhom:group,tin_chi:Number(tc),giang_vien:gv,phong:room,thu:Number(day),start:PERIODS[start][0],end:PERIODS[last][1],tiet:Array.from({length:Number(count)},(_,i)=>Number(start)+i),tuan:[],_include:true,provisional:true,missing_fields:['tuần học']});
                        syncBackToActiveQueue();paint();
                    };
                    result.append(b);
                }
            } catch {roster=null; result.textContent='Không tải được lịch. Hãy xem tệp của trường ở trên.';}
        };
    }

    /** Không có ảnh, hay máy không quét được: chép bảng từ QLHT rồi dán. */
    function addPaste(stage) {
        const kind = state.mode, title = kind === 'exam' ? 'lịch thi' : 'thời khóa biểu';
        const box = document.createElement('details');
        box.className = 'card';
        box.style.marginTop = '14px';
        box.open = Boolean(params.paste);
        box.innerHTML = `<summary style="cursor:pointer;font-weight:700">Dán bảng từ QLHT, không cần ảnh</summary>
            <p class="small muted">Mở ${title} trên QLHT, bôi đen cả bảng, chép rồi dán vào đây. Có tệp Excel thì chọn tệp. Máy bạn tự đọc, không gửi đi đâu.</p>
            <textarea class="textarea" rows="5" aria-label="Bảng ${title} đã chép"></textarea>
            <div class="row" style="margin-top:10px"><button type="button" class="btn btn-primary">Đọc bảng</button>
            <label class="btn btn-soft">${icon('upload')} Chọn tệp .xlsx, .csv<input type="file" accept=".xlsx,.csv,.txt" hidden></label></div>
            <p class="small" role="alert" style="color:var(--red,#c0392b);margin:10px 0 0"></p>`;
        stage.append(box);
        renderIcons(box);
        if (params.paste) { params.paste = false; box.scrollIntoView({ block: 'center' }); box.querySelector('textarea').focus({ preventScroll: true }); }
        const use = async (rows) => {
            const json = readSchedule(rows, kind);
            if (!json.rows.length) { box.querySelector('[role=alert]').textContent = `Chưa thấy môn nào. Hãy chép cả bảng ${title}, gồm cột mã học phần.`; return; }
            const h = await hydrateResult(json, kind);
            Object.assign(state, { result: json, resolvedMode: kind, targetSemesterId: h.targetSemId, editedRows: h.editedRows, editedSummary: null, rawFile: null, processedFile: null, error: '', step: 'review' });
            paint();
        };
        box.querySelector('button').onclick = () => use(pastedRows(box.querySelector('textarea').value));
        box.querySelector('input').onchange = async ({ target }) => {
            const [file] = target.files;
            if (!file) return;
            try { await use(/\.xlsx$/i.test(file.name) ? await parseXlsx(await file.arrayBuffer()) : pastedRows(await file.text())); } catch (e) { box.querySelector('[role=alert]').textContent = e.message; }
            target.value = '';
        };
    }

    function progress(text) {
        const el=container.querySelector('#ocrProgress') || container.querySelector('#batchProgress');
        if (el) el.textContent=text;
    }

    async function cloudOcr(file, mode) {
        if (!file.size || file.size > 32 * 1024 * 1024) throw new Error('Hãy chọn ảnh từ 1 byte đến 32 MB.');
        const post = async (path, data) => {
            const res = await fetch('/api/ocr/' + path, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data), signal: AbortSignal.timeout(30000)
            });
            if (!res.ok) throw new Error(res.status === 429 ? 'Vui lòng đợi một chút rồi quét lại.' : 'Không thể tạo lượt quét (' + res.status + ').');
            return res.json();
        };
        const { id, upload } = await post('uploads', { mode });
        if (!id || !/^https:\/\/ued-grade-staging-uploads-8humqludccop\.s3(?:\.ap-southeast-1)?\.amazonaws\.com\/?$/.test(upload?.url)) {
            throw new Error('Địa chỉ tải ảnh không hợp lệ.');
        }
        const body = new FormData();
        for (const [key, value] of Object.entries(upload.fields)) body.append(key, value);
        body.append('file', file, 'image');
        progress('Đang tải ảnh lên…');
        const sent = await fetch(upload.url, {
            method: 'POST', body, credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(120000)
        });
        if (!sent.ok) throw new Error('Không tải được ảnh lên. Hãy thử lại.');
        await post('jobs', { id });
        const started=Date.now(), deadline=started+90000;
        progress('Đã nhận ảnh · Đang chờ xử lý…');
        let delay = 800;
        while (Date.now() < deadline) {
            await new Promise(resolve => setTimeout(resolve, delay));
            delay = Math.min(2500, delay * 1.4);
            const res = await fetch('/api/ocr/jobs/' + encodeURIComponent(id), {
                cache: 'no-store', signal: AbortSignal.timeout(15000)
            }).catch(() => null);
            if (!res || res.status === 429 || res.status >= 500) continue;
            if (!res.ok) throw new Error('Không tìm thấy lượt quét. Hãy quét lại.');
            const job = await res.json();
            progress((job.status==='running'?'Đang đọc chữ và đối chiếu học phần':'Đang chờ xử lý')+' · '+Math.round((Date.now()-started)/1000)+' giây');
            if (job.status === 'done' && job.result?.success) return job.result;
            if (job.status === 'error' || job.status === 'done') throw new Error('Không đọc được ảnh. Hãy thử ảnh rõ nét hơn.');
        }
        throw new Error('Quét ảnh quá thời gian chờ. Hãy thử lại.');
    }

    /** Đọc ngay trên máy trước. Máy không làm được thì hỏi rồi mới gửi ảnh cho máy chủ. */
    async function callOcrApi(file, requestedMode) {
        if (!navigator.onLine) throw new Error('Quét ảnh cần mạng để đối chiếu mã môn. Bạn có thể nhập tay tại Lịch học hoặc Lịch thi.');
        const mode = requestedMode === 'transcript' ? state.sourceMode || 'computer' : requestedMode;
        if (['https://d36qno8kvkjnnn.cloudfront.net', 'https://uedcalculategrade.id.vn'].includes(location.origin)) return cloudOcr(file, mode);
        const options = await fetch('/api/ocr/options').then((r) => (r.ok ? r.json() : null)).catch(() => null) || { server: 'off', phone: true };
        if (options.phone && !cannotHere && canScanHere()) {
            const awake = await navigator.wakeLock?.request('screen').catch(() => null); // máy yếu đọc lâu, đừng tắt màn hình
            try {
                return await scanHere(file, mode, readingText());
            } catch (error) {
                if (!(error instanceof CannotScanHere)) throw error;
                console.warn('[scan]', error.message);
                if (/tải|fetch|network|load failed/i.test(error.message)) throw new Error('Chưa tải xong bộ đọc ảnh. Kiểm tra mạng rồi quét lại, lần sau sẽ không phải tải nữa.');
                cannotHere = true;
            } finally {
                awake?.release().catch(() => {});
            }
        }
        if (options.server === 'off') throw new Error(`Máy này không tự đọc được ảnh. ${OTHER_WAY[mode] || OTHER_WAY.computer}`);
        serverAllowed ||= await confirmDialog('Nhờ máy chủ đọc ảnh?', 'Máy này không tự đọc được ảnh. Nếu bạn đồng ý, ảnh được gửi lên máy chủ để đọc rồi xóa ngay.', 'Gửi ảnh');
        if (!serverAllowed) throw new Error(`Ảnh chưa được gửi đi. ${OTHER_WAY[mode] || OTHER_WAY.computer}`);
        return options.server === 'direct' ? sendAndWait(file, mode) : queueOnServer(file, mode);
    }

    /** Câu báo tiến độ khi máy tự đọc. */
    function readingText() {
        const started = Date.now();
        return (stage, share) => {
            const waited = Math.round((Date.now() - started) / 1000), done = Math.round(share * 100);
            progress({
                load: `Đang tải bộ đọc ảnh, chỉ lần đầu · ${done}%`,
                start: 'Đang mở bộ đọc ảnh…',
                prepare: 'Đang nắn thẳng và chỉnh sáng…',
                read: done ? `Đang đọc chữ trên máy bạn · ${done}% · ${waited} giây` : 'Đang tìm các dòng chữ…',
                table: 'Đang xếp thành bảng…',
            }[stage]);
        };
    }

    async function sendAndWait(file, mode) {
        progress('Máy chủ đang đọc ảnh, khoảng 10 giây…');
        const fd = new FormData();
        fd.append('file_anh', await shrinkForUpload(file, 4_000_000)); // Vercel nhận tối đa 4,5 MB
        fd.append('mode', mode);
        const res = await fetch('/api/ocr/scan', { method: 'POST', body: fd, signal: AbortSignal.timeout(60000) })
            .catch(() => { throw new Error('Không gửi được ảnh. Kiểm tra mạng rồi quét lại.'); });
        const json = await res.json().catch(() => ({}));
        if (!json.success) throw new Error(json.error || 'Chưa đọc được ảnh này. Hãy thử ảnh rõ hơn.');
        return json;
    }

    async function queueOnServer(file, mode) {
        progress('Đang gửi ảnh…');
        const fd = new FormData();
        fd.append('file_anh', await shrinkForUpload(file));
        fd.append('mode', mode);
        const sent = await fetch('/api/ocr/jobs', { method: 'POST', body: fd, signal: AbortSignal.timeout(120000) })
            .catch(() => { throw new Error('Không gửi được ảnh. Kiểm tra mạng rồi quét lại.'); });
        let job = await sent.json().catch(() => ({}));
        if (!sent.ok || !job.id) throw new Error(job.error || `Máy chủ chưa nhận được ảnh (${sent.status}). Hãy thử lại sau ít phút.`);
        const { id } = job;
        const started = Date.now();
        let lastSeen = Date.now();
        while (job.status === 'queued' || job.status === 'running') {
            progress(waitingText(job, started));
            await new Promise((done) => setTimeout(done, job.ahead > 3 ? 3000 : 1200));
            const res = await fetch('/api/ocr/jobs/' + encodeURIComponent(id), { cache: 'no-store', signal: AbortSignal.timeout(15000) }).catch(() => null);
            if (res?.status === 404) throw new Error('Máy chủ vừa khởi động lại nên mất ảnh đang chờ. Hãy quét lại.');
            if (res?.ok) {
                job = await res.json();
                lastSeen = Date.now();
            } else if (Date.now() - lastSeen > 90000) {
                throw new Error('Mất kết nối khi đang chờ kết quả. Hãy quét lại.');
            }
        }
        const json = job.result;
        if (!json?.success) throw new Error(json?.error || job.error || 'Chưa đọc được ảnh này. Hãy thử ảnh rõ hơn.');
        return json;
    }

    function waitingText(job, started) {
        const waited = Math.round((Date.now() - started) / 1000);
        if (job.status === 'running') return `Đang đọc ảnh của bạn · ${waited} giây`;
        if (!job.ahead) return 'Sắp đến lượt ảnh của bạn…';
        const eta = job.eta_seconds >= 90 ? `khoảng ${Math.round(job.eta_seconds / 60)} phút` : `khoảng ${job.eta_seconds} giây`;
        return `Còn ${job.ahead} ảnh trước bạn · ${eta} nữa. Cứ để trang này mở nhé.`;
    }

    async function hydrateResult(json, requestedMode) {
        const effMode = requestedMode === 'auto'
            ? (['timetable', 'exam', 'transcript', 'cpa', 'grade_summary'].includes(json.detectedMode) ? json.detectedMode : (json.mode || 'transcript'))
            : requestedMode;
        const termObj = json.term || (json.meta && (json.meta.nam_hoc || json.meta.hoc_ky) ? { nam_hoc: json.meta.nam_hoc, hoc_ky: json.meta.hoc_ky } : null);
        let targetSemId = state.targetSemesterId;
        if (termObj && termObj.nam_hoc && termObj.hoc_ky) {
            const matchSem = semesters.find((s) => s.academicYear === termObj.nam_hoc && s.semesterType === String(termObj.hoc_ky));
            if (matchSem) targetSemId = matchSem.semesterId;
        } else if (effMode === 'timetable' && Array.isArray(json.rows)) {
            const known = semesterOfCodes(json.rows, await getAll('student_courses'));
            if (semesters.some((s) => s.semesterId === known)) targetSemId = known;
        }
        let editedRows = Array.isArray(json.rows) ? json.rows.map((r) => ({ ...r, _include: true })) : [];
        if (effMode === 'transcript' && !editedRows.length && Array.isArray(json.data)) {
            editedRows = json.data.map((r) => ({ ...r, _include: true }));
        }
        const editedSummary = json.summary ? { ...json.summary } : null;
        await markDuplicatesFor(effMode, targetSemId, editedRows);
        return { effMode, targetSemId, editedRows, editedSummary };
    }

    async function runOcr(processedFile, rawFile) {
        state.processedFile = processedFile;
        state.rawFile = rawFile;
        state.step = 'loading';
        state.error = '';
        paint();

        try {
            const json = await callOcrApi(processedFile, state.mode);
            const h = await hydrateResult(json, state.mode);
            state.result = json;
            state.resolvedMode = h.effMode;
            state.targetSemesterId = h.targetSemId;
            state.editedRows = h.editedRows;
            state.editedSummary = h.editedSummary;
            state.step = 'review';
            paint();
        } catch (err) {
            state.error = err.message || 'Không kết nối được máy chủ.';
            state.step = 'pick';
            paint();
            toast(state.error, 'error', 4500);
        }
    }

    async function runBatchQueue(files) {
        const list = Array.from(files).slice(0, 6);
        if (files.length > 6) {
            toast('Tối đa 6 ảnh mỗi lô — đang xử lý 6 ảnh đầu tiên.', 'warning');
        }
        state.batchQueue = list.map((f) => ({
            id: uid('bq'),
            file: f,
            name: f.name,
            status: 'pending',
            result: null,
            resolvedMode: state.mode,
            editedRows: [],
            editedSummary: null,
            targetSemesterId: state.targetSemesterId,
            error: '',
        }));
        state.activeQueueId = null;
        state.step = 'pick';
        paint();

        for (const item of state.batchQueue) {
            item.status = 'scanning';
            paint();
            try {
                const json = await callOcrApi(item.file, state.mode);
                const h = await hydrateResult(json, state.mode);
                item.result = json;
                item.resolvedMode = h.effMode;
                item.editedRows = h.editedRows;
                item.editedSummary = h.editedSummary;
                item.targetSemesterId = h.targetSemId;
                item.status = 'ready';
                if (!state.activeQueueId) {
                    loadQueueItemToReview(item);
                }
            } catch (err) {
                item.status = 'error';
                item.error = err.message || 'Chưa đọc được';
            }
            paint();
        }
        const readyCnt = state.batchQueue.filter((q) => q.status === 'ready').length;
        if (readyCnt > 0) {
            toast(`Đã quét xong ${readyCnt}/${state.batchQueue.length} ảnh. Kiểm tra rồi lưu từng ảnh nhé.`, 'success');
        }
    }

    function loadQueueItemToReview(item) {
        state.activeQueueId = item.id;
        state.rawFile = item.file;
        state.processedFile = item.file;
        state.result = item.result;
        state.resolvedMode = item.resolvedMode;
        state.editedRows = item.editedRows;
        state.editedSummary = item.editedSummary;
        state.targetSemesterId = item.targetSemesterId;
        state.step = 'review';
    }

    function syncBackToActiveQueue() {
        if (!state.activeQueueId) return;
        const item = state.batchQueue.find((q) => q.id === state.activeQueueId);
        if (!item) return;
        item.editedRows = state.editedRows;
        item.editedSummary = state.editedSummary;
        item.targetSemesterId = state.targetSemesterId;
        item.resolvedMode = state.resolvedMode;
    }

    /** Ngày tuần 1 dùng cho học kỳ đang chọn: ngày tự nhập, rồi ngày đọc được nếu hợp mùa, rồi ngày đã lưu. */
    function weekOneFor(sem) {
        const meta = state.result?.meta || {};
        return meta.week_typed || (weekStartFits(meta.week_start, sem) ? meta.week_start : sem?.weekStartDate || '');
    }

    async function saveConfirmed() {
        const effMode = activeEffectiveMode();
        const semList = await getAll('semesters');
        let sem = semList.find((s) => s.semesterId === state.targetSemesterId);
        if (!sem) {
            sem = await ensureSemesterExists('2026-2027', '1');
        }
        const activeRows = state.editedRows.filter((r) => r._include !== false);
        if (effMode==='timetable' && !activeRows.length) return toast('Chọn ít nhất một dòng trước khi lưu.', 'error');
        if (effMode === 'timetable' && activeRows.some(r => !(r.thu>=2 && r.thu<=8) || !r.start || !r.end || r.end<=r.start ||
            !r.tiet?.length || r.tiet.some(n=>!PERIODS[n]) || !r.tuan?.length || r.tuan.some(n=>!Number.isInteger(n)||n<1||n>30))) {
            toast('Kiểm tra thứ, giờ, tiết và tuần của các dòng được chọn. Nhập số cách nhau bằng dấu phẩy.', 'warning');
            return;
        }
        if (effMode === 'exam' && activeRows.some(r => !r.iso_date || !r.gio)) {
            toast('Bổ sung ngày và giờ thi trước khi lưu.', 'warning');
            return;
        }
        const origDataUrl = state.keepImage && state.rawFile ? await readAsDataUrl(state.rawFile) : null;
        let savedCount = 0, changed = 0, removed = 0;

        if (effMode === 'timetable') {
            for (const r of activeRows) {
                if (![2,3,4,5,6,7,8].includes(Number(r.thu)) || !r.tiet?.length || !r.tiet.every((n,i)=>PERIODS[n] && (!i || n===r.tiet[i-1]+1)) || r.tuan?.some(n=>!Number.isInteger(n)) || (r.provisional && !r.tuan?.length)) return toast('Kiểm tra thứ, tiết liên tiếp và tuần học từng dòng. Ví dụ 1-3,5 cho tuần học.', 'error');

            }
            const plan = planMerge('timetable', (await getAll('timetables')).filter((t) => t.semesterId === sem.semesterId), state.editedRows);
            const palette = ['#E8F0FF', '#EEE8FF', '#FEF5DC', '#FDE8EA', '#DCF4EE', '#E6F4FE'];
            const toAdd = [];
            activeRows.forEach((r, idx) => {
                const step = plan.rows[state.editedRows.indexOf(r)]; // tính cả dòng không chọn, để buổi đó không bị coi là ảnh không có
                if ((!r.ten_mon && !r.ma_hp) || step.state === 'same') return;
                const periods = Array.isArray(r.tiet) ? r.tiet : String(r.tiet || '').split(',').map(Number).filter(Boolean);
                const weeks = Array.isArray(r.tuan) ? r.tuan : String(r.tuan || '').split(',').map(Number).filter(Boolean);
                const startT = r.start || (periods.length && PERIODS[periods[0]] ? PERIODS[periods[0]][0] : '07:00');
                const endT = r.end || (periods.length && PERIODS[periods[periods.length - 1]] ? PERIODS[periods[periods.length - 1]][1] : '08:45');
                const fresh = {
                    timetableId: uid('tt'),
                    semesterId: sem.semesterId,
                    courseCode: r.ma_hp || '',
                    courseName: r.ten_mon || r.ma_hp || 'Học phần',
                    classroom: r.phong || '',
                    weekday: Number(r.thu),
                    credits: Number(r.tin_chi) || null,
                    group: r.nhom || '',
                    periods,
                    startPeriod: periods[0] || null,
                    endPeriod: periods[periods.length - 1] || null,
                    startTime: startT,
                    endTime: endT,
                    studyWeeks: weeks,
                    courseGroup: r.nhom || '',
                    classSize: r.si_so || '',
                    sessionLabel: r.buoi || '',
                    lecturer: r.giang_vien || '',
                    classType: r.loai_hp || 'Lý thuyết',
                    color: palette[idx % palette.length],
                    sourceImageId: state.keepImage ? 'ocr' : '',
                };
                const { old } = step;
                toAdd.push(old ? updated('timetable', old, fresh, ['color', 'classType', 'sourceImageId']) : fresh);
                changed += old ? 1 : 0;
            });
            if (weekOneFor(sem)) {
                sem.weekStartDate = weekOneFor(sem);
                await putItem('semesters', sem, true);
            }
            if (state.replaceAll && state.batchQueue.length < 2) {
                for (const t of plan.left) await deleteItem('timetables', t.timetableId, true);
                removed = plan.left.length;
            }
            await bulkPut('timetables', toAdd);
            savedCount = toAdd.length;
        } else if (effMode === 'exam') {
            const plan = planMerge('exam', (await getAll('examinations')).filter((e) => e.semesterId === sem.semesterId), state.editedRows);
            const toAdd = [];
            activeRows.forEach((r) => {
                let iso = r.iso_date || '';
                if (!iso && r.ngay && /^\d{2}-\d{2}-\d{4}$/.test(r.ngay)) {
                    const [d, m, y] = r.ngay.split('-');
                    iso = `${y}-${m}-${d}`;
                }
                const step = plan.rows[state.editedRows.indexOf(r)]; // tính cả dòng không chọn, để buổi đó không bị coi là ảnh không có
                if ((!r.ten_mon && !r.ma_hp) || step.state === 'same') return;
                const fresh = {
                    examId: uid('ex'),
                    semesterId: sem.semesterId,
                    courseCode: r.ma_hp || '',
                    courseName: r.ten_mon || r.ma_hp || 'Môn thi',
                    examDate: iso,
                    startTime: r.gio || '07:30',
                    endTime: '',
                    classroom: r.phong || '',
                    courseGroup: r.nhom || '',
                    examGroup: r.nhom_thi || '',
                    sessionLabel: r.buoi || '',
                    deferDate: r.hoan || '',
                    deferReason: r.ly_do || '',
                    approval: r.duyet || '',
                    approvalDate: r.ngay_duyet || '',
                    sbd: r.sbd || '',
                    examMethod: r.hinh_thuc || '',
                    examType: r.ky_thi || 'Cuối kỳ',
                    notes: '',
                    status: 'upcoming',
                    reminderLeads: ['7d', '3d', '1d', '3h', '30m'],
                };
                const { old } = step;
                toAdd.push(old ? updated('exam', old, fresh, ['reminderLeads']) : fresh);
                changed += old ? 1 : 0;
            });
            if (state.result?.meta?.faculty_courses?.length) {
                sem.facultyCourses = state.result.meta.faculty_courses;
                await putItem('semesters',sem,true);
            }
            await bulkPut('examinations', toAdd);
            savedCount = toAdd.length;
        } else if (effMode === 'transcript') {
            const rule = ruleForCohort(profile?.cohort);
            const before = await getAll('student_courses');
            const plan = planMerge('transcript', before.filter((c) => c.semesterId === sem.semesterId), state.editedRows);
            const toAdd = [];
            activeRows.forEach((r) => {
                if (!r.ten_mon) return;
                const attempt = Number(r.lan) || 1;
                const step = plan.rows[state.editedRows.indexOf(r)]; // tính cả dòng không chọn, để buổi đó không bị coi là ảnh không có
                if (step.state === 'same') return;
                const s10 = r.diem_10 !== null && r.diem_10 !== undefined && r.diem_10 !== '' ? Number(r.diem_10) : null;
                let letter = r.diem_he_4 || '';
                let gp = null;
                if (s10 !== null && !Number.isNaN(s10)) {
                    const conv = letterFromScore10(s10, rule);
                    if (!letter) letter = conv.letter;
                    gp = conv.points;
                }
                const status = r.course_status === 'in_progress' || (!letter && s10 === null)
                    ? 'in_progress'
                    : (letter === 'F' ? 'failed' : (r.course_status === 'completed_suggested' ? 'completed' : (r.course_status || 'completed')));
                const fresh = {
                    recordId: uid('sc'),
                    semesterId: sem.semesterId,
                    academicYear: sem.academicYear,
                    semesterType: sem.semesterType,
                    courseCode: r.ma_hp || '',
                    courseName: r.ten_mon,
                    credits: r.tin_chi === 0 || r.tin_chi === "0" ? 0 : Number(r.tin_chi) || 3,
                    score10: s10,
                    letterGrade: letter,
                    gradePoint: gp,
                    courseStatus: status,
                    passOnly: letter === 'P' || (!letter && isConditionCourse(r.ten_mon)) || undefined,
                    source: 'ocr_transcript',
                };
                fresh.attemptNumber = attempt > 1 ? attempt : attemptOf(fresh, before);
                const { old } = step;
                toAdd.push(old ? updated('transcript', old, fresh, r.tin_chi ? [] : ['credits']) : fresh);
                changed += old ? 1 : 0;
            });
            await bulkPut('student_courses', toAdd);
            savedCount = toAdd.length;
        } else if (effMode === 'cpa') {
            const p = await getProfile();
            p.summarySnapshot = {
                ...state.editedSummary,
                semesterId: sem.semesterId,
                confirmedAt: new Date().toISOString(),
            };
            await putItem('student_profile', p);
            savedCount = 1;
        } else if (effMode === 'grade_summary') {
            const rule = ruleForCohort(profile?.cohort);
            const sum = state.editedSummary || {};
            const s10 = sum.diem_10 !== null && sum.diem_10 !== undefined && sum.diem_10 !== '' ? Number(sum.diem_10) : null;
            const conv = s10 !== null ? letterFromScore10(s10, rule) : { letter: sum.diem_chu || '', points: null };
            const fresh = {
                recordId: uid('sc'),
                semesterId: sem.semesterId,
                academicYear: sem.academicYear,
                semesterType: sem.semesterType,
                courseCode: sum.ma_hp || '',
                courseName: sum.ten_mon || sum.ma_hp || 'Học phần từ ảnh quét',
                credits: Number(sum.tin_chi) || 3,
                bp: sum.bp !== '' && sum.bp != null ? Number(sum.bp) : null,
                gk: sum.gk !== '' && sum.gk != null ? Number(sum.gk) : null,
                ck: sum.ck !== '' && sum.ck != null ? Number(sum.ck) : null,
                score10: s10,
                letterGrade: sum.diem_chu || conv.letter,
                gradePoint: conv.points,
                courseStatus: (s10 === null && !sum.diem_chu) ? 'in_progress' : ((sum.diem_chu || conv.letter) === 'F' ? 'failed' : 'completed'),
                source: 'ocr_grade_summary',
            };
            // Môn đang học đã có sẵn trong học kỳ này thì điền điểm vào đó, không tạo thêm một dòng trùng.
            const all = await getAll('student_courses');
            const key = courseKeys([...all, fresh]);
            const old = all.find((c) => c.semesterId === sem.semesterId && key(c) === key(fresh));
            await putItem('student_courses', old ? updated('transcript', old, fresh, ['source', !sum.ten_mon && 'courseName', !Number(sum.tin_chi) && 'credits', !fresh.letterGrade && 'courseStatus']) : { ...fresh, attemptNumber: attemptOf(fresh, all) });
            changed += old ? 1 : 0;
            savedCount = 1;
        }

        // Save OCR job audit log (original image retained ONLY if user opted in)
        await putItem('ocr_jobs', {
            ocrJobId: uid('ocr'),
            imageType: effMode,
            originalImage: origDataUrl,
            processingStatus: 'confirmed',
            extractedData: effMode === 'cpa' || effMode === 'grade_summary' ? state.editedSummary : activeRows,
            confidence: state.result?.confidence || state.result?.detectionConfidence || 0,
            semesterId: sem.semesterId,
        });

        const added = savedCount - changed;
        const done = [added && `thêm ${added}`, changed && `sửa ${changed}`, removed && `bỏ ${removed} buổi cũ`].filter(Boolean).join(', ');
        toast(done ? `Đã lưu vào ${semesterFullLabel(sem)}: ${done}.` : 'Các dòng này đã có sẵn nên không lưu thêm.', 'success');

        // If working inside a batch queue, advance to the next unconfirmed item instead of leaving!
        if (state.activeQueueId && state.batchQueue.length > 1) {
            const curItem = state.batchQueue.find((q) => q.id === state.activeQueueId);
            if (curItem) curItem.status = 'saved';
            const next = state.batchQueue.find((q) => q.status === 'ready');
            if (next) {
                loadQueueItemToReview(next);
                paint();
                return;
            }
            const stillPending = state.batchQueue.some((q) => q.status === 'pending' || q.status === 'scanning');
            if (stillPending) {
                state.step = 'pick';
                paint();
                return;
            }
            state.batchQueue = [];
            state.activeQueueId = null;
        }

        if (effMode === 'timetable') navigate('timetable',{semesterId:sem.semesterId});
        else if (effMode === 'exam') navigate('exams',{semesterId:sem.semesterId});
        else navigate('grades');
    }

    function renderBatchStrip() {
        if (!state.batchQueue.length) return '';
        const statusMap = {
            pending: ['Chờ quét', 'badge-muted'],
            scanning: ['Đang quét...', 'badge-blue'],
            ready: ['Chờ xác nhận', 'badge-orange'],
            saved: ['Đã lưu', 'badge-green'],
            error: ['Lỗi', 'badge-red'],
        };
        return `
            <div class="card" style="margin-bottom:14px;padding:12px 14px;">
                <div class="row-between" style="margin-bottom:8px;">
                    <div class="small fw-800">${icon('layers')} Các ảnh đang quét (${state.batchQueue.filter((q) => q.status === 'saved').length}/${state.batchQueue.length} đã lưu)</div>
                    <button class="btn btn-outline btn-sm" id="btnClearBatch">Đóng</button>
                </div>
                <div class="xs muted" id="batchProgress" aria-live="polite"></div>
                <div class="batch-strip">
                    ${state.batchQueue.map((q) => {
                        const [lbl, cls] = statusMap[q.status] || statusMap.pending;
                        const active = q.id === state.activeQueueId;
                        return `
                            <button type="button" class="batch-chip ${active ? 'active' : ''}" data-bq="${esc(q.id)}" ${q.status === 'ready' || q.status === 'saved' ? '' : 'disabled'}>
                                <span class="xs fw-700" style="max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(q.name)}</span>
                                <span class="badge ${cls}" style="font-size:10px;">${lbl}</span>
                            </button>
                        `;
                    }).join('')}
                </div>
                ${state.batchQueue.filter((q) => q.status === 'error').map((q) => `<div class="warn-strip" style="margin-top:8px;">${icon('alert-triangle')}<span><strong>${esc(q.name)}</strong>: ${esc(q.error)}</span></div>`).join('')}
            </div>
        `;
    }

    function paint() {
        const modeObj = modeMetaById(state.mode);
        const effMode = activeEffectiveMode();
        const effObj = modeMetaById(effMode);

        container.innerHTML = `
            ${state.step === 'pick' ? `
            <section class="hero-blue">
                <h1 class="hero-title">Quét ảnh từ QLHT</h1>
                <div class="small" style="opacity:0.9;margin-top:6px;">Chụp màn hình hoặc chụp bằng điện thoại đều được. App đọc ảnh rồi cho bạn kiểm tra, bạn bấm lưu thì mới lưu.</div>
            </section>

            <div class="scan-modes" role="group" aria-label="Loại ảnh">
                ${OCR_MODES.map((m) => `<button type="button" class="chip ${state.mode === m.id ? 'active' : ''}" data-mode="${m.id}" aria-pressed="${state.mode === m.id}">${icon(m.ic)} ${esc(m.title)}</button>`).join('')}
            </div>
            <p class="xs muted" style="margin:0 0 12px;">${esc(modeObj.desc)}</p>
            ` : `<h1 style="font-size:20px;margin:4px 0 12px;">${{ edit: 'Cắt ảnh sát bảng', loading: 'Đang đọc ảnh', review: 'Kiểm tra trước khi lưu' }[state.step]}</h1>`}

            ${state.mode === 'transcript' && state.step === 'pick' ? `
                <div class="row" style="gap:8px;margin-bottom:12px;">
                    <span class="xs muted fw-700">Nguồn ảnh bảng điểm:</span>
                    ${SOURCE_MODES.map((sm) => `
                        <button type="button" class="chip ${state.sourceMode === sm.id ? 'active' : ''}" data-src-mode="${sm.id}">${esc(sm.label)}</button>
                    `).join('')}
                </div>
            ` : ''}

            ${renderBatchStrip()}
            ${state.error ? `<div class="error-strip" style="margin-bottom:14px;">${icon('alert-circle')} ${esc(state.error)}</div>` : ''}

            <div id="ocrStage"></div>
        `;
        renderIcons(container);

        container.querySelectorAll('[data-mode]').forEach((btn) => {
            btn.onclick = () => {
                state.mode = btn.dataset.mode;
                if (state.mode !== 'auto') state.resolvedMode = state.mode;
                state.step = 'pick';
                state.error = '';
                state.batchQueue = [];
                state.activeQueueId = null;
                paint();
            };
        });
        container.querySelectorAll('[data-src-mode]').forEach((btn) => {
            btn.onclick = () => {
                state.sourceMode = btn.dataset.srcMode;
                paint();
            };
        });
        const btnClearB = container.querySelector('#btnClearBatch');
        if (btnClearB) {
            btnClearB.onclick = () => {
                state.batchQueue = [];
                state.activeQueueId = null;
                state.step = 'pick';
                paint();
            };
        }
        container.querySelectorAll('[data-bq]').forEach((btn) => {
            btn.onclick = () => {
                syncBackToActiveQueue();
                const found = state.batchQueue.find((q) => q.id === btn.dataset.bq);
                if (found && (found.status === 'ready' || found.status === 'saved')) {
                    loadQueueItemToReview(found);
                    paint();
                }
            };
        });

        const stage = container.querySelector('#ocrStage');
        if ((state.step==='pick' && state.mode==='timetable' && !state.batchQueue.length) || (state.step==='review' && effMode==='timetable')) {
            addLookup(stage);
            if (state.step === 'pick') stage.insertAdjacentHTML('beforebegin','<p class="small muted" style="margin:10px 0">Để chữ nằm ngang và giữ hàng tiêu đề. Nếu bảng dài, cắt 5–10 dòng mỗi ảnh. Kiểm tra thứ, nhóm và tuần nghỉ trước khi lưu. <a href="https://daotao.ued.udn.vn/wp-content/uploads/2025/08/2025-0804-ThongBao-DieuChinh-KhungThoiGian-GiangDay.pdf" target="_blank" rel="noopener">Giờ tiết 1–12 của UED</a></p>');
        }

        if (state.step === 'pick') {
            stage.innerHTML = `
                <div class="card">
                    <div class="dropzone" id="ocrDrop">
                        <div class="quick-icon" style="width:52px;height:52px;margin:0 auto 10px;">${icon('upload-cloud')}</div>
                        <div class="fw-800" style="font-size:16px;">Chọn ảnh ${state.mode === 'auto' ? 'chụp trang QLHT' : esc(modeObj.title.toLowerCase())}</div>
                        <div class="small muted" style="margin:6px 0 14px;">Một ảnh thì cắt và chỉnh được trước khi quét. Chọn 2 đến 6 ảnh thì quét lần lượt. Để chữ nằm ngang, thấy cả hàng tiêu đề.</div>
                        <div class="row" style="justify-content:center;">
                            <label class="btn btn-primary">${icon('image')} Chọn ảnh<input type="file" id="fileGallery" accept="image/*" multiple hidden /></label>
                            <label class="btn btn-yellow">${icon('camera')} Chụp ảnh<input type="file" id="fileCamera" accept="image/*" capture="environment" hidden /></label>
                        </div>
                    </div>
                    <div class="warn-strip" style="margin-top:14px;">
                        ${icon('info')}
                        <span id="scanWhere">${canScanHere() && !cannotHere
                            ? 'Máy bạn tự đọc ảnh, ảnh không gửi đi đâu. Chỉ chữ trong ảnh được gửi lên để đối chiếu mã môn, máy chủ không lưu lại.'
                            : 'Máy này không tự đọc được ảnh. App sẽ hỏi bạn trước khi gửi ảnh cho máy chủ đọc.'}</span>
                    </div>
                </div>
            `;
            renderIcons(stage);
            if (canScanHere() && !cannotHere) readerSaved().then((saved) => {
                if (!saved) stage.querySelector('#scanWhere')?.append(' Lần đầu cần tải bộ đọc ảnh khoảng 20 MB, nên dùng Wi-Fi.');
            });

            const handleFiles = (fileList) => {
                const files = Array.from(fileList || []).filter(Boolean);
                if (!files.length) return;
                if (files.length === 1) {
                    state.batchQueue = [];
                    state.activeQueueId = null;
                    state.rawFile = files[0];
                    state.step = 'edit';
                    paint();
                } else {
                    runBatchQueue(files);
                }
            };
            stage.querySelector('#fileGallery').onchange = (e) => handleFiles(e.target.files);
            stage.querySelector('#fileCamera').onchange = (e) => handleFiles(e.target.files);
            const dz = stage.querySelector('#ocrDrop');
            dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('drag'); };
            dz.ondragleave = () => dz.classList.remove('drag');
            dz.ondrop = (e) => {
                e.preventDefault();
                dz.classList.remove('drag');
                handleFiles(e.dataTransfer.files);
            };

            if (['timetable', 'exam'].includes(state.mode)) addPaste(stage);

            // Render OCR Scan History (ocr_jobs)
            getAll('ocr_jobs').then((jobs) => {
                if (!jobs.length || state.step !== 'pick') return;
                const sorted = jobs.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(0, 8);
                const histEl = document.createElement('div');
                histEl.className = 'card';
                histEl.style.marginTop = '16px';
                const modeLabel = (id) => modeMetaById(id).title || id;
                histEl.innerHTML = `
                    <div class="card-title"><span>Đã quét gần đây (${jobs.length})</span></div>
                    <div class="stack" style="gap:8px;">
                        ${sorted.map((j) => {
                            const cnt = Array.isArray(j.extractedData) ? `${j.extractedData.length} dòng` : 'Tóm tắt';
                            return `
                                <div class="row-between" style="border:1px solid var(--border);border-radius:12px;padding:8px 12px;">
                                    <div class="row" style="gap:10px;min-width:0;">
                                        ${j.originalImage ? `<img src="${esc(j.originalImage)}" alt="Ảnh đã quét" style="width:40px;height:40px;object-fit:cover;border-radius:8px;border:1px solid var(--border);" />` : `<span class="quick-icon" style="width:36px;height:36px;">${icon('file-text')}</span>`}
                                        <div style="min-width:0;">
                                            <div class="fw-700 small">${esc(modeLabel(j.imageType))} · ${cnt}</div>
                                            <div class="xs muted tabular">${esc((j.createdAt || '').replace('T', ' ').slice(0, 16))} · Độ tin cậy ${j.confidence || 0}%</div>
                                        </div>
                                    </div>
                                    <button class="btn btn-outline btn-sm btn-icon" data-del-job="${esc(j.ocrJobId)}" aria-label="Xóa lịch sử">${icon('trash-2')}</button>
                                </div>
                            `;
                        }).join('')}
                    </div>
                `;
                stage.appendChild(histEl);
                renderIcons(histEl);
                histEl.querySelectorAll('[data-del-job]').forEach((btn) => {
                    btn.onclick = async () => {
                        await deleteItem('ocr_jobs', btn.dataset.delJob);
                        toast('Đã xóa', 'success');
                        paint();
                    };
                });
            }).catch(() => {});
            return;
        }

        if (state.step === 'edit') {
            mountImageEditor(stage, state.rawFile, {
                onCancel: () => { state.step = 'pick'; paint(); },
                onConfirm: (processed, raw) => runOcr(processed, raw),
            });
            return;
        }

        if (state.step === 'loading') {
            stage.innerHTML = `
                <div class="card empty-state">
                    <div class="empty-icon">${icon('scan-text')}</div>
                    <h4>Đang đọc ảnh</h4>
                    <p><span id="ocrProgress" aria-live="polite">Đang chuẩn bị ảnh…</span></p>
                </div>
            `;
            renderIcons(stage);
            return;
        }

        // Step: review
        const warnings = state.result?.warnings || [];
        const targetSem = semesters.find((s) => s.semesterId === state.targetSemesterId);
        const semOptions = semesters.map((s) => `<option value="${esc(s.semesterId)}" ${s.semesterId === state.targetSemesterId ? 'selected' : ''}>${esc(semesterFullLabel(s))}</option>`).join('');
        const autoBanner = state.result?.autoDetected
            ? `<div class="ok-strip">${icon('sparkles')}<span>App nhận ra đây là <strong>${esc(effObj.title.toLowerCase())}</strong>. Không đúng thì bấm Ảnh khác và chọn loại ảnh.</span></div>`
            : '';
        const mismatchMeta = state.result?.modeMismatch ? modeMetaById(state.result.detectedMode) : null;
        const mismatchBanner = mismatchMeta
            ? `<div class="warn-strip row-between" style="flex-wrap:wrap;gap:8px;">
                <span class="row" style="gap:6px;">${icon('alert-triangle')} Ảnh này có vẻ là <strong>${esc(mismatchMeta.title)}</strong> (${state.result.detectionConfidence || 0}%).</span>
                <button type="button" class="btn btn-soft btn-sm" id="btnSwitchDetected">Chuyển sang ${esc(mismatchMeta.title)} &amp; Quét lại</button>
              </div>`
            : '';

        stage.innerHTML = `
            <div class="card stack">
                <div class="row-between">
                    <div>
                        <h3 style="margin:0;">${esc(effObj.title)}</h3>
                        <div class="xs muted">So với ảnh bên dưới, nhất là các dòng tô vàng.</div>
                    </div>
                    <div class="row">
                        <button class="btn btn-outline btn-sm" id="btnReprocess">${icon('rotate-cw')} Cắt lại</button>
                        <button class="btn btn-outline btn-sm" id="btnNewScan">${icon('image-plus')} Ảnh khác</button>
                    </div>
                </div>

                ${autoBanner}
                ${mismatchBanner}
                ${warnings.map((w) => `<div class="warn-strip">${icon('alert-triangle')}<span>${esc(w)}</span></div>`).join('')}

                ${state.processedFile ? '<details class="scan-image" open><summary>Ảnh đã quét</summary><div><img alt="Ảnh đã quét"></div></details>' : ''}

                <div class="form-grid" style="align-items:end;">
                    <div class="field">
                        <label>Lưu vào học kỳ</label>
                        <select class="select" id="ocrTargetSem">${semOptions}</select>
                    </div>
                    <label class="row small" style="cursor:pointer;padding-bottom:10px;">
                        <input type="checkbox" id="chkKeepImg" ${state.keepImage ? 'checked' : ''} />
                        Giữ ảnh gốc trên máy này
                    </label>
                </div>

                ${effMode==='timetable'?`<label>Ngày bắt đầu tuần 1 (áp dụng cho học kỳ đã chọn)
                    <input class="input" type="date" id="weekOne" value="${esc(weekOneFor(targetSem))}"></label>${state.result?.meta?.week_start && !state.result.meta.week_typed && targetSem && !weekStartFits(state.result.meta.week_start, targetSem) ? `<div class="warn-strip" id="weekOff"><span>QLHT ghi tuần 1 từ ${esc(state.result.meta.week_start.split('-').reverse().join('/'))}, đó là ngày của học kỳ khác. Ứng dụng giữ ngày của ${esc(semesterFullLabel(targetSem).toLowerCase())}.</span></div>` : ''}`:''}
                ${effMode==='exam' && state.result?.meta?.faculty_courses?.length?`<details><summary>Học phần khoa bố trí · chưa có ngày thi</summary>
                    ${state.result.meta.faculty_courses.map((c,i)=>`<div class="form-grid">${Object.entries({ma_hp:'Mã HP',ten_mon:'Tên môn',nhom:'Nhóm',tin_chi:'TC',hinh_thuc:'Hình thức'}).map(([k,l])=>`<label>${l}<input class="input" data-faculty="${i}" data-prop="${k}" value="${esc(c[k]??'')}"></label>`).join('')}</div>`).join('')}</details>`:''}
                <div id="ocrReviewBody"></div>
                ${effMode === 'timetable' && state.leftover && state.batchQueue.length < 2 ? `<label class="row small" style="cursor:pointer;">
                    <input type="checkbox" id="chkReplaceAll" ${state.replaceAll ? 'checked' : ''} />
                    Bỏ ${state.leftover} buổi đã lưu trong học kỳ này mà ảnh không có. Chọn khi lần quét trước bị sai.
                </label>` : ''}

                <div class="row-between review-save">
                    <button class="btn btn-outline" id="btnCancelReview">Bỏ</button>
                    <button class="btn btn-success" id="btnConfirmSave">${icon('check')} Lưu</button>
                </div>
            </div>
        `;
        renderIcons(stage);

        const preview = stage.querySelector('.scan-image img');
        if (preview) {
            preview.src = URL.createObjectURL(state.processedFile);
            preview.onload = () => URL.revokeObjectURL(preview.src);
            preview.onerror = () => preview.closest('details').remove(); // HEIC trên trình duyệt không mở được
            preview.onclick = () => preview.classList.toggle('zoomed');
        }
        const weekOne = stage.querySelector('#weekOne');
        if(weekOne) weekOne.onchange=()=>{(state.result.meta??={}).week_typed=weekOne.value;};
        stage.querySelectorAll('[data-faculty]').forEach(input=>input.oninput=()=>{
            state.result.meta.faculty_courses[+input.dataset.faculty][input.dataset.prop]=input.value;
        });
        const btnSwitch = stage.querySelector('#btnSwitchDetected');
        if (btnSwitch && mismatchMeta) {
            btnSwitch.onclick = () => {
                state.mode = mismatchMeta.id;
                state.resolvedMode = mismatchMeta.id;
                runOcr(state.processedFile || state.rawFile, state.rawFile);
            };
        }
        stage.querySelector('#ocrTargetSem').onchange = async (e) => {
            state.targetSemesterId = e.target.value;
            await markDuplicatesFor(effMode, state.targetSemesterId, state.editedRows);
            syncBackToActiveQueue();
            paint();
        };
        const replace = stage.querySelector('#chkReplaceAll');
        if (replace) replace.onchange = () => { state.replaceAll = replace.checked; };
        stage.querySelector('#chkKeepImg').onchange = (e) => { state.keepImage = e.target.checked; };
        stage.querySelector('#btnReprocess').onclick = () => { state.step = 'edit'; paint(); };
        stage.querySelector('#btnNewScan').onclick = () => { state.step = 'pick'; paint(); };
        stage.querySelector('#btnCancelReview').onclick = () => { state.step = 'pick'; paint(); };
        stage.querySelector('#btnConfirmSave').onclick = () => saveConfirmed().catch((e) => toast(e.message, 'error'));

        const body = stage.querySelector('#ocrReviewBody');

        if (effMode === 'cpa') {
            const s = state.editedSummary || {};
            body.innerHTML = `
                <div class="form-grid">
                    <div class="field"><label>CPA tích lũy (hệ 4)</label><input class="input tabular" data-sk="cpa_4" type="number" step="0.01" min="0" max="4" value="${esc(s.cpa_4 ?? '')}" /></div>
                    <div class="field"><label>GPA học kỳ (hệ 4)</label><input class="input tabular" data-sk="gpa_4" type="number" step="0.01" min="0" max="4" value="${esc(s.gpa_4 ?? '')}" /></div>
                    <div class="field"><label>CPA tích lũy (hệ 10)</label><input class="input tabular" data-sk="cpa_10" type="number" step="0.01" min="0" max="10" value="${esc(s.cpa_10 ?? '')}" /></div>
                    <div class="field"><label>GPA học kỳ (hệ 10)</label><input class="input tabular" data-sk="gpa_10" type="number" step="0.01" min="0" max="10" value="${esc(s.gpa_10 ?? '')}" /></div>
                    <div class="field"><label>Tín chỉ tích lũy</label><input class="input tabular" data-sk="accumulated_credits" type="number" min="0" value="${esc(s.accumulated_credits ?? '')}" /></div>
                    <div class="field"><label>Tín chỉ đăng ký HK</label><input class="input tabular" data-sk="registered_credits" type="number" min="0" value="${esc(s.registered_credits ?? '')}" /></div>
                    <div class="field"><label>Tín chỉ nợ / không đạt</label><input class="input tabular" data-sk="failed_credits" type="number" min="0" value="${esc(s.failed_credits ?? '')}" /></div>
                    <div class="field"><label>Điểm rèn luyện HK</label><input class="input tabular" data-sk="drl_semester" type="number" min="0" max="100" value="${esc(s.drl_semester ?? '')}" /></div>
                    <div class="field"><label>ĐRL tích lũy</label><input class="input tabular" data-sk="drl_cumulative" type="number" min="0" max="100" value="${esc(s.drl_cumulative ?? '')}" /></div>
                    <div class="field"><label>Xếp loại học lực</label><input class="input" data-sk="classification" value="${esc(s.classification ?? '')}" placeholder="Xuất sắc / Giỏi / Khá..." /></div>
                </div>
            `;
            body.querySelectorAll('[data-sk]').forEach((inp) => {
                inp.oninput = () => {
                    state.editedSummary = state.editedSummary || {};
                    state.editedSummary[inp.dataset.sk] = inp.type === 'number' ? (inp.value === '' ? null : Number(inp.value)) : inp.value;
                    syncBackToActiveQueue();
                };
            });
            return;
        }

        if (effMode === 'grade_summary') {
            const s = state.editedSummary || {};
            body.innerHTML = `
                <div class="form-grid">
                    <div class="field"><label>Tên học phần</label><input class="input" id="gsCourseName" data-sk="ten_mon" value="${esc(s.ten_mon ?? '')}" placeholder="Tìm tên môn..." /></div>
                    <div class="field"><label>Mã học phần</label><input class="input tabular" data-sk="ma_hp" value="${esc(s.ma_hp ?? '')}" /></div>
                    <div class="field"><label>Tín chỉ</label><input class="input tabular" data-sk="tin_chi" type="number" min="1" max="15" value="${esc(s.tin_chi ?? 3)}" /></div>
                    <div class="field"><label>Chuyên cần</label><input class="input tabular" data-sk="chuyen_can" type="number" step="0.1" min="0" max="10" value="${esc(s.chuyen_can ?? '')}" /></div>
                    <div class="field"><label>Điểm bộ phận (BP)</label><input class="input tabular" data-sk="bp" type="number" step="0.1" min="0" max="10" value="${esc(s.bp ?? '')}" /></div>
                    <div class="field"><label>Điểm giữa kỳ (GK)</label><input class="input tabular" data-sk="gk" type="number" step="0.1" min="0" max="10" value="${esc(s.gk ?? '')}" /></div>
                    <div class="field"><label>Điểm cuối kỳ (CK)</label><input class="input tabular" data-sk="ck" type="number" step="0.1" min="0" max="10" value="${esc(s.ck ?? '')}" /></div>
                    <div class="field"><label>Tổng kết (hệ 10)</label><input class="input tabular" data-sk="diem_10" type="number" step="0.1" min="0" max="10" value="${esc(s.diem_10 ?? '')}" /></div>
                </div>
            `;
            body.querySelectorAll('[data-sk]').forEach((inp) => {
                inp.oninput = () => {
                    state.editedSummary = state.editedSummary || {};
                    state.editedSummary[inp.dataset.sk] = inp.type === 'number' ? (inp.value === '' ? null : Number(inp.value)) : inp.value;
                    syncBackToActiveQueue();
                };
            });
            attachCourseAutocomplete(body.querySelector('#gsCourseName'), (picked) => {
                state.editedSummary.ten_mon = picked.ten_mon;
                state.editedSummary.ma_hp = picked.ma_hp || '';
                state.editedSummary.tin_chi = picked.tin_chi || 3;
                body.querySelector('#gsCourseName').value = picked.ten_mon;
                body.querySelector('[data-sk="ma_hp"]').value = picked.ma_hp || '';
                body.querySelector('[data-sk="tin_chi"]').value = picked.tin_chi || 3;
                syncBackToActiveQueue();
            });
            return;
        }

        // Table review for timetable, exam, transcript
        if (!state.editedRows.length) {
            body.innerHTML = `<div class="empty-state"><p>Không tách được dòng dữ liệu nào. Bạn có thể nhấn <strong>Cắt lại</strong> để cắt sát bảng hơn hoặc thêm thủ công ở màn hình chính.</p></div>`;
            return;
        }

        const confBadge = (c) => {
            const n = Number(c || 0);
            const cls = n >= 80 ? 'badge-green' : (n >= 60 ? 'badge-orange' : 'badge-red');
            return `<span class="badge ${cls} tabular">${n}%</span>`;
        };

        const dupCount = state.editedRows.filter((r) => r._duplicate).length;
        const clash = effMode === 'timetable' ? clashesInside(state.editedRows) : [];
        const marks = (r, i) => [r._duplicate && 'Đã lưu', r._update && 'Sửa bản đã lưu', clash[i] && `Trùng giờ với ${esc(clash[i])}, xem lại`]
            .filter(Boolean).map((t) => `<div class="xs"><span class="badge badge-orange">${t}</span></div>`).join('');
        const toolbarHtml = `
            <div class="row-between" style="margin-bottom:8px;">
                <div class="row" style="gap:8px;">
                    <button type="button" class="btn btn-outline btn-sm" id="btnOcrSelectAll">Chọn tất cả</button>
                    ${dupCount ? `<button type="button" class="btn btn-soft btn-sm" id="btnOcrSkipDups">Bỏ ${dupCount} dòng trùng</button>` : ''}
                </div>
                <span class="xs muted">Đang chọn <strong>${state.editedRows.filter((r) => r._include !== false).length}/${state.editedRows.length}</strong> dòng để lưu</span>
            </div>
        `;

        if (effMode === 'timetable') {
            body.innerHTML = toolbarHtml + `
                <div class="table-wrap review-wrap">
                    <table class="data-table review-table">
                        <thead><tr><th>Lưu</th><th>Mã HP</th><th>Tên học phần</th><th>Thứ</th><th>Tiết</th><th>Tuần học</th><th>Phòng</th><th>Nhóm HP</th><th>TC</th><th>Sĩ số</th><th>Buổi</th><th>Giảng viên</th><th>Bắt đầu</th><th>Kết thúc</th><th>Độ tin cậy</th><th></th></tr></thead>
                        <tbody>
                            ${state.editedRows.map((r, i) => `
                                <tr class="${r._duplicate || clash[i] ? 'row-warn' : ((r.confidence || 70) < 65 || r.validation_status === 'needs_review' ? 'row-warn' : '')}">
                                    <td><input type="checkbox" data-inc="${i}" ${r._include !== false ? 'checked' : ''} /></td>
                                    <td><input class="input tabular" style="min-width:92px;padding:6px;" data-i="${i}" data-f="ma_hp" value="${esc(r.ma_hp || '')}" /></td>
                                    <td><input class="input" style="min-width:170px;padding:6px;" data-i="${i}" data-f="ten_mon" value="${esc(r.ten_mon || '')}" />${marks(r, i)}</td>
                                    <td><select class="input" style="min-width:105px" data-i="${i}" data-f="thu"><option value="">Chọn thứ</option>${[2,3,4,5,6,7,8].map(d=>`<option value="${d}" ${Number(r.thu)===d?'selected':''}>${d===8?'Chủ nhật':'Thứ '+d}</option>`).join('')}</select></td>
                                    <td><input class="input tabular" style="width:86px;padding:6px;" data-i="${i}" data-f="tiet" value="${esc(Array.isArray(r.tiet) ? r.tiet.join(',') : (r.tiet || ''))}" /></td>
                                    <td><input class="input tabular" style="min-width:120px;padding:6px;" data-i="${i}" data-f="tuan" value="${esc(Array.isArray(r.tuan) ? weekRanges(r.tuan) : (r.tuan || ''))}" placeholder="1-8, 10-15" /></td>
                                    <td><input class="input" style="width:86px;padding:6px;" data-i="${i}" data-f="phong" value="${esc(r.phong || '')}" /></td>
                                    <td><input class="input" style="min-width:99px" data-i="${i}" data-f="nhom" value="${esc(r.nhom || '')}"/>${r.provisional?'Dự kiến':''}</td>
                                    <td><input class="input" style="min-width:63px" type="number" min="1" max="30" data-i="${i}" data-f="tin_chi" value="${esc(r.tin_chi || '')}"/></td>
                                    <td><input class="input" style="min-width:125px" type="text" data-i="${i}" data-f="si_so" value="${esc(r.si_so || '')}" /></td>
                                    <td><input class="input" style="min-width:125px" type="text" data-i="${i}" data-f="buoi" value="${esc(r.buoi || '')}" /></td>
                                    <td><input class="input" style="min-width:125px" type="text" data-i="${i}" data-f="giang_vien" value="${esc(r.giang_vien || '')}" /></td>
                                    <td><input class="input" style="min-width:125px" type="time" data-i="${i}" data-f="start" value="${esc(r.start || '')}" /></td>
                                    <td><input class="input" style="min-width:125px" type="time" data-i="${i}" data-f="end" value="${esc(r.end || '')}" /></td>
                                    <td>${confBadge(r.confidence)}</td>
                                    <td><button class="btn btn-danger btn-sm btn-icon" data-del="${i}" aria-label="Xóa dòng">${icon('trash-2')}</button></td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        } else if (effMode === 'exam') {
            body.innerHTML = toolbarHtml + `
                <div class="table-wrap review-wrap">
                    <table class="data-table review-table">
                        <thead><tr><th>Lưu</th><th>Mã HP</th><th>Môn thi</th><th>Ngày thi</th><th>Giờ</th><th>Phòng</th><th>SBD</th><th>Hình thức</th><th>Nhóm HP</th><th>Nhóm thi</th><th>Buổi</th><th>Ngày đăng ký hoãn</th><th>Lý do</th><th>Trạng thái duyệt</th><th>Ngày duyệt</th><th>Độ tin cậy</th><th></th></tr></thead>
                        <tbody>
                            ${state.editedRows.map((r, i) => `
                                <tr class="${r._duplicate || clash[i] ? 'row-warn' : ((r.confidence || 70) < 65 || r.validation_status === 'needs_review' ? 'row-warn' : '')}">
                                    <td><input type="checkbox" data-inc="${i}" ${r._include !== false ? 'checked' : ''} /></td>
                                    <td><input class="input tabular" style="min-width:88px;padding:6px;" data-i="${i}" data-f="ma_hp" value="${esc(r.ma_hp || '')}" /></td>
                                    <td><input class="input" style="min-width:160px;padding:6px;" data-i="${i}" data-f="ten_mon" value="${esc(r.ten_mon || '')}" />${marks(r, i)}</td>
                                    <td><input class="input tabular" style="width:130px;padding:6px;" type="date" data-i="${i}" data-f="iso_date" value="${esc(r.iso_date || (r.ngay && r.ngay.includes('-') && r.ngay.length === 10 ? r.ngay.split('-').reverse().join('-') : ''))}" /></td>
                                    <td><input class="input tabular" style="width:84px;padding:6px;" type="time" data-i="${i}" data-f="gio" value="${esc(r.gio || '')}" /></td>
                                    <td><input class="input" style="width:86px;padding:6px;" data-i="${i}" data-f="phong" value="${esc(r.phong || '')}" /></td>
                                    <td><input class="input tabular" style="width:66px;padding:6px;" data-i="${i}" data-f="sbd" value="${esc(r.sbd || '')}" /></td>
                                    <td><input class="input" style="width:110px;padding:6px;" data-i="${i}" data-f="hinh_thuc" value="${esc(r.hinh_thuc || '')}" /></td>
                                    <td><input class="input" style="min-width:125px" type="text" data-i="${i}" data-f="nhom" value="${esc(r.nhom || '')}" /></td>
                                    <td><input class="input" style="min-width:125px" type="text" data-i="${i}" data-f="nhom_thi" value="${esc(r.nhom_thi || '')}" /></td>
                                    <td><input class="input" style="min-width:125px" type="text" data-i="${i}" data-f="buoi" value="${esc(r.buoi || '')}" /></td>
                                    <td><input class="input" style="min-width:125px" type="text" data-i="${i}" data-f="hoan" value="${esc(r.hoan || '')}" /></td>
                                    <td><input class="input" style="min-width:125px" type="text" data-i="${i}" data-f="ly_do" value="${esc(r.ly_do || '')}" /></td>
                                    <td><input class="input" style="min-width:125px" type="text" data-i="${i}" data-f="duyet" value="${esc(r.duyet || '')}" /></td>
                                    <td><input class="input" style="min-width:125px" type="text" data-i="${i}" data-f="ngay_duyet" value="${esc(r.ngay_duyet || '')}" /></td>
                                    <td>${confBadge(r.confidence)}</td>
                                    <td><button class="btn btn-danger btn-sm btn-icon" data-del="${i}" aria-label="Xóa dòng">${icon('trash-2')}</button></td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        } else {
            body.innerHTML = toolbarHtml + `
                <div class="table-wrap review-wrap">
                    <table class="data-table review-table">
                        <thead><tr><th>Lưu</th><th>Mã HP</th><th>Tên học phần</th><th>TC</th><th>Điểm 10</th><th>Chữ</th><th>Lần</th><th>Độ tin cậy</th><th></th></tr></thead>
                        <tbody>
                            ${state.editedRows.map((r, i) => `
                                <tr class="${r._duplicate || clash[i] ? 'row-warn' : ((r.confidence || 70) < 65 || r.validation_status === 'needs_review' ? 'row-warn' : '')}">
                                    <td><input type="checkbox" data-inc="${i}" ${r._include !== false ? 'checked' : ''} /></td>
                                    <td><input class="input tabular" style="min-width:88px;padding:6px;" data-i="${i}" data-f="ma_hp" value="${esc(r.ma_hp || '')}" /></td>
                                    <td><input class="input" style="min-width:170px;padding:6px;" data-i="${i}" data-f="ten_mon" value="${esc(r.ten_mon || '')}" />${marks(r, i)}</td>
                                    <td><input class="input tabular" style="width:52px;padding:6px;" type="number" min="0" max="15" data-i="${i}" data-f="tin_chi" value="${esc(r.tin_chi ?? 3)}" /></td>
                                    <td><input class="input tabular" style="width:68px;padding:6px;" type="number" step="0.1" min="0" max="10" data-i="${i}" data-f="diem_10" value="${esc(r.diem_10 ?? '')}" /></td>
                                    <td><input class="input" style="width:58px;padding:6px;" data-i="${i}" data-f="diem_he_4" value="${esc(r.diem_he_4 || '')}" /></td>
                                    <td><input class="input tabular" style="width:50px;padding:6px;" type="number" min="1" max="5" data-i="${i}" data-f="lan" value="${esc(r.lan ?? 1)}" /></td>
                                    <td>${confBadge(r.confidence)}</td>
                                    <td><button class="btn btn-danger btn-sm btn-icon" data-del="${i}" aria-label="Xóa dòng">${icon('trash-2')}</button></td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        }
        markReviewTable(body, effMode);
        renderIcons(body);

        const btnAll = body.querySelector('#btnOcrSelectAll');
        if (btnAll) btnAll.onclick = () => { state.editedRows.forEach((r) => { r._include = true; }); syncBackToActiveQueue(); paint(); };
        const btnSkip = body.querySelector('#btnOcrSkipDups');
        if (btnSkip) btnSkip.onclick = () => { state.editedRows.forEach((r) => { r._include = !r._duplicate; }); syncBackToActiveQueue(); paint(); };
        body.querySelectorAll('[data-inc]').forEach((chk) => {
            chk.onchange = () => {
                const row = state.editedRows[Number(chk.dataset.inc)];
                if (row) row._include = chk.checked;
                syncBackToActiveQueue();
            };
        });
        body.querySelectorAll('input[data-f="ten_mon"]').forEach((inp) => {
            const idx = Number(inp.dataset.i);
            attachCourseAutocomplete(inp, (picked) => {
                const row = state.editedRows[idx];
                if (!row) return;
                row.ten_mon = picked.ten_mon;
                if (picked.ma_hp) row.ma_hp = picked.ma_hp;
                if (picked.tin_chi) row.tin_chi = picked.tin_chi;
                inp.value = picked.ten_mon;
                const codeInp = body.querySelector(`input[data-i="${idx}"][data-f="ma_hp"]`);
                if (codeInp && picked.ma_hp) codeInp.value = picked.ma_hp;
                const crInp = body.querySelector(`input[data-i="${idx}"][data-f="tin_chi"]`);
                if (crInp && picked.tin_chi) crInp.value = picked.tin_chi;
                syncBackToActiveQueue();
            });
        });

        body.querySelectorAll('input[data-f],select[data-f]').forEach((inp) => {
            const idx = Number(inp.dataset.i);
            const f = inp.dataset.f;
            inp.oninput = () => {
                const row = state.editedRows[idx];
                if (!row) return;
                if (f === 'tiet' || f === 'tuan') {
                    row[f] = [...new Set(inp.value.split(/[,;]/).flatMap(v=>{
                        const m=v.trim().match(/^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?$/);
                        if(!m || +m[1]<1 || +(m[2]||m[1])>(f==='tiet'?15:30) || +(m[2]||m[1])<+m[1]) return [NaN];
                        return Array.from({length:+(m[2]||m[1])-Number(m[1])+1},(_,i)=>i+Number(m[1]));
                    }))].sort((a,b)=>a-b);
                    if(!inp.value.trim()) row[f]=[];
                    if (f === 'tiet') {
                        row.start = PERIODS[row.tiet[0]]?.[0] || '';
                        row.end = PERIODS[row.tiet.at(-1)]?.[1] || '';
                        for (const field of ['start','end']) body.querySelector(`[data-i="${idx}"][data-f="${field}"]`).value = row[field];
                    }
                } else if (f === 'thu'  || f === 'tin_chi' || f === 'lan') {
                    row[f] = inp.value === '' ? null : Number(inp.value);
                } else if (f === 'diem_10') {
                    row[f] = inp.value === '' ? null : Number(inp.value);
                } else {
                    row[f] = inp.value;
                }
                syncBackToActiveQueue();
            };
        });
        body.querySelectorAll('[data-del]').forEach((btn) => {
            btn.onclick = () => {
                state.editedRows.splice(Number(btn.dataset.del), 1);
                syncBackToActiveQueue();
                paint();
            };
        });
    }

    paint();
}
