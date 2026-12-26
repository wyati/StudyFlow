import { useEffect, useState } from 'react'
import { BookOpen, CheckCircle2, ChevronRight, Download, FilePenLine, Plus } from 'lucide-react'
import { bank, commit, personal, subjects, unavailable } from '../data/catalog'
import { personalId, type Lecture } from '../data/personal'
import { useApp } from '../context'
import { Bar, Header, Modal } from '../ui'
import { courseFor, scoreReading } from './index'
import { personalLessons } from './Links'
import { Reader, Sheet, WebSheet, LectureBody, useReading, Markable } from './Reader'
import { checkpoint } from '../backup/device'
import type { Subject } from '../data/schema'
function exportFile(item: Lecture) {
  const file = new Blob(
    ['# ' + item.title + '\n\n' + item.body + (item.summary ? '\n\n## Кратко\n\n' + item.summary : '')],
    { type: 'text/markdown;charset=utf-8' },
  )
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = item.title.replace(/[\\/:*?"<>|]/g, '-') + '.md'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
function Edit({ s, original }: { s: Subject; original?: Lecture }) {
  const { set, go } = useApp()
  const [draft, update] = useState<Lecture>(
    () =>
      original ?? {
        id: personalId(),
        title: '',
        body: '',
        summary: '',
        topic: s.topics[0]?.id || '',
        subject: s.id,
        ids: [],
      },
  )
  const [error, warn] = useState(''),
    [busy, wait] = useState(false),
    [preview, display] = useState(false),
    [search, filter] = useState('')
  const back = 'course/' + s.id + (original ? '/' + original.id : '')
  function patch(change: Partial<Lecture>) {
    update((d) => ({ ...d, ...change }))
  }
  const pool = bank(s.id).filter((q) => q.topic === draft.topic)
  async function save() {
    if (busy) return
    if (!draft.title.trim() || !draft.body.trim() || !draft.topic)
      return warn('Укажите тему, название и текст лекции.')
    if (unavailable) return warn('Хранилище недоступно. Скачайте текст в Markdown.')
    wait(true)
    try {
      const next = structuredClone(personal)
      const idx = next.lectures.findIndex((l) => l.id === draft.id)
      if (idx === -1) next.lectures.push(draft)
      else next.lectures[idx] = draft
      await commit(next)
      set((d) => ({
        ...d,
        readings:
          original && original.body !== draft.body
            ? Object.fromEntries(Object.entries(d.readings).filter(([id]) => id !== draft.id))
            : d.readings,
      }))
      go('course/' + s.id + '/' + draft.id)
    } catch (e) {
      warn('Не удалось сохранить лекцию. ' + (e instanceof Error ? e.message : ''))
    } finally {
      wait(false)
    }
  }
  async function load(file: File) {
    if (file.size > 2000000) return warn('Файл слишком большой. Разделите его на несколько лекций.')
    try {
      let body = (await file.text()).replace(/\r/g, '').trim()
      const match = body.match(/^# (.+)\n/)
      if (match) body = body.slice(match[0].length).trim()
      const split = body.lastIndexOf('\n\n## Кратко\n\n')
      const summary = split >= 0 ? body.slice(split + '\n\n## Кратко\n\n'.length).trim() : ''
      if (split >= 0) body = body.slice(0, split)
      if (!body || body.length > 500000 || summary.length > 12000)
        return warn('Нужен непустой текст до 500 000 знаков и краткая версия до 12 000 знаков.')
      if (draft.body && !confirm('Заменить текущий текст содержимым файла?')) return
      patch({ title: (match?.[1] || file.name.replace(/\.[^.]+$/, '')).slice(0, 160), body, summary })
      warn('')
    } catch {
      warn('Не удалось прочитать файл. Сохраните его в UTF-8.')
    }
  }
  function insert(fragment: string) {
    const el = document.querySelector<HTMLTextAreaElement>('#lecture-input')
    if (!el) return
    const start = el.selectionStart,
      end = el.selectionEnd
    patch({ body: draft.body.slice(0, start) + fragment + draft.body.slice(end) })
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start + fragment.length, start + fragment.length)
    })
  }
  return (
    <div className="page reader">
      <Header title={original ? 'Изменить лекцию' : 'Новая лекция'} back={back} />
      <section className="panel pad stack">
        <p>
          {s.title} · Файлы Markdown и TXT в кодировке UTF-8. Лекции сохраняются в этом браузере и входят в
          резервную копию.
        </p>
        <label>
          Импорт лекции
          <input
            type="file"
            accept=".md,.txt,.markdown"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void load(f)
              e.target.value = ''
            }}
          />
        </label>
        <label>
          Название
          <input value={draft.title} maxLength={160} onChange={(e) => patch({ title: e.target.value })} />
        </label>
        <label>
          Тема
          <select value={draft.topic} onChange={(e) => patch({ topic: e.target.value, ids: [] })}>
            {s.topics.map((t) => (
              <option value={t.id} key={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
        <div className="wrap">
          <button className="chip" onClick={() => display(!preview)}>
            {preview ? 'К редактору' : 'Предпросмотр'}
          </button>
          {!preview &&
            [
              ['Заголовок', '\n\n## Заголовок\n\n'],
              ['Код', '\n\n```java\n// Ваш код\n```\n\n'],
              ['Таблица', '\n\n| Понятие | Значение |\n| --- | --- |\n| Пример | Описание |\n\n'],
            ].map(([label, txt]) => (
              <button key={label} className="chip" onClick={() => insert(txt)}>
                {label}
              </button>
            ))}
        </div>
        {preview ? (
          <LectureBody item={draft} />
        ) : (
          <textarea
            id="lecture-input"
            aria-label="Текст лекции"
            rows={14}
            maxLength={500000}
            placeholder="Вставьте конспект или напишите свой урок"
            value={draft.body}
            onChange={(e) => patch({ body: e.target.value })}
          />
        )}
        <label>
          Краткая версия · по желанию
          <textarea
            rows={3}
            maxLength={12000}
            value={draft.summary}
            onChange={(e) => patch({ summary: e.target.value })}
          />
        </label>
        <details>
          <summary>Вопросы для практики · {draft.ids.length || 'вся тема'}</summary>
          <p>Если ничего не выбрано, к лекции привязаны все вопросы этой темы.</p>
          <input placeholder="Поиск по вопросам" value={search} onChange={(e) => filter(e.target.value)} />
          {pool
            .filter((q) => q.prompt.toLowerCase().includes(search.toLowerCase()))
            .map((q) => (
              <button
                className="check row"
                aria-pressed={draft.ids.includes(q.id)}
                key={q.id}
                onClick={() =>
                  patch({
                    ids: draft.ids.includes(q.id)
                      ? draft.ids.filter((id) => id !== q.id)
                      : [...draft.ids, q.id],
                  })
                }
              >
                <span className="key">{draft.ids.includes(q.id) ? '✓' : ''}</span>
                {q.prompt.slice(0, 130)}
              </button>
            ))}
        </details>
        {original && original.body !== draft.body && (
          <p className="orange">После изменения текста отметка чтения и выделения этой лекции сбросятся.</p>
        )}
        {error && (
          <p role="alert" className="red">
            {error}
          </p>
        )}
        <div className="wrap">
          <button className="primary" disabled={busy} onClick={save}>
            Сохранить лекцию
          </button>
          <button className="secondary" disabled={!draft.body} onClick={() => exportFile(draft)}>
            Скачать .md
          </button>
        </div>
      </section>
    </div>
  )
}
function PersonalReader({ item: l, part }: { item: Lecture; part?: string }) {
  const reading = useReading(l.id, l.subject),
    { record, patch } = reading
  const { data, go, set, setup } = useApp()
  const [error, warn] = useState(''),
    [remove, ask] = useState(false)
  const ids = bank(l.subject)
    .filter((q) => (l.ids.length ? l.ids.includes(q.id) : q.topic === l.topic))
    .map((q) => q.id)
  useEffect(() => {
    patch({ brief: part ? part === 'summary' : record.brief && !!l.summary })
    const timer = setTimeout(() => {
      if (part)
        document.querySelector('[data-part="' + CSS.escape(part) + '"]')?.scrollIntoView({ block: 'center' })
      else window.scrollTo(0, record.step)
    }, 100)
    let ready = false
    const enable = setTimeout(() => {
      ready = true
    }, 250)
    let scrollTimer = 0
    const scroll = () => {
      if (!ready) return
      clearTimeout(scrollTimer)
      scrollTimer = window.setTimeout(() => patch({ step: Math.max(0, Math.round(scrollY)) }), 250)
    }
    window.addEventListener('scroll', scroll)
    return () => {
      clearTimeout(enable)
      clearTimeout(timer)
      clearTimeout(scrollTimer)
      window.removeEventListener('scroll', scroll)
    }
  }, [l.id, part])
  async function discard() {
    try {
      await checkpoint(data, 'Перед удалением лекции')
      await commit({ ...personal, lectures: personal.lectures.filter((x) => x.id !== l.id) })
      set((d) => ({
        ...d,
        readings: Object.fromEntries(Object.entries(d.readings).filter(([id]) => id !== l.id)),
      }))
      go('course/' + l.subject)
    } catch {
      warn('Не удалось удалить лекцию. Проверьте доступ к хранилищу.')
    }
  }
  return (
    <div className="page reader">
      <Header title={l.title} back={'course/' + l.subject} />
      <div className="wrap">
        {l.summary && (
          <button className="chip" onClick={() => patch({ brief: !record.brief })}>
            {record.brief ? 'Подробно' : 'Кратко'}
          </button>
        )}
        <button className="chip" onClick={() => go('course/' + l.subject + '/edit/' + l.id)}>
          <FilePenLine size={15} /> Изменить
        </button>
        <button className="chip" onClick={() => exportFile(l)}>
          <Download size={15} /> Скачать .md
        </button>
        <button className="link" onClick={() => ask(true)}>
          Удалить
        </button>
      </div>
      <section className="panel pad stack">
        {record.brief && l.summary ? (
          <Markable part="summary" text={l.summary} {...reading} />
        ) : (
          <LectureBody item={l} reading={reading} />
        )}
        <div className="wrap">
          <button className="secondary" onClick={() => patch({ read: !record.read })}>
            {record.read ? 'Прочитано ✓ · снять отметку' : 'Отметить прочитанным'}
          </button>
          {!!ids.length && (
            <button
              className="primary"
              onClick={() => setup({ subject: l.subject, mode: 'practice', source: l.title, ids })}
            >
              Практика · {ids.length}
            </button>
          )}
        </div>
      </section>
      {remove && (
        <Modal title="Удалить лекцию?" close={() => ask(false)}>
          <p>Удалятся текст и выделенные фрагменты. Связанные вопросы останутся в банке.</p>
          {error && <p className="red">{error}</p>}
          <button className="primary" onClick={discard}>
            Удалить лекцию
          </button>
        </Modal>
      )}
    </div>
  )
}
export default function Course({ path }: { path: string }) {
  const { data, go, setup } = useApp()
  const [, subject = 'oop-java', id, action, part] = path.split('/')
  const s = subjects.find((s) => s.id === subject)
  if (!s) return <Header title="Предмет недоступен" back="subjects" />
  const own = personalLessons(subject),
    course = courseFor(subject),
    lessons = course?.lessons ?? [],
    web = subject === 'web-design'
  const l = lessons.find((x) => x.id === id)
  const item = own.find((x) => x.id === id)
  if (id === 'edit' && s.topics.length) return <Edit s={s} original={own.find((x) => x.id === action)} />
  if (item) return <PersonalReader item={item} part={part} />
  if (l) return <Reader lesson={l} action={action} part={part} />
  if (course && id === 'sheet') return web ? <WebSheet /> : <Sheet />
  const done = lessons.filter((l) => scoreReading(data.readings[l.id]).done).length
  const recent = lessons
    .filter((l) => data.readings[l.id])
    .sort((a, b) => data.readings[b.id].updated - data.readings[a.id].updated)[0]
  const resume =
    recent && !scoreReading(data.readings[recent.id]).done
      ? recent
      : lessons.find((l) => !scoreReading(data.readings[l.id]).done)
  return (
    <div className="page reader">
      <Header
        title={course ? (web ? 'Курс веб-дизайна' : 'Курс ООП на Java') : 'Мои лекции'}
        back={'subject/' + subject}
      >
        {course && (
          <button className="secondary" onClick={() => go('course/' + subject + '/sheet')}>
            {course.sheet}
          </button>
        )}
      </Header>
      {course && (
        <>
          <section className="panel pad stack study-card">
            <div className="between wrap">
              <h2>Карта курса</h2>
              <strong>
                {done} из {lessons.length} освоено
              </strong>
            </div>
            <Bar n={Math.round((100 * done) / lessons.length)} />
            <p>
              {web
                ? 'HTML и CSS по лекциям. На каждом шаге видно, как меняется пример.'
                : 'Примеры на Java 17.'}{' '}
              Выбирайте любую тему. Для освоения урока отметьте чтение и выполните четыре задания.
            </p>
            {resume && (
              <button className="primary" onClick={() => go('course/' + subject + '/' + resume.id)}>
                <BookOpen size={17} />
                {recent ? 'Продолжить' : 'Начать'} · {resume.title}
              </button>
            )}
            {web && (
              <button
                className="secondary"
                onClick={() => setup({ subject, mode: 'exam', scope: { kind: 'base' } })}
              >
                Пробный тест по всем темам
              </button>
            )}
          </section>
          {course.groups.map(([title, first, end]) => (
            <section className="stack" key={title}>
              <h3>{title}</h3>
              <div className="panel divided">
                {lessons.slice(first, end).map((l) => {
                  const r = data.readings[l.id],
                    v = scoreReading(r)
                  return (
                    <button
                      key={l.id}
                      className="history"
                      onClick={() => go('course/' + subject + '/' + l.id)}
                    >
                      <span className="key">
                        {v.done ? <CheckCircle2 className="green" size={18} /> : lessons.indexOf(l) + 1}
                      </span>
                      <div className="mr-auto">
                        <strong>{l.title}</strong>
                        <p>
                          {v.done
                            ? 'Освоено'
                            : r
                              ? (v.read ? 'Прочитано' : 'В процессе') +
                                ' · Понимание ' +
                                v.quiz +
                                '/2 · Практика ' +
                                v.practice +
                                '/2'
                              : l.id === 'interfaces'
                                ? 'Дополнение к программе'
                                : 'Теория · Разбор · Практика'}
                        </p>
                      </div>
                      <ChevronRight size={17} />
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
        </>
      )}
      <section className="panel pad stack">
        <div className="between wrap">
          <h2>{course ? 'Мои лекции' : s.title}</h2>
          <button
            className="secondary"
            onClick={() => go(s.topics.length ? 'course/' + s.id + '/edit' : 'materials/' + s.id)}
          >
            <Plus size={16} />
            {s.topics.length ? 'Создать или импортировать' : 'Добавить тему'}
          </button>
        </div>
        {!own.length && (
          <p>
            Загрузите конспект в формате .md или .txt либо напишите свой урок. Привяжите его к теме и
            вопросам.
          </p>
        )}
        {own.map((l) => (
          <button className="between" key={l.id} onClick={() => go('course/' + s.id + '/' + l.id)}>
            <div>
              <strong>{l.title}</strong>
              <p>
                {s.topics.find((t) => t.id === l.topic)?.title} ·{' '}
                {data.readings[l.id]?.read ? 'Прочитано' : 'Открыть'}
              </p>
            </div>
            <ChevronRight />
          </button>
        ))}
      </section>
    </div>
  )
}
