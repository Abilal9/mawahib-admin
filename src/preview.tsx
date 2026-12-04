import { StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import type { AdminRecords, AdminRoute, OperationsOverview, StaffUserDetail, StaffUserSummary } from './staff/adminTypes'
import { EMPTY_DISPUTES } from './staff/adminTypes'
import { InvitationScreen } from './staff/InvitationScreen'
import { StaffPortal } from './staff/StaffPortal'
import type { StaffAccessClient, StaffAuthClient } from './staff/types'

const previewUserId = '11111111-1111-4111-8111-111111111111'
const previewDisputeId = '22222222-2222-4222-8222-222222222222'

const previewUser: StaffUserSummary = {
  id: previewUserId,
  email: 'ada.preview@example.com',
  username: 'ada-preview',
  displayName: 'Ada Preview',
  accountType: 'talent',
  accountStatus: 'ACTIVE',
  createdAt: '2026-01-04T00:00:00.000Z',
  deletedAt: null,
}

const previewUserDetail: StaffUserDetail = {
  ...previewUser,
  followersCount: 4,
  followingCount: 2,
  postsCount: 6,
  clientEngagementCount: 1,
  providerEngagementCount: 3,
  simulatedPaymentCount: 1,
  statusAction: 'suspend',
}

function previewOperations(mode: string): OperationsOverview {
  const fetchedAt = '2026-11-05T09:00:00.000Z'
  const base = {
    stale: false,
    fetchedAt,
    eventAt: '2026-11-05T08:30:00.000Z',
    incidents: [],
    details: [] as { label: string; value: string }[],
  }
  const cards: OperationsOverview['cards'] = [
    {
      ...base,
      id: 'railway',
      title: 'API deployment',
      state: mode === 'operations-unavailable' ? 'unavailable' : 'up',
      summary:
        mode === 'operations-unavailable'
          ? 'The provider did not respond in time. This is not a confirmed outage.'
          : 'Railway reports a successful deployment in the recent list. A successful record is deployment evidence, not continuous application-health proof.',
      details: [
        { label: 'Service', value: '11111111-1111-4111-8111-111111111111' },
        { label: 'Release', value: 'abc1234' },
      ],
      dashboardUrl: 'https://railway.com/dashboard',
    },
    {
      ...base,
      id: 'database',
      title: 'Database connectivity',
      state: 'up',
      stale: mode === 'operations-stale',
      fetchedAt: mode === 'operations-stale' ? '2026-11-05T08:00:00.000Z' : fetchedAt,
      summary: 'The application database accepted a connectivity check.',
      details: [{ label: 'Check', value: 'SELECT 1' }],
      dashboardUrl: 'https://supabase.com/dashboard',
    },
    {
      ...base,
      id: 'supabase_project',
      title: 'Supabase project',
      state: 'up',
      summary: 'Supabase reports this project as ACTIVE_HEALTHY.',
      details: [{ label: 'Project', value: 'abcdefghijklmnopqrst' }],
      dashboardUrl: 'https://supabase.com/dashboard/project/abcdefghijklmnopqrst',
    },
    {
      ...base,
      id: 'supabase_backup',
      title: 'Database backup',
      state: 'up',
      summary: 'The latest returned backup is COMPLETED. This does not prove it can be restored.',
      details: [{ label: 'Backup status', value: 'COMPLETED' }],
      dashboardUrl: 'https://supabase.com/dashboard/project/abcdefghijklmnopqrst',
    },
    {
      ...base,
      id: 'uptime',
      title: 'Production monitor',
      state: mode === 'operations-unconfigured' ? 'not_configured' : mode === 'operations-incident' ? 'down' : 'up',
      summary:
        mode === 'operations-unconfigured'
          ? 'The production monitor is not set up. This does not mean the service is down.'
          : mode === 'operations-incident'
            ? 'UptimeRobot reports this monitor as DOWN. This is a periodic observation, not a deployment check.'
            : 'UptimeRobot reports this monitor as UP. This is a periodic observation, not a deployment check.',
      fetchedAt: mode === 'operations-unconfigured' ? null : fetchedAt,
      eventAt: mode === 'operations-incident' ? '2026-11-05T09:40:00.000Z' : null,
      details:
        mode === 'operations-unconfigured'
          ? []
          : [
              { label: 'Monitor', value: '794581023' },
              { label: 'Last check', value: 'Not exposed by the API' },
            ],
      incidents:
        mode === 'operations-incident'
          ? [{ at: '2026-11-05T09:40:00.000Z', label: 'DOWN' }]
          : [],
      dashboardUrl: 'https://dashboard.uptimerobot.com/monitors/794581023',
    },
  ]
  return { generatedAt: '2026-11-05T10:00:00.000Z', cards }
}

const previewRoot: { current: Root | null } = { current: null }

export function mountPreview(element: HTMLElement, mode: string) {
  const invitation = previewInvitation(mode)
  previewRoot.current = createRoot(element)
  previewRoot.current.render(
    <StrictMode>
      <p className="preview-banner">Preview only. This is not a staff session.</p>
      {invitation ? (
        <InvitationScreen state={invitation} />
      ) : (
      <StaffPortal
        auth={previewAuth(mode)}
        access={previewAccess(mode)}
        records={previewRecords(mode)}
        initialRoute={previewRoute(mode)}
        initialNotice={previewNotice(mode)}
        startConfirming={mode === 'user-confirm'}
      />
      )}
    </StrictMode>,
  )
}

function previewInvitation(mode: string) {
  if (mode === 'invite-received') return { name: 'loading' as const }
  if (mode === 'invite-password') return { name: 'password' as const, purpose: 'invite' as const, error: null, busy: false }
  if (mode === 'recovery-password') return { name: 'password' as const, purpose: 'recovery' as const, error: null, busy: false }
  if (mode === 'invite-invalid') return { name: 'invalid' as const }
  if (mode === 'invite-expired') return { name: 'expired' as const }
  if (mode === 'invite-enroll') return { name: 'enroll' as const, error: null, busy: false }
  if (mode === 'invite-waiting') return { name: 'waiting' as const }
  if (mode === 'invite-failure') return { name: 'failure' as const }
  if (mode === 'invite-interrupted') return { name: 'interrupted' as const }
  return null
}

const previewSecret = 'PREVIEW-SECRET-NOT-A-REAL-FACTOR'
const previewQr =
  'data:image/svg+xml;utf-8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="%23ffffff"/></svg>'

function previewAuth(mode: string): StaffAuthClient {
  let active = mode !== 'signed-out' && mode !== 'sign-in-error'
  return {
    async getSession() {
      if (!active) return { accessToken: null, userId: null }
      return { accessToken: 'preview-token', userId: 'preview-user' }
    },
    async signInWithPassword() {
      return { error: mode === 'sign-in-error' ? 'failed' : null }
    },
    async signOut() {
      active = false
    },
    async assuranceLevel() {
      if (mode === 'denied' || mode === 'operations-denied' || mode === 'unavailable' || isStaffPreview(mode)) return 'aal2'
      return 'aal1'
    },
    async listFactors() {
      if (mode === 'setup') return []
      if (mode === 'operator-help') return [{ id: 'phone-1', factorType: 'phone', status: 'verified' }]
      if (mode === 'challenge' || mode === 'denied' || mode === 'operations-denied' || mode === 'unavailable' || isStaffPreview(mode)) {
        return [{ id: 'totp-1', factorType: 'totp', status: 'verified' }]
      }
      return []
    },
    async enrollTotp() {
      return { ok: true, factorId: 'preview-factor', secret: previewSecret, qrCode: previewQr }
    },
    async unenrollUnverified() {
      return { ok: true }
    },
    async challenge() {
      return { ok: true, challengeId: 'preview-challenge' }
    },
    async verify() {
      return { error: null }
    },
    onAuthStateChange() {
      return () => undefined
    },
  }
}

function isStaffPreview(mode: string): boolean {
  return [
    'accepted',
    'portal',
    'users',
    'user',
    'disputes',
    'dispute',
    'users-empty',
    'users-error',
    'disputes-empty',
    'disputes-error',
    'user-active',
    'user-suspended',
    'user-confirm',
    'user-success',
    'user-unchanged',
    'user-conflict',
    'user-action-error',
    'audit',
    'operations',
    'operations-unavailable',
    'operations-stale',
    'operations-unconfigured',
    'operations-incident',
  ].includes(mode)
}

function previewRoute(mode: string): AdminRoute | undefined {
  if (mode === 'users' || mode === 'users-error') return { name: 'users', query: 'ada', cursor: null }
  if (mode === 'users-empty') return { name: 'users', query: 'nobody', cursor: null }
  if (
    mode === 'user' ||
    mode === 'user-active' ||
    mode === 'user-suspended' ||
    mode === 'user-confirm' ||
    mode === 'user-success' ||
    mode === 'user-unchanged' ||
    mode === 'user-conflict' ||
    mode === 'user-action-error' ||
    mode === 'audit'
  ) {
    return { name: 'user', id: previewUserId }
  }
  if (mode === 'disputes' || mode === 'disputes-empty' || mode === 'disputes-error') {
    return { name: 'disputes', ...EMPTY_DISPUTES }
  }
  if (mode === 'dispute') return { name: 'dispute', id: previewDisputeId, returnTo: EMPTY_DISPUTES }
  if (mode.startsWith('operations') && mode !== 'operations-denied') return { name: 'operations' }
  if (mode === 'accepted') return { name: 'home' }
  return undefined
}

function previewNotice(mode: string): string | null {
  if (mode === 'user-success') return 'The account is now suspended.'
  if (mode === 'user-unchanged') return 'This account is already suspended.'
  if (mode === 'user-conflict') return 'This account changed. Refresh it before trying again.'
  if (mode === 'user-action-error') return 'The result is unknown. Refresh the account before trying again.'
  return null
}

function previewRecords(mode: string): AdminRecords {
  const usersFailed = mode === 'users-error'
  const usersEmpty = mode === 'users-empty'
  return {
    async searchUsers() {
      if (usersFailed) return { ok: false, kind: 'unavailable' }
      if (usersEmpty) return { ok: true, data: { items: [], nextCursor: null, totalUsers: 0, matchCount: 0 } }
      return { ok: true, data: { items: [previewUser], nextCursor: null, totalUsers: 1, matchCount: 1 } }
    },
    async user() {
      const suspended = mode === 'user-suspended' || mode === 'user-success' || mode === 'user-unchanged'
      return {
        ok: true,
        data: {
          ...previewUserDetail,
          accountStatus: suspended ? 'SUSPENDED' : 'ACTIVE',
          statusAction: suspended ? 'restore' : 'suspend',
        },
      }
    },
    async setAccountStatus() {
      if (mode === 'user-conflict') return { ok: false, kind: 'conflict' }
      if (mode === 'user-action-error') return { ok: false, kind: 'uncertain' }
      if (mode === 'user-unchanged') return { ok: true, data: { outcome: 'unchanged', accountStatus: 'SUSPENDED' } }
      return { ok: true, data: { outcome: 'changed', accountStatus: 'SUSPENDED' } }
    },
    async deletionStatus() {
      return { ok: true, data: { status: 'none', closureEnabled: false } }
    },
    async confirmDeletion() {
      return { ok: false, kind: 'conflict', message: 'Final deletion is not available yet.' }
    },
    async retryDeletionCleanup() {
      return { ok: true, data: { outcome: 'unchanged' } }
    },
    async accountActions() {
      if (mode !== 'audit' && mode !== 'user-success') return { ok: true, data: { items: [], nextCursor: null } }
      return {
        ok: true,
        data: {
          items: [
            {
              id: '55555555-5555-4555-8555-555555555555',
              action: 'account_suspended' as const,
              actorSubjectId: '66666666-6666-4666-8666-666666666666',
              targetAccountId: previewUserId,
              targetDisplayName: 'Ada Preview',
              previousStatus: 'ACTIVE',
              resultingStatus: 'SUSPENDED',
              reason: 'Synthetic review hold',
              createdAt: '2026-03-01T00:00:00.000Z',
            },
          ],
          nextCursor: null,
        },
      }
    },
    async disputeCaseSummary() {
      return { ok: true, data: { openCases: 0, disputedEngagements: 0, totalCases: 0 } }
    },
    async disputeCases() {
      return { ok: true, data: { items: [], nextCursor: null, total: 0, matchCount: 0 } }
    },
    async disputeCase() {
      return { ok: false, kind: 'not-found' }
    },
    async disputeCaseAssignees() {
      return { ok: true, data: { items: [] } }
    },
    async setDisputeCaseStatus() {
      return { ok: false, kind: 'unavailable' }
    },
    async setDisputeCaseAssignment() {
      return { ok: false, kind: 'unavailable' }
    },
    async addDisputeCaseNote() {
      return { ok: false, kind: 'unavailable' }
    },
    async resolveDisputeCase() {
      return { ok: false, kind: 'unavailable' }
    },
    async closeWork() {
      return { ok: false, kind: 'unavailable' }
    },
    async cancelUnpaidWork() {
      return { ok: false, kind: 'unavailable' }
    },
    async closeEngagementWork() {
      return { ok: false, kind: 'unavailable' }
    },
    async recordFinancialFollowUp() {
      return { ok: false, kind: 'unavailable' }
    },
    async paymentAttempts() {
      return { ok: true, data: { items: [], nextCursor: null, totalAttempts: 0, matchCount: 0 } }
    },
    async financialFollowUps() {
      return { ok: true, data: { items: [], nextCursor: null, totalRecords: 0, matchCount: 0 } }
    },
    async growth() {
      return { ok: false, kind: 'unavailable' }
    },
    async staffMembers() {
      return { ok: true, data: { items: [], nextCursor: null, total: 0 } }
    },
    async staffAudit() {
      return { ok: true, data: { items: [], nextCursor: null, total: 0, matchCount: 0 } }
    },
    async operations() {
      if (mode === 'operations-denied') return { ok: false, kind: 'denied' }
      return { ok: true, data: previewOperations(mode) }
    },
    async reportSummary() {
      return { ok: true, data: { openReports: 0, totalReports: 0 } }
    },
    async reports() {
      return { ok: true, data: { items: [], nextCursor: null, matchCount: 0 } }
    },
    async report() {
      return { ok: false, kind: 'not-found' }
    },
    async setReportStatus() {
      return { ok: false, kind: 'unavailable' }
    },
    async setContentVisibility() {
      return { ok: false, kind: 'unavailable' }
    },
    async storyEvidence() {
      return { ok: false, kind: 'unavailable' }
    },
    async jobs() {
      return { ok: true, data: { items: [], nextCursor: null, total: 0, matchCount: 0 } }
    },
    async job() {
      return { ok: false, kind: 'not-found' }
    },
    async services() {
      return { ok: true, data: { items: [], nextCursor: null, total: 0, matchCount: 0 } }
    },
    async service() {
      return { ok: false, kind: 'not-found' }
    },
    async applications() {
      return { ok: true, data: { items: [], nextCursor: null, total: 0, matchCount: 0 } }
    },
    async application() {
      return { ok: false, kind: 'not-found' }
    },
    async engagements() {
      return { ok: true, data: { items: [], nextCursor: null, total: 0, matchCount: 0 } }
    },
    async engagement() {
      return { ok: false, kind: 'not-found' }
    },
    async marketplaceSummary() {
      return { ok: true, data: { totalJobs: 0, totalEngagements: 0 } }
    },
    async invoiceDocument() {
      return { ok: false, kind: 'not-found' }
    },
    async retryInvoice() {
      return { ok: false, message: 'The invoice could not be retried.' }
    },
  }
}

function previewAccess(mode: string): StaffAccessClient {
  return {
    async check() {
      if (mode === 'unavailable') return { ok: false, kind: 'unavailable' }
      if (isStaffPreview(mode)) return { ok: true, role: 'operator' }
      return { ok: false, kind: 'denied' }
    },
  }
}
