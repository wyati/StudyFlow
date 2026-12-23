import { normalized, personalId } from '../data/personal'
import { questionSchema, type Question } from '../data/schema'
import { points as score } from '../model'

export type Row = {
  line: number
  prompt: string
  answer: string
  options: string
  topic: string
  subject: string
  hint: string
  explanation: string
  difficulty: string
  points: string
  kind: string
  native?: Question
  issue?: string
}
export type Batch = { rows: Row[]; title?: string }
export type Line = { text: string; line: number; red?: boolean; list?: string }
function empty(line: number): Row {
  return {
    line,
    prompt: '',
    answer: '',
    options: '',
    topic: '',
    subject: '',
    hint: '',
    explanation: '',
    difficulty: '',
    points: '',
    kind: '',
  }
}
const fields: Record<string, keyof Omit<Row, 'line' | 'native' | 'issue'>> = {
  вопрос: 'prompt',
  ответ: 'answer',
  ответы: 'answer',
  'правильный ответ': 'answer',
  'правильные ответы': 'answer',
  тема: 'topic',
  предмет: 'subject',
  подсказка: 'hint',
  объяснение: 'explanation',
  пояснение: 'explanation',
  сложность: 'difficulty',
  балл: 'points',
  баллы: 'points',
  тип: 'kind',
  варианты: 'options',
}
function field(name: string) {
  const key = normalized(name)
  return Object.hasOwn(fields, key) ? fields[key] : undefined
}
const marker = /^([а-яa-z]|\d+)[.)]\s*(.+)$/iu
function indexOfLabel(s: string) {
  const key = normalized(s).replace(/[.)]$/, '')
  if (/^\d+$/.test(key)) return Number(key) - 1
  return key.length === 1
    ? Math.max('абвгдежзийклмнопрстуфхцчшщъыьэюя'.indexOf(key), 'abcdefghijklmnopqrstuvwxyz'.indexOf(key))
    : -1
}
export function parseLines(lines: Line[]): Batch {
  const rows: Row[] = []
  let topic = '',
    subject = '',
    current: Row | undefined,
    marked: number[] = [],
    options: string[] = [],
    optionList = '',
    questionList = ''
  function finish() {
    if (!current) return
    if (options.length) current.options = options.join('\n')
    if (marked.length) {
      const keys = marked.map((i) => i + 1).join(', ')
      if (!current.answer) current.answer = keys
      else if (JSON.stringify(resolveChoices(current.answer, options)) !== JSON.stringify(marked))
        current.issue = 'Цвет и строка ответа расходятся. Уточните ответ.'
    }
    rows.push(current)
    marked = []
    options = []
    current = undefined
    optionList = ''
    questionList = ''
  }
  function start(line: Line, prompt: string) {
    finish()
    current = { ...empty(line.line), topic, subject, prompt }
    questionList = line.list || ''
  }
  for (const [index, line] of lines.entries()) {
    const s = line.text.trim()
    if (!s) {
      if (current?.answer || marked.length) finish()
      continue
    }
    const meta = s.match(/^([^:]{1,35}):\s*(.*)$/u)
    const key = meta && field(meta[1])
    if (meta && key) {
      const v = meta[2].trim()
      if (key === 'subject' || key === 'topic') {
        if (current && (current.answer || marked.length)) finish()
        if (key === 'subject') subject = v
        else topic = v
        if (current) current[key] = v
      } else if (key === 'prompt') start(line, v)
      else {
        if (!current) current = { ...empty(line.line), topic, subject }
        if (key === 'options') options = v.split('|').map((t) => t.trim())
        else current[key] = current[key] ? current[key] + (key === 'answer' ? ', ' : '\n') + v : v
      }
      continue
    }
    const m = s.match(marker)
    // A numbered question can itself look like the next choice of the preceding list.
    const newBlock =
      m && /^\d/.test(m[1]) && options.length >= 2 && /^[1аa][.)]/iu.test(lines[index + 1]?.text.trim() || '')
    const manual = m && !newBlock && indexOfLabel(m[1]) === options.length
    const auto = line.list && line.list !== questionList && (!optionList || optionList === line.list)
    if (current && !current.answer && (auto || manual || /^[-•*]\s+/.test(s))) {
      if (line.list) optionList = line.list
      if (line.red || s.startsWith('*')) marked.push(options.length)
      options.push(auto ? s : m ? m[2] : s.slice(1).trim())
    } else if (current && !m && !line.list && !current.answer && !options.length && line.red) {
      current.answer = s
    } else if (
      current &&
      !m &&
      !line.list &&
      !current.answer &&
      !options.length &&
      !current.prompt.endsWith('?') &&
      !s.endsWith('?')
    ) {
      current.prompt += '\n' + s
    } else start(line, m && /^\d/.test(m[1]) ? m[2] : s)
  }
  finish()
  return { rows }
}
export const parseText = (text: string) =>
  parseLines(text.split(/\r\n?|\n/).map((text, i) => ({ line: i + 1, text })))

export function parseTable(table: { line: number; cells: string[] }[]): Batch {
  const header = table[0]?.cells || []
  const keys = header.map(field)
  if (!keys.includes('prompt') || !keys.includes('answer'))
    throw Error('На первом листе нужны столбцы «Вопрос» и «Ответ». Скачайте пример Excel.')
  const columns: number[] = []
  header.forEach((v, i) => {
    const m = normalized(v).match(/^(?:вариант\s*)?([a-zа-я]|\d+)[.)]?$/u)
    if (m) {
      const at = indexOfLabel(m[1])
      if (at < 0 || at >= 50 || columns[at] !== undefined)
        throw Error('Проверьте нумерацию вариантов в первой строке.')
      columns[at] = i
    }
  })
  const rows = table.slice(1).map(({ line, cells }) => {
    const row = empty(line)
    keys.forEach((key, i) => {
      if (key) row[key] = cells[i]?.trim() || ''
    })
    if (columns.length) {
      const list = Array.from(columns, (c) => cells[c]?.trim() || '')
      while (list.length && !list.at(-1)) list.pop()
      row.options = list.join('\n')
    } else row.options = row.options.split('|').join('\n')
    return row
  })
  return { rows }
}

function resolveChoices(answer: string, options: string[]) {
  const get = (s: string) => {
    const i = indexOfLabel(s)
    if (i >= 0 && i < options.length) return i
    return options.findIndex((opt) => normalized(opt) === normalized(s))
  }
  const exact = get(answer)
  const parts = exact >= 0 ? [exact] : answer.split(/[,;|]/).map(get)
  return [...new Set(parts)].sort((a, b) => a - b)
}
const difficulties = new Map([
  ['базовый', 'Базовый'],
  ['легкий', 'Базовый'],
  ['средний', 'Средний'],
  ['сложный', 'Сложный'],
])
const kinds = new Map([
  ['один вариант', 'single'],
  ['несколько вариантов', 'multiple'],
  ['верно или неверно', 'boolean'],
  ['короткий ответ', 'short'],
  ['развернутый ответ', 'essay'],
])
export function validate(row: Row): { q?: Question; error?: string } {
  if (row.issue) return { error: row.issue }
  if (!row.prompt.trim()) return { error: 'Добавьте текст вопроса.' }
  if (row.topic.trim().length > 160) return { error: 'Сократите тему до 160 символов.' }
  const difficulty = difficulties.get(normalized(row.difficulty || 'Средний'))
  if (!difficulty) return { error: 'Сложность — базовый, средний или сложный.' }
  const points = Number(row.points || 1)
  if (!Number.isSafeInteger(points) || points < 1)
    return { error: 'Баллы должны быть целым положительным числом.' }
  const base = {
    ...row.native,
    id: 'mine-preview',
    topic: 'mine-topic',
    prompt: row.prompt,
    hint: row.hint.trim(),
    explanation: row.explanation.trim(),
    difficulty,
    points,
  }
  let value: unknown = base
  if (!row.native) {
    const answer = row.answer.trim(),
      options = row.options.trim()
        ? row.options
            .replace(/\s+$/, '')
            .split('\n')
            .map((s) => s.trim())
        : []
    if (!answer) return { error: 'Укажите правильный ответ.' }
    const key = normalized(row.kind)
    const kind = kinds.get(key) || key
    const yn = normalized(answer)
    const bool = ['верно', 'неверно', 'true', 'false'].includes(yn)
    if (options.length) {
      if (
        options.length < 2 ||
        options.includes('') ||
        new Set(options.map(normalized)).size !== options.length
      )
        return { error: 'Нужны хотя бы два разных варианта без пропусков.' }
      const indices = resolveChoices(answer, options)
      if (indices.includes(-1))
        return { error: 'Ответ не найден среди вариантов. Укажите букву, номер или текст.' }
      const type = indices.length > 1 ? 'multiple' : 'single'
      if (kind && kind !== type) return { error: 'Проверьте тип и число правильных вариантов.' }
      value = { ...base, type, options, answer: type === 'single' ? indices[0] : indices }
    } else if (kind === 'essay') value = { ...base, type: 'essay', answer, criteria: [] }
    else if (kind === 'boolean' || (!kind && bool)) {
      if (!bool && !['да', 'нет'].includes(yn)) return { error: 'Укажите «Верно» или «Неверно».' }
      value = { ...base, type: 'boolean', answer: ['верно', 'true', 'да'].includes(yn) }
    } else if (!kind || kind === 'short')
      value = { ...base, type: 'short', answer: answer.split('|').map((s) => s.trim()) }
    else return { error: 'Проверьте поле «Тип» и варианты ответа.' }
  }
  const result = questionSchema.safeParse(value)
  return result.success ? { q: result.data } : { error: 'Проверьте заполнение вопроса и ответа.' }
}

export function exportSet(
  title: string,
  subject: string,
  questions: Question[],
  topicName: (id: string) => string,
) {
  const items = questions.map(({ id, topic, origin, image, ...question }) => ({
    topic: topicName(topic),
    question,
  }))
  return JSON.stringify({ format: 'StudyFlow', version: 1, title, subject, items }, null, 2)
}
export function parseSet(text: string): Batch {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw Error('Не удалось прочитать файл подборки.')
  }
  if (
    data?.format !== 'StudyFlow' ||
    data.version !== 1 ||
    !Array.isArray(data.items) ||
    typeof data.title !== 'string' ||
    typeof data.subject !== 'string'
  )
    throw Error('Нужна подборка StudyFlow версии 1.')
  if (data.items.length > 3000) throw Error('В одной подборке допускается до 3 000 вопросов.')
  return {
    title: data.title,
    rows: data.items.map((item: { question?: Question; topic?: string }, i: number) => {
      const row = {
        ...empty(i + 1),
        subject: data.subject,
        topic: typeof item?.topic === 'string' ? item.topic : '',
      }
      const q = questionSchema.safeParse({
        ...item?.question,
        id: personalId(),
        topic: 'mine-topic',
        origin: undefined,
        image: undefined,
      })
      if (!q.success) return { ...row, issue: 'Неверная структура задания. Проверьте исходную подборку.' }
      const { prompt, hint, explanation, difficulty } = q.data
      return { ...row, prompt, hint, explanation, difficulty, points: String(score(q.data)), native: q.data }
    }),
  }
}
