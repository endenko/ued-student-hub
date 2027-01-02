/** Dữ liệu bài tập nhóm: đóng gói vào liên kết, đọc lại an toàn và ghép hai bản. Không đụng tới máy hay giao diện. */
const MAX = { members: 15, tasks: 60 };
const text = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const day = (v) => (/^\d{4}-\d\d-\d\d$/.test(v || '') ? v : '');
const stamp = (v) => (Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), Date.now() + 86400000) : 1);
const safeId = (v) => (/^[\w-]{4,40}$/.test(v || '') ? v : '');

/** Chỉ giữ đúng các trường cần, vì liên kết có thể do bất kỳ ai tạo. Trả null khi hỏng. */
export function cleanTeam(raw) {
    const teamId = safeId(raw?.teamId);
    const name = text(raw?.name, 80);
    if (!teamId || !name) return null;
    const members = [...new Set((Array.isArray(raw.members) ? raw.members : []).map((m) => text(m, 40)).filter(Boolean))].slice(0, MAX.members);
    const seen = new Set();
    const tasks = (Array.isArray(raw.tasks) ? raw.tasks : []).slice(0, MAX.tasks * 2).map((t) => ({
        id: safeId(t?.id), t: text(t?.t, 120), who: text(t?.who, 40), due: day(t?.due), done: t?.done === true || t?.done === 1, gone: t?.gone === true || t?.gone === 1, at: stamp(t?.at),
    })).filter((t) => t.id && (t.t || t.gone) && !seen.has(t.id) && seen.add(t.id));
    return { teamId, name, course: text(raw.course, 80), due: day(raw.due), at: stamp(raw.at), members, tasks };
}

/** Ghép bản nhận được vào bản đang có: mỗi việc lấy lần sửa mới hơn, việc đã xóa không sống lại. */
export function mergeTeam(mine, theirs) {
    if (!mine) return { team: theirs, changed: theirs.tasks.filter((t) => !t.gone).length };
    const map = new Map(mine.tasks.map((t) => [t.id, t]));
    let changed = 0;
    for (const t of theirs.tasks) {
        const old = map.get(t.id);
        if (old && old.at >= t.at) continue;
        if (!old || ['t', 'who', 'due', 'done', 'gone'].some((k) => old[k] !== t[k])) changed += 1;
        map.set(t.id, t);
    }
    const head = theirs.at > mine.at ? theirs : mine;
    return { team: { ...mine, name: head.name, course: head.course, due: head.due, at: head.at, members: [...new Set([...mine.members, ...theirs.members])].slice(0, MAX.members), tasks: [...map.values()].slice(0, MAX.tasks * 2) }, changed };
}

const b64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Đọc tối đa 200 KB sau khi giải nén, để liên kết độc không làm đầy bộ nhớ. */
async function pipe(bytes, stream, limit = Infinity) {
    const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
    const parts = [];
    let size = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > limit) { reader.cancel(); throw Error('Liên kết quá lớn.'); }
        parts.push(value);
    }
    const out = new Uint8Array(size);
    parts.reduce((at, p) => { out.set(p, at); return at + p.length; }, 0);
    return out;
}

/** Đóng gói dữ liệu bất kỳ vào liên kết, dùng chung cho nhóm và bộ đề. */
export const packJson = async (v) => b64(await pipe(new TextEncoder().encode(JSON.stringify(v)), new CompressionStream('deflate')));
export const unpackJson = async (code, most = 20000) => JSON.parse(new TextDecoder().decode(await pipe(unb64(String(code).slice(0, most)), new DecompressionStream('deflate'), 200000)));

export async function packTeam(team) {
    const t = cleanTeam(team);
    const list = [2, t.teamId, t.name, t.course, t.due, t.at, t.members, t.tasks.map((x) => [x.id, x.t, t.members.indexOf(x.who), x.due, (x.done ? 1 : 0) + (x.gone ? 2 : 0), x.at])];
    return packJson(list);
}

export async function unpackTeam(code) {
    try {
        const raw = await unpackJson(code);
        if (raw[0] !== 2) return null;
        const [, teamId, name, course, due, at, members, tasks] = raw;
        return cleanTeam({ teamId, name, course, due, at, members, tasks: tasks.map(([id, t, who, d, flags, when]) => ({ id, t, who: members[who] || '', due: d, done: Boolean(flags & 1), gone: Boolean(flags & 2), at: when })) });
    } catch { return null; }
}

export const liveTasks = (team) => team.tasks.filter((t) => !t.gone).sort((a, b) => Number(a.done) - Number(b.done) || (a.due || '9').localeCompare(b.due || '9'));

/** Tin nhắn dán vào nhóm chat: ai làm gì, hạn nào, cái gì đã xong. */
export function teamText(team, dateText) {
    const tasks = liveTasks(team);
    const lines = [...team.members, ''].map((m) => [m, tasks.filter((t) => t.who === m || (!m && !team.members.includes(t.who)))]).filter(([, l]) => l.length)
        .flatMap(([m, l]) => [`${m || 'Chưa ai nhận'}:`, ...l.map((t) => `${t.done ? '✓' : '-'} ${t.t}${t.due && !t.done ? ` (hạn ${dateText(t.due)})` : ''}`)]);
    return [`${team.name}${team.due ? `, nộp ${dateText(team.due)}` : ''}`, `Đã xong ${tasks.filter((t) => t.done).length}/${tasks.length} việc`, '', ...lines].join('\n');
}
