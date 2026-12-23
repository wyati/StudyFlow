import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const click = (p: Page, name: string) => button(p, name).click()
const store = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('studyflow:university:v1')!))
const upload = (p: Page, buffer: Buffer) =>
  p
    .locator('.backups input[type=file]')
    .setInputFiles({ name: 'test.sfbackup', mimeType: 'application/json', buffer })
async function save(p: Page) {
  const event = p.waitForEvent('download')
  await click(p, 'Скачать копию')
  const file = await event
  expect(file.suggestedFilename()).toMatch(/\.sfbackup$/)
  return readFileSync(await file.path())
}
async function prepare(p: Page) {
  await p.goto('/#materials')
  await click(p, 'Добавить вопрос')
  await p.getByLabel('Вопрос', { exact: true }).fill('Сколько дней в неделе?')
  await p.getByLabel('Ответ', { exact: true }).fill('7')
  await click(p, 'Сохранить')
  await click(p, 'Решить')
  await click(p, 'Начать · 1')
  await p.getByLabel('Короткий ответ').fill('7')
  await click(p, 'Проверить')
  await p.locator('.feedback').waitFor()
  await click(p, 'Настройки')
  await p.getByRole('combobox', { name: 'Тема оформления' }).selectOption('light')
}
test('Полная копия, сверка в новом профиле, повторное объединение, замена и откат', async ({
  page: p,
  browser,
}) => {
  await prepare(p)
  const file = await save(p)
  const other = await browser.newPage({ viewport: { width: 360, height: 740 } })
  try {
    await other.goto('/#settings')
    await upload(other, file)
    await expect(other.getByRole('dialog')).toContainText('Личные вопросы')
    expect(
      await other.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          Array.from(document.querySelectorAll('dialog')).every((d) => d.scrollWidth <= d.clientWidth),
      ),
    ).toBe(true)
    await click(other, 'Объединить')
    await expect(other.getByRole('status')).toContainText('восстановлены')
    await other.reload()
    expect((await store(other)).events).toEqual((await store(p)).events)
    expect((await store(other)).settings.theme).toBe('light')
    await upload(other, file)
    await click(other, 'Объединить')
    await expect(other.getByRole('status')).toContainText('восстановлены')
    expect((await store(other)).sessions.length).toBe(1)
    await other.goto('/#materials')
    await expect(other.locator('.mine-card')).toHaveCount(1)
    await other.goto('/#settings')
    await click(other, 'Сбросить всю статистику')
    await click(other, 'Подтвердить сброс')
    await expect.poll(async () => (await store(other)).sessions.length).toBe(0)
    await upload(other, file)
    await other.getByLabel('Способ восстановления').selectOption('replace')
    await click(other, 'Продолжить')
    expect((await store(other)).sessions.length).toBe(0)
    await click(other, 'Подтвердить замену')
    await expect.poll(async () => (await store(other)).sessions.length).toBe(1)
    await click(other, 'Отменить последнее восстановление')
    await click(other, 'Продолжить')
    await click(other, 'Подтвердить замену')
    await expect.poll(async () => (await store(other)).sessions.length).toBe(0)
    await other.reload()
    await expect(other.locator('.backups')).toContainText('3 из 3')
  } finally {
    await other.close()
  }
})
test('Защита от повреждения, частичная копия и откат при переполнении хранилища', async ({ page: p }) => {
  await prepare(p)
  const file = await save(p)
  const old = await store(p)
  await upload(p, Buffer.from(file.toString().replace('семь', 'восемь').replace('неделе', 'месяце')))
  await expect(p.getByRole('alert')).toContainText('Контрольная сумма')
  await p.getByLabel('Состав копии').selectOption('progress')
  expect(JSON.parse((await save(p)).toString()).library).toBeUndefined()
  await p.getByLabel('Состав копии').selectOption('materials')
  expect(JSON.parse((await save(p)).toString()).data).toBeUndefined()
  await p.goto('/#materials')
  await click(p, 'Изменить вопрос')
  await p.getByLabel('Вопрос', { exact: true }).fill('Изменённый вопрос')
  await click(p, 'Сохранить')
  await expect(p.locator('.mine-card')).toContainText('Изменённый вопрос')
  await p.goto('/#settings')
  await upload(p, file)
  await expect(p.getByRole('dialog')).toContainText('Различия')
  await p.getByLabel('Способ восстановления').selectOption('replace')
  await click(p, 'Продолжить')
  await p.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('quota', 'QuotaExceededError')
    }
  })
  await click(p, 'Подтвердить замену')
  await expect(p.getByRole('dialog').getByRole('alert')).toContainText('не удалось')
  await p.reload()
  expect((await store(p)).events).toEqual(old.events)
  await p.goto('/#materials')
  await expect(p.locator('.mine-card')).toContainText('Изменённый вопрос')
})
test('Запись полной копии в тестовую папку и повторная запись через сутки', async ({ page: p }) => {
  await p.addInitScript(() => {
    Object.defineProperty(window, 'showDirectoryPicker', {
      value: async () => navigator.storage.getDirectory(),
    })
  })
  await prepare(p)
  await p.getByText('Автосохранение в папку').click()
  await click(p, 'Выбрать папку')
  await expect(p.getByText('Файл сохранён в папке.')).toBeVisible()
  const files = () =>
    p.evaluate(async () => {
      const values = []
      const root = await navigator.storage.getDirectory()
      for await (const entry of (root as any).values())
        if (entry.name.endsWith('.sfbackup'))
          values.push(JSON.parse(await (await entry.getFile()).text()).data.settings.font)
      return values.sort()
    })
  expect(await files()).toEqual([16])
  await p.clock.setFixedTime(new Date(Date.now() + 2 * 86400000))
  await p.getByLabel('Размер текста').selectOption('17')
  await expect.poll(files, { timeout: 8500 }).toEqual([16, 17])
  await click(p, 'Отключить папку')
  await expect(button(p, 'Выбрать папку')).toBeVisible()
})
test('Автокопия, перенос напоминания и отключение', async ({ page: p }) => {
  await prepare(p)
  await expect(p.locator('.backups')).toContainText('Ежедневная копия', { timeout: 9000 })
  await p.getByLabel('Напомнить о копии').selectOption('1')
  await p.clock.setFixedTime(new Date(Date.now() + 2 * 86400000))
  await p.goto('/#home')
  await expect(p.getByText('Сохраните копию данных')).toBeVisible()
  await click(p, 'Завтра')
  await expect(p.getByText('Сохраните копию данных')).toHaveCount(0)
  await p.goto('/#settings')
  await p.getByLabel('Напомнить о копии').selectOption('0')
  await expect(p.getByLabel('Напомнить о копии')).toHaveValue('0')
  await p.reload()
  await expect(p.getByLabel('Напомнить о копии')).toHaveValue('0')
})
