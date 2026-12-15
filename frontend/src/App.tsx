import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  Eye,
  Images,
  FileText,
  Scissors,
  Wallet,
  HeartHandshake,
  Settings,
  Search,
  Bell,
  ChevronRight,
  ChevronDown,
  LogOut,
  Menu,
  X,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  LoaderCircle,
} from 'lucide-react'
import { api, post, setCsrf, initials } from './api'
import { AppContext, Button, Loading } from './ui'
import type { Patient, Session } from './types'
import { DashboardPage, AgendaPage, PatientsPage } from './pages/Overview'
import { ClinicalPage } from './pages/Clinical'
import {
  ExamsPage,
  PrescriptionsPage,
  SurgeriesPage,
  FinancePage,
  FollowupsPage,
  SettingsPage,
} from './pages/Workspace'

const navigation = [
  { id: 'dashboard', label: 'Visão geral', icon: LayoutDashboard, group: 'SEU CONSULTÓRIO' },
  { id: 'agenda', label: 'Agenda', icon: CalendarDays },
  { id: 'patients', label: 'Pacientes', icon: Users },
  {
    id: 'clinical',
    label: 'Cockpit clínico',
    icon: Eye,
    clinical: true,
    group: 'CUIDADO INTEGRADO',
  },
  { id: 'exams', label: 'Central de exames', icon: Images, clinical: true },
  { id: 'prescriptions', label: 'Prescrições', icon: FileText, clinical: true },
  { id: 'surgeries', label: 'Cirurgias', icon: Scissors, clinical: true },
  { id: 'finance', label: 'Financeiro', icon: Wallet, group: 'GESTÃO & RELACIONAMENTO' },
  { id: 'followups', label: 'Relacionamento', icon: HeartHandshake },
]

export default function App() {
  const [session, setSession] = useState<Session>()
  const [error, setError] = useState('')
  const [page, setPage] = useState('dashboard')
  const [patient, setPatient] = useState<string>()
  const [version, setVersion] = useState(0)
  const [patients, setPatients] = useState<Patient[]>([])
  const [toast, setToast] = useState<{ text: string; error: boolean }>()
  const [mobile, setMobile] = useState(false)
  const [search, setSearch] = useState('')
  const [notifications, setNotifications] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const searchRef = useRef<HTMLInputElement>(null)
  const leaveGuard = useRef<(() => boolean) | null>(null)
  const setLeaveGuard = useCallback((guard: (() => boolean) | null) => {
    leaveGuard.current = guard
  }, [])
  const refresh = () => setVersion((v) => v + 1)
  const notify = (text: string, error = false) => {
    clearTimeout(timer.current)
    setToast({ text, error })
    timer.current = setTimeout(() => setToast(undefined), 5500)
  }
  const loadSession = () =>
    api<Session>('session/')
      .then((s) => {
        setSession(s)
        setCsrf(s.csrfToken)
      })
      .catch((e) => setError(e.message))
  useEffect(() => {
    void loadSession()
    return () => clearTimeout(timer.current)
  }, [])
  useEffect(() => {
    if (session?.authenticated)
      api<Patient[]>('patients/?active=true')
        .then(setPatients)
        .catch((e) => notify(e.message, true))
  }, [session?.authenticated, version])
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        searchRef.current?.focus()
      }
      if (e.key === 'Escape') {
        setSearch('')
        setNotifications(false)
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [])
  const navigate = (next: string, id?: string) => {
    if ((next !== page || (id && id !== patient)) && leaveGuard.current && !leaveGuard.current())
      return
    setPage(next)
    if (id) setPatient(id)
    setMobile(false)
    setSearch('')
    setNotifications(false)
    window.scrollTo({ top: 0 })
  }
  if (!session)
    return (
      <div className="boot">
        <img src="/iris.svg" width="55" alt="Íris" />
        <Loading error={error} />
        {error && (
          <Button
            onClick={() => {
              setError('')
              void loadSession()
            }}
          >
            Tentar novamente
          </Button>
        )}
      </div>
    )
  if (!session.authenticated) return <Login demo={session.demo} onLogin={loadSession} />
  const clinical = session.user?.role !== 'reception'
  const current = navigation.find((n) => n.id === page)?.label || 'Configurações'
  return (
    <AppContext.Provider
      value={{ version, refresh, notify, navigate, setLeaveGuard, session, patients }}
    >
      <div className="app-shell">
        {mobile && (
          <button
            className="sidebar-scrim"
            aria-label="Fechar menu"
            onClick={() => setMobile(false)}
          />
        )}
        <aside className={`sidebar ${mobile ? 'open' : ''}`}>
          <button className="brand" onClick={() => navigate('dashboard')}>
            <img src="/iris.svg" alt="" />
            <span>
              íris<span>OFTALMOLOGIA</span>
            </span>
          </button>
          <div className="clinic-switch">
            <span className="clinic-symbol">
              <Eye size={18} />
            </span>
            <div>
              <strong>{session.clinic?.name}</strong>
              <small>Seu espaço de cuidado</small>
            </div>
            <ChevronDown size={15} />
          </div>
          <nav>
            {navigation
              .filter((n) => !n.clinical || clinical)
              .map((n) => (
                <div key={n.id}>
                  {n.group && <div className="nav-label">{n.group}</div>}
                  <button
                    className={`nav-item ${page === n.id ? 'active' : ''}`}
                    onClick={() => navigate(n.id)}
                  >
                    <n.icon size={19} strokeWidth={1.7} />
                    <span>{n.label}</span>
                    {page === n.id && <span className="active-dot" />}
                  </button>
                </div>
              ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="care-note">
              <span>UM NOVO OLHAR</span>
              <p>
                Mais presença.
                <br />
                Mais cuidado.
              </p>
              <div className="care-orbit" />
            </div>
            <button
              className={`nav-item ${page === 'settings' ? 'active' : ''}`}
              onClick={() => navigate('settings')}
            >
              <Settings size={19} />
              <span>Configurações</span>
            </button>
            <div className="sidebar-profile">
              <span className="profile-avatar">{initials(session.user?.name || 'Íris')}</span>
              <div>
                <strong>{session.user?.name}</strong>
                <small>{clinical ? 'Oftalmologia' : 'Recepção'}</small>
              </div>
              <button
                className="icon-button"
                title="Sair"
                aria-label="Sair"
                onClick={async () => {
                  if (leaveGuard.current && !leaveGuard.current()) return
                  try {
                    await post('auth/logout/', {})
                    await loadSession()
                    setPatients([])
                  } catch (e) {
                    notify((e as Error).message, true)
                  }
                }}
              >
                <LogOut size={16} />
              </button>
            </div>
          </div>
        </aside>
        <div className="main-shell">
          <header className="topbar">
            <div className="breadcrumb">
              <button
                className="icon-button mobile-menu"
                aria-label="Abrir menu"
                onClick={() => setMobile(true)}
              >
                <Menu size={21} />
              </button>
              <span>Workspace</span>
              <ChevronRight size={13} />
              <strong>{current}</strong>
            </div>
            <div className="topbar-actions">
              <div className="global-search">
                <Search size={16} />
                <input
                  ref={searchRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar no seu consultório"
                  aria-label="Buscar no consultório"
                />
                <kbd>Ctrl K</kbd>
                {search && (
                  <div className="search-results">
                    {patients
                      .filter((p) =>
                        p.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
                      )
                      .slice(0, 6)
                      .map((p) => (
                        <button
                          key={p.id}
                          onClick={() => navigate(clinical ? 'clinical' : 'patients', p.id)}
                        >
                          <span className="avatar">{initials(p.name)}</span>
                          <span>
                            {p.name}
                            <small>{p.insurance}</small>
                          </span>
                          <ArrowRight size={15} />
                        </button>
                      ))}
                    {!patients.some((p) => p.name.toLowerCase().includes(search.toLowerCase())) && (
                      <p>Nenhum paciente encontrado.</p>
                    )}
                  </div>
                )}
              </div>
              <span className="topbar-divider" />
              <div className="notification-wrap">
                <button
                  className="icon-button notification-button"
                  aria-label="Central de atividades"
                  onClick={() => setNotifications(!notifications)}
                >
                  <Bell size={19} />
                </button>
                {notifications && (
                  <div className="notification-panel">
                    <h3>Seu consultório em dia</h3>
                    <button onClick={() => navigate('followups')}>
                      <HeartHandshake size={18} />
                      <span>
                        Revisar acompanhamentos<small>Retornos e contatos pendentes</small>
                      </span>
                      <ChevronRight size={15} />
                    </button>
                    {clinical && (
                      <button onClick={() => navigate('exams')}>
                        <Images size={18} />
                        <span>
                          Conferir exames<small>Imagens e laudos do consultório</small>
                        </span>
                        <ChevronRight size={15} />
                      </button>
                    )}
                  </div>
                )}
              </div>
              <span className="profile-avatar small">{initials(session.user?.name || 'Íris')}</span>
            </div>
          </header>
          <main className="main-content">
            {session.demo && (
              <div className="demo-strip">
                <span className="demo-dot" />
                Ambiente de demonstração · dados fictícios
                <span>Seu próximo capítulo começa aqui.</span>
              </div>
            )}
            {page === 'dashboard' && <DashboardPage />}
            {page === 'agenda' && <AgendaPage />}
            {page === 'patients' && <PatientsPage />}
            {page === 'clinical' && clinical && (
              <ClinicalPage selectedId={patient} onSelect={(id) => navigate('clinical', id)} />
            )}
            {page === 'exams' && clinical && <ExamsPage />}
            {page === 'prescriptions' && clinical && <PrescriptionsPage />}
            {page === 'surgeries' && clinical && <SurgeriesPage />}
            {page === 'finance' && <FinancePage />}
            {page === 'followups' && <FollowupsPage />}
            {page === 'settings' && <SettingsPage onUpdate={loadSession} />}
          </main>
          <footer className="app-footer">
            <span>
              íris <i>·</i> Feito para olhar além.
            </span>
            <span>v0.1 · {session.demo ? 'Demonstração' : 'Workspace clínico'}</span>
          </footer>
        </div>
      </div>
      {toast && (
        <div
          className={`toast ${toast.error ? 'error' : ''}`}
          role={toast.error ? 'alert' : 'status'}
        >
          {toast.error ? <X size={18} /> : <CheckCircle2 size={18} />}
          <span>{toast.text}</span>
          <button
            className="icon-button"
            aria-label="Fechar aviso"
            onClick={() => setToast(undefined)}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </AppContext.Provider>
  )
}

function Login({ demo, onLogin }: { demo: boolean; onLogin: () => Promise<unknown> }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e?: FormEvent, demoLogin = false) {
    e?.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const r = await post<{ csrfToken: string }>('auth/login/', {
        username,
        password,
        demo: demoLogin,
      })
      setCsrf(r.csrfToken)
      await onLogin()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="login-page">
      <section className="login-art">
        <div className="login-brand">
          <img src="/iris.svg" alt="" />
          íris<span>OFTALMOLOGIA</span>
        </div>
        <div className="login-copy">
          <span className="eyebrow light">TECNOLOGIA A SERVIÇO DO CUIDADO</span>
          <h1>
            Um novo olhar.
            <br />
            Infinitas
            <br />
            <em>possibilidades.</em>
          </h1>
          <p>
            Seu consultório, sua jornada e cada detalhe
            <br />
            do cuidado. Em perfeita sintonia.
          </p>
        </div>
        <div className="iris-art">
          <div />
          <div />
          <div />
          <span />
        </div>
        <div className="login-art-footer">
          <span>DESENHADO PARA A SUA PRÁTICA</span>
          <Eye size={24} />
        </div>
      </section>
      <section className="login-form-area">
        <div className="login-form">
          <span className="welcome-icon">
            <Sparkles size={23} />
          </span>
          <h2>Bom ter você por aqui.</h2>
          <p>Entre no seu espaço e cuide do que importa.</p>
          <form onSubmit={submit}>
            <label className="field">
              <span>Usuário</span>
              <input
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                placeholder="Seu usuário de acesso"
              />
            </label>
            <label className="field">
              <span>Senha</span>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Sua senha"
              />
            </label>
            {error && <div className="form-error">{error}</div>}
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? (
                <LoaderCircle className="spin" size={18} />
              ) : (
                <>
                  Acessar meu consultório
                  <ArrowRight size={17} />
                </>
              )}
            </Button>
          </form>
          {demo && (
            <>
              <div className="login-or">
                <span />
                CONHEÇA A ÍRIS
                <span />
              </div>
              <Button
                className="demo-login"
                disabled={busy}
                onClick={() => void submit(undefined, true)}
              >
                Explorar demonstração
                <ArrowUpRightIcon />
              </Button>
              <small className="demo-caption">
                Um consultório completo, com dados inteiramente fictícios.
              </small>
            </>
          )}
          <div className="login-security">
            <ShieldCheck size={16} />
            Acesso protegido · Seu cuidado começa aqui
          </div>
        </div>
        <div className="login-footer">Íris · Um novo olhar para a oftalmologia.</div>
      </section>
    </div>
  )
}
function ArrowUpRightIcon() {
  return <ArrowRight size={17} />
}
