import { courseFor } from '../course'
import { TheoryLinks, readingPriority } from '../course/Links'
import { useState } from 'react'
import { Check, ChevronDown, Play } from 'lucide-react'
import { bank, byId, inTopic, subjects } from '../data/catalog'
import { labels, limits, type Exam, type Kind } from '../data/schema'
import { modes, shuffled, type Setup, type Mode } from '../model'
import { estimate, workload } from '../planner'
import { adaptive, intensive, rank, practical, strategies } from '../study'
import { createSession } from '../session'
import { Modal, NumberField, Switch } from '../ui'
import { useApp } from '../context'
import { SubjectFilter, OriginFilter } from './Library'
import { SourcePicker } from './Sources'
import { allSources, caption, scoped } from '../data/sources'
function toggle<T>(arr: T[], v: T) {
  return arr.includes(v) ? arr.filter((t) => t !== v) : [...arr, v]
}
export function Configure({ initial, close }: { initial: Setup; close: () => void }) {
  const { data, start, progress, go } = useApp()
  const prev = initial.previous?.recipe
  const [subject, select] = useState(subjects.find((s) => s.id === initial.subject)?.id || subjects[0].id),
    [mode, choose] = useState(initial.mode)
  const [strategy, setStrategy] = useState(initial.strategy)
  const [minutes, setMinutes] = useState(prev?.minutes ?? 60)
  const [theory, setTheory] = useState(prev?.theory ?? 2)
  const [javaOnly, setJavaOnly] = useState(prev?.javaOnly ?? false)
  const [tasks, setTasks] = useState(prev?.tasks ?? 1)
  const ticket = strategy === 'ticket',
    sprint = strategy === 'intensive'
  const s = subjects.find((s) => s.id === subject)!
  const [topics, pick] = useState(prev?.topics ?? (initial.topic ? [initial.topic] : [])),
    [types, filter] = useState<Kind[]>(prev?.types ?? [])
  const [n, setN] = useState<number | 'all'>(
    prev?.n ?? (mode === 'practice' && !initial.ids && !initial.scope ? 10 : 'all'),
  )
  const [scope, setScope] = useState(prev?.scope ?? initial.scope ?? allSources)
  const [mix, setMix] = useState(prev?.mix ?? data.settings.mix),
    [random, setRandom] = useState(prev?.random ?? data.settings.shuffle)
  const [weak, setWeak] = useState(prev?.weak ?? mode === 'cards'),
    [fresh, setFresh] = useState(prev?.fresh ?? false)
  const [exam, adjust] = useState<Exam>(initial.previous?.exam || data.exams[s.id] || s.exam)
  const [noCode, avoid] = useState(prev?.noCode ?? data.settings.noCode)
  const isExam = mode === 'exam',
    practice = mode === 'practice'
  const base = initial.ids ? initial.ids.map((id) => byId[id]) : scoped(bank(subject), scope)
  const [origin, filterOrigin] = useState(prev?.origin ?? '')
  const hasTopics =
    base.some((q) => q.origin?.kind === 'topic') && base.some((q) => q.origin?.kind === 'exercise')
  const materials = base.filter(
    (q) => !hasTopics || !origin || (origin === 'exercise' ? practical(q) : q.origin?.kind === origin),
  )
  const options = Array.from(new Set(materials.map((q) => q.type)))
  const valid = materials.filter(
    (q) =>
      (mode !== 'errors' || progress(q).error) &&
      (!topics.length || topics.some((t) => inTopic(q, t))) &&
      (!practice || ((!types.length || types.includes(q.type)) && (!fresh || !progress(q).attempts))),
  )
  const max = valid.length
  const count = n === 'all' ? max : Math.min(max, n)
  const exercises = valid.filter(practical),
    java = exercises.filter((q) => q.type === 'java'),
    taskBank = javaOnly && java.length ? java : exercises,
    theoryBank = valid.filter((q) => !practical(q))
  const a = theoryBank.length ? Math.min(theory, theoryBank.length) : 0,
    b = taskBank.length ? Math.min(tasks, taskBank.length) : 0
  const cost = sprint ? workload({ ...data, settings: { ...data.settings, noCode } }, valid) : () => 0
  const plan =
    sprint && Number.isInteger(minutes) && minutes >= 5 && minutes <= 1440
      ? intensive(rank(valid, progress), cost, minutes)
      : undefined
  const limit = ticket
    ? a + b
    : sprint
      ? (plan?.items.length ?? 0)
      : isExam
        ? Math.min(exam.count, max)
        : count
  const examConfig = { ...exam, count: limit }
  const webExam =
    subject === 'web-design' &&
    isExam &&
    !ticket &&
    !initial.ids &&
    valid.every((q) => q.id.startsWith('web-'))
  const singles = webExam ? valid.filter((q) => q.type === 'single') : []
  const shorts = webExam ? valid.filter((q) => q.type === 'short') : []
  const written = Math.max(limit - singles.length, Math.min(shorts.length, limit >= 3 ? 2 : 0))
  const allowed =
    (!ticket || [a, b].every((v) => Number.isInteger(v) && v >= 0)) &&
    limit >= 1 &&
    Number.isInteger(limit) &&
    (!isExam || limits.safeParse(examConfig).success)
  function launch() {
    if (!allowed) return
    const pool = webExam
      ? webVariant(singles, shorts, limit, written)
      : ticket
        ? [...shuffled(theoryBank).slice(0, a), ...shuffled(taskBank).slice(0, b)]
        : plan
          ? plan.items
          : strategy === 'adaptive'
            ? adaptive(shuffled(valid), progress, limit, (q) => readingPriority(q, data))
            : shuffled(valid, isExam || (practice && random) || (mode === 'cards' && random))
    if (mode === 'errors' || ((practice || mode === 'cards') && weak))
      pool.sort((a, b) => progress(b).priority - progress(a).priority)
    start({
      ...createSession(
        pool.slice(0, limit).map((q) => q.id),
        mode,
        isExam || mix,
        isExam ? examConfig : undefined,
        [strategy && strategies[strategy], scope.kind === 'all' ? initial.source : caption(scope)]
          .filter(Boolean)
          .join(' · ') || undefined,
        noCode,
      ),
      strategy,
      recipe: initial.ids
        ? undefined
        : {
            minutes: minutes || 60,
            theory: theory || 0,
            tasks: tasks || 0,
            javaOnly,
            topics,
            types,
            n: isNaN(Number(n)) ? 'all' : n,
            scope,
            mix,
            random,
            weak,
            fresh,
            noCode,
            origin,
          },
      control: plan ? { minutes: plan.control, costs: pool.map(cost) } : undefined,
    })
  }
  function assign(k: keyof Exam, v: number) {
    adjust({ ...exam, [k]: v })
  }
  return (
    <Modal title={initial.source || 'Настройка занятия'} close={close}>
      {!initial.ids && (
        <SubjectFilter
          id={subject}
          all={false}
          change={(id) => {
            select(id)
            setScope(allSources)
            pick([])
            filter([])
            filterOrigin('')
            adjust(data.exams[id] || subjects.find((s) => s.id === id)!.exam)
          }}
        />
      )}
      <select
        aria-label="Режим"
        value={strategy || mode}
        onChange={(e) => {
          const v = e.target.value
          const next = v === 'adaptive' || v === 'intensive' || v === 'ticket' ? v : undefined
          setStrategy(next)
          setFresh(false)
          const m = next === 'ticket' ? 'exam' : next ? 'practice' : (v as Mode)
          choose(m)
          setN(m === 'practice' ? 10 : 'all')
          setWeak(m === 'cards')
        }}
      >
        {(Object.keys(modes) as Mode[])
          .filter(
            (m) =>
              !initial.ids ||
              m !== 'exam' ||
              initial.source === 'Мои материалы' ||
              initial.source === 'Банк вопросов',
          )
          .map((m) => (
            <option key={m} value={m}>
              {modes[m]}
            </option>
          ))}
        {!initial.ids &&
          (['adaptive', 'intensive', 'ticket'] as const).map((k) => (
            <option key={k} value={k}>
              {strategies[k]}
            </option>
          ))}
      </select>
      {courseFor(subject) && mode === 'learn' && !initial.ids && (
        <button
          className="link"
          onClick={() => {
            close()
            go('course/' + subject)
          }}
        >
          Сначала разобрать теорию · {courseFor(subject)?.title} →
        </button>
      )}
      {strategy === 'adaptive' && (
        <p>
          Сначала разберём ошибки и темы, которые пора повторить. После каждого ответа порядок следующих
          заданий меняется с учётом ваших успехов и сложности.
        </p>
      )}
      {!initial.ids && (
        <SourcePicker
          subject={subject}
          value={scope}
          change={(v) => {
            setScope(v)
            filter([])
            filterOrigin('')
            pick([])
          }}
        />
      )}
      {materials.some((q) => q.type === 'java' && q.alternative) && (
        <Switch text="Java без ручного написания кода" on={noCode} change={avoid} />
      )}
      {hasTopics && (
        <OriginFilter
          value={origin}
          change={(v) => {
            filterOrigin(v)
            filter([])
            pick([])
          }}
        />
      )}
      {!initial.ids && (
        <details className="settings-box">
          <summary>
            <ChevronDown size={16} />
            Темы ·{' '}
            {topics.length ? topics.map((id) => s.topics.find((t) => t.id === id)?.title).join(', ') : 'Все'}
          </summary>
          <div className="stack gap-1!">
            <button className="link" onClick={() => pick([])}>
              Выбрать все
            </button>
            {s.topics
              .filter((t) => materials.some((q) => inTopic(q, t.id)))
              .map((t) => (
                <button
                  className="check row"
                  aria-pressed={topics.includes(t.id)}
                  key={t.id}
                  onClick={() => pick(toggle(topics, t.id))}
                >
                  <span className="key">{topics.includes(t.id) && <Check size={16} />}</span>
                  {t.title}
                </button>
              ))}
          </div>
        </details>
      )}
      {practice && (
        <details className="settings-box">
          <summary>
            <ChevronDown size={16} />
            Типы заданий · {types.length || 'Все'}
          </summary>
          {options.map((t) => (
            <button
              key={t}
              className="check row"
              aria-pressed={types.includes(t)}
              onClick={() => filter(toggle(types, t))}
            >
              <span className="key">{types.includes(t) && <Check size={16} />}</span>
              {noCode && t === 'java' ? 'Поиск ошибок и выбор кода' : labels[t]}
            </button>
          ))}
        </details>
      )}
      {ticket ? (
        <div className="stack">
          {theoryBank.length > 0 && (
            <NumberField
              title={'Теория · доступно ' + theoryBank.length}
              min={0}
              max={theoryBank.length}
              value={a}
              set={setTheory}
            />
          )}
          {java.length > 0 && java.length < exercises.length && (
            <Switch text="Практика только по коду Java" on={javaOnly} change={setJavaOnly} />
          )}
          {taskBank.length > 0 && (
            <NumberField
              title={'Практика · доступно ' + taskBank.length}
              min={0}
              max={taskBank.length}
              value={b}
              set={setTasks}
            />
          )}
          <p>
            Случайный билет без повторов.{' '}
            {taskBank.length === 0
              ? 'В выбранных материалах есть только теория.'
              : theoryBank.length === 0
                ? 'В выбранных материалах есть только практика.'
                : 'Сначала теория, затем практика.'}
          </p>
        </div>
      ) : sprint ? (
        <div className="stack">
          <NumberField title="Сколько минут есть" min={5} max={1440} value={minutes} set={setMinutes} />
          <p>
            Экзамен завтра? Начнём со слабых тем и ошибок. После тренировки можно пройти контрольный экзамен
            по пройденным вопросам без подсказок.
          </p>
          {plan && limit > 0 ? (
            <div className="settings-box">
              <TheoryLinks ids={plan.items.map((q) => q.id)} brief />
              <strong>
                Тренировка ≈ {plan.minutes} мин · Контроль {plan.control} мин
              </strong>
              <p>
                Заданий — {limit}, из них на исправление ошибок —{' '}
                {plan.items.filter((q) => progress(q).error).length}
              </p>
              <p>
                {s.topics
                  .filter((t) => plan.items.some((q) => q.topic === t.id))
                  .map((t) => t.title)
                  .join(' · ')}
              </p>
            </div>
          ) : (
            max > 0 && (
              <p className="orange">
                {plan
                  ? 'Увеличьте время, чтобы успеть пройти тренировку и контроль.'
                  : 'Введите от 5 до 1440 минут.'}
              </p>
            )
          )}
        </div>
      ) : (
        <div>
          <div className="between mb-3">
            <strong>Количество вопросов</strong>
            <p>Доступно {max}</p>
          </div>
          <div className="wrap gap-2!">
            {[10, 20, 30, 50].map((i) => (
              <button
                className={'chip ' + (limit === i ? 'selected' : '')}
                disabled={i > max}
                key={i}
                onClick={() => (isExam ? assign('count', i) : setN(i))}
              >
                {i}
              </button>
            ))}
            <button
              className={'chip ' + (max === limit ? 'selected' : '')}
              onClick={() => (isExam ? assign('count', max) : setN('all'))}
            >
              Все
            </button>
            <input
              type="number"
              aria-label="Своё количество"
              min={1}
              max={max}
              value={isNaN(limit) ? '' : limit}
              onChange={(e) => {
                const v = Math.min(e.target.valueAsNumber, max)
                if (isExam) assign('count', v)
                else setN(v)
              }}
            />
          </div>
        </div>
      )}
      {isExam ? (
        <div className="stack">
          <Switch
            text="Ограничить время"
            on={exam.minutes !== 0}
            change={(b) => assign('minutes', b ? s.exam.minutes || 30 : 0)}
          />
          {exam.minutes !== 0 && (
            <NumberField
              title="Время в минутах"
              value={exam.minutes}
              max={1440}
              set={(v) => assign('minutes', v)}
            />
          )}
          <details>
            <summary>
              <ChevronDown size={16} />
              Пороги оценок
            </summary>
            <div className="stack">
              {(['pass', 'good', 'excellent'] as const).map((k, i) => (
                <NumberField
                  key={k}
                  title={['Зачёт и «3», %', 'Оценка «4», %', 'Оценка «5», %'][i]}
                  value={exam[k]}
                  set={(v) => assign(k, v)}
                />
              ))}
            </div>
          </details>
          <p>
            {webExam && allowed ? (
              <>
                Один ответ из четырёх — {limit - written}. Короткий ответ — {written}. Введите только
                название. Регистр букв не важен. Разбор откроется после сдачи.
              </>
            ) : (
              <>Вопросы и варианты перемешиваются. Разбор доступен после сдачи.</>
            )}
            {exam.minutes > 0 && ' Таймер продолжает идти при выходе.'}
          </p>
          {!allowed && max > 0 && (
            <p className="red">Проверьте время, количество и возрастание порогов от 1 до 100.</p>
          )}
        </div>
      ) : (
        <div>
          {!strategy && (practice || mode === 'cards') && (
            <Switch text="Случайный порядок" on={random} change={setRandom} />
          )}
          {mode !== 'cards' && <Switch text="Перемешать варианты" on={mix} change={setMix} />}
          {practice && <Switch text="Только нерешённые" on={fresh} change={setFresh} />}
          {!strategy && (practice || mode === 'cards') && (
            <Switch text="Сначала слабые и просроченные" on={weak} change={setWeak} />
          )}
        </div>
      )}
      {!max && <p className="orange">По этим условиям нет заданий. Измените выбор.</p>}
      {allowed && !sprint && (
        <p className="small">
          Примерно{' '}
          {Math.max(
            1,
            Math.ceil(
              (ticket ? [theoryBank, taskBank] : [valid]).reduce(
                (total, qs, i) =>
                  total +
                  (qs.length
                    ? (qs.reduce((sum, q) => sum + estimate(q, noCode), 0) / qs.length) *
                      (ticket ? [a, b][i] : limit)
                    : 0),
                0,
              ),
            ),
          )}{' '}
          мин · {s.title}
        </p>
      )}
      <button className="primary" disabled={!allowed} onClick={launch}>
        <Play size={16} fill="currentColor" />
        Начать · {limit || 0}
      </button>
    </Modal>
  )
}

function webVariant(
  singles: ReturnType<typeof bank>,
  shorts: ReturnType<typeof bank>,
  count: number,
  written: number,
) {
  const seen = new Set<string>()
  function draw(pool: ReturnType<typeof bank>, n: number) {
    const first: ReturnType<typeof bank> = []
    const rest: ReturnType<typeof bank> = []
    for (const q of shuffled(pool)) {
      if (first.length === n) break
      if (seen.has(q.topic)) rest.push(q)
      else {
        seen.add(q.topic)
        first.push(q)
      }
    }
    return first.concat(rest.slice(0, n - first.length))
  }
  return shuffled([...draw(shorts, written), ...draw(singles, count - written)])
}
