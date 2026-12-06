#!/usr/bin/env node
import assert from 'node:assert/strict'
import {
  STAGING_API_BASE_URL,
  STAGING_STAFF_SUPABASE_URL,
} from './known-staging.mjs'
import { assertPortalEnv } from './assert-portal-env.mjs'

assert.equal(assertPortalEnv({}).appEnv, 'staging')
assert.equal(
  assertPortalEnv({
    VITE_APP_ENV: 'staging',
    VITE_SUPABASE_URL: STAGING_STAFF_SUPABASE_URL,
    VITE_API_BASE_URL: STAGING_API_BASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY: 'publishable',
  }).appEnv,
  'staging',
)

assert.throws(
  () => assertPortalEnv({ VITE_APP_ENV: 'prodution' }),
  /Unsupported VITE_APP_ENV/,
)
assert.throws(
  () =>
    assertPortalEnv({
      VITE_APP_ENV: 'staging',
      VITE_DATABASE_URL: 'postgresql://nope',
    }),
  /server secrets/,
)
assert.throws(
  () => assertPortalEnv({ VITE_APP_ENV: 'production' }),
  /non-localhost VITE_SUPABASE_URL/,
)
assert.throws(
  () =>
    assertPortalEnv({
      VITE_APP_ENV: 'production',
      VITE_SUPABASE_URL: STAGING_STAFF_SUPABASE_URL,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'publishable',
      VITE_API_BASE_URL: 'https://api.example/api/v1',
    }),
  /known staging staff/,
)
assert.throws(
  () =>
    assertPortalEnv({
      VITE_APP_ENV: 'production',
      VITE_SUPABASE_URL: 'https://prodstaffref00001.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'publishable',
      VITE_API_BASE_URL: STAGING_API_BASE_URL,
    }),
  /known staging API host/,
)
assert.throws(
  () =>
    assertPortalEnv({
      VITE_APP_ENV: 'production',
      VITE_SUPABASE_URL: 'https://prodstaffref00001.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'publishable',
      VITE_API_BASE_URL: 'https://api.example/api/v1',
      VITE_DATABASE_URL: 'postgresql://nope',
    }),
  /server secrets/,
)

assert.equal(
  assertPortalEnv({
    VITE_APP_ENV: 'production',
    VITE_SUPABASE_URL: 'https://prodstaffref00001.supabase.co',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'publishable',
    VITE_API_BASE_URL: 'https://api.example/api/v1',
  }).appEnv,
  'production',
)

console.log('check-portal-env: ok')
