import { useState, type FormEvent } from 'react'
import {
  ArrowLeftRight,
  Check,
  FileText,
  Images,
  Maximize2,
  Minus,
  Plus,
  RotateCw,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react'
import { api, dateLabel, patch, today } from '../api'
import {
  AddButton,
  Badge,
  Button,
  Empty,
  Loading,
  Modal,
  PageHeading,
  Panel,
  SearchBox,
  useApp,
  useData,
} from '../ui'
import type { Exam } from '../types'

export function ExamsPage() {
  const { notify, refresh, patients } = useApp()
  const { data, error, loading } = useData<Exam[]>('exams/')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [upload, setUpload] = useState(false)
  const [selected, setSelected] = useState<Exam>()
  const [compare, setCompare] = useState(false)
  const [report, setReport] = useState('')
  const [busy, setBusy] = useState(false)
  const rows = (data || []).filter(
    (e) =>
      `${e.patient_name} ${e.kind}`.toLowerCase().includes(search.toLowerCase()) &&
      (filter === 'all' || e.status === filter),
  )
  return (
    <>
      <PageHeading
        eyebrow="CADA DETALHE CONTA"
        title="Central de exames"
        subtitle="Imagens, laudos e evolução. Um novo ponto de vista sobre cada caso."
        actions={
          <>
            <Button onClick={() => setCompare(true)}>
              <ArrowLeftRight size={17} />
              Comparar exames
            </Button>
            <AddButton onClick={() => setUpload(true)}>Adicionar exame</AddButton>
          </>
        }
      />
      <Panel className="exam-toolbar">
        <div className="toolbar">
          <SearchBox value={search} onChange={setSearch} placeholder="Buscar paciente ou exame…" />
          <div className="segmented">
            {[
              { v: 'all', l: 'Todos os exames' },
              { v: 'pending', l: 'A laudar' },
              { v: 'reported', l: 'Laudados' },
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
        </div>
      </Panel>
      {loading ? (
        <Loading />
      ) : error ? (
        <Loading error={error} />
      ) : (
        <div className="exam-grid">
          {rows.map((e) => (
            <button
              className="exam-card"
              key={e.id}
              onClick={() => {
                setSelected(e)
                setReport(e.report)
              }}
            >
              <div className={`exam-preview ${e.image_url ? 'has-image' : ''}`}>
                {e.image_url ? (
                  <img src={e.image_url} alt={`${e.kind} de ${e.patient_name}`} />
                ) : (
                  <>
                    <Images size={34} strokeWidth={1} />
                    <span>Imagem ainda não anexada</span>
                  </>
                )}
                <span className="eye-tag">{e.eye}</span>
                <span className="exam-open">
                  <Maximize2 size={16} />
                </span>
              </div>
              <div className="exam-card-body">
                <div>
                  <span className="eyebrow">{dateLabel(e.performed_on)}</span>
                  <Badge value={e.status} />
                </div>
                <h3>{e.kind}</h3>
                <p>{e.patient_name}</p>
              </div>
            </button>
          ))}
        </div>
      )}
      {!loading && !rows.length && (
        <Empty
          title="Nenhum exame por aqui"
          text="Importe uma imagem e mantenha a evolução sempre à vista."
        />
      )}
      <div className="subtle-note">
        <Images size={15} />
        Imagens PNG, JPEG e WebP · A conexão automática DICOM depende de integração com o
        equipamento.
      </div>
      {upload && (
        <ExamUpload
          patients={patients.map((p) => ({ id: p.id, name: p.name }))}
          onClose={() => setUpload(false)}
        />
      )}
      {selected && (
        <Modal
          title={selected.kind}
          subtitle={`${selected.patient_name} · ${selected.eye} · ${dateLabel(selected.performed_on)}`}
          onClose={() => setSelected(undefined)}
          wide
        >
          <div className="exam-detail-grid">
            <ExamImage exam={selected} />
            <form
              className="exam-report"
              onSubmit={async (e) => {
                e.preventDefault()
                setBusy(true)
                try {
                  await patch(`exams/${selected.id}/`, {
                    report,
                    status: report.trim() ? 'reported' : 'pending',
                  })
                  refresh()
                  setSelected(undefined)
                  notify('Laudo salvo no registro do exame.')
                } catch (e) {
                  notify((e as Error).message, true)
                } finally {
                  setBusy(false)
                }
              }}
            >
              <label className="field">
                <span>Laudo do exame</span>
                <textarea
                  rows={12}
                  value={report}
                  onChange={(e) => setReport(e.target.value)}
                  placeholder="Descreva os achados, medidas e conclusão…"
                />
              </label>
              <Button
                variant="quiet"
                onClick={() =>
                  setReport(report ? report : 'Técnica:\n\nAchados:\n\nMedidas:\n\nConclusão:\n')
                }
              >
                <FileText size={15} />
                Inserir estrutura de laudo
              </Button>
              <small className="muted">
                Registro interno. Assinatura digital ainda não integrada.
              </small>
              <Button variant="primary" type="submit" disabled={busy}>
                <Check size={16} />
                Salvar laudo
              </Button>
            </form>
          </div>
        </Modal>
      )}
      {compare && <ExamCompare exams={data || []} onClose={() => setCompare(false)} />}
    </>
  )
}

function ExamImage({
  exam,
  zoom = 1,
  brightness = 1,
  rotation = 0,
}: {
  exam: Exam
  zoom?: number
  brightness?: number
  rotation?: number
}) {
  return (
    <div className="exam-image-view">
      {exam.image_url ? (
        <img
          src={exam.image_url}
          alt={`${exam.kind} · ${exam.eye}`}
          style={{
            transform: `scale(${zoom}) rotate(${rotation}deg)`,
            filter: `brightness(${brightness})`,
          }}
        />
      ) : (
        <div className="no-image">
          <Images size={48} strokeWidth={1} />
          <h3>Sem imagem anexada</h3>
          <p>Este registro contém apenas os dados do exame.</p>
        </div>
      )}
    </div>
  )
}

function ExamCompare({ exams, onClose }: { exams: Exam[]; onClose: () => void }) {
  const [firstId, setFirstId] = useState(exams[0]?.id || '')
  const first = exams.find((e) => e.id === firstId)
  const candidates = exams.filter(
    (e) =>
      e.id !== firstId &&
      e.patient === first?.patient &&
      e.kind === first?.kind &&
      e.eye === first?.eye,
  )
  const [secondId, setSecondId] = useState('')
  const second = candidates.find((e) => e.id === secondId) || candidates[0]
  const [zoom, setZoom] = useState(1)
  const [brightness, setBrightness] = useState(1)
  const [rotation, setRotation] = useState(0)
  return (
    <Modal
      title="Comparação evolutiva"
      subtitle="Compare o mesmo paciente, modalidade e olho com zoom sincronizado."
      onClose={onClose}
      wide
    >
      <div className="compare-controls">
        <span>
          <ArrowLeftRight size={16} />
          Visualização sincronizada
        </span>
        <Button onClick={() => setZoom(Math.max(1, zoom - 0.25))} title="Reduzir zoom">
          <Minus size={16} />
        </Button>
        <b>{Math.round(zoom * 100)}%</b>
        <Button onClick={() => setZoom(Math.min(4, zoom + 0.25))} title="Ampliar zoom">
          <Plus size={16} />
        </Button>
        <Button onClick={() => setRotation((rotation + 90) % 360)} title="Girar ambas as imagens">
          <RotateCw size={16} />
        </Button>
        <label>
          <SlidersHorizontal size={16} />
          <input
            aria-label="Brilho de ambas as imagens"
            type="range"
            min="0.5"
            max="2"
            step="0.1"
            value={brightness}
            onChange={(e) => setBrightness(Number(e.target.value))}
          />
        </label>
      </div>
      <div className="comparison-grid">
        <div>
          <select
            aria-label="Primeiro exame"
            value={firstId}
            onChange={(e) => {
              setFirstId(e.target.value)
              setSecondId('')
            }}
          >
            {exams.map((e) => (
              <option key={e.id} value={e.id}>
                {e.patient_name} · {e.kind} {e.eye} · {dateLabel(e.performed_on)}
              </option>
            ))}
          </select>
          {first && (
            <ExamImage exam={first} zoom={zoom} brightness={brightness} rotation={rotation} />
          )}
        </div>
        <div>
          {second ? (
            <>
              <select
                aria-label="Segundo exame"
                value={second.id}
                onChange={(e) => setSecondId(e.target.value)}
              >
                {candidates.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.kind} {e.eye} · {dateLabel(e.performed_on)}
                  </option>
                ))}
              </select>
              <ExamImage exam={second} zoom={zoom} brightness={brightness} rotation={rotation} />
            </>
          ) : (
            <Empty
              title="Sem exame comparável"
              text="É necessário outro exame do mesmo paciente, modalidade e olho."
            />
          )}
        </div>
      </div>
    </Modal>
  )
}

function ExamUpload({
  patients,
  onClose,
}: {
  patients: { id: string; name: string }[]
  onClose: () => void
}) {
  const { notify, refresh } = useApp()
  const [file, setFile] = useState<File>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const form = new FormData(e.currentTarget)
      if (file) form.set('image', file)
      else form.delete('image')
      await api('exams/', { method: 'POST', body: form })
      refresh()
      notify('Exame adicionado à central.')
      onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title="Adicionar exame"
      subtitle="Organize imagens e resultados no prontuário do paciente."
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <div className="form-grid">
          <label className="field full">
            <span>Paciente *</span>
            <select name="patient" required defaultValue="">
              <option value="">Selecionar paciente…</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Exame *</span>
            <select name="kind" required>
              {[
                'OCT de mácula',
                'OCT de nervo óptico',
                'Retinografia',
                'Campimetria',
                'Topografia corneana',
                'Biometria',
                'Microscopia especular',
                'Outro',
              ].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Olho *</span>
            <select name="eye">
              <option>OD</option>
              <option>OE</option>
              <option>AO</option>
            </select>
          </label>
          <label className="field full">
            <span>Data do exame *</span>
            <input type="date" name="performed_on" defaultValue={today()} required />
          </label>
          <label className="upload-zone field full">
            <Upload size={26} />
            <strong>{file?.name || 'Selecionar imagem do exame'}</strong>
            <small>PNG, JPEG ou WebP · Até 10 MB · Opcional</small>
            <input
              name="image"
              aria-label="Imagem do exame"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => setFile(e.target.files?.[0])}
            />
          </label>
          {file && (
            <Button onClick={() => setFile(undefined)}>
              <X size={15} />
              Remover seleção
            </Button>
          )}
        </div>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-footer">
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" disabled={busy}>
            <Upload size={16} />
            Salvar exame
          </Button>
        </div>
      </form>
    </Modal>
  )
}
