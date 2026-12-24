import { useEffect, useRef, useState } from 'react'
import { EditorView, keymap } from '@codemirror/view'
import { useApp } from '../context'
import { russian } from './ru'
import { basicSetup } from 'codemirror'
import { indentWithTab } from '@codemirror/commands'
import { java } from '@codemirror/lang-java'
import { oneDark } from '@codemirror/theme-one-dark'
import { Compartment } from '@codemirror/state'
import { Maximize2, Minimize2, RotateCcw } from 'lucide-react'
import { IconButton, Modal } from '../ui'
export default function Editor({
  value,
  change,
  starter,
}: {
  value: string
  change: (v: string) => void
  starter: string
}) {
  const { data, set } = useApp()
  function insert(symbol: string) {
    const v = editor.current
    if (!v) return
    const { from, to } = v.state.selection.main
    const close = ({ '(': ')', '{': '}', '[': ']' } as Record<string, string>)[symbol]
    if (close) {
      const selection = v.state.sliceDoc(from, to)
      v.dispatch({
        changes: { from, to, insert: symbol + selection + close },
        selection: { anchor: from + 1, head: to + 1 },
        scrollIntoView: true,
      })
    } else if (')]}'.includes(symbol) && from === to && v.state.sliceDoc(from, from + 1) === symbol)
      v.dispatch({ selection: { anchor: from + 1 } })
    else v.dispatch(v.state.replaceSelection(symbol))
    v.focus()
  }
  const ref = useRef<HTMLDivElement>(null),
    editor = useRef<EditorView | null>(null),
    update = useRef(change)
  update.current = change
  const [full, expand] = useState(false),
    [reset, ask] = useState(false)
  useEffect(() => {
    const vv = window.visualViewport
    if (!full || !vv) return
    function resize() {
      const el = ref.current?.parentElement
      if (el && vv) {
        el.style.setProperty('--vh', vv.height + 'px')
        el.style.setProperty('--top', vv.offsetTop + 'px')
      }
    }
    resize()
    vv.addEventListener('resize', resize)
    vv.addEventListener('scroll', resize)
    return () => {
      vv.removeEventListener('resize', resize)
      vv.removeEventListener('scroll', resize)
    }
  }, [full])
  useEffect(() => {
    const palette = new Compartment()
    const theme = () =>
      document.documentElement.dataset.theme === 'light'
        ? EditorView.theme({
            '&': { color: '#20263b', backgroundColor: '#fff' },
            '.cm-gutters': { backgroundColor: '#f2f4fb', color: '#626984' },
          })
        : oneDark
    const view = new EditorView({
      doc: value,
      parent: ref.current!,
      extensions: [
        russian,
        basicSetup,
        EditorView.lineWrapping,
        java(),
        palette.of(theme()),
        keymap.of([indentWithTab]),
        EditorView.contentAttributes.of({
          'aria-label': 'Редактор Java',
          autocapitalize: 'off',
          spellcheck: 'false',
        }),
        EditorView.updateListener.of((v) => {
          if (v.docChanged) update.current(v.state.doc.toString())
        }),
      ],
    })
    editor.current = view
    const observer = new MutationObserver(() => view.dispatch({ effects: palette.reconfigure(theme()) }))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => {
      observer.disconnect()
      view.destroy()
    }
  }, [])
  useEffect(() => {
    const v = editor.current
    if (v && v.state.doc.toString() !== value)
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } })
  }, [value])
  return (
    <div
      className={'editor ' + (full ? 'expanded' : '')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') expand(false)
      }}
    >
      <div className="between">
        <strong>Java</strong>
        <div className="row">
          {[-1, 1].map((step) => (
            <button
              key={step}
              className="chip"
              aria-label={step < 0 ? 'Уменьшить код' : 'Увеличить код'}
              disabled={data.settings.editor === (step < 0 ? 12 : 24)}
              onClick={() =>
                set((d) => ({ ...d, settings: { ...d.settings, editor: d.settings.editor + step } }))
              }
            >
              {step < 0 ? 'A−' : 'A+'}
            </button>
          ))}
        </div>
        <div className="row">
          <IconButton icon={RotateCcw} label="Вернуть шаблон" click={() => ask(true)} />
          <IconButton
            icon={full ? Minimize2 : Maximize2}
            label={full ? 'Свернуть' : 'На весь экран'}
            click={() => expand(!full)}
          />
        </div>
      </div>
      <div className="symbols">
        {Array.from('{}()[];<>=').map((symbol) => (
          <button
            key={symbol}
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => insert(symbol)}
          >
            {symbol}
          </button>
        ))}
      </div>
      <div ref={ref} className="editor-body" />
      {reset && (
        <Modal title="Вернуть исходный шаблон?" close={() => ask(false)}>
          <p>Введённый код будет заменён.</p>
          <button
            className="primary"
            onClick={() => {
              change(starter)
              ask(false)
            }}
          >
            Вернуть шаблон
          </button>
        </Modal>
      )}
    </div>
  )
}
