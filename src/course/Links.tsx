import { lazy, Suspense, useState } from 'react'
import { BookOpen, ChevronRight } from 'lucide-react'
import { useApp } from '../context'
import { personal, byId, subjects } from '../data/catalog'
import { courseFor, allLessons, lessonFor, scoreReading } from './index'
import type { Question } from '../data/schema'
import type { Store } from '../model'
import { Bar } from '../ui'
export function personalLessons(subject?: string) {
  return personal.lectures.filter(
    (l) =>
      (!subject || subject === l.subject) &&
      !personal.deleted.includes(l.id) &&
      subjects.some((s) => s.id === l.subject && s.topics.some((t) => t.id === l.topic)),
  )
}
export function CoursePicker({ ids }: { ids: string[] }) {
  const { data } = useApp()
  const available = ids.filter((id) => courseFor(id))
  const [selected, select] = useState('')
  const last = Object.values(data.readings)
    .filter((r) => available.includes(r.subject))
    .sort((a, b) => b.updated - a.updated)[0]
  const active = available.includes(selected) ? selected : (last?.subject ?? available[0])
  if (!active) return null
  return (
    <CourseCard
      subject={active}
      picker={
        available.length > 1 && (
          <div className="wrap">
            {available.map((s) => (
              <button
                key={s}
                onClick={() => select(s)}
                aria-pressed={s === active}
                className={'chip ' + (s === active ? 'selected' : '')}
              >
                {courseFor(s)?.title}
              </button>
            ))}
          </div>
        )
      }
    />
  )
}
export function CourseCard({
  subject = 'oop-java',
  stats = false,
  picker,
}: {
  subject?: string
  stats?: boolean
  picker?: React.ReactNode
}) {
  const { data, go } = useApp()
  const mine = personalLessons(subject)
  const course = courseFor(subject)
  const lessons = course?.lessons ?? []
  const list = [...lessons, ...mine]
  if (!list.length) return null
  const read = list.filter((l) => data.readings[l.id]?.read).length
  const recent = list
    .filter((l) => data.readings[l.id])
    .sort((a, b) => data.readings[b.id].updated - data.readings[a.id].updated)[0]
  const all = lessons.map((l) => scoreReading(data.readings[l.id]))
  return (
    <section className="panel pad stack study-card">
      {picker}
      <div className="between wrap">
        <div>
          <p>{course ? course.title + ' · Курс' : 'Мои лекции'}</p>
          <h2>{stats ? 'Прогресс обучения' : recent ? 'Продолжить изучение' : 'Начать изучение'}</h2>
        </div>
        <button className="link" onClick={() => go('course/' + subject)}>
          Все уроки <ChevronRight size={17} />
        </button>
      </div>
      <Bar n={Math.round((100 * read) / list.length)} />
      <div className="wrap small">
        <span>
          Прочитано {read} из {list.length}
        </span>
        {course && (
          <>
            <span>
              Понимание · {all.reduce((a, r) => a + r.quiz, 0)} из {lessons.length * 2}
            </span>
            <span>
              Практика · {all.reduce((a, r) => a + r.practice, 0)} из {lessons.length * 2}
            </span>
          </>
        )}
      </div>
      {!stats && (
        <div className="wrap">
          <button className="primary" onClick={() => go('course/' + subject + '/' + (recent ?? list[0]).id)}>
            <BookOpen size={18} />
            {(recent ?? list[0]).title}
          </button>
          {course && (
            <button className="secondary" onClick={() => go('course/' + subject + '/sheet')}>
              {course.sheet}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
export function readingPriority(q: Question, data: Store) {
  const l = lessonFor(q)
  if (!l) return 0
  const r = scoreReading(data.readings[l.id])
  return r.read && !r.done ? 5 : r.done ? 1 : 0
}
export function linksFor(q: Question) {
  const l = lessonFor(q)
  const own = personalLessons().filter(
    (item) => item.ids.includes(q.id) || (!item.ids.length && item.topic === q.topic),
  )
  return [...(l ? [l] : []), ...own]
}
const Brief = lazy(async () => {
  const { default: content } = await import('./chapters')
  return {
    default: ({ id }: { id: string }) => {
      const own = personalLessons().find((l) => l.id === id)
      const text = own
        ? own.summary || own.body.slice(0, 400) + (own.body.length > 400 ? '…' : '')
        : content.find((c) => c.id === id)?.brief
      return <p style={{ overflowWrap: 'anywhere' }}>{text}</p>
    },
  }
})
export function TheoryLinks({ ids, brief = false }: { ids: string[]; brief?: boolean }) {
  const { go, data } = useApp()
  const [expanded, expand] = useState('')
  const list = [
    ...new Map(ids.flatMap((id) => (byId[id] ? linksFor(byId[id]) : [])).map((l) => [l.id, l])).values(),
  ].filter((l) => brief || !data.readings[l.id]?.read)
  if (!list.length) return null
  return (
    <details>
      <summary>
        {brief ? 'Повторить кратко' : 'Теория к занятию'} · {list.length}
      </summary>
      <div className="stack">
        {list.map((l) =>
          brief ? (
            <div className="stack" key={l.id}>
              <button
                className="link"
                aria-expanded={expanded === l.id}
                onClick={() => expand(expanded === l.id ? '' : l.id)}
              >
                {l.title} {expanded === l.id ? '−' : '+'}
              </button>
              {expanded === l.id && (
                <Suspense fallback="Загрузка…">
                  <Brief id={l.id} />
                </Suspense>
              )}
            </div>
          ) : (
            <button key={l.id} className="link" onClick={() => go('course/' + l.subject + '/' + l.id)}>
              {l.title} →
            </button>
          ),
        )}
      </div>
    </details>
  )
}
export function SavedLinks() {
  const { data, go } = useApp()
  const list = [...allLessons, ...personalLessons()]
  const marks = list.flatMap((l) => (data.readings[l.id]?.marks || []).map((m) => ({ l, m })))
  if (!marks.length) return null
  return (
    <section className="panel pad stack">
      <h2>Выделенное в уроках · {marks.length}</h2>
      {marks.map(({ l, m }, i) => (
        <button
          key={i}
          className="stack"
          onClick={() => go('course/' + l.subject + '/' + l.id + '/mark/' + encodeURIComponent(m.part))}
        >
          <span className="purple">{l.title}</span>
          <span>{m.text}</span>
        </button>
      ))}
    </section>
  )
}
