import { describe, expect, it } from 'vitest'
import { assigneeAssignmentExplanation, assigneeMembershipSuffix } from './assigneeStatus'

describe('assigneeMembershipSuffix', () => {
  it('keeps inactive wording and uses unavailable for other non-active statuses', () => {
    expect(assigneeMembershipSuffix('active')).toBe('')
    expect(assigneeMembershipSuffix(undefined)).toBe('')
    expect(assigneeMembershipSuffix('inactive')).toBe(' (no longer active)')
    expect(assigneeMembershipSuffix('unavailable')).toBe(' (unavailable)')
    expect(assigneeMembershipSuffix('pending')).toBe(' (unavailable)')
    expect(assigneeMembershipSuffix('recovery')).toBe(' (unavailable)')
  })
})

describe('assigneeAssignmentExplanation', () => {
  it('uses neutral unavailable copy without naming an issuer', () => {
    const text = assigneeAssignmentExplanation('Ada', 'unavailable', true)
    expect(text).toContain('unavailable for this case')
    expect(text).toContain('Reassign or unassign')
    expect(text.toLowerCase()).not.toContain('issuer')
    expect(text.toLowerCase()).not.toContain('organization')
    expect(text).not.toContain('no longer active')
  })

  it('keeps inactive wording distinct from unavailable', () => {
    expect(assigneeAssignmentExplanation('Ada', 'inactive', false)).toContain('no longer active')
    expect(assigneeAssignmentExplanation('Ada', 'inactive', false)).not.toContain('Reassign')
  })
})
