/** Nhận chương trình đào tạo từ hồ sơ và xác định học kỳ kế tiếp. */
const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase()
    .replace(/\(khoa \d{4}\)/, '').replace(/\b(nganh|chuyen nganh)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export const yearOf = (cohort) => { const n = Number(String(cohort || '').replace(/\D/g, '').slice(0, 4)); return !n ? 0 : n < 100 ? 2000 + n : n; };

/** Tên ngành phải trùng cả cụm. Không đoán gần đúng, vì chọn nhầm ngành làm sai toàn bộ kế hoạch. */
export function matchProgram(profile, programs = []) {
    if (profile?.programId && programs.some((p) => p.nganh === profile.programId)) return profile.programId;
    const major = plain(profile?.major);
    if (!major) return '';
    const hits = programs.filter((p) => plain(p.nganh) === major || plain(p.nganh.replace(/\((?!khóa)[^)]*\)/g, '')) === major);
    const newer = hits.find((p) => /\(khóa 2024\)/.test(p.nganh));
    const older = hits.find((p) => !/\(khóa \d{4}\)/.test(p.nganh));
    const pick = !yearOf(profile?.cohort) || yearOf(profile.cohort) >= 2024 ? newer || older : older || newer;
    return pick?.nganh || '';
}

export function nextTerm(sem) {
    const y = Number(String(sem?.academicYear || '').slice(0, 4));
    if (!y) return null;
    const t = String(sem.semesterType) === '1' ? { year: y, type: '2' } : { year: y + 1, type: '1' };
    return { type: t.type, academicYear: `${t.year}-${t.year + 1}` };
}

/** Học kỳ kế tiếp là học kỳ chính thứ mấy của khóa. */
export function termNumber(cohort, term) {
    const start = yearOf(cohort);
    if (!start || !term) return null;
    const n = (Number(term.academicYear.slice(0, 4)) - start) * 2 + Number(term.type);
    return n >= 1 && n <= 14 ? n : null;
}

/** Quy định 1586 (khóa 2021–2024) và Quyết định 1498 (khóa 2025 trở đi). */
export const creditLimits = (cohort) => (yearOf(cohort) >= 2025
    ? { min: 8, max: 20, summer: null, source: 'Quyết định 1498/QĐ-ĐHSP', note: 'Chương trình 11 học kỳ chỉ được đăng ký 7 đến 18 tín chỉ.' }
    : { min: 10, max: 25, summer: 12, source: 'Quyết định 1586/QĐ-ĐHSP', note: '' });

export function loadLevel(credits, isSummer, limits) {
    if (isSummer) return limits.summer != null && credits > limits.summer ? ['over', `Vượt trần hè ${limits.summer} TC`] : ['ideal', ''];
    if (credits > limits.max) return ['over', `Vượt trần ${limits.max} TC`];
    if (credits < limits.min) return ['low', `Dưới mức tối thiểu ${limits.min} TC`];
    return credits >= limits.max - 2 ? ['heavy', 'Sát trần'] : ['ideal', ''];
}
