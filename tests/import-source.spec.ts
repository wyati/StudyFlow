import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { normalized } from '../src/data/personal'
import { type Question } from '../src/data/schema'
const templates: Record<string, string> = JSON.parse(
  readFileSync('src/templates/files.json', 'utf8').replace(/^\uFEFF/, ''),
)

test('Декодирование шаблонов и сверка Word с исходным банком', async ({ page }) => {
  test.skip(!process.env.DEV_UI, 'Для проверки исходных документов включите DEV_UI')
  await page.goto('/')
  const names = Object.keys(templates)
  const folder = process.env.STUDYFLOW_FIXTURES
  if (folder) names.push('2_5373292670443608169.docx', '2_5373292670443608171.docx')
  const bank: Question[] = JSON.parse(
    readFileSync('src/data/subjects/economics/questions.json', 'utf8'),
  ).questions
  let offset = 0
  for (const name of names) {
    const content =
      templates[name as keyof typeof templates] || readFileSync(join(folder!, name)).toString('base64')
    const result = await page.evaluate(
      async ({ name, content }) => {
        const a = '/src/importing/office.ts',
          b = '/src/importing/parse.ts'
        const file = new File([Uint8Array.from(atob(content), (c) => c.charCodeAt(0))], name)
        const { rows } = await (await import(a)).readFile(file)
        const { validate } = await import(b)
        return rows.map(validate) as { q?: Question; error?: string }[]
      },
      { name, content },
    )
    console.log(name, result.length, result.filter((r) => r.error).slice(0, 3))
    if (name.startsWith('2_')) {
      const mismatches: number[] = []
      for (const { q } of result) {
        const target = bank[offset++]
        if (
          !q ||
          !target ||
          normalized(target.prompt) !== normalized(q.prompt) ||
          JSON.stringify(q.answer) !== JSON.stringify(target.answer) ||
          !(
            'options' in q &&
            'options' in target &&
            JSON.stringify(q.options.map(normalized)) === JSON.stringify(target.options.map(normalized))
          )
        )
          mismatches.push(offset)
      }
      console.log('Расхождения', mismatches.length, mismatches.slice(0, 12))
      expect.soft(mismatches).toEqual([])
    } else {
      expect(result.length).toBe(name.startsWith('simple') ? 2 : 3)
      expect(result.map((r) => r.q?.answer)).toEqual(
        name.startsWith('simple') ? [['60'], [name.endsWith('xlsx') ? '7' : 'Радиус']] : [1, [0, 2], ['6']],
      )
    }
  }
  if (folder) expect(offset).toBe(bank.length)
})
