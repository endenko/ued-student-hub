/**
 * UED Calculate Backup, Restore, ICS & Excel Export Utilities
 * Preserves exact studyWeeks in RFC 5545 .ics export and works offline client-side.
 */
import { currentWeekNumber } from './calc-engine.js';
import { allMeetings, changeNote, fromIso, localIso } from './hub/agenda.js';
import { exportAllData, getSettings, importAllData, getAll, putItem } from './db.js';

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportJsonBackup() {
    const dump = await exportAllData();
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json;charset=utf-8' });
    const stamp = localIso();
    downloadBlob(blob, `ued-calculate-backup-${stamp}.json`);
    await putItem('app_settings', { ...await getSettings(), lastBackupAt: Date.now() }, true);
    return dump;
}

export async function importJsonBackup(file, mode = 'replace') {
    const text = await file.text();
    let data;
    try {
        data = JSON.parse(text);
    } catch (_e) {
        throw new Error('Tệp này không phải bản sao lưu của ứng dụng.');
    }
    // Create local safety snapshot in sessionStorage before destructive replace
    try {
        const snap = await exportAllData();
        sessionStorage.setItem('uedcalc_last_snapshot', JSON.stringify(snap));
    } catch (_e) {
        // Máy hết chỗ: bỏ bản chụp cũ, để nút hoàn tác không đưa về dữ liệu của lần trước.
        sessionStorage.removeItem('uedcalc_last_snapshot');
    }
    await importAllData(data, mode);
    return data;
}

export async function restoreLastSnapshot() {
    const raw = sessionStorage.getItem('uedcalc_last_snapshot');
    if (!raw) throw new Error('Không tìm thấy bản sao lưu tạm gần nhất trong phiên này.');
    await importAllData(JSON.parse(raw), 'replace');
}

function icsEscape(val) {
    return String(val || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function pad2(n) { return String(n).padStart(2, '0'); }

function icsStamp(date) {
    return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}T${pad2(date.getHours())}${pad2(date.getMinutes())}00`;
}

export function buildIcsText({ classes = [], exams = [], reminders = [], weekStartDate = '2026-08-17', totalWeeks = 16, daysOff = [] }) {
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//UEDCalculate//UED Student Companion//VI',
        'CALSCALE:GREGORIAN',
        'X-WR-CALNAME:UED Calculate',
    ];
    for (const cl of classes) {
        if (!cl.startTime) continue;
        // Từng buổi thật: đã bỏ ngày nghỉ và thêm buổi học bù.
        const sem = { semesterId: cl.semesterId, weekStartDate, totalWeeks, daysOff };
        for (const meet of allMeetings([cl], sem)) {
            const [sh, sm] = String(meet.startTime).split(':').map(Number);
            const [eh, em] = String(meet.endTime || meet.startTime).split(':').map(Number);
            const start = fromIso(meet.date);
            start.setHours(sh, sm || 0, 0, 0);
            const end = new Date(start);
            end.setHours(eh, em || 0, 0, 0);
            if (end <= start) end.setTime(start.getTime() + 50 * 60000);
            lines.push(
                'BEGIN:VEVENT',
                `UID:${icsEscape(cl.timetableId)}-w${currentWeekNumber(weekStartDate, fromIso(meet.change?.date || meet.date))}@uedcalculate`,
                `SUMMARY:${icsEscape(cl.courseName)}`,
                `LOCATION:${icsEscape(meet.classroom || '')}`,
                `DESCRIPTION:${icsEscape([cl.courseCode, cl.lecturer, cl.classType, changeNote(meet), cl.notes].filter(Boolean).join(' · '))}`,
                `DTSTART:${icsStamp(start)}`,
                `DTEND:${icsStamp(end)}`,
                'BEGIN:VALARM',
                'TRIGGER:-PT15M',
                'ACTION:DISPLAY',
                'DESCRIPTION:Sắp đến giờ học',
                'END:VALARM',
                'END:VEVENT'
            );
        }
    }
    for (const ex of exams) {
        if (!ex.examDate) continue;
        const [hh, mm] = String(ex.startTime || '07:30').split(':').map(Number);
        const start = new Date(`${ex.examDate}T00:00:00`);
        start.setHours(hh, mm || 0, 0, 0);
        const [eh, em] = String(ex.endTime || '').split(':').map(Number);
        const until = new Date(start);
        until.setHours(eh, em || 0, 0, 0);
        const end = until > start ? until : new Date(start.getTime() + 90 * 60000);
        lines.push(
            'BEGIN:VEVENT',
            `UID:${icsEscape(ex.examId)}@uedcalculate`,
            `SUMMARY:Thi ${icsEscape(ex.courseName)}`,
            `LOCATION:${icsEscape(ex.classroom || '')}`,
            `DESCRIPTION:${icsEscape([ex.examType, ex.examMethod, ex.sbd ? `SBD: ${ex.sbd}` : '', ex.notes].filter(Boolean).join(' · '))}`,
            `DTSTART:${icsStamp(start)}`,
            `DTEND:${icsStamp(end)}`,
            'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:Ngày mai thi', 'END:VALARM',
            'BEGIN:VALARM', 'TRIGGER:-PT3H', 'ACTION:DISPLAY', 'DESCRIPTION:Còn 3 giờ nữa thi', 'END:VALARM',
            'END:VEVENT'
        );
    }
    for (const rm of reminders) {
        if (!rm.dueDate || rm.isCompleted) continue;
        const day = rm.dueDate.slice(0, 10);
        const d = new Date(`${day}T${rm.dueDate.slice(11, 16) || '23:30'}:00`);
        if (Number.isNaN(d.getTime())) continue;
        // Buổi ôn, họp nhóm có giờ kết thúc thật; hạn nộp thì chiếm 30 phút trên lịch.
        const until = rm.endTime ? new Date(`${day}T${rm.endTime}:00`) : null;
        const end = until > d ? until : new Date(d.getTime() + 30 * 60000);
        lines.push(
            'BEGIN:VEVENT',
            `UID:${icsEscape(rm.reminderId)}@uedcalculate`,
            `SUMMARY:${icsEscape(rm.title)}`,
            `DESCRIPTION:${icsEscape([rm.subject, rm.description].filter(Boolean).join(' · '))}`,
            `DTSTART:${icsStamp(d)}`,
            `DTEND:${icsStamp(end)}`,
            'END:VEVENT'
        );
    }
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
}

export async function exportIcsCalendar(semesterId = null) {
    const [semesters, classesAll, examsAll, reminders] = await Promise.all([
        getAll('semesters'),
        getAll('timetables'),
        getAll('examinations'),
        getAll('reminders'),
    ]);
    const sem = semesterId ? semesters.find((s) => s.semesterId === semesterId) : (semesters.find((s) => s.isCurrent) || semesters[0]);
    const classes = sem ? classesAll.filter((c) => c.semesterId === sem.semesterId) : classesAll;
    const exams = sem ? examsAll.filter((e) => e.semesterId === sem.semesterId) : examsAll;
    const ics = buildIcsText({
        classes,
        exams,
        reminders,
        weekStartDate: (sem && sem.weekStartDate) || '2026-08-17',
        totalWeeks: Number(sem?.totalWeeks) || 16,
        daysOff: sem?.daysOff || [],
    });
    downloadBlob(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), 'ued-calculate-lich-hoc.ics');
}

export function googleCalendarLink(title, startDate, endDate, location = '', details = '') {
    const fmt = (d) => `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}T${pad2(d.getHours())}${pad2(d.getMinutes())}00`;
    const params = new URLSearchParams({
        action: 'TEMPLATE',
        text: title,
        dates: `${fmt(startDate)}/${fmt(endDate)}`,
        location,
        details,
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export async function exportGradesExcel() {
    const courses = await getAll('student_courses');
    const payload = {
        table1: courses.filter((c) => c.courseStatus !== 'in_progress').map((c) => ({
            ma_hp: c.courseCode,
            ten_mon: c.courseName,
            tin_chi: c.credits,
            diem_10: c.score10,
            diem_he_4: c.letterGrade,
            sim_grade: c.simGrade || '',
            nam_hoc: c.academicYear,
            hoc_ky: c.semesterType,
            lan: c.attemptNumber,
        })),
        table2: courses.filter((c) => c.courseStatus === 'in_progress').map((c) => ({
            ma_hp: c.courseCode,
            ten_mon: c.courseName,
            credits: c.credits,
            bp: c.bp,
            gk: c.gk,
            ck: c.ck,
            score10: c.score10,
            letter: c.letterGrade,
            nam_hoc: c.academicYear,
            hoc_ky: c.semesterType,
        })),
        summary: {},
    };
    try {
        const res = await fetch('/api/export.xlsx', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error('offline');
        const blob = await res.blob();
        downloadBlob(blob, 'bang-diem-ued-calculate.xlsx');
        return 'xlsx';
    } catch (_e) {
        // Offline CSV fallback with UTF-8 BOM for Excel
        const header = ['Mã HP', 'Tên học phần', 'Tín chỉ', 'Điểm 10', 'Điểm chữ', 'Năm học', 'Học kỳ', 'Trạng thái'];
        const rows = courses.map((c) => [c.courseCode, c.courseName, c.credits, c.score10 ?? '', c.letterGrade, c.academicYear, c.semesterType, c.courseStatus]);
        const csv = '\uFEFF' + [header, ...rows].map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'bang-diem-ued-calculate.csv');
        return 'csv';
    }
}
