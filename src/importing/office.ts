import { parseLines, parseTable, parseText, parseSet, type Batch, type Line } from './parse'

const broken = 'Не удалось прочитать документ. Проверьте формат и снимите защиту паролем.'
const utf8 = new TextDecoder('utf-8', { fatal: true })
const tags = (node: Document | Element, name: string) => Array.from(node.getElementsByTagNameNS('*', name))
const strings = (el: Element) =>
  tags(el, 't')
    .map((t) => t.textContent)
    .join('')
const attribute = (el: Element | undefined, name: string) =>
  el?.getAttribute('w:' + name) || el?.getAttribute(name)

// Read only requested OOXML parts, using the central directory (including data-descriptor ZIPs).
function archive(file: ArrayBuffer) {
  const view = new DataView(file)
  const u16 = (at: number) => view.getUint16(at, true),
    u32 = (at: number) => view.getUint32(at, true)
  let end = file.byteLength - 22
  while (end >= Math.max(0, file.byteLength - 65557) && u32(end) !== 0x06054b50) end--
  if (end < 0 || u32(end) !== 0x06054b50 || u16(end + 10) > 5000) throw Error(broken)
  let pos = u32(end + 16),
    remaining = 24 * 1024 * 1024
  const entries = new Map<string, number>()
  for (let i = 0; i < u16(end + 10); i++) {
    if (u32(pos) !== 0x02014b50) throw Error(broken)
    const size = u16(pos + 28)
    entries.set(new TextDecoder().decode(new Uint8Array(file, pos + 46, size)), pos)
    pos += 46 + size + u16(pos + 30) + u16(pos + 32)
  }
  async function xml(path: string) {
    const p = entries.get(path)
    if (p === undefined || u16(p + 8) & 1) throw Error(broken)
    const h = u32(p + 42),
      method = u16(p + 10),
      size = u32(p + 24)
    if (u32(h) !== 0x04034b50 || ![0, 8].includes(method)) throw Error(broken)
    if (size > remaining) throw Error('Слишком большой документ. Разделите его на части.')
    remaining -= size
    const start = h + 30 + u16(h + 26) + u16(h + 28)
    const bytes = new Uint8Array(file, start, u32(p + 20))
    let data: Uint8Array = bytes
    if (method === 8) {
      if (typeof DecompressionStream === 'undefined')
        throw Error('Для Word и Excel обновите браузер или вставьте текст.')
      const reader = new Blob([bytes])
        .stream()
        .pipeThrough(new DecompressionStream('deflate-raw'))
        .getReader()
      data = new Uint8Array(size)
      let offset = 0
      while (true) {
        const chunk = await reader.read()
        if (chunk.done) break
        if (offset + chunk.value.length > size) {
          await reader.cancel()
          throw Error(broken)
        }
        data.set(chunk.value, offset)
        offset += chunk.value.length
      }
      if (offset !== size) throw Error(broken)
    }
    if (data.length !== size) throw Error(broken)
    const text = utf8.decode(data)
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error(broken)
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    if (tags(doc, 'parsererror').length) throw Error(broken)
    return doc
  }
  return { xml, entries }
}
function word(doc: Document) {
  const lines: Line[] = []
  for (const [i, p] of tags(doc, 'p').entries()) {
    const list = attribute(tags(p, 'numId')[0], 'val')
    const level = attribute(tags(p, 'ilvl')[0], 'val') || '0'
    let text = '',
      red = false
    for (const run of tags(p, 'r')) {
      const color = attribute(tags(run, 'color')[0], 'val') || ''
      const value = Array.from(run.children)
        .map((c) =>
          c.localName === 't'
            ? c.textContent
            : c.localName === 'tab'
              ? ' '
              : c.localName === 'br'
                ? '\n'
                : '',
        )
        .join('')
      if (
        value.trim() &&
        /^[a-f0-9]{6}$/i.test(color) &&
        parseInt(color.slice(0, 2), 16) >= 160 &&
        parseInt(color.slice(2, 4), 16) < 100 &&
        parseInt(color.slice(4), 16) < 100
      )
        red = true
      text += value
    }
    for (const s of text.split('\n'))
      if (s.trim())
        lines.push({ text: s, line: i + 1, red, list: list && list !== '0' ? list + '-' + level : undefined })
  }
  return parseLines(lines)
}
async function excel({ xml, entries }: ReturnType<typeof archive>) {
  const shared = entries.has('xl/sharedStrings.xml')
    ? tags(await xml('xl/sharedStrings.xml'), 'si').map(strings)
    : []
  const book = await xml('xl/workbook.xml')
  const key = tags(book, 'sheet')[0]?.getAttribute('r:id')
  const rel = tags(await xml('xl/_rels/workbook.xml.rels'), 'Relationship').find(
    (r) => r.getAttribute('Id') === key,
  )
  const target = rel?.getAttribute('Target') || 'worksheets/sheet1.xml'
  const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target
  const doc = await xml(path)
  const table = tags(doc, 'row')
    .map((r, i) => {
      const cells: string[] = []
      for (const c of tags(r, 'c')) {
        const ref = c.getAttribute('r')?.match(/^[A-Z]+/)?.[0]
        const col = ref ? [...ref].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : cells.length
        const type = c.getAttribute('t')
        const v = tags(c, 'v')[0]?.textContent || ''
        const value = type === 's' ? shared[Number(v)] : type === 'inlineStr' ? strings(c) : v
        if (!value?.trim()) continue
        if (col > 200) throw Error('Слишком много столбцов в таблице.')
        cells[col] = value
      }
      return { line: Number(r.getAttribute('r')) || i + 1, cells }
    })
    .filter((r) => r.cells.length)
  return parseTable(table)
}
export async function readFile(file: File): Promise<Batch> {
  if (file.size > 10 * 1024 * 1024) throw Error('Выберите файл до 10 МБ.')
  const ext = file.name.split('.').pop()?.toLowerCase()
  const buf = await file.arrayBuffer()
  if (ext === 'txt') {
    let text: string
    try {
      text = utf8.decode(buf)
    } catch {
      text = new TextDecoder('windows-1251').decode(buf)
    }
    return parseText(text)
  }
  if (ext === 'studyflow') return parseSet(new TextDecoder().decode(buf))
  if (ext !== 'docx' && ext !== 'xlsx') throw Error('Поддерживаются DOCX, XLSX, TXT и .studyflow.')
  try {
    const zip = archive(buf)
    return ext === 'docx' ? word(await zip.xml('word/document.xml')) : await excel(zip)
  } catch (e) {
    if (e instanceof Error && e.constructor === Error) throw e
    throw Error(broken)
  }
}
