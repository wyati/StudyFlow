import type { Question } from './data/schema'
import oldLabs from './legacyLabs.json'
const originalLabs = new Map((oldLabs as Question[]).map(q => [q.id, q]))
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
  s: Pick<Session, 'alternate' | 'bugs' | 'labRevision'> & { start?: number },
  history = revisions,
): Question {
  if (s.start !== undefined) q = history.get(q.id)?.find((v) => v.until > s.start!)?.question ?? q
  if (s.start !== undefined && !s.labRevision) q = originalLabs.get(q.id) ?? q
  if (q.type !== 'java' || !q.alternative || !s.alternate?.includes(q.id)) return q
  return {
    id: q.id,
    origin: q.origin,
    topic: q.topic,
    type: 'single',
    difficulty: q.difficulty,
    points: points(q),
    ...(q.bug && s.bugs?.includes(q.id) ? q.bug : q.alternative),
  }
}
export function labFormat(s: Session, id: string) {
  return s.bugs?.includes(id) ? 2 : s.alternate?.includes(id) ? 1 : 0
}
export function swapFormat(s: Session, original: Question, mix: boolean, target?: number) {
  const id = original.id
  if (s.submitted || s.answers[id]?.checked || original.type !== 'java' || !original.alternative) return
  const active = s.alternate?.includes(id)
  if (original.bug) {
    const from = labFormat(s, id),
      to = target ?? (active ? 0 : 1)
    if (from === to) return
    const prev = s.answers[id] || {}
    s.labDrafts ??= {}
    const saved = (s.labDrafts[id] ??= {})
    saved[from] = prev
    s.answers[id] = { ...saved[to], flag: prev.flag, hint: prev.hint }
    s.alternate = (s.alternate || []).filter((k) => k !== id)
    s.bugs = (s.bugs || []).filter((k) => k !== id)
    if (to) s.alternate.push(id)
    if (to === 2) s.bugs.push(id)
    s.order[id] = shuffled(
      choices(variantFor(original, s)).map((_, i) => i),
      mix,
    )
    return
  }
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
