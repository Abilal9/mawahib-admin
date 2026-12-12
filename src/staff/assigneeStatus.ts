/** Neutral assignee membership labels. Never mention issuer or organization. */
export function assigneeMembershipSuffix(status: string | undefined | null): string {
  if (!status || status === 'active') return ''
  if (status === 'inactive') return ' (no longer active)'
  return ' (unavailable)'
}

export function assigneeAssignmentExplanation(
  label: string,
  status: string | undefined | null,
  canReassign: boolean,
): string {
  if (!status || status === 'active') {
    return `Assigned to ${label}. Only the assigned reviewer can handle this case.`
  }
  const state =
    status === 'inactive'
      ? `${label}, who is no longer active`
      : `${label}, who is unavailable for this case`
  const reassign = canReassign ? ' Reassign or unassign it before handling it.' : ''
  return `Assigned to ${state}.${reassign}`
}
