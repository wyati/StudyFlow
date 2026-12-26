import { z } from 'zod'
import type { Question } from '../data/schema'
import type { Store } from '../model'

export const readingSchema = z.object({
  subject: z.string(),
  updated: z.number(),
  step: z.int().nonnegative(),
  brief: z.boolean(),
  read: z.boolean(),
  results: z.record(z.string(), z.boolean()),
  marks: z.array(z.object({ part: z.string(), text: z.string(), offset: z.int().nonnegative() })),
})
export type Reading = z.infer<typeof readingSchema>
export const readingsSchema = z.record(z.string(), readingSchema)
export const initial = (subject: string): Reading => ({
  subject,
  updated: 0,
  step: 0,
  brief: false,
  read: false,
  results: {},
  marks: [],
})
export const lessons = [
  ['objects', 'Класс, объект и ссылка', '1-3 9-16 9-2'],
  ['access', 'Инкапсуляция и доступ', '1-2 9-15'],
  ['inherit', 'Наследование', '1-exam 2-1 10-1 10-2 10-4'],
  ['construct', 'Конструкторы и this', '1-1 1-4 10-3 11-2'],
  ['super', 'Родительская часть и super', '2-2 2-4 10-5'],
  ['override', 'Перегрузка и переопределение', '3-2 11-1 9-14'],
  ['poly', 'Полиморфизм и тип ссылки', '2-exam 2-3 11-4'],
  ['abstract', 'Абстрактные классы и final', '3-exam 3-1 3-3 3-4 11-3'],
  ['interfaces', 'Интерфейсы', ''],
  ['packages', 'Пакеты и импорт', '4-exam 4-1 4-2 4-3 4-4'],
  ['strings', 'Как создаётся String', '5-exam 5-1 5-2 5-3 5-4 9-6'],
  ['compare', 'Символы и сравнение строк', '6-exam 6-1 6-2 6-3 6-4 9-4 9-10'],
  ['search', 'Поиск и изменение строк', '7-exam 7-1 7-2 7-3 7-4 9-1 9-3 9-5 9-7 9-8 9-9 9-11 9-12 9-13'],
  ['buffer', 'Динамические строки StringBuffer', '8-exam 8-1 8-2 8-3 8-4'],
].map(([id, title, list]) => ({
  id,
  title,
  ids: list ? list.split(' ').map((k) => (/^9-|^1[01]-/.test(k) ? 'lab-' : 'oop-') + k) : [],
}))
const lookup = new Map(lessons.flatMap((l) => l.ids.map((id) => [id, l] as const)))
export const lessonFor = (q: Question) => lookup.get(q.id)
export function scoreReading(r?: Reading) {
  const v = r?.results ?? {}
  return {
    read: !!r?.read,
    quiz: Number(!!v.predict) + Number(!!v.final),
    practice: Number(!!v.guided) + Number(!!v.solo),
    done: !!(r?.read && v.predict && v.final && v.guided && v.solo),
  }
}
export function theoryBudget(data: Store, queue: Question[]) {
  const seen = new Set<string>()
  const cost = new Map<string, number>()
  for (const q of queue) {
    const l = lessonFor(q)
    if (!l || seen.has(l.id) || data.readings[l.id]?.read) continue
    seen.add(l.id)
    cost.set(q.id, 5)
  }
  return cost
}
