/**
 * UED Calculate Local-First IndexedDB Layer (`ued_calculate_db` v1)
 * 11 object stores separating personal student data from the read-only SQLite UED catalog.
 * Zero account required; migrates legacy localStorage keys safely without destroying them.
 */
const DB_NAME = 'ued_calculate_db';
const DB_VERSION = 11;

import { currentWeekNumber, vnDayFromDate } from './calc-engine.js';
import { localIso } from './hub/agenda.js';

export const STORES = [
    'student_profile',
    'academic_years',
    'semesters',
    'courses',
    'student_courses',
    'timetables',
    'examinations',
    'ocr_jobs',
    'reminders',
    'grade_simulations',
    'app_settings',
    'study_sessions',
    'attendance_logs',
    'room_notes',
    'flashcards',
    'credit_plans',
    'activities',
    'risk_alerts',
    'procedure_progress',
    'hub_requests',
    'course_notes',
    'practice_logs',
    'expenses',
    'lesson_plans',
    'inbox',
    'teams',
    'letters',
    'quizzes',
    'quiz_runs',
    'theses',
    'sources',
    'jobs',
    'habits',
    'habit_ticks',
];

export const KEY_PATHS = {
    student_profile: 'profileId',
    academic_years: 'academicYearId',
    semesters: 'semesterId',
    courses: 'courseId',
    student_courses: 'recordId',
    timetables: 'timetableId',
    examinations: 'examId',
    ocr_jobs: 'ocrJobId',
    reminders: 'reminderId',
    grade_simulations: 'simulationId',
    app_settings: 'settingId',
    study_sessions: 'sessionId',
    attendance_logs: 'attendanceId',
    room_notes: 'roomKey',
    flashcards: 'cardId',
    credit_plans: 'planId',
    activities: 'activityId',
    risk_alerts: 'alertId',
    procedure_progress: 'procedureId',
    hub_requests: 'requestId',
    course_notes: 'noteId',
    practice_logs: 'logId',
    expenses: 'expenseId',
    lesson_plans: 'planId',
    inbox: 'noticeId',
    teams: 'teamId',
    letters: 'letterId',
    quizzes: 'quizId',
    quiz_runs: 'runId',
    theses: 'thesisId',
    sources: 'sourceId',
    jobs: 'jobId',
    habits: 'habitId',
    habit_ticks: 'tickId',
};

let dbPromise = null;

export function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function nowIso() {
    return new Date().toISOString();
}

export function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (ev) => {
            const database = ev.target.result;
            const mk = (name, keyPath, indexes = []) => {
                if (!database.objectStoreNames.contains(name)) {
                    const store = database.createObjectStore(name, { keyPath });
                    indexes.forEach(([idxName, path, opts]) => store.createIndex(idxName, path, opts || { unique: false }));
                }
            };
            mk('student_profile', 'profileId');
            mk('academic_years', 'academicYearId', [['isCurrent', 'isCurrent']]);
            mk('semesters', 'semesterId', [['academicYearId', 'academicYearId'], ['isCurrent', 'isCurrent']]);
            mk('courses', 'courseId', [['courseCode', 'courseCode'], ['courseName', 'courseName']]);
            mk('student_courses', 'recordId', [['semesterId', 'semesterId'], ['courseCode', 'courseCode'], ['courseStatus', 'courseStatus']]);
            mk('timetables', 'timetableId', [['semesterId', 'semesterId'], ['weekday', 'weekday']]);
            mk('examinations', 'examId', [['semesterId', 'semesterId'], ['examDate', 'examDate']]);
            mk('ocr_jobs', 'ocrJobId', [['imageType', 'imageType'], ['createdAt', 'createdAt']]);
            mk('reminders', 'reminderId', [['dueDate', 'dueDate'], ['isCompleted', 'isCompleted'], ['category', 'category']]);
            mk('grade_simulations', 'simulationId', [['createdAt', 'createdAt']]);
            mk('app_settings', 'settingId');
            mk('study_sessions', 'sessionId', [['courseCode', 'courseCode'], ['completedAt', 'completedAt']]);
            mk('attendance_logs', 'attendanceId', [['semesterId', 'semesterId'], ['courseKey', 'courseKey']]);
            mk('room_notes', 'roomKey', [['buildingId', 'buildingId']]);
            mk('flashcards', 'cardId', [['courseKey', 'courseKey'], ['mastered', 'mastered']]);
            mk('credit_plans', 'planId');
            mk('activities', 'activityId', [['date', 'date']]);
            mk('risk_alerts', 'alertId');
            mk('procedure_progress', 'procedureId');
            mk('hub_requests', 'requestId', [['kind', 'kind']]);
            mk('course_notes', 'noteId', [['courseKey', 'courseKey']]);
            mk('practice_logs', 'logId');
            mk('expenses', 'expenseId', [['date', 'date']]);
            mk('lesson_plans', 'planId');
            mk('inbox', 'noticeId');
            mk('teams', 'teamId');
            mk('letters', 'letterId');
            mk('quizzes', 'quizId');
            mk('quiz_runs', 'runId');
            mk('theses', 'thesisId');
            mk('sources', 'sourceId');
            mk('jobs', 'jobId');
            mk('habits', 'habitId');
            mk('habit_ticks', 'tickId');
        };
        req.onsuccess = () => {
            // Thẻ trình duyệt khác mở bản mới hơn: nhường để bản đó nâng cấp được dữ liệu.
            req.result.onversionchange = () => { req.result.close(); dbPromise = null; };
            resolve(req.result);
        };
        req.onerror = () => reject(req.error);
    });
    return dbPromise;
}

function emitChange(store, action = 'write') {
    window.dispatchEvent(new CustomEvent('uedcalc:data-changed', { detail: { store, action } }));
}

export async function getAll(storeName) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
    });
}

export async function getById(storeName, id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
    });
}

export async function putItem(storeName, item, silent = false) {
    const db = await openDB();
    const kp = KEY_PATHS[storeName];
    const record = Object.assign({}, item);
    if (!record[kp]) record[kp] = uid(storeName.slice(0, 3));
    if (!record.createdAt) record.createdAt = nowIso();
    record.updatedAt = nowIso();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(record);
        tx.oncomplete = () => {
            if (!silent) emitChange(storeName, 'put');
            resolve(record);
        };
        tx.onerror = () => reject(tx.error);
    });
}

export async function bulkPut(storeName, items, silent = false) {
    if (!items || !items.length) return [];
    const db = await openDB();
    const kp = KEY_PATHS[storeName];
    const stamp = nowIso();
    const out = items.map((item) => {
        const rec = Object.assign({}, item);
        if (!rec[kp]) rec[kp] = uid(storeName.slice(0, 3));
        if (!rec.createdAt) rec.createdAt = stamp;
        rec.updatedAt = stamp;
        return rec;
    });
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const os = tx.objectStore(storeName);
        out.forEach((rec) => os.put(rec));
        tx.oncomplete = () => {
            if (!silent) emitChange(storeName, 'bulkPut');
            resolve(out);
        };
        tx.onerror = () => reject(tx.error);
    });
}

export async function deleteItem(storeName, id, silent = false) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        if (['student_profile', 'app_settings', 'semesters', 'academic_years'].includes(storeName)) bootstrapped = null;
        tx.objectStore(storeName).delete(id);
        tx.oncomplete = () => {
            if (!silent) emitChange(storeName, 'delete');
            resolve(true);
        };
        tx.onerror = () => reject(tx.error);
    });
}

export async function clearStore(storeName, silent = false) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        bootstrapped = null;
        tx.objectStore(storeName).clear();
        tx.oncomplete = () => {
            if (!silent) emitChange(storeName, 'clear');
            resolve(true);
        };
        tx.onerror = () => reject(tx.error);
    });
}

export async function clearAllStores() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORES, 'readwrite');
        bootstrapped = null;
        STORES.forEach((s) => tx.objectStore(s).clear());
        tx.oncomplete = () => {
            emitChange('*', 'clearAll');
            resolve(true);
        };
        tx.onerror = () => reject(tx.error);
    });
}

/** Ghi kết quả đồng bộ, giữ nguyên giờ sửa. Bản ghi vừa bị sửa trong lúc chờ mạng thì bỏ qua, lần sau gộp tiếp. Trả số bản ghi đã đổi. */
export async function applySync(put, drop) {
    if (!put.length && !drop.length) return 0;
    const db = await openDB();
    let done = 0;
    await new Promise((resolve, reject) => {
        const tx = db.transaction(STORES, 'readwrite');
        tx.oncomplete = resolve;
        tx.onerror = tx.onabort = () => reject(tx.error || Error('Máy hết chỗ lưu.'));
        const change = (store, id, was, write) => {
            const os = tx.objectStore(store);
            const req = os.get(id);
            req.onsuccess = () => { if (req.result?.updatedAt === was) { write(os); done += 1; } };
        };
        put.forEach((p) => change(p.store, p.row[KEY_PATHS[p.store]], p.was, (os) => os.put(p.row)));
        drop.forEach((d) => change(d.store, d.id, d.was, (os) => os.delete(d.id)));
    });
    bootstrapped = null;
    emitChange('*', 'sync');
    return done;
}

export async function exportAllData() {
    const dump = {
        app: 'UED Calculate',
        schemaVersion: DB_VERSION,
        exportedAt: nowIso(),
        stores: {},
    };
    for (const s of STORES) {
        dump.stores[s] = await getAll(s);
    }
    // Mã đồng bộ mở được dữ liệu trên tài khoản nên không đưa vào tệp.
    dump.stores.app_settings = dump.stores.app_settings.filter((r) => r.settingId !== 'sync');
    return dump;
}

export async function importAllData(dump, mode = 'replace') {
    if (!dump || !dump.stores || typeof dump.stores !== 'object') {
        throw new Error('Tệp này không phải bản sao lưu của ứng dụng.');
    }
    const rows = Object.fromEntries(STORES.map((s) => [s, (Array.isArray(dump.stores[s]) ? dump.stores[s] : []).filter((r) => r && typeof r === 'object' && !Array.isArray(r))]));
    if (!Object.values(rows).some((list) => list.length)) throw new Error('Tệp sao lưu không có dữ liệu nào. Dữ liệu trên máy được giữ nguyên.');
    rows.app_settings = rows.app_settings.filter((r) => r.settingId !== 'sync');
    const link = await getById('app_settings', 'sync');
    const db = await openDB();
    const stamp = nowIso();
    // Xóa và ghi trong cùng một giao dịch: tệp hỏng giữa chừng thì dữ liệu cũ còn nguyên.
    await new Promise((resolve, reject) => {
        const tx = db.transaction(STORES, 'readwrite');
        const fail = () => reject(new Error('Tệp sao lưu bị hỏng. Dữ liệu trên máy được giữ nguyên.'));
        tx.oncomplete = resolve;
        tx.onerror = fail;
        tx.onabort = fail;
        try {
            for (const s of STORES) {
                const os = tx.objectStore(s);
                if (mode === 'replace') os.clear();
                for (const r of rows[s]) os.put({ ...r, [KEY_PATHS[s]]: r[KEY_PATHS[s]] || uid(s.slice(0, 3)), createdAt: r.createdAt || stamp, updatedAt: stamp });
            }
            if (link) tx.objectStore('app_settings').put(link); // khôi phục tệp không làm mất liên kết đồng bộ của máy
        } catch (_e) {
            tx.abort();
        }
    });
    await ensureBootstrap(true);
    emitChange('*', 'import');
}

export function defaultWeekStartForSemester(yearStart, type) {
    // Năm 2026-2027 QLHT ghi học kỳ 1 từ 17/08, học kỳ 2 từ 28/12, cách nhau 19 tuần. Các năm khác lấy theo mẫu này, sửa được ở Quản lý học kỳ.
    const first = new Date(Date.UTC(yearStart, 7, 14));
    first.setUTCDate(first.getUTCDate() + ((8 - first.getUTCDay()) % 7));
    first.setUTCDate(first.getUTCDate() + ({ 1: 0, 2: 19 }[type] ?? 43) * 7);
    return first.toISOString().slice(0, 10);
}

export async function ensureSemesterExists(namHoc, hocKy) {
    const cleanYear = String(namHoc || '2026-2027').trim();
    const cleanType = String(hocKy || '1').trim().toLowerCase();
    const semId = `${cleanYear}__hk${cleanType}`;
    const ayId = `ay-${cleanYear}`;
    const existingAy = await getById('academic_years', ayId);
    const yStart = parseInt(cleanYear.split('-')[0], 10) || 2026;
    if (!existingAy) {
        await putItem('academic_years', {
            academicYearId: ayId,
            name: cleanYear,
            startDate: `${yStart}-08-15`,
            endDate: `${yStart + 1}-07-31`,
            isCurrent: false,
        }, true);
    }
    let sem = await getById('semesters', semId);
    if (!sem) {
        const nameMap = { '1': 'Học kỳ 1', '2': 'Học kỳ 2', he: 'Học kỳ hè', phu: 'Học kỳ phụ' };
        sem = await putItem('semesters', {
            semesterId: semId,
            academicYearId: ayId,
            academicYear: cleanYear,
            semesterName: nameMap[cleanType] || `Học kỳ ${cleanType}`,
            semesterType: cleanType,
            weekStartDate: defaultWeekStartForSemester(yStart, cleanType),
            totalWeeks: cleanType === 'he' ? 8 : 16,
            isCurrent: false,
        }, true);
    }
    return sem;
}

/**
 * Bootstrap default empty profile, academic year, and current semester.
 * Does NOT invent fake courses/grades/schedules.
 * Also performs a one-time non-destructive migration from legacy CaculateGradeUED localStorage.
 */
/** Mỗi lần mở app chỉ cần kiểm một lần; xóa kho hoặc nhập bản sao lưu thì kiểm lại. */
let bootstrapped = null;
export function ensureBootstrap(skipMigration = false) {
    if (skipMigration || !bootstrapped) bootstrapped = prepare(skipMigration).catch((e) => { bootstrapped = null; throw e; });
    return bootstrapped;
}

async function prepare(skipMigration) {
    const profiles = await getAll('student_profile');
    if (!profiles.length) {
        await putItem('student_profile', {
            profileId: 'default',
            fullName: 'Sinh viên UED',
            studentId: '',
            university: 'Trường Đại học Sư phạm – Đại học Đà Nẵng (UED)',
            faculty: '',
            major: '',
            cohort: 'K2024',
            programId: localStorage.getItem('ued_program') || '',
            programCredits: 130,
            targetCPA: 3.20,
            targetClassification: 'Giỏi',
            disciplineCanhCao: false,
            summarySnapshot: null,
        }, true);
    }

    const years = await getAll('academic_years');
    if (!years.length) {
        const currentYear = '2026-2027';
        await putItem('academic_years', {
            academicYearId: `ay-${currentYear}`,
            name: currentYear,
            startDate: '2026-08-15',
            endDate: '2027-07-31',
            isCurrent: true,
        }, true);
        await bulkPut('semesters', [
            {
                semesterId: '2026-2027__hk1',
                academicYearId: 'ay-2026-2027',
                academicYear: '2026-2027',
                semesterName: 'Học kỳ 1',
                semesterType: '1',
                weekStartDate: '2026-08-17',
                totalWeeks: 19,
                isCurrent: true,
            },
            {
                semesterId: '2026-2027__hk2',
                academicYearId: 'ay-2026-2027',
                academicYear: '2026-2027',
                semesterName: 'Học kỳ 2',
                semesterType: '2',
                weekStartDate: defaultWeekStartForSemester(2026, '2'),
                totalWeeks: 18,
                isCurrent: false,
            },
            {
                semesterId: '2026-2027__hkhe',
                academicYearId: 'ay-2026-2027',
                academicYear: '2026-2027',
                semesterName: 'Học kỳ hè',
                semesterType: 'he',
                weekStartDate: '2027-06-14',
                totalWeeks: 8,
                isCurrent: false,
            },
        ], true);
    }

    const settings = await getById('app_settings', 'main');
    if (!settings) {
        await putItem('app_settings', {
            settingId: 'main',
            theme: 'light',
            notificationPreferences: {
                enabled: false,
                leads: ['7d', '3d', '1d', '3h', '30m'],
                classLeadMin: 15,
            },
            privacyPreferences: {
                keepOcrImages: false,
                localOnly: true,
            },
            onboardingDismissed: false,
            migratedLegacy: false,
        }, true);
    }

    if (!skipMigration) {
        const st = await getById('app_settings', 'main');
        if (st && !st.migratedLegacy) {
            await migrateLegacyLocalStorage();
            st.migratedLegacy = true;
            await putItem('app_settings', st, true);
        }
    }
}

async function migrateLegacyLocalStorage() {
    try {
        const legacyTranscript = JSON.parse(localStorage.getItem('kanna_transcript_v2') || 'null');
        if (Array.isArray(legacyTranscript) && legacyTranscript.length) {
            const existing = await getAll('student_courses');
            if (!existing.length) {
                const toInsert = [];
                for (const c of legacyTranscript) {
                    const sem = await ensureSemesterExists(c.nam_hoc || '2025-2026', c.hoc_ky || '1');
                    toInsert.push({
                        recordId: uid('sc'),
                        courseCode: c.ma_hp || '',
                        courseName: c.ten_mon || '',
                        semesterId: sem.semesterId,
                        academicYear: sem.academicYear,
                        semesterType: sem.semesterType,
                        credits: Number(c.tin_chi) || 3,
                        score10: c.diem_10 !== undefined && c.diem_10 !== '' ? Number(c.diem_10) : null,
                        letterGrade: c.diem_he_4 || '',
                        gradePoint: null,
                        simGrade: c.sim_grade || '',
                        courseStatus: c.in_progress ? 'in_progress' : (String(c.diem_he_4 || '').toUpperCase() === 'F' ? 'failed' : 'completed'),
                        attemptNumber: Number(c.lan) || 1,
                        source: 'legacy_migration',
                        passOnly: Boolean(c.pass_only),
                    });
                }
                await bulkPut('student_courses', toInsert, true);
            }
        }

        const legacySchedule = JSON.parse(localStorage.getItem('ued_schedule_v1') || 'null');
        if (legacySchedule && typeof legacySchedule === 'object') {
            if (Array.isArray(legacySchedule.classes) && legacySchedule.classes.length) {
                const existingTt = await getAll('timetables');
                if (!existingTt.length) {
                    const sem = await getCurrentSemester();
                    await bulkPut('timetables', legacySchedule.classes.map((cl) => ({
                        timetableId: cl.id || uid('tt'),
                        semesterId: sem ? sem.semesterId : '2026-2027__hk1',
                        courseCode: cl.ma_hp || '',
                        courseName: cl.name || cl.ten_mon || '',
                        classroom: cl.room || cl.phong || '',
                        weekday: Number(cl.day || cl.thu || 2),
                        startPeriod: (cl.periods && cl.periods[0]) || null,
                        endPeriod: (cl.periods && cl.periods[cl.periods.length - 1]) || null,
                        periods: Array.isArray(cl.periods) ? cl.periods : [],
                        startTime: cl.start || '07:00',
                        endTime: cl.end || '08:45',
                        studyWeeks: Array.isArray(cl.weeks) ? cl.weeks : (Array.isArray(cl.tuan) ? cl.tuan : []),
                        lecturer: cl.lecturer || cl.giang_vien || '',
                        classType: cl.loai_hp || 'Lý thuyết',
                        notes: '',
                    })), true);
                }
            }
            if (Array.isArray(legacySchedule.exams) && legacySchedule.exams.length) {
                const existingEx = await getAll('examinations');
                if (!existingEx.length) {
                    const sem = await getCurrentSemester();
                    await bulkPut('examinations', legacySchedule.exams.map((ex) => {
                        const iso = ex.at || '';
                        const [datePart, timePart] = iso.split('T');
                        return {
                            examId: ex.id || uid('ex'),
                            semesterId: sem ? sem.semesterId : '2026-2027__hk1',
                            courseCode: ex.ma_hp || '',
                            courseName: ex.name || ex.ten_mon || '',
                            examDate: datePart || '',
                            startTime: (timePart || '').slice(0, 5) || '07:30',
                            endTime: '',
                            classroom: ex.room || ex.phong || '',
                            sbd: ex.sbd || '',
                            examMethod: ex.hinh_thuc || '',
                            examType: ex.ky_thi || 'Cuối kỳ',
                            notes: '',
                            status: 'upcoming',
                            reminderLeads: ['7d', '3d', '1d', '3h', '30m'],
                        };
                    }), true);
                }
            }
        }

        const legacyRem = JSON.parse(localStorage.getItem('ued_reminders_v1') || 'null');
        if (legacyRem && Array.isArray(legacyRem.deadlines) && legacyRem.deadlines.length) {
            const existingR = await getAll('reminders');
            if (!existingR.length) {
                await bulkPut('reminders', legacyRem.deadlines.map((d) => ({
                    reminderId: d.id || uid('rm'),
                    title: d.title || 'Nhắc nhở',
                    description: d.note || '',
                    subject: d.subject || '',
                    category: d.category || 'assignment',
                    dueDate: d.at || '',
                    priority: d.priority || 'medium',
                    isCompleted: Boolean(d.done),
                    notificationSettings: { leads: ['1d', '3h'] },
                })), true);
            }
        }
    } catch (err) {
        console.warn('[UED Calculate] Legacy migration skipped:', err);
    }
}

export async function getCurrentSemester() {
    const sems = await getAll('semesters');
    return sems.find((s) => s.isCurrent) || sems.sort((a, b) => b.semesterId.localeCompare(a.semesterId))[0] || null;
}

/**
 * Sang học kỳ mới thì tự chuyển học kỳ hiện tại, mỗi học kỳ một lần. Sinh viên đổi lại bằng tay thì giữ theo họ.
 * Trả học kỳ vừa chuyển sang, hoặc null.
 */
export async function advanceSemester(today = localIso(new Date())) {
    const sems = await getAll('semesters');
    // Ngày mặc định cũ của học kỳ 2 lệch hai tuần so với QLHT.
    const old = sems.find((s) => s.semesterId === '2026-2027__hk2' && s.weekStartDate === '2027-01-11');
    if (old) { old.weekStartDate = '2026-12-28'; await putItem('semesters', old, true); }
    const started = sems.filter((s) => s.weekStartDate && s.weekStartDate <= today).sort((a, b) => b.weekStartDate.localeCompare(a.weekStartDate))[0];
    const current = sems.find((s) => s.isCurrent);
    const settings = await getById('app_settings', 'main');
    if (!started || !settings || settings.termSeen === started.semesterId) return null;
    await putItem('app_settings', { ...settings, termSeen: started.semesterId }, true);
    if (current && (current.weekStartDate || '') >= started.weekStartDate) return null;
    return setCurrentSemester(started.semesterId);
}

export async function setCurrentSemester(semesterId) {
    const sems = await getAll('semesters');
    const target = sems.find((s) => s.semesterId === semesterId);
    if (!target) return null;
    const updated = sems.map((s) => Object.assign({}, s, { isCurrent: s.semesterId === semesterId }));
    await bulkPut('semesters', updated, true);
    const years = await getAll('academic_years');
    await bulkPut('academic_years', years.map((y) => Object.assign({}, y, { isCurrent: y.academicYearId === target.academicYearId })), true);
    emitChange('semesters', 'setCurrent');
    return target;
}

export async function getProfile() {
    await ensureBootstrap();
    return (await getById('student_profile', 'default')) || null;
}

export async function getSettings() {
    await ensureBootstrap();
    return (await getById('app_settings', 'main')) || null;
}

/**
 * Optional demo dataset loader — strictly opt-in from Settings for testing.
 * Never loaded automatically on first boot.
 */
export async function loadDemoData() {
    // Giữ hồ sơ và học kỳ thật để Xóa mẫu trả lại đúng như cũ.
    const settings = await getSettings();
    if (!settings.demo) {
        const [profile, sem, sems, years] = await Promise.all([getProfile(), getCurrentSemester(), getAll('semesters'), getAll('academic_years')]);
        await putItem('app_settings', { ...settings, demo: { profile, semesterId: sem?.semesterId || '', semesters: sems.map((s) => s.semesterId), years: years.map((y) => y.academicYearId) } }, true);
    }
    // Học kỳ mẫu là học kỳ đang diễn ra, để hôm nào mở xem thử cũng có buổi học.
    const now = new Date();
    const terms = [];
    for (let y = now.getFullYear() - 3; y <= now.getFullYear(); y++) for (const t of ['1', '2']) if (defaultWeekStartForSemester(y, t) <= localIso(now)) terms.push([`${y}-${y + 1}`, t]);
    const sems = [];
    for (const [y, t] of terms.slice(-3)) sems.push(await ensureSemesterExists(y, t));
    const [first, second, term] = sems;
    await setCurrentSemester(term.semesterId);
    const week = currentWeekNumber(term.weekStartDate, now);
    const last = Math.max(15, week + 1);
    const weeks = (keep) => Array.from({ length: last }, (_, i) => i + 1).filter(keep);
    // Xoay thứ trong tuần để hôm nay rơi vào ngày có hai buổi; Chủ nhật vẫn nghỉ.
    const turn = now.getDay() ? vnDayFromDate(now) - 4 : 0;
    const day = (d) => ((d - 2 + turn + 6) % 6) + 2;

    const profile = await getProfile();
    profile.fullName = 'Nguyễn Minh Anh';
    profile.studentId = '312400123';
    profile.faculty = 'Toán – Tin';
    profile.major = 'Sư phạm Tin học';
    profile.cohort = 'K2024';
    profile.programId = '';
    profile.summarySnapshot = null;
    profile.programCredits = 130;
    profile.targetCPA = 3.20;
    profile.targetClassification = 'Giỏi';
    await putItem('student_profile', profile, true);

    const of = (s) => ({ semesterId: s.semesterId, academicYear: s.academicYear, semesterType: s.semesterType });
    const demoCourses = [
        { recordId: 'demo_c1', ...of(first), courseCode: '00101201', courseName: 'Giải tích 1', credits: 3, score10: 6.2, letterGrade: 'C', gradePoint: 2.0, courseStatus: 'completed', attemptNumber: 1, source: 'manual' },
        { recordId: 'demo_c2', ...of(first), courseCode: '00101202', courseName: 'Đại số tuyến tính', credits: 3, score10: 7.5, letterGrade: 'B', gradePoint: 3.0, courseStatus: 'completed', attemptNumber: 1, source: 'manual' },
        { recordId: 'demo_c3', ...of(first), courseCode: '31241001', courseName: 'Nhập môn lập trình', credits: 3, score10: 8.6, letterGrade: 'A', gradePoint: 4.0, courseStatus: 'completed', attemptNumber: 1, source: 'manual' },
        { recordId: 'demo_c4', ...of(first), courseCode: '00101205', courseName: 'Triết học Mác – Lênin', credits: 3, score10: 5.2, letterGrade: 'D+', gradePoint: 1.5, courseStatus: 'completed', attemptNumber: 1, source: 'manual' },
        { recordId: 'demo_c5', ...of(second), courseCode: '31241014', courseName: 'Lập trình Java', credits: 4, score10: 8.2, letterGrade: 'B+', gradePoint: 3.5, courseStatus: 'completed', attemptNumber: 1, source: 'manual' },
        { recordId: 'demo_c6', ...of(second), courseCode: '31241018', courseName: 'Cơ sở dữ liệu', credits: 3, score10: 8.8, letterGrade: 'A', gradePoint: 4.0, courseStatus: 'completed', attemptNumber: 1, source: 'manual' },
        { recordId: 'demo_c7', ...of(second), courseCode: '00101210', courseName: 'Tư tưởng Hồ Chí Minh', credits: 2, score10: 7.4, letterGrade: 'B', gradePoint: 3.0, courseStatus: 'completed', attemptNumber: 1, source: 'manual' },
        { recordId: 'demo_c8', ...of(second), courseCode: '00101215', courseName: 'Tiếng Anh I', credits: 4, score10: 7.6, letterGrade: 'B', gradePoint: 3.0, courseStatus: 'completed', attemptNumber: 1, source: 'manual' },
        { recordId: 'demo_c9', ...of(term), courseCode: '31241022', courseName: 'Cấu trúc dữ liệu và giải thuật', credits: 4, score10: null, letterGrade: '', gradePoint: null, courseStatus: 'in_progress', attemptNumber: 1, source: 'manual' },
        { recordId: 'demo_c10', ...of(term), courseCode: '00101216', courseName: 'Tiếng Anh II', credits: 4, score10: null, letterGrade: '', gradePoint: null, courseStatus: 'in_progress', attemptNumber: 1, source: 'manual' },
        { recordId: 'demo_c11', ...of(term), courseCode: '00101220', courseName: 'Xác suất thống kê', credits: 3, score10: null, letterGrade: '', gradePoint: null, courseStatus: 'in_progress', attemptNumber: 1, source: 'manual' },
        { recordId: 'demo_c12', ...of(term), courseCode: '00101225', courseName: 'Kinh tế chính trị Mác – Lênin', credits: 3, score10: null, letterGrade: '', gradePoint: null, courseStatus: 'in_progress', attemptNumber: 1, source: 'manual' },
    ];
    await bulkPut('student_courses', demoCourses, true);

    const demoTt = [
        { timetableId: 'demo_t1', semesterId: term.semesterId, courseCode: '31241022', courseName: 'Cấu trúc dữ liệu và giải thuật', classroom: 'D9-301', weekday: day(2), periods: [1, 2, 3], startPeriod: 1, endPeriod: 3, startTime: '07:00', endTime: '09:40', studyWeeks: weeks(() => true), lecturer: 'TS. Nguyễn Văn A', classType: 'Lý thuyết', color: '#E8F0FF' },
        { timetableId: 'demo_t2', semesterId: term.semesterId, courseCode: '00101220', courseName: 'Xác suất thống kê', classroom: 'D3-101', weekday: day(3), periods: [3, 4, 5], startPeriod: 3, endPeriod: 5, startTime: '08:50', endTime: '11:40', studyWeeks: weeks((w) => w > 1 && w % 4 !== 1), lecturer: 'ThS. Trần Thị B', classType: 'Lý thuyết', color: '#EEE8FF' },
        { timetableId: 'demo_t3', semesterId: term.semesterId, courseCode: '00101216', courseName: 'Tiếng Anh II', classroom: 'D5-404', weekday: day(4), periods: [1, 2, 3], startPeriod: 1, endPeriod: 3, startTime: '07:00', endTime: '09:40', studyWeeks: weeks(() => true), lecturer: 'ThS. Lê Minh C', classType: 'Lý thuyết', color: '#FFE45C' },
        { timetableId: 'demo_t4', semesterId: term.semesterId, courseCode: '31241022', courseName: 'Cấu trúc dữ liệu và giải thuật', classroom: 'TC-207', weekday: day(4), periods: [6, 7, 8], startPeriod: 6, endPeriod: 8, startTime: '13:00', endTime: '15:40', studyWeeks: weeks((w) => w % 2 === week % 2), lecturer: 'TS. Nguyễn Văn A', classType: 'Thực hành', color: '#FDE8EA' },
        { timetableId: 'demo_t5', semesterId: term.semesterId, courseCode: '00101225', courseName: 'Kinh tế chính trị Mác – Lênin', classroom: 'D3-301', weekday: day(5), periods: [1, 2], startPeriod: 1, endPeriod: 2, startTime: '07:00', endTime: '08:45', studyWeeks: weeks((w) => w <= Math.max(12, week)), lecturer: 'TS. Phạm Quốc D', classType: 'Lý thuyết', color: '#FEF5DC' },
        { timetableId: 'demo_t6', semesterId: term.semesterId, courseCode: '00201264', courseName: 'Giáo dục quốc phòng – an ninh', classroom: 'Sân B', weekday: day(7), periods: [1, 2, 3, 4], startPeriod: 1, endPeriod: 4, startTime: '07:00', endTime: '10:45', studyWeeks: weeks((w) => w >= 8 && w <= 11), lecturer: 'Bộ môn GDQP', classType: 'Thực hành', color: '#DCF4EE' },
    ];
    await bulkPut('timetables', demoTt, true);

    const addDays = (n) => {
        const d = new Date();
        d.setDate(d.getDate() + n);
        return localIso(d);
    };
    await bulkPut('examinations', [
        { examId: 'demo_e1', semesterId: term.semesterId, courseCode: '00101220', courseName: 'Xác suất thống kê', examDate: addDays(2), startTime: '07:30', endTime: '09:00', classroom: 'D5-104', sbd: '128', examMethod: 'Trắc nghiệm', examType: 'Giữa kỳ', notes: 'Mang máy tính bỏ túi', status: 'upcoming', reminderLeads: ['7d', '3d', '1d', '3h', '30m'] },
        { examId: 'demo_e2', semesterId: term.semesterId, courseCode: '31241022', courseName: 'Cấu trúc dữ liệu và giải thuật', examDate: addDays(6), startTime: '13:30', endTime: '15:00', classroom: 'TC-207', sbd: '045', examMethod: 'Thực hành máy', examType: 'Cuối kỳ', notes: 'Ôn cây nhị phân & đồ thị', status: 'upcoming', reminderLeads: ['7d', '3d', '1d', '3h', '30m'] },
        { examId: 'demo_e3', semesterId: term.semesterId, courseCode: '00101216', courseName: 'Tiếng Anh II', examDate: addDays(14), startTime: '08:00', endTime: '09:30', classroom: 'D5-404', sbd: '076', examMethod: 'Tự luận + Nghe', examType: 'Cuối kỳ', notes: '', status: 'upcoming', reminderLeads: ['7d', '3d', '1d'] },
    ], true);

    await bulkPut('reminders', [
        { reminderId: 'demo_r1', title: 'Tiểu luận nhóm', description: 'Hoàn thiện slide báo cáo chương 3', subject: 'Kinh tế chính trị Mác – Lênin', category: 'group_project', dueDate: `${addDays(2)}T23:59`, priority: 'high', isCompleted: false, notificationSettings: { leads: ['1d', '3h'] } },
        { reminderId: 'demo_r2', title: 'Nộp bài tập thực hành Lab 4', description: 'Upload file .zip lên LMS', subject: 'Cấu trúc dữ liệu và giải thuật', category: 'assignment', dueDate: `${addDays(5)}T20:00`, priority: 'medium', isCompleted: false, notificationSettings: { leads: ['1d'] } },
        { reminderId: 'demo_r3', title: 'Đóng học phí học kỳ này', description: 'Kiểm tra biên lai trên cổng sinh viên', subject: '', category: 'tuition', dueDate: `${addDays(10)}T17:00`, priority: 'high', isCompleted: false, notificationSettings: { leads: ['3d', '1d'] } },
    ], true);

    const cs = { courseKey: '31241022', courseName: 'Cấu trúc dữ liệu và giải thuật' };
    await bulkPut('course_notes', [
        { noteId: 'demo_n1', ...cs, kind: 'note', date: addDays(-7), text: 'Cây nhị phân tìm kiếm: thêm, xóa, duyệt giữa.\nBài về nhà: cài đặt xóa nút có hai con.', photo: '' },
        { noteId: 'demo_n2', ...cs, kind: 'note', date: addDays(-1), text: 'Hỏi lại thầy: khi nào cần cân bằng cây?', photo: '' },
        { noteId: 'demo_n3', ...cs, kind: 'link', text: 'Đề cương môn học', url: 'https://ued.udn.vn/' },
    ], true);
    await bulkPut('flashcards', [
        { cardId: 'demo_f1', ...cs, front: 'Độ phức tạp tìm kiếm nhị phân?', back: 'O(log n), mảng phải được sắp xếp', mastered: false, reviewCount: 0 },
        { cardId: 'demo_f2', ...cs, front: 'Duyệt giữa cây tìm kiếm cho kết quả gì?', back: 'Dãy khóa tăng dần', mastered: false, reviewCount: 0 },
        { cardId: 'demo_f3', ...cs, front: 'Ngăn xếp lấy phần tử theo thứ tự nào?', back: 'Vào sau ra trước', mastered: false, reviewCount: 0 },
    ], true);
    await bulkPut('practice_logs', [
        { logId: 'demo_p1', kind: 'observe', date: addDays(-9), title: 'Tin học 10: Kiểu dữ liệu danh sách', cls: '10A3', periods: 2, teacher: 'Cô Hạnh', good: 'Cô vào bài bằng ví dụ điểm danh lớp, học sinh hiểu ngay vì sao cần danh sách.', fix: '' },
        { logId: 'demo_p2', kind: 'rehearse', date: addDays(-4), title: 'Tập giảng câu lệnh rẽ nhánh', cls: '', periods: 1, teacher: '', good: 'Dùng sơ đồ khối giúp nói gọn hơn.', fix: 'Nói nhanh ở phần đầu, bảng viết còn nhỏ.' },
        { logId: 'demo_p3', kind: 'teach', date: addDays(-1), title: 'Tin học 10: Câu lệnh rẽ nhánh', cls: '10A3', periods: 1, teacher: 'Cô Hạnh', good: 'Học sinh làm được bài tập cuối giờ.', fix: 'Chừa thêm 5 phút để củng cố.' },
    ], true);
    await bulkPut('lesson_plans', [{
        planId: 'demo_l1', level: 'thpt', title: 'Câu lệnh rẽ nhánh', subject: 'Tin học 10', cls: '10A3', periods: 1, date: addDays(2), after: '',
        knowledge: 'Nêu được hai dạng câu lệnh rẽ nhánh if và if else.', skill: 'Viết được chương trình có một phép rẽ nhánh.', virtue: 'Chăm chỉ, cẩn thận khi viết mã.', tools: 'Máy chiếu, phòng máy, phiếu học tập số 1.',
        acts: [
            { name: 'Mở đầu', min: 5, goal: 'Thấy được khi nào cần rẽ nhánh.', content: 'Nếu trời mưa thì em làm gì?', product: 'Câu trả lời của học sinh.', steps: 'Giao nhiệm vụ: nêu tình huống.\nThực hiện: học sinh trả lời.\nKết luận: giới thiệu bài.' },
            { name: 'Hình thành kiến thức mới', min: 20, goal: 'Hiểu cú pháp if và if else.', content: 'Đọc ví dụ kiểm tra số chẵn, lẻ và vẽ sơ đồ khối.', product: 'Sơ đồ khối trên phiếu học tập.', steps: 'Chia nhóm 4 người, làm trong 8 phút.\nHai nhóm trình bày.\nGiáo viên chốt cú pháp.' },
            { name: 'Luyện tập', min: 12, goal: 'Viết được câu lệnh rẽ nhánh.', content: 'Bài 1: tìm số lớn hơn trong hai số.', product: 'Chương trình chạy đúng.', steps: 'Làm trên máy theo cặp, giáo viên quan sát và hỗ trợ.' },
            { name: 'Vận dụng', min: 8, goal: 'Dùng rẽ nhánh cho việc thật.', content: 'Tính tiền điện theo bậc.', product: 'Bài làm nộp tiết sau.', steps: 'Giao bài về nhà, gợi ý cách chia bậc.' },
        ],
    }], true);
    // Khoản chi mẫu chỉ rơi vào tháng này để số còn lại luôn hợp lý.
    const spend = [['food', 35000, 'Cơm trưa'], ['move', 50000, 'Đổ xăng'], ['study', 42000, 'In tài liệu'], ['food', 28000, 'Bún bò'], ['fun', 75000, 'Xem phim'], ['rent', 1300000, 'Tiền trọ']];
    await bulkPut('expenses', spend.map(([cat, amount, note], i) => ({ expenseId: `demo_m${i}`, date: addDays(-Math.min(i, now.getDate() - 1)), amount, kind: 'out', cat, note })), true);

    await bulkPut('quizzes', [{
        quizId: 'demo_q1', title: 'Ôn cây nhị phân, sắp xếp', course: cs.courseName, last: { b: 0, c: 1 }, qs: [
            { id: 'a', q: 'Duyệt giữa cây nhị phân tìm kiếm cho kết quả gì?', o: ['Dãy khóa tăng dần', 'Dãy khóa giảm dần', 'Các nút lá', 'Thứ tự thêm vào'], a: 0, why: 'Con trái nhỏ hơn gốc, con phải lớn hơn gốc.' },
            { id: 'b', q: 'Độ phức tạp trung bình của sắp xếp nhanh là bao nhiêu?', o: ['O(n)', 'O(n log n)', 'O(n²)', 'O(log n)'], a: 1, why: 'Mỗi lần chia dãy thành hai phần, có khoảng log n tầng.' },
            { id: 'c', q: 'Ngăn xếp lấy phần tử theo thứ tự nào?', o: ['Vào trước ra trước', 'Vào sau ra trước', 'Ngẫu nhiên'], a: 1, why: '' },
            { id: 'd', q: 'Tìm kiếm nhị phân cần điều kiện gì?', o: ['Dãy đã sắp xếp', 'Dãy có số phần tử chẵn', 'Dãy không trùng nhau'], a: 0, why: '' },
        ],
    }], true);
    await bulkPut('quiz_runs', [{ runId: 'demo_u1', quizId: 'demo_q1', at: `${addDays(-2)}T13:00:00.000Z`, date: addDays(-2), total: 2, right: 1, score: 5, secs: 95, mode: 'learn' }], true);
    const th = { thesisId: 'demo_t1', title: 'Dạy học chủ đề mạng máy tính qua dự án ở lớp 10' };
    await bulkPut('theses', [{ ...th, kind: 'kltn', advisor: 'ThS. Nguyễn Văn An', start: addDays(-30), due: addDays(90), style: 'apa', parts: [{ n: 'Mở đầu', state: 2 }, { n: 'Chương 1. Cơ sở lý luận', state: 1 }, { n: 'Chương 2. Nội dung, phương pháp', state: 0 }, { n: 'Chương 3. Kết quả', state: 0 }, { n: 'Kết luận, kiến nghị', state: 0 }], meets: [{ id: 'demo_mt1', date: addDays(-6), note: 'Thu hẹp phạm vi còn một chủ đề. Thêm bảng so sánh hai cách dạy ở chương 1.' }] }], true);
    await bulkPut('reminders', [['Chốt đề tài với thầy cô', -20, true], ['Nộp đề cương', -8, true], ['Viết xong cơ sở lý luận', 15, false], ['Khảo sát ở trường thực tập', 42, false], ['Nộp bản chính', 90, false]].map(([title, n, isCompleted], i) => ({ reminderId: `demo_th${i}`, thesisId: th.thesisId, title, description: '', subject: th.title, category: 'assignment', dueDate: `${addDays(n)}T23:59`, priority: 'medium', isCompleted, notificationSettings: { leads: ['3d', '1d'] } })), true);
    await bulkPut('sources', [
        { sourceId: 'demo_s1', thesisId: th.thesisId, order: 1, type: 'book', authors: 'Trần Thị Bình\nLê Văn Cường', year: '2021', title: 'Dạy học theo dự án ở trường phổ thông', publisher: 'Nhà xuất bản Mẫu', city: 'Đà Nẵng' },
        { sourceId: 'demo_s2', thesisId: th.thesisId, order: 2, type: 'article', authors: 'John Smith', year: '2022', title: 'Project work in computer science classes', inside: 'Sample Journal of Education', volume: '12', issue: '3', pages: '45-60' },
    ], true);
    await bulkPut('jobs', [
        { jobId: 'demo_j1', org: 'Trường THPT Mẫu', role: 'Giáo viên Tin học', place: 'Đà Nẵng', state: 'prep', due: addDays(12), meetAt: '', link: '', note: 'Nộp trực tiếp tại văn thư.', papers: [{ t: 'Phiếu đăng ký dự tuyển', done: true }, { t: 'Bảng điểm', done: false }, { t: 'Giấy tốt nghiệp tạm thời', done: false }] },
        { jobId: 'demo_j2', org: 'Trung tâm Tin học Mẫu', role: 'Trợ giảng', place: 'Liên Chiểu', state: 'sent', due: addDays(-3), meetAt: '', link: '', note: '', papers: [] },
    ], true);
    await bulkPut('habits', [{ habitId: 'demo_h1', name: 'Học từ vựng 15 phút', days: [], at: '20:30', start: addDays(-12), stopped: '' }, { habitId: 'demo_h2', name: 'Tập thể dục', days: [1, 3, 5], at: '', start: addDays(-12), stopped: '' }], true);
    await bulkPut('habit_ticks', [-12, -11, -10, -8, -7, -6, -5, -4, -3, -2, -1].map((n) => ({ tickId: `demo_h1_${addDays(n)}`, habitId: 'demo_h1', date: addDays(n) })), true);

    emitChange('*', 'loadDemo');
}

/** Chỉ xóa những gì loadDemoData đã thêm. Dữ liệu sinh viên tự nhập trong lúc xem thử vẫn còn. */
export async function clearDemoData() {
    const settings = await getSettings();
    const before = settings.demo;
    for (const [store, key] of [['student_courses', 'recordId'], ['timetables', 'timetableId'], ['examinations', 'examId'], ['reminders', 'reminderId'], ['course_notes', 'noteId'], ['practice_logs', 'logId'], ['expenses', 'expenseId'], ['flashcards', 'cardId'], ['lesson_plans', 'planId'], ['quizzes', 'quizId'], ['quiz_runs', 'runId'], ['theses', 'thesisId'], ['sources', 'sourceId'], ['jobs', 'jobId'], ['habits', 'habitId'], ['habit_ticks', 'tickId']]) {
        for (const row of await getAll(store)) if (/^demo_/.test(row[key])) await deleteItem(store, row[key], true);
    }
    if (before) {
        const profile = await getProfile();
        if (profile.studentId === '312400123') await putItem('student_profile', before.profile, true);
        const used = new Set((await Promise.all(['student_courses', 'timetables', 'examinations'].map((s) => getAll(s)))).flat().map((r) => r.semesterId));
        const extra = (await getAll('semesters')).filter((s) => !before.semesters.includes(s.semesterId) && !used.has(s.semesterId));
        for (const s of extra) await deleteItem('semesters', s.semesterId, true);
        const kept = new Set((await getAll('semesters')).map((s) => s.academicYearId));
        for (const y of await getAll('academic_years')) if (!before.years.includes(y.academicYearId) && !kept.has(y.academicYearId)) await deleteItem('academic_years', y.academicYearId, true);
        if (before.semesterId) await setCurrentSemester(before.semesterId);
        const { demo, ...rest } = await getSettings();
        await putItem('app_settings', rest, true);
    }
    emitChange('*', 'clearDemo');
}
