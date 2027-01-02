/**
 * UED Calculate — Study Hub (Tự học & Tiện ích Sinh viên)
 * 4 local-first student tools backed by IndexedDB v2:
 *   1. Pomodoro & Nhật ký tự học (study_sessions)
 *   2. Theo dõi chuyên cần 20% / Cảnh báo cấm thi UED (attendance_logs)
 *   3. Dự toán học phí tín chỉ UED (Sư phạm NĐ116 vs Cử nhân ngoài SP)
 *   4. Kế hoạch ôn thi (hub/review-plan.js)
 */
import { deleteItem, getAll, getById, getCurrentSemester, putItem, uid } from '../db.js';
import { renderReview } from '../hub/review-plan.js';
import { dueOf, isDue, review } from '../hub/srs.js';
import { localIso, vnDate } from '../hub/agenda.js';
import { attendanceOf, lastMeeting, periodsOf } from '../hub/attendance.js';
import { courseKey, semesterCourses } from '../hub/courses.js';
import { attemptOf, formatVnNumber } from '../calc-engine.js';
import { confirmDialog, esc, icon, renderIcons, semesterShortLabel, setFocusLock, toast } from '../ui.js';

const PRESETS = [
    { id: '40_20', work: 40, brk: 20, label: '40/20 Học sâu' },
    { id: '25_5', work: 25, brk: 5, label: '25/5 Pomodoro' },
    { id: '45_15', work: 45, brk: 15, label: '45/15 Chuẩn tiết' },
    { id: '50_10', work: 50, brk: 10, label: '50/10 Deep Work' },
    { id: 'custom', work: 40, brk: 20, label: 'Tùy chỉnh' },
];

const AMBIENT_MODES = [
    { id: 'off', label: 'Tắt âm nền' },
    { id: 'rain', label: 'Tiếng mưa nhẹ' },
    { id: 'brown', label: 'Sóng nâu (Brown Noise)' },
    { id: 'library', label: 'Âm nền thư viện' },
];

// Persistent timer + Focus Lock + ambient engine across route transitions
const timerState = {
    presetId: '40_20',
    workMin: 40,
    breakMin: 20,
    phase: 'work', // work | break
    remainingSec: 40 * 60,
    running: false,
    intervalId: null,
    autoCycle: true,
    focusLock: true,
    allowUrgent: true,
    dailyGoalCycles: 4,
    distractions: 0,
    fullscreenOpen: false,
    wakeLock: null,
    selectedCourseKey: '',
    customTopic: '',
    soundOn: true,
    ambientMode: 'off',
    ambientVol: 0.3,
};

let ambientCtx = null;
let ambientSource = null;
let ambientGain = null;
let visListenerBound = false;

function stopAmbient() {
    try { if (ambientSource) { ambientSource.stop(); ambientSource.disconnect(); } } catch (_e) { /* ignore */ }
    ambientSource = null;
    if (ambientCtx && ambientCtx.state !== 'closed') {
        ambientCtx.close().catch(() => {});
    }
    ambientCtx = null;
    ambientGain = null;
}

function startAmbient(mode, volume = 0.3) {
    stopAmbient();
    if (!mode || mode === 'off') return;
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        ambientCtx = new Ctx();
        const len = ambientCtx.sampleRate * 3;
        const buffer = ambientCtx.createBuffer(1, len, ambientCtx.sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < len; i++) {
            const white = Math.random() * 2 - 1;
            if (mode === 'brown' || mode === 'library') {
                data[i] = (lastOut + 0.02 * white) / 1.02;
                lastOut = data[i];
                data[i] *= mode === 'library' ? 2.4 : 3.2;
            } else {
                // rain: slightly shaped pink-ish noise
                data[i] = (lastOut + 0.08 * white) / 1.08;
                lastOut = data[i];
                data[i] *= 1.8;
            }
        }
        const src = ambientCtx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;

        const filter = ambientCtx.createBiquadFilter();
        if (mode === 'rain') {
            filter.type = 'bandpass';
            filter.frequency.value = 1100;
            filter.Q.value = 0.55;
        } else if (mode === 'library') {
            filter.type = 'lowpass';
            filter.frequency.value = 320;
        } else {
            filter.type = 'lowpass';
            filter.frequency.value = 500;
        }

        const gain = ambientCtx.createGain();
        gain.gain.value = Math.max(0, Math.min(1, volume)) * 0.35;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ambientCtx.destination);
        src.start();
        ambientSource = src;
        ambientGain = gain;
    } catch (_e) { /* audio blocked */ }
}

function updateAmbientVol(v) {
    timerState.ambientVol = Math.max(0, Math.min(1, Number(v) || 0));
    if (ambientGain && ambientCtx) {
        ambientGain.gain.setValueAtTime(timerState.ambientVol * 0.35, ambientCtx.currentTime);
    }
}

function currentPhaseTotalMin() {
    return timerState.phase === 'work' ? timerState.workMin : timerState.breakMin;
}

function computeFocusScore() {
    return Math.max(0, 100 - timerState.distractions * 10);
}

async function releaseWakeLock() {
    try {
        if (timerState.wakeLock) {
            await timerState.wakeLock.release();
            timerState.wakeLock = null;
        }
    } catch (_e) { /* ignore */ }
}

async function acquireWakeLock() {
    try {
        if ('wakeLock' in navigator && !timerState.wakeLock) {
            timerState.wakeLock = await navigator.wakeLock.request('screen');
        }
    } catch (_e) { /* unsupported or denied */ }
}

function playGentleBeep() {
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.62);
    } catch (_e) { /* audio blocked */ }
}

function formatClock(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDaysIso(isoDate, delta) {
    const d = new Date(`${isoDate}T00:00:00`);
    if (Number.isNaN(d.getTime())) return isoDate;
    d.setDate(d.getDate() + delta);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatVnd(n) {
    return `${Math.round(Number(n) || 0).toLocaleString('vi-VN')} đ`;
}

/** Ngày học theo giờ máy: `completedAt` lưu theo giờ quốc tế nên cắt chuỗi sẽ lệch một ngày trước 7 giờ sáng. */
const dayOf = (s) => (s.completedAt ? localIso(new Date(s.completedAt)) : '');

function computeStreak(sessions) {
    const days = new Set(sessions.map(dayOf).filter(Boolean));
    if (!days.size) return 0;
    let streak = 0;
    let cursor = todayIso();
    if (!days.has(cursor)) cursor = addDaysIso(cursor, -1);
    while (days.has(cursor)) {
        streak += 1;
        cursor = addDaysIso(cursor, -1);
    }
    return streak;
}

export async function renderStudyHub(container, navigate, params = {}) {
    const [semesters, curSem, fee] = await Promise.all([getAll('semesters'), getCurrentSemester(), getById('app_settings', 'tuition')]);
    const state = {
        tab: ['pomodoro', 'attendance', 'tuition', 'exam_prep', 'flashcards'].includes(params.tab) ? params.tab : 'pomodoro',
        semesterId: curSem?.semesterId || semesters[0]?.semesterId || '',
        fcDeck: 'all',
        fcOnlyDue: true,
        fcIndex: 0,
        fcFlipped: false,
        fcShuffledIds: null,
        fcShowBatch: false,
        tuitionType: fee?.type || 'su_pham', // su_pham | ngoai_sp
        ratePerCredit: fee?.rate || 0,
        retakeMultiplier: fee?.multiplier || 1,
        overrideNewCredits: null,
        overrideRetakeCredits: null,
        tuitionDueDate: addDaysIso(todayIso(), 14),
        expandedCourseKey: params.courseCode || '',
    };

    function clearTicker(unlockFocus = true) {
        if (timerState.intervalId) {
            clearInterval(timerState.intervalId);
            timerState.intervalId = null;
        }
        timerState.running = false;
        stopAmbient();
        releaseWakeLock();
        if (unlockFocus) setFocusLock(false);
    }

    function ensureVisibilityGuard() {
        if (visListenerBound) return;
        visListenerBound = true;
        document.addEventListener('visibilitychange', () => {
            if (document.hidden && timerState.running && timerState.phase === 'work') {
                timerState.distractions += 1;
                const scEl = document.getElementById('pomoFocusScore');
                if (scEl) scEl.textContent = `Điểm tập trung: ${computeFocusScore()}% (${timerState.distractions} lần rời tab)`;
                const foSc = document.getElementById('foScore');
                if (foSc) foSc.textContent = `Tập trung: ${computeFocusScore()}% · Rời tab: ${timerState.distractions}`;
            }
        });
    }

    function closeFullscreenOverlay() {
        timerState.fullscreenOpen = false;
        document.getElementById('uedFocusOverlay')?.remove();
        if (document.fullscreenElement) {
            document.exitFullscreen?.().catch(() => {});
        }
    }

    function openFullscreenOverlay() {
        closeFullscreenOverlay();
        timerState.fullscreenOpen = true;
        const ov = document.createElement('div');
        ov.id = 'uedFocusOverlay';
        ov.className = 'focus-overlay';
        const phaseLbl = timerState.phase === 'work'
            ? `ĐANG HỌC · ${timerState.workMin}/${timerState.breakMin}`
            : `NGHỈ GIẢI LAO · ${timerState.breakMin} phút`;
        ov.innerHTML = `
            <div class="fo-phase" id="foPhase">${icon(timerState.phase === 'work' ? 'shield' : 'coffee')} ${phaseLbl}</div>
            <div class="fo-clock" id="foClock">${formatClock(timerState.remainingSec)}</div>
            <div class="small" style="opacity:0.9;">${esc(timerState.customTopic || 'Tập trung sâu — UED Calculate')}</div>
            <div class="xs" id="foScore" style="color:#FFE45C;font-weight:700;">Tập trung: ${computeFocusScore()}% · Rời tab: ${timerState.distractions}</div>
            <div class="row" style="justify-content:center;gap:10px;margin-top:8px;">
                <button type="button" class="btn ${timerState.running ? 'btn-yellow' : 'btn-primary'}" id="foToggle">${icon(timerState.running ? 'pause' : 'play')} ${timerState.running ? 'Tạm dừng' : 'Bắt đầu'}</button>
                <button type="button" class="btn btn-outline" id="foExit" style="background:rgba(255,255,255,0.14);color:#FFF;border-color:rgba(255,255,255,0.3);">${icon('minimize-2')} Thoát toàn màn hình</button>
            </div>
        `;
        document.body.appendChild(ov);
        renderIcons(ov);
        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {});
        }
        ov.querySelector('#foToggle').onclick = () => {
            if (timerState.running) clearTicker(true);
            else startTicker();
            openFullscreenOverlay();
            paint();
        };
        ov.querySelector('#foExit').onclick = () => closeFullscreenOverlay();
    }

    async function discoverSemesterCourses(semId) {
        const [classes, courses] = await Promise.all([getAll('timetables'), getAll('student_courses')]);
        return semesterCourses(classes, courses, semId).map((c) => ({ courseKey: c.key, courseCode: c.code, courseName: c.name, credits: c.credits || 3 }));
    }

    async function logStudySession(durationMin, labelOverride = '') {
        const semCourses = await discoverSemesterCourses(state.semesterId);
        const picked = semCourses.find((c) => c.courseKey === timerState.selectedCourseKey);
        const courseName = (labelOverride || timerState.customTopic || picked?.courseName || 'Tự học chung').trim();
        await putItem('study_sessions', {
            sessionId: uid('ss'),
            courseCode: picked?.courseCode || '',
            courseName,
            durationMin: Math.max(1, Math.round(durationMin)),
            mode: timerState.presetId,
            preset: `${timerState.workMin}/${timerState.breakMin}`,
            focusScore: computeFocusScore(),
            distractions: timerState.distractions,
            focusLocked: timerState.focusLock,
            note: '',
            completedAt: new Date().toISOString(),
        });
        toast(`Đã lưu ${Math.round(durationMin)} phút tự học: ${courseName}!`, 'success', 3200, { force: true });
    }

    function updateRingDom() {
        const clockEl = container.querySelector('#pomoClock');
        const arcEl = container.querySelector('#pomoArc');
        const foClock = document.getElementById('foClock');
        const formatted = formatClock(timerState.remainingSec);
        if (foClock) foClock.textContent = formatted;
        if (!clockEl || !arcEl) return;
        const total = Math.max(1, currentPhaseTotalMin() * 60);
        const frac = Math.max(0, Math.min(1, timerState.remainingSec / total));
        const circ = 2 * Math.PI * 82;
        clockEl.textContent = formatted;
        arcEl.setAttribute('stroke-dashoffset', String(circ * (1 - frac)));
        arcEl.setAttribute('stroke', timerState.phase === 'work' ? 'var(--blue)' : 'var(--green)');
    }

    function startTicker() {
        if (timerState.running) return;
        ensureVisibilityGuard();
        timerState.running = true;
        if (timerState.phase === 'work' && timerState.focusLock) {
            setFocusLock(true, Date.now() + timerState.remainingSec * 1000, timerState.allowUrgent);
        } else {
            setFocusLock(false);
        }
        if (timerState.ambientMode !== 'off') {
            startAmbient(timerState.ambientMode, timerState.ambientVol);
        }
        acquireWakeLock();
        // Đếm theo giờ thật: tắt màn hình thì trình duyệt ngưng nhịp, mở lại vẫn đúng.
        const endsAt = Date.now() + timerState.remainingSec * 1000;
        timerState.intervalId = setInterval(async () => {
            timerState.remainingSec = Math.ceil((endsAt - Date.now()) / 1000);
            if (timerState.remainingSec <= 0) {
                const finishedPhase = timerState.phase;
                clearTicker(true);
                timerState.remainingSec = 0;
                updateRingDom();
                if (timerState.soundOn) playGentleBeep();
                if (finishedPhase === 'work') {
                    await logStudySession(timerState.workMin);
                    timerState.distractions = 0;
                    if (timerState.autoCycle) {
                        timerState.phase = 'break';
                        timerState.remainingSec = timerState.breakMin * 60;
                        paint();
                        if (timerState.fullscreenOpen) openFullscreenOverlay();
                        startTicker();
                        return;
                    }
                } else {
                    toast('Hết giờ nghỉ giải lao — sẵn sàng cho vòng học tiếp theo!', 'success', 4000, { force: true });
                    timerState.phase = 'work';
                    timerState.remainingSec = timerState.workMin * 60;
                }
                paint();
                if (timerState.fullscreenOpen) openFullscreenOverlay();
                return;
            }
            updateRingDom();
        }, 1000);
    }

    async function paint() {
        const sem = semesters.find((s) => s.semesterId === state.semesterId) || curSem;
        const [classes, sessions, attLogs, courses, flashcards] = await Promise.all([
            getAll('timetables'),
            getAll('study_sessions'),
            getAll('attendance_logs'),
            getAll('student_courses'),
            getAll('flashcards'),
        ]);
        const semCourses = await discoverSemesterCourses(state.semesterId);

        const today = todayIso();
        const todayMins = sessions
            .filter((s) => dayOf(s) === today)
            .reduce((acc, s) => acc + (Number(s.durationMin) || 0), 0);
        const streak = computeStreak(sessions);

        container.innerHTML = `
            <section class="hero-blue">
                <div class="hero-top-row">
                    <div>
                        <div class="hero-meta">Dữ liệu tự học lưu trên máy của bạn</div>
                        <h1 class="hero-title">Tự học &amp; Tiện ích</h1>
                    </div>
                    <div class="row">
                        <span class="badge badge-yellow tabular">${todayMins} phút hôm nay</span>
                        ${streak > 0 ? `<span class="badge badge-green tabular">Chuỗi ${streak} ngày</span>` : ''}
                    </div>
                </div>
                <div class="small" style="opacity:0.9;margin-top:6px;">Bấm giờ tập trung, theo dõi số tiết vắng, dự toán học phí tín chỉ và tạo lộ trình ôn thi tự động.</div>
            </section>

            <div class="segmented" style="margin-bottom:16px;">
                <button class="seg-btn ${state.tab === 'pomodoro' ? 'active' : ''}" data-tab="pomodoro">${icon('timer')} Tự học</button>
                <button class="seg-btn ${state.tab === 'attendance' ? 'active' : ''}" data-tab="attendance">${icon('user-check')} Chuyên cần</button>
                <button class="seg-btn ${state.tab === 'tuition' ? 'active' : ''}" data-tab="tuition">${icon('wallet')} Học phí</button>
                <button class="seg-btn ${state.tab === 'exam_prep' ? 'active' : ''}" data-tab="exam_prep">${icon('sparkles')} Kế hoạch ôn thi</button>
                <button class="seg-btn ${state.tab === 'flashcards' ? 'active' : ''}" data-tab="flashcards">${icon('layers')} Thẻ nhớ</button>
            </div>

            <div id="studyTabBody"></div>
        `;
        renderIcons(container);

        container.querySelectorAll('[data-tab]').forEach((btn) => {
            btn.onclick = () => {
                state.tab = btn.dataset.tab;
                paint();
            };
        });

        const body = container.querySelector('#studyTabBody');
        const tabs = container.querySelector('[data-tab].active').parentElement;
        tabs.scrollLeft = tabs.querySelector('.active').offsetLeft - tabs.offsetLeft - 24;

        // ── TAB 1: DEEP FOCUS 40-20, FOCUS LOCK & STUDY LOG ──────
        if (state.tab === 'pomodoro') {
            const circ = 2 * Math.PI * 82;
            const total = Math.max(1, currentPhaseTotalMin() * 60);
            const frac = Math.max(0, Math.min(1, timerState.remainingSec / total));
            const sortedSessions = [...sessions].sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')));
            const todayCycles = sessions.filter((s) => dayOf(s) === today).length;
            const goalPct = Math.min(100, Math.round((todayCycles / Math.max(1, timerState.dailyGoalCycles)) * 100));
            const bySubject = new Map();
            sortedSessions.forEach((s) => {
                const k = s.courseName || 'Tự học chung';
                bySubject.set(k, (bySubject.get(k) || 0) + (Number(s.durationMin) || 0));
            });
            const subjectArr = Array.from(bySubject.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
            const maxSubMin = Math.max(1, ...subjectArr.map((x) => x[1]));
            const isLockedNow = timerState.running && timerState.phase === 'work' && timerState.focusLock;

            body.innerHTML = `
                <div class="grid grid-2">
                    <div class="card stack" style="align-items:center;text-align:center;">
                        <div class="row" style="justify-content:center;gap:6px;">
                            ${PRESETS.map((p) => `
                                <button class="chip ${timerState.presetId === p.id ? 'active' : ''}" data-preset-id="${p.id}">${esc(p.label)}</button>
                            `).join('')}
                        </div>

                        ${timerState.presetId === 'custom' ? `
                            <div class="row" style="justify-content:center;gap:10px;">
                                <label class="xs muted">Học (phút) <input class="input tabular" id="custWorkMin" type="number" min="5" max="120" value="${timerState.workMin}" style="width:72px;padding:5px 8px;" /></label>
                                <label class="xs muted">Nghỉ (phút) <input class="input tabular" id="custBreakMin" type="number" min="1" max="60" value="${timerState.breakMin}" style="width:72px;padding:5px 8px;" /></label>
                            </div>
                        ` : ''}

                        <div class="row" style="justify-content:center;gap:8px;">
                            <span class="badge ${timerState.phase === 'work' ? 'phase-badge-work' : 'phase-badge-break'}">
                                ${icon(timerState.phase === 'work' ? 'book-open' : 'coffee')}
                                ${timerState.phase === 'work' ? `Giai đoạn HỌC (${timerState.workMin}p)` : `Giai đoạn NGHỈ (${timerState.breakMin}p)`}
                            </span>
                            ${isLockedNow ? `<span class="focus-lock-pill">${icon('shield')} Đang khóa thông báo</span>` : ''}
                        </div>

                        ${timerState.phase === 'break' ? `
                            <div class="ok-strip xs" style="width:100%;justify-content:center;">
                                Đứng dậy vươn vai, uống nước và nhìn xa 20 giây để mắt được nghỉ nhé!
                            </div>
                        ` : ''}

                        <div class="pomo-ring-wrap">
                            <svg viewBox="0 0 190 190" class="pomo-svg" aria-label="Đồng hồ tập trung">
                                <circle cx="95" cy="95" r="82" fill="none" stroke="var(--muted)" stroke-width="11" />
                                <circle id="pomoArc" cx="95" cy="95" r="82" fill="none" stroke="${timerState.phase === 'work' ? 'var(--blue)' : 'var(--green)'}" stroke-width="11"
                                    stroke-linecap="round" transform="rotate(-90 95 95)"
                                    stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${(circ * (1 - frac)).toFixed(2)}" />
                            </svg>
                            <div class="pomo-center">
                                <div id="pomoClock" class="pomo-clock tabular">${formatClock(timerState.remainingSec)}</div>
                                <div class="xs muted">${timerState.running ? (timerState.phase === 'work' ? 'Đang học sâu...' : 'Đang nghỉ ngơi...') : 'Sẵn sàng'}</div>
                            </div>
                        </div>

                        <div class="xs fw-700" id="pomoFocusScore" style="color:${timerState.distractions > 0 ? 'var(--orange-text)' : 'var(--green-text)'};">
                            Điểm tập trung: ${computeFocusScore()}%${timerState.distractions > 0 ? ` (${timerState.distractions} lần rời tab)` : ''}
                        </div>

                        <div class="form-grid" style="width:100%;text-align:left;">
                            <div class="field">
                                <label>Môn đang học</label>
                                <select class="select" id="pomoCourse" aria-label="Môn học">
                                    <option value="">-- Tự học chung --</option>
                                    ${semCourses.map((c) => `<option value="${esc(c.courseKey)}" ${timerState.selectedCourseKey === c.courseKey ? 'selected' : ''}>${esc(c.courseName)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="field">
                                <label>Chủ đề / ghi chú nhanh</label>
                                <input class="input" id="pomoTopic" value="${esc(timerState.customTopic)}" placeholder="Vd: Ôn chương 3 cây nhị phân" />
                            </div>
                        </div>

                        <div class="row" style="justify-content:center;gap:8px;">
                            <button class="btn ${timerState.running ? 'btn-yellow' : 'btn-primary'}" id="btnPomoToggle">${icon(timerState.running ? 'pause' : 'play')} ${timerState.running ? 'Tạm dừng' : 'Bắt đầu'}</button>
                            <button class="btn btn-outline" id="btnPomoReset">${icon('rotate-ccw')} Đặt lại</button>
                            <button class="btn btn-soft" id="btnFullscreenFocus">${icon('maximize-2')} Toàn màn hình</button>
                            <button class="btn btn-success" id="btnPomoLogNow">${icon('check')} Hoàn thành &amp; Lưu</button>
                        </div>

                        <!-- Focus Lock & Ambient Controls -->
                        <div class="stack" style="width:100%;text-align:left;background:var(--muted);border-radius:14px;padding:12px;gap:8px;">
                            <div class="row-between">
                                <label class="row small fw-700" style="cursor:pointer;">
                                    <input type="checkbox" id="chkFocusLock" ${timerState.focusLock ? 'checked' : ''} />
                                    Khóa thông báo khi đang học (Focus Lock)
                                </label>
                                <span class="xs muted">Ẩn popup gây xao nhãng</span>
                            </div>
                            <label class="row xs muted" style="cursor:pointer;padding-left:20px;">
                                <input type="checkbox" id="chkAllowUrgent" ${timerState.allowUrgent ? 'checked' : ''} />
                                Vẫn cho phép nhắc giờ vào lớp &amp; giờ thi khẩn cấp
                            </label>
                            <div class="row-between" style="flex-wrap:wrap;gap:8px;">
                                <label class="row xs muted" style="cursor:pointer;">
                                    <input type="checkbox" id="chkAutoCycle" ${timerState.autoCycle ? 'checked' : ''} />
                                    Tự chuyển Học ↔ Nghỉ
                                </label>
                                <label class="row xs muted" style="cursor:pointer;">
                                    <input type="checkbox" id="chkPomoSound" ${timerState.soundOn ? 'checked' : ''} />
                                    Âm báo hết giờ
                                </label>
                            </div>
                            <div class="row" style="gap:8px;padding-top:6px;border-top:1px solid var(--border);align-items:center;">
                                <span class="xs fw-700">${icon('volume-2')} Âm nền:</span>
                                <select class="select" id="ambientMode" aria-label="Âm thanh nền" style="width:auto;padding:5px 10px;font-size:12.5px;">
                                    ${AMBIENT_MODES.map((am) => `<option value="${am.id}" ${timerState.ambientMode === am.id ? 'selected' : ''}>${esc(am.label)}</option>`).join('')}
                                </select>
                                <input type="range" id="ambientVol" min="0" max="1" step="0.05" value="${timerState.ambientVol}" style="width:90px;" aria-label="Âm lượng âm nền" />
                            </div>
                        </div>
                    </div>

                    <div class="stack">
                        <div class="grid grid-3 kpi-trio" style="gap:10px;">
                            <div class="kpi-card">
                                <div class="kpi-label">Hôm nay</div>
                                <div class="kpi-val tabular" style="color:var(--accent-text);">${todayMins}<span class="small muted">p</span></div>
                            </div>
                            <div class="kpi-card">
                                <div class="kpi-label">Chuỗi ngày</div>
                                <div class="kpi-val tabular" style="color:var(--green-text);">${streak}</div>
                            </div>
                            <div class="kpi-card">
                                <div class="kpi-label">Mục tiêu</div>
                                <div class="kpi-val tabular">${todayCycles}/${timerState.dailyGoalCycles}</div>
                            </div>
                        </div>
                        <div class="card" style="padding:12px 16px;">
                            <div class="row-between xs" style="margin-bottom:4px;">
                                <span class="fw-700">Tiến độ vòng học hôm nay</span>
                                <strong class="tabular">${goalPct}%</strong>
                            </div>
                            <div class="progress-track"><div class="progress-fill" style="width:${goalPct}%;background:var(--green);"></div></div>
                        </div>

                        <div class="card">
                            <div class="card-title"><span>Phân bổ theo môn học</span></div>
                            ${subjectArr.length ? `
                                <div class="stack" style="gap:8px;">
                                    ${subjectArr.map(([name, mins]) => `
                                        <div>
                                            <div class="row-between small" style="margin-bottom:3px;">
                                                <span class="fw-600">${esc(name)}</span>
                                                <span class="tabular muted">${mins} phút</span>
                                            </div>
                                            <div class="progress-track"><div class="progress-fill" style="width:${Math.round((mins / maxSubMin) * 100)}%;"></div></div>
                                        </div>
                                    `).join('')}
                                </div>
                            ` : `<p class="small muted" style="margin:0;">Chưa có phiên tự học nào. Chọn chế độ <strong>40/20</strong> và nhấn <strong>Bắt đầu</strong> để vào học sâu.</p>`}
                        </div>

                        <div class="card">
                            <div class="card-title"><span>Nhật ký gần đây</span></div>
                            ${sortedSessions.length ? `
                                <div class="stack" style="gap:8px;">
                                    ${sortedSessions.slice(0, 6).map((s) => `
                                        <div class="row-between" style="border:1px solid var(--border);border-radius:12px;padding:8px 12px;">
                                            <div>
                                                <div class="fw-700 small">${esc(s.courseName)}</div>
                                                <div class="xs muted tabular">${esc((s.completedAt || '').replace('T', ' ').slice(0, 16))} · <strong>${s.durationMin} phút</strong>${s.preset ? ` (${esc(s.preset)})` : ''}${s.focusScore != null ? ` · Tập trung ${s.focusScore}%` : ''}</div>
                                            </div>
                                            <button class="btn btn-outline btn-sm btn-icon" data-del-ss="${esc(s.sessionId)}" aria-label="Xóa phiên">${icon('trash-2')}</button>
                                        </div>
                                    `).join('')}
                                </div>
                            ` : `<p class="small muted" style="margin:0;">Chưa có dữ liệu.</p>`}
                        </div>
                    </div>
                </div>
            `;
            renderIcons(body);

            body.querySelectorAll('[data-preset-id]').forEach((btn) => {
                btn.onclick = () => {
                    const p = PRESETS.find((x) => x.id === btn.dataset.presetId);
                    if (!p) return;
                    clearTicker(true);
                    timerState.presetId = p.id;
                    if (p.id !== 'custom') {
                        timerState.workMin = p.work;
                        timerState.breakMin = p.brk;
                    }
                    timerState.phase = 'work';
                    timerState.distractions = 0;
                    timerState.remainingSec = timerState.workMin * 60;
                    paint();
                };
            });
            const cw = body.querySelector('#custWorkMin');
            if (cw) {
                cw.onchange = () => {
                    timerState.workMin = Math.max(5, Math.min(120, Number(cw.value) || 40));
                    if (timerState.phase === 'work' && !timerState.running) timerState.remainingSec = timerState.workMin * 60;
                    paint();
                };
            }
            const cb = body.querySelector('#custBreakMin');
            if (cb) {
                cb.onchange = () => {
                    timerState.breakMin = Math.max(1, Math.min(60, Number(cb.value) || 20));
                    if (timerState.phase === 'break' && !timerState.running) timerState.remainingSec = timerState.breakMin * 60;
                    paint();
                };
            }
            body.querySelector('#pomoCourse').onchange = (e) => { timerState.selectedCourseKey = e.target.value; };
            body.querySelector('#pomoTopic').oninput = (e) => { timerState.customTopic = e.target.value; };
            body.querySelector('#chkFocusLock').onchange = (e) => {
                timerState.focusLock = e.target.checked;
                if (timerState.running && timerState.phase === 'work') {
                    setFocusLock(timerState.focusLock, Date.now() + timerState.remainingSec * 1000, timerState.allowUrgent);
                }
                paint();
            };
            body.querySelector('#chkAllowUrgent').onchange = (e) => {
                timerState.allowUrgent = e.target.checked;
                if (timerState.running && timerState.phase === 'work' && timerState.focusLock) {
                    setFocusLock(true, Date.now() + timerState.remainingSec * 1000, timerState.allowUrgent);
                }
            };
            body.querySelector('#chkAutoCycle').onchange = (e) => { timerState.autoCycle = e.target.checked; };
            body.querySelector('#chkPomoSound').onchange = (e) => { timerState.soundOn = e.target.checked; };
            body.querySelector('#ambientMode').onchange = (e) => {
                timerState.ambientMode = e.target.value;
                if (timerState.ambientMode === 'off') stopAmbient();
                else if (timerState.running) startAmbient(timerState.ambientMode, timerState.ambientVol);
            };
            body.querySelector('#ambientVol').oninput = (e) => updateAmbientVol(e.target.value);
            body.querySelector('#btnFullscreenFocus').onclick = () => openFullscreenOverlay();
            body.querySelector('#btnPomoToggle').onclick = () => {
                if (timerState.running) clearTicker(true);
                else startTicker();
                paint();
            };
            body.querySelector('#btnPomoReset').onclick = () => {
                clearTicker(true);
                timerState.phase = 'work';
                timerState.distractions = 0;
                timerState.remainingSec = timerState.workMin * 60;
                paint();
            };
            body.querySelector('#btnPomoLogNow').onclick = async () => {
                const totalSec = timerState.workMin * 60;
                const elapsedSec = Math.max(60, totalSec - timerState.remainingSec);
                const minsToSave = (timerState.phase === 'work' && timerState.remainingSec < totalSec)
                    ? Math.max(1, Math.round(elapsedSec / 60))
                    : timerState.workMin;
                clearTicker(true);
                await logStudySession(minsToSave);
                timerState.phase = 'work';
                timerState.distractions = 0;
                timerState.remainingSec = timerState.workMin * 60;
                paint();
            };
            body.querySelectorAll('[data-del-ss]').forEach((btn) => {
                btn.onclick = async () => {
                    await deleteItem('study_sessions', btn.dataset.delSs);
                    toast('Đã xóa phiên tự học', 'success', 2500, { force: true });
                    paint();
                };
            });
            return;
        }

        // ── TAB 2: ATTENDANCE 20% TRACKER ─────────────────────────
        if (state.tab === 'attendance') {
            const logMap = new Map();
            attLogs.filter((l) => !state.semesterId || l.semesterId === state.semesterId).forEach((l) => logMap.set(l.courseKey, l));

            // Merge discovered courses + any manually added attendance records
            const rows = [...semCourses];
            const attSem = semesters.find((s) => s.semesterId === state.semesterId) || curSem;
            const mine = (c) => classes.filter((t) => t.semesterId === attSem?.semesterId && (courseKey(t) === c.courseKey || (t.courseName || '').trim().toLowerCase() === String(c.courseName || '').trim().toLowerCase()));
            const meetOf = (c) => lastMeeting(mine(c), attSem);
            const eachOf = (c) => periodsOf(mine(c)[0]) || 3;
            logMap.forEach((l) => {
                if (!rows.some((r) => r.courseKey === l.courseKey)) {
                    rows.push({ courseKey: l.courseKey, courseCode: l.courseCode, courseName: l.courseName, credits: l.credits || 3 });
                }
            });

            body.innerHTML = `
                <div class="card" style="margin-bottom:14px;">
                    <div class="row-between">
                        <div>
                            <div class="fw-800">Theo dõi chuyên cần</div>
                            <div class="xs muted">Ứng dụng tính theo mức thường dùng là vắng không quá 20% số tiết. Mức thật nằm trong đề cương từng môn, hãy hỏi giảng viên. 1 tín chỉ tính 15 tiết, bạn chỉnh được theo môn.</div>
                        </div>
                        <select class="select" id="attSemSel" aria-label="Học kỳ" style="width:auto;min-width:150px;">
                            ${semesters.map((s) => `<option value="${esc(s.semesterId)}" ${s.semesterId === state.semesterId ? 'selected' : ''}>${esc(semesterShortLabel(s))}</option>`).join('')}
                        </select>
                    </div>
                </div>

                ${rows.length ? `
                    <div class="stack">
                        ${rows.map((c) => {
                            const existing = logMap.get(c.courseKey);
                            const credits = existing?.credits || c.credits || 3;
                            const { total: totalPeriods, max: maxAllowed, used: absentPeriods, ratio, state: level } = attendanceOf(existing, credits);
                            const absences = Array.isArray(existing?.absences) ? existing.absences : [];
                            const pct = Math.min(100, Math.round(ratio * 100));
                            const statusCls = level !== 'ok' ? 'danger' : (ratio >= 0.5 ? 'warn' : 'safe');
                            const badgeCls = level !== 'ok' ? 'badge-red' : (ratio >= 0.5 ? 'badge-orange' : 'badge-green');
                            const badgeText = absentPeriods > maxAllowed ? 'Vượt mức 20%, có thể bị cấm thi' : (level === 'near' ? 'Sát mức 20%' : (ratio >= 0.5 ? 'Cần chú ý' : 'An toàn'));
                            const meet = meetOf(c);
                            const each = meet?.count || eachOf(c);
                            const again = meet && absences.some((a) => a.date === meet.date);
                            const expanded = state.expandedCourseKey === c.courseKey || state.expandedCourseKey === c.courseCode;
                            return `
                                <div class="card att-card">
                                    <div class="row-between" style="margin-bottom:8px;">
                                        <div>
                                            <div class="fw-800">${esc(c.courseName)}</div>
                                            <div class="xs muted tabular">${c.courseCode ? `${esc(c.courseCode)} · ` : ''}${credits} TC · Tổng ${totalPeriods} tiết · Tối đa nghỉ <strong>${maxAllowed} tiết</strong></div>
                                        </div>
                                        <span class="badge ${badgeCls}">${badgeText}</span>
                                    </div>
                                    <div class="row-between xs tabular" style="margin-bottom:4px;">
                                        <span>Đã vắng: <strong>${absentPeriods} / ${maxAllowed} tiết</strong> (${Math.round((absentPeriods / totalPeriods) * 100)}% học phần)</span>
                                        <span>Còn được nghỉ: <strong>${Math.max(0, maxAllowed - absentPeriods)} tiết</strong></span>
                                    </div>
                                    <div class="att-meter"><div class="att-fill ${statusCls}" style="width:${pct}%;"></div></div>
                                    <div class="row-between" style="margin-top:10px;">
                                        <div class="row" style="gap:6px;">
                                            <button class="btn btn-danger btn-sm" data-abs-quick="${esc(c.courseKey)}" data-cname="${esc(c.courseName)}" data-ccode="${esc(c.courseCode)}" data-cr="${credits}" ${again ? 'disabled' : ''}>${icon('plus')} ${again ? `Đã ghi vắng ${esc(vnDate(meet.date).toLowerCase())}` : meet ? `Vắng ${esc(vnDate(meet.date).toLowerCase())} (${each} tiết)` : `Vắng 1 buổi (${each} tiết)`}</button>
                                            <button class="btn btn-outline btn-sm" data-abs-toggle="${esc(c.courseKey)}">${expanded ? 'Ẩn chi tiết' : `Chi tiết (${absences.length})`}</button>
                                        </div>
                                        ${absences.length ? `<button class="btn btn-outline btn-sm" data-abs-undo="${esc(c.courseKey)}">Hoàn tác</button>` : ''}
                                    </div>
                                    ${expanded ? `
                                        <div class="stack" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);gap:8px;">
                                            <div class="row" style="gap:8px;align-items:end;">
                                                <div class="field" style="width:120px;"><label>Tổng số tiết môn</label><input class="input tabular" type="number" min="5" max="150" data-total-p="${esc(c.courseKey)}" value="${totalPeriods}" /></div>
                                                <div class="field" style="width:130px;"><label>Ngày vắng</label><input class="input tabular" type="date" id="absDate_${esc(c.courseKey)}" value="${meet?.date || todayIso()}" /></div>
                                                <div class="field" style="width:86px;"><label>Số tiết</label><input class="input tabular" type="number" min="1" max="10" id="absPeriods_${esc(c.courseKey)}" value="${each}" /></div>
                                                <div class="field" style="flex:1;min-width:120px;"><label>Lý do</label><input class="input" id="absNote_${esc(c.courseKey)}" placeholder="Ốm / công tác..." /></div>
                                                <button class="btn btn-primary btn-sm" data-abs-add="${esc(c.courseKey)}" data-cname="${esc(c.courseName)}" data-ccode="${esc(c.courseCode)}" data-cr="${credits}">Lưu</button>
                                            </div>
                                            ${absences.map((a) => `
                                                <div class="row-between xs" style="background:var(--muted);padding:6px 10px;border-radius:10px;">
                                                    <span class="tabular"><strong>${esc(vnDate(a.date))}</strong> · ${a.periods} tiết ${a.note ? `· ${esc(a.note)}` : ''}</span>
                                                    <button class="btn btn-outline btn-sm" style="padding:2px 8px;" data-abs-del="${esc(c.courseKey)}|${esc(a.id)}">Xóa</button>
                                                </div>
                                            `).join('') || '<div class="xs muted">Chưa ghi nhận buổi vắng nào.</div>'}
                                        </div>
                                    ` : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>
                ` : `
                    <div class="card empty-state">
                        <div class="empty-icon">${icon('user-check')}</div>
                        <h4>Chưa có môn học trong học kỳ này</h4>
                        <p>Nhập thời khóa biểu hoặc bảng điểm học kỳ để hệ thống tự động lập danh sách theo dõi chuyên cần.</p>
                        <button class="btn btn-primary" id="btnGoOcrAtt">${icon('camera')} Quét ảnh thời khóa biểu</button>
                    </div>
                `}
            `;
            renderIcons(body);

            const semSel = body.querySelector('#attSemSel');
            if (semSel) semSel.onchange = (e) => { state.semesterId = e.target.value; paint(); };
            const goOcr = body.querySelector('#btnGoOcrAtt');
            if (goOcr) goOcr.onclick = () => navigate('ocr', { type: 'timetable' });

            async function upsertAttendance(courseKey, meta, mutate) {
                const existing = logMap.get(courseKey) || {
                    attendanceId: uid('att'),
                    semesterId: state.semesterId || 'default',
                    courseKey,
                    courseCode: meta.code || '',
                    courseName: meta.name || courseKey,
                    credits: Number(meta.cr) || 3,
                    totalPeriods: (Number(meta.cr) || 3) * 15,
                    absences: [],
                };
                existing.absences = Array.isArray(existing.absences) ? [...existing.absences] : [];
                mutate(existing);
                existing.maxAllowedPeriods = Math.max(1, Math.floor((existing.totalPeriods || 45) * 0.2));
                existing.updatedAt = new Date().toISOString();
                await putItem('attendance_logs', existing);
                logMap.set(courseKey, existing);
            }

            body.querySelectorAll('[data-abs-quick]').forEach((btn) => {
                btn.onclick = async () => {
                    const key = btn.dataset.absQuick;
                    const row = rows.find((r) => r.courseKey === key);
                    const meet = meetOf(row);
                    const periods = meet?.count || eachOf(row);
                    await upsertAttendance(key, { name: btn.dataset.cname, code: btn.dataset.ccode, cr: btn.dataset.cr }, (rec) => {
                        rec.absences.push({ id: uid('ab'), date: meet?.date || todayIso(), periods, excused: false, note: '' });
                    });
                    toast(`Đã ghi vắng ${periods} tiết`, 'info');
                    paint();
                };
            });
            body.querySelectorAll('[data-abs-undo]').forEach((btn) => {
                btn.onclick = async () => {
                    const key = btn.dataset.absUndo;
                    const rec = logMap.get(key);
                    if (!rec || !rec.absences?.length) return;
                    rec.absences.pop();
                    rec.updatedAt = new Date().toISOString();
                    await putItem('attendance_logs', rec);
                    toast('Đã hoàn tác buổi vắng gần nhất', 'success');
                    paint();
                };
            });
            body.querySelectorAll('[data-abs-toggle]').forEach((btn) => {
                btn.onclick = () => {
                    const key = btn.dataset.absToggle;
                    state.expandedCourseKey = state.expandedCourseKey === key ? '' : key;
                    paint();
                };
            });
            body.querySelectorAll('[data-total-p]').forEach((inp) => {
                inp.onchange = async () => {
                    const key = inp.dataset.totalP;
                    const found = rows.find((r) => r.courseKey === key);
                    await upsertAttendance(key, { name: found?.courseName, code: found?.courseCode, cr: found?.credits }, (rec) => {
                        rec.totalPeriods = Math.max(5, Number(inp.value) || 45);
                    });
                    toast('Đã cập nhật tổng số tiết', 'success');
                    paint();
                };
            });
            body.querySelectorAll('[data-abs-add]').forEach((btn) => {
                btn.onclick = async () => {
                    const key = btn.dataset.absAdd;
                    const dateEl = body.querySelector(`[id="absDate_${key}"]`);
                    const pEl = body.querySelector(`[id="absPeriods_${key}"]`);
                    const nEl = body.querySelector(`[id="absNote_${key}"]`);
                    await upsertAttendance(key, { name: btn.dataset.cname, code: btn.dataset.ccode, cr: btn.dataset.cr }, (rec) => {
                        rec.absences.push({
                            id: uid('ab'),
                            date: dateEl?.value || todayIso(),
                            periods: Math.max(1, Number(pEl?.value) || 2),
                            excused: false,
                            note: (nEl?.value || '').trim(),
                        });
                    });
                    toast('Đã thêm bản ghi vắng học', 'success');
                    paint();
                };
            });
            body.querySelectorAll('[data-abs-del]').forEach((btn) => {
                btn.onclick = async () => {
                    const [key, abId] = btn.dataset.absDel.split('|');
                    const rec = logMap.get(key);
                    if (!rec) return;
                    rec.absences = (rec.absences || []).filter((a) => a.id !== abId);
                    await putItem('attendance_logs', rec);
                    toast('Đã xóa bản ghi vắng', 'success');
                    paint();
                };
            });
            return;
        }

        // ── TAB 3: TUITION ESTIMATOR ──────────────────────────────
        if (state.tab === 'tuition') {
            const semCourses = courses.filter((c) => !state.semesterId || c.semesterId === state.semesterId);
            const again = (c) => Number(c.attemptNumber) > 1 || attemptOf(c, courses) > 1;
            const autoNew = semCourses.filter((c) => !again(c)).reduce((s, c) => s + (Number(c.credits) || 0), 0);
            const autoRetake = semCourses.filter(again).reduce((s, c) => s + (Number(c.credits) || 0), 0);
            const keepFee = () => putItem('app_settings', { settingId: 'tuition', type: state.tuitionType, rate: state.ratePerCredit, multiplier: state.retakeMultiplier }, true);
            const newCr = state.overrideNewCredits !== null ? state.overrideNewCredits : autoNew;
            const retakeCr = state.overrideRetakeCredits !== null ? state.overrideRetakeCredits : autoRetake;

            const newFee = state.tuitionType === 'su_pham' ? 0 : newCr * state.ratePerCredit;
            const retakeFee = retakeCr * state.ratePerCredit * state.retakeMultiplier;
            const totalFee = newFee + retakeFee;
            const monthlySave = totalFee / 4;

            body.innerHTML = `
                <div class="grid grid-2">
                    <div class="card stack">
                        <div class="fw-800">Cấu hình dự toán học phí UED</div>
                        <div class="field">
                            <label>Học kỳ tính toán</label>
                            <select class="select" id="tuiSemSel" aria-label="Học kỳ">
                                ${semesters.map((s) => `<option value="${esc(s.semesterId)}" ${s.semesterId === state.semesterId ? 'selected' : ''}>${esc(semesterShortLabel(s))}</option>`).join('')}
                            </select>
                        </div>
                        <div class="segmented">
                            <button class="seg-btn ${state.tuitionType === 'su_pham' ? 'active' : ''}" data-tui-type="su_pham">Sư phạm (NĐ 116)</button>
                            <button class="seg-btn ${state.tuitionType === 'ngoai_sp' ? 'active' : ''}" data-tui-type="ngoai_sp">Ngoài Sư phạm</button>
                        </div>
                        <div class="form-grid">
                            <div class="field"><label>Số TC học lần đầu</label><input class="input tabular" type="number" min="0" id="tuiNewCr" value="${newCr}" /></div>
                            <div class="field"><label>Số TC học lại / cải thiện</label><input class="input tabular" type="number" min="0" id="tuiRetCr" value="${retakeCr}" /></div>
                            <div class="field"><label>Đơn giá (đ/tín chỉ)</label><input class="input tabular" type="number" step="10000" min="0" id="tuiRate" placeholder="Xem thông báo thu" value="${state.ratePerCredit || ''}" /></div>
                            <div class="field"><label>Hệ số học lại</label><input class="input tabular" type="number" step="0.1" min="0.5" max="3" id="tuiMult" value="${state.retakeMultiplier}" /></div>
                        </div>
                        <div class="warn-strip xs"><span>Trường công bố học phí theo năm học và theo ngành, đơn giá mỗi tín chỉ ghi trong thông báo thu của từng kỳ. Số dưới đây là <strong>ước tính</strong> theo đơn giá bạn nhập.</span></div>
                    </div>

                    <div class="stack">
                        <div class="card-yellow">
                            <div class="xs fw-800">TỔNG HỌC PHÍ DỰ KIẾN</div>
                            <div class="tabular fw-800" style="font-size:32px;margin:4px 0;" id="tuiTotal">${state.ratePerCredit || !(retakeCr || state.tuitionType !== 'su_pham') ? formatVnd(totalFee) : 'Nhập đơn giá'}</div>
                            <div class="small fw-600">${state.tuitionType === 'su_pham' ? 'Nếu đã đăng ký hưởng Nghị định 116: học phí lần đầu được Nhà nước hỗ trợ, thêm 3,63 triệu đồng mỗi tháng tiền sinh hoạt, tối đa 10 tháng mỗi năm học. Chưa đăng ký thì chọn Ngoài Sư phạm.' : totalFee ? `Để dành khoảng ${formatVnd(monthlySave)} mỗi tháng trong 4 tháng là đủ.` : 'Đơn giá nằm trong thông báo thu học phí của Trường.'}</div>
                        </div>
                        <div class="card stack" style="gap:10px;">
                            <div class="row-between small"><span>Học phí chính quy (${newCr} TC)</span><strong class="tabular">${formatVnd(newFee)}</strong></div>
                            <div class="row-between small"><span>Học phí học lại / cải thiện (${retakeCr} TC)</span><strong class="tabular">${formatVnd(retakeFee)}</strong></div>
                            <div class="field" style="padding-top:8px;border-top:1px solid var(--border);">
                                <label>Hạn đóng học phí để tạo nhắc nhở</label>
                                <input class="input tabular" type="date" id="tuiDueDate" value="${esc(state.tuitionDueDate)}" />
                            </div>
                            <button class="btn btn-primary" id="btnAddTuitionRem">${icon('bell-plus')} Tạo nhắc hạn đóng học phí</button>
                        </div>
                    </div>
                </div>
            `;
            renderIcons(body);

            body.querySelector('#tuiSemSel').onchange = (e) => {
                state.semesterId = e.target.value;
                state.overrideNewCredits = null;
                state.overrideRetakeCredits = null;
                paint();
            };
            body.querySelectorAll('[data-tui-type]').forEach((b) => {
                b.onclick = () => { state.tuitionType = b.dataset.tuiType; keepFee(); paint(); };
            });
            body.querySelector('#tuiNewCr').onchange = (e) => { state.overrideNewCredits = Math.max(0, Number(e.target.value) || 0); paint(); };
            body.querySelector('#tuiRetCr').onchange = (e) => { state.overrideRetakeCredits = Math.max(0, Number(e.target.value) || 0); paint(); };
            body.querySelector('#tuiRate').onchange = (e) => { state.ratePerCredit = Math.max(0, Number(e.target.value) || 0); keepFee(); paint(); };
            body.querySelector('#tuiMult').onchange = (e) => { state.retakeMultiplier = Math.max(0.5, Number(e.target.value) || 1); keepFee(); paint(); };
            body.querySelector('#tuiDueDate').onchange = (e) => { state.tuitionDueDate = e.target.value; };
            body.querySelector('#btnAddTuitionRem').onclick = async () => {
                await putItem('reminders', {
                    reminderId: uid('rm'),
                    title: `Đóng học phí ${semesterShortLabel(semesters.find((s) => s.semesterId === state.semesterId))}${totalFee ? ` (${formatVnd(totalFee)})` : ''}`,
                    description: `Dự toán từ UED Calculate: ${newCr} TC lần đầu, ${retakeCr} TC học lại.`,
                    subject: '',
                    category: 'tuition',
                    dueDate: `${state.tuitionDueDate || todayIso()}T17:00`,
                    priority: 'high',
                    isCompleted: false,
                    notificationSettings: { leads: ['7d', '3d', '1d'] },
                });
                toast('Đã tạo nhắc hạn đóng học phí!', 'success');
            };
            return;
        }

        // ── TAB 5: FLASHCARDS ÔN THI ──────────────────────────────
        if (state.tab === 'flashcards') {
            const deckNames = new Map();
            semCourses.forEach((c) => deckNames.set(c.courseKey, c.courseName));
            flashcards.forEach((f) => {
                const k = f.courseKey || 'chung';
                if (!deckNames.has(k)) deckNames.set(k, f.courseName || 'Tự học chung');
            });

            let filtered = flashcards.filter((f) => state.fcDeck === 'all' || (f.courseKey || 'chung') === state.fcDeck);
            const totalInDeck = filtered.length;
            const masteredInDeck = filtered.filter((f) => f.mastered).length;
            const masteryPct = totalInDeck ? Math.round((masteredInDeck / totalInDeck) * 100) : 0;

            const dueCount = filtered.filter((f) => isDue(f, today)).length;
            const nextDue = filtered.map((f) => dueOf(f, today)).filter((d) => d > today).sort()[0];
            let reviewPool = state.fcOnlyDue ? filtered.filter((f) => isDue(f, today)) : [...filtered];
            if (Array.isArray(state.fcShuffledIds) && state.fcShuffledIds.length) {
                const order = new Map(state.fcShuffledIds.map((id, i) => [id, i]));
                reviewPool.sort((a, b) => (order.get(a.cardId) ?? 999) - (order.get(b.cardId) ?? 999));
            }
            const curCard = reviewPool.length ? reviewPool[state.fcIndex % reviewPool.length] : null;

            body.innerHTML = `
                <div class="grid grid-3 kpi-tri" style="margin-bottom:14px;">
                    <div class="kpi-card">
                        <div class="kpi-label">Tổng số thẻ</div>
                        <div class="kpi-val tabular" style="color:var(--accent-text);">${totalInDeck}</div>
                    </div>
                    <div class="kpi-card">
                        <div class="kpi-label">Ôn hôm nay</div>
                        <div class="kpi-val tabular" style="color:var(--green-text);">${dueCount}</div>
                    </div>
                    <div class="kpi-card">
                        <div class="kpi-label">Đã nhớ lâu</div>
                        <div class="kpi-val tabular">${masteryPct}%</div>
                        <div class="progress-track" style="margin-top:6px;"><div class="progress-fill" style="width:${masteryPct}%;background:var(--green);"></div></div>
                    </div>
                </div>

                <div class="card stack" style="margin-bottom:14px;">
                    <div class="row-between" style="flex-wrap:wrap;gap:8px;">
                        <select class="select" id="fcDeckSel" aria-label="Bộ thẻ" style="width:auto;min-width:170px;">
                            <option value="all" ${state.fcDeck === 'all' ? 'selected' : ''}>Tất cả môn học (${flashcards.length})</option>
                            ${Array.from(deckNames.entries()).map(([k, name]) => `<option value="${esc(k)}" ${state.fcDeck === k ? 'selected' : ''}>${esc(name)}</option>`).join('')}
                        </select>
                        <div class="row" style="gap:8px;">
                            <label class="row xs muted" style="cursor:pointer;">
                                <input type="checkbox" id="chkFcUnmastered" ${state.fcOnlyDue ? 'checked' : ''} />
                                Chỉ ôn thẻ đến hạn
                            </label>
                            <button type="button" class="btn btn-outline btn-sm" id="btnFcShuffle">${icon('shuffle')} Trộn thẻ</button>
                        </div>
                    </div>

                    ${curCard ? `
                        <div class="flashcard-box ${state.fcFlipped ? 'flipped' : ''}" id="fcFlipBox" role="button" tabindex="0" aria-label="Nhấn để lật thẻ">
                            <span class="badge ${state.fcFlipped ? 'badge-green' : 'badge-blue'}" style="white-space:normal;max-width:100%;text-align:center;">${state.fcFlipped ? 'Đáp án / Giải thích' : 'Câu hỏi / Khái niệm'} · ${esc(curCard.courseName || 'Chung')}</span>
                            <div class="fc-text">${esc(state.fcFlipped ? curCard.back : curCard.front)}</div>
                            <div class="xs muted">${(state.fcIndex % reviewPool.length) + 1} / ${reviewPool.length} · Chạm vào thẻ để lật</div>
                        </div>
                        <div class="row" style="justify-content:center;gap:8px;">
                            <button type="button" class="btn btn-outline" id="btnFcFlip">${icon('refresh-cw')} Lật đáp án</button>
                            <button type="button" class="btn btn-danger" id="btnFcAgain">${icon('x')} Chưa nhớ</button>
                            <button type="button" class="btn btn-success" id="btnFcKnow">${icon('check')} Nhớ</button>
                            <button type="button" class="btn btn-soft" id="btnFcEasy">${icon('zap')} Rất dễ</button>
                        </div>
                    ` : `
                        <div class="empty-state" style="padding:20px;">
                            <div class="empty-icon">${icon('layers')}</div>
                            <h4>${totalInDeck ? 'Hôm nay ôn xong rồi' : 'Chưa có thẻ ghi nhớ nào'}</h4>
                            <p>${totalInDeck ? `Lượt ôn kế tiếp: ${esc(vnDate(nextDue))}. Bỏ chọn "Chỉ ôn thẻ đến hạn" nếu muốn ôn thêm.` : `Thêm từng thẻ hoặc nhập nhanh danh sách <code>Câu hỏi | Đáp án</code> bên dưới.`}</p>
                        </div>
                    `}
                </div>

                <div class="card stack" style="margin-bottom:14px;">
                    <div class="row-between">
                        <div class="fw-800">Thêm thẻ ghi nhớ mới</div>
                        <button type="button" class="btn btn-soft btn-sm" id="btnFcToggleBatch">${state.fcShowBatch ? 'Ẩn nhập nhanh' : 'Nhập nhanh nhiều thẻ'}</button>
                    </div>
                    <form id="fcAddForm" class="stack" style="gap:10px;">
                        <div class="form-grid">
                            <div class="field"><label>Môn học</label>
                                <select class="select" id="fcNewDeck" aria-label="Lưu vào bộ thẻ">
                                    <option value="chung">Tự học chung</option>
                                    ${semCourses.map((c) => `<option value="${esc(c.courseKey)}" ${state.fcDeck === c.courseKey ? 'selected' : ''}>${esc(c.courseName)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="field"><label>Mặt trước (Câu hỏi / Khái niệm) *</label><input class="input" id="fcFront" required placeholder="Vd: Độ phức tạp tìm kiếm nhị phân?" /></div>
                            <div class="field" style="grid-column:1/-1;"><label>Mặt sau (Đáp án / Công thức) *</label><input class="input" id="fcBack" required placeholder="Vd: O(log n) trên mảng đã sắp xếp" /></div>
                        </div>
                        <button type="submit" class="btn btn-primary btn-sm" style="align-self:flex-start;">${icon('plus')} Thêm thẻ</button>
                    </form>
                    ${state.fcShowBatch ? `
                        <div class="stack" style="padding-top:10px;border-top:1px solid var(--border);gap:8px;">
                            <div class="xs muted">Mỗi dòng nhập 1 cặp theo dạng <strong>Câu hỏi | Đáp án</strong>:</div>
                            <textarea class="textarea" id="fcBatchText" rows="4" placeholder="Khái niệm A | Đáp án A&#10;Khái niệm B | Đáp án B"></textarea>
                            <button type="button" class="btn btn-success btn-sm" id="btnFcBatchSave" style="align-self:flex-start;">${icon('download')} Nhập hàng loạt</button>
                        </div>
                    ` : ''}
                </div>

                ${filtered.length ? `
                    <div class="card">
                        <div class="card-title"><span>Danh sách thẻ (${filtered.length})</span></div>
                        <div class="stack" style="gap:8px;">
                            ${filtered.map((f) => `
                                <div class="row-between" style="border:1px solid var(--border);border-radius:12px;padding:8px 12px;gap:8px;">
                                    <div style="min-width:0;flex:1;">
                                        <div class="fw-700 small">${esc(f.front)}</div>
                                        <div class="xs muted">${esc(f.back)}</div>
                                    </div>
                                    <div class="row" style="gap:6px;flex-shrink:0;">
                                        <span class="badge ${isDue(f, today) ? 'badge-yellow' : 'badge-green'}">${isDue(f, today) ? 'Ôn hôm nay' : `Ôn ${esc(vnDate(dueOf(f, today)))}`}</span>
                                        <button type="button" class="btn btn-outline btn-sm btn-icon" data-del-fc="${esc(f.cardId)}" aria-label="Xóa thẻ">${icon('trash-2')}</button>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}
            `;
            renderIcons(body);

            body.querySelector('#fcDeckSel').onchange = (e) => {
                state.fcDeck = e.target.value;
                state.fcIndex = 0;
                state.fcFlipped = false;
                paint();
            };
            body.querySelector('#chkFcUnmastered').onchange = (e) => {
                state.fcOnlyDue = e.target.checked;
                state.fcIndex = 0;
                state.fcFlipped = false;
                paint();
            };
            body.querySelector('#btnFcShuffle').onclick = () => {
                const ids = filtered.map((f) => f.cardId);
                for (let i = ids.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [ids[i], ids[j]] = [ids[j], ids[i]];
                }
                state.fcShuffledIds = ids;
                state.fcIndex = 0;
                state.fcFlipped = false;
                toast('Đã trộn thứ tự bộ thẻ!', 'info', 2000, { force: true });
                paint();
            };
            const flipAction = () => { state.fcFlipped = !state.fcFlipped; paint(); };
            body.querySelector('#fcFlipBox')?.addEventListener('click', flipAction);
            body.querySelector('#btnFcFlip')?.addEventListener('click', flipAction);
            const markCard = async (answer) => {
                if (!curCard) return;
                await putItem('flashcards', review(curCard, answer, today));
                state.fcFlipped = false;
                // Thẻ đã nhớ rời khỏi lượt ôn hôm nay nên thẻ kế tiếp trượt vào đúng vị trí này.
                if (!state.fcOnlyDue || answer === 'again') state.fcIndex += 1;
                paint();
            };
            body.querySelector('#btnFcAgain')?.addEventListener('click', () => markCard('again'));
            body.querySelector('#btnFcKnow')?.addEventListener('click', () => markCard('good'));
            body.querySelector('#btnFcEasy')?.addEventListener('click', () => markCard('easy'));
            body.querySelector('#btnFcToggleBatch').onclick = () => { state.fcShowBatch = !state.fcShowBatch; paint(); };
            body.querySelector('#fcAddForm').onsubmit = async (ev) => {
                ev.preventDefault();
                const deckKey = body.querySelector('#fcNewDeck').value;
                const deckName = deckNames.get(deckKey) || 'Tự học chung';
                await putItem('flashcards', {
                    cardId: uid('fc'),
                    courseKey: deckKey,
                    courseName: deckName,
                    front: body.querySelector('#fcFront').value.trim(),
                    back: body.querySelector('#fcBack').value.trim(),
                    mastered: false,
                    reviewCount: 0,
                    createdAt: new Date().toISOString(),
                });
                toast('Đã thêm thẻ ghi nhớ!', 'success');
                paint();
            };
            body.querySelector('#btnFcBatchSave')?.addEventListener('click', async () => {
                const raw = body.querySelector('#fcBatchText').value || '';
                const deckKey = body.querySelector('#fcNewDeck').value;
                const deckName = deckNames.get(deckKey) || 'Tự học chung';
                const lines = raw.split('\n').map((l) => l.trim()).filter((l) => l.includes('|'));
                if (!lines.length) {
                    toast('Chưa có dòng hợp lệ (dùng dấu | để tách câu hỏi và đáp án).', 'warning');
                    return;
                }
                for (const ln of lines) {
                    const [front, ...rest] = ln.split('|');
                    const back = rest.join('|').trim();
                    if (!front.trim() || !back) continue;
                    await putItem('flashcards', {
                        cardId: uid('fc'),
                        courseKey: deckKey,
                        courseName: deckName,
                        front: front.trim(),
                        back,
                        mastered: false,
                        reviewCount: 0,
                        createdAt: new Date().toISOString(),
                    });
                }
                state.fcShowBatch = false;
                toast(`Đã nhập ${lines.length} thẻ ghi nhớ!`, 'success');
                paint();
            });
            body.querySelectorAll('[data-del-fc]').forEach((btn) => {
                btn.onclick = async () => {
                    await deleteItem('flashcards', btn.dataset.delFc);
                    toast('Đã xóa thẻ', 'success');
                    paint();
                };
            });
            return;
        }

        await renderReview(body, navigate);
    }

    paint();
}
