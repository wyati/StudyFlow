import { Check } from 'lucide-react'
import { personal, questions, owner, subjectTitle } from '../data/catalog'
import { builtIn } from '../data/personal'
import { sourceTitles, selection, allSources, type Scope } from '../data/sources'
import { useApp } from '../context'

export function collectionsFor(subject: string) {
  return personal.collections.filter(
    (c) =>
      (!subject || c.subject === subject) &&
      !personal.deleted.includes(c.id) &&
      !personal.deleted.includes(c.subject),
  )
}
export function SourcePicker({
  subject,
  value = allSources,
  change,
  plan = false,
}: {
  subject: string
  value?: Scope
  change: (s: Scope) => void
  plan?: boolean
}) {
  const { go } = useApp()
  const sets = collectionsFor(subject)
  const qs = questions.filter((q) => !subject || owner(q).id === subject)
  const main = qs.filter((q) => builtIn(q.id)).length
  const live = new Set(qs.map((q) => q.id))
  const selected = value.kind === 'sets' ? value.groups : []
  const detached = selected.some((id) => !sets.some((c) => c.id === id))
  const current = selection(sets, selected)
  const stale = plan && value.kind === 'sets' && JSON.stringify(current) !== JSON.stringify(value)
  return (
    <div className="source-picker">
      <label>
        <span className="small">Источник вопросов</span>
        <select
          aria-label="Источник вопросов"
          value={value.kind}
          onChange={(e) => {
            const kind = e.target.value as Scope['kind']
            change(kind === 'sets' ? selection(sets, sets.length === 1 ? [sets[0].id] : []) : { kind })
          }}
        >
          <option value="all">
            {sourceTitles.all} · {qs.length}
          </option>
          <option value="base" disabled={!main}>
            {sourceTitles.base} · {main}
          </option>
          <option value="mine" disabled={main === qs.length}>
            {sourceTitles.mine} · {qs.length - main}
          </option>
          <option value="sets">Выбранные подборки · {sets.length}</option>
        </select>
      </label>
      {value.kind === 'sets' && (
        <div className="settings-box source-sets">
          {sets.map((c) => (
            <button
              type="button"
              className="check row"
              aria-pressed={selected.includes(c.id)}
              key={c.id}
              onClick={() =>
                change(
                  selection(
                    sets,
                    selected.includes(c.id) ? selected.filter((id) => id !== c.id) : [...selected, c.id],
                  ),
                )
              }
            >
              <span className="key">{selected.includes(c.id) && <Check size={16} />}</span>
              <span>
                {!subject && subjectTitle(c.subject) + ' · '}
                {c.title}
              </span>
              <span className="small ml-auto">{c.ids.filter((id) => live.has(id)).length}</span>
            </button>
          ))}
          {!sets.length && (
            <p>Для этого предмета пока нет подборок. Создайте их в разделе «Мои материалы».</p>
          )}
          {!plan && !sets.length && (
            <button
              type="button"
              className="link"
              onClick={() => go('materials/' + (subject || 'all') + '/collections')}
            >
              К подборкам
            </button>
          )}
          {!!sets.length && !selected.length && <p>Выберите одну или несколько подборок.</p>}
          {plan && selected.length > 0 && (
            <p>Список вопросов фиксируется при сохранении плана. Повторы исключаются.</p>
          )}
          {stale && (
            <p className="orange">
              {detached ? 'Подборка удалена. Сохранён прежний состав.' : 'Подборка изменилась.'}{' '}
              {current.kind === 'sets' && current.ids.length > 0 && (
                <button type="button" className="link" onClick={() => change(current)}>
                  Обновить состав
                </button>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
