import type { AdminRoute } from './adminTypes'

type NavEntry = { route: AdminRoute; scrollY: number }

const entries = new Map<string, NavEntry>()
const stack: string[] = []
let currentNonce: string | null = null

function nonce(): string {
  return crypto.randomUUID()
}

export function clearNavigationHistory(): void {
  entries.clear()
  stack.length = 0
  currentNonce = null
  if (typeof history !== 'undefined') {
    history.replaceState(null, '', location.href)
  }
}

/** Push a new portal history entry (section or detail open). */
export function pushPortalRoute(route: AdminRoute): string {
  const id = nonce()
  entries.set(id, { route, scrollY: typeof window !== 'undefined' ? window.scrollY : 0 })
  const idx = currentNonce ? stack.indexOf(currentNonce) : -1
  if (idx >= 0) stack.splice(idx + 1)
  else stack.length = 0
  stack.push(id)
  currentNonce = id
  history.pushState({ mawahibNav: id }, '', location.href)
  return id
}

/** Replace the current entry (filter/search/pagination within a list). */
export function replacePortalRoute(route: AdminRoute): string {
  const id = currentNonce ?? nonce()
  const previous = entries.get(id)
  entries.set(id, {
    route,
    scrollY: previous?.scrollY ?? (typeof window !== 'undefined' ? window.scrollY : 0),
  })
  currentNonce = id
  if (!stack.includes(id)) stack.push(id)
  history.replaceState({ mawahibNav: id }, '', location.href)
  return id
}

export function rememberScroll(): void {
  if (!currentNonce) return
  const entry = entries.get(currentNonce)
  if (!entry) return
  entries.set(currentNonce, { ...entry, scrollY: window.scrollY })
}

export function routeForPopState(state: unknown): { route: AdminRoute; scrollY: number } | 'home' | null {
  if (!state || typeof state !== 'object' || !('mawahibNav' in state)) return null
  const id = (state as { mawahibNav?: unknown }).mawahibNav
  if (typeof id !== 'string') return 'home'
  const entry = entries.get(id)
  if (!entry) return 'home'
  currentNonce = id
  const idx = stack.indexOf(id)
  if (idx >= 0) stack.length = idx + 1
  else stack.push(id)
  return entry
}

export function hasEarlierPortalEntry(): boolean {
  const idx = currentNonce ? stack.indexOf(currentNonce) : -1
  return idx > 0
}

export function syncCurrentNonceFromHistory(): void {
  const state = history.state
  if (state && typeof state === 'object' && 'mawahibNav' in state) {
    const id = (state as { mawahibNav?: unknown }).mawahibNav
    if (typeof id === 'string' && entries.has(id)) currentNonce = id
  }
}
