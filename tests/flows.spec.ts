import { test, expect, type Page } from '@playwright/test'
import { empty, choices, type Session, type Mode } from '../src/model'
import { bankSchema } from '../src/data/schema'
import java from '../src/data/subjects/oop-java/questions.json' with { type: 'json' }
import tests from '../src/data/subjects/economics/questions.json' with { type: 'json' }
const bank = [...bankSchema.parse(java).questions, ...bankSchema.parse(tests).questions]
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const click = async (p: Page, name: string) => btn(p, name).click()
const storage = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('studyflow:university:v1')!))
async function seed(p: Page, ids: string[], mode: Mode = 'practice') {
  const now = Date.now()
  const s: Session = {
    id: 'test',
    subject: ids.every((id) => id.startsWith('oop'))
      ? 'oop-java'
      : ids.every((id) => id.startsWith('econ'))
        ? 'economics'
        : 'mixed',
    source: 'Избранное',
    mode,
    ids,
    start: now,
    updated: now,
    elapsed: 0,
    pos: 0,
    answers: {},
    order: Object.fromEntries(
      ids.map((id) => [
        id,
        choices(bank.find((q) => q.id === id)!)
          .map((_, i) => i)
          .reverse(),
      ]),
    ),
    exam: mode === 'exam' ? { minutes: 3, count: ids.length, pass: 60, good: 75, excellent: 90 } : undefined,
    deadline: mode === 'exam' ? now + 180000 : undefined,
  }
  await p.evaluate((state) => localStorage.setItem('studyflow:university:v1', JSON.stringify(state)), {
    ...empty(),
    sessions: [s],
  })
  await p.reload()
  await click(p, 'Продолжить')
  await expect(p.locator('.run')).toBeVisible()
}
const fit = async (p: Page) => {
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}
const capture = async (p: Page, name: string) =>
  p.screenshot({ path: 'screenshots/' + name + '.png', fullPage: true, animations: 'disabled' })
const errors: string[] = []
test.beforeEach(async ({ page: p }) => {
  errors.length = 0
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  await expect(p.locator('.hero')).toBeVisible()
})
test.afterEach(() => expect(errors).toEqual([]))
test('Главная, настройка, восстановление, избранное и исправление ошибки', async ({ page: p }) => {
  await expect(p.locator('.metric').first()).toContainText('0')
  await click(p, 'Начать тренировку')
  await capture(p, 'config')
  await expect(btn(p, '50')).toBeEnabled()
  await p.getByRole('switch', { name: 'Случайный порядок' }).click()
  await p.getByLabel('Своё количество').fill('1')
  await click(p, 'Начать · 1')
  await click(p, 'В избранное')
  await p.getByText('снижение стоимости ОПФ', { exact: true }).click()
  await p.reload()
  await expect(p.locator('.chosen')).toContainText('снижение стоимости ОПФ')
  await click(p, 'Выйти')
  await click(p, 'Продолжить')
  await click(p, 'Проверить')
  await expect(p.locator('.feedback')).toContainText('Неправильно')
  await click(p, 'Завершить')
  await click(p, 'Подтвердить')
  await expect(p.locator('.outcome')).toContainText('0%')
  await click(p, 'Избранное')
  await p.getByLabel('Поиск вопросов').fill('амортизация')
  await expect(p.locator('details')).toHaveCount(1)
  await click(p, 'Удалить из избранного')
  await expect(p.locator('.empty')).toBeVisible()
  for (let n = 0; n < 2; n++) {
    await click(p, 'Работа над ошибками')
    await click(p, 'Начать тренировку (1)')
    await click(p, 'Начать · 1')
    await p.getByText('перенос стоимости ОПФ на стоимость готовой продукции', { exact: true }).click()
    await click(p, 'Проверить')
    await click(p, 'Завершить')
    await click(p, 'Подтвердить')
    await expect(p.locator('.outcome')).toContainText('100%')
  }
  await click(p, 'Работа над ошибками')
  await expect(p.locator('.empty')).toBeVisible()
  await click(p, 'Статистика')
  await expect(p.locator('.metric').nth(1)).toContainText('67%')
  await p.getByLabel('Период').selectOption('7')
  await capture(p, 'stats')
  await click(p, 'Настройки')
  await click(p, 'Сбросить всю статистику')
  await click(p, 'Отмена')
  await expect.poll(async () => (await storage(p)).events.length).toBe(3)
  await click(p, 'Сбросить всю статистику')
  await click(p, 'Подтвердить сброс')
  await expect.poll(async () => (await storage(p)).events.length).toBe(0)
})
test('Экзамен без утечек, флаг, навигация, сдача и самооценка', async ({ page: p }) => {
  await seed(p, ['oop-4-3', 'oop-2-exam'], 'exam')
  await p.keyboard.press('1')
  await click(p, 'Отметить для возвращения')
  await click(p, 'Далее')
  await p
    .getByRole('textbox')
    .fill(
      'super вызывает конструктор родителя. Метод родителя вызывается через super. Тип ссылки и объект могут различаться.',
    )
  await p.reload()
  await expect(p.locator('.numbers i')).toHaveCount(1)
  await expect(p.locator('.feedback,.solution,.correct')).toHaveCount(0)
  await expect(p.locator('.run textarea')).toHaveValue(/родителя/)
  await btn(p, 'Сдать экзамен').last().click()
  await click(p, 'Подтвердить')
  await expect(p.locator('.feedback')).toContainText('10 из 10')
  await p.reload()
  await click(p, 'Ответил частично')
  await expect(p.locator('.outcome')).toContainText('6 из 11')
  await capture(p, 'result')
  await click(p, 'Повторить тренировку')
  await expect(p.locator('.feedback')).toHaveCount(0)
})
test('Отсчёт экзамена продолжается после перезагрузки и завершает его', async ({ page: p }) => {
  await click(p, 'Начать тренировку')
  await p.getByLabel('Режим').selectOption('exam')
  await p.getByLabel('Своё количество').fill('2')
  await p.getByLabel('Время в минутах').fill('1')
  await click(p, 'Начать · 2')
  await expect(p.locator('.run')).toBeVisible()
  await p.keyboard.press('1')
  await p.reload()
  const d = await storage(p)
  expect(d.sessions[0].deadline - d.sessions[0].start).toBe(60000)
  await p.clock.install()
  await p.clock.fastForward(61000)
  await expect(p.locator('.outcome')).toBeVisible()
  expect((await storage(p)).events).toHaveLength(1)
})
test('Карточки и клавиатура', async ({ page: p }) => {
  await seed(p, ['econ-1', 'econ-2'], 'cards')
  await p.keyboard.press('Enter')
  await p.keyboard.press('1')
  await expect(p.locator('.run')).toContainText('Вопрос 2 из 2')
  await p.locator('.flash').click()
  await click(p, '→ Легко')
  await expect(p.locator('.outcome')).toContainText('50%')
  expect((await storage(p)).events[0].rating).toBe(0)
})
test('Обучение, все типы, редактор Java, подсказки и повторная попытка', async ({ page: p }) => {
  await seed(
    p,
    [
      'econ-1',
      'oop-1-2',
      'oop-4-3',
      'oop-4-2',
      'oop-2-exam',
      'oop-1-3',
      'oop-2-2',
      'oop-6-1',
      'oop-4-1',
      'oop-8-4',
    ],
    'learn',
  )
  await click(p, 'Скрыть меню')
  await click(p, 'Показать меню')
  await click(p, 'Подсказка')
  await p.locator('.option').first().click()
  await click(p, 'Проверить')
  await click(p, 'Повторная попытка')
  await p.keyboard.press('3')
  await p.keyboard.press('Enter')
  await click(p, 'Далее')
  await p.keyboard.press('1')
  await p.keyboard.press('2')
  await p.keyboard.press('4')
  await click(p, 'Проверить')
  await click(p, 'Далее')
  await p.keyboard.press('1')
  await click(p, 'Проверить')
  await click(p, 'Далее')
  await p.getByRole('textbox').fill('java.lang')
  await p.keyboard.press('ArrowLeft')
  await click(p, 'Проверить')
  await click(p, 'Далее')
  await p.getByRole('textbox').fill('super обращается к реализации родителя.')
  await click(p, 'Проверить')
  await click(p, 'Ответил правильно')
  await click(p, 'Далее')
  await p.getByRole('textbox').fill('ABCD')
  await click(p, 'Проверить')
  await click(p, 'Далее')
  await p.getByLabel('Пропуск 1').fill('super')
  await p.getByLabel('Пропуск 2').fill('super')
  await click(p, 'Проверить')
  await click(p, 'Далее')
  for (let i = 0; i < 4; i++) await p.locator('.match select').nth(i).selectOption(String(i))
  await click(p, 'Проверить')
  await click(p, 'Далее')
  for (let i = 0; i < 4; i++) for (let j = 4; j > i; j--) await btn(p, 'Выше').nth(j).click()
  await click(p, 'Проверить')
  await click(p, 'Далее')
  await click(p, 'На весь экран')
  await p.locator('.cm-content').click()
  await p.keyboard.press('Control+a')
  await p.keyboard.insertText(
    'static String backwards(String a){return new StringBuffer(a).reverse().toString();}',
  )
  await click(p, 'Свернуть')
  await p.reload()
  await expect(p.locator('.cm-content')).toContainText('reverse()')
  await capture(p, 'editor')
  await click(p, 'Проверить')
  await expect(p.locator('.feedback')).toContainText('10 из 10')
  await click(p, 'Ответил правильно')
  await click(p, 'Завершить')
  await click(p, 'Подтвердить')
  await expect(p.locator('.outcome')).toContainText('100%')
})
test('Адаптация основных страниц на шести ширинах', async ({ page: p }) => {
  for (const width of [360, 390, 430, 768, 1366, 1920]) {
    await p.setViewportSize({ width, height: 840 })
    await p.goto('/#home')
    await expect(p.locator('.hero')).toBeVisible()
    await fit(p)
    await capture(p, 'home' + width)
    for (const [path, locator] of [
      ['subjects', '.subject-main'],
      ['subject/oop-java', '.mode-grid'],
      ['bank/oop-java', '.search'],
      ['favorites', '.empty'],
      ['errors', '.empty'],
      ['settings', '.switch'],
      ['stats', '.metric'],
    ]) {
      await p.goto('/#' + path)
      await expect(p.locator(locator).first()).toBeVisible()
      await fit(p)
    }
  }
  await p.goto('/#home')
  await seed(p, ['econ-1', 'oop-8-4', 'oop-6-1', 'oop-4-1', 'oop-2-3', 'oop-2-2', 'econ-3', 'econ-244'])
  for (const width of [360, 390, 430, 768, 1366, 1920]) {
    await p.setViewportSize({ width, height: 820 })
    if (width < 1000) await click(p, 'Вопросы')
    await p.locator('.numbers button').first().click()
    await capture(p, 'run' + width)
    await fit(p)
    for (let i = 1; i < 8; i++) {
      if (width < 1000) await click(p, 'Вопросы')
      await p.locator('.numbers button').nth(i).click()
      if (i === 1) {
        await expect(p.locator('.cm-content')).toBeVisible()
        if (width === 360) await capture(p, 'java360')
      }
      await fit(p)
    }
  }
})
test('Навигация, выбор тем, автопереход, пропуск, сброс предмета', async ({ page: p }) => {
  await click(p, 'Свернуть меню')
  await click(p, 'Развернуть меню')
  await click(p, 'Настройки')
  await p.getByLabel('Шрифт редактора Java').selectOption('18')
  await p.getByRole('switch', { name: 'Анимации' }).click()
  await p.getByRole('switch', { name: /Автоматически/ }).click()
  await click(p, 'Предметы')
  await p.locator('.subject-main').first().click()
  await click(p, 'Банк вопросов')
  await p.getByLabel('Тема', { exact: true }).selectOption('econ-production')
  await expect(p.locator('details')).toHaveCount(7)
  await p.locator('summary').first().click()
  await expect(p.locator('.solution').first()).toBeVisible()
  await click(p, 'Назад')
  await p.locator('.history').first().click()
  await p.locator('summary').nth(1).click()
  await click(p, 'Один вариант')
  await p.getByRole('switch', { name: 'Только нерешённые' }).click()
  await p.getByRole('switch', { name: /Сначала слабые/ }).click()
  await p.getByLabel('Своё количество').fill('2')
  await click(p, 'Начать · 2')
  await p.locator('.option').first().click()
  await click(p, 'Проверить')
  await expect(p.locator('.run')).toContainText('Вопрос 2 из 2')
  await click(p, 'Назад')
  await click(p, 'Далее')
  await click(p, 'Пропустить')
  await click(p, 'Вернуться')
  await click(p, 'Завершить занятие')
  await click(p, 'Подтвердить')
  await p.locator('.outcome').waitFor()
  await p.locator('summary').last().click()
  await expect(p.locator('.solution').last()).toBeVisible()
  await click(p, 'К предмету')
  await click(p, 'Настройки')
  await btn(p, 'Сбросить').first().click()
  await click(p, 'Подтвердить сброс')
  await expect.poll(async () => (await storage(p)).events.length).toBe(0)
  expect((await storage(p)).settings.editor).toBe(18)
})
test('Мобильная навигация, крупный шрифт, Java и восстановление шаблона', async ({ page: p }) => {
  await p.setViewportSize({ width: 360, height: 760 })
  await click(p, 'Открыть меню')
  await click(p, 'Настройки')
  await p.getByLabel('Размер текста').selectOption('22')
  await fit(p)
  await p.locator('.mobile-head .brand').click()
  await fit(p)
  await click(p, 'Начать тренировку')
  await p.getByLabel('Предмет', { exact: true }).selectOption('oop-java')
  await p.locator('summary').first().click()
  await click(p, 'Пакеты Java')
  await p.locator('summary').nth(1).click()
  await click(p, 'Написание кода')
  await p.getByLabel('Своё количество').fill('1')
  await click(p, 'Начать · 1')
  await p.locator('.cm-content').click()
  await p.keyboard.insertText('class Test { int x; }')
  await click(p, 'Вернуть шаблон')
  await p.locator('dialog .primary').click()
  await expect(p.locator('.cm-content')).not.toContainText('Test')
  await fit(p)
  await p.locator('.cm-content').click()
  await p.keyboard.insertText('class Test {}')
  await click(p, 'Проверить')
  await click(p, 'Ответил неправильно')
  await fit(p)
  await click(p, 'Завершить')
  await click(p, 'Подтвердить')
  await expect(p.locator('.outcome')).toBeVisible()
  await fit(p)
})
test('Поиск по номеру, разрыв нумерации, фильтр исходных вопросов и упражнений', async ({ page: p }) => {
  await p.goto('/#bank/economics')
  await p.getByLabel('Страница банка').first().selectOption('11')
  await expect(p.locator('details')).toHaveCount(13)
  await p.getByLabel('Поиск вопросов').fill('№ 148')
  await expect(p.locator('.empty')).toBeVisible()
  await p.getByLabel('Поиск вопросов').fill('161')
  await expect(p.locator('details')).toHaveCount(1)
  await expect(p.locator('main')).toContainText('Профессия')
  await p.goto('/#bank/oop-java')
  await p.getByLabel('Материалы', { exact: true }).selectOption('topic')
  await expect(p.locator('details')).toHaveCount(8)
  await p.locator('summary').first().click()
  await capture(p, 'oop-exam')
  await p.goto('/#subject/oop-java')
  await p.locator('.mode-grid button').nth(2).click()
  await p.getByLabel('Материалы', { exact: true }).selectOption('topic')
  await click(p, 'Начать · 8')
  await expect(p.locator('.run')).toContainText('Зачётный вопрос')
  expect((await storage(p)).sessions[0].ids.every((id: string) => id.endsWith('-exam'))).toBe(true)
})
test('Редактор доступен только при разработке', async ({ page: p }) => {
  if (process.env.DEV_UI) {
    await click(p, 'Редактор вопросов')
    await click(p, 'Добавить пример')
    await expect(p.locator('main')).toContainText('Вопросов 234')
    await p.getByLabel('Банк JSON').fill('[]')
    await expect(btn(p, 'Скачать JSON')).toBeDisabled()
  } else {
    await expect(btn(p, 'Редактор вопросов')).toHaveCount(0)
    await p.goto('/#editor')
    await expect(p.locator('.hero')).toBeVisible()
  }
})
test('План на два предмета, тема и календарь на телефоне', async ({ page: p }) => {
  await click(p, 'Тема оформления')
  await click(p, 'Светлая')
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'light')
  await capture(p, 'light')
  await click(p, 'Открыть календарь')
  await click(p, 'Создать план')
  await p.getByLabel('Темп подготовки').selectOption('topics')
  await p.getByLabel('Темы в день', { exact: true }).fill('2')
  await p.getByLabel('Пн · минут').fill('65')
  await click(p, 'Посмотреть план')
  await click(p, 'Назад')
  await expect(p.getByLabel('Темы в день', { exact: true })).toHaveValue('2')
  await expect(p.getByLabel('Пн · минут')).toHaveValue('65')
  await click(p, 'Посмотреть план')
  await click(p, 'Сохранить план')
  await click(p, 'Создать план')
  await expect(p.getByLabel('Предмет', { exact: true })).toHaveValue('oop-java')
  await click(p, 'Посмотреть план')
  await click(p, 'Сохранить план')
  await p.reload()
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(p.locator('.forecast')).toHaveCount(2)
  await capture(p, 'plans')
  await p.setViewportSize({ width: 360, height: 780 })
  await fit(p)
  await capture(p, 'plan360')
  await click(p, 'Добавить событие')
  await fit(p)
  await expect(p.locator('dialog')).toBeVisible()
  expect(await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await click(p, 'Закрыть')
  await p.goto('/#home')
  await fit(p)
  await capture(p, 'light360')
  await click(p, 'Начать занятие')
  await expect(p.locator('.run')).toBeVisible()
  expect((await storage(p)).agenda.plans.length).toBe(2)
})
test('Другой формат Java, черновик, ответ на листке и устно', async ({ page: p }) => {
  await seed(p, ['oop-8-4', 'oop-2-exam'])
  const editor = p.locator('.cm-content')
  await editor.click()
  await p.keyboard.press('Control+a')
  await p.keyboard.insertText('class Test {}')
  await click(p, 'Другой формат · без написания кода')
  await p.locator('.option').first().click()
  await p.reload()
  await click(p, 'Другой формат · написать код')
  await expect(editor).toContainText('class Test {}')
  await click(p, 'Решил на бумаге')
  await click(p, 'Проверить')
  await expect(p.locator('.feedback')).toContainText('Решение на бумаге')
  await click(p, 'Ответил правильно')
  await click(p, 'Далее')
  await click(p, 'Ответил устно')
  await click(p, 'Проверить')
  await expect(p.locator('.feedback')).toContainText('Устный ответ')
  await click(p, 'Ответил правильно')
  expect((await storage(p)).events.length).toBe(2)
})
test('Задания Java без кода с автоматической проверкой', async ({ page: p }) => {
  await click(p, 'Начать тренировку')
  await p.getByLabel('Предмет', { exact: true }).selectOption('oop-java')
  await p.getByRole('switch', { name: 'Java без ручного написания кода' }).click()
  await p.locator('summary').nth(1).click()
  await click(p, 'Поиск ошибок и выбор кода')
  await p.getByLabel('Своё количество').fill('1')
  await click(p, 'Начать · 1')
  await p.locator('.option').first().click()
  await click(p, 'Проверить')
  await expect(p.locator('.feedback')).toContainText('баллов')
  expect((await storage(p)).events.length).toBe(1)
})
test('Ручные даты, перенос только с согласия, удаление и системная тема', async ({ page: p }) => {
  await p.emulateMedia({ colorScheme: 'light' })
  await click(p, 'Тема оформления')
  await click(p, 'Системная')
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'light')
  await p.emulateMedia({ colorScheme: 'dark' })
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark')
  await click(p, 'Открыть календарь')
  await click(p, 'Создать план')
  await p.getByLabel('Предмет', { exact: true }).selectOption('oop-java')
  await p.getByLabel('Темп подготовки').selectOption('manual')
  await click(p, 'Снять выбор')
  await p.locator('.plan-options input').first().check()
  await p.locator('.plan-options select').first().selectOption({ index: 1 })
  await click(p, 'Посмотреть план')
  await click(p, 'Сохранить план')
  await p.evaluate(() => {
    const key = 'studyflow:university:v1'
    const state = JSON.parse(localStorage.getItem(key)!)
    state.agenda.plans[0].start = '2024-01-01'
    state.agenda.slots[0].date = '2024-01-01'
    localStorage.setItem(key, JSON.stringify(state))
  })
  await p.reload()
  await click(p, 'Предложить перенос')
  await click(p, 'Отмена')
  expect((await storage(p)).agenda.slots[0].date).toBe('2024-01-01')
  await click(p, 'Предложить перенос')
  await click(p, 'Сохранить план')
  expect((await storage(p)).agenda.slots[0].date).not.toBe('2024-01-01')
  await click(p, 'Удалить план')
  await click(p, 'Удалить')
  await expect(p.locator('.forecast')).toHaveCount(0)
})
test('Лабораторные 9–11 сохраняют черновики трёх форматов', async ({ page: p }) => {
  await seed(p, ['lab-9-1', 'lab-10-5', 'lab-11-2'])
  const editor = p.locator('.cm-content')
  await editor.click()
  await p.keyboard.press('Control+a')
  await p.keyboard.insertText('String edges(String s) { return s.trim(); }')
  await click(p, 'Выбрать код')
  await p.locator('.option').first().click()
  await click(p, 'Найти ошибку')
  await expect(p.locator('.chosen')).toHaveCount(0)
  await p.reload()
  await expect(p.locator('.run')).toContainText('Что нарушено')
  await click(p, 'Выбрать код')
  await expect(p.locator('.chosen')).toHaveCount(1)
  await click(p, 'Написать код')
  await expect(editor).toContainText('return s.trim()')
  await click(p, 'Найти ошибку')
  await p.locator('.option').filter({ hasText: 'Исчезнут и внутренние пробелы' }).click()
  await click(p, 'Проверить')
  await expect(p.locator('.feedback')).toContainText('Правильно')
  await click(p, 'Далее')
  await expect(p.locator('.run')).toContainText('ЛР 10')
})
