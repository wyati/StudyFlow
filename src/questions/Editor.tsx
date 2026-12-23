import { useEffect, useRef, useState } from 'react'
import { EditorView, keymap } from '@codemirror/view'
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
  const ref = useRef<HTMLDivElement>(null),
    editor = useRef<EditorView | null>(null),
    update = useRef(change)
  update.current = change
  const [full, expand] = useState(false),
    [reset, ask] = useState(false)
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
          <IconButton icon={RotateCcw} label="Вернуть шаблон" click={() => ask(true)} />
          <IconButton
            icon={full ? Minimize2 : Maximize2}
            label={full ? 'Свернуть' : 'На весь экран'}
            click={() => expand(!full)}
          />
        </div>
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
