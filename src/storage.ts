import { readingsSchema } from './course'
import { z } from 'zod'
import { agendaSchema } from './planner'
import { variantFor } from './variants'
import { limits, type Question } from './data/schema'
import { choices, empty, eventSchema, preferences, sessionSchema, type Store, type Session } from './model'
export const key = 'studyflow:university:v1'
export function compatible(
  s: Session,
  questions: Record<string, Question>,
  history?: Parameters<typeof variantFor>[2],
) {
  return s.ids.every((id) => {
    const q = variantFor(questions[id], s, history),
      n = choices(q).length,
      seq = s.order[id]
    if (!seq || n !== seq.length || new Set(seq).size !== n || seq.some((i) => i >= n)) return false
    const a = s.answers[id],
      v = a?.value
    if (a?.checked && !a.result && q.type !== 'java' && q.type !== 'essay') return false
    if (v === undefined) return true
    const valid = (i: string) => seq.includes(Number(i)) && /^\d+$/.test(i)
    if (q.type === 'gaps') return Array.isArray(v) && v.length === q.answer.length
    if (q.type === 'multiple') return Array.isArray(v) && v.every(valid)
    if (q.type === 'match' || q.type === 'order')
      return (
        Array.isArray(v) && v.length === n && v.every((i) => valid(i) || (q.type === 'match' && i === ''))
      )
    return typeof v === 'string' && (!n || valid(v))
  })
}
export function restore(raw: string | null, known: Set<string>, questions?: Record<string, Question>): Store {
  if (!raw) return empty()
  const record = JSON.parse(raw)
  if (record?.version !== 1) throw Error('Неизвестная версия данных')
  const state = empty()
  const agenda = agendaSchema.safeParse(record.agenda).data
  if (agenda) {
    state.agenda = {
      ...agenda,
      slots: agenda.slots.filter(
        (s) => s.ids.every((id) => known.has(id)) && agenda.plans.some((p) => p.id === s.plan),
      ),
    }
  }
  state.readings = readingsSchema.safeParse(record.readings).data ?? {}
  state.settings = preferences.safeParse(record.settings).data || state.settings
  state.collapsed = record.collapsed === true
  const rows = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
  state.sessions = rows(record.sessions).flatMap((v) => {
    const s = sessionSchema.safeParse(v).data
    if (!s || !s.ids.every((id) => known.has(id)) || (questions && !compatible(s, questions))) return []
    return [s]
  })
  state.events = rows(record.events).flatMap((x) => eventSchema.safeParse(x).data ?? [])
  state.favorites = rows(record.favorites).flatMap((v) => (typeof v === 'string' ? [v] : []))
  state.exams = z.record(z.string(), limits).safeParse(record.exams).data || {}
  return state
}
export function load(questions: Record<string, Question>) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) {
      const state = empty()
      try {
        const old = JSON.parse(localStorage.getItem('studyflow:v1') || 'null')
        state.settings = preferences.safeParse(old?.settings).data || state.settings
        state.collapsed = old?.collapsed === true
      } catch {
        /* Corrupt preferences in the old sample bank must not block new sessions. */
      }
      return { data: state, safe: true }
    }
    return {
      data: restore(raw, new Set(Object.keys(questions)), questions),
      safe: true,
    }
  } catch {
    return { data: empty(), safe: false }
  }
}
