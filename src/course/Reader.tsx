import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Bookmark, Check, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { shuffled } from '../model'
import { useApp } from '../context'
import { byId, questions } from '../data/catalog'
import { Bar, Header, Modal, Rich } from '../ui'
import { courseFor, webLessons, initial, lessons, scoreReading, type Reading } from './index'
import { linksFor, personalLessons } from './Links'
import content from './chapters'
import { WebPreview } from './WebPreview'
import type { Question } from '../data/schema'
import type { Lecture } from '../data/personal'
import './course.css'
type Chapter = (typeof content)[number]
type Entry = (typeof lessons)[number]
type Patch = (changes: Partial<Reading>) => void
export function useReading(id: string, subject: string) {
  const { data, set } = useApp()
  const record = data.readings[id] ?? initial(subject)
  const patch: Patch = (changes) =>
    set((d) => ({
      ...d,
      readings: {
        ...d.readings,
        [id]: { ...(d.readings[id] ?? initial(subject)), ...changes, updated: Date.now() },
      },
    }))
  return { record, patch }
}
export function Markable({
  part,
  text,
  record,
  patch,
}: {
  part: string
  text: string
  record: Reading
  patch: Patch
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const [range, choose] = useState<{ offset: number; text: string }>()
  function select() {
    const selection = window.getSelection()
    if (!selection?.rangeCount || !ref.current || selection.isCollapsed) return choose(undefined)
    const r = selection.getRangeAt(0)
    if (!ref.current.contains(r.commonAncestorContainer)) return choose(undefined)
    const before = r.cloneRange()
    before.selectNodeContents(ref.current)
    before.setEnd(r.startContainer, r.startOffset)
    choose({ offset: before.toString().length, text: r.toString() })
  }
  useEffect(() => {
    document.addEventListener('selectionchange', select)
    return () => document.removeEventListener('selectionchange', select)
  }, [])
  const marks = record.marks
    .filter((m) => m.part === part && text.slice(m.offset, m.offset + m.text.length) === m.text)
    .sort((a, b) => a.offset - b.offset)
  const chunks: ReactNode[] = []
  let pos = 0
  for (const m of marks) {
    if (m.offset < pos) continue
    chunks.push(
      text.slice(pos, m.offset),
      <mark
        key={m.offset}
        title="Снять выделение"
        onClick={() => patch({ marks: record.marks.filter((x) => x !== m) })}
      >
        {m.text}
      </mark>,
    )
    pos = m.offset + m.text.length
  }
  chunks.push(text.slice(pos))
  function save() {
    const m = range ?? { offset: 0, text }
    const start = m.offset,
      end = start + m.text.length
    const rest = record.marks.filter(
      (x) => x.part !== part || x.offset >= end || x.offset + x.text.length <= start,
    )
    patch({ marks: !range && marks.length ? rest : [...rest, { part, ...m }] })
    choose(undefined)
    window.getSelection()?.removeAllRanges()
  }
  return (
    <div className="markable" data-part={part}>
      <span ref={ref}>{chunks}</span>
      <button
        className={'row small ' + (marks.length ? 'purple' : 'muted')}
        onMouseDown={(e) => e.preventDefault()}
        onClick={save}
      >
        <Bookmark size={15} />
        {range ? 'Выделить фрагмент' : marks.length ? 'Снять выделение' : 'В избранное'}
      </button>
    </div>
  )
}
function Trace({ chapter: c }: { chapter: Chapter }) {
  const [variant, change] = useState(0),
    [step, move] = useState(0)
  const demo = c.demos[variant],
    line = demo.lines[step]
  return (
    <section className="stack trace">
      <div className="wrap">
        {c.demos.map((d, i) => (
          <button
            key={i}
            className={'chip ' + (i === variant ? 'selected' : '')}
            aria-pressed={i === variant}
            onClick={() => {
              change(i)
              move(0)
            }}
          >
            {d.title}
          </button>
        ))}
      </div>
      <div className="code-trace">
        {demo.lines.map(([code], i) => (
          <button
            key={i}
            className={i === step ? 'current' : ''}
            aria-current={i === step ? 'step' : undefined}
            onClick={() => move(i)}
          >
            <span>{i + 1}</span>
            <code>{code}</code>
          </button>
        ))}
      </div>
      {c.id.startsWith('web-') && <WebPreview id={c.id} variant={variant} step={step} />}
      <div className="step-explain" aria-live="polite">
        <div className="wrap">
          {line[2].split(' → ').map((v, i) => (
            <span key={i} className="row">
              {i > 0 && <ArrowRight size={16} />}
              {v}
            </span>
          ))}
        </div>
        <div>{line[1]}</div>
      </div>
      <div className="between wrap">
        <button className="secondary" disabled={!step} onClick={() => move(step - 1)}>
          <ChevronLeft size={16} />
          Назад
        </button>
        <span className="small">
          {step + 1} / {demo.lines.length}
        </span>
        {step < demo.lines.length - 1 ? (
          <button className="primary" onClick={() => move(step + 1)}>
            Следующий шаг
          </button>
        ) : (
          <button className="secondary" onClick={() => move(0)}>
            <RotateCcw size={15} />
            Сначала
          </button>
        )}
      </div>
    </section>
  )
}
const checks = ['predict', 'guided', 'solo', 'final']
function Challenge({
  chapter,
  index,
  record,
  patch,
}: {
  chapter: Chapter
  index: number
  record: Reading
  patch: Patch
}) {
  const { data } = useApp()
  const q = chapter.exercises[index],
    k = checks[index]
  const web = chapter.id.startsWith('web-')
  const [manual, type] = useState(!web && !data.settings.noCode && !matchMedia('(max-width: 760px)').matches)
  const [input, write] = useState(''),
    [selection, pick] = useState(-1),
    [tip, hint] = useState(false),
    [result, show] = useState<boolean>()
  const [order] = useState(() =>
    shuffled(
      q.options.map((_, i) => i),
      data.settings.mix,
    ),
  )
  const entry = !!q.code && manual
  const expected = q.options[q.correct]
  const compact = (s: string) =>
    JSON.stringify(
      s
        .trim()
        .replace(/;$/, '')
        .match(/"(?:[^"\\]|\\.)*"|[\w$]+|==|!=|[^\s]/g),
    )
  function check() {
    const ok = entry
      ? web
        ? input
            .trim()
            .toLowerCase()
            .replace(/^<([a-z]+)>$/, '$1') === expected.toLowerCase()
        : compact(input) === compact(expected)
      : selection === q.correct
    show(ok)
    patch({ results: { ...record.results, [k]: ok } })
  }
  function reset() {
    show(undefined)
    pick(-1)
    write('')
    hint(false)
  }
  return (
    <div className="stack exercise">
      <div className="between wrap">
        <h3>{['Проверка понимания', 'С опорой на пример', 'Самостоятельно', 'Контрольный вопрос'][index]}</h3>
        {record.results[k] && (
          <span className="row green">
            <Check size={16} />
            Решено
          </span>
        )}
      </div>
      <div>{q.label}</div>
      {q.code && (
        <>
          <pre>
            {q.code.replaceAll('___', () => (entry ? input || '___' : q.options[selection] || '___'))}
          </pre>
          <div className="wrap">
            {(web ? ['Выбрать ответ', 'Вписать ответ'] : ['Выбрать код', 'Вписать код']).map((name, i) => (
              <button
                key={i}
                className={'chip ' + (manual === !!i ? 'selected' : '')}
                aria-pressed={manual === !!i}
                onClick={() => {
                  reset()
                  type(!!i)
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </>
      )}
      {entry ? (
        <>
          <input
            aria-label={web ? 'Ответ вместо пропуска' : 'Код вместо пропуска'}
            autoCapitalize="off"
            autoComplete="off"
            spellCheck={false}
            placeholder="Только пропущенная часть"
            value={input}
            disabled={result !== undefined}
            onChange={(e) => write(e.target.value)}
          />
          <p className="small">
            {web
              ? 'Впишите только пропущенную часть. Регистр букв не важен.'
              : 'Сверяем фрагмент с образцом из урока. Другие способы решения могут отличаться.'}
          </p>
        </>
      ) : (
        order.map((i, position) => (
          <button
            key={i}
            disabled={result !== undefined}
            aria-pressed={selection === i}
            className={'option row ' + (selection === i ? 'chosen' : '')}
            onClick={() => pick(i)}
          >
            <span className="key">{position + 1}</span>
            <span>{q.options[i]}</span>
          </button>
        ))
      )}
      {q.tip &&
        (index === 1 || tip ? (
          <p className="orange">{q.tip}</p>
        ) : (
          result === undefined && (
            <button className="link" onClick={() => hint(true)}>
              Взять подсказку
            </button>
          )
        ))}
      {result === undefined ? (
        <button className="primary" disabled={entry ? !input.trim() : selection < 0} onClick={check}>
          Проверить
        </button>
      ) : (
        <div className="stack" role="status">
          <strong className={result ? 'green' : 'orange'}>
            {result ? 'Верно' : entry ? 'Фрагмент отличается от образца' : 'Разберём ответ'}
          </strong>
          {!result && (
            <div>
              Ответ — <code>{expected}</code>
            </div>
          )}
          <div>{q.explain}</div>
          <button className="link" onClick={reset}>
            Решить ещё раз
          </button>
        </div>
      )}
    </div>
  )
}
const tabs = ['Теория', 'Разбор', 'Практика', 'Проверка']
export function Reader({ lesson: l, action, part }: { lesson: Entry; action?: string; part?: string }) {
  const { go, setup, data } = useApp()
  const { record: r, patch } = useReading(l.id, l.subject)
  const { subject } = l,
    web = subject === 'web-design',
    coursePath = 'course/' + subject,
    lessons = courseFor(subject)!.lessons
  const c = content.find((ch) => ch.id === l.id)!
  const idx = lessons.indexOf(l),
    next = lessons[idx + 1],
    step = Math.min(3, r.step)
  const status = scoreReading(r)
  const [launch, ask] = useState(false)
  const ids = l.ids.filter((id) => byId[id].type !== 'essay')
  const mark = (part: string, text: string) => <Markable {...{ record: r, patch, part, text }} />
  const quiz = (index: number) => <Challenge key={index} chapter={c} {...{ index, record: r, patch }} />
  useEffect(() => {
    patch(action === 'brief' ? { brief: true, step: 0 } : action === 'mark' ? { brief: false, step: 0 } : {})
  }, [l.id, action])
  useEffect(() => {
    if (action === 'mark' && part && !step)
      document.querySelector('[data-part="' + CSS.escape(part) + '"]')?.scrollIntoView({ block: 'center' })
  }, [step, action, part, r.brief])
  function jump(i: number) {
    patch({ step: i })
    window.scrollTo(0, 0)
  }
  const exam = byId[l.ids.find((k) => k.endsWith('-exam')) || '']
  return (
    <div className="page reader">
      <Header title={l.title} back={coursePath}>
        <button className="link" onClick={() => go(coursePath + '/sheet')}>
          Шпаргалка
        </button>
      </Header>
      <div className="between wrap">
        <span className="small">
          {web ? 'Веб-дизайн' : 'ООП'} · Урок {idx + 1} из {lessons.length}
          {l.id === 'interfaces' ? ' · Дополнение' : ''}
        </span>
        <div className="row">
          {['Подробно', 'Кратко'].map((t, i) => (
            <button
              key={t}
              className={'chip ' + (!!i === r.brief ? 'selected' : '')}
              aria-pressed={!!i === r.brief}
              onClick={() => patch({ brief: !!i, step: 0 })}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="course-tabs">
        {tabs.map((t, i) => (
          <button key={t} aria-current={step === i ? 'step' : undefined} onClick={() => jump(i)}>
            {t}
            {[r.read, r.results.predict, status.practice === 2, r.results.final][i] ? ' ✓' : ''}
          </button>
        ))}
      </div>
      <section className="panel pad stack">
        {step === 0 && (
          <>
            <div className="principle">{mark('brief', c.brief)}</div>
            {!r.brief && (
              <>
                <h2>Как это работает</h2>
                {mark('why', c.why)}
                {mark('how', c.how)}
              </>
            )}
            {r.brief && <pre>{c.demos[0].lines.map(([s]) => s).join('\n')}</pre>}
            <h3 className="orange">Где легко ошибиться</h3>
            {mark('trap', c.trap)}
            <p className="small">
              Выделите фразу и нажмите «Выделить фрагмент» или сохраните весь абзац в избранное.
            </p>
            {exam?.type === 'essay' && (
              <details>
                <summary>Ответ к зачёту · {exam.prompt}</summary>
                <Rich text={exam.answer} />
              </details>
            )}
            <button
              className="primary"
              onClick={() => {
                patch({ read: true, step: 1 })
                window.scrollTo(0, 0)
              }}
            >
              {r.read ? 'К разбору' : 'Прочитано · к разбору'}
              <ArrowRight size={16} />
            </button>
          </>
        )}
        {step === 1 && (
          <>
            <h2>{web ? 'Как меняется результат' : 'Проследите выполнение'}</h2>
            <p>
              {web
                ? 'Выберите пример и нажимайте на строки. Схема под кодом показывает результат выбранного шага.'
                : 'Сравните два сценария. Нажмите на строку, чтобы увидеть её роль. Это пошаговая модель отдельных фрагментов Java.'}
            </p>
            <Trace chapter={c} />
            {quiz(0)}
          </>
        )}
        {step === 2 && (
          <>
            {quiz(1)}
            <hr />
            {quiz(2)}
            {ids.length > 0 && (
              <button className="secondary" onClick={() => ask(true)}>
                Ещё практика по теме
              </button>
            )}
          </>
        )}
        {step === 3 && (
          <>
            {quiz(3)}
            <hr />
            <strong>{status.done ? 'Урок освоен' : 'Прогресс урока'}</strong>
            <Bar n={Number(r.read) * 20 + status.quiz * 20 + status.practice * 20} />
            <div className="wrap small">
              <span>Теория · {r.read ? 'прочитана' : 'не отмечена'}</span>
              <span>Понимание · {status.quiz}/2</span>
              <span>Практика · {status.practice}/2</span>
            </div>
            {!status.done && (
              <button
                className="link"
                onClick={() => jump(!r.read ? 0 : !r.results.predict ? 1 : status.practice < 2 ? 2 : 3)}
              >
                Перейти к незавершённой части
              </button>
            )}
            <details>
              <summary>{web ? 'Что запомнить к тесту' : 'Как объяснить на зачёте'}</summary>
              <p>{c.brief}</p>
              <p>
                {c.exercises[3].label} {c.exercises[3].explain}
              </p>
            </details>
            {ids.length > 0 && (
              <button
                className="secondary"
                onClick={() => setup({ subject, mode: 'exam', ids, source: 'Банк вопросов' })}
              >
                Контрольный тест · {ids.length}
              </button>
            )}
          </>
        )}
      </section>
      <div className="between wrap">
        <button className="link" onClick={() => (step ? jump(step - 1) : go(coursePath))}>
          <ChevronLeft size={16} />
          {step ? 'Назад' : 'К карте курса'}
        </button>
        {step > 0 && (
          <button
            className="primary"
            onClick={() => (step < 3 ? jump(step + 1) : go(coursePath + (next ? '/' + next.id : '')))}
          >
            {step < 3 ? tabs[step + 1] : next ? 'Следующий урок' : 'К карте курса'}
            <ChevronRight size={16} />
          </button>
        )}
      </div>
      {launch && (
        <Modal title="Практика по теме" close={() => ask(false)}>
          <p>Дополнительные задания из банка. Результат появится в статистике тренировок.</p>
          <button
            className="primary"
            onClick={() => {
              ask(false)
              setup({ subject, mode: 'practice', ids, source: l.title })
            }}
          >
            Настроить занятие
          </button>
          <p>
            {web
              ? 'В банке есть вопросы с четырьмя вариантами и с коротким вводом. Для тренировки без клавиатуры выберите тип «Один вариант».'
              : data.settings.noCode
                ? 'По умолчанию включён выбор кода.'
                : 'В настройке занятия можно включить Java без ручного ввода.'}
          </p>
        </Modal>
      )}
    </div>
  )
}
export function WebSheet() {
  const { go, setup } = useApp()
  const [query, filter] = useState('')
  const result = webLessons.filter((l) => {
    const c = content.find((c) => c.id === l.id)!
    return [l.title, c.brief, c.trap, c.why, c.how, ...c.demos.flatMap((d) => d.lines.map(([code]) => code))]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  })
  return (
    <div className="page reader">
      <Header title="Шпаргалка к тесту" back="course/web-design" />
      <section className="panel pad stack">
        <h2>HTML и CSS · {webLessons.length} тем</h2>
        <p>
          Вспомните правило, раскройте пример и проверьте, где легко ошибиться. Поиск работает и по названиям
          свойств.
        </p>
        <input
          aria-label="Поиск по шпаргалке"
          type="search"
          placeholder="Например, rowspan или градиенты"
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        <button
          className="primary"
          onClick={() => setup({ subject: 'web-design', mode: 'exam', scope: { kind: 'base' } })}
        >
          Пробный тест по всем темам
        </button>
      </section>
      {!result.length && <p>Совпадений нет. Попробуйте другое слово.</p>}
      {result.map((l) => {
        const c = content.find((ch) => ch.id === l.id)!
        return (
          <section className="panel pad stack" key={l.id}>
            <h2>
              {webLessons.indexOf(l) + 1}. {l.title}
            </h2>
            <div>{c.brief}</div>
            <details>
              <summary>Примеры и частая ошибка</summary>
              <div className="stack">
                <p>{c.why}</p>
                <p>{c.how}</p>
                {c.demos.map((d) => (
                  <div key={d.title}>
                    <h3>{d.title}</h3>
                    <pre>{d.lines.map(([s, , state]) => s + '  →  ' + state).join('\n')}</pre>
                  </div>
                ))}
                <p className="orange">{c.trap}</p>
              </div>
            </details>
            <button className="link" onClick={() => go('course/web-design/' + l.id)}>
              Перейти к уроку →
            </button>
          </section>
        )
      })}
    </div>
  )
}
export function Sheet() {
  const { go } = useApp()
  return (
    <div className="page reader">
      <Header title="Шпаргалка к зачёту" back="course/oop-java" />
      <p>
        Восемь вопросов в порядке зачётного списка. Под каждым тезисом можно раскрыть полный ответ с
        примерами.
      </p>
      {questions
        .filter((q) => q.id.startsWith('oop-') && q.type === 'essay')
        .map((q, i) => {
          const group = [[0, 1, 2, 3], [4, 6], [5, 7, 8], [9], [10], [11], [12], [13]][i]
          return (
            <section className="panel pad stack" key={q.id}>
              <h2>
                {i + 1}. {q.prompt}
              </h2>
              {group.map((j) => (
                <div key={j}>
                  <button className="link" onClick={() => go('course/oop-java/' + lessons[j].id)}>
                    {lessons[j].title} {j === 8 ? '· дополнение' : ''} →
                  </button>
                  <div>{content[j].brief}</div>
                </div>
              ))}
              <details>
                <summary>Полный ответ</summary>
                <Rich text={String(q.answer)} />
              </details>
            </section>
          )
        })}
    </div>
  )
}
export function Help({ q }: { q: Question }) {
  const list = linksFor(q)
  const [opened, open] = useState('')
  const chapter = content.find((c) => c.id === opened)
  const personal = personalLessons().find((l) => l.id === opened)
  return (
    <>
      {list.map((l) => (
        <button key={l.id} className="link" onClick={() => open(l.id)}>
          Разобраться в теме · {l.title}
        </button>
      ))}
      {opened && (
        <Modal title={list.find((l) => l.id === opened)?.title || 'Теория'} close={() => open('')}>
          {chapter && (
            <>
              <strong>{chapter.brief}</strong>
              <div>{chapter.why}</div>
              <div>{chapter.how}</div>
              <div className="orange">{chapter.trap}</div>
              <Trace chapter={chapter} />
            </>
          )}
          {personal && <LectureBody item={personal} />}
          <button className="primary" onClick={() => open('')}>
            Вернуться к вопросу
          </button>
        </Modal>
      )}
    </>
  )
}
export function LectureBody({ item, reading }: { item: Lecture; reading?: ReturnType<typeof useReading> }) {
  const parts = item.body.replace(/\r/g, '').split(/^```[^\n]*$/m)
  return (
    <div className="stack lecture-body">
      {parts.map((p, i) =>
        i % 2 ? (
          <pre key={i}>{p.trimEnd()}</pre>
        ) : (
          p
            .replace(/^(#{1,6} [^\n]+)\n/gm, '$1\n\n')
            .split(/\n\s*\n|\n(?=#{1,6} )/)
            .map((text, j) => {
              const s = text.trim(),
                key = i + '-' + j
              if (!s) return null
              if (/^#{1,6} /.test(s)) return <h3 key={key}>{s.replace(/^#+ /, '')}</h3>
              const rows = s.split('\n')
              if (rows.length > 1 && rows[1].includes('---') && s.includes('|'))
                return (
                  <div className="scroll" key={key}>
                    <table>
                      <tbody>
                        {rows
                          .filter((_, k) => k !== 1)
                          .map((row, k) => (
                            <tr key={k}>
                              {row
                                .replace(/^\||\|$/g, '')
                                .split('|')
                                .map((cell, col) => (
                                  <td key={col}>
                                    <Rich text={cell.trim()} />
                                  </td>
                                ))}
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )
              return reading ? (
                <Markable
                  key={key}
                  {...reading}
                  part={key}
                  text={s.replace(/\*\*([\s\S]*?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1')}
                />
              ) : (
                <Rich key={key} text={s} />
              )
            })
        ),
      )}
    </div>
  )
}
