import { theoryBudget } from './course'
import { z } from 'zod'
import { scopeSchema, scoped } from './data/sources'
import type { Question } from './data/schema'
import { aggregate } from './progress'
import { percent, type Attempt, type Store } from './model'
export const pad = (n: number) => String(n).padStart(2, '0')
export function dayKey(date = new Date()) {
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
}
export const asDate = (date: string) => new Date(date + 'T12:00:00')
export function shift(date: string, n: number) {
  const d = asDate(date)
  d.setDate(d.getDate() + n)
  return dayKey(d)
}
export const weekday = (date: string) => (asDate(date).getDay() + 6) % 7
export const shortDate = (date: string) =>
  asDate(date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
export const weekNames = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
export const defaultWeek = [45, 45, 45, 45, 45, 90, 90]
export const planSchema = z.object({
  id: z.string(),
  subject: z.string(),
  kind: z.enum(['Зачёт', 'Экзамен', 'Контрольная']),
  created: z.number(),
  start: z.iso.date(),
  deadline: z.iso.date(),
  topics: z.array(z.string()).min(1),
  scope: scopeSchema.optional(),
  days: z.array(z.boolean()).length(7),
  review: z.int().min(0).max(30),
  pace: z.enum(['auto', 'topics', 'questions', 'minutes', 'manual']),
  limit: z.int().positive().max(1440),
  manual: z.record(z.string(), z.iso.date()),
  rule: z.enum(['all', 'correct', 'accuracy']),
  target: z.int().min(1).max(100),
})
export type Plan = z.infer<typeof planSchema>
export const slotSchema = z.object({
  plan: z.string(),
  date: z.iso.date(),
  ids: z.array(z.string()).min(1),
  minutes: z.number().nonnegative(),
  review: z.boolean(),
})
export type Slot = z.infer<typeof slotSchema>
export const agendaSchema = z.object({
  plans: z.array(planSchema),
  slots: z.array(slotSchema),
  week: z.array(z.int().min(0).max(1440)).length(7),
})
export type Agenda = z.infer<typeof agendaSchema>
export const blankAgenda = (): Agenda => ({ plans: [], slots: [], week: [...defaultWeek] })
export function studyDates(p: Plan, week: number[], from = p.start) {
  const dates: string[] = []
  const start = from > p.start ? from : p.start
  const stop = shift(start, 730)
  for (let d = start; d < p.deadline && d < stop; d = shift(d, 1)) {
    const n = weekday(d)
    if (p.days[n] && week[n] > 0) dates.push(d)
  }
  return dates
}
export function completion(slot: Slot, p: Plan, events: Attempt[]) {
  const recent = new Map<string, Attempt>()
  const since = Math.max(p.created, new Date((slot.review ? slot.date : p.start) + 'T00:00:00').getTime())
  const ids = new Set(slot.ids)
  // Once a day reaches its goal, subsequent revision must not undo the credit.
  const target = p.rule === 'all' ? 0 : p.rule === 'correct' ? 100 : p.target
  let correct = 0
  for (const e of events) {
    if (e.date < since || !ids.has(e.id)) continue
    correct += Number(e.result === 'correct') - Number(recent.get(e.id)?.result === 'correct')
    recent.set(e.id, e)
    if (recent.size === ids.size && correct * 100 >= ids.size * target) break
  }
  const pending = slot.ids.filter((id) => !recent.has(id))
  const errors = slot.ids.filter((id) => recent.has(id) && recent.get(id)?.result !== 'correct')
  const right = recent.size - errors.length
  const met = pending.length === 0 && right * 100 >= slot.ids.length * target
  return {
    met,
    answered: recent.size,
    right,
    errors,
    pending: met ? [] : [...pending, ...errors],
    accuracy: percent(right, recent.size),
  }
}
export function estimate(q: Question, noCode: boolean) {
  const base =
    q.type === 'java'
      ? noCode
        ? 2
        : 12
      : q.type === 'essay'
        ? 6
        : q.type === 'output'
          ? 2
          : ['gaps', 'order', 'match'].includes(q.type)
            ? 2
            : 1
  return base * (q.difficulty === 'Базовый' ? 0.75 : q.difficulty === 'Сложный' ? 1.5 : 1)
}
export function workload(data: Store, qs: Question[]) {
  const byId = new Map(qs.map((q) => [q.id, q]))
  const rates = new Map<string, number[]>()
  for (const s of data.sessions.filter((s) => s.end && s.elapsed > 0 && s.mode !== 'cards').slice(0, 40)) {
    const tried = s.ids.filter((id) => s.answers[id]?.result && byId.has(id))
    if (!tried.length) continue
    const expected = tried.reduce((n, id) => n + estimate(byId.get(id)!, !!s.alternate?.includes(id)), 0)
    const r = s.elapsed / 60000 / expected
    if (r < 0.15 || r > 5) continue
    for (const topic of new Set(tried.map((id) => byId.get(id)!.topic)))
      rates.set(topic, [...(rates.get(topic) || []), r])
  }
  const progress = aggregate(data.events)
  return (q: Question) => {
    const history = rates.get(q.topic) || []
    const factor = Math.min(2, Math.max(0.5, (history.reduce((a, b) => a + b, 0) + 2) / (history.length + 2)))
    const t = progress(q)
    return (
      estimate(q, data.settings.noCode) * factor * (t.error ? 1.35 : t.learned ? 0.55 : t.correct ? 0.8 : 1)
    )
  }
}
export function buildAgenda(data: Store, plans: Plan[], week: number[], qs: Question[], today = dayKey()) {
  const baseWeight = workload(data, qs),
    progress = aggregate(data.events)
  const slots: Slot[] = [],
    warnings: string[] = []
  const used: Record<string, number> = {}
  const ordered = [...plans].sort(
    (a, b) => Number(a.pace === 'auto') - Number(b.pace === 'auto') || a.deadline.localeCompare(b.deadline),
  )
  const reviews: { date: string; pool: Question[]; plan: Plan; max: number }[] = []
  for (const p of ordered) {
    if (p.deadline <= today) {
      slots.push(...data.agenda.slots.filter((s) => s.plan === p.id))
      continue
    }
    const pool = scoped(qs, p.scope).filter((q) => p.topics.includes(q.topic))
    const dates = studyDates(p, week, today)
    const existing = data.agenda.slots.filter((s) => s.plan === p.id)
    if (!dates.length) {
      warnings.push('До ' + shortDate(p.deadline) + ' нет доступных дней. Сохранено прежнее расписание.')
      slots.push(...existing)
      continue
    }
    const previous = existing.filter((s) => s.date <= today && s.date >= p.start)
    const covered = new Set<string>()
    for (const old of previous) {
      const ids = old.ids.filter((id) => pool.some((q) => q.id === id))
      if (!ids.length) continue
      const state = completion({ ...old, ids }, p, data.events)
      const keep = ids.filter((id) => !state.pending.includes(id))
      if (keep.length) {
        slots.push({ ...old, ids: keep, minutes: Math.ceil((old.minutes * keep.length) / ids.length) })
        if (old.date === today) used[today] = (used[today] || 0) + slots[slots.length - 1].minutes
        if (!old.review) keep.forEach((id) => covered.add(id))
      }
    }
    const fresh = pool.filter((q) => !covered.has(q.id) && !progress(q).learned)
    const theory = theoryBudget(data, fresh)
    const weight = (q: Question) => baseWeight(q) + (theory.get(q.id) ?? 0)
    const doneReviews = new Set(
      slots
        .filter(
          (s) =>
            s.plan === p.id &&
            s.review &&
            existing.some((old) => old.review && old.date === s.date && completion(old, p, data.events).met),
        )
        .map((s) => s.date),
    )
    const remainingReviews = Math.max(0, p.review - doneReviews.size)
    const reviewDays = Math.min(
      remainingReviews,
      Math.max(0, dates.filter((d) => !doneReviews.has(d)).length - Number(!!fresh.length)),
    )
    const learning = dates.slice(0, dates.length - reviewDays)
    if (reviewDays < remainingReviews)
      warnings.push('До ' + shortDate(p.deadline) + ' остаётся дней на повторение — ' + reviewDays + '.')
    const place = (d: string, items: Question[], review = false) => {
      if (!items.length) return
      const minutes = Math.ceil(items.reduce((a, q) => a + weight(q), 0))
      slots.push({ plan: p.id, date: d, ids: items.map((q) => q.id), minutes, review })
      used[d] = (used[d] || 0) + minutes
    }
    const groups = p.topics.map((topic) => fresh.filter((q) => q.topic === topic)).filter((g) => g.length)
    const sum = (g: Question[]) => g.reduce((a, q) => a + weight(q), 0)
    if (p.pace === 'minutes' && fresh.some((q) => weight(q) > p.limit))
      warnings.push(
        'Отдельное задание требует больше выбранного времени. Для него выделен целый учебный день.',
      )
    if (p.pace === 'manual' || p.pace === 'topics') {
      const map = new Map<string, Question[]>()
      groups.forEach((g, i) => {
        const desired = p.manual[g[0].topic]
        const day =
          p.pace === 'manual' && learning.includes(desired)
            ? desired
            : learning[Math.min(learning.length - 1, Math.floor(i / p.limit))]
        map.set(day, [...(map.get(day) || []), ...g])
      })
      if (p.pace === 'topics' && groups.length > learning.length * p.limit)
        warnings.push(
          'Чтобы успеть, нужно тем в день — ' +
            Math.ceil(groups.length / learning.length) +
            '. Остаток добавлен к последнему дню.',
        )
      if (p.pace === 'manual' && groups.some((g) => !learning.includes(p.manual[g[0].topic])))
        warnings.push('Для пропущенных дат темы предложены на ближайшие доступные дни.')
      map.forEach((items, d) => place(d, items))
    } else {
      // Weighted queue keeps related questions together and gives the nearest deadline first use of shared minutes.
      const queue = groups
        .sort((a, b) => sum(b) / b.length - sum(a) / a.length)
        .flatMap((g) => g.sort((a, b) => Number(progress(b).error) - Number(progress(a).error)))
      const totalCost = sum(queue)
      const room = (day: string) => Math.max(0, week[weekday(day)] - (used[day] || 0))
      const capacity = learning.reduce((n, d) => n + room(d), 0)
      let credit = 0
      for (const [i, d] of learning.entries()) {
        if (!queue.length) break
        const available = room(d)
        credit += capacity ? (totalCost * available) / capacity : totalCost / learning.length
        if (p.pace === 'auto' && capacity && !available && i < learning.length - 1) continue
        const target = p.pace === 'auto' ? credit : p.limit
        const batch: Question[] = []
        let spent = 0
        while (queue.length) {
          const cost = weight(queue[0])
          if (
            p.pace === 'questions'
              ? batch.length >= target
              : p.pace === 'minutes'
                ? batch.length > 0 && spent + cost > target
                : spent + cost / 2 > target && !(i === 0 && !batch.length && cost <= available)
          )
            break
          spent += cost
          batch.push(queue.shift()!)
        }
        if (i === learning.length - 1 && queue.length) {
          if (p.pace !== 'auto')
            warnings.push(
              'До ' +
                shortDate(p.deadline) +
                ' при этом темпе останется заданий — ' +
                queue.length +
                '. Они добавлены к последнему дню. Увеличьте темп или выберите рекомендуемый план.',
            )
          batch.push(...queue.splice(0))
        }
        place(d, batch)
        credit -= spent
      }
    }
    if (reviewDays) {
      const missedReview = new Set(
        previous.filter((s) => s.review).flatMap((s) => completion(s, p, data.events).pending),
      )
      const reviewPool = [...pool].sort(
        (a, b) =>
          Number(missedReview.has(b.id)) - Number(missedReview.has(a.id)) ||
          progress(b).priority - progress(a).priority,
      )
      for (const d of dates.slice(-reviewDays)) {
        reviews.push({ date: d, pool: reviewPool, plan: p, max: Math.ceil(pool.length / reviewDays) })
      }
    }
  }
  const weight = baseWeight
  // Divide remaining time between subjects that share the same review day.
  for (const [index, { date, pool, plan, max }] of reviews.entries()) {
    const concurrent = reviews.slice(index).filter((r) => r.date === date).length
    const remaining = Math.max(1, Math.floor((week[weekday(date)] - (used[date] || 0)) / concurrent))
    const selected: Question[] = []
    let total = 0
    for (const q of pool) {
      if (total + weight(q) > remaining) continue
      selected.push(q)
      total += weight(q)
      if (selected.length >= max) break
    }
    if (!selected.length && pool.length) {
      const shortest = pool.reduce((a, b) => (weight(a) < weight(b) ? a : b))
      selected.push(shortest)
      total = weight(shortest)
    }
    if (!selected.length) continue
    const minutes = Math.ceil(total)
    slots.push({ plan: plan.id, date, ids: selected.map((q) => q.id), minutes, review: true })
    used[date] = (used[date] || 0) + minutes
    for (const q of selected) {
      pool.splice(pool.indexOf(q), 1)
      pool.push(q)
    }
  }
  const over = Object.entries(used).filter(([d, t]) => t > week[weekday(d)])
  if (over.length)
    warnings.push(
      'Превышен общий бюджет времени в ' +
        over.length +
        ' дн. Например, ' +
        shortDate(over[0][0]) +
        ' нужно ' +
        over[0][1] +
        ' мин из доступных ' +
        week[weekday(over[0][0])] +
        ' мин. Добавьте время или сократите набор тем.',
    )
  return { agenda: { plans, slots: slots.sort((a, b) => a.date.localeCompare(b.date)), week }, warnings }
}
export function forecast(data: Store, p: Plan, qs: Question[], today = dayKey()) {
  const pool = scoped(qs, p.scope).filter((q) => p.topics.includes(q.topic))
  const ids = new Set(pool.map((q) => q.id))
  const events = data.events.filter((e) => ids.has(e.id)),
    progress = aggregate(events)
  const recent = events.slice(-30)
  const accuracy = percent(recent.filter((e) => e.result === 'correct').length, recent.length)
  const learned = percent(pool.filter((q) => progress(q).learned).length, pool.length)
  const seen = percent(new Set(events.map((e) => e.id)).size, pool.length)
  const readiness = !recent.length
    ? 'Пока нет данных'
    : seen < 50 || accuracy < 55
      ? 'Низкая'
      : accuracy >= 80 && seen >= 85 && learned >= 50
        ? 'Высокая'
        : 'Средняя'
  const work = data.agenda.slots.filter((s) => s.plan === p.id && !s.review)
  const pending = work.reduce((n, s) => n + completion(s, p, events).pending.length, 0)
  const solved = new Set(events.filter((e) => e.date >= p.created).map((e) => e.id)).size
  const active = studyDates(p, data.agenda.week).filter((d) => d <= today).length
  const need = solved ? Math.ceil((pending * Math.max(1, active)) / solved) : 0
  const future = studyDates(p, data.agenda.week, shift(today, 1))
  const finish =
    !work.length && learned < 100
      ? 'Нет расписания'
      : !pending
        ? 'Материал пройден'
        : !solved
          ? 'Нужны первые ответы'
          : future[need - 1]
            ? 'К ' + shortDate(future[need - 1])
            : 'Темп ниже плана'
  return { accuracy, learned, readiness, finish, seen }
}
