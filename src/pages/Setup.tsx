import { useState } from 'react'
import { Check, ChevronDown, Play } from 'lucide-react'
import { bank, byId, inTopic, subjects } from '../data/catalog'
import { labels, limits, type Exam, type Kind } from '../data/schema'
import { modes, shuffled, type Setup, type Mode } from '../model'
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
  const { data, start, progress } = useApp()
  const [subject, select] = useState(subjects.find((s) => s.id === initial.subject)?.id || subjects[0].id),
    [mode, choose] = useState(initial.mode)
  const s = subjects.find((s) => s.id === subject)!
  const [topics, pick] = useState(initial.topic ? [initial.topic] : []),
    [types, filter] = useState<Kind[]>([])
  const [n, setN] = useState<number | 'all'>(
    mode === 'practice' && !initial.ids && !initial.scope ? 10 : 'all',
  )
  const [scope, setScope] = useState(initial.scope ?? allSources)
  const [mix, setMix] = useState(data.settings.mix),
    [random, setRandom] = useState(data.settings.shuffle)
  const [weak, setWeak] = useState(mode === 'cards'),
    [fresh, setFresh] = useState(false)
  const [exam, adjust] = useState<Exam>(data.exams[s.id] || s.exam)
  const [noCode, avoid] = useState(data.settings.noCode)
  const isExam = mode === 'exam',
    practice = mode === 'practice'
  const base = initial.ids ? initial.ids.map((id) => byId[id]) : scoped(bank(subject), scope)
  const [origin, filterOrigin] = useState('')
  const hasTopics =
    base.some((q) => q.origin?.kind === 'topic') && base.some((q) => q.origin?.kind === 'exercise')
  const materials = base.filter((q) => !hasTopics || !origin || q.origin?.kind === origin)
  const options = Array.from(new Set(materials.map((q) => q.type)))
  const valid = materials.filter(
    (q) =>
      (mode !== 'errors' || progress(q).error) &&
      (!topics.length || topics.some((t) => inTopic(q, t))) &&
      (!practice || ((!types.length || types.includes(q.type)) && (!fresh || !progress(q).attempts))),
  )
  const max = valid.length
  const count = n === 'all' ? max : Math.min(max, n)
  const limit = isExam ? Math.min(exam.count, max) : count
  const examConfig = { ...exam, count: limit }
  const allowed = limit >= 1 && Number.isInteger(limit) && (!isExam || limits.safeParse(examConfig).success)
  function launch() {
    if (!allowed) return
    const pool = shuffled(valid, isExam || (practice && random) || (mode === 'cards' && random))
    if (mode === 'errors' || ((practice || mode === 'cards') && weak))
      pool.sort((a, b) => progress(b).priority - progress(a).priority)
    start(
      createSession(
        pool.slice(0, limit).map((q) => q.id),
        mode,
        isExam || mix,
        isExam ? examConfig : undefined,
        scope.kind === 'all' ? initial.source : caption(scope),
        noCode,
      ),
    )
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
        value={mode}
        onChange={(e) => {
          const m = e.target.value as Mode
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
      </select>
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
            Вопросы и варианты перемешиваются. После сдачи вы оцените развёрнутые ответы и код. Таймер
            продолжает идти при выходе.
          </p>
          {!allowed && max > 0 && (
            <p className="red">Проверьте время, количество и возрастание порогов от 1 до 100.</p>
          )}
        </div>
      ) : (
        <div>
          {(practice || mode === 'cards') && (
            <Switch text="Случайный порядок" on={random} change={setRandom} />
          )}
          {mode !== 'cards' && <Switch text="Перемешать варианты" on={mix} change={setMix} />}
          {practice && <Switch text="Только нерешённые" on={fresh} change={setFresh} />}
          {(practice || mode === 'cards') && (
            <Switch text="Сначала слабые и просроченные" on={weak} change={setWeak} />
          )}
        </div>
      )}
      {!max && <p className="orange">По этим условиям нет заданий. Измените выбор.</p>}
      <button className="primary" disabled={!allowed} onClick={launch}>
        <Play size={16} fill="currentColor" />
        Начать · {limit || 0}
      </button>
    </Modal>
  )
}
