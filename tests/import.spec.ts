import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const click = (p: Page, name: string) => button(p, name).click()
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true })
const fit = async (p: Page) =>
  expect(
    await p.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        Array.from(document.querySelectorAll('dialog')).every((d) => d.scrollWidth <= d.clientWidth),
    ),
  ).toBe(true)
const errors: string[] = []
test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/#materials')
  await click(page, 'Импорт')
})
test.afterEach(() => expect(errors).toEqual([]))
async function download(p: Page, label: string) {
  const event = p.waitForEvent('download')
  await click(p, label)
  const file = await event
  return {
    name: file.suggestedFilename(),
    mimeType: 'application/octet-stream',
    buffer: readFileSync(await file.path()),
  }
}
test('Все шесть шаблонов скачиваются и проходят проверку', async ({ page: p }) => {
  for (const ext of ['DOCX', 'XLSX', 'TXT']) {
    for (const size of ['Минимальный', 'Полный']) {
      const file = await download(p, size + ' ' + ext)
      await p.locator('input[type=file]').setInputFiles(file)
      await expect(button(p, 'Новые · ' + (size === 'Полный' ? 3 : 2))).toBeVisible()
      await expect(button(p, 'Ошибки · 0')).toBeVisible()
      if (size === 'Полный') await expect(p.getByText('Ответ — 2, 7', { exact: true })).toBeVisible()
      await click(p, 'Назад')
    }
  }
  await p
    .locator('input[type=file]')
    .setInputFiles({ name: 'invalid.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('bad') })
  await expect(p.getByRole('alert')).toContainText('прочитать')
  await click(p, 'Закрыть')
  await expect(p.locator('.mine-card')).toHaveCount(0)
})
test('Исправление строки, пропуск дубля, сохранение без лишних полей на узком экране', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 360, height: 740 })
  await fit(p)
  await field(p, 'Текст вопросов').fill(
    'Сколько дней в неделе?\nОтвет: 7\n\nСколько дней в неделе?\nОтвет: 7\n\nСколько минут в часе?',
  )
  await click(p, 'Проверить текст')
  await expect(button(p, 'Повторы · 1')).toBeVisible()
  await fit(p)
  await click(p, 'Ошибки · 1')
  await click(p, 'Изменить')
  await field(p, 'Ответ').fill('60')
  await click(p, 'Применить изменения')
  await expect(button(p, 'Новые · 2')).toBeVisible()
  await click(p, 'Импортировать')
  await expect(p.locator('.mine-card')).toHaveCount(2)
  await p.reload()
  await expect(p.locator('.mine-card')).toHaveCount(2)
  await expect(p.locator('.mine-card').first()).toContainText('Без темы')
  await fit(p)
})
test('Обмен выборочными вопросами с новым профилем, проверка повтора и экзамен', async ({
  page: p,
  browser,
}) => {
  const file = await download(p, 'Полный DOCX')
  await p.locator('input[type=file]').setInputFiles(file)
  await field(p, 'Создать подборку').fill('Семинар')
  await click(p, 'Импортировать')
  await click(p, 'Скачать подборку')
  await field(p, 'Вся тема Геометрия').uncheck()
  await p.locator('.export-topic summary').first().click()
  await p.locator('.export-topic label input').first().uncheck()
  const exported = await download(p, 'Скачать .studyflow')
  expect(exported.name).toBe('Семинар.studyflow')
  const data = JSON.parse(exported.buffer.toString())
  expect(data.items).toHaveLength(1)
  expect(data.items[0].question.answer).toEqual([0, 2])
  expect(exported.buffer.toString()).not.toMatch(/mine-|history|progress|sessions|revision|deleted/)
  const other = await browser.newPage({ viewport: { width: 375, height: 720 } })
  try {
    await other.goto('/#materials')
    await click(other, 'Импорт')
    await other.locator('input[type=file]').setInputFiles(exported)
    await expect(field(other, 'Название предмета')).toHaveValue('Математика')
    await fit(other)
    await click(other, 'Импортировать')
    await expect(other.locator('.collection-card')).toContainText('Семинар')
    await other.reload()
    await expect(other.locator('.mine-card')).toHaveCount(1)
    await click(other, 'Импорт')
    await other.locator('input[type=file]').setInputFiles(exported)
    await expect(button(other, 'Повторы · 1')).toBeVisible()
    await expect(button(other, 'Импортировать')).toBeDisabled()
    await field(other, 'Создать подборку').fill('Ещё раз')
    await click(other, 'Импортировать')
    await expect(other.locator('.collection-card')).toHaveCount(2)
    await button(other, 'Экзамен').first().click()
    await click(other, 'Начать · 1')
    await expect(other.locator('.run')).toContainText('Выберите простые числа')
  } finally {
    await other.close()
  }
})
