import { percent, type Attempt, type Session } from './model'
import type { Question } from './data/schema'
const DAY = 86400000
export function track(entries: Attempt[], now = Date.now()) {
  let streak = 0,
    correct = 0,
    wrong = 0,
    partial = 0,
    hints = 0,
    lastSession = '',
    error = false,
    interval = 0
  for (const e of entries) {
    if (e.hint) hints++
    if (e.result === 'correct') correct++
    else if (e.result === 'wrong') wrong++
    else partial++
    if (e.result !== 'correct' || e.hint) {
      if (e.result !== 'correct') error = true
      streak = 0
      lastSession = ''
      interval = e.rating === 0 ? 10 / 1440 : e.result === 'partial' ? 0.5 : 1 / 24
    } else {
      if (lastSession !== e.session) {
        streak++
        lastSession = e.session
      }
      if (streak >= 2) error = false
      interval = [1, 3, 7, 14, 30][Math.min(4, streak - 1 + (e.rating === 3 ? 1 : 0))]
    }
  }
  const last = entries.at(-1),
    due = last ? last.date + interval * DAY : 0
  const overdue = !!last && due <= now
  const level = !last
    ? 'Не изучен'
    : overdue || error
      ? 'Требует повторения'
      : streak >= 2
        ? 'Изучен'
        : 'Изучается'
  const priority =
    (error ? 10 : 0) +
    (overdue ? 8 : 0) +
    (!last ? 5 : 0) +
    (!streak ? 2 : 0) +
    Math.min(wrong * 2 + partial, 8) +
    (last?.result === 'wrong' ? 3 : last?.result === 'partial' ? 2 : 0) +
    (last ? Math.min(6, (now - last.date) / DAY) : 0) -
    Math.min(streak, 5)
  return {
    attempts: entries.length,
    correct,
    wrong,
    partial,
    hints,
    streak,
    error,
    overdue,
    due,
    last: last?.date,
    level,
    learned: level === 'Изучен',
    priority,
  }
}
export const aggregate = (events: Attempt[], now = Date.now()) => {
  const groups = new Map<string, Attempt[]>()
  for (const e of events) {
    if (!groups.has(e.id)) groups.set(e.id, [])
    groups.get(e.id)!.push(e)
  }
  const results = new Map([...groups].map(([id, a]) => [id, track(a, now)]))
  const initial = track([])
  return (q: Question) => results.get(q.id) || initial
}
export type Progress = ReturnType<typeof aggregate>
export function summary(qs: Question[], progress: Progress) {
  const states = qs.map(progress)
  const learned = states.filter((t) => t.learned).length
  const attempted = states.reduce((a, b) => a + b.attempts, 0)
  return {
    learned,
    total: qs.length,
    percent: Math.min(learned < qs.length ? 99 : 100, percent(learned, qs.length)),
    errors: states.filter((t) => t.error).length,
    newCount: states.filter((t) => !t.attempts).length,
    due: states.filter((t) => t.error || t.overdue).length,
    attempted,
    accuracy: percent(
      states.reduce((a, b) => a + b.correct, 0),
      attempted,
    ),
  }
}
export function totals(s: Session, ids = s.ids) {
  const a = ids.map((id) => s.answers[id])
  const correct = a.filter((x) => x?.result === 'correct').length,
    partial = a.filter((x) => x?.result === 'partial').length,
    wrong = a.filter((x) => x?.result === 'wrong').length
  return {
    correct,
    partial,
    wrong,
    skipped: a.length - correct - partial - wrong,
    accuracy: percent(correct, a.length),
    points: a.reduce((n, x) => n + (x?.points || 0), 0),
  }
}
export function stats(events: Attempt[], sessions: Session[]) {
  return {
    count: events.length,
    accuracy: percent(events.filter((e) => e.result === 'correct').length, events.length),
    unique: new Set(events.map((e) => e.id)).size,
    time: sessions.reduce((a, b) => a + b.elapsed, 0),
  }
}
