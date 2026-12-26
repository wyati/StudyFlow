import { useState, type FormEvent } from 'react'
import { checkpoint } from '../backup/device'
import {
  BookOpen,
  Plus,
  Trash2,
  Pencil,
  Copy,
  Play,
  Search,
  Undo2,
  ChevronDown,
  Check,
  FolderOpen,
  Layers3,
  ArrowLeft,
  FileUp,
  Download,
} from 'lucide-react'
import { Importer, ExportDialog } from './Import'
import { commit, personal, subjects, questions, owners, topicName, unavailable } from '../data/catalog'
import {
  builtIn,
  normalized,
  personalId,
  type MySubject,
  type MyTopic,
  type Personal,
} from '../data/personal'
import { type Question, labels } from '../data/schema'
import { useApp } from '../context'
import { Header, IconButton, Modal, SubjectTile, Rich, Media } from '../ui'
import { Solution, ContextOptions } from '../questions/Feedback'
import { describe } from '../questions/assess'
import { QuestionForm } from './QuestionForm'
import { CollectionForm, Collections } from './Collections'
import { collectionsFor } from './Sources'
import type { Collection } from '../data/personal'

type Dialog =
  | { type: 'import' }
  | { type: 'export' }
  | { type: 'collection'; item?: Collection; ids?: string[] }
  | { type: 'bulk'; ids: string[] }
  | { type: 'subject'; item?: MySubject }
  | { type: 'topic'; item?: MyTopic }
  | { type: 'question'; item?: Question; copy?: boolean }
  | { type: 'delete'; ids: string[]; title: string }
  | { type: 'move'; ids: string[] }

function SubjectFields({
  item,
  save,
  busy,
  error,
  close,
}: {
  item?: MySubject
  save: (item: MySubject) => void
  busy: boolean
  error: string
  close: () => void
}) {
  const [draft, set] = useState<MySubject>(
    item || { id: personalId(), title: '', description: '', icon: 'book', color: 'purple' },
  )
  const colors = ['purple', 'blue', 'green', 'orange', 'red'] as const
  const icons = ['book', 'list', 'code'] as const
  return (
    <Modal title={item ? 'Изменить предмет' : 'Новый предмет'} close={close}>
      <form
        className="stack material-form"
        onSubmit={(e) => {
          e.preventDefault()
          save({ ...draft, title: draft.title.trim(), description: draft.description.trim() })
        }}
      >
        <label>
          Название предмета
          <input
            value={draft.title}
            placeholder="Например, высшая математика"
            maxLength={160}
            onChange={(e) => set({ ...draft, title: e.target.value })}
          />
        </label>
        <label>
          Описание <span className="muted">· необязательно</span>
          <textarea
            rows={2}
            value={draft.description}
            onChange={(e) => set({ ...draft, description: e.target.value })}
          />
        </label>
        <div>
          <p>Значок</p>
          <div className="row mt-2">
            {icons.map((icon, i) => (
              <button
                type="button"
                className="icon-sample"
                key={icon}
                aria-pressed={icon === draft.icon}
                aria-label={['Книга', 'Список', 'Код'][i]}
                onClick={() => set({ ...draft, icon })}
              >
                <SubjectTile s={{ ...draft, icon }} />
              </button>
            ))}
          </div>
        </div>
        <div>
          <p>Цвет</p>
          <div className="row mt-2">
            {colors.map((color, i) => (
              <button
                type="button"
                aria-pressed={color === draft.color}
                aria-label={['Фиолетовый', 'Синий', 'Зелёный', 'Оранжевый', 'Красный'][i]}
                key={color}
                className={'swatch ' + color}
                onClick={() => set({ ...draft, color })}
              >
                {color === draft.color && <Check size={18} />}
              </button>
            ))}
          </div>
        </div>
        {error && (
          <p role="alert" className="red">
            {error}
          </p>
        )}
        <button type="submit" className="primary" disabled={busy || !draft.title.trim()}>
          {item ? 'Сохранить' : 'Создать предмет'}
        </button>
      </form>
    </Modal>
  )
}
function recycleRows(p: Personal) {
  return p.deleted
    .map((id) => {
      const s = p.subjects.find((x) => x.id === id),
        t = p.topics.find((x) => x.id === id),
        q = p.questions.find((x) => x.id === id),
        group = p.collections.find((c) => c.id === id)
      const subject = t?.subject || group?.subject || (q ? owners.get(q.topic)?.id : undefined)
      const parentRemoved = !!((subject && p.deleted.includes(subject)) || (q && p.deleted.includes(q.topic)))
      return {
        id,
        label: s ? 'Предмет' : t ? 'Тема' : group ? 'Подборка' : 'Вопрос',
        title: s?.title || t?.title || q?.prompt || group?.title,
        parentRemoved,
      }
    })
    .reverse()
}
export function Materials({ initial }: { initial?: string }) {
  const { data, set, setup, go } = useApp()
  const [selected, select] = useState(
    initial && initial !== 'all'
      ? initial
      : personal.subjects.find((s) => !personal.deleted.includes(s.id))?.id || subjects[0].id,
  )
  const subject = subjects.find((s) => s.id === selected) || subjects[0]
  const [groups, showGroups] = useState(location.hash.endsWith('/collections'))
  const collections = collectionsFor(subject.id)
  const own = personal.subjects.find((s) => s.id === subject.id)
  const [filter, filterBy] = useState(''),
    [search, query] = useState(''),
    [checked, pick] = useState<string[]>([])
  const [dialog, open] = useState<Dialog>(),
    [trash, showTrash] = useState(false),
    [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [message, notify] = useState('')
  const [limit, more] = useState(25)
  const mine = questions.filter((q) => !builtIn(q.id) && owners.get(q.topic)?.id === subject.id)
  const filtered = mine
    .filter(
      (q) =>
        (!filter || q.topic === filter) &&
        normalized([q.prompt, describe(q), topicName(q.topic), q.explanation].join(' ')).includes(
          normalized(search),
        ),
    )
    .reverse()
  const topic = subject.topics.find((t) => t.id === filter)
  function reset(section = '') {
    filterBy(section)
    query('')
    pick([])
    more(25)
    notify('')
  }
  function show(d?: Dialog) {
    if (!busy) {
      warn('')
      open(d)
      notify('')
    }
  }
  function close() {
    show()
  }
  async function persist(p: Personal, done: () => void) {
    if (busy || unavailable) return
    wait(true)
    warn('')
    try {
      if (
        dialog?.type === 'import' ||
        dialog?.type === 'delete' ||
        dialog?.type === 'bulk' ||
        dialog?.type === 'move'
      ) {
        await checkpoint(
          data,
          dialog.type === 'import'
            ? 'Перед импортом'
            : dialog.type === 'delete'
              ? 'Перед удалением'
              : 'Перед групповой правкой',
        )
      }
      await commit(p)
      set((d) => ({ ...d }))
      open(undefined)
      done()
    } catch (e) {
      warn(
        e instanceof Error && e.message.includes('вкладке')
          ? e.message
          : 'Сохранить не удалось. Проверьте доступ к хранилищу и свободное место.',
      )
    } finally {
      wait(false)
    }
  }
  function saveSubject(item: MySubject) {
    if (subjects.some((s) => s.id !== item.id && normalized(s.title) === normalized(item.title)))
      return warn('Предмет с таким названием уже есть.')
    const p = structuredClone(personal)
    const i = p.subjects.findIndex((s) => s.id === item.id)
    if (i < 0) p.subjects.push(item)
    else p.subjects[i] = item
    void persist(p, () => {
      select(item.id)
      reset()
      notify(i < 0 ? 'Предмет создан. Добавьте тему или первый вопрос.' : 'Предмет обновлён.')
    })
  }
  function saveTopic(e: FormEvent<HTMLFormElement>, item?: MyTopic) {
    e.preventDefault()
    const title = String(new FormData(e.currentTarget).get('title')).trim()
    if (!title) return warn('Введите название темы.')
    if (subject.topics.some((t) => t.id !== item?.id && normalized(t.title) === normalized(title)))
      return warn('Такая тема уже есть в этом предмете.')
    const p = structuredClone(personal),
      id = item?.id || personalId()
    if (item) p.topics.find((t) => t.id === id)!.title = title
    else p.topics.push({ id, title, subject: subject.id })
    void persist(p, () => {
      reset(id)
      notify(item ? 'Тема обновлена.' : 'Тема создана.')
    })
  }
  function updateQuestion(p: Personal, q: Question) {
    const i = p.questions.findIndex((v) => v.id === q.id)
    if (i < 0) {
      p.questions.push(q)
      return
    }
    if (data.sessions.some((s) => s.ids.includes(q.id)))
      p.history.push({ question: p.questions[i], until: Date.now() })
    p.questions[i] = q
  }
  async function saveQuestion(q: Question, next: boolean, newTopic?: string) {
    const p = structuredClone(personal)
    if (newTopic) {
      const existing = subject.topics.find((t) => normalized(t.title) === normalized(newTopic))
      if (existing) q.topic = existing.id
      else p.topics.push({ id: q.topic, title: newTopic, subject: subject.id })
    }
    updateQuestion(p, q)
    await persist(p, () => {
      reset(q.topic)
      notify('Вопрос сохранён.')
      if (next) open({ type: 'question' })
    })
  }
  function move(e: FormEvent<HTMLFormElement>, ids: string[]) {
    e.preventDefault()
    const target = String(new FormData(e.currentTarget).get('target'))
    const p = structuredClone(personal)
    for (const q of p.questions)
      if (ids.includes(q.id) && q.topic !== target) updateQuestion(p, { ...q, topic: target })
    void persist(p, () => {
      reset(target)
      notify('Тема изменена.')
    })
  }
  function saveGroup(item: Collection) {
    if (collections.some((c) => c.id !== item.id && normalized(c.title) === normalized(item.title)))
      return warn('Такая подборка уже есть в этом предмете.')
    const p = structuredClone(personal)
    const index = p.collections.findIndex((c) => c.id === item.id)
    if (index < 0) p.collections.push(item)
    else p.collections[index] = item
    void persist(p, () => {
      reset()
      showGroups(true)
      notify('Подборка сохранена.')
    })
  }
  function bulk(e: FormEvent<HTMLFormElement>, ids: string[]) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    const difficulty = fields.get('difficulty') as Question['difficulty'] | ''
    const points = Number(fields.get('points'))
    if (!difficulty && !points) return warn('Укажите сложность или баллы.')
    const p = structuredClone(personal)
    const selected = new Set(ids)
    for (const q of p.questions)
      if (selected.has(q.id))
        updateQuestion(p, { ...q, difficulty: difficulty || q.difficulty, points: points || q.points })
    void persist(p, () => {
      pick([])
      notify('Вопросы обновлены.')
    })
  }
  function recycle(ids: string[], restore = false) {
    const p = structuredClone(personal)
    if (restore) {
      const id = ids[0],
        group = p.collections.find((c) => c.id === id),
        s = p.subjects.find((x) => x.id === id),
        t = p.topics.find((x) => x.id === id)
      if (group && collectionsFor(group.subject).some((c) => normalized(c.title) === normalized(group.title)))
        group.title = group.title.slice(0, 132) + ' (восстановлено)'
      if (s && subjects.some((x) => normalized(x.title) === normalized(s.title)))
        s.title = s.title.slice(0, 132) + ' (восстановлено)'
      if (
        t &&
        subjects
          .find((x) => x.id === t.subject)
          ?.topics.some((x) => normalized(x.title) === normalized(t.title))
      )
        t.title = t.title.slice(0, 132) + ' (восстановлено)'
      p.deleted = p.deleted.filter((x) => !ids.includes(x))
    } else p.deleted.push(...ids)
    void persist(p, () => {
      reset()
      if (!restore && ids.includes(subject.id)) select(subjects[0].id)
      const group = p.collections.find((c) => ids.includes(c.id))
      if (restore && group) {
        select(group.subject)
        showGroups(true)
      }
      notify(restore ? 'Восстановлено.' : 'Материалы в корзине.')
    })
  }
  const remove = (id: string, title: string) => show({ type: 'delete', ids: [id], title })
  function train(ids: string[]) {
    setup({ subject: subject.id, ids, mode: 'practice', source: 'Мои материалы' })
  }
  if (unavailable) return <Header title="Мои материалы" />
  if (trash)
    return (
      <div className="page materials">
        <Header title="Корзина">
          <button
            className="secondary"
            onClick={() => {
              showTrash(false)
              notify('')
              warn('')
            }}
          >
            <ArrowLeft size={17} />К материалам
          </button>
        </Header>
        <p>
          При восстановлении предмета или темы вернутся вложенные материалы. Отдельно удалённые вопросы
          останутся в корзине.
        </p>
        {error && (
          <p role="alert" className="red">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="green">
            {message}
          </p>
        )}
        {!personal.deleted.length && <p className="panel pad">Корзина пуста</p>}
        {recycleRows(personal).map((r) => (
          <article key={r.id} className="between wrap panel pad">
            <div>
              <p>{r.label}</p>
              <strong>{r.title}</strong>
              {r.parentRemoved && <p>Сначала восстановите предмет или тему.</p>}
            </div>
            <button
              className="secondary"
              disabled={busy || r.parentRemoved}
              onClick={() => recycle([r.id], true)}
            >
              <Undo2 size={16} />
              Восстановить
            </button>
          </article>
        ))}
      </div>
    )
  return (
    <div className="page materials">
      <Header title="Мои материалы">
        <div className="row wrap material-actions">
          <IconButton
            icon={Trash2}
            label="Корзина"
            click={() => {
              showTrash(true)
              notify('')
            }}
          />
          <button className="secondary" onClick={() => show({ type: 'export' })}>
            <Download size={17} />
            Экспорт
          </button>
          <button className="secondary" onClick={() => show({ type: 'import' })}>
            <FileUp size={17} />
            Импорт
          </button>
          <button className="secondary" onClick={() => show({ type: 'subject' })}>
            <Plus size={17} />
            Новый предмет
          </button>
        </div>
      </Header>
      <section className="panel pad stack">
        <div className="between wrap">
          <div className="row material-subject">
            <SubjectTile s={subject} />
            <div>
              <p>Предмет</p>
              <select
                aria-label="Предмет"
                value={subject.id}
                onChange={(e) => {
                  select(e.target.value)
                  reset()
                }}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </div>
            {own && (
              <>
                <IconButton
                  icon={Pencil}
                  label="Изменить предмет"
                  click={() => show({ type: 'subject', item: own })}
                />
                <IconButton
                  icon={Trash2}
                  label="Удалить предмет"
                  click={() => remove(subject.id, subject.title)}
                />
              </>
            )}
          </div>
          {groups ? (
            <button className="primary" onClick={() => show({ type: 'collection' })}>
              <Plus size={18} />
              Новая подборка
            </button>
          ) : (
            <button className="primary" onClick={() => show({ type: 'question' })}>
              <Plus size={18} />
              Добавить вопрос
            </button>
          )}
        </div>
        {own?.description && <p>{own.description}</p>}
        <div className="material-tabs row flex-wrap">
          <button className="chip" onClick={() => go('course/' + subject.id)}>
            Лекции ·{' '}
            {
              personal.lectures.filter((l) => l.subject === subject.id && !personal.deleted.includes(l.topic))
                .length
            }
          </button>
          <button
            className={'chip ' + (!groups ? 'selected' : '')}
            aria-pressed={!groups}
            onClick={() => {
              showGroups(false)
              notify('')
            }}
          >
            Вопросы · {mine.length}
          </button>
          <button
            className={'chip ' + (groups ? 'selected' : '')}
            aria-pressed={groups}
            onClick={() => {
              showGroups(true)
              notify('')
            }}
          >
            Подборки · {collections.length}
          </button>
        </div>
        {!groups && (
          <div className="topic-tools row wrap">
            <select aria-label="Фильтр по теме" value={filter} onChange={(e) => reset(e.target.value)}>
              <option value="">Все темы · {mine.length}</option>
              {subject.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} · {mine.filter((q) => q.topic === t.id).length}
                </option>
              ))}
            </select>
            {topic && !builtIn(topic.id) && (
              <>
                <IconButton
                  icon={Pencil}
                  label="Переименовать тему"
                  click={() => show({ type: 'topic', item: personal.topics.find((t) => t.id === topic.id) })}
                />
                <IconButton icon={Trash2} label="Удалить тему" click={() => remove(topic.id, topic.title)} />
              </>
            )}
            <button className="link" onClick={() => show({ type: 'topic' })}>
              <Plus size={16} />
              Новая тема
            </button>
          </div>
        )}
        {!groups && !own && (
          <p>
            Здесь видны только ваши вопросы. Можно добавить их в готовую тему или создать свою.{' '}
            <button className="purple" onClick={() => go('bank/' + subject.id)}>
              Открыть общий банк →
            </button>
          </p>
        )}
      </section>
      {message && (
        <p role="status" className="green">
          {message}
        </p>
      )}
      {groups ? (
        <Collections
          subject={subject}
          items={collections}
          edit={(item) => show({ type: 'collection', item })}
          remove={remove}
        />
      ) : (
        <section className="stack">
          <div className="between wrap">
            <h2>Мои вопросы · {filtered.length}</h2>
            {!!filtered.length && (
              <button
                className="secondary"
                onClick={() => train(checked.length ? checked : filtered.map((q) => q.id))}
              >
                <Play size={16} />
                Тренировка · {checked.length || filtered.length}
              </button>
            )}
          </div>
          {!!mine.length && (
            <div className="row wrap">
              <div className="search grow">
                <Search size={18} />
                <input
                  aria-label="Поиск по материалам"
                  value={search}
                  onChange={(e) => {
                    query(e.target.value)
                    pick([])
                    more(25)
                  }}
                  placeholder="Найти вопрос или ответ"
                />
              </div>
              {!!filtered.length && (
                <button
                  className="link"
                  onClick={() => pick(checked.length === filtered.length ? [] : filtered.map((q) => q.id))}
                >
                  {checked.length === filtered.length ? 'Снять выбор' : 'Выбрать все'}
                </button>
              )}
            </div>
          )}
          {!!checked.length && (
            <div className="wrap">
              <strong>Выбрано · {checked.length}</strong>
              <button className="secondary" onClick={() => show({ type: 'move', ids: checked })}>
                <Layers3 size={16} />
                Перенести в тему
              </button>
              <button className="secondary" onClick={() => show({ type: 'collection', ids: checked })}>
                В подборку
              </button>
              <button className="secondary" onClick={() => show({ type: 'bulk', ids: checked })}>
                Сложность и баллы
              </button>
              <button
                className="secondary red"
                onClick={() =>
                  show({ type: 'delete', ids: checked, title: 'Выбрано вопросов — ' + checked.length })
                }
              >
                В корзину
              </button>
            </div>
          )}
          {!filtered.length && (
            <div className="panel pad empty material-empty">
              <FolderOpen size={35} />
              <h3>{search ? 'Ничего не найдено' : 'Здесь появятся ваши вопросы'}</h3>
              <p>
                {search
                  ? 'Измените запрос или выберите другую тему.'
                  : 'Для первого задания достаточно ввести вопрос и ответ. Можно сразу начать тренировку.'}
              </p>
              {!search && (
                <button className="link" onClick={() => show({ type: 'question' })}>
                  <BookOpen size={18} />
                  Создать вопрос
                </button>
              )}
            </div>
          )}
          {filtered.slice(0, limit).map((q) => (
            <article key={q.id} className="panel pad stack mine-card">
              <div className="between">
                <label className="row small">
                  <input
                    type="checkbox"
                    aria-label={'Выбрать вопрос ' + q.prompt}
                    checked={checked.includes(q.id)}
                    onChange={(e) =>
                      pick(e.target.checked ? [...checked, q.id] : checked.filter((id) => id !== q.id))
                    }
                  />
                  {topicName(q.topic)} · {labels[q.type]} · {q.difficulty}
                </label>
                <div className="row shrink-0">
                  <IconButton
                    icon={Pencil}
                    label="Изменить вопрос"
                    click={() => show({ type: 'question', item: q })}
                  />
                  <IconButton
                    icon={Copy}
                    label="Дублировать вопрос"
                    click={() => show({ type: 'question', item: q, copy: true })}
                  />
                  <IconButton icon={Trash2} label="Удалить вопрос" click={() => remove(q.id, q.prompt)} />
                </div>
              </div>
              <strong>
                <Rich text={q.prompt} />
              </strong>
              <Media q={q} />
              {'template' in q && <pre>{q.template}</pre>}
              {'options' in q && <ContextOptions q={q} />}
              <div className="between wrap">
                <details className="grow basis-48">
                  <summary>
                    <ChevronDown size={16} />
                    Показать ответ
                  </summary>
                  <Solution q={q} />
                  {q.hint && <p>Подсказка · {q.hint}</p>}
                </details>
                <button className="link" onClick={() => train([q.id])}>
                  Решить
                </button>
              </div>
            </article>
          ))}
          {filtered.length > limit && (
            <button className="secondary" onClick={() => more(limit + 25)}>
              Показать ещё
            </button>
          )}
        </section>
      )}
      {dialog?.type === 'export' && <ExportDialog subject={subject} close={close} />}
      {dialog?.type === 'import' && (
        <Importer
          subject={subject}
          busy={busy}
          close={close}
          error={error}
          save={(p, id, added, group) =>
            persist(p, () => {
              select(id)
              reset()
              showGroups(!!group)
              notify(
                'Добавлено вопросов — ' + added + '.' + (group ? ' Создана подборка «' + group + '».' : ''),
              )
            })
          }
        />
      )}
      {dialog?.type === 'collection' && (
        <CollectionForm
          subject={subject}
          item={dialog.item}
          ids={dialog.ids}
          save={saveGroup}
          busy={busy}
          error={error}
          close={close}
        />
      )}
      {dialog?.type === 'bulk' && (
        <Modal title="Сложность и баллы" close={close}>
          <form className="stack material-form" onSubmit={(e) => bulk(e, dialog.ids)}>
            <p>Выбрано вопросов — {dialog.ids.length}. Пустые поля сохранят текущие значения.</p>
            <label>
              Сложность
              <select name="difficulty" aria-label="Сложность">
                <option value="">Не менять</option>
                {['Базовый', 'Средний', 'Сложный'].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Баллы
              <input type="number" name="points" min={1} max={10000} placeholder="Не менять" />
            </label>
            {error && (
              <p role="alert" className="red">
                {error}
              </p>
            )}
            <button className="primary" disabled={busy}>
              Применить
            </button>
          </form>
        </Modal>
      )}
      {dialog?.type === 'subject' && (
        <SubjectFields item={dialog.item} save={saveSubject} busy={busy} error={error} close={close} />
      )}
      {dialog?.type === 'topic' && (
        <Modal title={dialog.item ? 'Переименовать тему' : 'Новая тема'} close={close}>
          <form className="material-form stack" onSubmit={(e) => saveTopic(e, dialog.item)}>
            <p>{subject.title}</p>
            <label>
              Название темы
              <input maxLength={160} name="title" defaultValue={dialog.item?.title} required />
            </label>
            {error && (
              <p role="alert" className="red">
                {error}
              </p>
            )}
            <button type="submit" className="primary" disabled={busy}>
              {dialog.item ? 'Сохранить' : 'Создать тему'}
            </button>
          </form>
        </Modal>
      )}
      {dialog?.type === 'question' && (
        <QuestionForm
          key={personal.revision}
          subject={subject}
          topic={filter}
          initial={dialog.item}
          copy={!!dialog.copy}
          save={saveQuestion}
          close={close}
          error={error}
          busy={busy}
        />
      )}
      {dialog?.type === 'delete' && (
        <Modal title="Переместить в корзину?" close={close}>
          <strong>{dialog.title}</strong>
          <p>
            {personal.collections.some((c) => dialog.ids.includes(c.id))
              ? 'Сами вопросы и сохранённые планы останутся на месте.'
              : 'Вложенные материалы тоже будут скрыты. История занятий сохранится.'}{' '}
            Вернуть материалы можно из корзины.
          </p>
          {error && (
            <p role="alert" className="red">
              {error}
            </p>
          )}
          <div className="wrap">
            <button className="secondary" onClick={close}>
              Отмена
            </button>
            <button className="primary" disabled={busy} onClick={() => recycle(dialog.ids)}>
              Переместить в корзину
            </button>
          </div>
        </Modal>
      )}
      {dialog?.type === 'move' && (
        <Modal title="Перенести в тему" close={close}>
          <form className="stack material-form" onSubmit={(e) => move(e, dialog.ids)}>
            <label>
              Новая тема для выбранных вопросов
              <select name="target" required>
                {subject.topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </label>
            {error && (
              <p role="alert" className="red">
                {error}
              </p>
            )}
            <button className="primary" disabled={busy}>
              Сохранить
            </button>
          </form>
        </Modal>
      )}
    </div>
  )
}
