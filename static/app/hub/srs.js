/** Ôn thẻ nhớ theo lịch giãn dần: nhớ thì lâu mới gặp lại, quên thì gặp lại ngay. */
import { addDays, fromIso, localIso } from './agenda.js';

const later = (today, n) => localIso(addDays(fromIso(today), n));

/** Thẻ từ bản cũ chưa có ngày ôn: chưa thuộc thì ôn ngay, đã thuộc thì một tuần sau lần ôn cuối. */
export function dueOf(card, today = localIso()) {
    if (card.due) return card.due;
    if (!card.mastered) return today;
    return card.lastReviewedAt ? later(localIso(new Date(card.lastReviewedAt)), 7) : today;
}
export const isDue = (card, today = localIso()) => dueOf(card, today) <= today;

/** answer: again (quên), good (nhớ), easy (rất dễ). Trả thẻ với ngày ôn kế tiếp. */
export function review(card, answer, today = localIso()) {
    const reps = Number(card.reps) || 0;
    const before = Number(card.interval) || 0;
    let ease = Number(card.ease) || 2.5;
    let interval = 0;
    if (answer === 'again') ease = Math.max(1.3, ease - 0.2);
    else if (answer === 'good') interval = [1, 3][reps] ?? Math.max(before + 1, Math.round(before * ease));
    else { ease += 0.15; interval = [4, 8][reps] ?? Math.max(before + 2, Math.round(before * ease * 1.3)); }
    interval = Math.min(interval, 180);
    return {
        ...card, ease: Math.round(ease * 100) / 100, interval, reps: answer === 'again' ? 0 : reps + 1, due: later(today, interval),
        mastered: interval >= 7, reviewCount: (Number(card.reviewCount) || 0) + 1, lastReviewedAt: new Date().toISOString(),
    };
}
