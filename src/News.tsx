import { useState } from 'react'
import { Modal } from './ui'
import { key } from './storage'
const version = 'studyflow:news:2.5'
export function News({ manual = false }: { manual?: boolean }) {
  const [visible, set] = useState(() => {
    if (manual) return false
    try {
      if (!localStorage.getItem(key)) localStorage.setItem(version, '1')
      return !localStorage.getItem(version)
    } catch {
      return false
    }
  })
  function close() {
    set(false)
    try {
      localStorage.setItem(version, '1')
    } catch {
      /* Storage may be disabled */
    }
  }
  return (
    <>
      {manual && (
        <button className="secondary" onClick={() => set(true)}>
          История обновлений
        </button>
      )}
      {visible && (
        <Modal title="Что нового в StudyFlow 2.5" close={close}>
          <strong>С телефона стало удобнее</strong>
          <p>
            Разделы теперь под рукой внизу экрана. Листайте вопросы свайпом и вводите символы Java с панели
            редактора.
          </p>
          <strong>Своя главная</strong>
          <p>В разделе «Предметы» можно закрепить, переместить или скрыть карточки. Прогресс сохранится.</p>
          <strong>Ещё один вариант</strong>
          <p>Запускайте занятие с прежними настройками и сравнивайте код с образцом после проверки.</p>
          <details>
            <summary>Предыдущие версии</summary>
            <p>2.4 · Адаптивная тренировка, интенсив и билеты</p>
            <p>2.3 · Резервные копии</p>
            <p>2.2 · Импорт и обмен подборками</p>
            <p>2.1 · Личные материалы</p>
          </details>
          <button className="primary" onClick={close}>
            Понятно
          </button>
        </Modal>
      )}
    </>
  )
}
export function Report({ question }: { question?: string }) {
  const [open, set] = useState(false)
  const url =
    'https://github.com/wyati/StudyFlow/issues/new?' +
    new URLSearchParams({
      title: 'Ошибка в StudyFlow 2.5',
      body:
        'Версия 2.5.0' +
        (question ? ' · ' + question : '') +
        '\nУстройство и браузер — \nКак повторить — \nЧто произошло — ',
    })
  return (
    <>
      <button className="link" onClick={() => set(true)}>
        Сообщить об ошибке
      </button>
      {open && (
        <Modal title="Сообщить об ошибке" close={() => set(false)}>
          <p>
            Откроется черновик на GitHub. Для публикации нужен аккаунт. Сообщение будет видно всем. Не
            добавляйте личные данные и резервные копии.
          </p>
          <a className="primary" href={url} target="_blank" rel="noreferrer">
            Открыть черновик
          </a>
        </Modal>
      )}
    </>
  )
}
