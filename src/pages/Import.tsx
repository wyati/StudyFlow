import { useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Download,
  FileText,
  FileSpreadsheet,
  FileUp,
  Pencil,
  ClipboardPaste,
} from 'lucide-react'
import { bank, personal, subjects, topicName } from '../data/catalog'
import { normalized, type Collection, type Personal } from '../data/personal'
import { labels, type Subject } from '../data/schema'
import { Media, Modal } from '../ui'
import { describe } from '../questions/assess'
import { parseText, exportSet, validate, type Batch, type Row } from '../importing/parse'
import { readFile } from '../importing/office'
import { prepare, review } from '../importing/library'
import templates from '../templates/files.json'
import { QuestionForm } from './QuestionForm'
import '../styles/import.css'

function download(filename: string, blob: Blob) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
function example(ext: string, full: boolean) {
  const name = (full ? 'extended' : 'simple') + '.' + ext
  const bytes = Uint8Array.from(atob(templates[name as keyof typeof templates]), (c) => c.charCodeAt(0))
  download('StudyFlow-' + (full ? 'полный' : 'минимальный') + '.' + ext, new Blob([bytes]))
}
function Templates() {
  return (
    <div className="stack templates">
      <h3>Шаблоны с примерами</h3>
      {['docx', 'xlsx', 'txt'].map((ext, i) => {
        const Icon = i === 1 ? FileSpreadsheet : FileText
        return (
          <div key={ext}>
            <b className="row">
              <Icon size={18} />
              {['Word', 'Excel', 'TXT'][i]}
            </b>
            {[false, true].map((full) => (
              <button
                key={String(full)}
                className="link"
                aria-label={(full ? 'Полный' : 'Минимальный') + ' ' + ext.toUpperCase()}
                onClick={() => example(ext, full)}
              >
                <Download />
                {full ? 'Полный' : 'Минимальный'}
              </button>
            ))}
          </div>
        )
      })}
      <details>
        <summary>
          <ChevronDown size={16} />
          Как оформить вопросы
        </summary>
        <div className="stack">
          <p>
            В Word и TXT начинайте каждый вопрос с новой строки. Пишите ответ на следующей строке после
            «Ответ:». Разделяйте задания пустой строкой. Для вариантов используйте А), Б), В) или 1), 2), 3).
          </p>
          <pre>{'Какие числа чётные?\nА) 2\nБ) 3\nВ) 4\nОтвет: А, В'}</pre>
          <p>
            В DOCX можно выделить правильные варианты красным цветом шрифта. При вставке текста цвет теряется.
            Для Excel используйте первый лист с заголовками «Вопрос» и «Ответ», по одному вопросу в строке.
            Варианты разместите в столбцах «Вариант А», «Вариант Б» и далее.
          </p>
          <p>
            Указывайте верные варианты буквами или номерами через запятую. У короткого ответа допустимые
            написания разделяйте знаком |. Для самооценки добавьте «Тип: Развёрнутый ответ». Слова «Верно» и
            «Неверно» распознаются автоматически.
          </p>
          <p>
            Предмет, тема, сложность, баллы, подсказка и объяснение необязательны. Для каждого файла
            выбирается один предмет. Укажите тему перед группой вопросов.
          </p>
        </div>
      </details>
    </div>
  )
}
type Props = {
  subject: Subject
  close: () => void
  busy: boolean
  error: string
  save: (p: Personal, id: string, count: number, group: string) => void
}
export function Importer({ subject, close, busy, error, save }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [text, paste] = useState(''),
    [loading, wait] = useState(false),
    [message, warn] = useState('')
  const [batch, preview] = useState<Batch>()
  async function load(file?: File) {
    warn('')
    wait(true)
    try {
      const result = file ? await readFile(file) : parseText(text)
      if (!result.rows.length) throw Error('Вопросов не найдено. Проверьте оформление по шаблону.')
      if (result.rows.length > 3000) throw Error('Разделите материал на части до 3 000 вопросов.')
      preview(result)
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Не удалось прочитать файл.')
    } finally {
      wait(false)
    }
  }
  if (batch)
    return <Preview {...{ batch, subject, close, busy, error, save }} back={() => preview(undefined)} />
  return (
    <Modal title="Импорт вопросов" close={close}>
      <div className="stack importer material-form">
        <div className="import-file stack">
          <FileUp className="purple" size={30} />
          <div>
            <h3>Word, Excel, TXT или .studyflow</h3>
            <p>До 10 МБ и 3 000 вопросов. Файл останется на устройстве.</p>
          </div>
          <input
            hidden
            ref={input}
            type="file"
            accept=".docx,.xlsx,.txt,.studyflow"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void load(file)
            }}
          />
          <button className="primary" disabled={loading} onClick={() => input.current?.click()}>
            {loading ? 'Чтение…' : 'Выбрать файл'}
          </button>
        </div>
        {message && (
          <p role="alert" className="red">
            {message}
          </p>
        )}
        <label>
          Или вставьте текст
          <textarea
            aria-label="Текст вопросов"
            rows={3}
            value={text}
            maxLength={1000000}
            onChange={(e) => paste(e.target.value)}
            placeholder={'Сколько минут в часе?\nОтвет: 60'}
          />
        </label>
        <button className="secondary" disabled={!text.trim() || loading} onClick={() => load()}>
          <ClipboardPaste size={17} />
          Проверить текст
        </button>
        <Templates />
      </div>
    </Modal>
  )
}

function EditRow({
  row,
  subject,
  close,
  update,
}: {
  row: Row
  subject: Subject
  close: () => void
  update: (row: Row) => void
}) {
  const [draft, set] = useState(row)
  const [error, warn] = useState('')
  if (row.native) {
    const title = row.topic || 'Без темы'
    const topic = subject.topics.find((t) => t.title === title) || { id: 'mine-topic', title }
    const topics = subject.topics.includes(topic) ? subject.topics : [...subject.topics, topic]
    return (
      <QuestionForm
        subject={{ ...subject, topics }}
        topic={topic.id}
        initial={{ ...row.native, topic: topic.id }}
        copy={false}
        close={close}
        busy={false}
        error=""
        save={async (q, _, name) => {
          update({
            ...row,
            native: q,
            topic: name || topics.find((t) => t.id === q.topic)?.title || '',
            prompt: q.prompt,
            hint: q.hint,
            explanation: q.explanation,
            points: String(q.points || 1),
            difficulty: q.difficulty,
          })
        }}
      />
    )
  }
  function field(key: keyof Omit<Row, 'line' | 'native' | 'issue'>, label: string, area = false) {
    const props = {
      value: draft[key],
      onChange: (e: { target: { value: string } }) => {
        set({ ...draft, [key]: e.target.value, issue: key === 'answer' ? undefined : draft.issue })
        warn('')
      },
    }
    return (
      <label>
        {label}
        {area ? <textarea rows={key === 'options' ? 4 : 2} {...props} /> : <input {...props} />}
      </label>
    )
  }
  return (
    <Modal title={'Строка ' + row.line} close={close}>
      <form
        className="material-form stack importer"
        onSubmit={(e) => {
          e.preventDefault()
          const issue = validate(draft).error
          if (issue) warn(issue)
          else update(draft)
        }}
      >
        {field('prompt', 'Вопрос', true)}
        {field('options', 'Варианты по одному в строке, без нумерации', true)}
        {field('answer', 'Ответ', true)}
        <p>Для вариантов укажите буквы или номера через запятую, начиная с 1.</p>
        <div className="form-grid">
          {field('topic', 'Тема')}
          {field('kind', 'Тип (можно оставить пустым)')}
          {field('difficulty', 'Сложность')}
          {field('points', 'Баллы')}
        </div>
        {field('hint', 'Подсказка')}
        {field('explanation', 'Объяснение', true)}
        {(error || draft.issue) && (
          <p role="alert" className="red">
            {error || draft.issue}
          </p>
        )}
        <button type="submit" className="primary">
          Применить изменения
        </button>
      </form>
    </Modal>
  )
}
function Preview({
  batch,
  subject,
  close,
  busy,
  error,
  save,
  back,
}: Props & { batch: Batch; back: () => void }) {
  const [rows, change] = useState(batch.rows)
  const names = [...new Set(rows.map((r) => r.subject.trim()).filter(Boolean))]
  const suggested = names.length === 1 ? names[0] : ''
  const [target, select] = useState(
    suggested ? subjects.find((s) => normalized(s.title) === normalized(suggested))?.id || 'new' : subject.id,
  )
  const [name, rename] = useState(suggested),
    [collection, setTitle] = useState(batch.title || '')
  const [excluded, skip] = useState(new Set<number>()),
    [filter, show] = useState('Все'),
    [limit, more] = useState(20)
  const [editing, edit] = useState<number>()
  const dest = subjects.find((s) => s.id === target)
  const items = useMemo(() => review(rows, bank(target), excluded), [rows, target, excluded])
  const group = collection.trim()
  const counts = { Все: items.length, Новые: 0, Повторы: 0, Ошибки: 0 }
  const visible = items.filter((item) => {
    const status = item.error ? 'Ошибки' : item.repeated || item.found ? 'Повторы' : 'Новые'
    counts[status]++
    return status === filter || filter === 'Все'
  })
  const added = items.filter((i) => i.enabled && !i.found).length
  const linked = items.filter((i) => i.enabled && i.found).length
  const total = added + (group ? linked : 0)
  const issue =
    !dest && (!name.trim() || name.trim().length > 160)
      ? 'Введите название предмета до 160 символов.'
      : !dest && subjects.some((s) => normalized(s.title) === normalized(name))
        ? 'Выберите существующий предмет с таким названием.'
        : group.length > 160
          ? 'Сократите название подборки до 160 символов.'
          : personal.collections.some(
                (c) =>
                  c.subject === target &&
                  !personal.deleted.includes(c.id) &&
                  normalized(c.title) === normalized(group),
              )
            ? 'Такая подборка уже есть. Измените название или оставьте поле пустым.'
            : ''
  if (editing !== undefined)
    return (
      <EditRow
        row={rows[editing]}
        subject={dest || { ...subject, title: name, topics: [] }}
        close={() => edit(undefined)}
        update={(row) => {
          change(rows.map((r, i) => (i === editing ? row : r)))
          edit(undefined)
          show('Все')
          more(Math.max(limit, editing + 1))
        }}
      />
    )
  function confirm() {
    if (!total || issue || busy) return
    const result = prepare(personal, dest, name, items, group)
    save(result.draft, result.id, result.added, group)
  }
  return (
    <Modal title="Проверка вопросов" close={close}>
      <div className="importer stack material-form">
        <div className="form-grid">
          <label>
            Предмет для импорта
            <select value={target} onChange={(e) => select(e.target.value)}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
              <option value="new">+ Новый предмет</option>
            </select>
          </label>
          {!dest && (
            <label>
              Название предмета
              <input value={name} onChange={(e) => rename(e.target.value)} maxLength={160} />
            </label>
          )}
          <label>
            Создать подборку
            <input
              placeholder="Необязательно"
              maxLength={160}
              value={collection}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
        </div>
        {names.length > 1 && (
          <p className="orange">В файле несколько предметов. Все выбранные вопросы попадут в один предмет.</p>
        )}
        <div className="wrap review-stats">
          {Object.entries(counts).map(([label, count]) => (
            <button
              key={label}
              aria-pressed={label === filter}
              onClick={() => {
                show(label)
                more(20)
              }}
            >
              {label} · {count}
            </button>
          ))}
        </div>
        {(counts.Ошибки > 0 || counts.Повторы > 0) && (
          <p>
            Строки с ошибками и повторы пропускаются.{' '}
            {items.some((i) => i.found) &&
              (group
                ? 'В подборку войдут уже имеющиеся вопросы.'
                : 'Для использования существующих вопросов укажите название подборки.')}
          </p>
        )}
        <div className="review-list" key={filter}>
          {!visible.length && <p>Таких строк нет.</p>}
          {visible.slice(0, limit).map(({ row, index, q, error, enabled, found, repeated }) => (
            <article key={index} className="stack">
              <div className="between">
                <label className="review-check">
                  <input
                    type="checkbox"
                    aria-label={'Строка ' + row.line}
                    checked={enabled && (!found || !!group)}
                    disabled={!q || repeated || (!!found && !group)}
                    onChange={() => {
                      const s = new Set(excluded)
                      if (s.has(index)) s.delete(index)
                      else s.add(index)
                      skip(s)
                    }}
                  />
                  Строка {row.line} · {row.topic || 'Без темы'}
                </label>
                <button className="link" onClick={() => edit(index)}>
                  <Pencil />
                  Изменить
                </button>
              </div>
              <strong>{row.prompt || 'Без вопроса'}</strong>
              {error ? (
                <p className="red">{error}</p>
              ) : (
                q && (
                  <>
                    {(found || repeated) && (
                      <p className="orange">{repeated ? 'Повтор в файле' : 'Уже есть в предмете'}</p>
                    )}
                    <p>
                      {labels[q.type]} · {q.difficulty} · Баллы — {q.points}
                    </p>
                    <Media q={q} />
                    {'template' in q && <pre>{q.template}</pre>}
                    {'options' in q && (
                      <ol>
                        {q.options.map((o, i) => (
                          <li key={i}>{o}</li>
                        ))}
                      </ol>
                    )}
                    <p className="green">
                      Ответ — {q.type === 'short' || q.type === 'output' ? q.answer.join(' | ') : describe(q)}
                    </p>
                    {q.hint && <p>Подсказка · {q.hint}</p>}
                    {q.explanation && <p>Объяснение · {q.explanation}</p>}
                  </>
                )
              )}
            </article>
          ))}
          {visible.length > limit && (
            <button className="link" onClick={() => more(limit + 20)}>
              Показать ещё
            </button>
          )}
        </div>
        <div className="stack import-confirm">
          {(issue || error) && (
            <p role="alert" className="red">
              {issue || error}
            </p>
          )}
          <p aria-live="polite">
            Будет добавлено — {added}
            {group ? ' · В подборке — ' + total : ''}
          </p>
          <div className="wrap">
            <button className="secondary" disabled={busy} onClick={back}>
              <ArrowLeft size={16} />
              Назад
            </button>
            <button className="primary" disabled={busy || !total || !!issue} onClick={confirm}>
              <Check size={17} />
              {busy ? 'Сохранение…' : 'Импортировать'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

export function ExportDialog({
  subject,
  collection,
  close,
}: {
  subject: Subject
  collection?: Collection
  close: () => void
}) {
  const ids = new Set(collection?.ids)
  const all = bank(subject.id).filter((q) => !collection || ids.has(q.id))
  const [title, rename] = useState(collection?.title || subject.title)
  const [picked, pick] = useState(new Set(all.map((q) => q.id)))
  const [issue, warn] = useState('')
  function toggle(list: string[], on: boolean) {
    warn('')
    const next = new Set(picked)
    for (const id of list)
      if (on) next.add(id)
      else next.delete(id)
    pick(next)
  }
  function submit() {
    const data = exportSet(
      title.trim(),
      subject.title,
      all.filter((q) => picked.has(q.id)),
      topicName,
    )
    const blob = new Blob([data], { type: 'application/json' })
    if (picked.size > 3000 || blob.size > 10 * 1024 * 1024)
      return warn('Выберите меньше вопросов. Лимит файла — 3 000 заданий и 10 МБ.')
    download(title.trim().replace(/[\\/:*?"<>|]/g, '-') + '.studyflow', blob)
    close()
  }
  return (
    <Modal title="Экспорт подборки" close={close}>
      <div className="stack importer material-form">
        <label>
          Название подборки
          <input maxLength={160} value={title} onChange={(e) => rename(e.target.value)} />
        </label>
        <p>
          В .studyflow войдут предмет, темы и выбранные задания с ответами. Прогресс, история и настройки
          останутся у вас.
        </p>
        {issue && (
          <p role="alert" className="red">
            {issue}
          </p>
        )}
        <div className="between">
          <b>
            Выбрано — {picked.size} из {all.length}
          </b>
          <button
            className="link"
            onClick={() => pick(picked.size === all.length ? new Set() : new Set(all.map((q) => q.id)))}
          >
            {picked.size === all.length ? 'Снять все' : 'Выбрать все'}
          </button>
        </div>
        <div className="review-list">
          {!all.length && <p>В предмете пока нет вопросов.</p>}
          {subject.topics.map((t) => {
            const qs = all.filter((q) => q.topic === t.id)
            const n = qs.filter((q) => picked.has(q.id)).length
            if (!qs.length) return null
            return (
              <div key={t.id} className="export-topic">
                <input
                  aria-label={'Вся тема ' + t.title}
                  type="checkbox"
                  checked={n === qs.length}
                  ref={(el) => {
                    if (el) el.indeterminate = n > 0 && n < qs.length
                  }}
                  onChange={(e) =>
                    toggle(
                      qs.map((q) => q.id),
                      e.target.checked,
                    )
                  }
                />
                <details>
                  <summary>
                    <ChevronDown size={16} />
                    {t.title} · {n}/{qs.length}
                  </summary>
                  {qs.map((q) => (
                    <label key={q.id} className="review-check">
                      <input
                        type="checkbox"
                        checked={picked.has(q.id)}
                        onChange={(e) => toggle([q.id], e.target.checked)}
                      />
                      {q.prompt}
                    </label>
                  ))}
                </details>
              </div>
            )
          })}
        </div>
        <button className="primary" onClick={submit} disabled={!picked.size || !title.trim()}>
          <Download size={17} />
          Скачать .studyflow
        </button>
      </div>
    </Modal>
  )
}
