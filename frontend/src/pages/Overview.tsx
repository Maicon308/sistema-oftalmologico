import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  Images,
  MoreHorizontal,
  Plus,
  Sparkles,
  Users,
  Wallet,
  Scissors,
  MapPin,
  Phone,
  Mail,
  Pencil,
} from 'lucide-react'
import { post, patch, age, dateLabel, money, timeLabel, today } from '../api'
import {
  AddButton,
  Avatar,
  Badge,
  Button,
  Empty,
  Loading,
  Modal,
  PageHeading,
  Panel,
  RecordForm,
  SearchBox,
  Stat,
  options,
  useApp,
  useData,
} from '../ui'
import type { Field } from '../ui'
import type { Appointment, Charge, Dashboard, Patient, Surgery } from '../types'

export function AppointmentForm({ onClose, patient }: { onClose: () => void; patient?: string }) {
  const { patients, refresh, notify } = useApp()
  const fields: Field[] = [
    {
      name: 'patient',
      label: 'Paciente',
      required: true,
      full: true,
      options: patients.map((p) => ({ value: p.id, label: p.name })),
    },
    { name: 'starts_at', label: 'Data e horário', type: 'datetime-local', required: true },
    {
      name: 'kind',
      label: 'Tipo de atendimento',
      required: true,
      options: options(['Consulta', 'Retorno', 'Exame', 'Encaixe']),
    },
    {
      name: 'duration',
      label: 'Duração (minutos)',
      type: 'number',
      min: 5,
      max: 240,
      required: true,
    },
    { name: 'location', label: 'Local', required: true },
    { name: 'notes', label: 'Observações para a recepção', type: 'textarea', full: true },
  ]
  return (
    <RecordForm
      title="Novo agendamento"
      subtitle="Um próximo encontro, com tudo no lugar."
      fields={fields}
      defaults={{
        patient: patient || '',
        starts_at: `${today()}T14:00`,
        kind: 'Consulta',
        duration: 40,
        location: 'Consultório principal',
      }}
      onClose={onClose}
      submitLabel="Agendar atendimento"
      onSave={async (d) => {
        await post('appointments/', {
          ...d,
          starts_at: `${d.starts_at}:00-03:00`,
          duration: Number(d.duration),
        })
        refresh()
        notify('Atendimento agendado.')
      }}
    />
  )
}

export function AppointmentList({
  appointments,
  compact = false,
}: {
  appointments: Appointment[]
  compact?: boolean
}) {
  const { navigate, refresh, notify, session } = useApp()
  const [busy, setBusy] = useState<string>()
  const update = async (a: Appointment, status: string) => {
    if (busy) return
    setBusy(a.id)
    try {
      await patch(`appointments/${a.id}/`, { status })
      refresh()
      notify(status === 'waiting' ? 'Chegada registrada.' : 'Agenda atualizada.')
    } catch (e) {
      notify((e as Error).message, true)
    } finally {
      setBusy(undefined)
    }
  }
  if (!appointments.length)
    return (
      <Empty
        title="Um espaço livre na sua agenda"
        text="Agende um atendimento ou selecione outra data."
      />
    )
  return (
    <div className={`appointment-list ${compact ? 'compact' : ''}`}>
      {appointments.map((a, i) => (
        <div
          className={`appointment-row ${a.status === 'in_progress' ? 'current' : ''}`}
          key={a.id}
        >
          <div className="appointment-time">
            <strong>{timeLabel(a.starts_at)}</strong>
            <span>{a.duration} min</span>
          </div>
          <div className="timeline-marker">
            <i />
          </div>
          <Avatar name={a.patient_name} tone={i} />
          <div className="appointment-person">
            <button
              onClick={() =>
                navigate(session.user?.role === 'reception' ? 'patients' : 'clinical', a.patient)
              }
            >
              {a.patient_name}
            </button>
            <span>
              {a.kind}
              <i>·</i>
              {a.insurance}
            </span>
          </div>
          <Badge value={a.status} />
          {!compact && (
            <span className="appointment-location">
              <MapPin size={14} />
              {a.location}
            </span>
          )}
          <div className="appointment-action">
            {a.status === 'confirmed' ? (
              <Button
                variant="quiet"
                disabled={busy === a.id}
                onClick={() => void update(a, 'waiting')}
              >
                <Check size={15} />
                <span>Check-in</span>
              </Button>
            ) : session.user?.role !== 'reception' &&
              ['waiting', 'in_progress'].includes(a.status) ? (
              <Button
                variant={a.status === 'in_progress' ? 'primary small-button' : 'quiet'}
                onClick={async () => {
                  if (a.status === 'waiting') {
                    try {
                      await patch(`appointments/${a.id}/`, { status: 'in_progress' })
                      refresh()
                    } catch (e) {
                      notify((e as Error).message, true)
                      return
                    }
                  }
                  navigate('clinical', a.patient)
                }}
              >
                {a.status === 'in_progress' ? 'Continuar' : 'Atender'}
                <ArrowRight size={14} />
              </Button>
            ) : (
              <button
                className="icon-button"
                aria-label={`Ver ${a.patient_name}`}
                onClick={() =>
                  navigate(session.user?.role === 'reception' ? 'patients' : 'clinical', a.patient)
                }
              >
                <ArrowUpRight size={17} />
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

export function DashboardPage() {
  const { session, navigate } = useApp()
  const [newAppointment, setNewAppointment] = useState(false)
  const stats = useData<Dashboard>('dashboard/')
  const appointments = useData<Appointment[]>(`appointments/?date=${today()}`)
  const charges = useData<Charge[]>('charges/')
  const surgeries = useData<Surgery[]>(session.user?.role === 'reception' ? null : 'surgeries/')
  if (stats.loading) return <Loading />
  if (stats.error || !stats.data)
    return <Loading error={stats.error || 'Não foi possível carregar o painel.'} />
  const d = stats.data
  const scheduled = (appointments.data || []).filter((a) => a.status !== 'cancelled')
  const next =
    scheduled.find((a) => a.status === 'in_progress') ||
    scheduled.find((a) => a.status === 'waiting') ||
    scheduled.find((a) => a.status === 'confirmed')
  const revenue = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(`${d.date}T12:00:00`)
    date.setDate(date.getDate() - (6 - i))
    const key = date.toISOString().slice(0, 10)
    return {
      label: date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''),
      value: (charges.data || [])
        .filter((c) => c.status === 'paid' && c.paid_date === key)
        .reduce((s, c) => s + Number(c.amount), 0),
    }
  })
  const max = Math.max(...revenue.map((r) => r.value), 1)
  return (
    <>
      <PageHeading
        eyebrow={dateLabel(d.date, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }).toUpperCase()}
        title={`Olá, ${session.clinic?.doctor_name || session.user?.name}.`}
        subtitle="Um olhar para o seu dia. Mais tempo para os seus pacientes."
        actions={
          <>
            <Button onClick={() => navigate('agenda')}>
              <CalendarDays size={17} />
              Ver agenda
            </Button>
            <AddButton onClick={() => setNewAppointment(true)}>Novo agendamento</AddButton>
          </>
        }
      />
      <div className="stats-grid">
        <Stat
          label="Atendimentos hoje"
          value={d.appointments.toString().padStart(2, '0')}
          detail={
            <>
              <span className="mini-dot" />
              {d.completed} concluídos · {d.waiting} na recepção
            </>
          }
          icon={<CalendarDays size={20} />}
          onClick={() => navigate('agenda')}
        />
        <Stat
          label="Pacientes em cuidado"
          value={d.patients}
          detail="Vínculos que fazem a diferença"
          icon={<Users size={20} />}
          onClick={() => navigate('patients')}
        />
        <Stat
          label="Recebido neste mês"
          value={money(d.revenue)}
          detail="Recebimentos confirmados"
          icon={<Wallet size={20} />}
          onClick={() => navigate('finance')}
        />
        <Stat
          label="Cirurgias planejadas"
          value={String(d.surgeries ?? 0).padStart(2, '0')}
          detail="Cada detalhe, antes do próximo passo"
          icon={<Scissors size={20} />}
          tone="sage"
          onClick={() => navigate(session.user?.role === 'reception' ? 'agenda' : 'surgeries')}
        />
      </div>
      <div className="dashboard-layout">
        <div className="dashboard-left">
          <Panel
            title="Sua agenda de hoje"
            subtitle={`${scheduled.length} encontros para fazer a diferença`}
            action={
              <button className="text-button" onClick={() => navigate('agenda')}>
                Agenda completa
                <ArrowUpRight size={16} />
              </button>
            }
          >
            <div className="agenda-legend">
              <span>
                <i className="dot green" />
                Confirmado
              </span>
              <span>
                <i className="dot orange" />
                Na recepção
              </span>
              <span>
                <i className="dot dark" />
                Em atendimento
              </span>
              <span className="today-label">
                HOJE, {dateLabel(d.date, { day: '2-digit', month: 'short' }).toUpperCase()}
              </span>
            </div>
            {appointments.loading ? (
              <Loading />
            ) : appointments.error ? (
              <Loading error={appointments.error} />
            ) : (
              <AppointmentList appointments={scheduled.slice(0, 7)} compact />
            )}
            <div className="panel-bottom">
              <span>
                <Clock3 size={14} />
                Uma agenda organizada. Um cuidado mais próximo.
              </span>
              <button
                className="icon-button"
                aria-label="Novo agendamento"
                onClick={() => setNewAppointment(true)}
              >
                <Plus size={18} />
              </button>
            </div>
          </Panel>
          <Panel
            title="O pulso do seu consultório"
            subtitle="Recebimentos confirmados nos últimos 7 dias"
            action={
              <button className="text-button" onClick={() => navigate('finance')}>
                Financeiro
                <ArrowUpRight size={16} />
              </button>
            }
          >
            <div className="revenue-body">
              <div className="revenue-summary">
                <small>TOTAL NO PERÍODO</small>
                <strong>{money(revenue.reduce((s, r) => s + r.value, 0))}</strong>
                <span>
                  <span className="mini-dot" />
                  Dados do seu financeiro
                </span>
                <div className="revenue-caption">
                  Clareza para planejar.
                  <br />
                  Tranquilidade para cuidar.
                </div>
              </div>
              <div className="bar-chart" aria-label="Recebimentos dos últimos sete dias">
                {revenue.map((r, i) => (
                  <div className="bar-col" key={i}>
                    <div className="bar-track">
                      <div
                        className={`bar ${i === 6 ? 'highlight' : ''}`}
                        style={{ height: `${Math.max(3, (r.value / max) * 100)}%` }}
                        title={`${r.label}: ${money(r.value)}`}
                      >
                        <span>{money(r.value)}</span>
                      </div>
                    </div>
                    <small>{r.label}</small>
                  </div>
                ))}
              </div>
            </div>
          </Panel>
        </div>
        <div className="dashboard-right">
          <section className="focus-card">
            <div className="focus-top">
              <span>
                <span className="live-dot" />
                SEU PRÓXIMO OLHAR
              </span>
              <Eye size={21} />
            </div>
            {next ? (
              <>
                <Avatar name={next.patient_name} size="large" />
                <h2>{next.patient_name}</h2>
                <p>
                  {next.kind} · {timeLabel(next.starts_at)} · {next.insurance}
                </p>
                <div className="focus-divider" />
                <div className="focus-detail">
                  <span>Um cuidado conectado</span>
                  <small>Histórico, exames e evolução em uma só tela.</small>
                </div>
                <Button
                  onClick={() =>
                    navigate(
                      session.user?.role === 'reception' ? 'patients' : 'clinical',
                      next.patient,
                    )
                  }
                >
                  Abrir cockpit clínico
                  <ArrowRight size={17} />
                </Button>
              </>
            ) : (
              <>
                <h2>Tempo para respirar.</h2>
                <p>Todos os atendimentos do dia estão em dia.</p>
                <Button onClick={() => setNewAppointment(true)}>
                  Novo agendamento
                  <Plus size={17} />
                </Button>
              </>
            )}
          </section>
          <Panel
            title="No seu radar"
            action={<Sparkles size={17} className="muted" />}
            className="radar-panel"
          >
            {[
              {
                icon: Images,
                title: 'Exames para laudar',
                text: 'Resultados aguardando seu olhar',
                count: d.exams_pending || 0,
                page: 'exams',
                color: 'lavender',
              },
              {
                icon: HeartIcon,
                title: 'Acompanhamentos',
                text: 'Hora de retomar o cuidado',
                count: d.followups,
                page: 'followups',
                color: 'peach',
              },
              {
                icon: Wallet,
                title: 'Valores a receber',
                text: money(d.receivable),
                count: null,
                page: 'finance',
                color: 'mint',
              },
            ]
              .filter((r) => session.user?.role !== 'reception' || r.page !== 'exams')
              .map((r) => (
                <button className="radar-row" key={r.title} onClick={() => navigate(r.page)}>
                  <span className={`radar-icon ${r.color}`}>
                    <r.icon size={19} />
                  </span>
                  <span>
                    <strong>{r.title}</strong>
                    <small>{r.text}</small>
                  </span>
                  {r.count !== null ? (
                    <b>{r.count.toString().padStart(2, '0')}</b>
                  ) : (
                    <ChevronRight size={16} />
                  )}
                </button>
              ))}
          </Panel>
          <Panel
            title="Próxima cirurgia"
            action={<Scissors size={17} className="muted" />}
            className="next-surgery"
          >
            {surgeries.data?.filter((s) => s.status !== 'completed')[0] ? (
              (() => {
                const s = surgeries.data!.filter((s) => s.status !== 'completed')[0]
                return (
                  <>
                    <div className="surgery-mini-date">
                      <strong>{dateLabel(s.scheduled_at, { day: '2-digit' })}</strong>
                      <span>
                        {dateLabel(s.scheduled_at, { month: 'short' }).toUpperCase()}
                        <small>{timeLabel(s.scheduled_at)}</small>
                      </span>
                      <Badge value={s.status} />
                    </div>
                    <h3>{s.patient_name}</h3>
                    <p>
                      {s.procedure} · {s.eye}
                    </p>
                    <span className="location">
                      <MapPin size={14} />
                      {s.hospital}
                    </span>
                    <button className="text-button" onClick={() => navigate('surgeries')}>
                      Conferir planejamento
                      <ArrowRight size={15} />
                    </button>
                  </>
                )
              })()
            ) : (
              <p className="muted">Sem cirurgias disponíveis para este perfil.</p>
            )}
          </Panel>
        </div>
      </div>
      {newAppointment && <AppointmentForm onClose={() => setNewAppointment(false)} />}
    </>
  )
}
function HeartIcon({ size = 19 }: { size?: number }) {
  return <Users size={size} />
}

export function AgendaPage() {
  const { refresh, notify } = useApp()
  const [date, setDate] = useState(today())
  const [filter, setFilter] = useState('all')
  const [newAppointment, setNewAppointment] = useState(false)
  const [manage, setManage] = useState<Appointment>()
  const { data, error, loading } = useData<Appointment[]>(`appointments/?date=${date}`)
  const shift = (delta: number) => {
    const d = new Date(`${date}T12:00:00`)
    d.setDate(d.getDate() + delta)
    setDate(d.toISOString().slice(0, 10))
  }
  const rows = (data || []).filter((a) => filter === 'all' || a.status === filter)
  return (
    <>
      <PageHeading
        eyebrow="TEMPO BEM CUIDADO"
        title="Agenda"
        subtitle="Cada encontro tem seu tempo. Organize o seu com leveza."
        actions={<AddButton onClick={() => setNewAppointment(true)}>Novo agendamento</AddButton>}
      />
      <Panel>
        <div className="toolbar">
          <div className="date-navigation">
            <Button onClick={() => shift(-1)} title="Dia anterior">
              <ChevronLeft size={17} />
            </Button>
            <input
              aria-label="Data da agenda"
              type="date"
              value={date}
              onChange={(e) => {
                if (e.target.value) setDate(e.target.value)
              }}
            />
            <Button onClick={() => shift(1)} title="Próximo dia">
              <ChevronRight size={17} />
            </Button>
            <Button variant="quiet" onClick={() => setDate(today())}>
              Hoje
            </Button>
          </div>
          <div className="segmented">
            {[
              { v: 'all', l: 'Todos' },
              { v: 'waiting', l: 'Na recepção' },
              { v: 'confirmed', l: 'Confirmados' },
              { v: 'completed', l: 'Concluídos' },
            ].map((f) => (
              <button
                className={filter === f.v ? 'selected' : ''}
                key={f.v}
                onClick={() => setFilter(f.v)}
              >
                {f.l}
              </button>
            ))}
          </div>
        </div>
        <div className="agenda-day-heading">
          <h2>{dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          <span>{rows.length} atendimentos</span>
        </div>
        {loading ? (
          <Loading />
        ) : error ? (
          <Loading error={error} />
        ) : (
          <AppointmentList appointments={rows} />
        )}
        <div className="appointment-management">
          {rows.map((a) => (
            <button className="text-button" key={a.id} onClick={() => setManage(a)}>
              <MoreHorizontal size={15} />
              {timeLabel(a.starts_at)} · Gerenciar
            </button>
          ))}
        </div>
      </Panel>
      {newAppointment && <AppointmentForm onClose={() => setNewAppointment(false)} />}{' '}
      {manage && (
        <RecordForm
          title={`Atendimento · ${manage.patient_name}`}
          subtitle="Atualize o fluxo ou remarque o horário."
          defaults={{
            ...manage,
            starts_at: new Date(new Date(manage.starts_at).getTime() - 3 * 3600000)
              .toISOString()
              .slice(0, 16),
          }}
          fields={[
            { name: 'starts_at', label: 'Data e horário', type: 'datetime-local', required: true },
            {
              name: 'duration',
              label: 'Duração (min)',
              type: 'number',
              min: 5,
              max: 240,
              required: true,
            },
            {
              name: 'status',
              label: 'Status',
              options: [
                { value: 'confirmed', label: 'Confirmado' },
                { value: 'waiting', label: 'Na recepção' },
                { value: 'in_progress', label: 'Em atendimento' },
                { value: 'completed', label: 'Concluído' },
                { value: 'cancelled', label: 'Cancelado' },
              ],
              required: true,
            },
            { name: 'notes', label: 'Observações', type: 'textarea', full: true },
          ]}
          onClose={() => setManage(undefined)}
          onSave={async (d) => {
            await patch(`appointments/${manage.id}/`, {
              ...d,
              starts_at: `${d.starts_at}:00-03:00`,
              duration: Number(d.duration),
            })
            refresh()
            notify('Atendimento atualizado.')
          }}
        />
      )}
    </>
  )
}

export function PatientsPage() {
  const { patients, navigate, refresh, notify, session } = useApp()
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Patient | null | undefined>()
  const [details, setDetails] = useState<Patient>()
  const [insurance, setInsurance] = useState('all')
  const [schedule, setSchedule] = useState<string>()
  const rows = patients.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) &&
      (insurance === 'all' || p.insurance === insurance),
  )
  const fields: Field[] = [
    { name: 'name', label: 'Nome completo', required: true, full: true },
    { name: 'birth_date', label: 'Nascimento', type: 'date', required: true },
    { name: 'phone', label: 'Telefone', type: 'tel' },
    { name: 'email', label: 'E-mail', type: 'email' },
    { name: 'insurance', label: 'Convênio / particular', required: true },
    {
      name: 'source',
      label: 'Origem',
      options: options(['Indicação', 'Google', 'Instagram', 'Outros']),
    },
    {
      name: 'contact_consent',
      label: 'Paciente autorizou contato de acompanhamento',
      type: 'checkbox',
      full: true,
    },
  ]
  return (
    <>
      <PageHeading
        eyebrow="PESSOAS, ANTES DE TUDO"
        title="Pacientes"
        subtitle="Cada história merece um cuidado que acompanha."
        actions={<AddButton onClick={() => setEditing(null)}>Novo paciente</AddButton>}
      />
      <Panel>
        <div className="toolbar">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Buscar por nome do paciente…"
          />
          <div className="toolbar-right">
            <span className="muted">{rows.length} pacientes</span>
            <select
              aria-label="Filtrar por convênio"
              value={insurance}
              onChange={(e) => setInsurance(e.target.value)}
            >
              <option value="all">Todos os convênios</option>
              {Array.from(new Set(patients.map((p) => p.insurance))).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Paciente</th>
                <th>Idade</th>
                <th>Convênio</th>
                <th>Contato</th>
                <th>Acompanhamento</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((p, i) => (
                <tr key={p.id}>
                  <td>
                    <button className="person-cell" onClick={() => setDetails(p)}>
                      <Avatar name={p.name} tone={i} />
                      <span>
                        <strong>{p.name}</strong>
                        <small>Desde {new Date().getFullYear()}</small>
                      </span>
                    </button>
                  </td>
                  <td>{age(p.birth_date)} anos</td>
                  <td>
                    <span className="neutral-tag">{p.insurance}</span>
                  </td>
                  <td>{p.phone || 'Não informado'}</td>
                  <td>
                    <div className="tags">
                      {(p.tags || []).map((t) => (
                        <span key={t}>{t}</span>
                      ))}
                      {!(p.tags || []).length && <span>Geral</span>}
                    </div>
                  </td>
                  <td>
                    <button
                      className="text-button"
                      onClick={() =>
                        navigate(session.user?.role === 'reception' ? 'agenda' : 'clinical', p.id)
                      }
                    >
                      {session.user?.role === 'reception' ? 'Ver agenda' : 'Abrir prontuário'}
                      <ArrowUpRight size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <Empty
            title="Nenhum paciente encontrado"
            text="Tente outro nome ou cadastre um novo paciente."
          />
        )}
      </Panel>
      {editing !== undefined && (
        <RecordForm
          title={editing ? 'Editar paciente' : 'Novo paciente'}
          subtitle="Comece uma nova história de cuidado."
          fields={fields}
          defaults={editing ? { ...editing } : { insurance: 'Particular', source: 'Indicação' }}
          onClose={() => setEditing(undefined)}
          onSave={async (d) => {
            if (editing) await patch(`patients/${editing.id}/`, d)
            else await post('patients/', d)
            refresh()
            notify(editing ? 'Cadastro atualizado.' : 'Paciente cadastrado.')
          }}
        />
      )}
      {details && (
        <Modal title="Dados do paciente" onClose={() => setDetails(undefined)}>
          <div className="patient-detail">
            <Avatar name={details.name} size="large" />
            <h2>{details.name}</h2>
            <p>
              {age(details.birth_date)} anos · {dateLabel(details.birth_date)} · {details.insurance}
            </p>
            <div>
              <Phone size={16} />
              {details.phone || 'Telefone não informado'}
            </div>
            <div>
              <Mail size={16} />
              {details.email || 'E-mail não informado'}
            </div>
            <p className="muted">
              Origem: {details.source} · Contato:{' '}
              {details.contact_consent ? 'autorizado' : 'sem autorização registrada'}
            </p>
          </div>
          <div className="modal-footer">
            <Button
              onClick={() => {
                setEditing(details)
                setDetails(undefined)
              }}
            >
              <Pencil size={16} />
              Editar cadastro
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setSchedule(details.id)
                setDetails(undefined)
              }}
            >
              <CalendarDays size={16} />
              Agendar
            </Button>
          </div>
        </Modal>
      )}
      {schedule && <AppointmentForm patient={schedule} onClose={() => setSchedule(undefined)} />}
    </>
  )
}
