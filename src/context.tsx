import { createContext, useContext, type Dispatch, type SetStateAction } from 'react'
import type { Store, Setup, Session } from './model'
import type { Progress } from './progress'
type Context = {
  data: Store
  set: Dispatch<SetStateAction<Store>>
  go: (path: string) => void
  setup: (v: Setup) => void
  start: (s: Session) => void
  progress: Progress
  toggle: (id: string) => void
}
export const AppContext = createContext<Context>(null!)
export const useApp = () => useContext(AppContext)
export const subjectPath = (id: string) => 'subject/' + id
export const runPath = (s: Session) => (s.end ? 'result/' : 'run/') + s.id
