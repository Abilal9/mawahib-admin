import type { AdminResult } from './adminTypes'

const UNCERTAIN =
  "We couldn't confirm whether this was saved. Nothing will be sent again automatically."

export function engagementConflictMessage(
  code: string | undefined,
  caseId?: string,
): string {
  switch (code) {
    case 'ENGAGEMENT_ALREADY_CLOSED':
      return 'Mawahib already closed this work. Nothing else was changed.'
    case 'ENGAGEMENT_CHANGED':
      return 'This engagement changed. Review the latest details and confirm again.'
    case 'DISPUTE_CASE_OPEN':
      return caseId
        ? 'An open dispute case now covers this work. Close it from the case.'
        : 'An open dispute case now covers this work. Close it from the case.'
    case 'PAYMENT_HISTORY_UNSUPPORTED':
      return "This work can't be closed here because of its payment history."
    case 'IDEMPOTENCY_KEY_REUSED':
      return "This didn't match the earlier attempt. Review the details and submit again."
    case 'FOLLOW_UP_ALREADY_RECORDED':
      return 'Financial follow-up is already recorded.'
    case 'FOLLOW_UP_NOT_REQUIRED':
    case 'FOLLOW_UP_NOT_RECORDED':
      return "This closure doesn't need financial follow-up."
    case 'ENGAGEMENT_ALREADY_CANCELLED':
      return 'Mawahib already cancelled this unpaid work.'
    default:
      return 'This engagement changed. Review the latest details and confirm again.'
  }
}

export function engagementActionFailureMessage<T>(
  result: Extract<AdminResult<T>, { ok: false }>,
): string {
  if (result.kind === 'uncertain') return UNCERTAIN
  if (result.kind === 'conflict') return engagementConflictMessage(result.code, result.caseId)
  if (result.kind === 'invalid') {
    return 'Check the reason, how this started, and the confirmation.'
  }
  if (result.kind === 'participant') {
    return "You are linked to a participant in this engagement, so you can't take this action."
  }
  if (result.kind === 'unavailable') {
    return 'The staff service is temporarily unavailable. Nothing was saved. Try again.'
  }
  if (result.kind === 'denied') return 'Staff access is not active for this account.'
  if (result.kind === 'expired') return 'Your session has expired. Sign in again.'
  if (result.kind === 'not-found') return 'This engagement is no longer available.'
  return 'The staff service is temporarily unavailable. Try again.'
}

export { UNCERTAIN as ENGAGEMENT_UNCERTAIN_MESSAGE }
