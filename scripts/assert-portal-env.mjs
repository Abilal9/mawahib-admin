#!/usr/bin/env node
/**
 * Fail-closed portal env checks for VITE_APP_ENV=production.
 * Unset / staging keeps the current Pages workflow valid.
 */
import { pathToFileURL } from 'node:url'
import {
  isLocalhost,
  mentionsStagingApi,
  mentionsStagingStaff,
} from './known-staging.mjs'

export function resolveAppEnv(env = process.env) {
  const raw = (env.VITE_APP_ENV || '').trim().toLowerCase()
  if (!raw) return 'staging'
  if (raw === 'production' || raw === 'staging') return raw
  throw new Error(
    `Unsupported VITE_APP_ENV="${env.VITE_APP_ENV}". Use staging, production, or leave unset.`,
  )
}

function assertNoPublicServerSecrets(env = process.env) {
  for (const [name, value] of Object.entries(env)) {
    if (!name.startsWith('VITE_') || !value) continue
    const upper = name.toUpperCase()
    if (
      upper.includes('SECRET') ||
      upper.includes('SERVICE_ROLE') ||
      upper.includes('DATABASE') ||
      String(value).includes('service_role')
    ) {
      throw new Error(`Refusing public portal input ${name}: server secrets must not use VITE_*.`)
    }
  }
}

export function assertPortalEnv(env = process.env) {
  const appEnv = resolveAppEnv(env)
  assertNoPublicServerSecrets(env)
  if (appEnv !== 'production') return { appEnv }

  const url = (env.VITE_SUPABASE_URL || '').trim()
  const key = (env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim()
  const api = (env.VITE_API_BASE_URL || '').trim()

  if (!url || isLocalhost(url)) {
    throw new Error('VITE_APP_ENV=production requires a non-localhost VITE_SUPABASE_URL.')
  }
  if (!key) {
    throw new Error('VITE_APP_ENV=production requires VITE_SUPABASE_PUBLISHABLE_KEY.')
  }
  if (!api || isLocalhost(api)) {
    throw new Error('VITE_APP_ENV=production requires a non-localhost VITE_API_BASE_URL.')
  }
  if (mentionsStagingStaff(url)) {
    throw new Error('VITE_APP_ENV=production refuses the known staging staff Auth project.')
  }
  if (mentionsStagingApi(api)) {
    throw new Error('VITE_APP_ENV=production refuses the known staging API host.')
  }
  return { appEnv }
}

const invokedDirectly =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href

if (invokedDirectly) {
  try {
    const result = assertPortalEnv(process.env)
    console.log(`assert-portal-env: ok (${result.appEnv})`)
  } catch (error) {
    console.error(String(error.message || error))
    process.exit(1)
  }
}
