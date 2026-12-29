/**
 * UED Calculate — Study Hub (Tự học & Tiện ích Sinh viên)
 * 4 local-first student tools backed by IndexedDB v2:
 *   1. Pomodoro & Nhật ký tự học (study_sessions)
 *   2. Theo dõi chuyên cần 20% / Cảnh báo cấm thi UED (attendance_logs)
 *   3. Dự toán học phí tín chỉ UED (Sư phạm NĐ116 vs Cử nhân ngoài SP)
 *   4. Trợ lý ôn thi thông minh (phát hiện dồn lịch thi + tạo lộ trình ôn 1 chạm)
 */
import { deleteItem, getAll, getCurrentSemester, putItem, uid } from '../db.js';
import { formatVnNumber } from '../calc-engine.js';
import { confirmDialog, esc, formatCountdown, icon, renderIcons, semesterShortLabel, setFocusLock, toast } from '../ui.js';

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

function computeStreak(sessions) {
    const days = new Set(sessions.map((s) => String(s.completedAt || '').slice(0, 10)).filter(Boolean));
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
    const [semesters, curSem] = await Promise.all([getAll('semesters'), getCurrentSemester()]);
    const state = {
        tab: ['pomodoro', 'attendance', 'tuition', 'exam_prep', 'flashcards'].includes(params.tab) ? params.tab : 'pomodoro',
        semesterId: curSem?.semesterId || semesters[0]?.semesterId || '',
        fcDeck: 'all',
        fcOnlyUnmastered: false,
        fcIndex: 0,
        fcFlipped: false,
        fcShuffledIds: null,
        fcShowBatch: false,
        tuitionType: 'su_pham', // su_pham | ngoai_sp
        ratePerCredit: 480000,
        retakeMultiplier: 1.0,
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
        const map = new Map();
        const add = (code, name, credits) => {
            const key = (code || name || '').trim().toLowerCase();
            if (!key) return;
            if (!map.has(key)) {
                map.set(key, {
                    courseKey: key,
                    courseCode: code || '',
                    courseName: name || code || 'Học phần',
                    credits: Number(credits) || 3,
                });
            } else if (credits && map.get(key).credits === 3) {
                map.get(key).credits = Number(credits);
            }
        };
        classes.filter((c) => !semId || c.semesterId === semId).forEach((c) => add(c.courseCode, c.courseName, 3));
        courses.filter((c) => !semId || c.semesterId === semId || c.courseStatus === 'in_progress').forEach((c) => add(c.courseCode, c.courseName, c.credits));
        return Array.from(map.values());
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
        timerState.intervalId = setInterval(async () => {
            timerState.remainingSec -= 1;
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
        const [sessions, attLogs, courses, exams, reminders, flashcards] = await Promise.all([
            getAll('study_sessions'),
            getAll('attendance_logs'),
            getAll('student_courses'),
            getAll('examinations'),
            getAll('reminders'),
            getAll('flashcards'),
        ]);
        const semCourses = await discoverSemesterCourses(state.semesterId);

        const today = todayIso();
        const todayMins = sessions
            .filter((s) => String(s.completedAt || '').slice(0, 10) === today)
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
                <button class="seg-btn ${state.tab === 'exam_prep' ? 'active' : ''}" data-tab="exam_prep">${icon('sparkles')} Trợ lý ôn thi</button>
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

        // ── TAB 1: DEEP FOCUS 40-20, FOCUS LOCK & STUDY LOG ──────
        if (state.tab === 'pomodoro') {
            const circ = 2 * Math.PI * 82;
            const total = Math.max(1, currentPhaseTotalMin() * 60);
            const frac = Math.max(0, Math.min(1, timerState.remainingSec / total));
            const sortedSessions = [...sessions].sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')));
            const todayCycles = sessions.filter((s) => String(s.completedAt || '').slice(0, 10) === today).length;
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
                            const totalPeriods = existing?.totalPeriods || credits * 15;
                            const maxAllowed = Math.max(1, Math.floor(totalPeriods * 0.2));
                            const absences = Array.isArray(existing?.absences) ? existing.absences : [];
                            const absentPeriods = absences.reduce((acc, a) => acc + (Number(a.periods) || 0), 0);
                            const ratio = absentPeriods / maxAllowed;
                            const pct = Math.min(100, Math.round(ratio * 100));
                            const statusCls = ratio >= 0.85 ? 'danger' : (ratio >= 0.5 ? 'warn' : 'safe');
                            const badgeCls = ratio >= 0.85 ? 'badge-red' : (ratio >= 0.5 ? 'badge-orange' : 'badge-green');
                            const badgeText = absentPeriods > maxAllowed ? 'Vượt mức 20%, có thể bị cấm thi' : (ratio >= 0.85 ? 'Sát mức 20%' : (ratio >= 0.5 ? 'Cần chú ý' : 'An toàn'));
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
                                            <button class="btn btn-danger btn-sm" data-abs-quick="${esc(c.courseKey)}" data-cname="${esc(c.courseName)}" data-ccode="${esc(c.courseCode)}" data-cr="${credits}">${icon('plus')} Vắng 1 buổi (3 tiết)</button>
                                            <button class="btn btn-outline btn-sm" data-abs-toggle="${esc(c.courseKey)}">${expanded ? 'Ẩn chi tiết' : `Chi tiết (${absences.length})`}</button>
                                        </div>
                                        ${absences.length ? `<button class="btn btn-outline btn-sm" data-abs-undo="${esc(c.courseKey)}">Hoàn tác</button>` : ''}
                                    </div>
                                    ${expanded ? `
                                        <div class="stack" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);gap:8px;">
                                            <div class="row" style="gap:8px;align-items:end;">
                                                <div class="field" style="width:120px;"><label>Tổng số tiết môn</label><input class="input tabular" type="number" min="5" max="150" data-total-p="${esc(c.courseKey)}" value="${totalPeriods}" /></div>
                                                <div class="field" style="width:130px;"><label>Ngày vắng</label><input class="input tabular" type="date" id="absDate_${esc(c.courseKey)}" value="${todayIso()}" /></div>
                                                <div class="field" style="width:86px;"><label>Số tiết</label><input class="input tabular" type="number" min="1" max="10" id="absPeriods_${esc(c.courseKey)}" value="2" /></div>
                                                <div class="field" style="flex:1;min-width:120px;"><label>Lý do</label><input class="input" id="absNote_${esc(c.courseKey)}" placeholder="Ốm / công tác..." /></div>
                                                <button class="btn btn-primary btn-sm" data-abs-add="${esc(c.courseKey)}" data-cname="${esc(c.courseName)}" data-ccode="${esc(c.courseCode)}" data-cr="${credits}">Lưu</button>
                                            </div>
                                            ${absences.map((a) => `
                                                <div class="row-between xs" style="background:var(--muted);padding:6px 10px;border-radius:10px;">
                                                    <span class="tabular"><strong>${esc(a.date)}</strong> · ${a.periods} tiết ${a.note ? `· ${esc(a.note)}` : ''}</span>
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
                    await upsertAttendance(key, { name: btn.dataset.cname, code: btn.dataset.ccode, cr: btn.dataset.cr }, (rec) => {
                        rec.absences.push({ id: uid('ab'), date: todayIso(), periods: 3, excused: false, note: 'Nghỉ 1 buổi' });
                    });
                    toast('Đã ghi nhận vắng 3 tiết', 'info');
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
            const autoNew = semCourses.filter((c) => (Number(c.attemptNumber) || 1) === 1).reduce((s, c) => s + (Number(c.credits) || 0), 0);
            const autoRetake = semCourses.filter((c) => (Number(c.attemptNumber) || 1) >= 2).reduce((s, c) => s + (Number(c.credits) || 0), 0);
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
                            <div class="field"><label>Đơn giá (đ/tín chỉ)</label><input class="input tabular" type="number" step="10000" min="0" id="tuiRate" value="${state.ratePerCredit}" /></div>
                            <div class="field"><label>Hệ số học lại</label><input class="input tabular" type="number" step="0.1" min="0.5" max="3" id="tuiMult" value="${state.retakeMultiplier}" /></div>
                        </div>
                        <div class="warn-strip xs"><span>Đây là số <strong>ước tính</strong> theo đơn giá bạn nhập. Hãy đối chiếu với thông báo thu học phí của Trường.</span></div>
                    </div>

                    <div class="stack">
                        <div class="card-yellow">
                            <div class="xs fw-800">TỔNG HỌC PHÍ DỰ KIẾN</div>
                            <div class="tabular fw-800" style="font-size:32px;margin:4px 0;">${formatVnd(totalFee)}</div>
                            <div class="small fw-600">${state.tuitionType === 'su_pham' ? 'Học phí lần đầu miễn theo Nghị định 116 (+ hỗ trợ 3,63 triệu/tháng).' : `Tương đương tiết kiệm khoảng ${formatVnd(monthlySave)}/tháng trong 4 tháng.`}</div>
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
                b.onclick = () => { state.tuitionType = b.dataset.tuiType; paint(); };
            });
            body.querySelector('#tuiNewCr').onchange = (e) => { state.overrideNewCredits = Math.max(0, Number(e.target.value) || 0); paint(); };
            body.querySelector('#tuiRetCr').onchange = (e) => { state.overrideRetakeCredits = Math.max(0, Number(e.target.value) || 0); paint(); };
            body.querySelector('#tuiRate').onchange = (e) => { state.ratePerCredit = Math.max(0, Number(e.target.value) || 0); paint(); };
            body.querySelector('#tuiMult').onchange = (e) => { state.retakeMultiplier = Math.max(0.5, Number(e.target.value) || 1); paint(); };
            body.querySelector('#tuiDueDate').onchange = (e) => { state.tuitionDueDate = e.target.value; };
            body.querySelector('#btnAddTuitionRem').onclick = async () => {
                await putItem('reminders', {
                    reminderId: uid('rm'),
                    title: `Đóng học phí ${semesterShortLabel(sem)} (${formatVnd(totalFee)})`,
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

            let reviewPool = state.fcOnlyUnmastered ? filtered.filter((f) => !f.mastered) : [...filtered];
            if (Array.isArray(state.fcShuffledIds) && state.fcShuffledIds.length) {
                const order = new Map(state.fcShuffledIds.map((id, i) => [id, i]));
                reviewPool.sort((a, b) => (order.get(a.cardId) ?? 999) - (order.get(b.cardId) ?? 999));
            }
            const curCard = reviewPool.length ? reviewPool[state.fcIndex % reviewPool.length] : null;

            body.innerHTML = `
                <div class="grid grid-3" style="gap:10px;margin-bottom:14px;">
                    <div class="kpi-card">
                        <div class="kpi-label">Tổng số thẻ</div>
                        <div class="kpi-val tabular" style="color:var(--accent-text);">${totalInDeck}</div>
                    </div>
                    <div class="kpi-card">
                        <div class="kpi-label">Đã thuộc</div>
                        <div class="kpi-val tabular" style="color:var(--green-text);">${masteredInDeck}</div>
                    </div>
                    <div class="kpi-card">
                        <div class="kpi-label">Độ thành thạo</div>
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
                                <input type="checkbox" id="chkFcUnmastered" ${state.fcOnlyUnmastered ? 'checked' : ''} />
                                Chỉ ôn thẻ chưa thuộc
                            </label>
                            <button type="button" class="btn btn-outline btn-sm" id="btnFcShuffle">${icon('shuffle')} Trộn thẻ</button>
                        </div>
                    </div>

                    ${curCard ? `
                        <div class="flashcard-box ${state.fcFlipped ? 'flipped' : ''}" id="fcFlipBox" role="button" tabindex="0" aria-label="Nhấn để lật thẻ">
                            <span class="badge ${state.fcFlipped ? 'badge-green' : 'badge-blue'}">${state.fcFlipped ? 'Đáp án / Giải thích' : 'Câu hỏi / Khái niệm'} · ${esc(curCard.courseName || 'Chung')}</span>
                            <div class="fc-text">${esc(state.fcFlipped ? curCard.back : curCard.front)}</div>
                            <div class="xs muted">${(state.fcIndex % reviewPool.length) + 1} / ${reviewPool.length} · Chạm vào thẻ để lật</div>
                        </div>
                        <div class="row" style="justify-content:center;gap:8px;">
                            <button type="button" class="btn btn-outline" id="btnFcFlip">${icon('refresh-cw')} Lật đáp án</button>
                            <button type="button" class="btn btn-danger" id="btnFcAgain">${icon('x')} Chưa nhớ</button>
                            <button type="button" class="btn btn-success" id="btnFcKnow">${icon('check')} Đã thuộc!</button>
                        </div>
                    ` : `
                        <div class="empty-state" style="padding:20px;">
                            <div class="empty-icon">${icon('layers')}</div>
                            <h4>${totalInDeck && state.fcOnlyUnmastered ? 'Tuyệt vời! Bạn đã thuộc hết bộ thẻ này!' : 'Chưa có thẻ ghi nhớ nào'}</h4>
                            <p>Thêm từng thẻ hoặc nhập nhanh danh sách <code>Câu hỏi | Đáp án</code> bên dưới để ôn thi chủ động.</p>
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
                                        <span class="badge ${f.mastered ? 'badge-green' : 'badge-muted'}">${f.mastered ? 'Đã thuộc' : 'Cần ôn'}</span>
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
                state.fcOnlyUnmastered = e.target.checked;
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
            const markCard = async (isMastered) => {
                if (!curCard) return;
                await putItem('flashcards', {
                    ...curCard,
                    mastered: isMastered,
                    reviewCount: (Number(curCard.reviewCount) || 0) + 1,
                    lastReviewedAt: new Date().toISOString(),
                });
                state.fcFlipped = false;
                state.fcIndex += 1;
                paint();
            };
            body.querySelector('#btnFcAgain')?.addEventListener('click', () => markCard(false));
            body.querySelector('#btnFcKnow')?.addEventListener('click', () => markCard(true));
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

        // ── TAB 4: SMART EXAM READINESS ───────────────────────────
        const upcoming = exams
            .filter((e) => e.status !== 'completed' && e.examDate)
            .map((e) => ({ ...e, cd: formatCountdown(e.examDate, e.startTime) }))
            .filter((e) => !e.cd.past)
            .sort((a, b) => (a.examDate + (a.startTime || '')).localeCompare(b.examDate + (b.startTime || '')));

        // Detect heavy exam clusters (>= 2 exams within 3 days)
        const clusters = [];
        for (let i = 0; i < upcoming.length - 1; i++) {
            const d1 = new Date(`${upcoming[i].examDate}T00:00:00`).getTime();
            const d2 = new Date(`${upcoming[i + 1].examDate}T00:00:00`).getTime();
            const diffDays = Math.round((d2 - d1) / 86400000);
            if (diffDays >= 0 && diffDays <= 3) {
                clusters.push(`${upcoming[i].courseName} ↔ ${upcoming[i + 1].courseName} (cách ${diffDays} ngày)`);
            }
        }

        body.innerHTML = `
            ${clusters.length ? `
                <div class="error-strip" style="margin-bottom:14px;">
                    ${icon('alert-triangle')}
                    <div>
                        <strong>Phát hiện ${clusters.length} cụm lịch thi sát nhau (≤ 3 ngày):</strong>
                        ${clusters.map((c) => `<div>${esc(c)}</div>`).join('')}
                    </div>
                </div>
            ` : ''}

            ${upcoming.length ? `
                <div class="stack">
                    ${upcoming.map((ex) => {
                        const linked = reminders.filter((r) => r.examRefId === ex.examId);
                        const done = linked.filter((r) => r.isCompleted).length;
                        const pct = linked.length ? Math.round((done / linked.length) * 100) : 0;
                        return `
                            <div class="card">
                                <div class="row-between" style="margin-bottom:8px;">
                                    <div>
                                        <div class="fw-800">${esc(ex.courseName)}</div>
                                        <div class="xs muted tabular">Ngày thi: ${esc(ex.examDate)} · ${esc(ex.startTime || '—')} · Phòng ${esc(ex.classroom || '—')}</div>
                                    </div>
                                    <span class="badge ${ex.cd.days !== null && ex.cd.days <= 3 ? 'badge-red' : 'badge-blue'} tabular">Còn ${esc(ex.cd.label)} ${esc(ex.cd.unit || '')}</span>
                                </div>
                                ${linked.length ? `
                                    <div style="margin-bottom:10px;">
                                        <div class="row-between xs" style="margin-bottom:3px;"><span>Độ sẵn sàng ôn thi</span><strong class="tabular">${done}/${linked.length} nhiệm vụ (${pct}%)</strong></div>
                                        <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:var(--green);"></div></div>
                                    </div>
                                ` : `<div class="xs muted" style="margin-bottom:10px;">Chưa có lộ trình ôn thi tự động cho môn này.</div>`}
                                <div class="row" style="gap:8px;">
                                    <button class="btn ${linked.length ? 'btn-soft' : 'btn-primary'} btn-sm" data-gen-prep="${esc(ex.examId)}">${icon('sparkles')} ${linked.length ? 'Cập nhật lộ trình ôn thi' : 'Tạo lộ trình ôn thi (3 mốc)'}</button>
                                    <button class="btn btn-outline btn-sm" data-go-rem>Xem nhắc nhở</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            ` : `
                <div class="card empty-state">
                    <div class="empty-icon">${icon('sparkles')}</div>
                    <h4>Chưa có lịch thi sắp tới để lập kế hoạch ôn</h4>
                    <p>Quét ảnh lịch thi hoặc thêm lịch thi thủ công — trợ lý sẽ tự sinh các mốc ôn tập T-7, T-3 và T-1 ngày.</p>
                    <button class="btn btn-primary" id="btnGoOcrExam">${icon('camera')} Quét ảnh lịch thi</button>
                </div>
            `}
        `;
        renderIcons(body);

        const goEx = body.querySelector('#btnGoOcrExam');
        if (goEx) goEx.onclick = () => navigate('ocr', { type: 'exam' });
        body.querySelectorAll('[data-go-rem]').forEach((b) => { b.onclick = () => navigate('reminders'); });
        body.querySelectorAll('[data-gen-prep]').forEach((btn) => {
            btn.onclick = async () => {
                const ex = upcoming.find((x) => x.examId === btn.dataset.genPrep);
                if (!ex) return;
                const existingTitles = new Set(reminders.filter((r) => r.examRefId === ex.examId).map((r) => r.title));
                const plan = [
                    { offset: -7, label: `Hệ thống đề cương: ${ex.courseName}`, desc: 'Tổng hợp slide, công thức và câu hỏi trọng tâm.', prio: 'medium' },
                    { offset: -3, label: `Luyện đề mẫu: ${ex.courseName}`, desc: 'Làm thử đề cũ và rà soát phần còn yếu.', prio: 'high' },
                    { offset: -1, label: `Tổng ôn & kiểm tra phòng/SBD: ${ex.courseName}`, desc: `Phòng ${ex.classroom || '—'} · SBD ${ex.sbd || '—'} · Giờ ${ex.startTime || '—'}.`, prio: 'high' },
                ];
                let added = 0;
                for (const step of plan) {
                    if (existingTitles.has(step.label)) continue;
                    await putItem('reminders', {
                        reminderId: uid('rm'),
                        examRefId: ex.examId,
                        title: step.label,
                        description: step.desc,
                        subject: ex.courseName,
                        category: 'midterm',
                        dueDate: `${addDaysIso(ex.examDate, step.offset)}T19:00`,
                        priority: step.prio,
                        isCompleted: false,
                        notificationSettings: { leads: ['1d', '3h'] },
                    });
                    added += 1;
                }
                toast(added > 0 ? `Đã tạo ${added} mốc ôn thi cho ${ex.courseName}!` : 'Lộ trình ôn thi đã tồn tại đầy đủ.', 'success');
                paint();
            };
        });
    }

    paint();
}
