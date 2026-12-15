import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronDown,
  FileText,
  History,
  Images,
  Info,
  Mic,
  PenLine,
  Save,
  ShieldAlert,
  Sparkles,
  Undo2,
  LoaderCircle,
} from 'lucide-react'
import { age, api, dateLabel, patch, post } from '../api'
import { signed, transpose } from '../clinical'
import {
  Avatar,
  Badge,
  Button,
  Empty,
  Loading,
  Modal,
  PageHeading,
  Panel,
  useApp,
  useData,
} from '../ui'
import type {
  Drawing,
  Encounter,
  Exam,
  Integration,
  Patient,
  Refraction,
  RefractionEye,
} from '../types'

const blankRefraction = (): Refraction => ({
  od: {
    sphere: '',
    cylinder: '',
    axis: '',
    addition: '',
    prism: '',
    base: '',
    dnp: '',
    acuity: '',
    uncorrected_acuity: '',
    near_acuity: '',
  },
  oe: {
    sphere: '',
    cylinder: '',
    axis: '',
    addition: '',
    prism: '',
    base: '',
    dnp: '',
    acuity: '',
    uncorrected_acuity: '',
    near_acuity: '',
  },
})
export function ClinicalPage({
  selectedId,
  onSelect,
}: {
  selectedId?: string
  onSelect: (id: string) => void
}) {
  const { patients } = useApp()
  const id = selectedId || patients[0]?.id
  const encounters = useData<Encounter[]>(id ? `encounters/?patient=${id}` : null)
  const exams = useData<Exam[]>(id ? `exams/?patient=${id}` : null)
  const patient = patients.find((p) => p.id === id)
  return (
    <>
      <PageHeading
        eyebrow="CUIDADO EM FOCO"
        title="Cockpit clínico"
        subtitle="A história inteira. O olhar atento. Tudo em uma só tela."
        actions={
          <select
            aria-label="Selecionar paciente do cockpit"
            value={id || ''}
            onChange={(e) => onSelect(e.target.value)}
          >
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        }
      />
      {!patient ? (
        <Empty
          title="Selecione um paciente"
          text="Cadastre um paciente para iniciar um atendimento."
        />
      ) : encounters.loading || exams.loading ? (
        <Loading />
      ) : encounters.error || exams.error ? (
        <Loading error={encounters.error || exams.error} />
      ) : (
        <ClinicalEditor
          key={`${id}-${encounters.data?.map((e) => e.id + e.status).join('')}`}
          patient={patient}
          encounters={encounters.data || []}
          exams={exams.data || []}
        />
      )}
    </>
  )
}

function ClinicalEditor({
  patient,
  encounters,
  exams,
}: {
  patient: Patient
  encounters: Encounter[]
  exams: Exam[]
}) {
  const { notify, refresh, navigate, setLeaveGuard } = useApp()
  const existing = encounters.find((e) => e.status === 'draft')
  const [form, setForm] = useState({
    specialty: existing?.specialty || 'Oftalmologia geral',
    complaint: existing?.complaint || '',
    anamnesis: existing?.anamnesis || '',
    examination: existing?.examination || '',
    assessment: existing?.assessment || '',
    plan: existing?.plan || '',
    pio_od: existing?.pio_od || '',
    pio_oe: existing?.pio_oe || '',
  })
  const [refraction, setRefraction] = useState<Refraction>(
    existing?.refraction?.od ? existing.refraction : blankRefraction(),
  )
  const [drawing, setDrawing] = useState<Drawing>(existing?.drawing || [])
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [compare, setCompare] = useState(false)
  const [copilot, setCopilot] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [history, setHistory] = useState<Encounter>()
  const [historyEdit, setHistoryEdit] = useState(false)
  useEffect(() => {
    setLeaveGuard(
      dirty
        ? () =>
            window.confirm('Há alterações não salvas nesta evolução. Deseja sair e descartá-las?')
        : null,
    )
    return () => setLeaveGuard(null)
  }, [dirty, setLeaveGuard])
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])
  const edit = (key: string, value: string) => {
    setForm((f) => ({ ...f, [key]: value }))
    setDirty(true)
  }
  async function save(status = 'draft') {
    if (busy) return
    setBusy(true)
    try {
      const payload = {
        ...form,
        patient: patient.id,
        pio_od: form.pio_od || null,
        pio_oe: form.pio_oe || null,
        refraction,
        drawing,
        status,
      }
      if (existing) await patch(`encounters/${existing.id}/`, payload)
      else await post('encounters/', payload)
      setDirty(false)
      setConfirm(false)
      refresh()
      notify(
        status === 'final'
          ? 'Evolução finalizada e protegida contra edição.'
          : 'Rascunho salvo no prontuário.',
      )
    } catch (e) {
      notify((e as Error).message, true)
    } finally {
      setBusy(false)
    }
  }
  const timeline = encounters
    .filter((e) => e.status === 'final')
    .slice()
    .reverse()
  const updateEye = (eye: 'od' | 'oe', key: keyof RefractionEye, value: string) => {
    setRefraction((r) => ({ ...r, [eye]: { ...r[eye], [key]: value } }))
    setDirty(true)
  }
  const field = (key: keyof typeof form, label: string, placeholder: string, rows = 3) => (
    <label className="field" key={key}>
      <span>{label}</span>
      <textarea
        rows={rows}
        placeholder={placeholder}
        value={form[key]}
        onChange={(e) => edit(key, e.target.value)}
      />
    </label>
  )
  return (
    <>
      <section className="patient-banner">
        <Avatar name={patient.name} size="large" />
        <div className="patient-banner-info">
          <h2>
            {patient.name}
            <span>{age(patient.birth_date)} anos</span>
          </h2>
          <p>
            {patient.insurance}
            <i>·</i>Nascimento {dateLabel(patient.birth_date)}
            <i>·</i>
            {patient.phone || 'Contato não informado'}
          </p>
          <div className="tags">
            {patient.tags.map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
        </div>
        <div className="patient-banner-actions">
          <Badge value={dirty ? 'waiting' : 'draft'}>
            {dirty ? 'Alterações não salvas' : 'Evolução em rascunho'}
          </Badge>
          <button className="text-button" onClick={() => setHistoryEdit(true)}>
            Atualizar histórico
            <PenLine size={14} />
          </button>
        </div>
      </section>
      {patient.allergies && (
        <div className="allergy-banner">
          <ShieldAlert size={18} />
          <strong>Alergias relatadas</strong>
          <span>{patient.allergies}</span>
        </div>
      )}
      <div className="clinical-layout">
        <div className="clinical-main">
          <Panel
            title="Atendimento de hoje"
            subtitle="Seu raciocínio clínico, organizado com clareza."
            action={
              <Button variant="ai-button" onClick={() => setCopilot(true)}>
                <Sparkles size={16} />
                Copiloto
              </Button>
            }
          >
            <div className="clinical-form">
              <div className="protocol-row">
                <label>
                  Protocolo
                  <select
                    aria-label="Protocolo por subespecialidade"
                    value={form.specialty}
                    onChange={(e) => edit('specialty', e.target.value)}
                  >
                    {[
                      'Oftalmologia geral',
                      'Glaucoma',
                      'Retina',
                      'Catarata e refrativa',
                      'Lentes de contato',
                    ].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <span>
                  <Info size={14} />
                  Roteiro adaptado à sua consulta
                </span>
              </div>
              {field('complaint', 'Queixa principal', 'O que trouxe o paciente até aqui?', 2)}
              {field(
                'anamnesis',
                'Anamnese',
                form.specialty === 'Glaucoma'
                  ? 'Histórico familiar, uso e adesão aos colírios, sintomas relatados…'
                  : form.specialty === 'Retina'
                    ? 'Sintomas visuais, início, lateralidade, doenças sistêmicas…'
                    : 'História atual, antecedentes e informações relevantes…',
              )}
              {field(
                'examination',
                'Exame oftalmológico',
                form.specialty === 'Catarata e refrativa'
                  ? 'Biomicroscopia, transparência dos meios, biometria externa…'
                  : 'Biomicroscopia, fundoscopia e demais achados…',
              )}
              <div className="two-col">
                {field(
                  'assessment',
                  'Avaliação / hipótese diagnóstica',
                  'Registre sua avaliação e CID, se aplicável.',
                )}
                {field(
                  'plan',
                  'Conduta e acompanhamento',
                  'Registre a conduta definida e o próximo retorno.',
                )}
              </div>
            </div>
          </Panel>
          <Panel
            title="Refração inteligente"
            subtitle="Medidas atuais · OD e OE"
            action={
              <Button variant="quiet" onClick={() => setCompare(true)}>
                <History size={15} />
                Comparar histórico
              </Button>
            }
          >
            <div className="refraction-table-wrap">
              <table className="refraction-table">
                <thead>
                  <tr>
                    <th>Olho</th>
                    <th>Esférico</th>
                    <th>Cilíndrico</th>
                    <th>Eixo</th>
                    <th>Adição</th>
                    <th>DNP</th>
                    <th>AV c/c</th>
                  </tr>
                </thead>
                <tbody>
                  {(['od', 'oe'] as const).map((eye) => (
                    <tr key={eye}>
                      <td>
                        <span className={`eye-label ${eye}`}>{eye.toUpperCase()}</span>
                      </td>
                      {(['sphere', 'cylinder', 'axis', 'addition', 'dnp', 'acuity'] as const).map(
                        (key) => (
                          <td key={key}>
                            <input
                              aria-label={`${eye.toUpperCase()} ${key}`}
                              type={key === 'acuity' ? 'text' : 'number'}
                              step={key === 'axis' ? '1' : '0.25'}
                              min={key === 'axis' || key === 'addition' ? 0 : undefined}
                              max={key === 'axis' ? 180 : undefined}
                              placeholder={key === 'acuity' ? '20/20' : '—'}
                              value={refraction[eye]?.[key] || ''}
                              onChange={(e) => updateEye(eye, key, e.target.value)}
                            />
                          </td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details className="advanced-refraction">
              <summary>
                Prisma, base e acuidade complementar
                <ChevronDown size={15} />
              </summary>
              <div className="refraction-table-wrap">
                <table className="refraction-table">
                  <thead>
                    <tr>
                      <th>Olho</th>
                      <th>Prisma</th>
                      <th>Base</th>
                      <th>AV sem correção</th>
                      <th>AV perto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(['od', 'oe'] as const).map((eye) => (
                      <tr key={eye}>
                        <td>{eye.toUpperCase()}</td>
                        {(['prism', 'base', 'uncorrected_acuity', 'near_acuity'] as const).map(
                          (key) => (
                            <td key={key}>
                              <input
                                aria-label={`${eye} ${key}`}
                                value={refraction[eye]?.[key] || ''}
                                onChange={(e) => updateEye(eye, key, e.target.value)}
                              />
                            </td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <div className="panel-bottom">
              <Button
                variant="quiet"
                onClick={() => {
                  try {
                    setRefraction({ od: transpose(refraction.od), oe: transpose(refraction.oe) })
                    setDirty(true)
                    notify('Cilindros transpostos para ambos os olhos.')
                  } catch (e) {
                    notify((e as Error).message, true)
                  }
                }}
              >
                <ArrowLeftRight size={15} />
                Transpor cilindros
              </Button>
              <Button
                variant="quiet"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  try {
                    await post('prescriptions/', {
                      patient: patient.id,
                      kind: 'optical',
                      content: { refraction, lens: 'A definir' },
                      instructions: '',
                    })
                    notify('Rascunho óptico criado na central de prescrições.')
                  } catch (e) {
                    notify((e as Error).message, true)
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                <FileText size={15} />
                Criar rascunho óptico
              </Button>
            </div>
          </Panel>
          <Panel
            title="Mapa ocular"
            subtitle="Anotações vetoriais com mouse, toque ou caneta."
            action={
              <Button
                variant="quiet"
                onClick={() => {
                  setDrawing((d) => d.slice(0, -1))
                  setDirty(true)
                }}
                disabled={!drawing.length}
              >
                <Undo2 size={15} />
                Desfazer
              </Button>
            }
          >
            <OcularDrawing
              value={drawing}
              onChange={(d) => {
                setDrawing(d)
                setDirty(true)
              }}
            />
          </Panel>
          <div className="clinical-save-bar">
            <span>
              {dirty
                ? 'Você tem alterações para salvar.'
                : 'Rascunhos ficam disponíveis no prontuário.'}
            </span>
            <Button disabled={busy} onClick={() => void save()}>
              <Save size={16} />
              Salvar rascunho
            </Button>
            <Button variant="primary" disabled={busy} onClick={() => setConfirm(true)}>
              <Check size={16} />
              Finalizar evolução
            </Button>
          </div>
        </div>
        <aside className="clinical-side">
          <Panel title="Contexto do paciente" action={<History size={17} className="muted" />}>
            <div className="context-block">
              <label>HISTÓRICO OCULAR</label>
              <p>{patient.ocular_history || 'Ainda não informado.'}</p>
              <label>MEDICAMENTOS EM USO</label>
              <p>{patient.medications || 'Nenhum medicamento informado.'}</p>
              <label>ÚLTIMA REFRAÇÃO</label>
              {timeline.length ? (
                <div className="last-refraction">
                  {(['od', 'oe'] as const).map((eye) => (
                    <div key={eye}>
                      <b>{eye.toUpperCase()}</b>
                      <span>
                        {signed(timeline[timeline.length - 1].refraction[eye]?.sphere)} /{' '}
                        {signed(timeline[timeline.length - 1].refraction[eye]?.cylinder)} ×{' '}
                        {timeline[timeline.length - 1].refraction[eye]?.axis || '—'}°
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p>Sem registros anteriores.</p>
              )}
            </div>
          </Panel>
          <Panel
            title="Pressão intraocular"
            subtitle="Histórico registrado · mmHg"
            action={<Activity size={18} className="muted" />}
          >
            <PioChart records={timeline} />
            <div className="pio-inputs">
              {(['od', 'oe'] as const).map((eye) => (
                <label key={eye}>
                  <span>{eye.toUpperCase()} hoje</span>
                  <div>
                    <input
                      aria-label={`PIO ${eye.toUpperCase()}`}
                      type="number"
                      min="0"
                      max="80"
                      step="0.1"
                      placeholder="—"
                      value={form[`pio_${eye}`]}
                      onChange={(e) => edit(`pio_${eye}`, e.target.value)}
                    />
                    <small>mmHg</small>
                  </div>
                </label>
              ))}
            </div>
          </Panel>
          <Panel
            title="Exames recentes"
            action={
              <button className="text-button" onClick={() => navigate('exams')}>
                <ArrowUpRightIcon />
              </button>
            }
          >
            <div className="clinical-exams">
              {exams.slice(0, 3).map((exam) => (
                <button className="clinical-exam" key={exam.id} onClick={() => navigate('exams')}>
                  <span>
                    <Images size={20} />
                  </span>
                  <div>
                    <strong>{exam.kind}</strong>
                    <small>
                      {exam.eye} · {dateLabel(exam.performed_on)}
                    </small>
                  </div>
                  <Badge value={exam.status} />
                </button>
              ))}
              {!exams.length && <p className="muted">Nenhum exame cadastrado.</p>}
            </div>
          </Panel>
          <Panel
            title="Linha do cuidado"
            subtitle={`${encounters.filter((e) => e.status === 'final').length} evoluções anteriores`}
          >
            <div className="care-timeline">
              {encounters
                .filter((e) => e.status === 'final')
                .slice(0, 5)
                .map((e) => (
                  <button key={e.id} onClick={() => setHistory(e)}>
                    <span className="care-timeline-dot" />
                    <small>{dateLabel(e.created_at)}</small>
                    <strong>{e.specialty}</strong>
                    <p>{e.complaint}</p>
                    <span className="text-button">
                      Ler evolução
                      <ArrowRight size={13} />
                    </span>
                  </button>
                ))}
            </div>
          </Panel>
        </aside>
      </div>
      {confirm && (
        <Modal
          title="Finalizar esta evolução?"
          subtitle="Após finalizar, este registro não poderá ser editado. Correções deverão ser registradas em uma nova evolução."
          onClose={() => setConfirm(false)}
        >
          <div className="notice">
            <Info size={18} />
            <span>
              A finalização registra a autoria no sistema. Assinatura digital ICP-Brasil ainda não
              está integrada.
            </span>
          </div>
          <div className="modal-footer">
            <Button onClick={() => setConfirm(false)}>Revisar</Button>
            <Button variant="primary" disabled={busy} onClick={() => void save('final')}>
              {busy ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}Finalizar
              registro
            </Button>
          </div>
        </Modal>
      )}
      {compare && (
        <Modal
          title="Histórico de refração"
          subtitle="Comparação dos registros dos últimos 5 anos."
          onClose={() => setCompare(false)}
          wide
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>OD · Esf / Cil × eixo</th>
                  <th>OE · Esf / Cil × eixo</th>
                  <th>Adição OD / OE</th>
                </tr>
              </thead>
              <tbody>
                {encounters
                  .filter(
                    (e) => new Date(e.created_at).getTime() > Date.now() - 5 * 365.25 * 86400000,
                  )
                  .map((e) => (
                    <tr key={e.id}>
                      <td>{dateLabel(e.created_at)}</td>
                      {(['od', 'oe'] as const).map((eye) => (
                        <td key={eye}>
                          {signed(e.refraction[eye]?.sphere)} /{' '}
                          {signed(e.refraction[eye]?.cylinder)} × {e.refraction[eye]?.axis || '—'}°
                        </td>
                      ))}
                      <td>
                        {signed(e.refraction.od?.addition)} / {signed(e.refraction.oe?.addition)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Modal>
      )}
      {history && (
        <Modal
          title={`Evolução de ${dateLabel(history.created_at)}`}
          subtitle={`${history.author_name} · ${history.specialty}`}
          onClose={() => setHistory(undefined)}
        >
          <div className="history-content">
            {[
              ['Queixa', history.complaint],
              ['Anamnese', history.anamnesis],
              ['Exame', history.examination],
              ['Avaliação', history.assessment],
              ['Conduta', history.plan],
            ].map(([label, value]) => (
              <section key={label}>
                <h3>{label}</h3>
                <p>{value || 'Não registrado.'}</p>
              </section>
            ))}
            <Badge value="final" />
          </div>
        </Modal>
      )}
      {historyEdit && <HistoryEdit patient={patient} onClose={() => setHistoryEdit(false)} />}
      {copilot && (
        <Copilot
          onClose={() => setCopilot(false)}
          onApply={(result) => {
            setForm((f) => ({
              ...f,
              ...Object.fromEntries(Object.entries(result).filter(([, value]) => value.trim())),
            }))
            setDirty(true)
            setCopilot(false)
            notify('Rascunho inserido. Revise o conteúdo antes de salvar.')
          }}
        />
      )}
    </>
  )
}
function ArrowUpRightIcon() {
  return <ArrowRight size={17} />
}

function HistoryEdit({ patient, onClose }: { patient: Patient; onClose: () => void }) {
  const { refresh, notify } = useApp()
  const [values, setValues] = useState({
    allergies: patient.allergies,
    medications: patient.medications,
    ocular_history: patient.ocular_history,
  })
  const [busy, setBusy] = useState(false)
  return (
    <Modal title="Contexto clínico" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          try {
            await patch(`patients/${patient.id}/`, values)
            refresh()
            notify('Histórico atualizado.')
            onClose()
          } catch (e) {
            notify((e as Error).message, true)
          } finally {
            setBusy(false)
          }
        }}
      >
        <div className="form-stack">
          {(
            [
              ['allergies', 'Alergias relatadas'],
              ['medications', 'Medicamentos em uso'],
              ['ocular_history', 'Histórico ocular'],
            ] as const
          ).map(([key, label]) => (
            <label className="field" key={key}>
              <span>{label}</span>
              <textarea
                rows={3}
                value={values[key]}
                onChange={(e) => setValues({ ...values, [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <div className="modal-footer">
          <Button type="submit" variant="primary" disabled={busy}>
            Salvar histórico
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function PioChart({ records }: { records: Encounter[] }) {
  const data = records.filter((r) => r.pio_od !== null || r.pio_oe !== null).slice(-6)
  if (!data.length)
    return <div className="small-empty">Registre medidas para acompanhar a evolução.</div>
  const values = data.flatMap((r) => [r.pio_od, r.pio_oe].filter((v) => v !== null).map(Number))
  const max = Math.max(...values) + 4
  const min = Math.max(0, Math.min(...values) - 4)
  const x = (i: number) => 35 + (i * 220) / Math.max(data.length - 1, 1)
  const y = (v: number) => 110 - ((v - min) / (max - min)) * 80
  return (
    <div className="pio-chart">
      <svg viewBox="0 0 290 150" role="img" aria-label="Evolução registrada de pressão intraocular">
        {[min, (min + max) / 2, max].map((v) => (
          <g key={v}>
            <line x1="30" x2="265" y1={y(v)} y2={y(v)} stroke="var(--line)" />
            <text x="7" y={y(v) + 4} fontSize="10" fill="var(--muted)">
              {v.toFixed(0)}
            </text>
          </g>
        ))}
        {(['od', 'oe'] as const).map((eye, j) => (
          <g key={eye}>
            <polyline
              fill="none"
              stroke={j ? 'var(--chart-oe)' : 'var(--chart-od)'}
              strokeWidth="2.5"
              points={data
                .map((r, i) =>
                  r[`pio_${eye}`] !== null ? `${x(i)},${y(Number(r[`pio_${eye}`]))}` : '',
                )
                .join(' ')}
            />
            {data.map((r, i) =>
              r[`pio_${eye}`] !== null ? (
                <circle
                  key={r.id}
                  cx={x(i)}
                  cy={y(Number(r[`pio_${eye}`]))}
                  r="4"
                  fill={j ? 'var(--chart-oe)' : 'var(--chart-od)'}
                >
                  <title>
                    {eye.toUpperCase()}: {r[`pio_${eye}`]} mmHg · {dateLabel(r.created_at)}
                  </title>
                </circle>
              ) : null,
            )}
          </g>
        ))}
        {data.map((r, i) => (
          <text key={r.id} x={x(i)} y="137" textAnchor="middle" fontSize="9" fill="var(--muted)">
            {dateLabel(r.created_at, { month: 'short', year: '2-digit' })}
          </text>
        ))}
      </svg>
      <div className="chart-legend">
        <span>
          <i className="dot od" />
          OD
        </span>
        <span>
          <i className="dot gold" />
          OE
        </span>
      </div>
    </div>
  )
}

function OcularDrawing({ value, onChange }: { value: Drawing; onChange: (v: Drawing) => void }) {
  const ref = useRef<SVGSVGElement>(null)
  const active = useRef(false)
  const strokes = useRef(value)
  strokes.current = value
  const point = (e: React.PointerEvent) => {
    const svg = ref.current!
    const p = svg.createSVGPoint()
    p.x = e.clientX
    p.y = e.clientY
    const pos = p.matrixTransform(svg.getScreenCTM()!.inverse())
    return [Math.max(0, Math.min(600, pos.x)), Math.max(0, Math.min(260, pos.y))]
  }
  return (
    <div className="drawing-area">
      <svg
        ref={ref}
        viewBox="0 0 600 260"
        aria-label="Área de desenho do fundo de olho"
        onPointerDown={(e) => {
          if (value.length >= 300) return
          e.currentTarget.setPointerCapture(e.pointerId)
          active.current = true
          onChange([...strokes.current, [point(e)]])
        }}
        onPointerMove={(e) => {
          if (!active.current) return
          const next = strokes.current.map((s) => s.slice())
          const last = next[next.length - 1]
          if (last.length < 3000) {
            last.push(point(e))
            onChange(next)
          }
        }}
        onPointerUp={() => {
          active.current = false
        }}
        onPointerCancel={() => {
          active.current = false
        }}
      >
        <rect width="600" height="260" fill="var(--surface-soft)" />
        {[165, 435].map((cx, i) => (
          <g key={cx} stroke="#a5b4c6" fill="none">
            <circle cx={cx} cy="124" r="85" />
            <circle cx={cx} cy="124" r="80" strokeDasharray="3 5" />
            <ellipse cx={cx + (i ? -30 : 30)} cy="124" rx="9" ry="13" />
            <path
              d={`M ${cx + (i ? -30 : 30)} 124 Q ${cx} 80 ${cx + (i ? 30 : -30)} 57 M ${cx + (i ? -30 : 30)} 124 Q ${cx} 155 ${cx + (i ? 35 : -35)} 190 M ${cx + (i ? -30 : 30)} 124 Q ${cx} 100 ${cx + (i ? 65 : -65)} 99 M ${cx + (i ? -30 : 30)} 124 Q ${cx} 135 ${cx + (i ? 65 : -65)} 153`}
            />
            <circle cx={cx + (i ? 8 : -8)} cy="125" r="3" fill="#879bb4" />
            <text
              x={cx}
              y="236"
              textAnchor="middle"
              fill="var(--muted)"
              stroke="none"
              fontSize="12"
            >
              {i ? 'OE · OLHO ESQUERDO' : 'OD · OLHO DIREITO'}
            </text>
          </g>
        ))}
        {value.map((s, i) => (
          <polyline
            key={i}
            points={s.map((p) => p.join(',')).join(' ')}
            stroke="#b76a51"
            strokeWidth="2.2"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
      <small>
        <PenLine size={13} />
        Desenhe sobre o esquema. As anotações são salvas com a evolução.
      </small>
    </div>
  )
}

function Copilot({
  onClose,
  onApply,
}: {
  onClose: () => void
  onApply: (d: Record<string, string>) => void
}) {
  const { notify } = useApp()
  const integration = useData<Integration[]>('integrations/')
  const [text, setText] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [recording, setRecording] = useState(false)
  const media = useRef<MediaRecorder | undefined>(undefined)
  const stream = useRef<MediaStream | undefined>(undefined)
  const chunks = useRef<Blob[]>([])
  useEffect(
    () => () => {
      if (media.current?.state === 'recording') {
        media.current.onstop = null
        media.current.stop()
      }
      stream.current?.getTracks().forEach((t) => t.stop())
    },
    [],
  )
  const configured = integration.data?.find((i) => i.id === 'ai')?.configured
  async function record() {
    if (recording) {
      media.current?.stop()
      setRecording(false)
      return
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream.current)
      media.current = recorder
      chunks.current = []
      recorder.ondataavailable = (e) => chunks.current.push(e.data)
      recorder.onstop = async () => {
        stream.current?.getTracks().forEach((t) => t.stop())
        setBusy(true)
        try {
          const f = new FormData()
          f.append('audio', new Blob(chunks.current, { type: recorder.mimeType }), 'consulta.webm')
          f.append('consent', 'true')
          const r = await api<{ text: string }>('ai/transcribe/', { method: 'POST', body: f })
          setText(r.text)
        } catch (e) {
          notify((e as Error).message, true)
        } finally {
          setBusy(false)
        }
      }
      recorder.start()
      setRecording(true)
    } catch {
      notify('Não foi possível acessar o microfone. Confira a permissão do navegador.', true)
    }
  }
  return (
    <Modal
      title="Copiloto clínico"
      subtitle="Transforme suas notas em um rascunho estruturado para revisão."
      onClose={onClose}
    >
      <div className="copilot-content">
        {!configured && (
          <div className="notice">
            <Info size={18} />
            <span>
              Integração de IA não configurada. A chave do provedor deve ser definida no servidor
              para habilitar voz e organização de notas.
            </span>
          </div>
        )}
        <label className="field">
          <span>Notas ou transcrição da consulta</span>
          <textarea
            rows={7}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Insira as informações que deseja organizar…"
            maxLength={15000}
          />
        </label>
        <label className="check-field">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          Tenho consentimento para processar estes dados no provedor de IA.
        </label>
        <p className="muted small-text">
          O rascunho deve ser revisado. O copiloto não decide diagnósticos, doses ou condutas e não
          finaliza registros.
        </p>
      </div>
      <div className="modal-footer">
        <Button disabled={!configured || !consent || busy} onClick={() => void record()}>
          <Mic size={16} />
          {recording ? 'Parar gravação' : 'Ditado por voz'}
        </Button>
        <Button
          variant="primary"
          disabled={!configured || !consent || !text.trim() || busy || recording}
          onClick={async () => {
            setBusy(true)
            try {
              const result = await post<Record<string, string>>('ai/structure/', { text, consent })
              onApply(result)
            } catch (e) {
              notify((e as Error).message, true)
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? <LoaderCircle className="spin" size={16} /> : <Sparkles size={16} />}Organizar
          rascunho
        </Button>
      </div>
    </Modal>
  )
}
