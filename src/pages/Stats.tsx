import { useState } from 'react'
import { BarChart3, ChevronDown } from 'lucide-react'
import { subjects, questions, owner, byId } from '../data/catalog'
import { type Session } from '../model'
import { aggregate, stats, summary, totals } from '../progress'
import { useApp } from '../context'
import { Bar, Empty, Header, Rich } from '../ui'
import { courses } from '../course'
import { CourseCard } from '../course/Links'
import { HistoryList, Metrics } from './Home'
import { SubjectFilter } from './Library'
import { SourcePicker } from './Sources'
import { allSources, scoped, type Scope } from '../data/sources'
function day(n: number) {
  const d = new Date(n)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}
function prev(n: number) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return day(d.getTime())
}
const label = (n: number) => new Date(n).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
export function Stats() {
  const { data, setup } = useApp()
  const [subject, choose] = useState(''),
    [scope, setScope] = useState<Scope>(allSources),
    [period, range] = useState(0)
  const start = period ? prev(period - 1) : 0
  const qs = scoped(questions, scope).filter((q) => !subject || owner(q).id === subject)
  const included = new Set(qs.map((q) => q.id))
  const events = data.events.filter(
    (e) =>
      (!subject || subject === e.subject) && e.date >= start && (scope.kind === 'all' || included.has(e.id)),
  )
  const sessions = data.sessions
    .flatMap((s): Session[] => {
      if ((s.end || s.updated) < start) return []
      if (scope.kind === 'all' && (!subject || s.subject === subject)) return [s]
      const ids = s.ids.filter((k) =>
        scope.kind === 'all' ? owner(byId[k]).id === subject : included.has(k),
      )
      return ids.length ? [{ ...s, ids, elapsed: (s.elapsed * ids.length) / s.ids.length }] : []
    })
    .sort((a, b) => b.updated - a.updated)
  const finished = sessions.filter((s) => s.end)
  const progress = aggregate(events)
  const topics = subjects
    .flatMap((s) => s.topics)
    .map((t) => ({
      ...t,
      ...summary(
        qs.filter((q) => q.topic === t.id),
        progress,
      ),
    }))
    .filter((t) => t.attempted)
    .sort((a, b) => b.accuracy - a.accuracy)
  const weak = qs
    .filter((q) => progress(q).wrong + progress(q).partial)
    .sort((a, b) => progress(b).wrong + progress(b).partial - progress(a).wrong - progress(a).partial)
  const counts = new Map<number, number>()
  events.forEach((e) => counts.set(day(e.date), (counts.get(day(e.date)) || 0) + 1))
  const days = Array.from(
    {
      length:
        period ||
        Math.max(7, Math.round((day(Date.now()) - day(events[0]?.date || Date.now())) / 86400000) + 1),
    },
    (_, i) => prev(i),
  ).reverse()
  const peak = Math.max(1, ...counts.values())
  return (
    <div className="page">
      <Header title="Статистика" />
      <div className="filters">
        <SubjectFilter
          id={subject}
          change={(v) => {
            choose(v)
            setScope(allSources)
          }}
        />
        <select value={period} aria-label="Период" onChange={(e) => range(+e.target.value)}>
          <option value="7">За неделю</option>
          <option value="30">За месяц</option>
          <option value="0">За всё время</option>
        </select>
      </div>
      <SourcePicker subject={subject} value={scope} change={setScope} />
      <Metrics values={stats(events, sessions)} />
      {courses
        .filter((c) => !subject || subject === c.subject)
        .map((c) => (
          <CourseCard key={c.subject} subject={c.subject} stats />
        ))}
      {scope.kind !== 'all' && !!sessions.length && (
        <p>
          Для смешанных занятий время рассчитано по доле выбранных заданий. В истории открывается полное
          занятие.
        </p>
      )}
      {!!events.length && (
        <p>
          Изучено вопросов по итогам периода — {summary(qs, progress).learned} из {qs.length}. Для закрепления
          нужны две успешные попытки в разных занятиях без подсказок.
        </p>
      )}
      {!events.length && !finished.length ? (
        <section className="panel">
          <Empty icon={BarChart3} title="За этот период ответов пока нет">
            <p>После занятия появится статистика по темам и дням.</p>
          </Empty>
        </section>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="panel pad stack">
              <h3>Активность по дням</h3>
              <div className="chart">
                {days.map((d) => (
                  <div key={d}>
                    <b>{counts.get(d) || 0}</b>
                    <i style={{ height: ((counts.get(d) || 0) / peak) * 100 + 'px' }} />
                    <small>{label(d)}</small>
                  </div>
                ))}
              </div>
              <p>Количество ответов за день</p>
            </section>
            <section className="panel pad stack">
              <h3>Динамика результатов</h3>
              {finished.length ? (
                <div className="chart">
                  {[...finished].reverse().map((s) => (
                    <div key={s.id}>
                      <b>{totals(s).accuracy}%</b>
                      <i style={{ height: totals(s).accuracy + 'px', background: 'var(--green)' }} />
                      <small>{label(s.end!)}</small>
                    </div>
                  ))}
                </div>
              ) : null}
              <p>Доля правильных ответов за каждое завершённое занятие</p>
            </section>
          </div>
          {!!topics.length && (
            <section className="panel pad stack">
              <h3>Темы от сильных к слабым</h3>
              {topics.map((t) => (
                <div key={t.id}>
                  <div className="between mb-2">
                    <span>{t.title}</span>
                    <b>{t.accuracy}%</b>
                  </div>
                  <Bar n={t.accuracy} />
                </div>
              ))}
            </section>
          )}
          {!!weak.length && (
            <details open className="panel pad">
              <summary>
                <ChevronDown size={18} />
                Проблемные вопросы
              </summary>
              {weak.slice(0, 8).map((q) => (
                <button
                  key={q.id}
                  className="between w-full py-3"
                  onClick={() => setup({ subject: owner(q).id, ids: [q.id], mode: 'practice' })}
                >
                  <Rich text={q.prompt} />
                  <small className="orange shrink-0">
                    Ошибок · {progress(q).wrong + progress(q).partial}
                  </small>
                </button>
              ))}
            </details>
          )}
          <h2>История занятий</h2>
          <HistoryList items={finished} />
        </>
      )}
    </div>
  )
}
