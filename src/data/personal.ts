import { z } from 'zod'
import { questionSchema, subjectSchema, type Question, type Subject } from './schema'

export const personalId = () =>
  'mine-' + Array.from(crypto.getRandomValues(new Uint32Array(4)), (x) => x.toString(36)).join('-')
const mine = z.string().regex(/^mine-[a-z0-9-]+$/)
const name = z.string().trim().min(1).max(160)
const personalSubject = z.object({
  id: mine,
  title: name,
  description: z.string(),
  color: subjectSchema.shape.color,
  icon: subjectSchema.shape.icon,
})
const personalTopic = z.object({ id: mine, title: name, subject: z.string() })
const personalQuestion = questionSchema.refine((q) => mine.safeParse(q.id).success)
const collection = z.object({
  id: mine,
  title: name,
  subject: z.string(),
  ids: z
    .array(z.string())
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length),
})
export type Collection = z.infer<typeof collection>
export const lectureSchema = z.object({
  id: mine,
  title: name,
  subject: z.string(),
  topic: z.string(),
  body: z.string().trim().min(1).max(500000),
  summary: z.string().max(12000),
  ids: z.array(z.string()),
})
export type Lecture = z.infer<typeof lectureSchema>
const personalSchema = z.object({
  version: z.literal(1),
  revision: z.int().nonnegative(),
  subjects: z.array(personalSubject),
  topics: z.array(personalTopic),
  questions: z.array(personalQuestion),
  lectures: z.array(lectureSchema).default([]),
  collections: z.array(collection).default([]),
  deleted: z.array(mine),
  history: z.array(z.object({ until: z.number(), question: personalQuestion })),
})
export type Personal = z.infer<typeof personalSchema>
export type MySubject = z.infer<typeof personalSubject>
export type MyTopic = z.infer<typeof personalTopic>
export const blankPersonal = (): Personal => ({
  version: 1,
  revision: 0,
  subjects: [],
  topics: [],
  questions: [],
  lectures: [],
  collections: [],
  deleted: [],
  history: [],
})
export const builtIn = (id: string) => !id.startsWith('mine-')
export const normalized = (s: string) =>
  s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru').replaceAll('ё', 'е')
export function combine(original: { subjects: Subject[]; questions: Question[] }, raw: Personal) {
  const p = personalSchema.parse(raw)
  const hidden = new Set(p.deleted)
  const all: Subject[] = [
    ...original.subjects,
    ...p.subjects.map((s) => ({
      ...s,
      version: 1 as const,
      topics: [],
      exam: { count: 20, minutes: 30, pass: 60, good: 75, excellent: 90 },
    })),
  ].map((s) => ({ ...s, topics: [...s.topics, ...p.topics.filter((t) => t.subject === s.id)] }))
  const owners = new Map(all.flatMap((s) => s.topics.map((t) => [t.id, s] as const)))
  const every = [...original.questions, ...p.questions]
  const keys = [
    ...all.map((s) => s.id),
    ...all.flatMap((s) => s.topics.map((t) => t.id)),
    ...every.map((q) => q.id),
    ...p.lectures.map((l) => l.id),
    ...p.collections.map((c) => c.id),
  ]
  const memberSubject = new Map(every.map((q) => [q.id, owners.get(q.topic)?.id]))
  if (
    p.lectures.some((l) => owners.get(l.topic)?.id !== l.subject) ||
    p.collections.some((c) =>
      c.ids.some((id) => memberSubject.has(id) && memberSubject.get(id) !== c.subject),
    ) ||
    new Set(keys).size !== keys.length ||
    p.topics.some((t) => !owners.has(t.id)) ||
    every.some((q) => !owners.has(q.topic))
  )
    throw Error('Проверьте связи в личных материалах.')
  const subjects = all
    .filter((s) => !hidden.has(s.id))
    .map((s) => ({ ...s, topics: s.topics.filter((t) => !hidden.has(t.id)) }))
  const questions = every.filter(
    (q) => ![q.id, q.topic, owners.get(q.topic)!.id].some((id) => hidden.has(id)),
  )
  return {
    personal: p,
    subjects,
    questions,
    owners,
    byId: Object.fromEntries(every.map((q) => [q.id, q])) as Record<string, Question>,
  }
}

const STORE = 'materials'
const KEY = 'library'
let database: IDBDatabase | undefined
export async function readPersonal(): Promise<Personal> {
  database = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('studyflow-personal', 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(Error('Закройте другие вкладки StudyFlow.'))
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close()
      resolve(req.result)
    }
  })
  return new Promise((resolve, reject) => {
    const req = database!.transaction(STORE).objectStore(STORE).get(KEY)
    req.onsuccess = () => resolve(req.result ?? blankPersonal())
    req.onerror = () => reject(req.error)
  })
}
// Compare the revision and write in the same transaction so two tabs cannot overwrite one another.
export function writePersonal(
  next: Personal,
  progress?: { key: string; before: string | null; after: string },
) {
  return new Promise<void>((resolve, reject) => {
    if (!database) throw Error('Хранилище недоступно.')
    const tx = database.transaction(STORE, 'readwrite'),
      store = tx.objectStore(STORE)
    let conflict = false,
      switched = false
    const req = store.get(KEY)
    req.onsuccess = () => {
      if ((req.result?.revision ?? 0) !== next.revision - 1) {
        conflict = true
        tx.abort()
        return
      }
      const saved = store.put(next, KEY)
      // If the progress write fails (e.g. quota exceeded), abort the library transaction too.
      if (progress)
        saved.onsuccess = () => {
          try {
            if (localStorage.getItem(progress.key) !== progress.before) {
              conflict = true
              tx.abort()
              return
            }
            localStorage.setItem(progress.key, progress.after)
            switched = true
          } catch {
            tx.abort()
          }
        }
    }
    tx.oncomplete = () => resolve()
    tx.onabort = () => {
      if (progress && switched) {
        try {
          if (localStorage.getItem(progress.key) === progress.after) {
            if (progress.before === null) localStorage.removeItem(progress.key)
            else localStorage.setItem(progress.key, progress.before)
          }
        } catch {
          /* The recovery snapshot remains available. */
        }
      }
      reject(
        Error(
          conflict
            ? 'Материалы изменились в другой вкладке. Обновите страницу.'
            : 'Записать материалы не удалось. Проверьте свободное место и доступ к хранилищу.',
        ),
      )
    }
  })
}

// Keep device-specific controls outside the versioned personal library.
export function localRecord<T>(name: string, update?: (value: T | undefined) => T): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    if (!database) throw Error('Локальное хранилище недоступно.')
    const tx = database.transaction(STORE, update ? 'readwrite' : 'readonly')
    const store = tx.objectStore(STORE)
    const id = 'backup:' + name
    const req = store.get(id)
    let value: T | undefined
    req.onsuccess = () => {
      value = req.result
      if (update) {
        try {
          value = update(value)
          store.put(value, id)
        } catch {
          tx.abort()
        }
      }
    }
    tx.oncomplete = () => resolve(value)
    tx.onabort = () => reject(Error('Не удалось записать копию. Проверьте свободное место в браузере.'))
  })
}
