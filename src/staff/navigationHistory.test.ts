import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  clearNavigationHistory,
  hasEarlierPortalEntry,
  pushPortalRoute,
  replacePortalRoute,
  routeForPopState,
} from './navigationHistory'

afterEach(() => {
  clearNavigationHistory()
  vi.restoreAllMocks()
})

describe('navigationHistory', () => {
  it('pushes detail opens and replaces list filter changes without putting data in the URL', () => {
    const push = vi.spyOn(history, 'pushState')
    const replace = vi.spyOn(history, 'replaceState')
    const href = location.href
    replacePortalRoute({ name: 'users', query: '', cursor: null })
    expect(replace).toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
    pushPortalRoute({ name: 'user', id: 'u1', returnTo: { name: 'users', query: 'ada', cursor: null } })
    expect(push).toHaveBeenCalledWith(
      expect.objectContaining({ mawahibNav: expect.any(String) }),
      '',
      href,
    )
    replacePortalRoute({ name: 'users', query: 'ada', cursor: 'c1' })
    expect(location.href).toBe(href)
    expect(hasEarlierPortalEntry()).toBe(true)
  })

  it('restores a known popstate entry and falls back to home for unknown nonces', () => {
    replacePortalRoute({ name: 'home' })
    const id = pushPortalRoute({ name: 'disputes', q: '', statuses: [], assignment: [], engagementState: [], cursor: null })
    const known = routeForPopState({ mawahibNav: id })
    expect(known).toEqual(expect.objectContaining({
      route: expect.objectContaining({ name: 'disputes' }),
    }))
    expect(routeForPopState({ mawahibNav: 'missing' })).toBe('home')
    expect(routeForPopState(null)).toBeNull()
  })

  it('keeps earlier entries after browser forward restore', () => {
    replacePortalRoute({ name: 'home' })
    const first = pushPortalRoute({ name: 'users', query: '', cursor: null })
    const second = pushPortalRoute({ name: 'user', id: 'u1', returnTo: { name: 'users', query: '', cursor: null } })
    routeForPopState({ mawahibNav: first })
    expect(hasEarlierPortalEntry()).toBe(true)
    routeForPopState({ mawahibNav: second })
    expect(hasEarlierPortalEntry()).toBe(true)
  })
})
