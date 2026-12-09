import { describe, expect, it } from 'vitest'
import { publicationState, PUBLICATION_DURATION_MS } from '../../src/config/publication.mjs'

const authorizedAt = '2026-12-09T18:00:00Z'
const start = Date.parse(authorizedAt)
const end = start + PUBLICATION_DURATION_MS
const expiresAt = '2026-12-23T18:00:00.000Z'

describe('vigencia de publicación', () => {
  it('mantiene el sitio neutro si no hay autorización', () => {
    expect(publicationState({ authorizedAt: null }, start)).toEqual({
      status: 'inactive',
      expiresAt: null,
    })
  })

  it.each([
    [start - 1, 'inactive'],
    [start, 'active'],
    [end - 1, 'active'],
    [end, 'expired'],
    [end + 365 * 86400000, 'expired'],
  ] as const)('calcula el estado en el instante %s', (now, status) => {
    expect(publicationState({ authorizedAt }, now)).toEqual({ status, expiresAt })
  })

  it('conserva el plazo original en builds posteriores', () => {
    expect(publicationState({ authorizedAt }, start).expiresAt).toEqual(
      publicationState({ authorizedAt }, start + 3 * 86400000).expiresAt,
    )
  })

  it('permite ajustar el plazo en la configuración versionada', () => {
    expect(publicationState({ authorizedAt, durationDays: 2 }, start)).toEqual({
      status: 'active',
      expiresAt: '2026-12-11T18:00:00.000Z',
    })
    expect(() => publicationState({ authorizedAt, durationDays: 0 }, start))
      .toThrow(/durationDays/)
  })

  it('admite milisegundos explícitos', () => {
    expect(publicationState({ authorizedAt: '2026-12-09T18:00:00.123Z' }, start + 123))
      .toEqual({ status: 'active', expiresAt: '2026-12-23T18:00:00.123Z' })
  })

  it.each(['2026-12-09', '2026-12-09T18:00:00-06:00', '2026-02-29T18:00:00Z', ''])(
    'rechaza fechas ambiguas o inválidas como %j',
    (invalid) => {
      expect(() => publicationState({ authorizedAt: invalid }, start)).toThrow(/authorizedAt/)
    },
  )
})
