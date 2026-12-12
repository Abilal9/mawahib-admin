import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { fingerprintOf, useActionRequest } from './actionRequest'

describe('fingerprintOf', () => {
  it('normalizes key order and trims strings', () => {
    expect(fingerprintOf({ b: '  two ', a: 'one' })).toBe(fingerprintOf({ a: 'one', b: 'two' }))
  })
})

describe('useActionRequest', () => {
  it('reuses the key only for an unchanged uncertain retry', () => {
    const { result } = renderHook(() => useActionRequest<{ note: string }>())
    const first = result.current.begin(fingerprintOf({ note: 'same' }), { note: 'same' })
    expect(first).not.toBeNull()
    result.current.settle('uncertain')
    const retry = result.current.retrySame()
    expect(retry?.key).toBe(first!.key)
    expect(retry?.body).toEqual({ note: 'same' })
    result.current.settle('release')
    const next = result.current.begin(fingerprintOf({ note: 'same' }), { note: 'same' })
    expect(next?.key).not.toBe(first!.key)
  })

  it('issues a new key when the fingerprint changes', () => {
    const { result } = renderHook(() => useActionRequest<{ note: string }>())
    const first = result.current.begin(fingerprintOf({ note: 'one' }), { note: 'one' })
    result.current.settle('uncertain')
    const second = result.current.begin(fingerprintOf({ note: 'two' }), { note: 'two' })
    expect(second?.key).not.toBe(first!.key)
  })

  it('blocks a second begin while in flight', () => {
    const { result } = renderHook(() => useActionRequest<{ note: string }>())
    expect(result.current.begin(fingerprintOf({ note: 'a' }), { note: 'a' })).not.toBeNull()
    expect(result.current.begin(fingerprintOf({ note: 'a' }), { note: 'a' })).toBeNull()
  })
})
