import { defineConfig } from '@playwright/test'
const dev = process.env.DEV_UI === '1'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 6000 },
  reporter: 'list',
  use: {
    channel: process.env.CHANNEL || 'msedge',
    baseURL: 'http://127.0.0.1:5189',
    viewport: { width: 1366, height: 768 },
  },
  webServer: {
    command:
      'node node_modules/vite/bin/vite.js ' +
      (dev ? '' : 'preview ') +
      '--host 127.0.0.1 --port 5189 --strictPort',
    url: 'http://127.0.0.1:5189',
    reuseExistingServer: false,
  },
})
