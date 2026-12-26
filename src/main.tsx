import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react'
import {
  BookOpen,
  CalendarDays,
  ChartNoAxesColumn,
  House,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Settings2,
  Star,
  X,
  FileJson,
  FolderOpen,
} from 'lucide-react'
import '@fontsource-variable/inter'
import './styles/base.css'
import './styles/app.css'
import './styles/features.css'
import { Calendar } from './pages/Calendar'
import { dayKey } from './planner'
import { byId, subjects, initialize, unavailable } from './data/catalog'
const Course = lazy(() => import('./course/Course'))
const Materials = lazy(() => import('./pages/Materials').then((m) => ({ default: m.Materials })))
import './styles/materials.css'
import './styles/mobile.css'
import { News } from './News'
import { AppContext, runPath } from './context'
import { type Setup, type Session } from './model'
import { key, load } from './storage'
import { automatic } from './backup/device'
import { expire } from './session'
import { aggregate } from './progress'
import { Home, SubjectPage, Subjects } from './pages/Home'
import { Library } from './pages/Library'
const Stats = lazy(() => import('./pages/Stats').then((m) => ({ default: m.Stats })))
const Settings = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Settings })))
const Results = lazy(() => import('./pages/Results').then((m) => ({ default: m.Results })))
const Run = lazy(() => import('./pages/Run').then((m) => ({ default: m.Run })))
import { Header, IconButton, asset } from './ui'
import { Configure } from './pages/Setup'
const ContentEditor = import.meta.env.DEV ? lazy(() => import('./pages/ContentEditor')) : null
const routes = [
  ['home', 'Главная', House],
  ['subjects', 'Предметы', BookOpen],
  ['materials', 'Мои материалы', FolderOpen],
  ['calendar', 'Календарь', CalendarDays],
  ['errors', 'Работа над ошибками', RotateCcw],
  ['favorites', 'Избранное', Star],
  ['stats', 'Статистика', ChartNoAxesColumn],
  ['settings', 'Настройки', Settings2],
  ['editor', 'Редактор вопросов', FileJson],
] as const
const current = () => location.hash.slice(1) || 'home'
function App({ loaded }: { loaded: ReturnType<typeof load> }) {
  const [, refreshDay] = useState(() => dayKey())
  useEffect(() => {
    const refresh = () => refreshDay(dayKey())
    const timer = setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  const [stale, block] = useState(false)
  useEffect(() => {
    const listener = (e: StorageEvent) => {
      if (e.key === key || e.key === null) block(true)
    }
    window.addEventListener('storage', listener)
    return () => window.removeEventListener('storage', listener)
  }, [])
  const [data, set] = useState(() => expire(loaded.data)),
    [failed, warn] = useState(!loaded.safe)
  const [path, route] = useState(current),
    [modal, setup] = useState<Setup | null>(null),
    [menu, open] = useState(false),
    [focus, hide] = useState(false)
  const [page, id] = path.split('/')
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: light)')
    function apply() {
      const light = data.settings.theme === 'light' || (data.settings.theme === 'system' && media.matches)
      document.documentElement.dataset.theme = light ? 'light' : 'dark'
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', light ? '#f5f6fb' : '#0b0d12')
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [data.settings.theme])
  const session = data.sessions.find((s) => s.id === id),
    subject = subjects.find((s) => s.id === id)
  const run = page === 'run' && session && !session.end
  const progress = useMemo(() => aggregate(data.events), [data.events, path])
  const leave = () =>
    !run ||
    session?.mode !== 'exam' ||
    session.submitted ||
    window.confirm('Выйти из экзамена? Ответы сохранятся. Если включён таймер, он продолжит идти.')
  useEffect(() => {
    if (!run || session?.mode !== 'exam' || session.submitted) return
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [run, session?.mode, session?.submitted])
  const go = (url: string) => {
    location.hash = url
    open(false)
    setup(null)
  }
  const toggle = (id: string) =>
    set((d) => ({
      ...d,
      favorites: d.favorites.includes(id) ? d.favorites.filter((v) => v !== id) : [...d.favorites, id],
    }))
  const start = (s: Session) => {
    set((d) => ({
      ...d,
      sessions: [s, ...d.sessions],
      exams: s.exam && !s.strategy ? { ...d.exams, [s.subject]: s.exam } : d.exams,
    }))
    go(runPath(s))
  }
  useEffect(() => {
    const refresh = () => {
      if (current() !== path && !leave()) {
        history.replaceState(null, '', '#' + path)
        return
      }
      route(current())
      open(false)
      setup(null)
      window.scrollTo(0, 0)
    }
    const expireDue = () => set((d) => expire(d))
    const interval = setInterval(expireDue, 500)
    window.addEventListener('hashchange', refresh)
    window.addEventListener('focus', expireDue)
    document.addEventListener('visibilitychange', expireDue)
    return () => {
      clearInterval(interval)
      window.removeEventListener('hashchange', refresh)
      window.removeEventListener('focus', expireDue)
      document.removeEventListener('visibilitychange', expireDue)
    }
  }, [path, run, session?.mode, session?.submitted])
  useEffect(() => {
    if (!loaded.safe || unavailable || stale) return
    try {
      localStorage.setItem(key, JSON.stringify(data))
      warn(false)
    } catch {
      warn(true)
    }
  }, [data])
  useEffect(() => {
    if (failed || unavailable || !loaded.safe || stale) return
    const save = () =>
      void automatic(data)
        .then(() => warnCopy(false))
        .catch(() => warnCopy(true))
    const timer = setTimeout(save, 1800)
    const daily = setInterval(save, 60000)
    return () => {
      clearTimeout(timer)
      clearInterval(daily)
    }
  }, [data, failed, stale])
  const [copyFailed, warnCopy] = useState(false)
  useEffect(() => {
    document.documentElement.style.fontSize = data.settings.font + 'px'
    document.documentElement.classList.toggle('no-motion', !data.settings.animations)
  }, [data.settings])
  useEffect(() => {
    if (!run) hide(false)
    if (page === 'run' && session?.end) {
      history.replaceState(null, '', '#' + runPath(session))
      route(current())
      window.scrollTo(0, 0)
    }
  }, [page, session?.end, run])
  function view() {
    switch (page) {
      case 'course':
        return <Course key={path} path={path} />
      case 'materials':
        return <Materials key={path} initial={id} />
      case 'calendar':
        return <Calendar />
      case 'subjects':
        return (
          <div className="page">
            <Header title="Предметы" />
            <Subjects />
          </div>
        )
      case 'subject':
        return subject ? <SubjectPage s={subject} /> : <Subjects />
      case 'favorites':
      case 'errors':
      case 'bank':
      case 'review':
        return <Library key={path} page={page} id={id} />
      case 'stats':
        return <Stats />
      case 'settings':
        return <Settings />
      case 'run':
      case 'result':
        return session?.end ? (
          <Results s={session} />
        ) : run ? (
          <Run key={session!.id} s={session!} focus={focus} toggleFocus={() => hide(!focus)} />
        ) : (
          <Home />
        )
      case 'editor':
        if (ContentEditor)
          return (
            <Suspense fallback={<p>Загрузка…</p>}>
              <ContentEditor />
            </Suspense>
          )
    }
    return <Home />
  }
  function nav([url, name, Icon]: (typeof routes)[number]) {
    const active =
      page === url ||
      (url === 'subjects' && ['subject', 'bank', 'course'].includes(page)) ||
      (url === 'errors' && page === 'review')
    return (
      <button
        key={url}
        className={'row nav-btn ' + (active ? 'active' : '')}
        aria-current={active ? 'page' : undefined}
        aria-label={name}
        title={name}
        onClick={() => go(url)}
      >
        <Icon />
        <span>{name}</span>
      </button>
    )
  }
  const logo = (
    <button className="brand row" aria-label="StudyFlow" onClick={() => go('home')}>
      <img src={asset('mark.svg')} alt="" />
      <span>StudyFlow</span>
    </button>
  )
  return (
    <AppContext.Provider value={{ data, set, go, setup, start, progress, toggle }}>
      <div
        className={'shell ' + (focus && run ? 'focus' : data.collapsed ? 'slim' : '')}
        style={{ '--code-size': data.settings.editor + 'px' } as CSSProperties}
      >
        {!(focus && run) && (
          <>
            <div className="mobile-only mobile-head between">
              {logo}
              <IconButton icon={Menu} label="Открыть меню" click={() => open(true)} />
            </div>
            {menu && <button className="shade" aria-label="Закрыть панель" onClick={() => open(false)} />}
            <aside className={'sidebar ' + (menu ? 'opened' : '')}>
              <div className="between">
                {logo}
                <div className="mobile-only">
                  <IconButton icon={X} label="Закрыть меню" click={() => open(false)} />
                </div>
              </div>
              <nav className="navigation">{routes.slice(0, -2).map(nav)}</nav>
              <div className="nav-footer">
                {ContentEditor && nav(routes[8])}
                {nav(routes[7])}
                <div className="divider" />
                <button
                  className="row nav-btn collapse-nav"
                  aria-label={data.collapsed ? 'Развернуть меню' : 'Свернуть меню'}
                  onClick={() => set((d) => ({ ...d, collapsed: !d.collapsed }))}
                >
                  {data.collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
                  <span>Свернуть меню</span>
                </button>
              </div>
            </aside>
          </>
        )}
        {!run && !menu && (
          <nav className="dock" aria-label="Быстрая навигация">
            {[routes[0], routes[1], routes[6]].map(nav)}
            <button className="nav-btn" onClick={() => open(true)}>
              <Menu />
              <span>Ещё</span>
            </button>
          </nav>
        )}
        {page === 'home' && !stale && <News />}
        <main>
          {unavailable && (
            <p role="alert" className="orange mb-4">
              Личная библиотека недоступна. Сохранение отключено, чтобы защитить историю. Проверьте доступ к
              данным браузера и обновите страницу.
            </p>
          )}
          {failed && (
            <p role="alert" className="red mb-4">
              Не удаётся сохранить данные в браузере. Проверьте свободное место и доступ к хранилищу.
            </p>
          )}
          {copyFailed && (
            <p className="orange" role="alert">
              Не удалось создать автоматическую копию. Скачайте данные в настройках.
            </p>
          )}
          {stale ? (
            <section className="panel pad stack">
              <p>Данные изменились в другой вкладке. Для защиты прогресса запись приостановлена.</p>
              <button className="primary" onClick={() => location.reload()}>
                Обновить страницу
              </button>
            </section>
          ) : (
            <Suspense
              fallback={
                <div className="loading" role="status">
                  Загрузка…
                </div>
              }
            >
              {view()}
            </Suspense>
          )}
        </main>
        {!stale && modal && <Configure initial={modal} close={() => setup(null)} />}
      </div>
    </AppContext.Provider>
  )
}
void initialize().then(() => createRoot(document.getElementById('root')!).render(<App loaded={load(byId)} />))
