import { describe, expect, it } from 'vitest'
import { transpose } from './clinical'

describe('Transposição cilíndrica', () => {
  it('preserva equivalência óptica e gira eixo em 90 graus', () => {
    expect(transpose({ sphere: '-1.25', cylinder: '-0.50', axis: '90' })).toMatchObject({
      sphere: '-1.75',
      cylinder: '0.50',
      axis: '180',
    })
    expect(transpose({ sphere: '2', cylinder: '1', axis: '135' })).toMatchObject({
      sphere: '3.00',
      cylinder: '-1.00',
      axis: '45',
    })
  })
  it('retorna à medida original após duas transposições', () => {
    for (const axis of [1, 45, 90, 135, 180]) {
      const r = transpose(
        transpose({
          sphere: '-2.00',
          cylinder: '-1.25',
          axis: String(axis),
          addition: '2.00',
          acuity: '20/20',
        }),
      )
      expect(r).toEqual({
        sphere: '-2.00',
        cylinder: '-1.25',
        axis: String(axis),
        addition: '2.00',
        acuity: '20/20',
      })
    }
  })
  it('não transforma campos em branco em medidas zero', () => {
    expect(() => transpose({ sphere: '', cylinder: '-1', axis: '90' })).toThrow()
    expect(() => transpose({ sphere: '1', cylinder: '-1' })).toThrow()
  })
  it('recusa eixos fora dos limites e valores não numéricos', () => {
    for (const axis of ['-1', '181', 'NaN'])
      expect(() => transpose({ sphere: '1', cylinder: '-1', axis })).toThrow()
    expect(() => transpose({ sphere: 'Infinity', cylinder: '-1', axis: '90' })).toThrow()
  })
})
