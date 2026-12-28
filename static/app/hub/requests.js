/** Yêu cầu sinh viên đã gửi (câu hỏi, hồ sơ xin xác nhận): ghép bản trên máy với bản của tài khoản trên máy chủ. */
import { getAll, putItem } from '../db.js';
import { hubApi } from './data.js';
import { getSession } from './session.js';

const PLACE = { ticket: 'tickets', cv: 'cv' };

/** Phần chỉ có trên máy chủ không ghi xuống máy, để máy dùng chung không giữ lại sau khi đăng xuất. */
export async function loadRequests(kind) {
    const local = (await getAll('hub_requests')).filter((r) => r.kind === kind);
    const rows = new Map(local.map((r) => [r.id, r]));
    const mine = await loadMine();
    for (const doc of mine?.[PLACE[kind]] || []) {
        const old = rows.get(doc.id);
        const next = { ...(old || { requestId: `${kind}:${doc.id}`, kind, id: doc.id, createdAt: doc.createdAt, remoteOnly: true }), ...fields(kind, doc) };
        rows.set(doc.id, next);
        if (old && JSON.stringify(old.result) !== JSON.stringify(next.result)) await putItem('hub_requests', next, true);
    }
    return [...rows.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const fields = (kind, doc) => (kind === 'cv' ? { count: doc.items.length, result: doc } : { question: doc.question, answer: doc.answer, result: doc });

/** Mất mạng hoặc chưa đăng nhập thì trả null, trang vẫn mở bằng dữ liệu trên máy. */
export async function loadMine() {
    if (getSession()?.account.role !== 'student') return null;
    return Promise.race([hubApi('mine').catch(() => null), new Promise((ok) => { setTimeout(ok, 4000, null); })]);
}

/** Hỏi lại máy chủ một yêu cầu. Trả bản mới nhất. */
export async function refresh(req) {
    const doc = await hubApi(`${PLACE[req.kind]}/${req.id}`, { key: req.ownerKey });
    return keep(req, doc);
}

export async function keep(req, doc) {
    const next = { ...req, ...fields(req.kind, doc) };
    if (!req.remoteOnly) await putItem('hub_requests', next, true);
    return next;
}
