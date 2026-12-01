import { describe, expect, it } from 'vitest'
import { toCoachInput } from './personal-coach-validation'
import { VINH_GIANG_COACH } from './vinh-giang'

describe('the Vinh Giang seed', () => {
  it('starts with the persona prompt', () => {
    expect(VINH_GIANG_COACH.method.startsWith('Você é Vinh Giang')).toBe(true)
  })

  it('carries the reference knowledge with the five frameworks', () => {
    const { method } = VINH_GIANG_COACH
    expect(method).toContain('CONHECIMENTO DE REFERÊNCIA')
    expect(method).toMatch(/PAT:[\s\S]*PREP:[\s\S]*ACQ:[\s\S]*CLEAR[\s\S]*STATE/)
  })

  it('has no leftover citation marks', () => {
    expect(VINH_GIANG_COACH.method).not.toMatch(/more_horiz|[a-z.)]\d+\s*$/m)
  })

  it('passes the coach validation unchanged', () => {
    expect(toCoachInput(VINH_GIANG_COACH)).toEqual(VINH_GIANG_COACH)
  })
})
