import { useState } from 'react'
import {
  ArrowDownToLine,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  MapPin,
  Pencil,
  Scissors,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { dateLabel, money, patch, post, timeLabel, today } from '../api'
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
  type Field,
} from '../ui'
import type { Charge, FollowUp, Surgery } from '../types'

const checklistLabels: Record<string, string> = {
  biometry: 'Biometria',
  microscopy: 'Microscopia',
  clearance: 'Risco cirúrgico',
  consent: 'Consentimento registrado',
}
export function SurgeriesPage() {
  const { patients, refresh, notify } = useApp()
  const { data, error, loading } = useData<Surgery[]>('surgeries/')
  const [editing, setEditing] = useState<Surgery | null | undefined>()
  const [filter, setFilter] = useState('all')
  const [details, setDetails] = useState<Surgery>()
  const [busy, setBusy] = useState(false)
  const fields: Field[] = [
    {
      name: 'patient',
      label: 'Paciente',
      required: true,
      full: true,
      options: patients.map((p) => ({ value: p.id, label: p.name })),
    },
    { name: 'procedure', label: 'Procedimento', required: true, full: true },
    { name: 'eye', label: 'Olho', required: true, options: options(['OD', 'OE']) },
    { name: 'scheduled_at', label: 'Data e horário', type: 'datetime-local', required: true },
    { name: 'hospital', label: 'Hospital / centro cirúrgico', required: true },
    { name: 'team', label: 'Equipe' },
    { name: 'lens_model', label: 'Lente · marca / modelo' },
    { name: 'lens_power', label: 'Potência da LIO (D)', type: 'number', step: '0.25' },
    { name: 'lens_serial', label: 'Número de série' },
    {
      name: 'formula',
      label: 'Fórmula utilizada externamente',
      hint: 'Registro do cálculo externo; não calcula Barrett, Kane ou Haigis.',
    },
    { name: 'target_refraction', label: 'Refração alvo (D)', type: 'number', step: '0.01' },
    { name: 'residual_refraction', label: 'Refração residual (D)', type: 'number', step: '0.01' },
  ]
  const rows = (data || []).filter((s) => filter === 'all' || s.status === filter)
  async function update(s: Surgery, values: Partial<Surgery>) {
    if (busy) return
    setBusy(true)
    try {
      const result = await patch<Surgery>(`surgeries/${s.id}/`, values)
      if (details) setDetails(result)
      refresh()
      notify('Planejamento cirúrgico atualizado.')
    } catch (e) {
      notify((e as Error).message, true)
    } finally {
      setBusy(false)
    }
  }
  const outcomes = (data || []).filter(
    (s) =>
      s.status === 'completed' && s.target_refraction !== null && s.residual_refraction !== null,
  )
  const meanError = outcomes.length
    ? outcomes.reduce(
        (a, s) => a + Math.abs(Number(s.target_refraction) - Number(s.residual_refraction)),
        0,
      ) / outcomes.length
    : null
  return (
    <>
      <PageHeading
        eyebrow="PRECISÃO EM CADA ETAPA"
        title="Jornada cirúrgica"
        subtitle="Do planejamento ao resultado. Seu cuidado acompanha cada passo."
        actions={<AddButton onClick={() => setEditing(null)}>Planejar cirurgia</AddButton>}
      />
      <div className="stats-grid three">
        <Stat
          label="Em planejamento"
          value={(data || []).filter((s) => s.status === 'planned').length}
          detail="Preparação e documentação"
          icon={<ClipboardList size={20} />}
          onClick={() => setFilter('planned')}
        />
        <Stat
          label="Prontas para o próximo passo"
          value={(data || []).filter((s) => s.status === 'ready').length}
          detail="Checklist completo"
          icon={<CheckCircle2 size={20} />}
          tone="sage"
          onClick={() => setFilter('ready')}
        />
        <Stat
          label="Erro refrativo absoluto médio"
          value={meanError === null ? '—' : `${meanError.toFixed(2)} D`}
          detail={`${outcomes.length} resultados pós-operatórios registrados`}
          icon={<TrendingUp size={20} />}
          onClick={() => setFilter('completed')}
        />
      </div>
      <div className="section-toolbar">
        <h2>Planejamento cirúrgico</h2>
        <div className="segmented">
          {[
            { v: 'all', l: 'Todas' },
            { v: 'planned', l: 'Planejadas' },
            { v: 'ready', l: 'Preparadas' },
            { v: 'completed', l: 'Realizadas' },
          ].map((f) => (
            <button
              key={f.v}
              className={filter === f.v ? 'selected' : ''}
              onClick={() => setFilter(f.v)}
            >
              {f.l}
            </button>
          ))}
        </div>
      </div>
      {loading ? (
        <Loading />
      ) : error ? (
        <Loading error={error} />
      ) : (
        <div className="surgery-grid">
          {rows.map((s, i) => {
            const count = Object.values(s.checklist).filter(Boolean).length
            return (
              <Panel key={s.id} className="surgery-card">
                <div className="surgery-card-top">
                  <span className="surgery-date">
                    <CalendarDays size={16} />
                    {dateLabel(s.scheduled_at, { day: '2-digit', month: 'short' })} ·{' '}
                    {timeLabel(s.scheduled_at)}
                  </span>
                  <Badge value={s.status} />
                </div>
                <div className="surgery-patient">
                  <Avatar name={s.patient_name} tone={i} />
                  <div>
                    <h3>{s.patient_name}</h3>
                    <p>
                      {s.procedure} <span className="neutral-tag">{s.eye}</span>
                    </p>
                  </div>
                </div>
                <div className="surgery-location">
                  <MapPin size={15} />
                  {s.hospital}
                </div>
                <div className="checklist-progress">
                  <span>Preparação pré-operatória</span>
                  <b>{count}/4</b>
                </div>
                <div className="progress-track">
                  <span style={{ width: `${count * 25}%` }} />
                </div>
                <div className="checklist">
                  {Object.entries(checklistLabels).map(([key, label]) => (
                    <label key={key}>
                      <input
                        type="checkbox"
                        checked={!!s.checklist[key]}
                        disabled={busy || s.status === 'completed'}
                        onChange={(e) =>
                          void update(s, {
                            checklist: { ...s.checklist, [key]: e.target.checked },
                            status: 'planned',
                          })
                        }
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
                <div className="surgery-card-bottom">
                  <span>
                    <Scissors size={14} />
                    {s.lens_model || 'LIO a definir'}
                  </span>
                  <button className="text-button" onClick={() => setDetails(s)}>
                    Ver dossiê
                    <ArrowRight size={15} />
                  </button>
                </div>
              </Panel>
            )
          })}
        </div>
      )}
      {!loading && !rows.length && (
        <Empty
          title="Nenhuma cirurgia neste filtro"
          text="Organize o próximo procedimento e acompanhe sua preparação."
        />
      )}
      {editing !== undefined && (
        <RecordForm
          title={editing ? 'Editar planejamento' : 'Planejar cirurgia'}
          subtitle="Registre as escolhas médicas e os dados do procedimento."
          fields={fields}
          defaults={
            editing
              ? {
                  ...editing,
                  scheduled_at: new Date(new Date(editing.scheduled_at).getTime() - 3 * 3600000)
                    .toISOString()
                    .slice(0, 16),
                }
              : { eye: 'OD', scheduled_at: `${today()}T08:00` }
          }
          onClose={() => setEditing(undefined)}
          onSave={async (d) => {
            const payload = {
              ...d,
              scheduled_at: `${d.scheduled_at}:00-03:00`,
              lens_power: d.lens_power || null,
              target_refraction: d.target_refraction || null,
              residual_refraction: d.residual_refraction || null,
            }
            if (editing) await patch(`surgeries/${editing.id}/`, payload)
            else await post('surgeries/', payload)
            refresh()
            notify('Planejamento salvo.')
          }}
        />
      )}
      {details && (
        <Modal
          title={`Dossiê · ${details.patient_name}`}
          subtitle={`${details.procedure} · ${details.eye}`}
          onClose={() => setDetails(undefined)}
        >
          <div className="dossier">
            <div className="dossier-status">
              <Badge value={details.status} />
              <span>
                {dateLabel(details.scheduled_at)} · {timeLabel(details.scheduled_at)}
              </span>
            </div>
            <dl>
              {[
                ['Local', details.hospital],
                ['Equipe', details.team],
                ['Lente', details.lens_model],
                ['Potência', details.lens_power ? `${details.lens_power} D` : ''],
                ['Número de série', details.lens_serial],
                ['Fórmula externa', details.formula],
                [
                  'Alvo / residual',
                  `${details.target_refraction ?? '—'} D / ${details.residual_refraction ?? '—'} D`,
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value || 'Não informado'}</dd>
                </div>
              ))}
            </dl>
            <div className="notice">
              <ShieldCheck size={18} />
              <span>
                O checklist registra conferência manual. Consentimentos assinados e cálculos
                biométricos devem ser verificados nos documentos de origem.
              </span>
            </div>
          </div>
          <div className="modal-footer">
            <Button
              onClick={() => {
                setEditing(details)
                setDetails(undefined)
              }}
            >
              <Pencil size={15} />
              Editar
            </Button>
            {details.status !== 'completed' && (
              <Button
                variant="primary"
                disabled={busy || Object.values(details.checklist).filter(Boolean).length !== 4}
                onClick={() =>
                  void update(details, {
                    status: details.status === 'ready' ? 'completed' : 'ready',
                  })
                }
              >
                <Check size={16} />
                {details.status === 'ready' ? 'Registrar como realizada' : 'Marcar como preparada'}
              </Button>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}

export function FinancePage() {
  const { patients, refresh, notify } = useApp()
  const { data, loading, error } = useData<Charge[]>('charges/')
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [paying, setPaying] = useState<Charge>()
  const [editing, setEditing] = useState<Charge>()
  const total = (status: string) =>
    (data || []).filter((c) => c.status === status).reduce((sum, c) => sum + Number(c.amount), 0)
  const rows = (data || []).filter(
    (c) =>
      (filter === 'all' || c.status === filter) &&
      `${c.patient_name} ${c.description} ${c.payer}`.toLowerCase().includes(search.toLowerCase()),
  )
  const fields: Field[] = [
    {
      name: 'patient',
      label: 'Paciente',
      required: true,
      full: true,
      options: patients.map((p) => ({ value: p.id, label: p.name })),
    },
    { name: 'description', label: 'Descrição do recebível', required: true, full: true },
    {
      name: 'amount',
      label: 'Valor (R$)',
      type: 'number',
      step: '0.01',
      min: 0.01,
      required: true,
    },
    { name: 'due_date', label: 'Vencimento', type: 'date', required: true },
    { name: 'payer', label: 'Pagador / hospital / convênio', required: true },
    {
      name: 'method',
      label: 'Forma de pagamento',
      required: true,
      options: options(['Pix', 'Cartão', 'Dinheiro', 'Convênio']),
    },
    {
      name: 'status',
      label: 'Situação',
      required: true,
      options: [
        { value: 'pending', label: 'Pendente' },
        { value: 'paid', label: 'Recebido' },
        { value: 'denied', label: 'Glosa' },
      ],
    },
  ]
  return (
    <>
      <PageHeading
        eyebrow="CLAREZA PARA CRESCER"
        title="Financeiro"
        subtitle="Recebimentos, repasses e convênios sob um olhar mais claro."
        actions={
          <>
            <a
              className="button"
              href={`/api/charges/export/${filter === 'all' ? '' : `?status=${filter}`}`}
            >
              <ArrowDownToLine size={17} />
              Exportar CSV
            </a>
            <AddButton onClick={() => setCreating(true)}>Novo recebível</AddButton>
          </>
        }
      />
      <div className="stats-grid three">
        <Stat
          label="Total recebido"
          value={money(total('paid'))}
          detail="Todos os recebimentos registrados"
          icon={<Wallet size={21} />}
          tone="sage"
          onClick={() => setFilter('paid')}
        />
        <Stat
          label="Valores a receber"
          value={money(total('pending'))}
          detail="Consultas, exames e repasses"
          icon={<CalendarDays size={21} />}
          onClick={() => setFilter('pending')}
        />
        <Stat
          label="Glosas em acompanhamento"
          value={money(total('denied'))}
          detail="Conciliação com as operadoras"
          icon={<ClipboardList size={21} />}
          onClick={() => setFilter('denied')}
        />
      </div>
      <Panel>
        <div className="toolbar">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Buscar paciente, descrição ou pagador…"
          />
          <div className="segmented">
            {[
              { v: 'all', l: 'Todos' },
              { v: 'pending', l: 'A receber' },
              { v: 'paid', l: 'Recebidos' },
              { v: 'denied', l: 'Glosas' },
            ].map((f) => (
              <button
                key={f.v}
                className={filter === f.v ? 'selected' : ''}
                onClick={() => setFilter(f.v)}
              >
                {f.l}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <Loading />
        ) : error ? (
          <Loading error={error} />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Paciente / descrição</th>
                  <th>Pagador</th>
                  <th>Vencimento</th>
                  <th>Valor</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div className="table-two-lines">
                        <strong>{c.patient_name}</strong>
                        <small>{c.description}</small>
                      </div>
                    </td>
                    <td>
                      {c.payer}
                      <small className="table-subline">{c.method}</small>
                    </td>
                    <td>{dateLabel(c.due_date)}</td>
                    <td>
                      <strong className="amount">{money(c.amount)}</strong>
                    </td>
                    <td>
                      <Badge value={c.status} />
                    </td>
                    <td>
                      <div className="row-actions">
                        {c.status !== 'paid' && (
                          <button className="text-button" onClick={() => setPaying(c)}>
                            <Check size={15} />
                            Receber
                          </button>
                        )}
                        <button
                          className="icon-button"
                          aria-label={`Editar recebível de ${c.patient_name}`}
                          onClick={() => setEditing(c)}
                        >
                          <Pencil size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && !rows.length && <Empty title="Nenhum lançamento encontrado" />}
        <div className="panel-bottom">
          <span>{rows.length} lançamentos neste filtro</span>
          <strong>{money(rows.reduce((s, c) => s + Number(c.amount), 0))}</strong>
        </div>
      </Panel>
      <div className="subtle-note">
        <ClipboardList size={15} />
        Gestão interna de recebíveis. Emissão NFS-e e exportação TISS dependem de integrações.
      </div>
      {(creating || editing) && (
        <RecordForm
          title={editing ? 'Editar recebível' : 'Novo recebível'}
          fields={fields}
          defaults={
            editing
              ? { ...editing }
              : { due_date: today(), payer: 'Particular', method: 'Pix', status: 'pending' }
          }
          onClose={() => {
            setCreating(false)
            setEditing(undefined)
          }}
          onSave={async (d) => {
            if (editing) await patch(`charges/${editing.id}/`, d)
            else await post('charges/', d)
            refresh()
            notify('Recebível salvo.')
          }}
        />
      )}
      {paying && (
        <RecordForm
          title="Registrar recebimento"
          subtitle={`${paying.patient_name} · ${money(paying.amount)}`}
          fields={[
            { name: 'paid_date', label: 'Data do recebimento', type: 'date', required: true },
            {
              name: 'method',
              label: 'Forma de pagamento',
              required: true,
              options: options(['Pix', 'Cartão', 'Dinheiro', 'Convênio']),
            },
          ]}
          defaults={{ paid_date: today(), method: paying.method }}
          onClose={() => setPaying(undefined)}
          submitLabel="Confirmar recebimento"
          onSave={async (d) => {
            await patch(`charges/${paying.id}/`, { ...d, status: 'paid' })
            refresh()
            notify('Recebimento registrado.')
          }}
        />
      )}
    </>
  )
}

export function FollowupsPage() {
  const { patients, refresh, notify, navigate } = useApp()
  const { data, error, loading } = useData<FollowUp[]>('followups/')
  const [filter, setFilter] = useState('pending')
  const [creating, setCreating] = useState(false)
  const [selected, setSelected] = useState<FollowUp>()
  const [busy, setBusy] = useState(false)
  const rows = (data || []).filter((f) => filter === 'all' || f.status === filter)
  return (
    <>
      <PageHeading
        eyebrow="CUIDADO QUE CONTINUA"
        title="Relacionamento"
        subtitle="A proximidade se constrói em cada retorno, lembrete e acompanhamento."
        actions={<AddButton onClick={() => setCreating(true)}>Novo acompanhamento</AddButton>}
      />
      <div className="relationship-banner">
        <div>
          <span className="eyebrow">PRESENÇA ALÉM DA CONSULTA</span>
          <h2>
            O próximo cuidado começa
            <br />
            com uma lembrança.
          </h2>
          <p>Organize retornos e acompanhe cada paciente no tempo certo.</p>
        </div>
        <div className="relationship-count">
          <strong>
            {(data || [])
              .filter((f) => f.status === 'pending')
              .length.toString()
              .padStart(2, '0')}
          </strong>
          <span>
            oportunidades de
            <br />
            retomar o cuidado
          </span>
        </div>
        <div className="relationship-decoration" />
      </div>
      <Panel
        title="Fila de acompanhamento"
        subtitle="Contatos realizados pela equipe, com registro no sistema."
        action={
          <div className="segmented">
            {[
              { v: 'pending', l: 'Pendentes' },
              { v: 'contacted', l: 'Contatados' },
              { v: 'scheduled', l: 'Agendados' },
              { v: 'all', l: 'Todos' },
            ].map((f) => (
              <button
                key={f.v}
                onClick={() => setFilter(f.v)}
                className={filter === f.v ? 'selected' : ''}
              >
                {f.l}
              </button>
            ))}
          </div>
        }
      >
        {loading ? (
          <Loading />
        ) : error ? (
          <Loading error={error} />
        ) : (
          <div className="followup-list">
            {rows.map((f, i) => (
              <div className="followup-row" key={f.id}>
                <Avatar name={f.patient_name} tone={i} />
                <div className="followup-patient">
                  <h3>{f.patient_name}</h3>
                  <span>
                    {f.kind}
                    <i>·</i>
                    {dateLabel(f.due_date)}
                  </span>
                </div>
                <span className={`consent-tag ${f.contact_consent ? 'yes' : ''}`}>
                  <ShieldCheck size={14} />
                  {f.contact_consent ? 'Contato autorizado' : 'Verificar consentimento'}
                </span>
                <Badge value={f.status} />
                <Button variant="quiet" onClick={() => setSelected(f)}>
                  Ver acompanhamento
                  <ArrowRight size={15} />
                </Button>
              </div>
            ))}
          </div>
        )}
        {!loading && !rows.length && (
          <Empty title="Tudo em dia por aqui" text="Nenhum acompanhamento neste filtro." />
        )}
      </Panel>
      {creating && (
        <RecordForm
          title="Novo acompanhamento"
          fields={[
            {
              name: 'patient',
              label: 'Paciente',
              required: true,
              full: true,
              options: patients.map((p) => ({ value: p.id, label: p.name })),
            },
            {
              name: 'kind',
              label: 'Tipo',
              required: true,
              options: options([
                'Retorno anual',
                'Retorno semestral',
                'Pós-operatório',
                'Revisão de lentes',
                'Outro',
              ]),
            },
            { name: 'due_date', label: 'Data de acompanhamento', type: 'date', required: true },
            {
              name: 'message',
              label: 'Rascunho da mensagem / observação',
              type: 'textarea',
              full: true,
            },
          ]}
          defaults={{ due_date: today(), kind: 'Retorno anual' }}
          onClose={() => setCreating(false)}
          onSave={async (d) => {
            await post('followups/', d)
            refresh()
            notify('Acompanhamento adicionado à fila.')
          }}
        />
      )}
      {selected && (
        <Modal
          title={`Acompanhar · ${selected.patient_name}`}
          subtitle={`${selected.kind} · ${dateLabel(selected.due_date)}`}
          onClose={() => setSelected(undefined)}
        >
          <div className="followup-detail">
            <div className="message-preview">
              {selected.message || 'Nenhuma mensagem preparada.'}
            </div>
            <div className="notice">
              <ShieldCheck size={18} />
              <span>
                {selected.contact_consent
                  ? 'Contato autorizado no cadastro.'
                  : 'Confirme e registre a autorização de contato antes de abordar o paciente.'}{' '}
                O sistema não envia esta mensagem automaticamente.
              </span>
            </div>
            <div className="followup-tools">
              <Button
                disabled={!selected.message}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(selected.message)
                    notify('Mensagem copiada.')
                  } catch {
                    notify('Não foi possível acessar a área de transferência.', true)
                  }
                }}
              >
                <Copy size={15} />
                Copiar rascunho
              </Button>
              <Button
                onClick={() => {
                  setSelected(undefined)
                  navigate('agenda', selected.patient)
                }}
              >
                <CalendarDays size={15} />
                Abrir agenda
              </Button>
            </div>
          </div>
          <div className="modal-footer">
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await patch(`followups/${selected.id}/`, { status: 'scheduled' })
                  refresh()
                  setSelected(undefined)
                  notify('Acompanhamento marcado como agendado.')
                } catch (e) {
                  notify((e as Error).message, true)
                } finally {
                  setBusy(false)
                }
              }}
            >
              Registrar agendado
            </Button>
            <Button
              variant="primary"
              disabled={busy || !selected.contact_consent}
              onClick={async () => {
                setBusy(true)
                try {
                  await patch(`followups/${selected.id}/`, { status: 'contacted' })
                  refresh()
                  setSelected(undefined)
                  notify('Contato registrado pela equipe.')
                } catch (e) {
                  notify((e as Error).message, true)
                } finally {
                  setBusy(false)
                }
              }}
            >
              <Check size={15} />
              Registrar contato realizado
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}
