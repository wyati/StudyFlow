import { useEffect, useRef, useState } from 'react'
import {
  ArchiveRestore,
  ChevronDown,
  Download,
  FolderOpen,
  HardDrive,
  ShieldCheck,
  Undo2,
} from 'lucide-react'
import { useApp } from '../context'
import { Modal } from '../ui'
import { original, personal, unavailable } from '../data/catalog'
import { decode, planRestore, size, titles, type Backup, type Scope } from '../backup/core'
import {
  apply,
  bytes,
  connect,
  copies,
  day,
  download,
  picker,
  prefs,
  stamp,
  state,
  update,
} from '../backup/device'
import '../styles/backup.css'
const message = (e: unknown) =>
  e instanceof Error ? e.message : 'Действие не выполнено. Проверьте доступ к хранилищу.'
function useDevice() {
  const [info, show] = useState<Awaited<ReturnType<typeof prefs>>>()
  useEffect(() => {
    let alive = true
    const refresh = () =>
      void prefs()
        .then((value) => {
          if (alive) show(value)
        })
        .catch(() => {})
    refresh()
    window.addEventListener('sf-backups', refresh)
    return () => {
      alive = false
      window.removeEventListener('sf-backups', refresh)
    }
  }, [])
  return info
}
export function Reminder() {
  const { data, go } = useApp()
  const info = useDevice()
  const [issue, warn] = useState('')
  if (!info || !info.period || info.later > Date.now() || unavailable) return null
  const last = Math.max(info.last, info.folderTime, info.since)
  const count = data.sessions.filter((s) => s.end && s.end > last).length
  if (!(
    count >= 10 ||
    (Date.now() - last >= info.period * day &&
      (count ||
        personal.questions.length ||
        personal.lectures.length ||
        Object.keys(data.readings).length ||
        data.sessions.length))
  ))
    return null
  return (
    <section className="panel pad between wrap">
      <div>
        <h3>Сохраните копию данных</h3>
        <p>
          {count ? 'Новых завершённых занятий — ' + count + '. ' : ''}Копия в браузере исчезнет при очистке
          данных.
        </p>
        {issue && (
          <p role="alert" className="red">
            {issue}
          </p>
        )}
      </div>
      <div className="wrap">
        <button className="primary" onClick={() => download(data, 'full').catch((e) => warn(message(e)))}>
          Скачать копию
        </button>
        <button
          className="link"
          onClick={() => update({ later: Date.now() + day }).catch((e) => warn(message(e)))}
        >
          Завтра
        </button>
        <button className="link" onClick={() => go('settings')}>
          Настроить
        </button>
      </div>
    </section>
  )
}
function Preview({
  backup,
  undo,
  close,
  success,
}: {
  backup: Backup
  undo: boolean
  close: () => void
  success: () => void
}) {
  const { data, set } = useApp()
  const [replace, mode] = useState(undo),
    [prefer, choose] = useState(false),
    [ask, confirm] = useState(false)
  const [busy, wait] = useState(false),
    [issue, warn] = useState('')
  const d = backup.data,
    l = backup.library
  const rows: [string, number, number | undefined][] = [
    ['Занятия', data.sessions.length, d?.sessions.length],
    ['Ответы', data.events.length, d?.events.length],
    ['Избранное', data.favorites.length, d?.favorites.length],
    ['Планы', data.agenda.plans.length, d?.agenda.plans.length],
    ['Личные вопросы', personal.questions.length, l?.questions.length],
    ['Лекции', personal.lectures.length, l?.lectures.length],
    ['Подборки', personal.collections.length, l?.collections.length],
    ['В корзине', personal.deleted.length, l?.deleted.length],
  ]
  let result: ReturnType<typeof planRestore> | undefined,
    problem = ''
  try {
    result = planRestore(state(data), backup, original, replace, prefer)
  } catch (e) {
    problem =
      e instanceof Error && e.name !== 'ZodError'
        ? e.message
        : 'Не удалось объединить материалы. Проверьте их структуру.'
  }
  async function restore() {
    if (busy || !result) return
    if (replace && !ask) {
      confirm(true)
      return
    }
    wait(true)
    warn('')
    try {
      await apply(data, result.state)
      set({ ...result.state.data })
      success()
    } catch (e) {
      warn(message(e))
      wait(false)
    }
  }
  return (
    <Modal
      title={ask ? 'Подтвердите замену' : 'Восстановление данных'}
      close={() => {
        if (!busy) close()
      }}
    >
      {ask ? (
        <p className="orange">
          Текущий раздел «{titles[backup.scope]}» будет заменён данными из копии. Вернуться к прежнему
          состоянию можно через локальную копию до её вытеснения новыми.
        </p>
      ) : (
        <>
          <p>
            {titles[backup.scope]} ·{' '}
            {backup.created ? stamp(backup.created) : 'Старый формат без контрольной суммы'}
          </p>
          <table className="backup-table">
            <thead>
              <tr>
                <th>Данные</th>
                <th>Сейчас</th>
                <th>В копии</th>
              </tr>
            </thead>
            <tbody>
              {rows
                .filter((r) => r[2] !== undefined)
                .map(([name, n, m]) => (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>{n}</td>
                    <td>{m}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          <label className="backup-select">
            Способ восстановления
            <select
              value={replace ? 'replace' : 'merge'}
              onChange={(e) => {
                mode(e.target.value === 'replace')
                warn('')
              }}
            >
              <option value="merge">Объединить данные</option>
              <option value="replace">
                {backup.scope === 'full' ? 'Полностью восстановить' : 'Заменить выбранный раздел'}
              </option>
            </select>
          </label>
          {!replace && (
            <>
              <p>Совпадения проверяются по идентификаторам. Новые записи добавятся один раз.</p>
              {!!result?.conflicts.length && (
                <details className="backup-details">
                  <summary>
                    <ChevronDown size={16} />
                    Различия · {result.conflicts.length}
                  </summary>
                  {result.conflicts.map((item, i) => (
                    <p key={i}>{item}</p>
                  ))}
                </details>
              )}
              {(!!result?.conflicts.length || problem || prefer) && (
                <label className="backup-select">
                  При расхождениях
                  <select
                    value={prefer ? 'file' : 'local'}
                    onChange={(e) => choose(e.target.value === 'file')}
                  >
                    <option value="local">Сохранить текущие версии</option>
                    <option value="file">Выбрать версии из копии</option>
                  </select>
                </label>
              )}
            </>
          )}
          {replace && (
            <p className="orange">Записи выбранного раздела, отсутствующие в копии, будут удалены.</p>
          )}
          {result && (
            <p>
              После восстановления — занятий {result.state.data.sessions.length}, личных вопросов{' '}
              {result.state.library.questions.length}. Перед записью сохраним текущее состояние.
            </p>
          )}
        </>
      )}
      {(issue || problem) && (
        <p role="alert" className="red">
          {issue || problem}
        </p>
      )}
      <div className="wrap backup-confirm">
        <button className="secondary" disabled={busy} onClick={ask ? () => confirm(false) : close}>
          {ask ? 'Назад' : 'Отмена'}
        </button>
        <button className="primary" disabled={!result || busy} onClick={restore}>
          {busy ? 'Восстановление…' : ask ? 'Подтвердить замену' : replace ? 'Продолжить' : 'Объединить'}
        </button>
      </div>
    </Modal>
  )
}
export function Backups() {
  const { data } = useApp()
  const input = useRef<HTMLInputElement>(null)
  const [scope, select] = useState<Scope>('full')
  const [busy, wait] = useState(false),
    [issue, warn] = useState(''),
    [notice, notify] = useState('')
  const [backup, preview] = useState<Backup>()
  const [items, show] = useState<Awaited<ReturnType<typeof copies>>>([])
  const info = useDevice()
  useEffect(() => {
    let alive = true
    const refresh = () =>
      void copies()
        .then((list) => {
          if (alive) show(list)
        })
        .catch((e) => warn(message(e)))
    refresh()
    window.addEventListener('sf-backups', refresh)
    return () => {
      alive = false
      window.removeEventListener('sf-backups', refresh)
    }
  }, [])
  if (unavailable) return null
  const date = Math.max(info?.last || 0, info?.folderTime || 0)
  const undo = items.find((c) => c.reason === 'Перед восстановлением')
  const count = data.sessions.filter((s) => s.end && s.end > date).length
  async function run(fn: () => Promise<void>, note = '') {
    wait(true)
    warn('')
    notify('')
    try {
      await fn()
      notify(note)
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) warn(message(e))
    } finally {
      wait(false)
    }
  }
  function open(text: string) {
    return run(async () => preview(await decode(text, original)))
  }
  return (
    <section className="panel pad stack backups">
      <div className="between wrap">
        <h3 className="row">
          <ShieldCheck size={21} className="purple" />
          Мои данные
        </h3>
        <span className="small">{bytes(size(JSON.stringify(state(data))))} данных</span>
      </div>
      <div className="backup-status">
        <div>
          <p>Последнее создание полного файла</p>
          <strong>{date ? stamp(date) : 'Ещё нет копии'}</strong>
        </div>
        <div>
          <p>{date ? 'Завершено с тех пор' : 'Завершено занятий'}</p>
          <strong>{count}</strong>
        </div>
      </div>
      <div className="wrap backup-actions">
        <select aria-label="Состав копии" value={scope} onChange={(e) => select(e.target.value as Scope)}>
          {Object.entries(titles).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <button
          className="primary"
          disabled={busy}
          onClick={() => run(() => download(data, scope), 'Скачивание запущено. Проверьте файл в загрузках.')}
        >
          <Download size={17} />
          Скачать копию
        </button>
        <button className="secondary" disabled={busy} onClick={() => input.current?.click()}>
          <ArchiveRestore size={17} />
          Восстановить из файла
        </button>
        <input
          hidden
          ref={input}
          type="file"
          accept=".sfbackup,.json"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file)
              void run(async () => {
                preview(await decode(await file.text(), original))
              })
          }}
        />
      </div>
      <p>
        {scope === 'full'
          ? 'В .sfbackup попадут история и черновики занятий, настройки, планы, личные материалы и корзина.'
          : scope === 'progress'
            ? 'История, черновики, планы, избранное и настройки. Личные вопросы нужно перенести отдельно.'
            : 'Предметы, темы, вопросы, подборки и корзина без прогресса.'}{' '}
        Файл не зашифрован. Храните его у себя.
      </p>
      {issue && (
        <p className="red" role="alert">
          {issue}
        </p>
      )}
      {notice && (
        <p className="green" role="status">
          {notice}
        </p>
      )}
      {undo && (
        <button className="link" disabled={busy} onClick={() => open(undo.text)}>
          <Undo2 size={16} />
          Отменить последнее восстановление
        </button>
      )}
      <details className="backup-details">
        <summary>
          <HardDrive size={17} />
          Локальные копии · {items.length} из 3<ChevronDown size={16} />
        </summary>
        <p>
          До трёх последних снимков в этом браузере, всего {bytes(items.reduce((sum, c) => sum + c.bytes, 0))}
          . При изменениях сохраняем копию раз в сутки, а также перед импортом, удалением материалов, сбросом
          и восстановлением. Очистка данных браузера удалит и эти копии.
        </p>
        {items.map((c) => (
          <div className="between wrap" key={c.date}>
            <div>
              <b>{c.reason}</b>
              <p>
                {stamp(c.date)} · {bytes(c.bytes)}
              </p>
            </div>
            <button className="link" disabled={busy} onClick={() => open(c.text)}>
              Открыть копию
            </button>
          </div>
        ))}
      </details>
      <label className="between wrap">
        Напомнить о копии
        <select
          className="backup-period"
          aria-label="Напомнить о копии"
          value={info?.period ?? 7}
          disabled={!info || busy}
          onChange={(e) => run(() => update({ period: Number(e.target.value), later: 0 }))}
        >
          <option value="1">Каждый день</option>
          <option value="7">Раз в неделю</option>
          <option value="30">Раз в месяц</option>
          <option value="0">Никогда</option>
        </select>
      </label>
      {picker ? (
        <details className="backup-details">
          <summary>
            <FolderOpen size={17} />
            Автосохранение в папку
            <ChevronDown size={16} />
          </summary>
          <p>
            При подключении запишем полную копию. Дальше — раз в сутки при изменениях, пока сайт открыт и
            разрешена запись. Старые файлы в папке остаются у вас.
          </p>
          {info?.folder && (
            <p>
              {info.folder.name} · {stamp(info.folderTime)}
            </p>
          )}
          <div className="wrap">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => run(() => connect(data, info?.folder), 'Файл сохранён в папке.')}
            >
              {info?.folder ? 'Записать сейчас' : 'Выбрать папку'}
            </button>
            {info?.folder && (
              <button
                className="link"
                disabled={busy}
                onClick={() =>
                  run(() =>
                    update({
                      folder: undefined,
                      issue: '',
                      last: date,
                      folderTime: 0,
                      folderSignature: undefined,
                    }),
                  )
                }
              >
                Отключить папку
              </button>
            )}
          </div>
        </details>
      ) : (
        <p>Автозапись в папку в этом браузере недоступна. Можно скачивать копии вручную.</p>
      )}
      {info?.issue && <p className="orange">{info.issue}</p>}
      {backup && (
        <Preview
          backup={backup}
          undo={backup.created === undo?.date}
          close={() => preview(undefined)}
          success={() => {
            preview(undefined)
            notify('Данные восстановлены.')
          }}
        />
      )}
    </section>
  )
}
