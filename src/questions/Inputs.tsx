import { lazy, Suspense } from 'react'
import { ArrowDown, ArrowUp, Check } from 'lucide-react'
import { choices, type Value } from '../model'
import type { Question } from '../data/schema'
import { IconButton } from '../ui'
const Editor = lazy(() => import('./Editor'))
export type Props = { q: Question; value?: Value; order: number[]; change: (v: Value) => void }
export function selectChoice({ q, value, change }: Props, i: number) {
  const key = String(i)
  if (q.type === 'multiple') {
    const a = Array.isArray(value) ? value : []
    change(a.includes(key) ? a.filter((x) => x !== key) : [...a, key])
  } else change(key)
}
function Options(p: Props) {
  const { q, value, order } = p,
    list = choices(q)
  return (
    <div className="stack gap-3!">
      {order.map((i, n) => {
        const selected = Array.isArray(value) ? value.includes(String(i)) : value === String(i)
        return (
          <button
            aria-pressed={selected}
            className={'option row ' + (selected ? 'chosen' : '')}
            key={i}
            onClick={() => selectChoice(p, i)}
          >
            <span className="key">{n + 1}</span>
            <span>{list[i]}</span>
            <span className={'tick ml-auto ' + (q.type === 'multiple' ? 'square' : '')}>
              {selected && <Check size={14} />}
            </span>
          </button>
        )
      })}
    </div>
  )
}
function Single(p: Props) {
  return <Options {...p} />
}
function Multiple(p: Props) {
  return (
    <>
      <p>Выберите несколько вариантов</p>
      <Options {...p} />
    </>
  )
}
function BooleanInput(p: Props) {
  return <Options {...p} />
}
function Short({ value, change }: Props) {
  return (
    <input
      aria-label="Короткий ответ"
      placeholder="Введите ответ"
      value={String(value ?? '')}
      onChange={(e) => change(e.target.value)}
    />
  )
}
function Essay({ value, change }: Props) {
  return (
    <textarea
      rows={7}
      placeholder="Ответьте своими словами…"
      aria-label="Развёрнутый ответ"
      value={String(value ?? '')}
      onChange={(e) => change(e.target.value)}
    />
  )
}
function Output({ value, change }: Props) {
  return (
    <textarea
      rows={3}
      className="font-mono"
      aria-label="Вывод программы"
      placeholder="Введите точный вывод программы"
      value={String(value ?? '')}
      onChange={(e) => change(e.target.value)}
    />
  )
}
function JavaInput({ q, value, change }: Props) {
  return q.type === 'java' ? (
    <Suspense fallback={<p className="loading">Загрузка редактора…</p>}>
      <Editor starter={q.starter} value={String(value ?? q.starter)} change={change} />
    </Suspense>
  ) : null
}
function Gaps({ q, value, change }: Props) {
  if (q.type !== 'gaps') return null
  const a = Array.isArray(value) ? value : q.answer.map(() => '')
  return (
    <div className="gap-box">
      {q.template.split('___').map((part, i) => (
        <span key={i}>
          {part}
          {i < a.length && (
            <input
              aria-label={'Пропуск ' + (i + 1)}
              value={a[i]}
              onChange={(e) => change(a.map((x, j) => (i === j ? e.target.value : x)))}
            />
          )}
        </span>
      ))}
    </div>
  )
}
function Match({ q, value, order, change }: Props) {
  if (q.type !== 'match') return null
  const a = Array.isArray(value) ? value : q.answer.map(() => '')
  return (
    <div className="stack">
      {q.answer.map(([name], i) => (
        <label className="match" key={name}>
          {name}
          <select
            value={a[i]}
            onChange={(e) =>
              change(a.map((x, j) => (i === j ? e.target.value : x === e.target.value ? '' : x)))
            }
          >
            <option value="">Выберите пару</option>
            {order.map((n) => (
              <option key={n} value={n}>
                {q.answer[n][1]}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  )
}
function Order({ q, value, order, change }: Props) {
  if (q.type !== 'order') return null
  const a = Array.isArray(value) ? value : order.map(String)
  function move(i: number, k: number) {
    const b = [...a]
    ;[b[i], b[k]] = [b[k], b[i]]
    change(b)
  }
  return (
    <div className="stack">
      {a.map((v, i) => (
        <div className="row" key={v}>
          <span className="key">{i + 1}</span>
          <span className="mr-auto">{q.answer[+v]}</span>
          <IconButton icon={ArrowUp} disabled={i === 0} click={() => move(i, i - 1)} label="Выше" />
          <IconButton
            icon={ArrowDown}
            disabled={i === a.length - 1}
            click={() => move(i, i + 1)}
            label="Ниже"
          />
        </div>
      ))}
      {!value && (
        <button className="secondary" onClick={() => change(a)}>
          Оставить этот порядок
        </button>
      )}
    </div>
  )
}
export function Inputs(props: Props) {
  const Component = {
    single: Single,
    multiple: Multiple,
    boolean: BooleanInput,
    short: Short,
    output: Output,
    essay: Essay,
    java: JavaInput,
    gaps: Gaps,
    order: Order,
    match: Match,
  }[props.q.type]
  return <Component {...props} />
}
