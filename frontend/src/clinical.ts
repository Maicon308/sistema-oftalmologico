import type { RefractionEye } from './types'

export function transpose(eye: RefractionEye): RefractionEye {
  if ([eye.sphere, eye.cylinder, eye.axis].some((v) => v === undefined || v === ''))
    throw new Error('Preencha esférico, cilindro e eixo antes de transpor.')
  const sphere = Number(eye.sphere),
    cylinder = Number(eye.cylinder),
    axis = Number(eye.axis)
  if (![sphere, cylinder, axis].every(Number.isFinite) || axis < 0 || axis > 180)
    throw new Error('Valores de refração inválidos.')
  return {
    ...eye,
    sphere: (sphere + cylinder).toFixed(2),
    cylinder: (-cylinder).toFixed(2),
    axis: String((axis + 90) % 180 || 180),
  }
}
export const signed = (value: string | undefined) =>
  value === undefined || value === ''
    ? '—'
    : `${Number(value) > 0 ? '+' : ''}${Number(value).toFixed(2)}`
