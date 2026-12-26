import { TheoryLinks } from '../course/Links'
import { useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  CalendarCheck,
  RefreshCw,
  Pencil,
  Trash2,
  Play,
} from 'lucide-react'
import { useApp, runPath } from '../context'
import { byId, questions, subjects, topicName, bank, personal } from '../data/catalog'
import { createSession } from '../session'
import { type Store, percent } from '../model'
import {
  asDate,
  buildAgenda,
  completion,
  dayKey,
  forecast,
  shift,
  shortDate,
  studyDates,
  weekday,
  weekNames,
  type Plan,
  type Slot,
  type Agenda,
  planSchema,
} from '../planner'
import { Header, Bar, IconButton, Modal, NumberField } from '../ui'
import { SubjectFilter } from './Library'
import { SourcePicker } from './Sources'
import { allSources, scoped, caption, type Scope } from '../data/sources'

// Keep hidden plans in storage for undo, but never offer deleted questions as today's assignment.
function useStudyCalendar() {
  const app = useApp()
  if (!personal.deleted.length) return app
  const a = app.data.agenda
  const visible = new Set(questions.map((q) => q.id))
  const plans = a.plans.filter((p) => scoped(questions, p.scope).some((q) => p.topics.includes(q.topic)))
  const planIds = new Set(plans.map((p) => p.id))
  const slots = a.slots.flatMap((s) => {
    if (!planIds.has(s.plan)) return []
    const ids = s.ids.filter((id) => visible.has(id))
    return ids.length ? [{ ...s, ids, minutes: Math.ceil((s.minutes * ids.length) / s.ids.length) }] : []
  })
  return { ...app, data: { ...app.data, agenda: { ...a, plans, slots } } }
}
const title = (p: Plan) => subjects.find((s) => s.id === p.subject)?.title || 'Архив'
const topics = (id: string, scope?: Scope) => {
  const known = new Set(scoped(bank(id), scope).map((q) => q.topic))
  return subjects.find((s) => s.id === id)?.topics.filter((t) => known.has(t.id)) || []
}
const names = (s: Slot) => [...new Set(s.ids.map((id) => topicName(byId[id].topic)))].join(' · ')
const minutes = (slots: Slot[]) => slots.reduce((a, s) => a + s.minutes, 0)
const paceNames = {
  auto: 'Рекомендуемый',
  topics: 'Темы в день',
  questions: 'Задания в день',
  minutes: 'Минуты в день',
  manual: 'Назначить даты темам',
}
const findPlan = (agenda: Agenda, s: Slot) => agenda.plans.find((p) => p.id === s.plan)!
function missed(data: Store, today: string) {
  return data.agenda.slots.filter(
    (s) =>
      s.date < today &&
      findPlan(data.agenda, s).deadline > today &&
      !completion(s, findPlan(data.agenda, s), data.events).met,
  )
}
function Launch({ ids, date }: { ids: string[]; date: string }) {
  const { data, start, go } = useApp()
  const source = 'План на ' + shortDate(date) + ' ' + date.slice(0, 4)
  const session = data.sessions.find(
    (s) =>
      !s.end &&
      s.source === source &&
      ids.every((id) => s.ids.includes(id)) &&
      ids.some((id) => !s.answers[id]?.result),
  )
  if (!ids.length)
    return (
      <strong className="green row">
        <CalendarCheck size={18} />
        Выполнено
      </strong>
    )
  return (
    <button
      className="primary"
      onClick={() =>
        session
          ? go(runPath(session))
          : start(
              createSession(
                [...new Set(ids)],
                'practice',
                data.settings.mix,
                undefined,
                source,
                data.settings.noCode,
              ),
            )
      }
    >
      <Play size={16} />
      {session ? 'Продолжить план' : 'Начать занятие'}
    </button>
  )
}
export function TodayPlan() {
  const { data, go } = useStudyCalendar()
  const { agenda: a } = data,
    today = dayKey()
  const slots = a.slots.filter((s) => s.date === today)
  const due = a.plans.filter((p) => p.deadline === today)
  const overdue = missed(data, today)
  const next = a.slots.find((s) => s.date > today)
  if (!a.plans.some((p) => p.deadline >= today)) return null
  const pending = slots.flatMap((s) => completion(s, findPlan(a, s), data.events).pending)
  return (
    <section className="panel pad between wrap">
      <div className="stack plan-summary">
        <button className="row link" onClick={() => go('calendar')}>
          <CalendarDays size={19} />
          План на сегодня <ChevronRight size={16} />
        </button>
        {due.map((p) => (
          <strong key={p.id}>
            {p.kind} · {title(p)}
          </strong>
        ))}
        {slots.length ? (
          <>
            <h3>{[...new Set(slots.map((s) => title(findPlan(a, s))))].join(' и ')}</h3>
            <p>
              Осталось заданий — {new Set(pending).size} · На весь день ≈ {minutes(slots)} мин
            </p>
          </>
        ) : (
          !due.length && <p>{next ? 'Ближайшее занятие — ' + shortDate(next.date) : 'Сегодня нет занятий'}</p>
        )}
        {slots.some((s) => findPlan(a, s).subject === 'oop-java') && (
          <p className="small">В новых планах заложено по 5 минут на чтение каждого нового урока ООП.</p>
        )}
        {!!overdue.length && (
          <button className="orange" onClick={() => go('calendar')}>
            Есть пропуски. Посмотреть варианты переноса →
          </button>
        )}
      </div>
      <TheoryLinks ids={pending} />
      {!!slots.length && <Launch ids={pending} date={today} />}
    </section>
  )
}

function Month({ date, select }: { date: string; select: (d: string) => void }) {
  const { data } = useStudyCalendar(),
    a = data.agenda,
    today = dayKey()
  const first = date.slice(0, 7) + '-01'
  const start = shift(first, -weekday(first))
  const next = shift(first, 32).slice(0, 7) + '-01'
  const days = Math.ceil((asDate(shift(next, -1)).getDate() + weekday(first)) / 7) * 7
  const activity = new Set(data.events.map((e) => dayKey(new Date(e.date))))
  return (
    <div className="panel pad stack month">
      <div className="between wrap">
        <h2>{asDate(date).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}</h2>
        <div className="row">
          <IconButton icon={ChevronLeft} label="Предыдущий месяц" click={() => select(shift(first, -1))} />
          <button className="link" onClick={() => select(today)}>
            Сегодня
          </button>
          <IconButton icon={ChevronRight} label="Следующий месяц" click={() => select(next)} />
        </div>
      </div>
      <div className="cal-grid">
        {weekNames.map((n) => (
          <span className="small" key={n}>
            {n}
          </span>
        ))}
        {Array.from({ length: days }, (_, i) => {
          const d = shift(start, i),
            slots = a.slots.filter((s) => s.date === d)
          const due = a.plans.filter((p) => p.deadline === d)
          const studied = activity.has(d)
          const total = minutes(slots)
          const desc = [
            shortDate(d),
            ...due.map((p) => p.kind + ' · ' + title(p)),
            total ? total + ' мин' : '',
            studied ? 'Есть ответы' : '',
          ]
            .filter(Boolean)
            .join(', ')
          return (
            <button
              key={d}
              title={desc}
              aria-label={desc}
              aria-pressed={d === date}
              aria-current={d === today ? 'date' : undefined}
              className={d < first || d >= next ? 'out' : ''}
              onClick={() => select(d)}
            >
              {asDate(d).getDate()}
              <span className="dots">
                {!!slots.length && <i className="purple" />}
                {studied && <i className="green" />}
                {!!due.length && <i className="orange" />}
              </span>
            </button>
          )
        })}
      </div>
      <div className="row wrap dots small">
        <span>
          <i className="purple" />
          По плану
        </span>
        <span>
          <i className="green" />
          Занимался
        </span>
        <span>
          <i className="orange" />
          Проверка знаний
        </span>
      </div>
    </div>
  )
}
function Day({ date, add }: { date: string; add: () => void }) {
  const { data, go } = useStudyCalendar(),
    a = data.agenda
  const slots = a.slots.filter((s) => s.date === date)
  const due = a.plans.filter((p) => p.deadline === date)
  const events = data.events.filter((e) => dayKey(new Date(e.date)) === date)
  const sessions = data.sessions.filter((s) => events.some((e) => e.session === s.id))
  const budget = a.week[weekday(date)]
  return (
    <section className="panel pad stack day-panel">
      <div>
        <h2>
          {asDate(date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long' })}
        </h2>
        {!!slots.length && (
          <p className={minutes(slots) > budget ? 'orange' : ''}>
            По плану ≈ {minutes(slots)} мин из {budget} мин
          </p>
        )}
      </div>
      {due.map((p) => (
        <strong className="orange" key={p.id}>
          {p.kind} · {title(p)}
        </strong>
      ))}
      {!slots.length && !due.length && (
        <p>
          {date < dayKey()
            ? 'На этот день занятий не было запланировано.'
            : 'Занятий пока нет. Выберите дату зачёта или экзамена, чтобы распределить темы по дням.'}
        </p>
      )}
      {slots.map((s, i) => {
        const p = findPlan(a, s),
          state = completion(s, p, data.events)
        return (
          <article key={i} className="stack plan-summary">
            <h3>
              {title(p)} {s.review && '· Повторение'}
            </h3>
            <p>{names(s)}</p>
            <TheoryLinks ids={s.ids} brief={s.review} />
            <Bar n={percent(state.answered, s.ids.length)} />
            <p>
              Ответов {state.answered} из {s.ids.length} · ≈ {s.minutes} мин
              {state.answered ? ' · Верно ' + state.accuracy + '%' : ''}
            </p>
            {!state.met && p.rule !== 'all' && (
              <small className="muted">
                Цель — {p.rule === 'correct' ? 100 : p.target}% правильных ответов
              </small>
            )}
            {date > dayKey() && (s.review || p.start > dayKey()) ? (
              <small className="purple">Доступно с {shortDate(s.review ? date : p.start)}</small>
            ) : (
              <Launch ids={state.pending} date={date} />
            )}
          </article>
        )
      })}
      {date >= dayKey() && (
        <button className="secondary" onClick={add}>
          <Plus size={16} />
          Добавить событие
        </button>
      )}
      {!!events.length && (
        <div className="stack plan-summary">
          <h3>Активность</h3>
          <p>
            Ответов — {events.length} · Верно —{' '}
            {percent(events.filter((e) => e.result === 'correct').length, events.length)}%
          </p>
          {sessions.map((s) => (
            <button key={s.id} className="link" onClick={() => go(runPath(s))}>
              {s.end ? 'Результат' : 'Продолжить'} ·{' '}
              {s.source || subjects.find((t) => t.id === s.subject)?.title || 'Тренировка'}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

type Preview = ReturnType<typeof buildAgenda>
function PlanForm({
  initialWeek,
  initial,
  close,
  preview,
}: {
  initialWeek: number[]
  initial: Plan
  close: () => void
  preview: (r: Preview) => void
}) {
  const { data } = useStudyCalendar()
  const [p, edit] = useState(() => ({
      ...initial,
      topics: initial.topics.filter((id) => topics(initial.subject, initial.scope).some((t) => t.id === id)),
    })),
    [week, setWeek] = useState(initialWeek)
  const update = (patch: Partial<Plan>) => edit({ ...p, ...patch })
  const all = topics(p.subject, p.scope)
  const count = scoped(bank(p.subject), p.scope).filter((q) => p.topics.includes(q.topic)).length
  const existing = data.agenda.plans.some((x) => x.id === p.id)
  const today = dayKey()
  const valid = planSchema.safeParse(p).success
  const dates = valid && p.deadline <= shift(today, 366) ? studyDates(p, week, today) : []
  const learning = dates.slice(0, Math.max(1, dates.length - p.review))
  const manual = p.pace === 'manual'
  const plans = [...data.agenda.plans.filter((x) => x.id !== p.id), p]
  const error = !all.length
    ? 'В этом источнике нет доступных вопросов. Измените выбор.'
    : !p.topics.length || !count
      ? 'Выберите хотя бы одну тему.'
      : !existing && !!p.start && p.start < today
        ? 'Начало подготовки не может быть в прошлом.'
        : !valid || week.some((n) => !Number.isInteger(n) || n < 0 || n > 1440)
          ? 'Проверьте даты и числовые поля.'
          : p.deadline > shift(today, 366)
            ? 'Выберите дату в пределах ближайшего года.'
            : !dates.length
              ? 'Нужен хотя бы один учебный день до события.'
              : plans.some(
                    (x) =>
                      x.deadline > today &&
                      studyDates(x, data.agenda.week, today).length &&
                      !studyDates(x, week, today).length,
                  )
                ? 'С таким бюджетом времени для другого события не останется учебных дней.'
                : manual && p.topics.some((id) => !learning.includes(p.manual[id]))
                  ? 'Назначьте каждой теме доступный день до повторения.'
                  : ''
  return (
    <Modal title={existing ? 'Изменить план' : 'Новое событие'} close={close}>
      <div className="form-grid">
        <label>
          Предмет
          <SubjectFilter
            id={p.subject}
            all={false}
            change={(subject) =>
              update({ subject, scope: allSources, topics: topics(subject).map((t) => t.id), manual: {} })
            }
          />
        </label>
        <label>
          Событие
          <select value={p.kind} onChange={(e) => update({ kind: e.target.value as Plan['kind'] })}>
            {planSchema.shape.kind.options.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Начало подготовки
          <input
            type="date"
            min={existing ? undefined : today}
            value={p.start}
            onChange={(e) => update({ start: e.target.value })}
          />
        </label>
        <label>
          Дата события
          <input
            type="date"
            min={shift(today, 1)}
            max={shift(today, 366)}
            value={p.deadline}
            onChange={(e) => update({ deadline: e.target.value })}
          />
        </label>
      </div>
      <SourcePicker
        subject={p.subject}
        plan
        value={p.scope}
        change={(scope) => update({ scope, topics: topics(p.subject, scope).map((t) => t.id), manual: {} })}
      />
      <details className="plan-options" open={manual || undefined}>
        <summary>
          Темы · {p.topics.length} из {all.length} · Вопросов {count}
        </summary>
        <div className="row wrap">
          <button className="link" onClick={() => update({ topics: all.map((t) => t.id) })}>
            Выбрать все
          </button>
          <button className="link" onClick={() => update({ topics: [] })}>
            Снять выбор
          </button>
        </div>
        {all.map((t) => (
          <div key={t.id}>
            <label className="row">
              <input
                type="checkbox"
                checked={p.topics.includes(t.id)}
                onChange={(e) =>
                  update({
                    topics: e.target.checked ? [...p.topics, t.id] : p.topics.filter((x) => x !== t.id),
                  })
                }
              />
              {t.title}
            </label>
            {manual && p.topics.includes(t.id) && (
              <select
                aria-label={'Дата · ' + t.title}
                value={p.manual[t.id] || ''}
                onChange={(e) => {
                  const manual = { ...p.manual }
                  if (e.target.value) manual[t.id] = e.target.value
                  else delete manual[t.id]
                  update({ manual })
                }}
              >
                <option value="">Выберите день</option>
                {learning.map((d) => (
                  <option key={d} value={d}>
                    {shortDate(d)} · {weekNames[weekday(d)]}
                  </option>
                ))}
              </select>
            )}
          </div>
        ))}
      </details>
      <div className="stack plan-summary">
        <h3>Дни занятий</h3>
        <p>
          Отметьте дни для этого предмета. Время в минутах делится между всеми предметами. Ноль означает
          выходной.
        </p>
        <div className="week-grid">
          {weekNames.map((day, i) => (
            <div key={day}>
              <button
                aria-pressed={p.days[i]}
                onClick={() => update({ days: p.days.map((v, j) => (i === j ? !v : v)) })}
              >
                {day}
              </button>
              <input
                aria-label={day + ' · минут'}
                type="number"
                min="0"
                max="1440"
                value={Number.isNaN(week[i]) ? '' : week[i]}
                onChange={(e) => setWeek(week.map((v, j) => (i === j ? e.target.valueAsNumber : v)))}
              />
            </div>
          ))}
        </div>
      </div>
      <NumberField
        title="Дней на повторение"
        min={0}
        max={30}
        value={p.review}
        set={(review) => update({ review })}
      />
      <label>
        Темп подготовки
        <select
          value={p.pace}
          onChange={(e) =>
            update({
              pace: e.target.value as Plan['pace'],
              limit: e.target.value === 'minutes' ? 30 : e.target.value === 'questions' ? 10 : 1,
            })
          }
        >
          {Object.entries(paceNames).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      </label>
      {p.pace === 'auto' ? (
        <p>
          План учитывает сложность, прошлые ошибки и скорость ответов. На дни со сложными заданиями придётся
          меньше вопросов. Уже освоенные задания попадут только в повторение.
        </p>
      ) : manual ? (
        <p>Выберите даты в разделе «Темы» выше.</p>
      ) : (
        <NumberField
          title={paceNames[p.pace]}
          value={p.limit}
          max={1440}
          set={(limit) => update({ limit })}
        />
      )}
      <label>
        Когда считать день выполненным
        <select value={p.rule} onChange={(e) => update({ rule: e.target.value as Plan['rule'] })}>
          <option value="all">Ответить на все задания</option>
          <option value="accuracy">Достичь заданной точности</option>
          <option value="correct">Всё решить правильно</option>
        </select>
      </label>
      {p.rule === 'accuracy' && (
        <NumberField
          title="Минимум верных ответов, %"
          value={p.target}
          set={(target) => update({ target })}
        />
      )}
      {error && (
        <p className="orange" role="alert">
          {error}
        </p>
      )}
      <button
        className="primary"
        disabled={!!error}
        onClick={() => preview(buildAgenda(data, plans, week, questions))}
      >
        Посмотреть план
      </button>
    </Modal>
  )
}

export function Calendar() {
  const { data, set } = useStudyCalendar(),
    today = dayKey(),
    a = data.agenda
  const [date, select] = useState(today),
    [editing, edit] = useState<Plan>(),
    [deleting, remove] = useState<Plan>(),
    [proposal, preview] = useState<Preview>(),
    [draftWeek, setDraftWeek] = useState<number[]>()
  const overdue = missed(data, today)
  function add() {
    const subject =
      subjects.find(
        (s) => bank(s.id).length && !a.plans.some((p) => p.subject === s.id && p.deadline > today),
      )?.id || subjects[0].id
    const now = Date.now()
    edit({
      id: now.toString(36),
      created: now,
      subject,
      kind: 'Зачёт',
      start: today,
      deadline: date > today ? date : shift(today, 14),
      topics: topics(subject).map((t) => t.id),
      days: weekNames.map(() => true),
      review: 1,
      pace: 'auto',
      limit: 1,
      manual: {},
      rule: 'accuracy',
      target: 80,
    })
  }
  function save(agenda: Agenda) {
    setDraftWeek(undefined)
    set((d) => {
      const hidden = d.agenda.plans.filter((p) => !a.plans.some((active) => active.id === p.id))
      if (!hidden.length) return { ...d, agenda }
      const slots = d.agenda.slots.filter((s) => hidden.some((p) => p.id === s.plan))
      return {
        ...d,
        agenda: {
          ...agenda,
          plans: [...agenda.plans, ...hidden],
          slots: [...agenda.slots, ...slots].sort((x, y) => x.date.localeCompare(y.date)),
        },
      }
    })
    edit(undefined)
    preview(undefined)
    remove(undefined)
  }
  const recalc = () => preview(buildAgenda(data, a.plans, a.week, questions))
  const upcoming = proposal?.agenda.slots.filter((s) => s.date >= today) || []
  return (
    <div className="page calendar-page">
      <Header title="Календарь">
        <button className="primary" onClick={add}>
          <Plus size={18} />
          Создать план
        </button>
      </Header>
      {!!overdue.length && (
        <div className="panel pad between wrap">
          <div>
            <h3 className="orange">Пропущено занятий — {overdue.length}</h3>
            <p>Распределить оставшиеся задания по свободным дням? Сначала вы увидите новый план.</p>
          </div>
          <button className="secondary" onClick={recalc}>
            Предложить перенос
          </button>
        </div>
      )}
      <div className="calendar-layout">
        <Month date={date} select={select} />
        <Day date={date} add={add} />
      </div>
      <div className="between wrap">
        <h2>Планы подготовки</h2>
        {a.plans.some((p) => p.deadline > today) && (
          <button className="link row" onClick={recalc}>
            <RefreshCw size={16} />
            Пересчитать план
          </button>
        )}
      </div>
      {!a.plans.length && (
        <div className="panel pad">
          <h3>С чего начать</h3>
          <p>
            Выберите на календаре дату зачёта или экзамена и нажмите «Добавить событие». Можно составить общий
            график для нескольких предметов.
          </p>
        </div>
      )}
      {[...a.plans]
        .sort((x, y) => x.deadline.localeCompare(y.deadline))
        .map((p) => {
          const f = forecast(data, p, questions)
          return (
            <article className="panel pad stack" key={p.id}>
              <div className="between">
                <div>
                  <p className="purple">
                    <button
                      className="link"
                      onClick={() => {
                        select(p.deadline)
                        document.querySelector('.month')?.scrollIntoView({ block: 'start' })
                      }}
                    >
                      {p.kind} · {shortDate(p.deadline)} {p.deadline.slice(0, 4)}{' '}
                      {p.deadline < today && '· В архиве'}
                    </button>
                  </p>
                  <h2>{title(p)}</h2>
                </div>
                <div className="row">
                  <IconButton icon={Pencil} label="Изменить план" click={() => edit(p)} />
                  <IconButton icon={Trash2} label="Удалить план" click={() => remove(p)} />
                </div>
              </div>
              <p>
                {caption(p.scope)} · С {shortDate(p.start)} · Тем — {p.topics.length} ·{' '}
                {p.pace === 'auto'
                  ? 'Рекомендуемый темп'
                  : p.pace === 'manual'
                    ? 'Свои даты'
                    : paceNames[p.pace] + ' — ' + p.limit}{' '}
                · На повторение — {p.review} дн.
              </p>
              <div className="forecast">
                {[
                  ['Готовность', f.readiness],
                  ['Охват заданий', f.seen + '%'],
                  ['Освоено', f.learned + '%'],
                  ['Точность', f.seen ? f.accuracy + '%' : '—'],
                  ['При текущем темпе', f.finish],
                ].map(([label, v]) => (
                  <div key={label}>
                    <p>{label}</p>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
              <Bar n={f.learned} />
              <p>
                Оценка по охвату тем, освоенным заданиям и точности последних 30 ответов. Дата окончания
                зависит от темпа занятий.
              </p>
            </article>
          )
        })}
      {editing && !proposal && (
        <PlanForm
          initial={editing}
          initialWeek={draftWeek || a.week}
          close={() => {
            edit(undefined)
            setDraftWeek(undefined)
          }}
          preview={(r) => {
            setDraftWeek(r.agenda.week)
            edit(r.agenda.plans.find((p) => p.id === editing.id))
            preview(r)
          }}
        />
      )}
      {proposal && (
        <Modal title="Предварительный план" close={() => preview(undefined)}>
          <p>Общий план с сегодняшнего дня. Будущие занятия обновятся только после сохранения.</p>
          {proposal.warnings.map((w, i) => (
            <p key={i} className="orange">
              {w}
            </p>
          ))}
          <h3>
            Учебных дней — {new Set(upcoming.map((s) => s.date)).size} · ≈ {minutes(upcoming)} мин
          </h3>
          <div className="preview-list">
            {upcoming.map((s, i) => (
              <div key={i}>
                <strong>
                  {shortDate(s.date)} · {title(findPlan(proposal.agenda, s))}
                </strong>
                <p className="purple">
                  {s.review ? 'Повторение · ' : ''}
                  {s.ids.length} зад. · ≈ {s.minutes} мин
                </p>
                <p>{names(s)}</p>
              </div>
            ))}
            {!upcoming.length && <p>Новых заданий нет. Проверьте дни занятий или добавьте повторение.</p>}
          </div>
          <div className="row wrap">
            <button className="secondary" onClick={() => preview(undefined)}>
              {editing ? 'Назад' : 'Отмена'}
            </button>
            <button
              className="primary"
              onClick={() => {
                save(proposal.agenda)
                select(upcoming[0]?.date || today)
              }}
            >
              Сохранить план
            </button>
          </div>
        </Modal>
      )}
      {deleting && (
        <Modal title="Удалить план?" close={() => remove(undefined)}>
          <p>
            {title(deleting)} · {shortDate(deleting.deadline)}. История ответов сохранится.
          </p>
          <button
            className="secondary red"
            onClick={() =>
              save({
                ...a,
                plans: a.plans.filter((p) => p.id !== deleting.id),
                slots: a.slots.filter((s) => s.plan !== deleting.id),
              })
            }
          >
            Удалить
          </button>
        </Modal>
      )}
    </div>
  )
}
