import { useState, type FormEvent } from 'react'
import { Plus, X, ChevronDown } from 'lucide-react'
import { IconButton, Modal } from '../ui'
import { labels, questionSchema, type Kind, type Question, type Subject } from '../data/schema'
import { personalId } from '../data/personal'

type Props = {
  subject: Subject
  topic: string
  initial?: Question
  copy: boolean
  close: () => void
  save: (q: Question, next: boolean, newTopic?: string) => Promise<void>
  busy: boolean
  error: string
}
const kinds: Kind[] = [
  'short',
  'single',
  'multiple',
  'boolean',
  'essay',
  'gaps',
  'order',
  'match',
  'output',
  'java',
]
const lines = (s: string) =>
  s
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
function textAnswer(q?: Question) {
  if (!q) return ''
  switch (q.type) {
    case 'short':
    case 'order':
      return q.answer.join('\n')
    case 'output':
      return q.answer[0]
    case 'essay':
    case 'java':
      return q.answer
    case 'gaps':
      return q.answer.map((x) => x[0]).join('\n')
    default:
      return ''
  }
}
export function QuestionForm({ subject, topic, initial: q, copy, close, save, busy, error }: Props) {
  const [kind, choose] = useState<Kind>(q?.type || 'short')
  const [section, select] = useState(
    q?.topic || topic || subject.topics.find((t) => t.title === 'Без темы')?.id || '',
  )
  const [newTopic, name] = useState('')
  const [prompt, ask] = useState(q?.prompt || ''),
    [answer, respond] = useState(textAnswer(q))
  const [options, change] = useState(q && 'options' in q ? q.options : ['', ''])
  const [right, mark] = useState<number[]>(
    q?.type === 'single' ? [q.answer] : q?.type === 'multiple' ? q.answer : [],
  )
  const [pairs, pair] = useState<string[][]>(
    q?.type === 'match'
      ? q.answer
      : [
          ['', ''],
          ['', ''],
        ],
  )
  const [truth, decide] = useState(q?.type === 'boolean' ? String(q.answer) : '')
  const [template, fill] = useState(q?.type === 'gaps' ? q.template : '')
  const [snippet, code] = useState(q?.snippet || ''),
    [starter, start] = useState(q?.type === 'java' ? q.starter : '')
  const [difficulty, level] = useState(q?.difficulty || 'Средний')
  const [points, weigh] = useState(String(q?.points || 1)),
    [hint, suggest] = useState(q?.hint || ''),
    [explanation, explain] = useState(q?.explanation || '')
  const [issue, warn] = useState('')
  const choices = kind === 'single' || kind === 'multiple'
  const open =
    kind === 'short' ||
    kind === 'essay' ||
    kind === 'java' ||
    kind === 'output' ||
    kind === 'order' ||
    kind === 'gaps'
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const next = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'next'
    const id = q && !copy ? q.id : personalId()
    const topic = section && section !== 'new' ? section : personalId()
    if (section === 'new' && !newTopic.trim()) return warn('Введите название новой темы.')
    if (!prompt.trim()) return warn('Введите вопрос.')
    if (open && !answer.trim()) return warn('Заполните ответ.')
    if (points && (!Number.isSafeInteger(Number(points)) || Number(points) < 1))
      return warn('Укажите целое число баллов от 1.')
    const base = {
      id,
      topic,
      prompt,
      hint,
      explanation,
      difficulty,
      points: Number(points || 1),
      snippet: snippet.trim() || undefined,
      type: kind,
    }
    let details: object
    switch (kind) {
      case 'single':
      case 'multiple':
        if (options.some((x) => !x.trim())) return warn('Заполните все варианты или уберите пустые строки.')
        if (new Set(options.map((x) => x.trim())).size !== options.length)
          return warn('Варианты ответа должны отличаться.')
        if (kind === 'single' ? right.length !== 1 : right.length < 2)
          return warn(
            kind === 'single' ? 'Отметьте верный вариант.' : 'Отметьте не менее двух верных вариантов.',
          )
        details = { options, answer: kind === 'single' ? right[0] : right }
        break
      case 'boolean':
        if (!truth) return warn('Выберите верное утверждение.')
        details = { answer: truth === 'true' }
        break
      case 'match':
        if (pairs.some((row) => row.some((v) => !v.trim()))) return warn('Заполните обе стороны каждой пары.')
        details = { answer: pairs }
        break
      case 'gaps':
        if (template.split('___').length - 1 !== lines(answer).length)
          return warn('Каждому пропуску ___ должна соответствовать одна строка ответа.')
        details = { template, answer: lines(answer).map((v) => [v]), exact: true }
        break
      case 'order':
        if (lines(answer).length < 2) return warn('Укажите хотя бы два элемента на отдельных строках.')
        details = { answer: lines(answer) }
        break
      case 'short':
        details = { answer: lines(answer) }
        break
      case 'output':
        if (!snippet.trim()) return warn('Добавьте код программы.')
        details = { answer: [answer] }
        break
      case 'essay':
        details = { answer, criteria: [] }
        break
      case 'java':
        details = { answer, starter, wrap: 'none', criteria: [] }
        break
    }
    // Shared bank questions can have grading rules and alternative answers beyond the basic form.
    if (q?.type === kind) {
      if (q.type === 'java' && q.answer === answer && q.starter === starter)
        details = {
          ...details,
          criteria: q.criteria,
          wrap: q.wrap,
          className: q.className,
          alternative: q.alternative,
        }
      if (q.type === 'essay' && q.answer === answer)
        details = { ...details, criteria: q.criteria, mistakes: q.mistakes }
      if (q.type === 'output' && q.answer[0] === answer) details = { ...details, answer: q.answer }
      if (q.type === 'gaps' && q.template === template && textAnswer(q) === answer)
        details = { ...details, answer: q.answer, exact: q.exact }
    }
    const parsed = questionSchema.safeParse({ ...base, ...details, table: q?.table })
    if (!parsed.success)
      return warn(
        kind === 'match'
          ? 'Значения в каждом столбце должны отличаться.'
          : 'Проверьте заполнение полей и уникальность вариантов.',
      )
    warn('')
    void save(parsed.data, next, section === 'new' ? newTopic.trim() : section ? undefined : 'Без темы')
  }
  return (
    <Modal title={copy ? 'Копия вопроса' : q ? 'Изменить вопрос' : 'Новый вопрос'} close={close}>
      <form className="stack material-form" onSubmit={submit} onChange={() => warn('')}>
        <p className="purple">{subject.title}</p>
        <div className="form-grid">
          <label>
            Тема
            <select aria-label="Тема" value={section} onChange={(e) => select(e.target.value)}>
              {!subject.topics.some((t) => t.title === 'Без темы') && <option value="">Без темы</option>}
              {subject.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
              <option value="new">+ Новая тема</option>
            </select>
          </label>
          <label>
            Тип задания
            <select
              aria-label="Тип задания"
              value={kind}
              onChange={(e) => {
                const type = e.target.value as Kind
                choose(type)
                if (type === 'single') mark(right.slice(0, 1))
              }}
            >
              {kinds.map((t) => (
                <option key={t} value={t}>
                  {labels[t]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {section === 'new' && (
          <label>
            Название темы
            <input maxLength={160} value={newTopic} onChange={(e) => name(e.target.value)} />
          </label>
        )}
        <label>
          Вопрос
          <textarea
            rows={2}
            aria-label="Вопрос"
            placeholder="Что нужно вспомнить?"
            value={prompt}
            onChange={(e) => ask(e.target.value)}
          />
        </label>
        {kind === 'output' && (
          <label>
            Код программы
            <textarea className="font-mono" value={snippet} onChange={(e) => code(e.target.value)} />
          </label>
        )}
        {kind === 'gaps' && (
          <label>
            Текст с пропусками
            <textarea
              placeholder="Столица Италии — ___."
              value={template}
              onChange={(e) => fill(e.target.value)}
            />
          </label>
        )}
        {open && (
          <div>
            <label>
              {kind === 'order'
                ? 'Элементы в правильном порядке'
                : kind === 'output'
                  ? 'Точный вывод программы'
                  : kind === 'gaps'
                    ? 'Ответы по порядку'
                    : 'Ответ'}
              <textarea
                rows={kind === 'java' || kind === 'essay' ? 5 : 2}
                value={answer}
                onChange={(e) => respond(e.target.value)}
                placeholder={kind === 'short' ? 'Правильный ответ' : undefined}
              />
            </label>
            <p>
              {kind === 'short'
                ? 'Если подходят несколько ответов, напишите каждый с новой строки.'
                : kind === 'order' || kind === 'gaps'
                  ? 'Каждый элемент с новой строки.'
                  : kind === 'essay' || kind === 'java'
                    ? 'Этот образец будет показан для самопроверки.'
                    : ''}
            </p>
          </div>
        )}
        {choices && (
          <div className="stack plan-summary">
            <p>
              {kind === 'multiple'
                ? 'Отметьте минимум два правильных варианта.'
                : 'Отметьте правильный вариант.'}
            </p>
            {options.map((v, i) => (
              <div className="row w-full" key={i}>
                <input
                  type={kind === 'single' ? 'radio' : 'checkbox'}
                  name="correct"
                  checked={right.includes(i)}
                  aria-label={'Верный вариант ' + (i + 1)}
                  onChange={() =>
                    mark(
                      kind === 'single'
                        ? [i]
                        : right.includes(i)
                          ? right.filter((n) => n !== i)
                          : [...right, i],
                    )
                  }
                />
                <input
                  aria-label={'Вариант ' + (i + 1)}
                  placeholder={'Вариант ' + (i + 1)}
                  value={v}
                  onChange={(e) => change(options.map((s, j) => (j === i ? e.target.value : s)))}
                />
                <IconButton
                  icon={X}
                  label={'Убрать вариант ' + (i + 1)}
                  disabled={options.length <= 2}
                  click={() => {
                    change(options.filter((_, j) => i !== j))
                    mark(right.filter((n) => n !== i).map((n) => (n > i ? n - 1 : n)))
                  }}
                />
              </div>
            ))}
            <button type="button" className="link" onClick={() => change([...options, ''])}>
              <Plus />
              Добавить вариант
            </button>
          </div>
        )}
        {kind === 'boolean' && (
          <label>
            Ответ
            <select value={truth} onChange={(e) => decide(e.target.value)}>
              <option value="">Выберите ответ</option>
              <option value="true">Верно</option>
              <option value="false">Неверно</option>
            </select>
          </label>
        )}
        {kind === 'match' && (
          <div className="stack plan-summary">
            <p>Укажите правильные пары. При запуске варианты перемешаются.</p>
            {pairs.map((row, i) => (
              <div key={i} className="row w-full">
                {row.map((v, j) => (
                  <input
                    key={j}
                    aria-label={'Пара ' + (i + 1) + ' · ' + (j + 1)}
                    placeholder={j ? 'Значение' : 'Понятие'}
                    value={v}
                    onChange={(e) =>
                      pair(
                        pairs.map((r, n) => (n === i ? r.map((x, k) => (k === j ? e.target.value : x)) : r)),
                      )
                    }
                  />
                ))}
                <IconButton
                  label={'Убрать пару ' + (i + 1)}
                  icon={X}
                  disabled={pairs.length <= 2}
                  click={() => pair(pairs.filter((_, n) => n !== i))}
                />
              </div>
            ))}
            <button type="button" className="link" onClick={() => pair([...pairs, ['', '']])}>
              <Plus />
              Добавить пару
            </button>
          </div>
        )}
        <details className="plan-options">
          <summary>
            <ChevronDown size={16} />
            Дополнительные параметры
          </summary>
          <div className="stack mt-3">
            <div className="form-grid">
              <label>
                Сложность
                <select value={difficulty} onChange={(e) => level(e.target.value as Question['difficulty'])}>
                  {['Базовый', 'Средний', 'Сложный'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Баллы
                <input
                  type="number"
                  min={1}
                  placeholder="1"
                  value={points}
                  onChange={(e) => weigh(e.target.value)}
                />
              </label>
            </div>
            <label>
              Подсказка
              <input value={hint} onChange={(e) => suggest(e.target.value)} />
            </label>
            <label>
              Объяснение
              <textarea value={explanation} onChange={(e) => explain(e.target.value)} />
            </label>
            {kind !== 'output' && (
              <label>
                Фрагмент кода
                <textarea className="font-mono" value={snippet} onChange={(e) => code(e.target.value)} />
              </label>
            )}
            {kind === 'java' && (
              <label>
                Начальный код
                <textarea className="font-mono" value={starter} onChange={(e) => start(e.target.value)} />
              </label>
            )}
          </div>
        </details>
        {(issue || error) && (
          <p role="alert" className="red">
            {issue || error}
          </p>
        )}
        <div className="wrap">
          <button className="primary" type="submit" disabled={busy}>
            Сохранить
          </button>
          {(!q || copy) && (
            <button className="secondary" disabled={busy} type="submit" value="next">
              Сохранить и создать следующий
            </button>
          )}
        </div>
      </form>
    </Modal>
  )
}
