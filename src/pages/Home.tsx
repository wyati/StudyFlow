import {
  ArrowRight,
  CalendarDays,
  Sun,
  Moon,
  Monitor,
  ChevronRight,
  CircleCheck,
  Clock3,
  History,
  Play,
  RotateCcw,
  Target,
  ListFilter,
  BookOpen,
  Layers3,
  Timer,
  SlidersHorizontal,
} from 'lucide-react'
import { dayKey } from '../planner'
import { bank, subjects, questions, inTopic, subjectTitle } from '../data/catalog'
import type { Subject } from '../data/schema'
import { runPath, subjectPath, useApp } from '../context'
import { modes, date, done, duration, percent, type Session, type Mode } from '../model'
import { summary, stats, totals } from '../progress'
import { Bar, Empty, Header, SubjectTile, Tile } from '../ui'
export function Metrics({ values, review }: { values: ReturnType<typeof stats>; review?: number }) {
  const { go } = useApp()
  return (
    <div className="metrics">
      {[
        { icon: CircleCheck, name: 'Решено заданий', value: values.count, tone: 'purple' },
        { icon: Target, name: 'Точность', value: values.count ? values.accuracy + '%' : '—', tone: 'green' },
        {
          icon: RotateCcw,
          name: review === undefined ? 'Уникальных вопросов' : 'К повторению',
          value: review ?? values.unique,
          tone: 'orange',
        },
        {
          icon: Clock3,
          name: 'Время подготовки',
          value: values.time ? duration(values.time) : '0 мин',
          tone: 'blue',
        },
      ].map(({ icon, name, value, tone }, i) => {
        const content = (
          <>
            <Tile icon={icon} tone={tone} />
            <div>
              <strong>{value}</strong>
              <p>{name}</p>
            </div>
          </>
        )
        return review === undefined ? (
          <div key={name} className="panel metric">
            {content}
          </div>
        ) : (
          <button key={name} className="panel metric lift" onClick={() => go(i === 2 ? 'review' : 'stats')}>
            {content}
          </button>
        )
      })}
    </div>
  )
}
function quantity(n: number, forms: string[]) {
  return (
    n + ' ' + forms[n % 100 > 10 && n % 100 < 15 ? 2 : n % 10 === 1 ? 0 : n % 10 >= 2 && n % 10 <= 4 ? 1 : 2]
  )
}
function arranged(p: { hidden: string[]; subjectOrder: string[]; pinned: string[] }, home: boolean) {
  const position = (id: string) => (p.subjectOrder.includes(id) ? p.subjectOrder.indexOf(id) : Infinity)
  return subjects
    .filter((s) => !home || !p.hidden.includes(s.id))
    .sort(
      (a, b) =>
        Number(p.pinned.includes(b.id)) - Number(p.pinned.includes(a.id)) || position(a.id) - position(b.id),
    )
}
export function Subjects({ home = false }: { home?: boolean }) {
  const { progress, go, setup, data, set } = useApp()
  const prefs = data.settings,
    list = arranged(prefs, home)
  function toggle(k: 'hidden' | 'pinned', id: string) {
    const ids = prefs[k]
    set((d) => ({
      ...d,
      settings: { ...d.settings, [k]: ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id] },
    }))
  }
  function move(i: number, j: number) {
    const ids = list.map((x) => x.id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    set((d) => ({ ...d, settings: { ...d.settings, subjectOrder: ids } }))
  }
  if (!list.length) return <p>Все предметы скрыты. Вернуть их можно в разделе «Предметы».</p>
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {list.map((s, i) => {
        const t = summary(bank(s.id), progress)
        return (
          <article className="panel subject lift stack" key={s.id}>
            <button className="row subject-main" onClick={() => go(subjectPath(s.id))}>
              <SubjectTile s={s} />
              <div>
                <h3>{s.title}</h3>
                {prefs.pinned.includes(s.id) && <span className="purple small">Закреплено</span>}
                <p>
                  {quantity(s.topics.length, ['тема', 'темы', 'тем'])} <span className="dot" />{' '}
                  {quantity(t.total, ['вопрос', 'вопроса', 'вопросов'])}
                </p>
              </div>
              <ChevronRight size={20} className="ml-auto shrink-0 muted" />
            </button>
            {!home && (
              <>
                <p>{s.description}</p>
                <div className="wrap relative z-1">
                  <button className="chip" onClick={() => toggle('pinned', s.id)}>
                    {prefs.pinned.includes(s.id) ? 'Открепить' : 'Закрепить'}
                  </button>
                  <button className="chip" onClick={() => toggle('hidden', s.id)}>
                    {prefs.hidden.includes(s.id) ? 'На главную' : 'Скрыть с главной'}
                  </button>
                  {[-1, 1].map((delta) => (
                    <button
                      key={delta}
                      className="chip"
                      aria-label={delta < 0 ? 'Переместить выше' : 'Переместить ниже'}
                      disabled={
                        !list[i + delta] ||
                        prefs.pinned.includes(s.id) !== prefs.pinned.includes(list[i + delta].id)
                      }
                      onClick={() => move(i, i + delta)}
                    >
                      {delta < 0 ? '↑' : '↓'}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div>
              <div className="between small mb-2.5">
                <span>
                  Изучено {t.learned} из {t.total}
                </span>
                <b className={s.icon === 'code' ? 'blue' : 'purple'}>{t.percent}%</b>
              </div>
              <Bar n={t.percent} blue={s.icon === 'code'} />
            </div>
            {!home && (
              <button
                className="secondary relative z-1"
                onClick={() =>
                  t.total ? setup({ subject: s.id, mode: 'practice' }) : go('materials/' + s.id)
                }
              >
                {t.total ? 'Настроить тренировку' : 'Добавить вопросы'} <SlidersHorizontal size={17} />
              </button>
            )}
          </article>
        )
      })}
    </div>
  )
}
export function HistoryList({ items }: { items: Session[] }) {
  const { go } = useApp()
  return (
    <div className="panel divided">
      {items.length ? (
        items.map((s) => (
          <button key={s.id} onClick={() => go(runPath(s))} className="history">
            <Tile icon={s.end ? History : Play} />
            <div className="mr-auto">
              <strong>{subjectTitle(s.subject) || s.source}</strong>
              {s.source && s.subject !== 'mixed' && <p>{s.source}</p>}
              <p>
                {modes[s.mode]} · {date(s.end || s.updated)} · {duration(s.elapsed)}
              </p>
            </div>
            <b className="purple">{s.end ? totals(s).accuracy + '%' : 'Продолжить'}</b>
            <ChevronRight size={17} />
          </button>
        ))
      ) : (
        <Empty icon={History} title="Пока нет завершённых тренировок">
          <p>Здесь появятся результаты ваших занятий.</p>
        </Empty>
      )}
    </div>
  )
}
import { courseFor } from '../course'
import { CourseCard, CoursePicker } from '../course/Links'
import { TodayPlan } from './Calendar'
import { IconButton, Modal } from '../ui'
import { useState } from 'react'
import { Reminder } from './Backups'
export function Home() {
  const { data, set, go, progress, setup } = useApp()
  const [themes, showThemes] = useState(false)
  const sorted = [...data.sessions].sort((a, b) => b.updated - a.updated)
  const active = sorted.filter((s) => !s.end),
    s = active[0],
    finished = sorted.filter((s) => s.end)
  const visible = arranged(data.settings, true)
  const primary = visible[0] || subjects[0]
  const plan = data.agenda.plans
    .filter((p) => p.deadline >= dayKey() && visible.some((v) => v.id === p.subject))
    .sort((a, b) => a.deadline.localeCompare(b.deadline))[0]
  const recent = sorted.find((x) => x.recipe && visible.some((v) => v.id === x.subject))
  const t = summary(questions, progress)
  const count = s
    ? s.ids.filter((id) => (s.mode === 'exam' ? done(s.answers[id]) : s.answers[id]?.result)).length
    : 0
  return (
    <div className="dashboard">
      <Header title="Главная">
        <div className="row home-tools">
          <button className="date-button" aria-label="Открыть календарь" onClick={() => go('calendar')}>
            <time className="row">
              <CalendarDays size={17} />
              {new Date()
                .toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })
                .replace(/^./, (c) => c.toUpperCase())}
            </time>
          </button>
          <IconButton
            icon={data.settings.theme === 'dark' ? Moon : data.settings.theme === 'light' ? Sun : Monitor}
            label="Тема оформления"
            click={() => showThemes(true)}
          />
        </div>
        {themes && (
          <Modal title="Тема оформления" close={() => showThemes(false)}>
            {(['light', 'dark', 'system'] as const).map((theme, i) => (
              <button
                className={'secondary ' + (theme === data.settings.theme ? 'selected' : '')}
                key={theme}
                onClick={() => {
                  set((d) => ({ ...d, settings: { ...d.settings, theme } }))
                  showThemes(false)
                }}
              >
                {['Светлая', 'Тёмная', 'Системная'][i]}
              </button>
            ))}
          </Modal>
        )}
      </Header>
      <Reminder />
      <section className="hero">
        <div className="hero-inner">
          {plan && (
            <button className="link" onClick={() => go('calendar')}>
              {plan.kind} · {subjectTitle(plan.subject)} ·{' '}
              {plan.deadline === dayKey()
                ? 'сегодня'
                : 'осталось дней — ' +
                  Math.round((Date.parse(plan.deadline) - Date.parse(dayKey())) / 86400000)}
            </button>
          )}
          <h2>{s ? subjectTitle(s.subject) || s.source : 'Начните подготовку'}</h2>
          {s ? (
            <>
              <p>
                {modes[s.mode]} · {s.submitted ? 'Самопроверка' : count + ' из ' + s.ids.length + ' вопросов'}
              </p>
              <Bar n={percent(count, s.ids.length)} />
            </>
          ) : (
            <p>Выберите предмет и настройте тренировку под себя.</p>
          )}
          <button
            className="primary"
            onClick={() => (s ? go(runPath(s)) : setup({ subject: primary.id, mode: 'practice' }))}
          >
            <Play size={16} fill="currentColor" />
            {s ? 'Продолжить' : 'Начать тренировку'}
          </button>
          {s && (
            <button
              className="text-button ml-4"
              onClick={() => setup({ subject: s.subject, mode: 'practice' })}
            >
              Новая тренировка
            </button>
          )}
        </div>
      </section>
      <TodayPlan />
      <CoursePicker ids={visible.map((v) => v.id)} />
      <section className="stack">
        <div className="between flex-wrap">
          <h2>Быстрый старт</h2>
          {recent && (
            <button
              className="link"
              onClick={() =>
                setup({
                  subject: recent.subject,
                  mode: recent.mode,
                  strategy: recent.strategy === 'control' ? undefined : recent.strategy,
                  previous: recent,
                })
              }
            >
              Последние настройки · {subjectTitle(recent.subject)}
            </button>
          )}
        </div>
        <div className="launches">
          {(['adaptive', 'exam', 'intensive', 'ticket', 'cards', 'errors'] as const).map((key, i) => {
            const Icon = [Target, Timer, Clock3, BookOpen, Layers3, RotateCcw][i]
            return (
              <button
                key={key}
                className="panel lift row"
                onClick={() =>
                  setup({
                    subject: primary.id,
                    strategy: key === 'adaptive' || key === 'intensive' || key === 'ticket' ? key : undefined,
                    mode:
                      key === 'ticket' || key === 'exam'
                        ? 'exam'
                        : key === 'cards' || key === 'errors'
                          ? key
                          : 'practice',
                  })
                }
              >
                <Icon size={20} />
                {['Адаптивная тренировка', 'Экзамен', 'Интенсив', 'Билеты', 'Карточки', 'Мои ошибки'][i]}
              </button>
            )
          })}
        </div>
      </section>
      <Metrics values={stats(data.events, data.sessions)} review={t.due} />
      <section>
        <div className="section-title">
          <h2>Предметы</h2>
          <button className="link" onClick={() => go('subjects')}>
            Все предметы <ArrowRight />
          </button>
        </div>
        <Subjects home />
      </section>
      <button className="panel lift mistakes row" onClick={() => go('errors')}>
        <Tile icon={RotateCcw} tone="orange" />
        <div>
          <h3>Работа над ошибками</h3>
          <p>{t.errors ? 'Вопросов для разбора — ' + t.errors : 'Пока нет вопросов с ошибками'}</p>
        </div>
        <ArrowRight className="ml-auto muted shrink-0" size={20} />
      </button>
      {active.length > 1 && (
        <section>
          <h2 className="mb-4">Другие начатые занятия</h2>
          <HistoryList items={active.slice(1)} />
        </section>
      )}
      <section>
        <div className="section-title">
          <h2>Последние тренировки</h2>
          <button className="link" onClick={() => go('stats')}>
            Статистика <ArrowRight />
          </button>
        </div>
        <HistoryList items={finished.slice(0, 3)} />
      </section>
    </div>
  )
}
export const modeIcons = {
  learn: BookOpen,
  practice: ListFilter,
  exam: Timer,
  errors: RotateCcw,
  cards: Layers3,
}
export const modeText = {
  learn: 'Подсказки и разбор решений',
  practice: 'Свой набор заданий',
  exam: 'Проверка после сдачи',
  errors: 'Закрепление материала',
  cards: 'Интервальное повторение',
}
export function SubjectPage({ s }: { s: Subject }) {
  const { progress, go, setup } = useApp(),
    qs = bank(s.id),
    t = summary(qs, progress)
  return (
    <div className="page">
      <Header title={s.title} back="subjects">
        <button className="secondary" onClick={() => go('materials/' + s.id)}>
          Мои материалы
        </button>
        <button className="secondary" onClick={() => go('bank/' + s.id)}>
          <BookOpen size={18} />
          Банк вопросов
        </button>
      </Header>
      <section className="panel pad stack">
        <div className="between">
          <div className="row">
            <SubjectTile s={s} />
            <div>
              <h3>
                Изучено {t.learned} из {t.total}
              </h3>
              <p>{s.description}</p>
            </div>
          </div>
          <h2 className="purple">{t.percent}%</h2>
        </div>
        <Bar n={t.percent} />
        <div className="wrap text-sm muted">
          <span>Не решено · {t.newCount}</span>
          <span>С ошибками · {t.errors}</span>
          <span>К повторению · {t.due}</span>
          <span>Точность · {t.attempted ? t.accuracy + '%' : '—'}</span>
        </div>
      </section>
      <CourseCard subject={s.id} />
      {t.total > 0 ? (
        <section>
          <h2 className="mb-4">Режимы подготовки</h2>
          <div className="mode-grid">
            {(Object.keys(modes) as Mode[]).map((mode) => (
              <button
                className="panel pad lift stack"
                key={mode}
                onClick={() =>
                  mode === 'errors' && !t.errors ? go('errors/' + s.id) : setup({ subject: s.id, mode })
                }
              >
                <Tile icon={modeIcons[mode]} />
                <div>
                  <strong>{courseFor(s.id) && mode === 'learn' ? 'С подсказками' : modes[mode]}</strong>
                  <p>{modeText[mode]}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <button className="primary" onClick={() => go('materials/' + s.id)}>
          Добавить первый вопрос
        </button>
      )}
      <section>
        <h2 className="mb-4">Темы</h2>
        <div className="panel divided">
          {s.topics.map((topic) => {
            const m = summary(
              qs.filter((q) => inTopic(q, topic.id)),
              progress,
            )
            return (
              <button
                className="history"
                key={topic.id}
                onClick={() =>
                  m.total
                    ? setup({ topic: topic.id, subject: s.id, mode: 'practice' })
                    : go('materials/' + s.id)
                }
              >
                <div className={'mr-auto ' + (topic.parent ? 'pl-6' : '')}>
                  <strong>{topic.title}</strong>
                  <p>
                    Изучено {m.learned} из {m.total} · С ошибками {m.errors} · Точность{' '}
                    {m.attempted ? m.accuracy + '%' : '—'}
                  </p>
                </div>
                <b className="purple">{m.percent}%</b>
                <ChevronRight size={18} />
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
