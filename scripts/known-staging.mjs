/** Public fingerprints of the current shared staging stack. */
export const STAGING_PRODUCT_SUPABASE_REF = 'mrtsjgrsponzqrzptymg'
export const STAGING_STAFF_SUPABASE_REF = 'rjqazivpwvhztgfbqjkq'
export const STAGING_API_HOST = 'mawahib-backend-production.up.railway.app'
export const STAGING_APD_ORIGIN = 'https://admin.mawahib.io'
export const STAGING_API_BASE_URL = `https://${STAGING_API_HOST}/api/v1`
export const STAGING_STAFF_SUPABASE_URL = `https://${STAGING_STAFF_SUPABASE_REF}.supabase.co`

export function isLocalhost(url) {
  return /^(https?:\/\/)?(localhost|127\.0\.0\.1)(:|\/|$)/i.test(String(url || ''))
}

export function mentionsStagingApi(url) {
  return String(url || '').toLowerCase().includes(STAGING_API_HOST.toLowerCase())
}

export function mentionsStagingStaff(url) {
  return String(url || '').toLowerCase().includes(STAGING_STAFF_SUPABASE_REF)
}
