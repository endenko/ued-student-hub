/** Kiểm các phép tính của kt20: đọc đề, chấm, trích dẫn, đơn thư, thói quen. Chạy: node tests/study_check.mjs */
import assert from 'node:assert/strict';
import { buildRun, cleanQuiz, fromCards, grade, parseQuiz } from '../static/app/hub/quiz-core.js';
import { bibliography, entry, flat, inText, person } from '../static/app/hub/cite-core.js';
import { LETTERS, letterOf, mailOf, missing } from '../static/app/hub/letters-core.js';
import { habitNotices, isOn, stats, ticksOf } from '../static/app/hub/habits-core.js';

// Đọc đề: nhiều cách gõ khác nhau
let r = parseQuiz(`ĐỀ CƯƠNG ÔN TẬP
Câu 1: Thủ đô của Việt Nam là?
A. Huế
B. Hà Nội
C. Đà Nẵng
D. Cần Thơ
Đáp án: B
Giải thích: Từ năm 1976.

Câu 2. 2 + 2 bằng mấy? A. 3 B. 4 C. 5 D. 6
Đáp án đúng là C. Nhầm đấy
3) Chọn số chẵn
a) 1
*b) 2
c) 3
4. Câu dài
xuống dòng?
A) một
hai dòng
B) hai *`);
assert.deepEqual(r.problems, []);
assert.equal(r.questions.length, 4);
assert.deepEqual(r.questions[0], { q: 'Thủ đô của Việt Nam là?', o: ['Huế', 'Hà Nội', 'Đà Nẵng', 'Cần Thơ'], a: 1, why: 'Từ năm 1976.' });
assert.deepEqual([r.questions[1].q, r.questions[1].o, r.questions[1].a], ['2 + 2 bằng mấy?', ['3', '4', '5', '6'], 2]);
assert.deepEqual([r.questions[2].o, r.questions[2].a], [['1', '2', '3'], 1]);
assert.deepEqual([r.questions[3].q, r.questions[3].o, r.questions[3].a], ['Câu dài xuống dòng?', ['một hai dòng', 'hai'], 1]);
r = parseQuiz('1. Hỏi một\nA. x\nB. y\n2. Hỏi hai\nA. x\nB. y\nC. z\nBẢNG ĐÁP ÁN\n1.B 2.C');
assert.deepEqual(r.questions.map((x) => x.a), [1, 2]);
r = parseQuiz('1. Hỏi một\nA. x\nB. y\n2. Hỏi hai\nA. x\nĐáp án: 1A, 2B');
assert.equal(r.questions.length, 1); assert.match(r.problems[0], /Câu 2: cần ít nhất hai/);
r = parseQuiz('Câu 1: Vitamin C. có nhiều ở đâu?\nA. Cam\nB. Gạo\nĐáp án: A\nCâu 2: Chưa có đáp án?\nA. a\nB. b');
assert.equal(r.questions[0].q, 'Vitamin C. có nhiều ở đâu?'); assert.match(r.problems[0], /Câu 2: chưa có đáp án/);
// Trong câu hỏi có các ý đánh số
r = parseQuiz('Câu 1: Xét các ý sau:\n1. Ý một\n2. Ý hai\nSố ý đúng là\nA. 0\nB. 2\nĐáp án: B\nCâu 2: Tiếp\nA. 1\nB. 2\nĐáp án: A');
assert.equal(r.questions.length, 2, JSON.stringify(r)); assert.match(r.questions[0].q, /Ý một .*Ý hai/);
// Không đánh số
r = parseQuiz('Nước sôi ở bao nhiêu độ?\nA. 90\nB. 100\nĐáp án: B\nĐá tan ở bao nhiêu độ?\nA. 0\nB. 10\nĐáp án: A');
assert.equal(r.questions.length, 2, JSON.stringify(r));
for (const bad of ['', '   ', 'abc', 'A. B. C. D.', 'Đáp án: B', '1.B 2.C', null]) assert.equal(parseQuiz(bad).questions.length, 0);

// Liên kết bậy
assert.equal(cleanQuiz(null), null); assert.equal(cleanQuiz({ title: 'x', qs: [{ q: 'a', o: ['1', '2'], a: 5 }] }), null);
assert.equal(cleanQuiz({ title: 'x', qs: [{ q: 'a', o: ['1', '2'], a: 1 }, 5, null] }).qs.length, 1);

const quiz = { qs: Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, q: `Q${i}`, o: ['a', 'b', 'c', 'Cả A và B'], a: i % 4 })), last: { q0: 0, q1: 1, q2: 0 } };
assert.deepEqual(buildRun(quiz, { pick: 'wrong' }).map((x) => x.id).sort(), ['q0', 'q2']);
assert.equal(buildRun(quiz, { pick: 'new' }).length, 7); assert.equal(buildRun(quiz, { count: 4 }).length, 4);
assert.deepEqual(buildRun(quiz)[0].order, [0, 1, 2, 3], 'có lựa chọn "Cả A và B" thì giữ thứ tự');
const items = buildRun(quiz, { mix: false }).map((it, i) => ({ ...it, pick: i < 7 ? i % 4 : i === 7 ? 0 : -1 }));
assert.deepEqual(grade(quiz, items), { right: 7, total: 10, blank: 2, score: 7 });
const made = fromCards([1, 2, 3, 4, 5].map((n) => ({ front: `mặt ${n}`, back: `nghĩa ${n}` })));
assert.equal(made.length, 5); made.forEach((x, i) => { assert.equal(x.o[x.a], `nghĩa ${i + 1}`); assert.equal(new Set(x.o).size, 4); });
assert.equal(fromCards([{ front: 'a', back: 'b' }]).length, 0);

// Trích dẫn: các ví dụ trong Phụ lục III
const apa = (s) => flat(entry(s));
assert.equal(apa({ type: 'book', authors: 'Lê Văn Mỹ', year: '2007', title: 'Ngoại giao Cộng hòa Nhân dân Trung Hoa', city: 'Hà Nội', publisher: 'Nxb Khoa học Xã hội' }), 'Mỹ, L. V. (2007). Ngoại giao Cộng hòa Nhân dân Trung Hoa. Hà Nội: Nxb Khoa học Xã hội.');
assert.equal(apa({ type: 'article', authors: 'Nguyễn Thị Lan Hương\nTrần Thanh Quân', year: '2017', title: 'Nhận thức của du khách', inside: 'Tạp chí Khoa học Đại học Huế', volume: '126', issue: '5D', pages: 'tr. 79 – 94', doi: '10.26459/x' }), 'Hương, N. T. L., & Quân, T. T. (2017). Nhận thức của du khách. Tạp chí Khoa học Đại học Huế, 126(5D), 79-94. DOI: 10.26459/x');
assert.match(entry({ type: 'article', authors: 'Lê An', year: '2017', title: 'T', inside: 'Tạp chí A', volume: '12', issue: '3' }), /<i>Tạp chí A, 12<\/i>\(3\)\.$/);
assert.equal(apa({ type: 'thesis', authors: 'Nguyễn Cao Trí', year: '2011', title: 'Nâng cao năng lực', degree: 'Luận án Tiến sĩ', publisher: 'Trường Đại học Kinh tế' }), 'Trí, N. C. (2011). Nâng cao năng lực (Luận án Tiến sĩ, Trường Đại học Kinh tế).');
assert.equal(apa({ type: 'web', authors: '', year: '2015', title: 'Nuôi tôm', url: 'http://a.vn/b', seen: '2016-07-21' }), 'Nuôi tôm (2015). Truy cập 21/7/2016, từ http://a.vn/b');
assert.equal(apa({ type: 'chapter', authors: 'Lê An', editors: 'John Smith', year: '2010', title: 'Chương', inside: 'Sách', pages: '10-28', city: 'Huế', publisher: 'Nxb Thuận Hóa' }), 'An, L. (2010). Chương. Trong Smith, J. (Chủ biên), Sách (tr. 10-28). Huế: Nxb Thuận Hóa.');
const ieee = (s, n) => flat(entry(s, 'ieee', n));
assert.equal(ieee({ type: 'article', authors: 'Trần Văn Hùng\nAnn Brown', year: '2018', title: 'Bài', inside: 'Tạp chí Khoa học', volume: '12', issue: '3', pages: '10-20' }, 3), '[3] T.V. Hùng và A. Brown, “Bài,” Tạp chí Khoa học, tập 12, số 3, tr. 10-20, 2018.');
assert.equal(inText({ authors: 'Phan Kim Liệu\nTrần Anh Tuấn', year: '2005' }), '(Liệu & Tuấn, 2005)');
assert.equal(inText({ authors: 'Lê Thị Kim Liên\nTrần An\nLê B C', year: '1999' }), '(Liên và nnk., 1999)');
assert.deepEqual(person('Smith, John A.'), { main: 'Smith', rest: ['J.', 'A.'], foreign: true });
assert.equal(person('Bộ Giáo dục và Đào tạo').main, 'Bộ Giáo dục và Đào tạo'); assert.equal(person('Vladimir Ilyich Lenin').main, 'Lenin');
assert.match(apa({ type: 'book', authors: 'Bộ Giáo dục và Đào tạo', year: '2018', title: 'Chương trình', city: 'Hà Nội' }), /^Bộ Giáo dục và Đào tạo\. \(2018\)\. Chương trình\. Hà Nội\.$/);
assert.match(apa({ type: 'book', authors: 'Lê A\nLê B\nLê C\nLê D\nLê E\nLê G', year: '1', title: 'T' }), /^A, L\., B, L\., C, L\., … G, L\. \(1\)/);
assert.equal(entry({ type: 'book', authors: '<b>x</b>', title: '<script>' }).includes('<script>'), false);
for (const type of ['book', 'chapter', 'article', 'conference', 'thesis', 'news', 'web']) for (const style of ['apa', 'ieee']) { const t = flat(entry({ type, title: 'Chỉ có tên' }, style, 1)); assert.doesNotMatch(t, /undefined|null|\(\)|,\s*[,.]|\.\.|:\s*\./, `${type} ${style}: ${t}`); }
const list = bibliography([{ authors: 'Lê Văn Mỹ', year: '2', title: 'a', order: 1 }, { authors: 'Lê An', year: '1', title: 'b', order: 2 }]);
assert.deepEqual(list.map((x) => x.source.title), ['b', 'a']);

// Đơn thư
const me = { fullName: 'Lê An', studentId: '123', className: '24SPT', major: 'Sư phạm Tin học' };
for (const l of LETTERS) {
    const full = Object.fromEntries(l.fields.map((f) => [f.k, f.type === 'date' ? '2027-01-05' : f.ph || 'Toán']));
    const texts = [l.body({}, {}), l.body(full, me)];
    if (l.kind === 'thu') { const m = mailOf(l, full, me); texts.push(m.text, m.subject); assert.doesNotMatch(m.text, /………|\.\.(?!\.)/, `${l.id}: ${m.text}`); } else texts.push(l.dear(full));
    for (const t of texts) assert.doesNotMatch(t, /undefined|null|NaN/, l.id);
    assert.doesNotMatch(texts[1], /……|\.\.|\s,/, `${l.id}: ${texts[1]}`);
    assert.deepEqual(missing(l, full), []);
}
assert.ok(missing(letterOf('nghi-hoc'), {}).length); assert.equal(letterOf('x'), null);
assert.match(letterOf('nghi-hoc').body({ from: '2027-01-05', why: 'GDQP học bù.' }), /Lý do: GDQP học bù\./);

// Thói quen
const h = { habitId: 'h', start: '2027-01-01', days: [] };
assert.deepEqual(stats(h, new Set(['2027-01-01', '2027-01-02']), '2027-01-03'), { streak: 2, best: 2, due: 2, hit: 2, rate: 100 });
assert.equal(stats(h, new Set(['2027-01-01']), '2027-01-03').streak, 0);
const week = { ...h, start: '2026-12-01', days: [1, 3, 5] };
assert.ok(isOn(week, '2027-01-01')); assert.ok(!isOn(week, '2027-01-02'));
assert.equal(stats(week, new Set(['2026-12-28', '2026-12-30', '2027-01-01']), '2027-01-03').streak, 3);
const now = new Date('2027-01-03T08:00:00').getTime();
assert.deepEqual(habitNotices({ habits: [{ ...h, name: 'Đọc', at: '20:00' }], ticks: [{ habitId: 'h', date: '2027-01-03' }], days: 2, now }).map((x) => x.id), ['hb_h_2027-01-04']);
assert.equal(ticksOf([{ habitId: 'a', date: '1' }, { habitId: 'a', date: '2' }]).get('a').size, 2);
console.log('study_check: đạt');
