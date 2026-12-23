import { useState } from 'react'
import { Download, Plus } from 'lucide-react'
import { bank, questions, subjects } from '../data/catalog'
import { bankSchema, labels, type Kind } from '../data/schema'
import { Header } from '../ui'
import { reviewJava } from '../questions/assess'
import { SubjectFilter } from './Library'
export default function ContentEditor() {
  const [id, select] = useState(subjects[0].id),
    [kind, type] = useState<Kind>('single')
  const json = (subject: string) => JSON.stringify({ version: 1, questions: bank(subject) }, null, 2)
  const [raw, edit] = useState(() => json(id))
  const s = subjects.find((t) => t.id === id)!
  function validate() {
    try {
      const result = bankSchema.safeParse(JSON.parse(raw))
      if (!result.success)
        return {
          error: 'Проверьте поля «' + result.error.issues.map((i) => i.path.join('.')).join('», «') + '»',
        }
      const ids = result.data.questions.map((q) => q.id)
      if (ids.length < s.exam.count) return { error: 'В банке меньше заданий, чем на экзамене' }
      if (
        new Set(ids).size !== ids.length ||
        subjects.some((t) => t.id !== id && bank(t.id).some((q) => ids.includes(q.id))) ||
        subjects.some((t) => ids.includes(t.id) || t.topics.some((v) => ids.includes(v.id)))
      )
        return { error: 'Идентификаторы повторяются' }
      if (result.data.questions.some((q) => !s.topics.some((t) => q.topic === t.id)))
        return { error: 'Проверьте темы вопросов' }
      for (const q of result.data.questions) {
        if (q.type !== 'java') continue
        const review = reviewJava(q, q.answer)
        if (review.syntax.length || review.checks.some((c) => !c.ok))
          return { error: 'Проверьте эталон Java и критерии в ' + q.id }
      }
      return { data: result.data }
    } catch {
      return { error: 'Проверьте синтаксис JSON' }
    }
  }
  const result = validate()
  function add() {
    const sample = questions.find((q) => q.type === kind)
    if (result.data && sample)
      edit(
        JSON.stringify(
          {
            ...result.data,
            questions: [
              ...result.data.questions,
              { ...sample, origin: undefined, id: 'new-' + Date.now(), topic: s.topics[0].id },
            ],
          },
          null,
          2,
        ),
      )
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = 'questions.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 500)
  }
  return (
    <div className="page">
      <Header title="Редактор вопросов" />
      <p>Редактируйте банк JSON и скачайте проверенный файл. Смена предмета заменяет текущий черновик.</p>
      <div className="filters">
        <SubjectFilter
          id={id}
          all={false}
          change={(v) => {
            select(v)
            edit(json(v))
          }}
        />
        <select value={kind} aria-label="Тип шаблона" onChange={(e) => type(e.target.value as Kind)}>
          {Object.entries(labels).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <button
          className="secondary"
          disabled={!result.data || !questions.some((q) => q.type === kind)}
          onClick={add}
        >
          <Plus size={16} />
          Добавить пример
        </button>
      </div>
      <textarea
        aria-label="Банк JSON"
        value={raw}
        onChange={(e) => edit(e.target.value)}
        className="font-mono h-[50vh]"
        spellCheck={false}
      />
      <div className="between flex-wrap">
        <p className={result.error ? 'red' : 'green'}>
          {result.error || 'Структура верна · Вопросов ' + result.data?.questions.length}
        </p>
        <button className="primary" disabled={!result.data} onClick={download}>
          <Download size={18} />
          Скачать JSON
        </button>
      </div>
    </div>
  )
}
