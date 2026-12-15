import { useState } from 'react'
import { Eye, FileText, Glasses, Plus, Printer, ShieldCheck, Pill } from 'lucide-react'
import { dateLabel, post } from '../api'
import { signed } from '../clinical'
import {
  AddButton,
  Badge,
  Button,
  Empty,
  Loading,
  Modal,
  PageHeading,
  Panel,
  RecordForm,
  SearchBox,
  useApp,
  useData,
  type Field,
} from '../ui'
import type { Prescription, Refraction } from '../types'

const kindNames: Record<string, string> = {
  optical: 'Receita de óculos',
  contact: 'Lentes de contato',
  medication: 'Prescrição medicamentosa',
}
export function PrescriptionsPage() {
  const { patients, session, notify, refresh } = useApp()
  const { data, loading, error } = useData<Prescription[]>('prescriptions/')
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState<string>()
  const [selected, setSelected] = useState<Prescription>()
  const rows = (data || []).filter((p) =>
    p.patient_name.toLowerCase().includes(search.toLowerCase()),
  )
  const fields: Field[] = [
    {
      name: 'patient',
      label: 'Paciente',
      required: true,
      full: true,
      options: patients.map((p) => ({ value: p.id, label: p.name })),
    },
  ]
  if (kind === 'optical' || kind === 'contact') {
    for (const eye of ['od', 'oe'])
      for (const [key, label] of [
        ['sphere', 'Esférico'],
        ['cylinder', 'Cilíndrico'],
        ['axis', 'Eixo'],
        ['addition', 'Adição'],
        ['prism', 'Prisma'],
        ['dnp', 'DNP'],
      ])
        fields.push({
          name: `${eye}_${key}`,
          label: `${eye.toUpperCase()} · ${label}`,
          type: 'number',
          step: key === 'axis' ? '1' : '0.25',
          required: ['sphere', 'cylinder', 'axis'].includes(key),
        })
    fields.push({
      name: 'lens',
      label: 'Lente / material / especificações',
      full: true,
      required: true,
    })
    if (kind === 'contact')
      fields.push(
        { name: 'brand', label: 'Marca / modelo', required: true },
        {
          name: 'base_curve',
          label: 'Curva base (mm)',
          type: 'number',
          step: '0.1',
          required: true,
        },
        { name: 'diameter', label: 'Diâmetro (mm)', type: 'number', step: '0.1', required: true },
        { name: 'replacement', label: 'Regime de descarte', required: true },
      )
  } else
    fields.push({
      name: 'text',
      label: 'Medicamento, concentração, via, posologia e duração',
      type: 'textarea',
      required: true,
      full: true,
      hint: 'Preenchimento pelo médico. Não há bulário nem verificador automático de interações nesta versão.',
    })
  fields.push({
    name: 'instructions',
    label: 'Orientações complementares',
    type: 'textarea',
    full: true,
  })
  return (
    <>
      <PageHeading
        eyebrow="ORIENTAÇÕES QUE ACOMPANHAM"
        title="Prescrições"
        subtitle="Documentos organizados, com a identidade do seu consultório."
        actions={<AddButton onClick={() => setKind('optical')}>Nova prescrição</AddButton>}
      />
      <div className="prescription-types">
        {[
          { id: 'optical', icon: Glasses, desc: 'Refração completa e especificações de lentes.' },
          { id: 'contact', icon: Eye, desc: 'Parâmetros, marca e regime de descarte.' },
          { id: 'medication', icon: Pill, desc: 'Rascunhos de orientações medicamentosas.' },
        ].map((t) => (
          <button key={t.id} onClick={() => setKind(t.id)}>
            <span className="type-icon">
              <t.icon size={25} />
            </span>
            <div>
              <h3>{kindNames[t.id]}</h3>
              <p>{t.desc}</p>
            </div>
            <Plus size={18} />
          </button>
        ))}
      </div>
      <Panel
        title="Documentos do consultório"
        subtitle="Rascunhos disponíveis para revisão e impressão."
        action={<SearchBox value={search} onChange={setSearch} />}
      >
        {loading ? (
          <Loading />
        ) : error ? (
          <Loading error={error} />
        ) : rows.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Documento</th>
                  <th>Paciente</th>
                  <th>Data</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <span className="table-icon-text">
                        <FileText size={18} />
                        {kindNames[p.kind]}
                      </span>
                    </td>
                    <td>{p.patient_name}</td>
                    <td>{dateLabel(p.created_at)}</td>
                    <td>
                      <Badge value="draft" />
                    </td>
                    <td>
                      <Button variant="quiet" onClick={() => setSelected(p)}>
                        <Eye size={16} />
                        Visualizar
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="Seu primeiro documento começa aqui"
            text="Crie uma receita de óculos, lentes de contato ou rascunho medicamentoso."
          />
        )}
      </Panel>
      <div className="subtle-note">
        <ShieldCheck size={16} />
        Assinatura ICP-Brasil pendente de integração. Os documentos desta versão são identificados
        como rascunhos.
      </div>
      {kind && (
        <RecordForm
          title={kindNames[kind]}
          subtitle="Rascunho para revisão médica · sem assinatura digital"
          fields={fields}
          onClose={() => setKind(undefined)}
          submitLabel="Salvar rascunho"
          onSave={async (d) => {
            const content: Prescription['content'] = {}
            if (kind === 'optical' || kind === 'contact') {
              const refraction: Refraction = { od: {}, oe: {} }
              for (const eye of ['od', 'oe'] as const)
                for (const key of [
                  'sphere',
                  'cylinder',
                  'axis',
                  'addition',
                  'prism',
                  'dnp',
                ] as const)
                  refraction[eye][key] = String(d[`${eye}_${key}`] || '')
              content.refraction = refraction
              content.lens = String(d.lens)
              if (kind === 'contact') {
                content.brand = String(d.brand)
                content.base_curve = String(d.base_curve)
                content.diameter = String(d.diameter)
                content.replacement = String(d.replacement)
              }
            } else content.text = String(d.text)
            await post('prescriptions/', {
              patient: d.patient,
              kind,
              content,
              instructions: d.instructions,
            })
            refresh()
            notify('Rascunho de prescrição salvo.')
          }}
        />
      )}
      {selected && (
        <Modal title="Visualizar documento" onClose={() => setSelected(undefined)} wide>
          <div className="printable">
            <div className="print-brand">
              <img src="/iris.svg" alt="" />
              <div>
                <h2>{session.clinic?.name}</h2>
                <p>
                  {session.clinic?.doctor_name} ·{' '}
                  {session.clinic?.registration || 'CRM não informado'}
                </p>
              </div>
            </div>
            <div className="draft-watermark">
              RASCUNHO · SEM ASSINATURA · SEM VALIDADE PARA DISPENSAÇÃO
            </div>
            <h1>{kindNames[selected.kind]}</h1>
            <div className="print-patient">
              <strong>{selected.patient_name}</strong>
              <span>
                {dateLabel(selected.created_at, { day: 'numeric', month: 'long', year: 'numeric' })}
              </span>
            </div>
            {selected.content.refraction && (
              <table className="print-refraction">
                <thead>
                  <tr>
                    <th>Olho</th>
                    <th>Esférico</th>
                    <th>Cilíndrico</th>
                    <th>Eixo</th>
                    <th>Adição</th>
                    <th>Prisma / base</th>
                    <th>DNP</th>
                  </tr>
                </thead>
                <tbody>
                  {(['od', 'oe'] as const).map((eye) => {
                    const r = selected.content.refraction![eye] || {}
                    return (
                      <tr key={eye}>
                        <td>{eye.toUpperCase()}</td>
                        <td>{signed(r.sphere)}</td>
                        <td>{signed(r.cylinder)}</td>
                        <td>{r.axis || '—'}°</td>
                        <td>{signed(r.addition)}</td>
                        <td>
                          {r.prism || '—'} / {r.base || '—'}
                        </td>
                        <td>{r.dnp || '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
            {selected.content.lens && (
              <p>
                <b>Lentes:</b> {selected.content.lens}
              </p>
            )}
            {selected.kind === 'contact' && (
              <div className="print-contact">
                <p>Marca / modelo: {selected.content.brand}</p>
                <p>
                  Curva base: {selected.content.base_curve} mm · Diâmetro:{' '}
                  {selected.content.diameter} mm
                </p>
                <p>Descarte: {selected.content.replacement}</p>
              </div>
            )}
            {selected.content.text && <p className="preserve-lines">{selected.content.text}</p>}
            {selected.instructions && (
              <section>
                <h3>Orientações</h3>
                <p className="preserve-lines">{selected.instructions}</p>
              </section>
            )}
            <div className="print-signature">Documento para revisão · assinatura pendente</div>
            <footer>
              {session.clinic?.address}
              <br />
              {session.clinic?.phone}
              <p>Íris · Este rascunho não substitui documento médico assinado.</p>
            </footer>
          </div>
          <div className="modal-footer">
            <Button onClick={() => setSelected(undefined)}>Fechar</Button>
            <Button variant="primary" onClick={() => window.print()}>
              <Printer size={17} />
              Imprimir rascunho / PDF
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}
