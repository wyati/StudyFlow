import type { Question } from './data/schema'
import { points, choices, shuffled, type Session } from './model'
// An existing attempt keeps the text, answer and option order in effect when it began.
let revisions = new Map<string, { until: number; question: Question }[]>()
export function setHistory(history: { until: number; question: Question }[]) {
  revisions = indexHistory(history)
}
export function indexHistory(history: { until: number; question: Question }[]) {
  const revisions = new Map<string, typeof history>()
  for (const entry of history) {
    if (!revisions.has(entry.question.id)) revisions.set(entry.question.id, [])
    revisions.get(entry.question.id)!.push(entry)
  }
  return revisions
}
export function variantFor(
  q: Question,
  s: Pick<Session, 'alternate'> & { start?: number },
  history = revisions,
): Question {
  if (s.start !== undefined) q = history.get(q.id)?.find((v) => v.until > s.start!)?.question ?? q
  if (q.type !== 'java' || !q.alternative || !s.alternate?.includes(q.id)) return q
  return {
    id: q.id,
    origin: q.origin,
    topic: q.topic,
    type: 'single',
    difficulty: q.difficulty,
    points: points(q),
    ...q.alternative,
  }
}
export function swapFormat(s: Session, original: Question, mix: boolean) {
  const id = original.id
  if (s.submitted || s.answers[id]?.checked || original.type !== 'java' || !original.alternative) return
  const active = s.alternate?.includes(id)
  s.alternate = active ? s.alternate!.filter((k) => k !== id) : [...(s.alternate || []), id]
  const prev = s.answers[id] || {},
    next = s.drafts?.[id] || {}
  s.drafts ??= {}
  s.drafts[id] = prev
  s.answers[id] = { ...next, flag: prev.flag, hint: prev.hint || next.hint || undefined }
  s.order[id] = shuffled(
    choices(variantFor(original, s)).map((_, i) => i),
    mix,
  )
}
