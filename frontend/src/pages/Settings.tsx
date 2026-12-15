import { useState } from 'react'
import {
  Activity,
  Building2,
  Check,
  ChevronRight,
  CircleHelp,
  Link2,
  LockKeyhole,
  Save,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { dateLabel, patch } from '../api'
import { Badge, Button, Loading, PageHeading, Panel, useApp, useData } from '../ui'
import type { Clinic, Integration } from '../types'

export function SettingsPage({ onUpdate }: { onUpdate: () => Promise<unknown> }) {
  const { session, notify, refresh } = useApp()
  const [form, setForm] = useState(session.clinic!)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState('clinic')
  const integrations = useData<Integration[]>('integrations/')
  const audit = useData<
    { id: number; action: string; entity: string; timestamp: string; actor_name: string }[]
  >(session.user?.role === 'reception' ? null : 'audit/')
  const readonly = session.user?.role === 'reception'
  return (
    <>
      <PageHeading
        eyebrow="DO SEU JEITO"
        title="Configurações"
        subtitle="A identidade, as conexões e os acessos do seu espaço de cuidado."
      />
      <div className="settings-layout">
        <aside className="settings-nav">
          {[
            { id: 'clinic', icon: Building2, label: 'Meu consultório' },
            { id: 'integrations', icon: Link2, label: 'Integrações' },
            { id: 'security', icon: ShieldCheck, label: 'Acesso e auditoria' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={tab === t.id ? 'selected' : ''}
            >
              <t.icon size={19} />
              {t.label}
              <ChevronRight size={15} />
            </button>
          ))}
          <div className="settings-help">
            <CircleHelp size={21} />
            <h3>Seu espaço, sua identidade.</h3>
            <p>Atualize o nome da clínica e seus dados profissionais a qualquer momento.</p>
          </div>
        </aside>
        <div>
          {tab === 'clinic' && (
            <Panel
              title="Identidade do consultório"
              subtitle="Estas informações aparecem no sistema e nos rascunhos de documentos."
            >
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  setBusy(true)
                  try {
                    await patch<Clinic>('settings/', form)
                    await onUpdate()
                    refresh()
                    notify('Identidade do consultório atualizada.')
                  } catch (e) {
                    notify((e as Error).message, true)
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                <div className="settings-brand-preview">
                  <img src="/iris.svg" alt="" />
                  <div>
                    <strong>{form.name}</strong>
                    <span>{form.doctor_name}</span>
                  </div>
                  <span className="neutral-tag">Seu consultório</span>
                </div>
                <div className="form-grid">
                  {(
                    [
                      { key: 'name', label: 'Nome da clínica', full: true },
                      { key: 'doctor_name', label: 'Nome profissional' },
                      { key: 'registration', label: 'CRM / UF' },
                      { key: 'address', label: 'Endereço profissional', full: true },
                      { key: 'phone', label: 'Telefone' },
                    ] as { key: keyof Clinic; label: string; full?: boolean }[]
                  ).map((f) => (
                    <label className={`field ${f.full ? 'full' : ''}`} key={f.key}>
                      <span>{f.label}</span>
                      <input
                        value={String(form[f.key])}
                        disabled={readonly}
                        required={f.key === 'name' || f.key === 'doctor_name'}
                        onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
                <div className="panel-bottom">
                  <span>Alterações aplicadas após salvar.</span>
                  <Button type="submit" variant="primary" disabled={busy || readonly}>
                    <Save size={16} />
                    Salvar alterações
                  </Button>
                </div>
              </form>
            </Panel>
          )}
          {tab === 'integrations' && (
            <>
              <Panel
                title="Conexões do consultório"
                subtitle="Veja o que está disponível e o que ainda precisa ser integrado."
              >
                {integrations.loading ? (
                  <Loading />
                ) : integrations.error ? (
                  <Loading error={integrations.error} />
                ) : (
                  <div className="integrations-list">
                    {integrations.data?.map((i) => (
                      <div className="integration-row" key={i.id}>
                        <span className={`integration-icon ${i.id === 'ai' ? 'lavender' : ''}`}>
                          {i.id === 'ai' ? <Sparkles size={22} /> : <Link2 size={22} />}
                        </span>
                        <div>
                          <h3>
                            {i.name}
                            <small>{i.provider}</small>
                          </h3>
                          <p>{i.detail}</p>
                        </div>
                        <Badge value={i.configured ? 'confirmed' : 'pending'}>
                          {i.configured ? 'Configurado' : 'Pendente'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
              <div className="subtle-note">
                <LockKeyhole size={15} />
                Credenciais são configuradas no servidor e nunca ficam expostas no navegador.
              </div>
            </>
          )}
          {tab === 'security' && (
            <>
              <div className="security-grid">
                <Panel>
                  <ShieldCheck size={25} />
                  <h3>Perfis de acesso</h3>
                  <p>
                    Médico e administrador acessam dados clínicos. A recepção gerencia cadastros,
                    agenda, financeiro e acompanhamentos.
                  </p>
                </Panel>
                <Panel>
                  <Activity size={25} />
                  <h3>Rastreabilidade</h3>
                  <p>
                    Criação, alteração, leitura de registros e exportações possuem registro de
                    usuário e horário.
                  </p>
                </Panel>
              </div>
              <Panel title="Atividade recente" subtitle="Últimos 100 eventos da sua clínica.">
                {readonly ? (
                  <p className="access-note">
                    A auditoria é acessível aos perfis médico e administrador.
                  </p>
                ) : audit.loading ? (
                  <Loading />
                ) : audit.error ? (
                  <Loading error={audit.error} />
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Data</th>
                          <th>Usuário</th>
                          <th>Ação</th>
                          <th>Registro</th>
                        </tr>
                      </thead>
                      <tbody>
                        {audit.data?.map((e) => (
                          <tr key={e.id}>
                            <td>
                              {dateLabel(e.timestamp)}{' '}
                              {new Date(e.timestamp).toLocaleTimeString('pt-BR')}
                            </td>
                            <td>{e.actor_name}</td>
                            <td>
                              <span className="neutral-tag">{e.action}</span>
                            </td>
                            <td>{e.entity}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
              <div className="subtle-note">
                <Check size={15} />
                Usuários e vínculos com clínicas são administrados no painel Django por
                administradores autorizados.
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
