import { lazy, Suspense } from 'react'
import { linksFor } from '../course/Links'
const Help = lazy(() => import('../course/Reader').then((m) => ({ default: m.Help })))
import { Check, X } from 'lucide-react'
import type { Question } from '../data/schema'
import { choices, points, done, titles, type Answer, type Grade } from '../model'
import { describe, review } from './assess'
import { Rich } from '../ui'
export function ContextOptions({ q, order }: { q: Question; order?: number[] }) {
  const options = choices(q)
  if (!options.length || q.type === 'boolean') return null
  const seq = order ?? options.map((_, i) => i)
  return (
    <ol className="text-left list-decimal pl-6">
      {seq.map((i) => (
        <li key={i}>{options[i]}</li>
      ))}
    </ol>
  )
}
export function Solution({ q }: { q: Question }) {
  return (
    <div className="solution stack">
      <strong>
        {q.origin?.kind === 'test'
          ? 'Ответ по ключу из документа'
          : q.origin?.kind === 'topic'
            ? 'Пример ответа к зачёту'
            : 'Эталонный ответ'}
      </strong>
      {q.type === 'java' || q.type === 'output' ? <pre>{describe(q)}</pre> : <Rich text={describe(q)} />}
      {q.explanation && (
        <p>
          <Rich text={q.explanation} />
        </p>
      )}
    </div>
  )
}
export function Response({ q, a }: { q: Question; a?: Answer }) {
  return (
    <div className="stack">
      <strong>Ваш ответ</strong>
      {a?.offline ? (
        <p>{a.offline === 'oral' ? 'Устный ответ' : 'Решение на бумаге'}</p>
      ) : done(a) ? (
        q.type === 'java' ? (
          <pre>{String(a?.value)}</pre>
        ) : (
          <span className="rich">{describe(q, a?.value)}</span>
        )
      ) : (
        <p>{a?.rating !== undefined ? ['Не знаю', 'Сложно', 'Знаю', 'Легко'][a.rating] : 'Нет ответа'}</p>
      )}
    </div>
  )
}
function CodeDiff({ answer, sample }: { answer: string; sample: string }) {
  const left = answer.split('\n'),
    right = sample.split('\n')
  if (left.length * right.length > 250000) return <p>Для сравнения по строкам сократите решение.</p>
  const lengths = Array.from({ length: left.length + 1 }, () => new Uint32Array(right.length + 1))
  for (let i = left.length - 1; i >= 0; i--)
    for (let j = right.length - 1; j >= 0; j--)
      lengths[i][j] =
        left[i].trim() === right[j].trim()
          ? 1 + lengths[i + 1][j + 1]
          : Math.max(lengths[i + 1][j], lengths[i][j + 1])
  let i = 0,
    j = 0
  const rows = []
  while (i < left.length || j < right.length) {
    const same = i < left.length && j < right.length && left[i].trim() === right[j].trim()
    const mine = !same && (j === right.length || (i < left.length && lengths[i + 1][j] >= lengths[i][j + 1]))
    const line = mine ? left[i++] : right[j++]
    if (same) i++
    rows.push(
      <span key={rows.length} className={same ? '' : mine ? 'orange' : 'green'}>
        {same ? '  ' : mine ? '− ' : '+ '}
        {line}
        {'\n'}
      </span>,
    )
  }
  return (
    <details>
      <summary>Сравнить код с образцом</summary>
      <p>− только у вас · + только в образце. Отступы не учитываются. Различия могут быть допустимы.</p>
      <pre>{rows}</pre>
    </details>
  )
}
export function Feedback({ q, a, grade }: { q: Question; a: Answer; grade?: (g: Grade) => void }) {
  const report =
    (q.type === 'java' || q.type === 'essay') && done(a) && !a.offline ? review(q, String(a.value)) : null
  return (
    <div className="feedback stack">
      {a.result && (
        <strong className={a.result}>
          {titles[a.result]} · {a.points} из {points(q)} баллов
        </strong>
      )}
      {a.offline && <Response q={q} a={a} />}
      {report && (
        <>
          <Response q={q} a={a} />
          <strong>
            {report.checks.length
              ? 'Предварительная оценка · ' +
                report.checks.reduce((n, r) => n + (r.ok ? r.weight : 0), 0) +
                ' из ' +
                report.checks.reduce((n, r) => n + r.weight, 0)
              : 'Требуется самооценка'}
          </strong>
          {q.type === 'java' ? (
            <>
              <p>
                Парсер проверяет синтаксис и конструкции. Код не компилируется и не выполняется. Проверьте
                логику самостоятельно.
              </p>
              <CodeDiff answer={String(a.value)} sample={describe(q)} />
              {report.syntax.length ? (
                report.syntax.map((s) => (
                  <p key={s} className="red">
                    {s}
                  </p>
                ))
              ) : (
                <p className="green">Синтаксических ошибок не обнаружено</p>
              )}
            </>
          ) : (
            <p>
              Проверка по словам и фразам может ошибаться и не определяет смысл ответа. Сравните его с
              эталоном.
            </p>
          )}
          {report.checks.map((r, i) => (
            <div className="row" key={i}>
              {r.ok ? <Check className="green" /> : <X className="orange" />}
              <span>
                {r.title} · {r.weight} б.
              </span>
            </div>
          ))}
          {report.issues.map((s) => (
            <p className="orange" key={s}>
              {s}
            </p>
          ))}
        </>
      )}
      <Solution q={q} />
      {!!linksFor(q).length && (
        <Suspense fallback={<p>Загрузка теории…</p>}>
          <Help q={q} />
        </Suspense>
      )}
      {grade && (
        <div className="wrap">
          {(['correct', 'partial', 'wrong'] as const).map((g) => (
            <button key={g} onClick={() => grade(g)} className={'secondary ' + g}>
              Ответил {titles[g].toLowerCase()}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
