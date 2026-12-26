import { readingsSchema } from '../course'
import { z } from 'zod'
import { combine, type Personal } from '../data/personal'
import { limits, type Subject, type Question } from '../data/schema'
import { sessionSchema, eventSchema, preferences, empty, type Store } from '../model'
import { agendaSchema, blankAgenda } from '../planner'
import { compatible } from '../storage'
import { indexHistory, variantFor } from '../variants'

export type State = { data: Store; library: Personal }
export type Base = { subjects: Subject[]; questions: Question[] }
export type Scope = 'full' | 'progress' | 'materials'
export const titles = { full: 'Все данные', progress: 'Только прогресс', materials: 'Только материалы' }
export type Backup = { scope: Scope; created: number; data?: Store; library?: Personal }
const storeSchema = z.object({
  version: z.literal(1),
  settings: preferences,
  collapsed: z.boolean(),
  readings: readingsSchema.default({}),
  sessions: z.array(sessionSchema),
  events: z.array(eventSchema),
  favorites: z.array(z.string()),
  agenda: agendaSchema.default(blankAgenda),
  exams: z.record(z.string(), limits),
})
const header = z.object({
  format: z.literal('StudyFlow Backup'),
  version: z.literal(1),
  scope: z.enum(['full', 'progress', 'materials']),
  created: z.int().nonnegative().max(8640000000000000),
})
const encoder = new TextEncoder()
export const size = (s: string) => encoder.encode(s).length
export async function checksum(s: string) {
  if (!globalThis.crypto?.subtle)
    throw Error('Для проверки копии откройте локальный HTML или сайт по HTTPS в современном браузере.')
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(s))
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
}
export async function encode({ data, library }: State, scope: Scope = 'full', created = Date.now()) {
  const payload = {
    format: 'StudyFlow Backup',
    version: 1,
    scope,
    created,
    data: scope === 'materials' ? undefined : data,
    library: scope === 'progress' ? undefined : library,
  }
  return JSON.stringify({ ...payload, checksum: await checksum(JSON.stringify(payload)) })
}
export async function decode(text: string, base: Base): Promise<Backup> {
  let json
  try {
    json = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw Error('Файл повреждён или имеет неверный формат.')
  }
  if (json?.format === 'StudyFlow') throw Error('Это подборка вопросов. Откройте «Мои материалы» → «Импорт».')
  if (!json?.format && json?.version === 1 && json?.sessions) {
    const old = storeSchema.safeParse(json)
    if (old.success) return { created: 0, scope: 'progress', data: old.data }
  }
  const result = header.safeParse(json)
  if (!result.success) throw Error('Неизвестный формат или версия резервной копии.')
  const { checksum: hash, ...payload } = json
  if (hash !== (await checksum(JSON.stringify(payload))))
    throw Error('Контрольная сумма не совпадает. Файл повреждён или изменён.')
  const backup: Backup = result.data
  try {
    if (backup.scope !== 'materials') backup.data = storeSchema.parse(payload.data)
    if (backup.scope !== 'progress') backup.library = combine(base, payload.library).personal
  } catch {
    throw Error('Не удалось проверить структуру данных. Нужна исправная копия StudyFlow.')
  }
  return backup
}
function unique<T>(items: T[]) {
  return items.length === new Set(items).size
}
function same(a: unknown, b: unknown) {
  const canonical = (obj: unknown) =>
    JSON.stringify(obj, (_, v) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((k) => [k, v[k]]),
          )
        : v,
    )
  return canonical(a) === canonical(b)
}

export function validate(state: State, base: Base) {
  const { data, library } = state
  const catalog = combine(base, library)
  const has = (id: string) => Object.hasOwn(catalog.byId, id)
  const subjects = new Set([...base.subjects, ...library.subjects].map((s) => s.id))
  const topics = catalog.owners
  const plans = new Set(data.agenda.plans.map((p) => p.id))
  const history = indexHistory(library.history)
  if (
    library.collections.some((c) => !subjects.has(c.subject) || !c.ids.every(has)) ||
    library.history.some((h) => !has(h.question.id) || !topics.has(h.question.topic)) ||
    !data.favorites.every(has) ||
    !data.sessions.every((s) => s.ids.every(has)) ||
    data.events.some((e) => !has(e.id) || !subjects.has(e.subject)) ||
    data.agenda.plans.some(
      (p) =>
        !subjects.has(p.subject) ||
        !p.topics.every((t) => topics.has(t)) ||
        (p.scope?.kind === 'sets' && !p.scope.ids.every(has)),
    ) ||
    data.agenda.slots.some((s) => !plans.has(s.plan) || !s.ids.every(has))
  )
    throw Error(
      'Для этой истории не хватает вопросов или тем. Сначала перенесите материалы или выберите полную копию.',
    )
  if (
    !unique(data.sessions.map((s) => s.id)) ||
    plans.size !== data.agenda.plans.length ||
    data.sessions.some((s) => !s.id || /[\/#?]/.test(s.id) || !compatible(s, catalog.byId, history))
  )
    throw Error('Занятия несовместимы с выбранными версиями вопросов. Проверьте копию и состав материалов.')
  return state
}

// When two devices edited the same question, keep the wording used by each attempt.
function preserveAttempts(local: State, other: Backup, next: State, incoming: Set<string>) {
  const index = (p: Personal) => ({
    questions: new Map(p.questions.map((q) => [q.id, q])),
    revisions: indexHistory(p.history),
  })
  const a = index(local.library),
    b = other.library ? index(other.library) : a
  const nextIndex = index(next.library)
  const used = new Map<string, Map<number, Question>>()
  for (const s of next.data.sessions) {
    const source = incoming.has(s.id) ? b : a
    for (const id of s.ids) {
      const question = source.questions.get(id)
      if (!question) continue
      const q = variantFor(question, { start: s.start }, source.revisions)
      if (!used.has(id)) used.set(id, new Map())
      used.get(id)!.set(s.start, q)
    }
  }
  for (const id of nextIndex.questions.keys()) {
    const times = used.get(id)
    if (
      !a.questions.has(id) ||
      !b.questions.has(id) ||
      !times ||
      (same(a.questions.get(id), b.questions.get(id)) && same(a.revisions.get(id), b.revisions.get(id)))
    ) {
      const source = nextIndex.questions.get(id) === b.questions.get(id) ? b : a
      next.library.history.push(...(source.revisions.get(id) || []))
      continue
    }
    const current = nextIndex.questions.get(id)
    if (!current) continue
    let previous = current
    for (const [start, q] of [...times].sort(([x], [y]) => y - x)) {
      if (!same(q, previous)) next.library.history.push({ question: q, until: start + 1 })
      previous = q
    }
  }
  next.library.history.sort((x, y) => x.until - y.until)
}
export function planRestore(local: State, backup: Backup, base: Base, replace = false, preferFile = false) {
  const conflicts: string[] = []
  const { data: d, library: p } = local
  const f = backup.data,
    l = backup.library
  if (backup.scope === 'full' && f && l) validate({ data: f, library: l }, base)
  if (replace) return { conflicts, state: validate({ data: f || d, library: l || p }, base) }
  const join = <T extends { id: string }>(a: T[], b: T[], title: string, name: (v: T) => string) => {
    const map = new Map(a.map((x) => [x.id, x]))
    for (const row of b) {
      const existing = map.get(row.id)
      if (existing && !same(existing, row)) {
        conflicts.push(title + ' · ' + name(existing) + ' → ' + name(row))
        if (!preferFile) continue
      }
      map.set(row.id, row)
    }
    return [...map.values()]
  }
  const library: Personal = l
    ? {
        version: 1,
        revision: p.revision,
        subjects: join(p.subjects, l.subjects, 'Предмет', (s) => s.title),
        topics: join(p.topics, l.topics, 'Тема', (s) => s.title),
        questions: join(
          p.questions,
          l.questions,
          'Вопрос',
          (q) => q.prompt.slice(0, 90) + ' (' + JSON.stringify(q.answer).slice(0, 40) + ')',
        ),
        lectures: join(p.lectures, l.lectures, 'Лекция', (x) => x.title),
        collections: join(p.collections, l.collections, 'Подборка', (c) => c.title + ' · ' + c.ids.length),
        history: [],
        deleted: [],
      }
    : structuredClone(p)
  if (l) {
    const ids = (v: Personal) =>
      new Set([...v.subjects, ...v.topics, ...v.questions, ...v.collections, ...v.lectures].map((x) => x.id))
    const current = ids(p),
      file = ids(l)
    const left = new Set(p.deleted),
      right = new Set(l.deleted)
    for (const id of new Set([...left, ...right])) {
      if (current.has(id) && file.has(id) && left.has(id) !== right.has(id))
        conflicts.push(
          'Корзина · ' +
            [
              ...library.subjects,
              ...library.topics,
              ...library.questions,
              ...library.collections,
              ...library.lectures,
            ]
              .map((x) => (x.id === id ? ('title' in x ? x.title : x.prompt) : ''))
              .find(Boolean),
        )
      if (file.has(id) && (!current.has(id) || preferFile) ? right.has(id) : left.has(id))
        library.deleted.push(id)
    }
  }
  const incoming = new Set<string>()
  let data = d
  if (f) {
    const sessions = new Map(d.sessions.map((s) => [s.id, s]))
    for (const s of f.sessions) {
      const old = sessions.get(s.id)
      if (old && same(old, s)) continue
      if (old) {
        conflicts.push(
          'Занятие от ' +
            new Date(s.start).toLocaleString('ru') +
            ' · ответов ' +
            Object.keys(old.answers).length +
            ' → ' +
            Object.keys(s.answers).length,
        )
        if (!preferFile) continue
      }
      incoming.add(s.id)
      sessions.set(s.id, s)
    }
    const events = [
      ...d.events.filter((e) => !incoming.has(e.session)),
      ...f.events.filter((e) => incoming.has(e.session)),
    ]
    const recorded = new Set(events.map((e) => JSON.stringify([e.session, e.id])))
    for (const e of f.events) {
      const k = JSON.stringify([e.session, e.id])
      if (!sessions.has(e.session) && !recorded.has(k)) {
        events.push(e)
        recorded.add(k)
      }
    }
    events.sort((a, b) => a.date - b.date)
    const plans = join(d.agenda.plans, f.agenda.plans, 'План', (p) => p.kind + ' до ' + p.deadline)
    for (const plan of plans) {
      const current = d.agenda.plans.find((p) => p.id === plan.id)
      const file = f.agenda.plans.find((p) => p.id === plan.id)
      if (
        current &&
        file &&
        same(current, file) &&
        !same(
          d.agenda.slots.filter((s) => s.plan === plan.id),
          f.agenda.slots.filter((s) => s.plan === plan.id),
        )
      )
        conflicts.push('Отличается распределение занятий · ' + plan.kind + ' до ' + plan.deadline)
    }
    const fromFile = new Set(plans.filter((p) => f.agenda.plans.includes(p)).map((p) => p.id))
    const slots = [
      ...d.agenda.slots.filter((s) => !fromFile.has(s.plan)),
      ...f.agenda.slots.filter((s) => fromFile.has(s.plan)),
    ]
    const takeSettings = preferFile || same(d, empty())
    if (
      !same(d, empty()) &&
      (!same(d.settings, f.settings) || !same(d.agenda.week, f.agenda.week) || d.collapsed !== f.collapsed)
    )
      conflicts.push('Отличаются настройки интерфейса, занятий или расписания.')
    for (const id of Object.keys(f.exams))
      if (d.exams[id] && !same(d.exams[id], f.exams[id]))
        conflicts.push('Отличаются параметры экзамена · ' + id)
    const readings = { ...d.readings }
    for (const [id, r] of Object.entries(f.readings)) {
      const prev = d.readings[id]
      if (!prev) {
        readings[id] = r
        continue
      }
      const latest = preferFile || r.updated > prev.updated ? r : prev
      const marks = [
        ...new Map(
          [...prev.marks, ...r.marks].map((m) => [JSON.stringify([m.part, m.offset, m.text]), m]),
        ).values(),
      ]
      readings[id] = {
        ...latest,
        read: prev.read || r.read,
        marks,
        results: Object.fromEntries(
          [...new Set([...Object.keys(prev.results), ...Object.keys(r.results)])].map((k) => [
            k,
            !!(prev.results[k] || r.results[k]),
          ]),
        ),
      }
    }
    data = {
      ...d,
      readings,
      settings: takeSettings ? f.settings : d.settings,
      collapsed: takeSettings ? f.collapsed : d.collapsed,
      sessions: [...sessions.values()].sort((a, b) => b.start - a.start),
      events,
      favorites: [...new Set([...d.favorites, ...f.favorites])],
      exams: preferFile ? { ...d.exams, ...f.exams } : { ...f.exams, ...d.exams },
      agenda: { plans, slots, week: takeSettings ? f.agenda.week : d.agenda.week },
    }
  }
  const state = { data, library }
  if (l) preserveAttempts(local, backup, state, incoming)
  return { state: validate(state, base), conflicts }
}
