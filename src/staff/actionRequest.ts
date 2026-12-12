import { useRef } from 'react'

/** Stable fingerprint for binding an idempotency key to one operation payload. */
export function fingerprintOf(parts: Record<string, unknown>): string {
  return JSON.stringify(normalize(parts))
}

function normalize(value: unknown): unknown {
  if (typeof value === 'string') return value.trim()
  if (Array.isArray(value)) return value.map(normalize)
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, entry]) => [key, normalize(entry)])
    return Object.fromEntries(entries)
  }
  return value
}

type BoundRequest<TBody> = {
  fingerprint: string
  key: string
  frozenBody: TBody
}

/**
 * Binds a request key to operation + target + submitted payload.
 * Reuses the same key only while the last outcome was uncertain and the
 * fingerprint is unchanged. Resends the frozen body on retry.
 */
export function useActionRequest<TBody>() {
  const bound = useRef<BoundRequest<TBody> | null>(null)
  const inFlight = useRef(false)

  return {
    begin(fingerprint: string, body: TBody): { key: string; body: TBody } | null {
      if (inFlight.current) return null
      if (!bound.current || bound.current.fingerprint !== fingerprint) {
        bound.current = {
          fingerprint,
          key: crypto.randomUUID(),
          frozenBody: body,
        }
      }
      inFlight.current = true
      return { key: bound.current.key, body: bound.current.frozenBody }
    },
    /** Keep the key after uncertain; release after any definite outcome. */
    settle(outcome: 'uncertain' | 'release') {
      inFlight.current = false
      if (outcome === 'release') bound.current = null
    },
    /** Retry the frozen uncertain request without rebuilding the body. */
    retrySame(): { key: string; body: TBody } | null {
      if (inFlight.current || !bound.current) return null
      inFlight.current = true
      return { key: bound.current.key, body: bound.current.frozenBody }
    },
    release() {
      inFlight.current = false
      bound.current = null
    },
    busy() {
      return inFlight.current
    },
  }
}
