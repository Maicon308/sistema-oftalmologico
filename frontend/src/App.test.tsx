// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import type { Encounter, Patient } from './types'

const clinic = {
  id: 1,
  name: 'Íris · Teste',
  doctor_name: 'Dra. Teste',
  registration: '',
  address: '',
  phone: '',
}
const patient: Patient = {
  id: 'patient-1',
  name: 'Paciente Fictícia',
  birth_date: '1980-05-10',
  phone: '',
  email: '',
  insurance: 'Particular',
  source: 'Indicação',
  allergies: '',
  medications: '',
  ocular_history: '',
  tags: [],
  active: true,
  contact_consent: false,
}
let authenticated = true
let role = 'doctor'
let patients: Patient[] = []
let encounters: Encounter[] = []
let conflict = false
const mutations: { url: string; body: Record<string, unknown> }[] = []

beforeEach(() => {
  authenticated = true
  role = 'doctor'
  patients = [patient]
  encounters = []
  conflict = false
  mutations.length = 0
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'confirm',
    vi.fn(() => false),
  )
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init: RequestInit = {}) => {
      const url = String(input)
      const method = init.method || 'GET'
      const body = init.body ? JSON.parse(init.body as string) : {}
      const response = (value: unknown, status = 200) =>
        new Response(JSON.stringify(value), {
          status,
          headers: { 'Content-Type': 'application/json' },
        })
      if (method !== 'GET') mutations.push({ url, body })
      if (url === '/api/session/')
        return response({
          authenticated,
          demo: true,
          csrfToken: 'test-token',
          user: { name: 'Dra. Teste', role },
          clinic,
        })
      if (url === '/api/auth/login/') {
        authenticated = true
        return response({ ok: true, csrfToken: 'new-token' })
      }
      if (url === '/api/auth/logout/') {
        authenticated = false
        return response({ ok: true })
      }
      if (url === '/api/dashboard/')
        return response({
          date: '2026-12-15',
          patients: patients.length,
          appointments: 0,
          completed: 0,
          waiting: 0,
          revenue: '0',
          receivable: '0',
          followups: 0,
          exams_pending: 0,
          surgeries: 0,
        })
      if (url === '/api/patients/' && method === 'POST') {
        const created = { ...patient, ...body, id: 'patient-2' }
        patients.push(created)
        return response(created, 201)
      }
      if (url.startsWith('/api/patients/')) return response(patients)
      if (url === '/api/appointments/' && method === 'POST')
        return conflict
          ? response({ starts_at: ['Já existe um atendimento neste intervalo.'] }, 400)
          : response({ ...body, id: 'appointment-1' }, 201)
      if (url.startsWith('/api/appointments/')) return response([])
      if (url === '/api/encounters/' && method === 'POST') {
        const record = {
          ...body,
          id: 'encounter-1',
          created_at: '2026-12-15T10:00:00-03:00',
          author_name: 'Dra. Teste',
        } as unknown as Encounter
        encounters.unshift(record)
        return response(record, 201)
      }
      if (url.startsWith('/api/encounters/')) return response(encounters)
      if (url === '/api/settings/') return response(clinic)
      if (url === '/api/integrations/')
        return response([
          {
            id: 'ai',
            name: 'Copiloto',
            provider: 'OpenAI',
            configured: false,
            detail: 'Não configurado',
          },
        ])
      if (
        [
          '/api/exams/',
          '/api/surgeries/',
          '/api/charges/',
          '/api/followups/',
          '/api/audit/',
          '/api/prescriptions/',
        ].some((route) => url.startsWith(route))
      )
        return response([])
      throw new Error(`Unexpected request: ${method} ${url}`)
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function openPage(label: string) {
  const nav = await screen.findByRole('navigation')
  await userEvent.click(within(nav).getByRole('button', { name: label }))
}

describe('Fluxos do consultório', () => {
  it('entra na demonstração e carrega indicadores reais da API', async () => {
    authenticated = false
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /Explorar demonstração/ }))
    await screen.findByRole('heading', { name: 'Olá, Dra. Teste.' })
    expect(mutations.find((m) => m.url === '/api/auth/login/')?.body).toEqual({
      username: '',
      password: '',
      demo: true,
    })
    expect(screen.getByRole('button', { name: /Atendimentos hoje/ }).textContent).toContain('00')
  })
  it('cadastra um paciente e atualiza a lista após salvar', async () => {
    render(<App />)
    await openPage('Pacientes')
    await userEvent.click(screen.getByRole('button', { name: 'Novo paciente' }))
    await userEvent.type(screen.getByLabelText(/Nome completo/), 'Novo Paciente Teste')
    fireEvent.change(screen.getByLabelText(/Nascimento/), { target: { value: '1990-04-15' } })
    await userEvent.click(screen.getByRole('button', { name: 'Salvar registro' }))
    await screen.findByText('Paciente cadastrado.')
    expect(mutations.find((m) => m.url === '/api/patients/')?.body.name).toBe('Novo Paciente Teste')
    expect(await screen.findByRole('button', { name: /Novo Paciente Teste/ })).toBeTruthy()
  })
  it('mantém o formulário de agendamento aberto quando há conflito', async () => {
    conflict = true
    render(<App />)
    await openPage('Agenda')
    await userEvent.click(screen.getByRole('button', { name: 'Novo agendamento' }))
    await userEvent.selectOptions(screen.getByLabelText(/Paciente/), 'patient-1')
    await userEvent.click(screen.getByRole('button', { name: 'Agendar atendimento' }))
    await screen.findByRole('alert')
    expect(screen.getByRole('alert').textContent).toContain('Já existe um atendimento')
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(mutations.find((m) => m.url === '/api/appointments/')?.body.starts_at).toMatch(/-03:00$/)
  })
  it('salva uma evolução com medidas vazias como ausentes', async () => {
    render(<App />)
    await openPage('Cockpit clínico')
    await screen.findByLabelText('Avaliação / hipótese diagnóstica')
    await userEvent.type(
      screen.getByLabelText('Avaliação / hipótese diagnóstica'),
      'Avaliação ditada no teste',
    )
    await userEvent.type(
      screen.getByLabelText('Conduta e acompanhamento'),
      'Conduta registrada no teste',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }))
    await screen.findByText('Rascunho salvo no prontuário.')
    expect(mutations.find((m) => m.url === '/api/encounters/')?.body).toMatchObject({
      patient: 'patient-1',
      status: 'draft',
      pio_od: null,
      pio_oe: null,
      assessment: 'Avaliação ditada no teste',
    })
  })
  it('protege alterações clínicas antes de navegar para outro módulo', async () => {
    render(<App />)
    await openPage('Cockpit clínico')
    await screen.findByLabelText('Queixa principal')
    await userEvent.type(screen.getByLabelText('Queixa principal'), 'Não perder esta nota')
    await openPage('Pacientes')
    expect(window.confirm).toHaveBeenCalled()
    expect(screen.getByLabelText('Queixa principal')).toBeTruthy()
    expect((screen.getByLabelText('Queixa principal') as HTMLTextAreaElement).value).toBe(
      'Não perder esta nota',
    )
  })
  it('não apresenta navegação clínica para a recepção', async () => {
    role = 'reception'
    render(<App />)
    const nav = await screen.findByRole('navigation')
    expect(within(nav).queryByRole('button', { name: 'Cockpit clínico' })).toBeNull()
    expect(within(nav).queryByRole('button', { name: 'Central de exames' })).toBeNull()
    expect(within(nav).getByRole('button', { name: 'Agenda' })).toBeTruthy()
  })
  it('mostra uma integração pendente sem habilitar envio ao provedor', async () => {
    render(<App />)
    await openPage('Cockpit clínico')
    await userEvent.click(await screen.findByRole('button', { name: 'Copiloto' }))
    await screen.findByText(/Integração de IA não configurada/)
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Organizar rascunho' }) as HTMLButtonElement).disabled,
      ).toBe(true),
    )
    expect(mutations.some((m) => m.url.startsWith('/api/ai/'))).toBe(false)
  })
})
