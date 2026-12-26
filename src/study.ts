import type { Question } from './data/schema'
import type { Progress } from './progress'

export const strategies = {
  adaptive: 'Адаптивная тренировка',
  intensive: 'Интенсив',
  ticket: 'Экзаменационный билет',
  control: 'Контрольный экзамен',
}
export const practical = (q: Question) =>
  q.origin?.kind === 'exercise' || ['java', 'output', 'gaps', 'order', 'match'].includes(q.type)

export function rank(pool: Question[], progress: Progress, bonus?: (q: Question) => number) {
  const topics = new Map<string, { tried: number; known: number }>()
  for (const q of pool) {
    const p = progress(q)
    if (!p.attempts) continue
    const t = topics.get(q.topic) ?? { tried: 0, known: 0 }
    t.tried++
    if (p.streak) t.known++
    topics.set(q.topic, t)
  }
  const rated = pool.map((q) => {
    const p = progress(q),
      t = topics.get(q.topic)
    const ratio = t ? t.known / t.tried : 0.5
    const target = !t || ratio < 0.5 ? 0 : ratio < 0.8 || t.known < 2 ? 1 : 2
    const level = ['Базовый', 'Средний', 'Сложный'].indexOf(q.difficulty)
    const score =
      (p.error ? 80 : p.overdue ? 50 : p.learned ? -30 : 0) +
      p.priority +
      (bonus?.(q) ?? 0) +
      12 * (1 - ratio) -
      4 * Math.abs(level - target)
    return { q, score }
  })
  return rated.sort((a, b) => b.score - a.score).map((x) => x.q)
}
export function fit(pool: Question[], cost: (q: Question) => number, budget: number) {
  let spent = 0
  const items = pool.filter((q) => {
    const time = cost(q)
    if (spent + time > budget) return false
    spent += time
    return true
  })
  return { items, minutes: Math.ceil(spent) }
}
export function intensive(pool: Question[], cost: (q: Question) => number, minutes: number) {
  const check = Math.ceil(minutes / 4)
  const training = fit(pool, cost, minutes - check)
  const control = fit(training.items, cost, check)
  if (control.items.length) return { ...training, control: control.minutes }
  // A single longer task can require more than a quarter of the available time.
  const first = pool.find((q) => Math.ceil(cost(q)) * 2 <= minutes)
  if (!first) return { items: [], minutes: 0, control: 0 }
  const reserve = Math.ceil(cost(first))
  return { ...fit([first, ...pool.filter((q) => q !== first)], cost, minutes - reserve), control: reserve }
}

// Leave room for harder questions as the student progresses through a new topic.
export function adaptive(
  pool: Question[],
  progress: Progress,
  count: number,
  bonus?: (q: Question) => number,
) {
  const ranked = rank(pool, progress, bonus)
  const priority = ranked.filter((q) => progress(q).error || progress(q).overdue)
  if (priority.length >= count) return ranked.slice(0, count)
  const remaining = ranked.slice(priority.length)
  const selected = remaining.slice(0, count - priority.length)
  for (const [i, difficulty] of ['Средний', 'Сложный'].entries()) {
    if (selected.length < 3 + i || selected.some((q) => q.difficulty === difficulty)) continue
    const next = remaining.find((q) => q.difficulty === difficulty && !progress(q).attempts)
    if (next) selected[selected.length - 1 - i] = next
  }
  return [...priority, ...selected]
}
