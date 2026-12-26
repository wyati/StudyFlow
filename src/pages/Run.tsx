import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Flag,
  Lightbulb,
  LogOut,
  Maximize,
  Minimize,
  RotateCcw,
  Timer,
} from 'lucide-react'
import { Report } from '../News'
import { builtIn } from '../data/personal'
import { byId, topicName, sourceLabel, owner } from '../data/catalog'
import { labels } from '../data/schema'
import {
  clock,
  done,
  modes,
  percent,
  self,
  titles,
  type Session,
  type Answer,
  type Store,
  type Grade,
  type Value,
} from '../model'
import { useApp } from '../context'
import { practical, strategies } from '../study'
import { modify, pending, recordAnswer, submit } from '../session'
import { Bar, Favorite, IconButton, Media, Modal, Rich } from '../ui'
import { Inputs, selectChoice } from '../questions/Inputs'
import { ContextOptions, Feedback, Solution } from '../questions/Feedback'
import { describe as describeAnswer } from '../questions/assess'
import { variantFor, swapFormat, labFormat } from '../variants'
import { ArrowLeftRight, PenLine, Mic } from 'lucide-react'
const ratings = ['Не знаю', 'Сложно', 'Знаю', 'Легко']
export function Run({ s, focus, toggleFocus }: { s: Session; focus: boolean; toggleFocus: () => void }) {
  const { data, set, go } = useApp()
  const [confirm, ask] = useState(false),
    [grid, show] = useState(false),
    [now, tick] = useState(Date.now)
  const id = s.ids[s.pos],
    original = byId[id],
    q = variantFor(original, s),
    a = s.answers[id] || {},
    size = s.ids.length,
    reviewing = !!s.submitted
  const exam = s.mode === 'exam' && !reviewing,
    cards = s.mode === 'cards',
    learn = s.mode === 'learn',
    auto = data.settings.auto
  const isSelf = self(q),
    locked = !!a.checked
  const count = s.ids.filter((k) => (exam ? done(s.answers[k]) : !!s.answers[k]?.result)).length
  const skipped = s.ids.filter(
    (key, i) => i < s.pos && !done(s.answers[key]) && !s.answers[key]?.result,
  ).length
  const last = s.pos === size - 1
  const touch = useRef([0, 0]),
    advance = useRef(false)
  const lastTick = useRef(Date.now())
  function edit(fn: (draft: Session, data: Store) => void) {
    const at = Date.now(),
      elapsed = Math.max(0, at - lastTick.current)
    lastTick.current = at
    set((prev) =>
      modify(
        prev,
        s.id,
        (x, d) => {
          if (!x.submitted) x.elapsed = x.mode === 'exam' ? at - x.start : x.elapsed + elapsed
          fn(x, d)
        },
        at,
      ),
    )
  }
  function patch(v: Partial<Answer>) {
    edit((x) => {
      x.answers[id] = { ...x.answers[id], ...v }
    })
  }
  function change(value: Value) {
    if (!locked) patch({ value, offline: undefined })
  }
  function move(pos: number) {
    if (reviewing || pos < 0 || pos >= size) return
    edit((x) => {
      x.pos = pos
    })
    show(false)
  }
  function next() {
    if (last) ask(true)
    else move(s.pos + 1)
  }
  function check() {
    if (!done(a) || locked || exam) return
    advance.current = auto && !isSelf
    edit((x, d) => {
      x.answers[id].checked = true
      if (!isSelf) recordAnswer(d, x, id)
    })
  }
  function grade(result: Grade, rating?: number) {
    advance.current = !reviewing && !cards && auto
    edit((x, d) => {
      x.answers[id] ??= {}
      recordAnswer(d, x, id, result, rating)
      if (reviewing) {
        const p = pending(x)
        if (p < 0) x.end = Date.now()
        else x.pos = p
      } else if (cards) {
        if (!last) x.pos++
        else if (x.ids.every((k) => x.answers[k]?.result)) submit(d, x)
      }
    })
  }
  function rate(n: number) {
    if (cards && a.flipped && !a.result) grade(n === 0 ? 'wrong' : n === 1 ? 'partial' : 'correct', n)
  }
  function flip() {
    if (!a.result) patch({ flipped: !a.flipped })
  }
  function finish() {
    ask(false)
    edit((x, d) => submit(d, x))
  }
  const props = { q, value: a.value, order: s.order[id] || [], change }
  useEffect(() => {
    window.scrollTo(0, 0)
    show(false)
    ask(false)
  }, [id, reviewing])
  useEffect(() => {
    if (!advance.current || !a.result || confirm || last) return
    const timer = setTimeout(() => move(s.pos + 1), 1800)
    return () => {
      clearTimeout(timer)
      advance.current = false
    }
  }, [id, a.result, confirm])
  useEffect(() => {
    if (reviewing) return
    const update = () => {
      if (s.mode === 'exam') tick(Date.now())
      if (Date.now() - lastTick.current >= 10000 || document.hidden) edit(() => {})
    }
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') update()
    }, 1000)
    const visible = () => {
      if (document.hidden) update()
      else {
        lastTick.current = Date.now()
        tick(lastTick.current)
      }
    }
    document.addEventListener('visibilitychange', visible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [s.id, reviewing])
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      const target = e.target as HTMLElement
      if (
        confirm ||
        document.querySelector('dialog[open]') ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        target.closest('input,textarea,select,[contenteditable],dialog,.editor')
      )
        return
      if (e.key === 'ArrowLeft') move(s.pos - 1)
      else if (e.key === 'ArrowRight') move(s.pos + 1)
      else if (e.key === 'Enter' || (cards && e.key === ' ')) {
        if (
          target.closest('button,summary') &&
          target.matches(':focus-visible') &&
          !target.closest('.option')
        )
          return
        if (cards && !a.result) flip()
        else if (exam || a.result) next()
        else check()
      } else if (/^[1-9]$/.test(e.key)) {
        const n = Number(e.key) - 1
        if (cards && n < 4) rate(n)
        else if (
          !locked &&
          !cards &&
          ['single', 'multiple', 'boolean'].includes(q.type) &&
          props.order[n] !== undefined
        )
          selectChoice(props, props.order[n])
        else return
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  })
  const swipe = useRef<number[] | null>(null)
  const flagged = s.ids.filter((k) => s.answers[k]?.flag)
  const numberPanel = (
    <div className="numbers">
      {s.ids.map((k, i) => {
        const b = s.answers[k]
        const state = exam ? (done(b) ? 'answered' : '') : b?.result || (done(b) ? 'answered' : '')
        return (
          <button
            key={k}
            className={state + (i === s.pos ? ' current' : '')}
            aria-current={i === s.pos ? 'step' : undefined}
            title={state === 'answered' ? 'Есть ответ' : state ? titles[state] : 'Без ответа'}
            onClick={() => move(i)}
          >
            {i + 1}
            {b?.flag && <i />}
          </button>
        )
      })}
    </div>
  )
  return (
    <div className="page run">
      <div className="stack">
        <div className="between flex-wrap">
          <div>
            <p>{owner(q).title}</p>
            <h2>{reviewing ? 'Самопроверка' : s.strategy ? strategies[s.strategy] : modes[s.mode]}</h2>
          </div>
          <div className="row">
            {exam && s.deadline && (
              <strong className={'row ' + (s.deadline - now < 60000 ? 'orange' : '')}>
                <Timer size={17} />
                {clock(s.deadline - now)}
              </strong>
            )}
            <IconButton
              icon={focus ? Minimize : Maximize}
              label={focus ? 'Показать меню' : 'Скрыть меню'}
              click={toggleFocus}
            />
            <button
              className="secondary"
              onClick={() => {
                edit(() => {})
                go('home')
              }}
            >
              <LogOut size={16} />
              Выйти
            </button>
          </div>
        </div>
        <div className="between small flex-wrap">
          <span>
            Вопрос {s.pos + 1} из {size}
          </span>
          <span>
            {reviewing ? 'Проверено' : 'Отвечено'} {count} ·{' '}
            {exam ? 'Пропущено ' + skipped : 'Осталось ' + (size - count)}
          </span>
        </div>
        <Bar n={percent(count, size)} />
      </div>
      <div className="run-body">
        {!reviewing && (
          <aside className="panel pad navigator">
            <button className="between w-full" onClick={() => show(!grid)}>
              <strong>Вопросы</strong>
              <ChevronDown size={18} />
            </button>
            <div className={grid ? '' : 'folded'}>
              {numberPanel}
              <p>{exam ? 'Метка в углу — вернуться к вопросу.' : 'Цвет показывает результат проверки.'}</p>
              <button className="secondary w-full mt-4" onClick={() => ask(true)}>
                {exam ? 'Сдать экзамен' : 'Завершить занятие'}
              </button>
            </div>
          </aside>
        )}
        <div
          className="stack problem"
          onTouchStart={(e) => {
            const t = e.touches[0]
            swipe.current =
              data.settings.swipes &&
              !cards &&
              !reviewing &&
              e.touches.length === 1 &&
              t.clientX > 25 &&
              t.clientX < innerWidth - 25 &&
              !(e.target as Element).closest(
                'button,input,textarea,.editor,select,dialog,pre,table,[contenteditable]',
              )
                ? [t.clientX, t.clientY]
                : null
          }}
          onTouchEnd={(e) => {
            const start = swipe.current
            swipe.current = null
            if (!start || e.touches.length || window.getSelection()?.toString()) return
            const dx = e.changedTouches[0].clientX - start[0],
              dy = e.changedTouches[0].clientY - start[1]
            if (Math.abs(dx) > Math.max(75, 2 * Math.abs(dy))) move(s.pos + (dx < 0 ? 1 : -1))
          }}
        >
          <article className="panel pad stack">
            <div className="between">
              <div>
                <span className="purple text-sm font-medium">{topicName(q.topic)}</span>
                <p>
                  {q.origin && sourceLabel(q) + ' · '}
                  {s.strategy === 'ticket' && (practical(byId[id]) ? 'Практика · ' : 'Теория · ')}
                  {labels[q.type]} · {q.difficulty}
                </p>
              </div>
              <div className="row">
                {!reviewing && (
                  <IconButton
                    icon={Flag}
                    label={a.flag ? 'Снять отметку' : 'Отметить для возвращения'}
                    active={a.flag}
                    click={() => patch({ flag: !a.flag })}
                  />
                )}
                <Favorite id={id} />
              </div>
            </div>
            {original.type === 'java' &&
              original.alternative &&
              !locked &&
              !a.flipped &&
              !reviewing &&
              (original.bug ? (
                <div className="wrap">
                  {['Написать код', 'Выбрать код', 'Найти ошибку'].map((label, i) => (
                    <button
                      key={i}
                      aria-pressed={i === labFormat(s, id)}
                      className={i === labFormat(s, id) ? 'primary' : 'secondary'}
                      onClick={() => edit((x) => swapFormat(x, original, data.settings.mix, i))}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  className="link self-start"
                  onClick={() => edit((x) => swapFormat(x, original, data.settings.mix))}
                >
                  <ArrowLeftRight />
                  Другой формат · {q.type === 'java' ? 'без написания кода' : 'написать код'}
                </button>
              ))}
            {cards ? (
              <>
                <div
                  className={'flash ' + (a.flipped ? 'reverse' : '')}
                  tabIndex={0}
                  role="button"
                  onClick={flip}
                  onTouchStart={(e) => {
                    touch.current = [e.touches[0].clientX, e.touches[0].clientY]
                  }}
                  onTouchEnd={(e) => {
                    const dx = e.changedTouches[0].clientX - touch.current[0],
                      dy = e.changedTouches[0].clientY - touch.current[1]
                    if (
                      !data.settings.swipes ||
                      Math.max(Math.abs(dx), Math.abs(dy)) < 55 ||
                      a.result ||
                      (e.target instanceof Element && e.target.closest('pre'))
                    )
                      return
                    if (!a.flipped) flip()
                    else if (Math.abs(dx) > Math.abs(dy)) rate(dx < 0 ? 0 : 3)
                    else rate(dy < 0 ? 2 : 1)
                  }}
                >
                  {a.flipped ? (
                    <Solution q={q} />
                  ) : (
                    <>
                      <h2>
                        <Rich text={q.prompt} />
                      </h2>
                      <Media q={q} />
                      {'template' in q && <pre>{q.template}</pre>}
                      {q.type === 'match' && <p>{q.answer.map((v) => v[0]).join(' · ')}</p>}
                      <ContextOptions q={q} order={props.order} />
                      <p>
                        {data.settings.swipes
                          ? 'Нажмите или смахните, чтобы перевернуть'
                          : 'Нажмите, чтобы перевернуть'}
                      </p>
                    </>
                  )}
                </div>
                {a.result ? (
                  <p className={a.result}>{ratings[a.rating!]}</p>
                ) : (
                  a.flipped && (
                    <div className="ratings">
                      {ratings.map((r, i) => (
                        <button className="secondary" key={r} onClick={() => rate(i)}>
                          {['←', '↓', '↑', '→'][i]} {r}
                        </button>
                      ))}
                    </div>
                  )
                )}
              </>
            ) : (
              <>
                {q.type === 'java' ? (
                  <details key={id} open>
                    <summary>Условие задания</summary>
                    <h2 className="prompt">
                      <Rich text={q.prompt} />
                    </h2>
                    <Media q={q} />
                  </details>
                ) : (
                  <>
                    <h2 className="prompt">
                      <Rich text={q.prompt} />
                    </h2>
                    <Media q={q} />
                  </>
                )}
                {!locked && !a.offline && <Inputs key={id + q.type + labFormat(s, id)} {...props} />}
                {!locked && isSelf && (
                  <button
                    className="secondary self-start"
                    onClick={() =>
                      patch({ offline: a.offline ? undefined : q.type === 'java' ? 'paper' : 'oral' })
                    }
                  >
                    {q.type === 'java' ? <PenLine size={17} /> : <Mic size={17} />}
                    {a.offline
                      ? 'Вернуться к вводу'
                      : q.type === 'java'
                        ? 'Решил на бумаге'
                        : 'Ответил устно'}
                  </button>
                )}
                {!locked && a.offline && (
                  <p>
                    Ответ отмечен.{' '}
                    {exam
                      ? 'Сравните с образцом после сдачи экзамена.'
                      : 'Нажмите «Проверить» для самопроверки.'}
                  </p>
                )}
                {learn && !locked && (
                  <div className="wrap">
                    {q.hint && (
                      <button className="text-button" onClick={() => patch({ hint: true })}>
                        {' '}
                        <Lightbulb size={17} />
                        Подсказка
                      </button>
                    )}
                    <button
                      className="link"
                      onClick={() =>
                        edit((x, d) => {
                          x.answers[id] = { ...x.answers[id], checked: true, hint: true }
                          recordAnswer(d, x, id, 'wrong')
                        })
                      }
                    >
                      Показать решение и засчитать ошибку
                    </button>
                  </div>
                )}
                {q.hint && a.hint && !locked && <p className="orange">{q.hint}</p>}
                {locked && !exam && (
                  <>
                    {!isSelf && <p>Ваш ответ · {done(a) ? describeAnswer(q, a.value) : 'Нет ответа'}</p>}
                    <Feedback q={q} a={a} grade={isSelf && !a.result ? grade : undefined} />
                    {learn && !reviewing && a.result && (
                      <button
                        className="secondary"
                        onClick={() =>
                          edit((x) => {
                            x.answers[id] = { flag: a.flag, hint: true }
                          })
                        }
                      >
                        <RotateCcw size={16} />
                        Повторная попытка
                      </button>
                    )}
                  </>
                )}
              </>
            )}
            {!focus && (
              <div className="between flex-wrap small">
                {!reviewing && !cards && (
                  <button
                    className="link"
                    onClick={() => {
                      patch({ flag: !a.flag })
                      if (!a.flag && !last) move(s.pos + 1)
                    }}
                  >
                    {a.flag ? 'Снять отметку' : 'Отложить вопрос'}
                  </button>
                )}
                <Report question={builtIn(original.id) ? original.id : undefined} />
              </div>
            )}
          </article>
          {!reviewing && (
            <div className="between controls">
              <button className="secondary" disabled={!s.pos} onClick={() => move(s.pos - 1)}>
                <ArrowLeft size={16} />
                Назад
              </button>
              {!locked && (!exam || !done(a)) && !a.result && (
                <button
                  className="text-button"
                  onClick={() => {
                    patch({ value: undefined, flipped: false, offline: undefined })
                    next()
                  }}
                >
                  Пропустить
                </button>
              )}
              {exam || a.result ? (
                <button className="primary" onClick={next}>
                  {last ? (exam ? 'Сдать экзамен' : 'Завершить') : 'Далее'}
                  <ArrowRight size={16} />
                </button>
              ) : (
                !cards &&
                !locked && (
                  <button disabled={!done(a)} className="primary" onClick={check}>
                    Проверить
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </div>
      {confirm && (
        <Modal title={exam ? 'Сдать экзамен?' : 'Завершить занятие?'} close={() => ask(false)}>
          <p>
            Без ответа —{' '}
            {
              s.ids.filter((k) =>
                cards ? !s.answers[k]?.result : !done(s.answers[k]) && !s.answers[k]?.result,
              ).length
            }{' '}
            из {size}. {cards ? '' : 'Введённые ответы будут отправлены на проверку.'}
          </p>
          {flagged.length > 0 && (
            <div className="stack">
              <strong>Отложенные вопросы</strong>
              <div className="wrap">
                {flagged.map((k) => (
                  <button
                    key={k}
                    className="chip"
                    onClick={() => {
                      ask(false)
                      move(s.ids.indexOf(k))
                    }}
                  >
                    № {s.ids.indexOf(k) + 1}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="wrap">
            <button className="secondary" onClick={() => ask(false)}>
              Вернуться
            </button>
            <button className="primary" onClick={finish}>
              Подтвердить
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
