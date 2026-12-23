import { parser } from '@lezer/java'
import type { Question } from '../data/schema'
import { choices, points, type Value, type Grade } from '../model'
type Essay = Extract<Question, { type: 'essay' }>
type Java = Extract<Question, { type: 'java' }>
export type Review = {
  checks: { title: string; weight: number; ok: boolean }[]
  issues: string[]
  syntax: string[]
}
const normalize = (t: string) =>
  t
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
const plain = (t: string) => t.trim().replace(/\s+/g, ' ')
function close(word: string, fragment: string) {
  const key = normalize(fragment)
  if (word.startsWith(key)) return true
  if (key.length < 5 || word.length < key.length - 1) return false
  // Ограничиваем поиск одной заменой, вставкой или пропуском в основе.
  let i = 0
  while (i < key.length && key[i] === word[i]) i++
  return (
    word.slice(i + 1).startsWith(key.slice(i + 1)) ||
    word.slice(i + 1).startsWith(key.slice(i)) ||
    word.slice(i).startsWith(key.slice(i + 1))
  )
}
export function reviewText(q: Essay, text: string): Review {
  const all = normalize(text)
  const issues = (q.mistakes || [])
    .filter((m) => all.includes(normalize(m)))
    .map((m) => 'Возможное противоречие «' + m + '»')
  const clauses = text
    .split(/(?:[.!?;]+(?=\s|$)|\n+|,\s*(?:но|а)\s+)/i)
    .map((s) => normalize(s).split(' ').filter(Boolean))
  let negated = false
  const checks = q.criteria.map(({ title, weight, groups, phrases }) => {
    let hasNegation = false
    const ok = clauses.some((words) =>
      words.some((_, i) => {
        const window = words.slice(i, i + 16)
        // An explicitly accepted phrase may itself contain a negation.
        const phrase = phrases?.some((p) =>
          (' ' + window.join(' ') + ' ').startsWith(' ' + normalize(p) + ' '),
        )
        if (phrase && !['не', 'нет', 'никогда'].includes(words[i - 1])) return true
        const hit = groups?.every((g) => g.some((f) => window.some((w) => close(w, f))))
        if (!hit) return false
        if (
          words.slice(Math.max(0, i - 3), i + 16).some((w) => ['не', 'нет', 'без', 'никогда'].includes(w))
        ) {
          hasNegation = true
          return false
        }
        return true
      }),
    )
    if (!ok && hasNegation) negated = true
    return { title, weight, ok }
  })
  if (negated) issues.push('Найдено отрицание рядом с критерием. Проверьте смысл.')
  if (all.split(' ').length < 5 || new Set(all.split(' ')).size < 4)
    issues.push('Ответ слишком краток для надёжной проверки.')
  return { checks, issues, syntax: [] }
}
// Расширение для отдельной среды исполнения. Статический анализ не вызывает исполнитель.
export interface JavaRunner {
  run(source: string): Promise<{ output: string; diagnostics: string[] }>
}
export function reviewJava(q: Java, source: string): Review {
  const before =
    q.wrap === 'none'
      ? ''
      : 'class ' + (q.className || 'Exercise') + ' {\n' + (q.wrap === 'method' ? 'void task() {\n' : '')
  const code = before + source + (q.wrap === 'none' ? '' : q.wrap === 'method' ? '\n}\n}' : '\n}')
  const tree = parser.parse(code)
  const syntax: string[] = [],
    checks = q.criteria.map((r) => ({ title: r.title, weight: r.weight, ok: !!r.forbid }))
  tree.iterate({
    enter(ref) {
      const node = ref.node
      if (ref.type.isError) {
        const line = Math.min(
          source.split('\n').length,
          code.slice(before.length, ref.from).split('\n').length,
        )
        const part = code.slice(ref.from, ref.to).slice(0, 20)
        syntax.push(
          'Строка ' +
            line +
            ' · ' +
            (part ? 'Неожиданный фрагмент «' + part + '»' : 'Пропуск или незавершённая конструкция'),
        )
      }
      if (ref.from < before.length || ref.to > before.length + source.length) return
      q.criteria.forEach((rule, i) => {
        if (!rule.nodes?.includes(ref.name)) return
        if (rule.scope) {
          let parent = node.parent
          while (parent && parent.name !== rule.scope) parent = parent.parent
          if (!parent || parent.from < before.length) return
        }
        if (rule.params) {
          const ps = node.getChild('FormalParameters')
          if (!ps) return
          const types = ps.getChildren('FormalParameter').map((p) => {
            const type =
              p.getChild('ArrayType') ||
              p.getChild('PrimitiveType') ||
              p.getChild('TypeName') ||
              p.getChild('GenericType')
            return type ? code.slice(type.from, type.to).replace(/\s+/g, '') : ''
          })
          if (JSON.stringify(types) !== JSON.stringify(rule.params)) return
        }
        const tokens: string[] = []
        const cursor = node.cursor()
        do {
          if (cursor.from >= node.to || cursor.to > node.to) break
          if (cursor.name.endsWith('Comment')) continue
          if (cursor.node.firstChild === null) tokens.push(code.slice(cursor.from, cursor.to))
        } while (cursor.next())
        if (rule.tokens?.some((t) => !tokens.includes(t))) return
        checks[i].ok = !rule.forbid
      })
    },
  })
  return { checks, issues: [], syntax: [...new Set(syntax)] }
}
export const review = (q: Essay | Java, v: string) =>
  q.type === 'java' ? reviewJava(q, v) : reviewText(q, v)
export function score(q: Question, v: Value) {
  const text = typeof v === 'string' ? v : '',
    arr = Array.isArray(v) ? v : []
  let ratio: number
  switch (q.type) {
    case 'single':
      ratio = Number(text === String(q.answer))
      break
    case 'boolean':
      ratio = Number(text === (q.answer ? '0' : '1'))
      break
    case 'multiple': {
      const selected = new Set(arr)
      const hits = q.answer.filter((i) => selected.has(String(i))).length
      ratio = Math.max(0, (2 * hits - selected.size) / q.answer.length)
      break
    }
    case 'short':
      ratio = Number(
        q.answer.some(
          (a) => plain(a).toLowerCase().replace(/ё/g, 'е') === plain(text).toLowerCase().replace(/ё/g, 'е'),
        ),
      )
      break
    case 'output':
      ratio = Number(q.answer.some((a) => a.trim() === text.trim()))
      break
    case 'order':
      ratio = Number(arr.length === q.answer.length && arr.every((v, i) => v === String(i)))
      break
    case 'match':
      ratio = q.answer.filter((_, i) => arr[i] === String(i)).length / q.answer.length
      break
    case 'gaps':
      ratio =
        q.answer.filter((a, i) =>
          a.some((t) => (q.exact ? t === (arr[i] || '').trim() : normalize(t) === normalize(arr[i] || ''))),
        ).length / q.answer.length
      break
    case 'java':
    case 'essay':
      return null
  }
  const result: Grade = ratio === 1 ? 'correct' : ratio > 0 ? 'partial' : 'wrong'
  return { result, points: Math.round(points(q) * ratio * 100) / 100 }
}
export function describe(q: Question, value?: Value) {
  const list = choices(q)
  const arr = Array.isArray(value) ? value : []
  if (value !== undefined) {
    if (q.type === 'order' || q.type === 'multiple')
      return arr.map((i) => list[+i]).join(q.type === 'order' ? ' → ' : ', ')
    if (q.type === 'match')
      return q.answer.map(([l], i) => l + ' — ' + (arr[i] ? list[+arr[i]] : '…')).join('\n')
    if (q.type === 'gaps') return arr.map((s) => s || '…').join(' · ')
    if (list.length) return list[Number(value)]
    return String(value)
  }
  switch (q.type) {
    case 'single':
      return list[q.answer]
    case 'boolean':
      return q.answer ? 'Верно' : 'Неверно'
    case 'multiple':
      return q.answer.map((i) => list[i]).join(', ')
    case 'match':
      return q.answer.map((pair) => pair.join(' — ')).join('\n')
    case 'order':
      return q.answer.join(' → ')
    case 'gaps': {
      let i = 0
      return q.template.replace(/___/g, () => q.answer[i++][0])
    }
    case 'short':
    case 'output':
      return q.answer[0]
    default:
      return q.answer
  }
}
