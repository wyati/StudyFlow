import manifest from './subjects.json'
import { readCatalog, type Question } from './schema'
import { blankPersonal, combine, readPersonal, writePersonal, type Personal } from './personal'
import { setHistory } from '../variants'
const modules = import.meta.glob('./subjects/*/*.json', { eager: true, import: 'default' })
export const original = readCatalog(manifest, (p) => modules['./subjects/' + p])
export let { subjects, questions, owners, byId, personal } = combine(original, blankPersonal())
export let unavailable = false
const index = new Map<string, Question[]>()
function install(next: ReturnType<typeof combine>) {
  ;({ subjects, questions, owners, byId, personal } = next)
  index.clear()
  setHistory(next.personal.history)
}
export async function initialize() {
  try {
    install(combine(original, await readPersonal()))
  } catch {
    unavailable = true
  }
}
export async function commit(
  draft: Personal,
  progress?: { key: string; before: string | null; after: string },
) {
  const next = combine(original, { ...draft, revision: draft.revision + 1 })
  await writePersonal(next.personal, progress)
  install(next)
}
export const topicName = (id: string) => owners.get(id)?.topics.find((t) => t.id === id)?.title || 'Архив'
export const owner = (q: Question) => owners.get(q.topic)!
export function bank(id: string) {
  if (!index.size) {
    for (const q of questions) {
      const subject = owner(q).id
      if (!index.has(subject)) index.set(subject, [])
      index.get(subject)!.push(q)
    }
  }
  return index.get(id)?.slice() ?? []
}
export const subjectTitle = (id: string) =>
  subjects.find((s) => s.id === id)?.title ?? personal.subjects.find((s) => s.id === id)?.title
export const inTopic = (q: Question, topic: string) =>
  !topic || q.topic === topic || owner(q).topics.find((t) => t.id === q.topic)?.parent === topic

export function sourceLabel(q: Question) {
  const src = q.origin
  if (!src) return ''
  return (
    { test: 'Тест № ', topic: 'Зачётный вопрос № ', exercise: 'Упражнение по теме № ' }[src.kind] + src.number
  )
}
export function matchesQuery(q: Question, query: string) {
  const normal = (s: string) => s.toLowerCase().replaceAll('ё', 'е').trim()
  const num = query.trim().match(/^(?:№|#)?\s*(\d+)$/)
  if (num) return q.origin?.number === Number(num[1])
  return normal(
    [q.prompt, q.snippet, topicName(q.topic), sourceLabel(q), 'options' in q ? q.options.join(' ') : ''].join(
      ' ',
    ),
  ).includes(normal(query))
}
