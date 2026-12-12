import { describe, expect, it } from 'vitest'
import { engagementActionFailureMessage, engagementConflictMessage } from './engagementActionCopy'

describe('uncertain marketplace reconciliation attribution', () => {
  it('treats an already-closed engagement as conflict, not operator success', () => {
    expect(engagementConflictMessage('ENGAGEMENT_ALREADY_CLOSED')).toBe(
      'Mawahib already closed this work. Nothing else was changed.',
    )
    expect(
      engagementActionFailureMessage({
        ok: false,
        kind: 'conflict',
        code: 'ENGAGEMENT_ALREADY_CLOSED',
      }),
    ).toBe('Mawahib already closed this work. Nothing else was changed.')
  })

  it('does not use generic cancelled wording for unpaid cancel conflicts', () => {
    expect(engagementConflictMessage('ENGAGEMENT_ALREADY_CANCELLED')).toBe(
      'Mawahib already cancelled this unpaid work.',
    )
  })

  it('keeps follow-up already recorded as conflict copy', () => {
    expect(engagementConflictMessage('FOLLOW_UP_ALREADY_RECORDED')).toBe(
      'Financial follow-up is already recorded.',
    )
  })
})
