import { Link, NavLink, Outlet, useParams } from 'react-router-dom'
import { ApiStatus } from './ApiStatus'

const PROJECT_TABS = [
  { to: 'collect', label: '문자 수집' },
  { to: 'editor', label: '글리프 편집' },
  { to: 'preview', label: '폰트 미리보기' },
  { to: 'export', label: '내보내기' },
]

export function AppLayout() {
  const { projectId } = useParams()
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3">
          <Link to="/" className="font-semibold tracking-tight">
            My Handwriting Font Studio
          </Link>
          {projectId && (
            <nav className="flex flex-wrap gap-1 text-sm">
              {PROJECT_TABS.map((t) => (
                <NavLink
                  key={t.to}
                  to={`/projects/${projectId}/${t.to}`}
                  className={({ isActive }) =>
                    `rounded-md px-3 py-1.5 ${isActive ? 'bg-ink text-white' : 'text-stone-600 hover:bg-stone-100'}`
                  }
                >
                  {t.label}
                </NavLink>
              ))}
            </nav>
          )}
          <div className="ml-auto">
            <ApiStatus />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">
        <Outlet />
      </main>
    </div>
  )
}
