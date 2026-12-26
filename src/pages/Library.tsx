import { useState } from 'react'
import { BookOpen, RotateCcw, Search, Star, Play, ChevronDown } from 'lucide-react'
import {
  byId,
  subjects,
  questions,
  topicName,
  owner,
  inTopic,
  matchesQuery,
  sourceLabel,
} from '../data/catalog'
import { useApp, subjectPath } from '../context'
import { date } from '../model'
import { labels } from '../data/schema'
import { SavedLinks } from '../course/Links'
import { Empty, Favorite, Header, Media, Rich } from '../ui'
import { ContextOptions, Solution } from '../questions/Feedback'
import { SourcePicker } from './Sources'
import { allSources, scoped, type Scope } from '../data/sources'
import { builtIn } from '../data/personal'
export function SubjectFilter({
  id,
  change,
  all = true,
}: {
  id: string
  change: (v: string) => void
  all?: boolean
}) {
  return (
    <select aria-label="Предмет" value={id} onChange={(e) => change(e.target.value)}>
      {all && <option value="">Все предметы</option>}
      {subjects.map((s) => (
        <option key={s.id} value={s.id}>
          {s.title}
        </option>
      ))}
    </select>
  )
}
export function OriginFilter({ value, change }: { value: string; change: (v: string) => void }) {
  return (
    <select value={value} aria-label="Материалы" onChange={(e) => change(e.target.value)}>
      <option value="">Все материалы</option>
      <option value="topic">Вопросы к зачёту</option>
      <option value="exercise">Дополнительные упражнения</option>
    </select>
  )
}
export function Library({ page, id }: { page: string; id: string }) {
  const { data, progress, setup } = useApp()
  const [subject, select] = useState(id || ''),
    [scope, setScope] = useState<Scope>(allSources),
    [topic, choose] = useState(''),
    [search, type] = useState(''),
    [origin, filter] = useState(''),
    [pageIndex, jump] = useState(0)
  const bank = page === 'bank',
    fav = page === 'favorites',
    err = page === 'errors'
  const title = bank ? 'Банк вопросов' : fav ? 'Избранное' : err ? 'Работа над ошибками' : 'К повторению'
  const available = scoped(questions, scope).filter(
    (q) =>
      bank ||
      (fav && data.favorites.includes(q.id)) ||
      (!fav && (progress(q).error || (!err && progress(q).overdue))),
  )
  const list = available.filter(
    (q) =>
      (!subject || owner(q).id === subject) &&
      inTopic(q, topic) &&
      (!origin || q.origin?.kind === origin) &&
      matchesQuery(q, search),
  )
  const size = 20,
    pages = Math.ceil(list.length / size),
    current = Math.max(0, Math.min(pages - 1, pageIndex))
  const pagination = pages > 1 && (
    <div className="between flex-wrap">
      <button
        className="secondary"
        disabled={!current}
        onClick={() => {
          jump(current - 1)
          window.scrollTo(0, 0)
        }}
      >
        Назад
      </button>
      <select
        className="max-w-40!"
        aria-label="Страница банка"
        value={current}
        onChange={(e) => {
          jump(+e.target.value)
          window.scrollTo(0, 0)
        }}
      >
        {Array.from({ length: pages }, (_, i) => (
          <option value={i} key={i}>
            {i * size + 1}–{Math.min(list.length, (i + 1) * size)} из {list.length}
          </option>
        ))}
      </select>
      <button
        className="secondary"
        disabled={current >= pages - 1}
        onClick={() => {
          jump(current + 1)
          window.scrollTo(0, 0)
        }}
      >
        Далее
      </button>
    </div>
  )
  if (!fav && !bank) list.sort((a, b) => progress(b).priority - progress(a).priority)
  const launch = (ids: string[]) =>
    setup({
      ids,
      subject: subject || owner(byId[ids[0]]).id,
      source: title,
      mode: err ? 'errors' : 'practice',
    })
  return (
    <div className="page">
      <Header title={title} back={id ? subjectPath(id) : undefined}>
        {!!list.length && (
          <button className="primary" onClick={() => launch(list.map((q) => q.id))}>
            <Play size={16} fill="currentColor" />
            Начать тренировку ({list.length})
          </button>
        )}
      </Header>
      {fav && <SavedLinks />}
      {!fav && !bank && (
        <p>
          {err
            ? 'Чтобы исправить ошибку, ответьте правильно без подсказок в двух разных занятиях подряд.'
            : 'Здесь собраны вопросы с ошибками и те, для которых наступил срок повторения.'}
        </p>
      )}
      <div className="filters">
        <label className="search">
          <Search size={18} />
          <input
            aria-label="Поиск вопросов"
            value={search}
            onChange={(e) => {
              type(e.target.value)
              jump(0)
            }}
            placeholder="Текст или номер вопроса"
          />
        </label>
        {!bank && (
          <SubjectFilter
            id={subject}
            change={(v) => {
              select(v)
              setScope(allSources)
              choose('')
              filter('')
              jump(0)
            }}
          />
        )}
        {subject && available.some((q) => owner(q).id === subject && q.origin?.kind === 'topic') && (
          <OriginFilter
            value={origin}
            change={(v) => {
              filter(v)
              jump(0)
            }}
          />
        )}
        <select
          aria-label="Тема"
          value={topic}
          onChange={(e) => {
            choose(e.target.value)
            jump(0)
          }}
        >
          <option value="">Все темы</option>
          {subjects
            .filter((s) => !subject || s.id === subject)
            .flatMap((s) => s.topics)
            .filter((t) => available.some((q) => inTopic(q, t.id) && (!origin || q.origin?.kind === origin)))
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
        </select>
      </div>
      <SourcePicker
        subject={subject}
        value={scope}
        change={(v) => {
          setScope(v)
          choose('')
          filter('')
          jump(0)
        }}
      />
      {pagination}
      {!list.length ? (
        <section className="panel">
          <Empty
            icon={fav ? Star : bank ? BookOpen : RotateCcw}
            title={
              available.length || scope.kind !== 'all'
                ? 'Ничего не найдено'
                : fav
                  ? 'В избранном пока нет вопросов'
                  : err
                    ? 'Вопросов с ошибками пока нет'
                    : 'Пока нечего повторять'
            }
          >
            {fav && !available.length && <p>Нажмите звёздочку рядом с вопросом, чтобы сохранить его.</p>}
          </Empty>
        </section>
      ) : (
        <div className="stack">
          {list.slice(current * size, (current + 1) * size).map((q) => {
            const t = progress(q)
            return (
              <div className="panel pad stack" key={q.id}>
                <div className="between">
                  <p>
                    {!builtIn(q.id) && <span className="green">Мой вопрос · </span>}
                    {q.origin && <span className="purple">{sourceLabel(q)} · </span>}
                    {topicName(q.topic)} · {labels[q.type]} · {q.difficulty}
                  </p>
                  <Favorite id={q.id} />
                </div>
                <strong>
                  <Rich text={q.prompt} />
                </strong>
                <Media q={q} />
                {'template' in q && <pre>{q.template}</pre>}
                {'options' in q && <ContextOptions q={q} />}
                <p>
                  {t.level} · Попыток — {t.attempts}
                  {t.due ? ' · Повторение ' + date(t.due) : ''}
                  {t.error ? ' · Без подсказок ' + t.streak + '/2' : ''}
                </p>
                <div className="between flex-wrap">
                  <details className="grow basis-48">
                    <summary>
                      <ChevronDown size={16} />
                      Показать решение
                    </summary>
                    <Solution q={q} />
                  </details>
                  <button className="secondary" onClick={() => launch([q.id])}>
                    Решить
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
      {pagination}
    </div>
  )
}
