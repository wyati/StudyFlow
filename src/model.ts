import type { Reading } from './course'
import { scopeSchema } from './data/sources'
import { z } from 'zod'
import { blankAgenda, type Agenda } from './planner'
import { limits, type Kind, type Question, type Exam } from './data/schema'
export const modes = {
  learn: 'Обучение',
  practice: 'Тренировка',
  exam: 'Экзамен',
  errors: 'Работа над ошибками',
  cards: 'Карточки',
}
export type Mode = keyof typeof modes
const grade = z.enum(['correct', 'partial', 'wrong'])
export type Grade = z.infer<typeof grade>
const value = z.union([z.string(), z.array(z.string())])
export type Value = z.infer<typeof value>
const answer = z.object({
  value: value.optional(),
  hint: z.boolean().optional(),
  flag: z.boolean().optional(),
  checked: z.boolean().optional(),
  result: grade.optional(),
  points: z.number().optional(),
  rating: z.number().optional(),
  offline: z.enum(['paper', 'oral']).optional(),
  flipped: z.boolean().optional(),
})
export type Answer = z.infer<typeof answer>
const dict = <T extends z.ZodType>(item: T) => z.record(z.string(), item)
const recipeSchema = z.object({
  topics: z.array(z.string()),
  types: z.array(
    z.enum(['single', 'multiple', 'boolean', 'short', 'essay', 'java', 'output', 'gaps', 'match', 'order']),
  ),
  origin: z.string(),
  scope: scopeSchema,
  minutes: z.number(),
  theory: z.number(),
  tasks: z.number(),
  javaOnly: z.boolean(),
  mix: z.boolean(),
  random: z.boolean(),
  weak: z.boolean(),
  fresh: z.boolean(),
  noCode: z.boolean(),
  n: z.union([z.number(), z.literal('all')]),
})
export const sessionSchema = z
  .object({
    id: z.string(),
    subject: z.string(),
    recipe: recipeSchema.optional(),
    labRevision: z.literal(2).optional(),
    strategy: z.enum(['adaptive', 'intensive', 'ticket', 'control']).optional(),
    control: z
      .object({ minutes: z.int().min(1).max(1440), costs: z.array(z.number().positive()) })
      .optional(),
    mode: z.enum(['learn', 'practice', 'exam', 'errors', 'cards']),
    ids: z.array(z.string()).min(1),
    pos: z.int().nonnegative(),
    answers: dict(answer),
    bugs: z.array(z.string()).optional(),
    labDrafts: dict(dict(answer)).optional(),
    alternate: z.array(z.string()).optional(),
    drafts: dict(answer).optional(),
    order: dict(z.array(z.int().nonnegative())),
    start: z.number(),
    updated: z.number(),
    elapsed: z.number(),
    deadline: z.number().optional(),
    exam: limits.optional(),
    submitted: z.number().optional(),
    end: z.number().optional(),
    source: z.string().optional(),
  })
  .refine(
    (s) => s.pos < s.ids.length && new Set(s.ids).size === s.ids.length && (s.mode !== 'exam' || !!s.exam),
  )
export type Session = z.infer<typeof sessionSchema>
export const eventSchema = z.object({
  session: z.string(),
  id: z.string(),
  subject: z.string(),
  date: z.number(),
  result: grade,
  hint: z.boolean(),
  rating: z.number().optional(),
})
export type Attempt = z.infer<typeof eventSchema>
export const preferences = z.object({
  swipes: z.boolean().default(true),
  hidden: z.array(z.string()).default([]),
  pinned: z.array(z.string()).default([]),
  subjectOrder: z.array(z.string()).default([]),
  theme: z.enum(['light', 'dark', 'system']).default('dark'),
  noCode: z.boolean().default(false),
  font: z.int().min(14).max(22),
  editor: z.int().min(12).max(24),
  shuffle: z.boolean(),
  mix: z.boolean(),
  animations: z.boolean(),
  auto: z.boolean(),
})
export const defaults = preferences.parse({
  font: 16,
  editor: 15,
  shuffle: true,
  mix: true,
  animations: true,
  auto: false,
})
export type Store = {
  readings: Record<string, Reading>
  agenda: Agenda
  version: 1
  settings: typeof defaults
  favorites: string[]
  sessions: Session[]
  events: Attempt[]
  exams: Record<string, Exam>
  collapsed: boolean
}
export const empty = (): Store => ({
  readings: {},
  agenda: blankAgenda(),
  version: 1,
  settings: defaults,
  favorites: [],
  sessions: [],
  events: [],
  exams: {},
  collapsed: false,
})
export type Setup = {
  previous?: Session
  strategy?: 'adaptive' | 'intensive' | 'ticket'
  scope?: import('./data/sources').Scope
  subject: string
  mode: Mode
  topic?: string
  ids?: string[]
  source?: string
  types?: Kind[]
}
export const points = (q: Question) =>
  q.points ?? (('criteria' in q && q.criteria.reduce((n, r) => n + r.weight, 0)) || 1)
export function shuffled<T>(a: T[], random = true) {
  const b = [...a]
  if (random)
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[b[i], b[j]] = [b[j], b[i]]
    }
  return b
}
export const choices = (q: Question) =>
  'options' in q
    ? q.options
    : q.type === 'boolean'
      ? ['Верно', 'Неверно']
      : q.type === 'match'
        ? q.answer.map((p) => p[1])
        : q.type === 'order'
          ? q.answer
          : []
export const self = (q: Question) => q.type === 'essay' || q.type === 'java'
export const done = (a?: Answer) =>
  !!a?.offline || (typeof a?.value === 'string' ? !!a.value.trim() : !!a?.value?.some((v) => v.trim()))
export const percent = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0)
export const duration = (ms: number) => {
  const s = Math.round(ms / 1000)
  return ms > 0 && !s
    ? '< 1 с'
    : s < 60
      ? s + ' с'
      : s < 3600
        ? Math.floor(s / 60) + ' мин'
        : Math.floor(s / 3600) + ' ч ' + (Math.floor(s / 60) % 60) + ' мин'
}
export const date = (n: number) =>
  new Date(n).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })
export const clock = (n: number) => {
  const s = Math.ceil(Math.max(0, n) / 1000)
  return [Math.floor(s / 60), s % 60].map((k) => String(k).padStart(2, '0')).join(':')
}
export const titles = {
  correct: 'Правильно',
  partial: 'Частично',
  wrong: 'Неправильно',
  skipped: 'Пропущено',
}
