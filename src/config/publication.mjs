// @ts-check

const DAY_MS = 24 * 60 * 60 * 1000
export const PUBLICATION_DURATION_MS = 14 * DAY_MS

/**
 * @param {{ authorizedAt: string | null, durationDays?: number }} configuration
 * @param {number} [now]
 * @returns {{ status: 'inactive' | 'active' | 'expired', expiresAt: string | null }}
 */
export function publicationState(configuration, now = Date.now()) {
  const { authorizedAt, durationDays = 14 } = configuration
  if (!Number.isSafeInteger(durationDays) || durationDays < 1 || !Number.isFinite(now)) {
    throw new Error('durationDays debe ser un entero positivo y el reloj debe ser válido')
  }
  if (authorizedAt === null) return { status: 'inactive', expiresAt: null }

  if (typeof authorizedAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(authorizedAt)) {
    throw new Error('authorizedAt debe ser null o una fecha ISO 8601 en UTC')
  }

  const start = Date.parse(authorizedAt)
  const canonical = authorizedAt.length === 20 ? authorizedAt.slice(0, -1) + '.000Z' : authorizedAt
  if (!Number.isFinite(start) || new Date(start).toISOString() !== canonical) {
    throw new Error('authorizedAt contiene una fecha UTC inválida')
  }

  const end = start + durationDays * DAY_MS
  const expiresAt = new Date(end).toISOString()
  if (now < start) return { status: 'inactive', expiresAt }
  if (now >= end) return { status: 'expired', expiresAt }
  return { status: 'active', expiresAt }
}
