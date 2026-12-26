import { News, Report } from '../News'
import { useState } from 'react'
import { subjects } from '../data/catalog'
import { useApp } from '../context'
import { resetSubject } from '../session'
import { Header, Modal, Switch } from '../ui'
import { Backups } from './Backups'
import { checkpoint } from '../backup/device'
export function Settings() {
  const { data, set } = useApp(),
    prefs = data.settings
  const [saving, wait] = useState(false),
    [error, warn] = useState('')
  const [reset, ask] = useState<string | null>(null),
    [message, notify] = useState('')
  function update(key: keyof typeof prefs, v: number | boolean | string) {
    set((d) => ({ ...d, settings: { ...d.settings, [key]: v } }))
  }
  return (
    <div className="page">
      <Header title="Настройки">
        <span className="small">StudyFlow 2.7.0</span>
      </Header>
      <div className="wrap">
        <News manual />
        <Report />
      </div>
      <Backups />
      <section className="panel pad stack">
        <h3>Интерфейс</h3>
        <label className="between">
          Тема оформления
          <select className="max-w-40!" value={prefs.theme} onChange={(e) => update('theme', e.target.value)}>
            <option value="dark">Тёмная</option>
            <option value="light">Светлая</option>
            <option value="system">Системная</option>
          </select>
        </label>
        {(['font', 'editor'] as const).map((k) => (
          <label key={k} className="between">
            {k === 'font' ? 'Размер текста' : 'Шрифт редактора Java'}
            <select className="max-w-32!" value={prefs[k]} onChange={(e) => update(k, +e.target.value)}>
              {Array.from({ length: k === 'font' ? 9 : 13 }, (_, i) => i + (k === 'font' ? 14 : 12)).map(
                (n) => (
                  <option key={n} value={n}>
                    {n} пкс
                  </option>
                ),
              )}
            </select>
          </label>
        ))}
        <Switch text="Анимации" on={prefs.animations} change={(v) => update('animations', v)} />
      </section>
      <section className="panel pad stack">
        <h3>Занятия</h3>
        <Switch text="Свайпы в занятиях" on={prefs.swipes} change={(v) => update('swipes', v)} />
        <Switch
          text="Java без ручного написания кода"
          on={prefs.noCode}
          change={(v) => update('noCode', v)}
        />
        <p>
          Вместо редактора появятся задания на выбор решения и поиск ошибок. Формат можно изменить во время
          занятия.
        </p>
        <Switch
          text="Перемешивать вопросы в тренировке"
          on={prefs.shuffle}
          change={(v) => update('shuffle', v)}
        />
        <Switch text="Перемешивать варианты ответа" on={prefs.mix} change={(v) => update('mix', v)} />
        <Switch
          text="Автоматически переходить дальше после проверки"
          on={prefs.auto}
          change={(v) => update('auto', v)}
        />
      </section>
      <section className="panel pad stack">
        <h3>Данные на устройстве</h3>
        <p>Прогресс сохраняется только в этом браузере. Очистка данных сайта удалит историю.</p>
        {subjects.map((s) => (
          <div className="between" key={s.id}>
            {s.title}
            <button className="secondary shrink-0" onClick={() => ask(s.id)}>
              Сбросить
            </button>
          </div>
        ))}
        <button className="secondary red" onClick={() => ask('')}>
          Сбросить всю статистику
        </button>
        {message && <p role="status">{message}</p>}
      </section>
      {reset !== null && (
        <Modal
          title={
            reset
              ? 'Сбросить прогресс по предмету «' + subjects.find((s) => s.id === reset)!.title + '»?'
              : 'Сбросить всю статистику?'
          }
          close={() => {
            if (!saving) ask(null)
          }}
        >
          <p>
            Будут удалены результаты, ошибки, интервалы повторений и черновики занятий. Избранное и настройки
            сохранятся. Перед сбросом создадим локальную копию.
          </p>
          {error && (
            <p role="alert" className="red">
              {error}
            </p>
          )}
          <div className="wrap">
            <button disabled={saving} className="secondary" onClick={() => ask(null)}>
              Отмена
            </button>
            <button
              className="secondary red"
              disabled={saving}
              onClick={async () => {
                wait(true)
                warn('')
                try {
                  await checkpoint(data, 'Перед сбросом')
                } catch {
                  warn('Не удалось создать копию. Сброс отменён.')
                  return
                } finally {
                  wait(false)
                }
                set((d) => resetSubject(d, reset))
                ask(null)
                notify('Прогресс сброшен.')
              }}
            >
              Подтвердить сброс
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
