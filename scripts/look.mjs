import { chromium } from '@playwright/test'
import { createServer } from 'vite'
const server = await createServer({ server: { host: '127.0.0.1', port: 5191, strictPort: true } })
await server.listen()
const b = await chromium.launch({ channel: process.env.CHANNEL || 'msedge' })
try {
  const p = await b.newPage()
  p.on('pageerror', (err) => console.error(err))
  p.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text())
  })
  await p.goto(process.env.APP || 'http://127.0.0.1:5191/')
  await p.waitForSelector('.hero', { timeout: 15000 })
  await p.evaluate(() => document.fonts.ready)
  for (const width of [1366, 390, 768, 1920, 360, 430]) {
    await p.setViewportSize({ width, height: width === 1366 ? 768 : 900 })
    await p.screenshot({ path: 'screenshots/home' + width + '.png', fullPage: true, animations: 'disabled' })
    console.log(width, await p.evaluate(() => document.body.scrollWidth))
  }
} finally {
  await b.close()
  await server.close()
}
