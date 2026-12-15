export interface Clinic {
  id: number
  name: string
  doctor_name: string
  registration: string
  address: string
  phone: string
}
export interface Session {
  authenticated: boolean
  csrfToken: string
  demo: boolean
  user?: { name: string; role: string }
  clinic?: Clinic
}
export interface Patient {
  id: string
  name: string
  birth_date: string
  phone: string
  email: string
  insurance: string
  source: string
  allergies: string
  medications: string
  ocular_history: string
  tags: string[]
  contact_consent: boolean
  active: boolean
}
export interface Appointment {
  id: string
  patient: string
  patient_name: string
  insurance: string
  starts_at: string
  duration: number
  kind: string
  status: string
  location: string
  notes: string
}
export interface RefractionEye {
  sphere?: string
  cylinder?: string
  axis?: string
  addition?: string
  prism?: string
  base?: string
  dnp?: string
  acuity?: string
  near_acuity?: string
  uncorrected_acuity?: string
}
export interface Refraction {
  od: RefractionEye
  oe: RefractionEye
}
export type Drawing = number[][][]
export interface Encounter {
  id: string
  patient: string
  created_at: string
  author_name: string
  specialty: string
  complaint: string
  anamnesis: string
  examination: string
  assessment: string
  plan: string
  pio_od: string | null
  pio_oe: string | null
  refraction: Refraction
  drawing: Drawing
  status: string
}
export interface Exam {
  id: string
  patient: string
  patient_name: string
  kind: string
  eye: string
  performed_on: string
  image_url: string | null
  report: string
  status: string
}
export interface Surgery {
  id: string
  patient: string
  patient_name: string
  procedure: string
  eye: string
  scheduled_at: string
  hospital: string
  team: string
  lens_model: string
  lens_power: string | null
  lens_serial: string
  formula: string
  target_refraction: string | null
  residual_refraction: string | null
  checklist: Record<string, boolean>
  status: string
}
export interface Charge {
  id: string
  patient: string
  patient_name: string
  description: string
  amount: string
  due_date: string
  paid_date: string | null
  payer: string
  method: string
  status: string
}
export interface FollowUp {
  id: string
  patient: string
  patient_name: string
  kind: string
  due_date: string
  message: string
  status: string
  contact_consent: boolean
}
export interface Prescription {
  id: string
  patient: string
  patient_name: string
  kind: string
  content: {
    refraction?: Refraction
    lens?: string
    text?: string
    brand?: string
    base_curve?: string
    diameter?: string
    replacement?: string
  }
  instructions: string
  created_at: string
  status: string
}
export interface Integration {
  id: string
  name: string
  provider: string
  configured: boolean
  detail: string
}
export interface Dashboard {
  date: string
  patients: number
  appointments: number
  completed: number
  waiting: number
  revenue: string
  receivable: string
  followups: number
  exams_pending?: number
  surgeries?: number
}
