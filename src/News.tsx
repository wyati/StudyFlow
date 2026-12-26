import { useState } from 'react'
import { Modal } from './ui'
import { key } from './storage'
const version = 'studyflow:news:2.7:3'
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
        <Modal title="Что нового в StudyFlow 2.7" close={close}>
          <strong>Теперь в StudyFlow можно изучать предмет</strong>
          <p>
            Раньше в StudyFlow вы отвечали на вопросы и проверяли свои знания. Теперь можно открыть
            незнакомую тему, прочитать объяснение и шаг за шагом разобрать примеры. Когда будете готовы,
            переходите к заданиям.
          </p>
          <p>На главной выберите ООП или веб-дизайн и нажмите «Все уроки».</p>
          <strong>Практика с подсказками</strong>
          <p>
            В каждом уроке четыре задания с разбором ответов. На телефоне их можно пройти без клавиатуры.
            Прогресс сохраняется, чтобы вы могли продолжить с того же места.
          </p>
          <strong>Шпаргалки для повторения</strong>
          <p>
            Перед зачётом или тестом освежите в памяти главное по каждой теме. Важные фрагменты уроков
            можно выделить и сохранить в избранное.
          </p>
          <details>
            <summary>Предыдущие версии</summary>
            <strong>2.6 · Курс ООП на Java</strong>
            <p>
              Откройте любой из 14 уроков, сравните примеры по шагам и попробуйте решить задания. На телефоне
              ответ можно выбрать касанием.
            </p>
            <strong>Повторение перед зачётом</strong>
            <p>
              Сохраняйте фрагменты в избранное, возвращайтесь к теории из разбора ошибок и повторяйте восемь
              вопросов по шпаргалке.
            </p>
            <strong>Свои лекции</strong>
            <p>
              В «Моих материалах» создайте лекцию или загрузите Markdown и TXT. Привяжите вопросы для
              практики.
            </p>

            <strong>2.5 · С телефона стало удобнее</strong>
            <p>
              Разделы теперь под рукой внизу экрана. Листайте вопросы свайпом и вводите символы Java с панели
              редактора.
            </p>
            <strong>Своя главная</strong>
            <p>В разделе «Предметы» можно закрепить, переместить или скрыть карточки. Прогресс сохранится.</p>
            <strong>Ещё один вариант</strong>
            <p>Запускайте занятие с прежними настройками и сравнивайте код с образцом после проверки.</p>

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
    'https://t.me/wixsyw?text=' +
    encodeURIComponent(
      'Ошибка в StudyFlow' +
        (question ? '\nВопрос — ' + question : '') +
        '\nУстройство и браузер — \nКак повторить — \nЧто произошло — ',
    )
  return (
    <>
      <button className="link" onClick={() => set(true)}>
        Сообщить об ошибке
      </button>
      {open && (
        <Modal title="Сообщить об ошибке" close={() => set(false)}>
          <p>
            Откроется личный чат с @wixsyw в Telegram. Опишите, что произошло и как повторить ошибку. Если
            удобно, приложите скриншот.
          </p>
          <a className="primary" href={url} target="_blank" rel="noreferrer">
            Написать в Telegram
          </a>
        </Modal>
      )}
    </>
  )
}
