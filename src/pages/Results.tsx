import { ArrowRight, ChevronDown, RotateCcw } from 'lucide-react'
import { byId, subjects, topicName, sourceLabel, subjectTitle, questions } from '../data/catalog'
import { duration, modes, percent, points, titles, type Session } from '../model'
import { totals } from '../progress'
import { useApp, subjectPath } from '../context'
import { Bar, Favorite, Header, Media, Rich } from '../ui'
import { fit, rank, strategies } from '../study'
import { createSession } from '../session'
import { variantFor } from '../variants'
import { Feedback, Response } from '../questions/Feedback'
export function Results({ s }: { s: Session }) {
  const { data, start, setup, go, progress } = useApp()
  const t = totals(s),
    max = s.ids.reduce((n, k) => n + points(variantFor(byId[k], s)), 0)
  const score = (t.points / max) * 100,
    e = s.exam,
    bad = s.ids.filter((id) => ['partial', 'wrong'].includes(s.answers[id]?.result || ''))
  const subject = subjects.find((x) => s.subject === x.id)
  const archived = s.ids.some((id) => !questions.some((q) => q.id === id))
  const control = s.strategy === 'intensive' ? s.control : undefined
  const costs = new Map(s.ids.map((id, i) => [id, control?.costs[i]]))
  const check =
    control && !archived
      ? fit(
          rank(
            s.ids.map((id) => byId[id]),
            progress,
          ),
          (q) => costs.get(q.id) ?? Infinity,
          control.minutes,
        ).items
      : []
  const stops = [t.correct, t.correct + t.partial, t.correct + t.partial + t.wrong].map(
    (n) => (n / s.ids.length) * 100 + '%',
  )
  return (
    <div className="page">
      <Header title={e ? 'Результат экзамена' : 'Результат занятия'} back="home">
        <p>{[subjectTitle(s.subject), s.source, modes[s.mode]].filter(Boolean).join(' · ')}</p>
      </Header>
      <div className="panel pad outcome">
        <div
          className="donut"
          style={{
            background:
              'conic-gradient(var(--green) 0 ' +
              stops[0] +
              ', var(--orange) 0 ' +
              stops[1] +
              ', var(--red) 0 ' +
              stops[2] +
              ', #404757 0)',
          }}
        >
          <div>
            <h1>{t.accuracy}%</h1>
            <p>правильно</p>
          </div>
        </div>
        <div className="stack grow">
          {(['correct', 'partial', 'wrong', 'skipped'] as const).map((k) => (
            <div key={k} className={'between ' + k}>
              <span>{titles[k]}</span>
              <b>{t[k]}</b>
            </div>
          ))}
        </div>
        <div className="stack">
          <h2>
            {+t.points.toFixed(2)} из {max} баллов
          </h2>
          <p>Время · {duration(s.elapsed)}</p>
          {e && (
            <>
              <strong className={score >= e.pass ? 'green' : 'red'}>
                {score >= e.pass ? 'Зачёт' : 'Незачёт'} · Оценка{' '}
                {score >= e.excellent ? 5 : score >= e.good ? 4 : score >= e.pass ? 3 : 2}
              </strong>
              <p>
                {+score.toFixed(2)}% баллов · Порог {e.pass}%
              </p>
            </>
          )}
        </div>
      </div>
      <div className="wrap">
        {control && subject && check.length > 0 && (
          <button
            className="primary"
            onClick={() =>
              start({
                ...createSession(
                  check.map((q) => q.id),
                  'exam',
                  true,
                  {
                    ...(data.exams[subject.id] || subject.exam),
                    count: check.length,
                    minutes: control.minutes,
                  },
                  strategies.control,
                  !!s.alternate?.length,
                ),
                strategy: 'control',
              })
            }
          >
            Контрольный экзамен · {check.length} вопр. · {control.minutes} мин
          </button>
        )}
        {s.recipe && subject && !archived && (
          <button
            className="secondary"
            onClick={() =>
              setup({
                subject: s.subject,
                mode: s.mode,
                strategy: s.strategy === 'control' ? undefined : s.strategy,
                previous: s,
              })
            }
          >
            Новый вариант с теми же настройками
          </button>
        )}
        {s.strategy === 'ticket' && !s.recipe && subject && (
          <button
            className="primary"
            onClick={() => setup({ strategy: 'ticket', mode: 'exam', subject: subject.id })}
          >
            Новый билет
          </button>
        )}
        {archived ? (
          <p>Для повтора восстановите материалы из корзины.</p>
        ) : (
          <button
            className="primary"
            onClick={() =>
              start({
                ...createSession(
                  [...s.ids],
                  s.mode,
                  !!e || data.settings.mix,
                  e,
                  s.source,
                  s.strategy ? !!s.alternate?.length : data.settings.noCode,
                ),
                order: s.order,
                alternate: s.alternate,
                bugs: s.bugs,
                recipe: s.recipe,
                strategy: s.strategy,
                control: s.control,
              })
            }
          >
            <RotateCcw size={17} />
            {s.strategy === 'ticket' ? 'Повторить билет' : e ? 'Повторить экзамен' : 'Повторить тренировку'}
          </button>
        )}
        {!archived && !!bad.length && (
          <button
            className="secondary"
            onClick={() =>
              setup({
                subject: s.subject,
                mode: bad.every((id) => progress(byId[id]).error) ? 'errors' : 'practice',
                ids: bad,
                source: 'Ошибки занятия',
              })
            }
          >
            Проработать ошибки ({bad.length})
          </button>
        )}
        {!archived && (
          <button className="secondary" onClick={() => setup({ subject: s.subject, mode: 'practice' })}>
            Новая тренировка
          </button>
        )}
        <button className="link" onClick={() => go(subject ? subjectPath(s.subject) : 'subjects')}>
          {subject ? 'К предмету' : 'К предметам'} <ArrowRight />
        </button>
      </div>
      <h2>По темам</h2>
      <section className="panel pad stack">
        {[...new Set(s.ids.map((k) => variantFor(byId[k], s).topic))].map((topic) => {
          const ids = s.ids.filter((k) => variantFor(byId[k], s).topic === topic),
            r = totals(s, ids)
          return (
            <div key={topic}>
              <div className="between mb-2">
                <strong>{topicName(topic)}</strong>
                <p>
                  {r.correct} из {ids.length} · {percent(r.correct, ids.length)}%
                </p>
              </div>
              <Bar n={r.accuracy} />
            </div>
          )
        })}
      </section>
      <h2>Разбор заданий</h2>
      <section className="stack">
        {s.ids.map((id, i) => {
          const q = variantFor(byId[id], s),
            a = s.answers[id]
          return (
            <details key={id} className="panel pad">
              <summary className="between">
                <ChevronDown size={16} />
                <span className="mr-auto text-white">
                  {q.origin ? <span className="purple">{sourceLabel(q)} · </span> : i + 1 + '. '}
                  <Rich text={q.prompt} />
                </span>
                <b className={(a?.result || 'muted') + ' shrink-0'}>
                  {a?.points || 0} / {points(q)}
                </b>
              </summary>
              <div className="stack mt-4">
                <Favorite id={id} />
                <Media q={q} />
                {!a?.checked || !['java', 'essay'].includes(q.type) || s.mode === 'cards' ? (
                  <Response q={q} a={a} />
                ) : null}
                <Feedback q={q} a={a || {}} />
              </div>
            </details>
          )
        })}
      </section>
    </div>
  )
}
