import { initial } from './course'
import { rank } from './study'
import { aggregate } from './progress'
import { byId, owner } from './data/catalog'
import { variantFor } from './variants'
import {
  choices,
  done,
  points,
  self,
  shuffled,
  type Session,
  type Store,
  type Mode,
  type Grade,
  type Attempt,
} from './model'
import { score } from './questions/assess'
import type { Exam } from './data/schema'
export function createSession(
  ids: string[],
  mode: Mode,
  mix: boolean,
  exam?: Exam,
  source?: string,
  noCode = false,
): Session {
  const alternate = ids.filter((id) => {
    const q = byId[id]
    return noCode && q.type === 'java' && q.alternative
  })
  const now = Date.now(),
    order: Session['order'] = {}
  for (const id of ids) {
    const q = variantFor(byId[id], { alternate })
    const indexes = choices(q).map((_, i) => i)
    const seq = shuffled(indexes, q.type === 'order' || q.type === 'match' || (mix && q.type !== 'boolean'))
    if ((q.type === 'order' || q.type === 'match') && seq.every((v, i) => v === i)) seq.push(seq.shift()!)
    order[id] = seq
  }
  const owners = new Set(ids.map((id) => owner(byId[id]).id))
  return {
    id: now.toString(36) + Math.random().toString(36).slice(2, 7),
    subject: owners.size > 1 ? 'mixed' : owner(byId[ids[0]]).id,
    source,
    labRevision: 2,
    alternate,
    mode,
    ids,
    pos: 0,
    answers: {},
    order,
    start: now,
    elapsed: 0,
    updated: now,
    exam,
    deadline: exam?.minutes ? now + exam.minutes * 60000 : undefined,
  }
}
export const pending = (s: Session) =>
  s.ids.findIndex((id) => done(s.answers[id]) && !s.answers[id]?.result && self(variantFor(byId[id], s)))
export function recordAnswer(
  state: Store,
  s: Session,
  id: string,
  grade?: Grade,
  rating?: number,
  at = Date.now(),
) {
  const a = s.answers[id],
    q = variantFor(byId[id], s)
  if (a.result) return
  const mark = grade
    ? { result: grade, points: points(q) * (grade === 'correct' ? 1 : grade === 'partial' ? 0.5 : 0) }
    : score(q, a.value!)
  if (!mark) return
  Object.assign(a, mark, { checked: true, rating })
  const attempt: Attempt = {
    id,
    session: s.id,
    subject: owner(q).id,
    date: at,
    result: mark.result,
    hint: !!a.hint,
    rating,
  }
  state.events.push(attempt)
  if (s.strategy === 'adaptive' && !s.submitted) {
    const remaining = s.ids.slice(s.pos + 1).filter((k) => !s.answers[k])
    const unseen = new Set(remaining)
    const sorted = rank(
      s.ids.map((k) => byId[k]),
      aggregate(state.events, at),
    ).filter((q) => unseen.has(q.id))
    let i = 0
    s.ids = s.ids.map((k) => (unseen.has(k) ? sorted[i++].id : k))
  }
}
export function submit(state: Store, s: Session, at = Date.now()) {
  if (s.end || s.submitted) return
  s.submitted = at
  s.updated = at
  if (s.mode === 'exam') s.elapsed = Math.max(0, at - s.start)
  if (s.mode !== 'cards') {
    for (const id of s.ids) {
      const a = s.answers[id]
      if (!done(a) || a.result) continue
      if (self(variantFor(byId[id], s))) a.checked = true
      else recordAnswer(state, s, id, undefined, undefined, at)
    }
    const next = pending(s)
    if (next !== -1) {
      s.pos = next
      return
    }
  }
  s.end = at
}
export function expire(state: Store, now = Date.now()) {
  const due = state.sessions.some((s) => !s.submitted && s.deadline && now >= s.deadline)
  if (!due) return state
  const copy = { ...state, events: [...state.events], sessions: [...state.sessions] }
  copy.sessions = state.sessions.map((s) => {
    if (s.submitted || !s.deadline || now < s.deadline) return s
    const updated = structuredClone(s)
    submit(copy, updated, s.deadline)
    return updated
  })
  copy.events.sort((a, b) => a.date - b.date)
  return copy
}
export function modify(
  state: Store,
  sid: string,
  fn: (draft: Session, data: Store) => void,
  at = Date.now(),
): Store {
  const current = expire(state, at),
    i = current.sessions.findIndex((x) => x.id === sid)
  if (
    i < 0 ||
    current.sessions[i].end ||
    (current !== state && current.sessions[i].submitted && !state.sessions[i].submitted)
  )
    return current
  const data = { ...current, sessions: [...current.sessions], events: [...current.events] }
  const s = structuredClone(current.sessions[i])
  s.updated = at
  data.sessions[i] = s
  fn(s, data)
  if (current.events.length === data.events.length) data.events = current.events
  return data
}
export function resetSubject(data: Store, subject: string) {
  const readings = Object.fromEntries(
    Object.entries(data.readings).flatMap(([id, r]) =>
      subject && r.subject !== subject
        ? [[id, r]]
        : r.marks.length
          ? [[id, { ...initial(r.subject), marks: r.marks }]]
          : [],
    ),
  )
  if (!subject) return { ...data, readings, events: [], sessions: [] }
  return {
    ...data,
    readings,
    events: data.events.filter((e) => e.subject !== subject),
    sessions: data.sessions.flatMap((s) => {
      const ids = s.ids.filter((id) => owner(byId[id]).id !== subject)
      if (!ids.length) return []
      if (s.ids.length === ids.length) return [s]
      const keep = (id: string) => ids.includes(id)
      const updated = {
        ...s,
        ids,
        subject: owner(byId[ids[0]]).id,
        elapsed: Math.round((s.elapsed * ids.length) / s.ids.length),
        pos: Math.max(0, ids.indexOf(s.ids[s.pos])),
        answers: Object.fromEntries(Object.entries(s.answers).filter(([id]) => keep(id))),
        order: Object.fromEntries(Object.entries(s.order).filter(([id]) => keep(id))),
      }
      if (updated.submitted) {
        const next = pending(updated)
        if (next >= 0) updated.pos = next
        else updated.end ??= updated.submitted
      }
      return [updated]
    }),
  }
}
