import { z } from 'zod'
import type { Question } from './schema'
import { builtIn, type Collection } from './personal'

export const sourceTitles = {
  all: 'Все вопросы',
  base: 'Основной банк',
  mine: 'Мои вопросы',
  sets: 'Подборки',
}
export const scopeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.enum(['all', 'base', 'mine']) }),
  z.object({
    kind: z.literal('sets'),
    groups: z.array(z.string()),
    ids: z.array(z.string()),
    caption: z.string(),
  }),
])
export type Scope = z.infer<typeof scopeSchema>
export const allSources: Scope = { kind: 'all' }
export const caption = (s: Scope = allSources) =>
  s.kind === 'sets' ? s.caption || 'Подборки' : sourceTitles[s.kind]
export function selection(sets: Collection[], ids: string[]): Scope {
  const chosen = sets.filter((c) => ids.includes(c.id))
  return {
    kind: 'sets',
    groups: chosen.map((c) => c.id),
    ids: [...new Set(chosen.flatMap((c) => c.ids))],
    caption: chosen.map((c) => c.title).join(' · '),
  }
}
export function accepts(scope: Scope = allSources) {
  if (scope.kind === 'sets') {
    const ids = new Set(scope.ids)
    return (id: string) => ids.has(id)
  }
  return (id: string) => scope.kind === 'all' || builtIn(id) === (scope.kind === 'base')
}
export function scoped(qs: Question[], scope?: Scope) {
  const has = accepts(scope)
  return qs.filter((q) => has(q.id))
}
