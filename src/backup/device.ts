import { localRecord } from '../data/personal'
import { commit, personal, original } from '../data/catalog'
import { key } from '../storage'
import { checksum, encode, size, validate, type State, type Scope } from './core'
import { empty, type Store } from '../model'

export const day = 86400000
export const stamp = (date: number) =>
  new Date(date).toLocaleString('ru-RU', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
export const bytes = (value: number) =>
  value < 1024
    ? value + ' Б'
    : value < 1048576
      ? (value / 1024).toFixed(1) + ' КБ'
      : (value / 1048576).toFixed(2) + ' МБ'
type Folder = FileSystemDirectoryHandle & {
  queryPermission: (o: { mode: 'readwrite' }) => Promise<PermissionState>
  requestPermission: (o: { mode: 'readwrite' }) => Promise<PermissionState>
}
export const picker = (
  window as Window & { showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<Folder> }
).showDirectoryPicker
type Settings = {
  period: number
  since: number
  later: number
  last: number
  folder?: Folder
  folderTime: number
  issue?: string
  signature?: string
  folderSignature?: string
  autoTime: number
}
type Copy = { date: number; reason: string; text: string; bytes: number }
const defaults: Settings = { period: 7, since: Date.now(), later: 0, last: 0, folderTime: 0, autoTime: 0 }
function changed() {
  window.dispatchEvent(new Event('sf-backups'))
}
export async function prefs() {
  return (
    (await localRecord<Settings>('prefs')) ||
    (await localRecord<Settings>('prefs', (v) => v || defaults)) ||
    defaults
  )
}
export async function update(changes: Partial<Settings>) {
  await localRecord<Settings>('prefs', (v) => ({ ...defaults, ...v, ...changes }))
  changed()
}
export const copies = async () => (await localRecord<Copy[]>('copies')) || []
export function state(data: Store): State {
  return { data, library: personal }
}
export async function checkpoint(data: Store, reason: string) {
  const date = Date.now(),
    text = await encode(state(data), 'full', date)
  const item = { date, reason, text, bytes: size(text) }
  await localRecord<Copy[]>('copies', (items) => [item, ...(items || [])].slice(0, 3))
  changed()
}
function filename(time: number, scope: Scope) {
  return (
    'StudyFlow-' +
    (scope === 'full' ? 'backup' : scope) +
    '-' +
    new Date(time).toISOString().replaceAll(':', '-').slice(0, 19) +
    '.sfbackup'
  )
}
export async function download(data: Store, scope: Scope) {
  const date = Date.now(),
    current = state(data)
  validate(current, original)
  const text = await encode(current, scope, date)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = filename(date, scope)
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  if (scope === 'full') await update({ last: date, later: 0 })
}
export async function apply(data: Store, next: State) {
  const before = localStorage.getItem(key)
  if (before !== JSON.stringify(data))
    throw Error('Прогресс изменился. Обновите страницу перед восстановлением.')
  await checkpoint(data, 'Перед восстановлением')
  await commit(
    { ...next.library, revision: personal.revision },
    { key, before, after: JSON.stringify(next.data) },
  )
}
const mode = { mode: 'readwrite' } as const
const fingerprint = (s: State) => checksum(JSON.stringify({ ...s, library: { ...s.library, revision: 0 } }))
async function saveFolder(folder: Folder, s: State, signature: string) {
  if ((await folder.queryPermission(mode)) !== 'granted')
    throw Error('Для записи в папку снова разрешите доступ.')
  validate(s, original)
  const now = Date.now()
  const name = filename(now, 'full').replace('.sfbackup', '-' + crypto.randomUUID().slice(0, 8) + '.sfbackup')
  const file = await folder.getFileHandle(name, { create: true })
  const out = await file.createWritable()
  await out.write(await encode(s, 'full', now))
  await out.close()
  await update({ folder, folderTime: now, folderSignature: signature, issue: '', later: 0 })
}
export async function connect(data: Store, existing?: Folder) {
  const folder = existing || (await picker!.call(window, mode))
  if ((await folder.requestPermission(mode)) !== 'granted') throw Error('Нужно разрешение на запись в папку.')
  const s = state(data)
  await saveFolder(folder, s, await fingerprint(s))
}
let running = false
export async function automatic(data: Store) {
  if (running) return
  running = true
  try {
    const options = await prefs()
    const now = Date.now(),
      daily = now - options.autoTime >= day,
      external = options.folder && now - options.folderTime >= day
    if (!daily && !external) return
    const s = state(data)
    if (
      !s.library.revision &&
      !options.signature &&
      !options.folder &&
      JSON.stringify(data) === JSON.stringify(empty())
    )
      return
    const signature = await fingerprint(s)
    if (s.library !== personal || localStorage.getItem(key) !== JSON.stringify(data)) return
    if (daily && signature !== options.signature) {
      await checkpoint(data, 'Ежедневная копия')
      await update({ signature, autoTime: now })
    }
    if (external && options.folder && signature !== options.folderSignature) {
      try {
        await saveFolder(options.folder, s, signature)
      } catch {
        if (!options.issue)
          await update({ issue: 'Копия в папке не обновлена. Проверьте доступ и повторите запись.' })
      }
    }
  } finally {
    running = false
  }
}
