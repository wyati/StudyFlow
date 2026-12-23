import { useState } from 'react'
import { Download } from 'lucide-react'
import { ExportDialog } from './Import'
import { Layers3, Pencil, Trash2, Play, Timer, Check, Search } from 'lucide-react'
import { useApp } from '../context'
import { bank, matchesQuery, topicName, sourceLabel } from '../data/catalog'
import { builtIn, personalId, type Collection } from '../data/personal'
import { selection } from '../data/sources'
import { labels, type Subject } from '../data/schema'
import { Bar, Modal, IconButton, Rich, Media } from '../ui'
import { summary } from '../progress'
import { collectionsFor } from './Sources'

export function Collections({
  subject,
  items,
  edit,
  remove,
}: {
  subject: Subject
  items: Collection[]
  edit: (c?: Collection) => void
  remove: (id: string, title: string) => void
}) {
  const { setup, progress } = useApp()
  const [sharing, share] = useState<Collection>()
  const available = bank(subject.id)
  if (!items.length)
    return (
      <section className="panel pad empty material-empty">
        <Layers3 size={36} />
        <h3>Соберите свою подборку</h3>
        <p>
          Объедините вопросы по нескольким темам для тренировки или пробного экзамена. Можно смешивать
          основной банк и свои задания.
        </p>
        {available.length ? (
          <button className="link" onClick={() => edit()}>
            Создать подборку
          </button>
        ) : (
          <p>Сначала добавьте вопрос в этот предмет.</p>
        )}
      </section>
    )
  return (
    <section className="stack">
      {sharing && <ExportDialog subject={subject} collection={sharing} close={() => share(undefined)} />}
      {items.map((c) => {
        const included = new Set(c.ids)
        const qs = available.filter((q) => included.has(q.id))
        const mine = qs.filter((q) => !builtIn(q.id)).length
        const state = summary(qs, progress)
        const launch = (mode: 'practice' | 'exam') =>
          setup({ subject: subject.id, mode, scope: selection(items, [c.id]) })
        return (
          <article className="panel pad stack collection-card" key={c.id}>
            <div className="between">
              <div>
                <h2>{c.title}</h2>
                <p>
                  Основной банк · {qs.length - mine}　Свои · {mine}
                </p>
              </div>
              <div className="row shrink-0">
                <IconButton icon={Pencil} label="Изменить подборку" click={() => edit(c)} />
                <IconButton icon={Trash2} label="Удалить подборку" click={() => remove(c.id, c.title)} />
              </div>
            </div>
            {qs.length < c.ids.length && (
              <p className="orange">
                Скрыто вопросов — {c.ids.length - qs.length}. Восстановите материалы из корзины, чтобы вернуть
                их в занятия.
              </p>
            )}
            <div>
              <div className="between small mb-2">
                <span>
                  Изучено {state.learned} из {qs.length}
                </span>
                <b className="purple">{state.percent}%</b>
              </div>
              <Bar n={state.percent} />
            </div>
            <div className="wrap">
              <button className="primary" disabled={!qs.length} onClick={() => launch('practice')}>
                <Play size={16} />
                Тренировка
              </button>
              <button className="secondary" disabled={!qs.length} onClick={() => launch('exam')}>
                <Timer size={17} />
                Экзамен
              </button>
              <button className="link" onClick={() => edit(c)}>
                Состав · {qs.length}
              </button>
              <button className="link" disabled={!qs.length} onClick={() => share(c)}>
                <Download size={16} />
                Скачать подборку
              </button>
            </div>
          </article>
        )
      })}
    </section>
  )
}

export function CollectionForm({
  subject,
  item,
  ids = [],
  save,
  close,
  error,
  busy,
}: {
  subject: Subject
  item?: Collection
  ids?: string[]
  save: (c: Collection) => void
  close: () => void
  error: string
  busy: boolean
}) {
  const groups = collectionsFor(subject.id)
  const [target, setTarget] = useState(item?.id || '')
  const [title, name] = useState(item?.title || '')
  const [list, pick] = useState(item?.ids || ids)
  const [topic, filterTopic] = useState(''),
    [search, type] = useState(''),
    [source, filter] = useState('all')
  const [limit, more] = useState(40)
  const selected = new Set(list)
  const first = new Set(item?.ids || ids)
  const available = bank(subject.id).sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)))
  const count = available.filter((q) => selected.has(q.id)).length
  const filtered = available.filter(
    (q) =>
      (!topic || q.topic === topic) &&
      matchesQuery(q, search) &&
      (source === 'all' ||
        (source === 'chosen' ? selected.has(q.id) : builtIn(q.id) === (source === 'base'))),
  )
  const all = filtered.length > 0 && filtered.every((q) => selected.has(q.id))
  const toggle = () => {
    const visible = new Set(filtered.map((q) => q.id))
    pick(all ? list.filter((id) => !visible.has(id)) : [...new Set([...list, ...visible])])
  }
  return (
    <Modal title={item ? 'Изменить подборку' : ids.length ? 'В подборку' : 'Новая подборка'} close={close}>
      <form
        className="stack collection-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (!busy && title.trim() && count)
            save({ subject: subject.id, title: title.trim(), ids: list, id: target || personalId() })
        }}
      >
        {!!ids.length && !!groups.length && (
          <label>
            Добавить в
            <select
              aria-label="Добавить в"
              value={target}
              onChange={(e) => {
                const current = groups.find((c) => c.id === e.target.value)
                setTarget(e.target.value)
                name(current?.title || '')
                pick([...new Set([...(current?.ids || []), ...ids])])
              }}
            >
              <option value="">Новую подборку</option>
              {groups.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Название подборки
          <input
            aria-label="Название подборки"
            maxLength={160}
            value={title}
            onChange={(e) => name(e.target.value)}
            placeholder="Например, к контрольной"
            required
          />
        </label>
        <div className="form-grid">
          <select
            aria-label="Источник для подборки"
            value={source}
            onChange={(e) => {
              filter(e.target.value)
              more(40)
            }}
          >
            <option value="all">Все вопросы</option>
            <option value="base">Основной банк</option>
            <option value="mine">Мои вопросы</option>
            <option value="chosen">Только выбранные</option>
          </select>
          <select
            aria-label="Тема подборки"
            value={topic}
            onChange={(e) => {
              filterTopic(e.target.value)
              more(40)
            }}
          >
            <option value="">Все темы</option>
            {subject.topics.map((t) => (
              <option value={t.id} key={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </div>
        <div className="search">
          <Search size={16} />
          <input
            aria-label="Найти в банке"
            value={search}
            onChange={(e) => {
              type(e.target.value)
              more(40)
            }}
            placeholder="Текст или номер вопроса"
          />
        </div>
        <div className="between wrap">
          <span className="small">Найдено · {filtered.length}</span>
          <button type="button" className="link" disabled={!filtered.length} onClick={toggle}>
            {all ? 'Снять выбор с найденных' : 'Выбрать все найденные'}
          </button>
        </div>
        <div className="collection-pool">
          {filtered.slice(0, limit).map((q) => (
            <button
              type="button"
              className="check row"
              aria-pressed={selected.has(q.id)}
              key={q.id}
              onClick={() => pick(selected.has(q.id) ? list.filter((id) => id !== q.id) : [...list, q.id])}
            >
              <span className="key">{selected.has(q.id) && <Check size={16} />}</span>
              <div>
                <p>
                  {builtIn(q.id) ? sourceLabel(q) || 'Основной банк' : 'Мой вопрос'} · {topicName(q.topic)} ·{' '}
                  {labels[q.type]}
                </p>
                <Rich text={q.prompt} />
                {q.snippet && <Media q={q} />}
              </div>
            </button>
          ))}
          {!filtered.length && (
            <p className="pad">
              {!available.length
                ? 'Сначала добавьте вопросы в этот предмет.'
                : 'Нет вопросов по этим условиям.'}
            </p>
          )}
          {filtered.length > limit && (
            <button type="button" className="link" onClick={() => more(limit + 40)}>
              Показать ещё
            </button>
          )}
        </div>
        {list.length > count && <p>Скрытые вопросы сохранят связь с подборкой после восстановления.</p>}
        {error && (
          <p role="alert" className="red">
            {error}
          </p>
        )}
        <div className="between wrap">
          <strong>Выбрано · {count}</strong>
          <button type="submit" className="primary" disabled={busy || !count || !title.trim()}>
            Сохранить подборку
          </button>
        </div>
      </form>
    </Modal>
  )
}
