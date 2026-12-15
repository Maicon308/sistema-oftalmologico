import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from 'react'
import { X, LoaderCircle, ArrowUpRight, AlertCircle, Check, Search, Plus } from 'lucide-react'
import { api, initials } from './api'
import type { Patient, Session } from './types'

export const AppContext = createContext({
  version: 0,
  refresh: () => {},
  notify: (_text: string, _error?: boolean) => {},
  navigate: (_page: string, _patient?: string) => {},
  setLeaveGuard: (_guard: (() => boolean) | null) => {},
  session: {} as Session,
  patients: [] as Patient[],
})
export const useApp = () => useContext(AppContext)

export function useData<T>(path: string | null) {
  const { version } = useApp()
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const lastPath = useRef<string | null>(null)
  useEffect(() => {
    let live = true
    setError('')
    if (lastPath.current !== path) {
      setLoading(true)
      setData(undefined)
    }
    lastPath.current = path
    if (!path) {
      setLoading(false)
      return
    }
    api<T>(path)
      .then((d) => {
        if (live) setData(d)
      })
      .catch((e) => {
        if (live) setError(e.message)
      })
      .finally(() => {
        if (live) setLoading(false)
      })
    return () => {
      live = false
    }
  }, [path, version])
  return { data, error, loading }
}

export function Button({
  children,
  onClick,
  variant = '',
  disabled,
  type = 'button',
  className = '',
  title,
}: {
  children: ReactNode
  onClick?: () => void
  variant?: string
  disabled?: boolean
  type?: 'button' | 'submit'
  className?: string
  title?: string
}) {
  return (
    <button
      type={type}
      className={`button ${variant} ${className}`}
      disabled={disabled}
      onClick={onClick}
      title={title}
    >
      {children}
    </button>
  )
}
export function Avatar({
  name,
  size = '',
  tone = 0,
}: {
  name: string
  size?: string
  tone?: number
}) {
  return <span className={`avatar ${size} tone-${tone % 5}`}>{initials(name)}</span>
}
const labels: Record<string, string> = {
  confirmed: 'Confirmado',
  waiting: 'Na recepção',
  in_progress: 'Em atendimento',
  completed: 'Concluído',
  cancelled: 'Cancelado',
  pending: 'Pendente',
  reported: 'Laudado',
  draft: 'Rascunho',
  final: 'Finalizado',
  planned: 'Planejada',
  ready: 'Preparada',
  paid: 'Recebido',
  denied: 'Glosa',
  contacted: 'Contato registrado',
  scheduled: 'Agendado',
}
export function Badge({ value, children }: { value: string; children?: ReactNode }) {
  return (
    <span className={`badge ${value}`}>
      <i />
      {children || labels[value] || value}
    </span>
  )
}
export function PageHeading({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string
  title: string
  subtitle: string
  actions?: ReactNode
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <div className="heading-actions">{actions}</div>
    </div>
  )
}
export function Panel({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title?: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <div className="panel-heading">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}
export function Empty({
  title = 'Tudo pronto para começar',
  text = 'Os registros aparecerão aqui assim que forem adicionados.',
  action,
}: {
  title?: string
  text?: string
  action?: ReactNode
}) {
  return (
    <div className="empty">
      <span className="empty-mark">✧</span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  )
}
export function Loading({ error }: { error?: string }) {
  return error ? (
    <div className="error-state" role="alert">
      <AlertCircle size={20} />
      {error}
    </div>
  ) : (
    <div className="loading">
      <LoaderCircle className="spin" size={23} /> Carregando seu espaço…
    </div>
  )
}
export function SearchBox({
  value,
  onChange,
  placeholder = 'Buscar paciente…',
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  return (
    <div className="search-box">
      <Search size={17} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button className="icon-button" onClick={() => onChange('')} aria-label="Limpar busca">
          <X size={14} />
        </button>
      )}
    </div>
  )
}
export function Stat({
  label,
  value,
  detail,
  icon,
  tone = '',
  onClick,
}: {
  label: string
  value: ReactNode
  detail: ReactNode
  icon: ReactNode
  tone?: string
  onClick?: () => void
}) {
  return (
    <button className={`stat ${tone}`} onClick={onClick}>
      <div className="stat-top">
        <span>{label}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <strong>{value}</strong>
      <div className="stat-bottom">
        {detail}
        <ArrowUpRight size={16} />
      </div>
    </button>
  )
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  wide = false,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? 'wide' : ''}`}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <div className="modal-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar janela">
          <X size={21} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export type Field = {
  name: string
  label: string
  type?: string
  required?: boolean
  options?: { value: string; label: string }[]
  full?: boolean
  min?: number
  max?: number
  step?: string
  hint?: string
}
export function RecordForm({
  title,
  subtitle,
  fields,
  defaults = {},
  onSave,
  onClose,
  submitLabel = 'Salvar registro',
}: {
  title: string
  subtitle?: string
  fields: Field[]
  defaults?: Record<string, unknown>
  onSave: (data: Record<string, unknown>) => Promise<void>
  onClose: () => void
  submitLabel?: string
}) {
  const [values, setValues] = useState<Record<string, unknown>>(
    Object.fromEntries(
      fields.map((f) => [f.name, defaults[f.name] ?? (f.type === 'checkbox' ? false : '')]),
    ),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await onSave(values)
      onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title={title}
      subtitle={subtitle}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <form onSubmit={submit}>
        <div className="form-grid">
          {fields.map((f) => (
            <label
              className={`field ${f.full ? 'full' : ''} ${f.type === 'checkbox' ? 'check-field' : ''}`}
              key={f.name}
            >
              {f.type !== 'checkbox' && (
                <span>
                  {f.label}
                  {f.required && <b> *</b>}
                </span>
              )}
              {f.options ? (
                <select
                  required={f.required}
                  value={String(values[f.name])}
                  onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                >
                  <option value="">Selecionar…</option>
                  {f.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea
                  rows={3}
                  required={f.required}
                  value={String(values[f.name])}
                  onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                />
              ) : f.type === 'checkbox' ? (
                <>
                  <input
                    type="checkbox"
                    checked={Boolean(values[f.name])}
                    onChange={(e) => setValues({ ...values, [f.name]: e.target.checked })}
                  />
                  {f.label}
                </>
              ) : (
                <input
                  type={f.type || 'text'}
                  required={f.required}
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  value={String(values[f.name])}
                  onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                />
              )}{' '}
              {f.hint && <small>{f.hint}</small>}
            </label>
          ))}
        </div>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-footer">
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />} {submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
export const options = (values: string[]) => values.map((v) => ({ value: v, label: v }))
export function AddButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <Button variant="primary" onClick={onClick}>
      <Plus size={17} />
      {children}
    </Button>
  )
}
