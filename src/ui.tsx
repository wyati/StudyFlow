import { useEffect, useRef, type ReactNode } from 'react'
import { ArrowLeft, BookOpen, SquareCode, ListChecks, Star, X, type LucideIcon } from 'lucide-react'
import { useApp } from './context'
import type { Subject, Question } from './data/schema'
export const asset = (name: string) =>
  (window as Window & { studyFlowAssets?: Record<string, string> }).studyFlowAssets?.[name] ??
  import.meta.env.BASE_URL + name
export function IconButton({
  icon: Icon,
  label,
  click,
  active = false,
  disabled = false,
}: {
  icon: LucideIcon
  label: string
  click: () => void
  active?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className={'icon-btn ' + (active ? 'active' : '')}
      aria-label={label}
      title={label}
      onClick={click}
      disabled={disabled}
    >
      <Icon size={19} fill={active && Icon === Star ? 'currentColor' : 'none'} />
    </button>
  )
}
export function Favorite({ id }: { id: string }) {
  const { data, toggle } = useApp()
  const on = data.favorites.includes(id)
  return (
    <IconButton
      icon={Star}
      label={on ? 'Удалить из избранного' : 'В избранное'}
      click={() => toggle(id)}
      active={on}
    />
  )
}
export function Tile({ icon: Icon, tone = 'purple' }: { icon: LucideIcon; tone?: string }) {
  return (
    <span className={'tile ' + tone}>
      <Icon />
    </span>
  )
}
export function SubjectTile({ s }: { s: Pick<Subject, 'icon' | 'color'> }) {
  return (
    <Tile
      icon={{ list: ListChecks, code: SquareCode, book: BookOpen }[s.icon]}
      tone={s.color ?? (s.icon === 'code' ? 'blue' : 'purple')}
    />
  )
}
export function Bar({ n, blue = false }: { n: number; blue?: boolean }) {
  return (
    <div
      className={'bar ' + (blue ? 'sky' : '')}
      role="progressbar"
      aria-valuenow={n}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div style={{ width: n + '%' }} />
    </div>
  )
}
export function Header({ title, back, children }: { title: string; back?: string; children?: ReactNode }) {
  const { go } = useApp()
  return (
    <header className="page-title">
      <div className="row">
        {back && <IconButton icon={ArrowLeft} label="Назад" click={() => go(back)} />}
        <h1>{title}</h1>
      </div>
      {children}
    </header>
  )
}
export function Empty({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon
  title: string
  children?: ReactNode
}) {
  return (
    <div className="empty">
      <Icon size={28} />
      <strong>{title}</strong>
      {children}
    </div>
  )
}
export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-content stack">
        <div className="between">
          <h2>{title}</h2>
          <IconButton icon={X} click={close} label="Закрыть" />
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Switch({ text, on, change }: { text: string; on: boolean; change: (b: boolean) => void }) {
  return (
    <button className="between switch" role="switch" aria-checked={on} onClick={() => change(!on)}>
      {text}
      <i />
    </button>
  )
}
export function Rich({ text }: { text: string }) {
  return (
    <span className="rich">
      {text
        .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
        .map((s, i) =>
          s.startsWith('**') ? (
            <strong key={i}>{s.slice(2, -2)}</strong>
          ) : s.startsWith('`') ? (
            <code key={i}>{s.slice(1, -1)}</code>
          ) : (
            s
          ),
        )}
    </span>
  )
}
export function Media({ q }: { q: Question }) {
  return (
    <>
      {q.image && <img className="diagram" src={asset(q.image.src)} alt={q.image.alt} />}
      {q.table && (
        <div className="scroll">
          <table>
            <tbody>
              {q.table.map((row, i) => (
                <tr key={i}>
                  {row.map((v, j) => (
                    <td key={j}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {q.snippet && <pre>{q.snippet}</pre>}
    </>
  )
}
export function NumberField({
  value,
  set,
  min = 1,
  max = 100,
  title,
}: {
  value: number
  set: (n: number) => void
  min?: number
  max?: number
  title: string
}) {
  return (
    <label className="between">
      {title}
      <input
        type="number"
        min={min}
        max={max}
        value={Number.isNaN(value) ? '' : value}
        onChange={(e) => set(e.target.valueAsNumber)}
        onBlur={() => {
          if (!Number.isFinite(value) || value < min || value > max)
            set(Math.min(max, Math.max(min, value || min)))
        }}
      />
    </label>
  )
}
