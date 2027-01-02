/** Luyện đề trắc nghiệm: dán đề, làm thử có giờ, xem lại, làm lại câu sai. Chỉ lưu trên máy. */
import { deleteItem, getAll, getById, getCurrentSemester, putItem, uid } from '../db.js';
import { closeModal, confirmDialog, esc, icon, openModal, renderIcons, toast } from '../ui.js';
import { localIso, vnDate } from './agenda.js';
import { semesterCourses } from './courses.js';
import { shareLink, webOrigin } from './data.js';
import { saveFile, slug } from './doc-out.js';
import { buildRun, cleanQuiz, fromCards, grade, parseQuiz } from './quiz-core.js';
import { packJson, unpackJson } from './team-core.js';

const SAMPLE = `Câu 1: Phương pháp dạy học nào lấy học sinh làm trung tâm?
A. Thuyết trình một chiều
B. Dạy học theo dự án
C. Đọc chép
D. Kiểm tra miệng
Đáp án: B
Giải thích: Học sinh tự tìm hiểu, làm ra sản phẩm.

Câu 2: 10 phút đầu giờ thường dùng để làm gì?
A. Giao bài về nhà
B. Tổng kết
C. Khởi động, ôn bài cũ
Đáp án: C`;
const LETTER = 'ABCDEF';
const LIVE = 'ued-quiz-live'; // lượt đang làm, giữ khi lỡ tải lại trang
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const withIds = (qs, old = []) => qs.map((x) => { const same = old.find((o) => o.q === x.q && o.o.join('|') === x.o.join('|') && o.a === x.a); return { ...x, id: same?.id || uid('q') }; });
const readLive = () => { try { return JSON.parse(sessionStorage.getItem(LIVE)); } catch { return null; } };
const writeLive = (v) => { try { if (v) sessionStorage.setItem(LIVE, JSON.stringify(v)); else sessionStorage.removeItem(LIVE); } catch { /* hết chỗ lưu thì chỉ mất khả năng làm tiếp */ } };
let stop = () => {};

export async function renderQuiz(root, navigate, params = {}) {
    stop();
    if (params.d) return receive(root, navigate, params.d);
    if (params.id) {
        const quiz = await getById('quizzes', params.id);
        if (quiz) {
            const live = readLive();
            return live?.quizId === quiz.quizId ? play(root, navigate, quiz, live) : detail(root, navigate, quiz);
        }
    }
    const [quizzes, runs, cards] = await Promise.all([getAll('quizzes'), getAll('quiz_runs'), getAll('flashcards')]);
    quizzes.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    const week = localIso(new Date(Date.now() - 6 * 86400000));
    const recent = runs.filter((r) => r.date >= week);
    root.innerHTML = `<section class="hero-blue"><div class="hero-meta">${recent.length ? `7 ngày qua làm ${recent.reduce((n, r) => n + r.total, 0)} câu` : 'Trắc nghiệm'}</div><h1 class="hero-title">Luyện đề</h1><p class="small" style="margin:6px 0 12px;opacity:.92;">Dán đề cương có đáp án, app tách câu rồi cho bạn làm thử có bấm giờ.</p>
            <div class="row"><button class="btn btn-yellow" id="qzNew">${icon('plus')} Thêm bộ đề</button><button class="hero-pill-btn" id="qzFile">${icon('upload')} Mở tệp đề</button>${new Set(cards.map((c) => c.back)).size >= 3 ? `<button class="hero-pill-btn" id="qzCards">${icon('layers')} Từ thẻ nhớ</button>` : ''}</div><input type="file" id="qzPick" accept=".json,.txt" hidden></section>
        <div class="grid grid-2" style="gap:12px;">${quizzes.map((q) => {
        const mine = runs.filter((r) => r.quizId === q.quizId).sort((a, b) => String(b.at).localeCompare(String(a.at)));
        const wrong = q.qs.filter((x) => q.last?.[x.id] === 0).length;
        return `<button class="card proc-card" data-open="${esc(q.quizId)}"><strong>${esc(q.title)}</strong><span class="small muted">${[q.course, `${q.qs.length} câu`].filter(Boolean).map(esc).join(', ')}</span><span class="row" style="gap:6px;">${mine.length ? `<span class="badge badge-${mine[0].score >= 8 ? 'green' : mine[0].score >= 5 ? 'orange' : 'red'}">Gần nhất ${String(mine[0].score).replace('.', ',')} điểm</span>` : '<span class="badge badge-muted">Chưa làm</span>'}${wrong ? `<span class="badge badge-red">${wrong} câu sai cần làm lại</span>` : ''}</span></button>`;
    }).join('')}</div>${quizzes.length ? '' : `<div class="card empty-state"><div class="empty-icon">${icon('square-check-big')}</div><h4>Chưa có bộ đề nào</h4><p>Dán câu hỏi của đề cương, hoặc mở bộ đề bạn cùng lớp gửi.</p><button class="btn btn-soft" id="qzTry">${icon('sparkles')} Thử với đề mẫu</button></div>`}`;
    renderIcons(root);
    root.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => navigate('quiz', { id: b.dataset.open }); });
    root.querySelector('#qzNew').onclick = () => editor(navigate);
    root.querySelector('#qzTry')?.addEventListener('click', () => editor(navigate, null, SAMPLE));
    const pick = root.querySelector('#qzPick');
    root.querySelector('#qzFile').onclick = () => pick.click();
    pick.onchange = async () => {
        const file = pick.files[0];
        if (!file) return;
        if (file.size > 2e6) { toast('Tệp lớn quá 2 MB.', 'warning'); return; }
        const text = await file.text();
        let quiz = null;
        try { quiz = cleanQuiz(JSON.parse(text)); } catch { /* tệp chữ */ }
        if (quiz) offer(navigate, quiz); else editor(navigate, null, text, file.name.replace(/\.\w+$/, ''));
        pick.value = '';
    };
    root.querySelector('#qzCards')?.addEventListener('click', () => {
        const names = [...new Set(cards.map((c) => c.courseName || 'Chung'))];
        openModal({
            title: 'Tạo bộ đề từ thẻ nhớ',
            html: `<form id="qcForm" class="stack"><div class="field"><label>Lấy thẻ của</label><select class="select" name="c"><option value="">Tất cả thẻ (${cards.length})</option>${names.map((n) => `<option value="${esc(n)}">${esc(n)} (${cards.filter((c) => (c.courseName || 'Chung') === n).length})</option>`).join('')}</select></div><p class="small muted" style="margin:0;">Mặt sau của thẻ là đáp án đúng, các lựa chọn khác lấy từ thẻ còn lại.</p><button class="btn btn-primary">Tạo bộ đề</button></form>`,
            onMount(m) {
                m.querySelector('#qcForm').onsubmit = async (e) => {
                    e.preventDefault();
                    const c = e.target.c.value;
                    const qs = fromCards(cards.filter((x) => !c || (x.courseName || 'Chung') === c));
                    if (!qs.length) return toast('Cần ít nhất ba thẻ có mặt sau khác nhau.', 'warning');
                    const quizId = uid('qz');
                    await putItem('quizzes', { quizId, title: `Thẻ nhớ ${c || 'tổng hợp'}`, course: c === 'Chung' ? '' : c, qs: withIds(qs), last: {} });
                    closeModal(); navigate('quiz', { id: quizId });
                };
            },
        });
    });
    return undefined;
}

/** Dán đề, thấy ngay app đọc được bao nhiêu câu và câu nào thiếu đáp án. */
async function editor(navigate, quiz = null, seed = '', name = '') {
    const [classes, marks, sem] = await Promise.all([getAll('timetables'), getAll('student_courses'), getCurrentSemester()]);
    const text = quiz ? quiz.qs.map((x, i) => `Câu ${i + 1}: ${x.q}\n${x.o.map((o, j) => `${LETTER[j]}. ${o}`).join('\n')}\nĐáp án: ${LETTER[x.a]}${x.why ? `\nGiải thích: ${x.why}` : ''}`).join('\n\n') : seed;
    openModal({
        title: quiz ? 'Sửa bộ đề' : 'Thêm bộ đề', wide: true,
        html: `<form id="qeForm" class="stack"><div class="form-grid"><div class="field"><label>Tên bộ đề</label><input class="input" name="title" required maxlength="120" value="${esc(quiz?.title || name || (seed === SAMPLE ? 'Đề mẫu' : ''))}" placeholder="Ôn cuối kỳ Giáo dục học"></div>
            <div class="field"><label>Môn</label><input class="input" name="course" maxlength="80" list="qeCourses" autocomplete="off" value="${esc(quiz?.course || '')}"><datalist id="qeCourses">${semesterCourses(classes, marks, sem?.semesterId).map((c) => `<option value="${esc(c.name)}">`).join('')}</datalist></div></div>
            <div class="field"><label>Câu hỏi và đáp án</label><textarea class="textarea qz-paste" name="text" rows="12" placeholder="Câu 1: Nội dung câu hỏi&#10;A. Lựa chọn một&#10;B. Lựa chọn hai&#10;Đáp án: B">${esc(text)}</textarea></div>
            <div id="qeSee" class="small" role="status"></div><details><summary>Cách ghi đáp án</summary><ul class="plain-list small" style="margin-top:8px;"><li>Dòng "Đáp án: B" dưới mỗi câu.</li><li>Dấu * trước lựa chọn đúng, ví dụ "*B. Hà Nội".</li><li>Bảng đáp án ở cuối đề: "1.B 2.C 3.A".</li><li>Thêm dòng "Giải thích: ..." nếu muốn xem lại lý do.</li></ul></details>
            <button class="btn btn-primary">Lưu bộ đề</button></form>`,
        onMount(m) {
            const f = m.querySelector('#qeForm');
            const see = () => {
                const r = parseQuiz(f.text.value);
                m.querySelector('#qeSee').innerHTML = !f.text.value.trim() ? '' : `<p style="margin:0;"><b>Đọc được ${r.questions.length} câu${r.found > r.questions.length ? ` trong ${r.found} câu` : ''}.</b></p>${r.problems.length ? `<ul class="plain-list qz-bad">${r.problems.slice(0, 6).map((p) => `<li>${esc(p)}</li>`).join('')}${r.problems.length > 6 ? `<li>và ${r.problems.length - 6} câu nữa</li>` : ''}</ul>` : ''}`;
                return r;
            };
            let wait;
            f.text.oninput = () => { clearTimeout(wait); wait = setTimeout(see, 250); };
            see();
            f.onsubmit = async (e) => {
                e.preventDefault();
                const r = see();
                const title = f.title.value.trim();
                if (!title) return toast('Đặt tên cho bộ đề.', 'warning');
                if (!r.questions.length) return toast('Chưa đọc được câu nào có đáp án.', 'warning');
                if (r.problems.length && !await confirmDialog('Còn câu chưa đọc được', `Lưu ${r.questions.length} câu đọc được và bỏ ${r.problems.length} câu còn lỗi?`, 'Lưu phần đọc được')) { editor(navigate, quiz, f.text.value, title); return undefined; }
                const qs = withIds(r.questions, quiz?.qs);
                const ids = new Set(qs.map((x) => x.id));
                const row = { ...quiz, quizId: quiz?.quizId || uid('qz'), title, course: f.course.value.trim(), qs, last: Object.fromEntries(Object.entries(quiz?.last || {}).filter(([id]) => ids.has(id))) };
                await putItem('quizzes', row);
                closeModal(); toast(`Đã lưu ${qs.length} câu.`, 'success');
                navigate('quiz', { id: row.quizId });
                return undefined;
            };
        },
    });
}

function offer(navigate, quiz) {
    openModal({
        title: 'Nhận bộ đề', html: `<p><b>${esc(quiz.title)}</b><br><span class="muted">${quiz.qs.length} câu${quiz.course ? `, ${esc(quiz.course)}` : ''}</span></p><p class="small muted">Đáp án do người gửi ghi, bạn nên đối chiếu với giáo trình.</p><button class="btn btn-primary" id="qoSave">${icon('download')} Lưu vào máy</button>`,
        onMount(m) { m.querySelector('#qoSave').onclick = async () => { const quizId = uid('qz'); await putItem('quizzes', { ...quiz, quizId, qs: withIds(quiz.qs), last: {} }); closeModal(); navigate('quiz', { id: quizId }); }; },
    });
}
async function receive(root, navigate, code) {
    history.replaceState(history.state, '', '#quiz');
    let quiz = null;
    try { const [v, title, course, qs] = await unpackJson(code, 60000); if (v === 1) quiz = cleanQuiz({ title, course, qs: qs.map(([q, o, a, why]) => ({ q, o, a, why })) }); } catch { /* liên kết hỏng */ }
    await renderQuiz(root, navigate);
    if (quiz) offer(navigate, quiz); else toast('Liên kết bộ đề bị hỏng hoặc bị cắt mất. Nhờ bạn gửi lại.', 'warning');
}

async function detail(root, navigate, quiz) {
    const runs = (await getAll('quiz_runs')).filter((r) => r.quizId === quiz.quizId).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const last = quiz.last || {};
    const count = (v) => quiz.qs.filter((x) => last[x.id] === v).length;
    const wrong = count(0);
    const fresh = count(undefined);
    const n = quiz.qs.length;
    root.innerHTML = `<button class="btn btn-outline btn-sm" id="qdBack" style="margin-bottom:12px;">${icon('arrow-left')} Các bộ đề</button>
        <section class="hero-blue"><div class="hero-meta">${esc(quiz.course || 'Bộ đề')}</div><h1 class="hero-title">${esc(quiz.title)}</h1><div class="qz-bar" role="img" aria-label="Đúng ${count(1)}, sai ${wrong}, chưa làm ${fresh}"><i class="ok" style="flex:${count(1)}"></i><i class="no" style="flex:${wrong}"></i><i style="flex:${fresh}"></i></div><p class="small" style="margin:8px 0 0;opacity:.95;">${n} câu: ${count(1)} câu đã đúng, ${wrong} câu sai, ${fresh} câu chưa làm.</p></section>
        <form class="card stack" id="qdForm"><div class="form-grid"><div class="field"><label>Lấy câu</label><select class="select" name="pick"><option value="all">Tất cả (${n})</option>${wrong ? `<option value="wrong">Câu lần trước làm sai (${wrong})</option>` : ''}${fresh && fresh < n ? `<option value="new">Câu chưa làm (${fresh})</option>` : ''}</select></div>
            <div class="field"><label>Số câu</label><input class="input tabular" type="number" name="count" min="1" max="${n}" value="${Math.min(n, 40)}"></div>
            <div class="field"><label>Cách làm</label><select class="select" name="mode"><option value="learn">Luyện, xem đáp án ngay</option><option value="exam">Thi thử, nộp bài mới chấm</option></select></div>
            <div class="field" id="qdMin" hidden><label>Thời gian (phút)</label><input class="input tabular" type="number" name="min" min="1" max="300" value="${Math.max(5, Math.ceil(Math.min(n, 40) * 1.2))}"></div></div>
            <label class="row" style="gap:8px;min-height:38px;"><input type="checkbox" name="mix" checked> Trộn câu và trộn lựa chọn</label>
            <div class="row"><button class="btn btn-primary">${icon('play')} Bắt đầu</button>${wrong ? `<button type="button" class="btn btn-soft" id="qdWrong">${icon('rotate-ccw')} Làm lại ${wrong} câu sai</button>` : ''}</div></form>
        ${runs.length ? `<section class="card" style="margin-top:14px;"><div class="card-title"><span>Các lần làm</span></div>${runs.slice(0, 10).map((r) => `<div class="rv-row" style="margin-top:6px;"><strong>${String(r.score).replace('.', ',')} điểm</strong><span class="small">${r.right}/${r.total} câu</span><span class="small muted">${clock(r.secs)}</span><span class="small muted">${esc(vnDate(r.date))}</span></div>`).join('')}</section>` : ''}
        <details class="card" style="margin-top:14px;"><summary>Xem các câu hỏi</summary><ol class="qz-list">${quiz.qs.map((x) => `<li><strong>${esc(x.q)}</strong><br><span class="small">${LETTER[x.a]}. ${esc(x.o[x.a])}</span></li>`).join('')}</ol></details>
        <div class="row" style="margin-top:14px;"><button class="btn btn-outline" id="qdShare">${icon('share-2')} Gửi cho bạn</button><button class="btn btn-outline" id="qdEdit">${icon('pencil')} Sửa</button><button class="btn btn-danger" id="qdDel">${icon('trash-2')} Xóa</button></div>`;
    renderIcons(root);
    const f = root.querySelector('#qdForm');
    f.mode.onchange = () => { root.querySelector('#qdMin').hidden = f.mode.value !== 'exam'; };
    f.pick.onchange = () => { const most = { all: n, wrong, new: fresh }[f.pick.value]; f.count.max = most; f.count.value = Math.min(most, 40); };
    const begin = (opts) => {
        const items = buildRun(quiz, opts);
        if (!items.length) { toast('Không có câu nào để làm.', 'warning'); return; }
        const live = { quizId: quiz.quizId, mode: opts.mode, at: 0, items, began: Date.now(), until: opts.mode === 'exam' ? Date.now() + opts.min * 60000 : 0 };
        writeLive(live);
        play(root, navigate, quiz, live);
        scrollTo(0, 0);
    };
    f.onsubmit = (e) => { e.preventDefault(); begin({ pick: f.pick.value, count: Math.max(1, Number(f.count.value) || n), mix: f.mix.checked, mode: f.mode.value, min: Math.min(300, Math.max(1, Number(f.min.value) || 30)) }); };
    root.querySelector('#qdWrong')?.addEventListener('click', () => begin({ pick: 'wrong', mode: 'learn', mix: true }));
    root.querySelector('#qdBack').onclick = () => navigate('quiz');
    root.querySelector('#qdEdit').onclick = () => editor(navigate, quiz);
    root.querySelector('#qdDel').onclick = async () => {
        if (!await confirmDialog('Xóa bộ đề', `Xóa "${quiz.title}" cùng kết quả các lần làm?`, 'Xóa', true)) return;
        for (const r of runs) await deleteItem('quiz_runs', r.runId, true);
        await deleteItem('quizzes', quiz.quizId);
        navigate('quiz');
    };
    root.querySelector('#qdShare').onclick = async () => {
        const link = `${webOrigin()}/#quiz?d=${await packJson([1, quiz.title, quiz.course || '', quiz.qs.map((x) => [x.q, x.o, x.a, x.why || ''])])}`;
        // Liên kết quá dài bị ứng dụng nhắn tin cắt mất, nên đề lớn thì gửi bằng tệp.
        if (link.length < 6000) { if (await shareLink(link, quiz.title) === 'copied') toast('Đã chép liên kết bộ đề.', 'success'); return; }
        const text = JSON.stringify({ title: quiz.title, course: quiz.course, qs: quiz.qs.map(({ q, o, a, why }) => ({ q, o, a, why })) });
        const file = new File([text], `De-${slug(quiz.title)}.json`, { type: 'application/json' });
        if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: quiz.title }); return; } catch (e) { if (e.name === 'AbortError') return; } }
        saveFile([text], 'application/json', file.name);
        toast('Đề dài nên app tải về thành tệp. Gửi tệp này, bạn của bạn mở bằng nút Mở tệp đề.', 'success', 6000);
    };
}

function play(root, navigate, quiz, live) {
    const byId = new Map(quiz.qs.map((x) => [x.id, x]));
    live.items = live.items.filter((it) => byId.has(it.id));
    if (!live.items.length) { writeLive(null); return detail(root, navigate, quiz); }
    const exam = live.mode === 'exam';
    let timer;
    let ended = false;
    const leave = () => { clearInterval(timer); document.removeEventListener('keydown', keys); stop = () => {}; };
    const finish = async () => {
        if (ended) return;
        ended = true;
        leave(); closeModal(); writeLive(null);
        // Luyện thì chỉ tính câu đã trả lời, thi thử thì câu bỏ trống là sai.
        const items = exam ? live.items : live.items.filter((it) => it.pick >= 0);
        if (!items.length) { detail(root, navigate, quiz); return; }
        const g = grade(quiz, items);
        const secs = Math.max(1, Math.round((Math.min(Date.now(), live.until || Infinity) - live.began) / 1000));
        const now = new Date();
        quiz.last = { ...quiz.last, ...Object.fromEntries(items.map((it) => [it.id, it.pick === byId.get(it.id).a ? 1 : 0])) };
        await putItem('quizzes', quiz, true);
        await putItem('quiz_runs', { runId: uid('qr'), quizId: quiz.quizId, at: now.toISOString(), date: localIso(now), total: g.total, right: g.right, score: g.score, secs, mode: live.mode });
        if (secs >= 60 && secs < 4 * 3600) await putItem('study_sessions', { sessionId: uid('ss'), courseCode: '', courseName: quiz.course || quiz.title, durationMin: Math.round(secs / 60), mode: 'quiz', preset: '', focusScore: 100, distractions: 0, focusLocked: false, note: 'Luyện đề', completedAt: now.toISOString() });
        result(root, navigate, quiz, items, g, secs);
        scrollTo(0, 0);
    };
    const draw = () => {
        const it = live.items[live.at];
        const x = byId.get(it.id);
        const shown = !exam && it.pick >= 0;
        root.innerHTML = `<div class="qz-top"><button class="btn btn-outline btn-sm" id="qpQuit">${icon('x')} Dừng</button><strong class="tabular">Câu ${live.at + 1}/${live.items.length}</strong><span class="tabular qz-clock" id="qpClock"></span></div>
            <div class="progress-track" style="margin-bottom:14px;"><div class="progress-fill" style="width:${(live.items.filter((i) => i.pick >= 0).length / live.items.length) * 100}%"></div></div>
            <section class="card qz-q"><h2 id="qpTitle" tabindex="-1">${esc(x.q)}</h2><div class="stack" role="group" aria-labelledby="qpTitle">${it.order.map((o, i) => `<button class="qz-o ${shown ? (o === x.a ? 'ok' : o === it.pick ? 'no' : '') : o === it.pick ? 'on' : ''}" data-o="${o}" aria-pressed="${o === it.pick}" ${shown ? 'disabled' : ''}><b>${LETTER[i]}</b><span>${esc(x.o[o])}</span>${shown && o === x.a ? icon('check') : shown && o === it.pick ? icon('x') : ''}</button>`).join('')}</div>
            <div role="status">${shown ? `<p class="qz-say ${it.pick === x.a ? 'ok' : 'no'}"><b>${it.pick === x.a ? 'Đúng.' : `Chưa đúng, đáp án là ${LETTER[it.order.indexOf(x.a)]}.`}</b> ${esc(x.why || '')}</p>` : ''}</div></section>
            <div class="row-between" style="margin-top:14px;"><button class="btn btn-outline" id="qpPrev" ${live.at ? '' : 'disabled'}>${icon('chevron-left')} Trước</button>${exam ? `<button class="btn btn-soft" id="qpAll">${icon('layout-grid')} Các câu</button>` : ''}${live.at < live.items.length - 1 ? `<button class="btn btn-primary" id="qpNext">Sau ${icon('chevron-right')}</button>` : `<button class="btn btn-primary" id="qpEnd">${exam ? 'Nộp bài' : 'Xem kết quả'}</button>`}</div>`;
        renderIcons(root);
        tick();
        root.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => choose(Number(b.dataset.o)); });
        root.querySelector('#qpPrev').onclick = () => move(-1);
        root.querySelector('#qpNext')?.addEventListener('click', () => move(1));
        root.querySelector('#qpEnd')?.addEventListener('click', submit);
        root.querySelector('#qpAll')?.addEventListener('click', all);
        root.querySelector('#qpQuit').onclick = quit;
    };
    const choose = (o) => {
        const it = live.items[live.at];
        if (!exam && it.pick >= 0) return;
        it.pick = o; writeLive(live); draw();
        root.querySelector(exam ? `[data-o="${o}"]` : '#qpNext, #qpEnd')?.focus({ preventScroll: true });
    };
    const move = (d) => { const next = live.at + d; if (next < 0 || next >= live.items.length) return; live.at = next; writeLive(live); draw(); scrollTo(0, 0); root.querySelector('#qpTitle').focus({ preventScroll: true }); };
    const submit = async () => {
        const blank = live.items.filter((i) => i.pick < 0).length;
        if (blank && !await confirmDialog(exam ? 'Nộp bài' : 'Xem kết quả', exam ? `Còn ${blank} câu chưa trả lời, tính là sai. Nộp luôn?` : `Còn ${blank} câu chưa làm, app chỉ chấm những câu đã làm. Kết thúc?`, exam ? 'Nộp bài' : 'Kết thúc')) return;
        finish();
    };
    const quit = async () => {
        if (live.items.some((i) => i.pick >= 0) && !await confirmDialog('Dừng làm bài', 'Lượt này sẽ không được chấm và không được lưu.', 'Dừng', true)) return;
        ended = true; leave(); writeLive(null); detail(root, navigate, quiz);
    };
    const all = () => openModal({ title: 'Các câu trong bài', html: `<div class="qz-map">${live.items.map((it, i) => `<button class="${it.pick >= 0 ? 'on' : ''} ${i === live.at ? 'now' : ''}" data-go="${i}" aria-label="Câu ${i + 1}, ${it.pick >= 0 ? 'đã trả lời' : 'chưa trả lời'}">${i + 1}</button>`).join('')}</div><button class="btn btn-primary" id="qaEnd" style="margin-top:14px;">Nộp bài</button>`, onMount(m) { m.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { closeModal(); move(Number(b.dataset.go) - live.at); }; }); m.querySelector('#qaEnd').onclick = () => { closeModal(); submit(); }; } });
    const tick = () => {
        if (!root.isConnected) { leave(); return; }
        const left = live.until ? Math.ceil((live.until - Date.now()) / 1000) : 0;
        if (live.until && left <= 0) { toast('Hết giờ, app đã nộp bài.', 'warning', 5000, { force: true }); finish(); return; }
        const el = root.querySelector('#qpClock');
        if (el) { el.textContent = clock(live.until ? left : (Date.now() - live.began) / 1000); el.classList.toggle('low', Boolean(live.until) && left <= 60); }
    };
    function keys(e) {
        if (!root.isConnected) { leave(); return; }
        if (e.target.closest?.('input,textarea,select,.modal,dialog') || document.querySelector('.modal-backdrop, .modal-overlay') || e.ctrlKey || e.metaKey || e.altKey) return;
        const i = /^[1-6]$/.test(e.key) ? Number(e.key) - 1 : e.key.length === 1 ? LETTER.indexOf(e.key.toUpperCase()) : -1;
        const it = live.items[live.at];
        if (i >= 0 && i < it.order.length) { e.preventDefault(); choose(it.order[i]); } else if (e.key === 'ArrowRight') move(1); else if (e.key === 'ArrowLeft') move(-1);
    }
    document.addEventListener('keydown', keys);
    timer = setInterval(tick, 500);
    stop = leave;
    draw();
    return undefined;
}

function result(root, navigate, quiz, items, g, secs) {
    const byId = new Map(quiz.qs.map((x) => [x.id, x]));
    const bad = items.filter((it) => it.pick !== byId.get(it.id).a);
    root.innerHTML = `<section class="hero-blue" style="text-align:center;"><div class="hero-meta">${esc(quiz.title)}</div><h1 class="hero-title qz-score">${String(g.score).replace('.', ',')}</h1><p style="margin:0;">Đúng ${g.right}/${g.total} câu trong ${clock(secs)}${g.blank ? `, bỏ trống ${g.blank}` : ''}</p></section>
        <div class="row" style="margin-bottom:14px;">${bad.length ? `<button class="btn btn-primary" id="qrWrong">${icon('rotate-ccw')} Làm lại ${bad.length} câu sai</button>` : ''}<button class="btn btn-outline" id="qrBack">Về bộ đề</button></div>
        ${bad.length ? `<section class="card"><div class="card-title"><span>Câu cần xem lại</span></div><ol class="qz-list">${bad.map((it) => { const x = byId.get(it.id); return `<li><strong>${esc(x.q)}</strong><br><span class="small qz-no">${it.pick < 0 ? 'Bạn bỏ trống' : `Bạn chọn: ${esc(x.o[it.pick])}`}</span><br><span class="small qz-ok">Đáp án: ${esc(x.o[x.a])}</span>${x.why ? `<br><span class="small muted">${esc(x.why)}</span>` : ''}</li>`; }).join('')}</ol></section>` : `<div class="card empty-state"><div class="empty-icon">${icon('party-popper')}</div><h4>Đúng hết</h4><p>Vài ngày nữa làm lại một lần để nhớ lâu.</p></div>`}`;
    renderIcons(root);
    root.querySelector('#qrBack').onclick = () => detail(root, navigate, quiz);
    root.querySelector('#qrWrong')?.addEventListener('click', () => {
        const ids = new Set(bad.map((b) => b.id));
        const live = { quizId: quiz.quizId, mode: 'learn', at: 0, items: buildRun({ ...quiz, qs: quiz.qs.filter((x) => ids.has(x.id)) }), began: Date.now(), until: 0 };
        writeLive(live); play(root, navigate, quiz, live); scrollTo(0, 0);
    });
}
