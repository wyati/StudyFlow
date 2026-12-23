import { z } from 'zod'
const text = z.string().trim().min(1)
const id = z
  .string()
  .regex(/^[a-z][a-z0-9-]+$/)
  .refine((v) => !(v in Object.prototype))
const unique = (items: string[]) => new Set(items).size === items.length
export const registry = z.object({ version: z.literal(1), subjects: z.array(id).min(1).refine(unique) })
export const limits = z
  .object({
    minutes: z.int().min(0).max(1440),
    count: z.int().positive(),
    pass: z.int().min(1).max(100),
    good: z.int().max(100),
    excellent: z.int().max(100),
  })
  .refine((e) => e.pass < e.good && e.good < e.excellent, 'Неверный порядок порогов')
export const subjectSchema = z
  .object({
    version: z.literal(1),
    id,
    title: text,
    description: text,
    icon: z.enum(['list', 'code', 'book']),
    color: z.enum(['purple', 'blue', 'green', 'orange', 'red']).optional(),
    topics: z.array(z.object({ id, title: text, parent: id.optional() })).min(1),
    exam: limits,
  })
  .superRefine((s, c) => {
    const ids = s.topics.map((t) => t.id)
    if (
      !unique(ids) ||
      s.topics.some((t) => t.parent && !s.topics.some((p) => p.id === t.parent && !p.parent))
    )
      c.addIssue({ code: 'custom', message: 'Проверьте темы и подтемы' })
  })
export const labels = {
  single: 'Один вариант',
  multiple: 'Несколько вариантов',
  boolean: 'Верно или неверно',
  short: 'Короткий ответ',
  essay: 'Развёрнутый ответ',
  java: 'Написание кода',
  output: 'Результат программы',
  gaps: 'Пропуски',
  match: 'Соответствие',
  order: 'Порядок',
}
export type Kind = keyof typeof labels
const variant = z.array(text).min(1)
const options = z.array(text).min(2).refine(unique, 'Варианты должны отличаться')
const ix = z.int().nonnegative()
const rubric = z.object({
  title: text,
  weight: z.int().positive(),
  groups: z.array(variant).optional(),
  phrases: variant.optional(),
  nodes: variant.optional(),
  forbid: z.boolean().optional(),
  tokens: variant.optional(),
  params: z.array(text).optional(),
  scope: text.optional(),
})
const base = z.object({
  id,
  topic: id,
  origin: z.object({ kind: z.enum(['test', 'topic', 'exercise']), number: z.int().positive() }).optional(),
  prompt: text,
  explanation: text.or(z.literal('')),
  hint: text.or(z.literal('')),
  difficulty: z.enum(['Базовый', 'Средний', 'Сложный']),
  image: z.object({ src: text.regex(/^(?!.*\.\.)[\w/.-]+$/), alt: text }).optional(),
  table: z.array(variant).min(1).optional(),
  snippet: text.optional(),
  points: z.int().positive().optional(),
})
export const questionSchema = z
  .discriminatedUnion('type', [
    base.extend({ type: z.literal('single'), options, answer: ix }),
    base.extend({ type: z.literal('multiple'), options, answer: z.array(ix).min(2) }),
    base.extend({ type: z.literal('boolean'), answer: z.boolean() }),
    base.extend({ type: z.literal('short'), answer: variant }),
    base.extend({ type: z.literal('output'), answer: variant, snippet: text }),
    base.extend({
      type: z.literal('gaps'),
      template: text,
      answer: z.array(variant).min(1),
      exact: z.boolean().optional(),
    }),
    base.extend({ type: z.literal('order'), answer: options }),
    base.extend({ type: z.literal('match'), answer: z.array(z.tuple([text, text])).min(2) }),
    base.extend({
      type: z.literal('essay'),
      answer: text,
      criteria: z.array(rubric),
      mistakes: z.array(text).optional(),
    }),
    base.extend({
      type: z.literal('java'),
      alternative: z
        .object({
          prompt: text,
          hint: text,
          explanation: text,
          snippet: text.optional(),
          options,
          answer: ix,
        })
        .refine((v) => v.answer < v.options.length)
        .optional(),
      answer: text,
      starter: z.string(),
      wrap: z.enum(['none', 'class', 'method']),
      className: text.regex(/^[A-Za-z_$][\w$]*$/).optional(),
      criteria: z.array(rubric),
    }),
  ])
  .superRefine((q, c) => {
    const fail = (message: string) => c.addIssue({ code: 'custom', message })
    if (!q.id.startsWith('mine-') && (!q.hint || !q.explanation || (q.type === 'java' && !q.criteria.length)))
      fail('Проверьте подсказку, пояснение и критерии')
    if (q.type === 'single' && q.answer >= q.options.length) fail('Нет такого варианта')
    if (
      q.type === 'multiple' &&
      (new Set(q.answer).size !== q.answer.length || q.answer.some((i) => i >= q.options.length))
    )
      fail('Проверьте номера вариантов')
    if (q.type === 'match' && (!unique(q.answer.map((a) => a[0])) || !unique(q.answer.map((a) => a[1]))))
      fail('Пары должны быть уникальны')
    if (q.type === 'gaps' && q.template.split('___').length - 1 !== q.answer.length)
      fail('Количество пропусков и ответов отличается')
    if (q.image?.src.startsWith('/')) fail('Укажите относительный путь к изображению')
    if (q.type === 'java' && q.criteria.some((k) => !k.nodes)) fail('Укажите узлы синтаксического дерева')
    if (q.type === 'essay' && q.criteria.some((k) => !k.groups?.length && !k.phrases))
      fail('Укажите группы слов или фразы')
    if (q.table?.some((row) => row.length !== q.table![0].length)) fail('Разная ширина строк таблицы')
  })
export type Question = z.infer<typeof questionSchema>
export type Subject = z.infer<typeof subjectSchema>
export type Exam = Subject['exam']
export const bankSchema = z.object({ version: z.literal(1), questions: z.array(questionSchema).min(1) })
export function readCatalog(manifest: unknown, read: (path: string) => unknown) {
  const ids = registry.parse(manifest).subjects
  const subjects: Subject[] = [],
    questions: Question[] = []
  for (const key of ids) {
    const s = subjectSchema.parse(read(key + '/subject.json'))
    const bank = bankSchema.parse(read(key + '/questions.json')).questions
    if (
      s.id !== key ||
      s.exam.count > bank.length ||
      bank.some((q) => !s.topics.some((t) => t.id === q.topic))
    )
      throw Error('Проверьте идентификатор, темы и объём экзамена в ' + key)
    subjects.push(s)
    questions.push(...bank)
  }
  if (!unique([...ids, ...subjects.flatMap((s) => s.topics.map((t) => t.id)), ...questions.map((q) => q.id)]))
    throw Error('Идентификаторы должны быть уникальны')
  return { subjects, questions }
}
