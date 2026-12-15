let csrfToken = ''
export const setCsrf = (value: string) => {
  csrfToken = value
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isForm = options.body instanceof FormData
  const response = await fetch(`/api/${path}`, {
    ...options,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      ...(!isForm ? { 'Content-Type': 'application/json' } : {}),
      'X-CSRFToken': csrfToken,
      ...options.headers,
    },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const flatten = (value: unknown): string =>
      typeof value === 'string'
        ? value
        : Array.isArray(value)
          ? value.map(flatten).join(' ')
          : value && typeof value === 'object'
            ? Object.entries(value)
                .map(
                  ([k, v]) =>
                    `${k === 'detail' || k === 'non_field_errors' ? '' : k + ': '}${flatten(v)}`,
                )
                .join(' ')
            : 'Não foi possível concluir.'
    throw new Error(flatten(data))
  }
  return data as T
}
export const post = <T>(path: string, data: unknown) =>
  api<T>(path, { method: 'POST', body: JSON.stringify(data) })
export const patch = <T>(path: string, data: unknown) =>
  api<T>(path, { method: 'PATCH', body: JSON.stringify(data) })
export const money = (value: string | number) =>
  Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const dateLabel = (value: string, options?: Intl.DateTimeFormatOptions) =>
  new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString('pt-BR', options)
export const timeLabel = (value: string) =>
  new Date(value).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  })
export const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
export const initials = (name: string) =>
  name
    .replace(/^(Dra?\.)\s*/, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((v) => v[0])
    .join('')
export const age = (birth: string) => {
  const now = new Date()
  const dob = new Date(`${birth}T12:00:00`)
  return (
    now.getFullYear() -
    dob.getFullYear() -
    (now.getMonth() < dob.getMonth() ||
    (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate())
      ? 1
      : 0)
  )
}
