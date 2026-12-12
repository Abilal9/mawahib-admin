import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { AccountActionRecord, AdminRecords, AdminResult, AdminRoute, DeletionStatus, DisputeCaseDetail, DisputeCaseListItem, DisputeCaseQuery, DisputeMutation, DisputeResolutionAction, OperationsOverview, ReportListQuery, ReportTotals, StaffReportDetail, StaffReportSummary, StaffUserDetail, StaffUserSummary } from './adminTypes'
import { DisputeCaseDetailView, DisputeCaseList } from './DisputesView'
import { EMPTY_DISPUTES } from './adminTypes'
import { OPERATIONS_POLL_MS, OperationsView } from './OperationsView'
import { ReportDetail, ReportsList } from './ReportsView'
import { ButtonSpinner, LoadingIndicator } from './LoadingIndicator'
import { PortalFrame, type PortalSection } from '../portal/PortalFrame'
import { EMPTY_MARKETPLACE, EMPTY_PAYMENTS, EMPTY_STAFF, type GrowthSnapshot, type MarketplaceQuery, type MarketplaceTab, type PaymentsQuery, type StaffApplicationDetail, type StaffApplicationListItem, type StaffAuditPage, type StaffDirectoryPage, type StaffEngagementDetail, type StaffEngagementListItem, type StaffFollowUpPage, type StaffJobDetail, type StaffJobListItem, type StaffPaymentLedgerPage, type StaffQuery, type StaffServiceDetail, type StaffServiceListItem } from './adminTypes'
import { MarketplaceDetail, MarketplaceList, type MarketplacePhase } from './MarketplaceView'
import { PaymentsView } from './PaymentsView'
import { GrowthView } from './GrowthView'
import { StaffView } from './StaffView'
import {
  clearNavigationHistory,
  hasEarlierPortalEntry,
  pushPortalRoute,
  rememberScroll,
  replacePortalRoute,
  routeForPopState,
} from './navigationHistory'

const LIST_FILTER_ROUTES = new Set([
  'users',
  'disputes',
  'reports',
  'marketplace',
  'payments',
  'staff',
  'growth',
])

const DEFAULT_HOME_ROUTE: AdminRoute = { name: 'home' }

type PlaceholderSection = 'marketplace'

type View =
  | { name: 'loading' }
  | { name: 'overview'; overview: OperationsOverview | null; userTotal: number | null; reportTotals: ReportTotals | null; jobTotal: number | null; engagementTotal: number | null; openCases: number | null; disputedEngagements: number | null; totalsPhase: 'loading' | 'ready' }
  | { name: 'users'; query: string; items: StaffUserSummary[]; nextCursor: string | null; totalUsers: number; matchCount: number }
  | { name: 'user'; user: StaffUserDetail }
  | { name: 'disputes'; query: DisputeCaseQuery; items: DisputeCaseListItem[]; nextCursor: string | null; total: number | null; matchCount: number | null; phase: 'loading' | 'ready' | 'unavailable' | 'denied' | 'expired' }
  | { name: 'dispute'; id: string; returnTo: DisputeCaseQuery; record: DisputeCaseDetail | null; phase: 'loading' | 'ready' | 'unavailable' | 'denied' | 'expired' | 'missing' | 'conflict'; notice: string | null }
  | { name: 'operations'; overview: OperationsOverview }
  | { name: 'reports'; statuses: ReportListQuery['statuses']; targetTypes: ReportListQuery['targetTypes']; exactTarget: ReportListQuery['exactTarget']; items: StaffReportSummary[]; nextCursor: string | null; matchCount: number | null; phase: 'loading' | 'ready' | 'unavailable' | 'denied' | 'expired' }
  | { name: 'report'; report: StaffReportDetail; returnTo: ReportListQuery | StaffQuery }
  | { name: 'marketplace'; query: MarketplaceQuery; items: Array<StaffJobListItem | StaffServiceListItem | StaffApplicationListItem | StaffEngagementListItem>; nextCursor: string | null; total: number | null; matchCount: number | null; phase: MarketplacePhase }
  | { name: 'marketplace-detail'; tab: MarketplaceTab; id: string; returnTo: MarketplaceQuery | PaymentsQuery | StaffQuery; record: StaffJobDetail | StaffServiceDetail | StaffApplicationDetail | StaffEngagementDetail | null; phase: MarketplacePhase; notice: string | null }
  | { name: 'payments'; query: PaymentsQuery; attempts: StaffPaymentLedgerPage | null; followUps: StaffFollowUpPage | null; phase: 'loading' | 'ready' | 'unavailable' | 'denied' | 'expired' }
  | { name: 'growth'; period: 7 | 30; snapshot: GrowthSnapshot | null; phase: 'loading' | 'ready' | 'unavailable' | 'denied' | 'expired' }
  | { name: 'staff'; query: StaffQuery; directory: StaffDirectoryPage | null; audit: StaffAuditPage | null; phase: 'loading' | 'ready' | 'unavailable' | 'denied' | 'expired' }
  | { name: 'placeholder'; section: PlaceholderSection }
  | { name: 'empty'; message: string }
  | { name: 'denied' }
  | { name: 'expired' }
  | { name: 'unavailable' }
  | { name: 'missing' }

export function AdminShell({
  records,
  initialRoute = DEFAULT_HOME_ROUTE,
  onSignOut,
  onAccessDenied,
  initialNotice = null,
  startConfirming = false,
}: {
  records: AdminRecords
  initialRoute?: AdminRoute
  onSignOut: () => void
  onAccessDenied?: () => void
  initialNotice?: string | null
  startConfirming?: boolean
}) {
  const [route, setRoute] = useState<AdminRoute>(initialRoute)
  const seededRoute = useRef(initialRoute)
  const [view, setView] = useState<View>({ name: 'loading' })
  const [assignees, setAssignees] = useState<Array<{ staffMemberId: string; label: string; isSelf: boolean; conflicted: boolean }>>([])
  const [query, setQuery] = useState(initialRoute.name === 'users' ? initialRoute.query : '')
  const [reload, setReload] = useState(0)
  const requestId = useRef(0)
  const revisionRef = useRef<number | null>(null)
  const pendingScrollY = useRef<number | null>(null)
  const searchId = useId()

  useEffect(() => {
    const id = ++requestId.current
    if (route.name === 'reports') {
      setView({
        name: 'reports',
        statuses: route.statuses,
        targetTypes: route.targetTypes,
        exactTarget: route.exactTarget,
        items: [],
        nextCursor: null,
        matchCount: null,
        phase: 'loading',
      })
    } else if (route.name === 'marketplace') {
      setView({
        name: 'marketplace',
        query: marketQuery(route),
        items: [],
        nextCursor: null,
        total: null,
        matchCount: null,
        phase: 'loading',
      })
    } else if (route.name === 'marketplace-detail') {
      setView((current) => (
        current.name === 'marketplace-detail' && current.id === route.id && current.tab === route.tab
          ? { ...current, phase: current.record ? current.phase : 'loading', notice: current.notice }
          : {
              name: 'marketplace-detail',
              tab: route.tab,
              id: route.id,
              returnTo: route.returnTo,
              record: null,
              phase: 'loading',
              notice: null,
            }
      ))
    } else if (route.name === 'growth') {
      setView({ name: 'growth', period: route.period, snapshot: null, phase: 'loading' })
    } else if (route.name === 'staff') {
      setView({ name: 'staff', query: staffQuery(route), directory: null, audit: null, phase: 'loading' })
    } else if (route.name === 'payments') {
      setView({
        name: 'payments',
        query: paymentsQuery(route),
        attempts: null,
        followUps: null,
        phase: 'loading',
      })
    } else if (route.name === 'home') {
      setView({
        name: 'overview',
        overview: null,
        userTotal: null,
        reportTotals: null,
        jobTotal: null,
        engagementTotal: null,
        openCases: null,
        disputedEngagements: null,
        totalsPhase: 'loading',
      })
    } else if (route.name === 'disputes') {
      setView({
        name: 'disputes',
        query: { q: route.q, statuses: route.statuses, assignment: route.assignment, engagementState: route.engagementState, cursor: route.cursor },
        items: [],
        nextCursor: null,
        total: null,
        matchCount: null,
        phase: 'loading',
      })
    } else if (route.name === 'dispute') {
      setView((current) => (
        current.name === 'dispute' && current.id === route.id && current.record
          ? current
          : { name: 'dispute', id: route.id, returnTo: route.returnTo, record: null, phase: 'loading', notice: null }
      ))
    } else {
      setView({ name: 'loading' })
    }
    void load(records, route).then((next) => {
      if (id !== requestId.current) return
      if (next.name === 'denied' && onAccessDenied) {
        onAccessDenied()
        return
      }
      if (next.name === 'reports' && (next.phase === 'denied' || next.phase === 'expired') && onAccessDenied) onAccessDenied()
      if ((next.name === 'marketplace' || next.name === 'marketplace-detail' || next.name === 'disputes' || next.name === 'dispute' || next.name === 'payments' || next.name === 'growth' || next.name === 'staff') && (next.phase === 'denied' || next.phase === 'expired') && onAccessDenied) onAccessDenied()
      setView((current) => {
        if (
          next.name === 'marketplace-detail' &&
          current.name === 'marketplace-detail' &&
          current.id === next.id &&
          current.tab === next.tab &&
          current.notice
        ) {
          return { ...next, notice: current.notice }
        }
        if (
          next.name === 'dispute' &&
          current.name === 'dispute' &&
          current.id === next.id &&
          current.notice
        ) {
          return { ...next, notice: current.notice }
        }
        return next
      })
    })
    return () => {
      requestId.current += 1
    }
  }, [onAccessDenied, records, route, reload])

  useEffect(() => {
    if (route.name !== 'dispute') return
    let current = true
    void records.disputeCaseAssignees(route.id).then((result) => {
      if (current && result.ok) {
        setAssignees(result.data.items.map((item) => ({ ...item, conflicted: item.conflicted === true })))
      }
    })
    return () => {
      current = false
    }
  }, [records, route])

  useEffect(() => {
    if (route.name !== 'operations' && route.name !== 'home') return
    const timer = setInterval(() => {
      const id = ++requestId.current
      void load(records, route).then((next) => {
        if (id !== requestId.current) return
        if (next.name === 'denied' && onAccessDenied) {
          onAccessDenied()
          return
        }
        setView(next)
      })
    }, OPERATIONS_POLL_MS)
    return () => clearInterval(timer)
  }, [onAccessDenied, records, route])

  useEffect(() => {
    replacePortalRoute(seededRoute.current)
    const onPop = (event: PopStateEvent) => {
      const result = routeForPopState(event.state)
      if (result === null) return
      if (result === 'home') {
        replacePortalRoute(DEFAULT_HOME_ROUTE)
        setRoute(DEFAULT_HOME_ROUTE)
        setQuery('')
        return
      }
      setRoute(result.route)
      if (result.route.name === 'users') setQuery(result.route.query)
      pendingScrollY.current = result.scrollY
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      clearNavigationHistory()
    }
  }, [])

  function open(next: AdminRoute, mode: 'push' | 'replace' | 'silent' = 'push') {
    if (mode !== 'silent') rememberScroll()
    if (mode === 'silent') {
      setRoute(next)
      if (next.name === 'users') setQuery(next.query)
      return
    }
    if (mode === 'replace' || (LIST_FILTER_ROUTES.has(route.name) && route.name === next.name)) {
      replacePortalRoute(next)
    } else {
      pushPortalRoute(next)
    }
    setRoute(next)
    if (next.name === 'users') setQuery(next.query)
  }

  function goBack() {
    if (hasEarlierPortalEntry()) {
      history.back()
      return
    }
    const parent = backRoute(route)
    rememberScroll()
    replacePortalRoute(parent)
    setRoute(parent)
    if (parent.name === 'users') setQuery(parent.query)
  }

  function signOut() {
    clearNavigationHistory()
    onSignOut()
  }

  if (view.name === 'dispute' && view.record) revisionRef.current = view.record.case.revision

  useEffect(() => {
    if (pendingScrollY.current == null) return
    const loading =
      view.name === 'loading' ||
      ('phase' in view && view.phase === 'loading')
    if (loading) return
    const y = pendingScrollY.current
    pendingScrollY.current = null
    requestAnimationFrame(() => window.scrollTo(0, y))
  }, [view])

  async function refreshDispute(options?: { clearNotice?: boolean }) {
    if (route.name !== 'dispute') return
    const result = await records.disputeCase(route.id)
    if (!result.ok) {
      if ((result.kind === 'denied' || result.kind === 'expired') && onAccessDenied) onAccessDenied()
      return
    }
    revisionRef.current = result.data.case.revision
    setView((current) => (
      current.name === 'dispute' && current.id === result.data.case.id
        ? {
            ...current,
            record: result.data,
            phase: 'ready',
            notice: options?.clearNotice === false ? current.notice : null,
          }
        : current
    ))
  }

  function setDisputeNotice(caseId: string, notice: string) {
    setView((current) => (
      current.name === 'dispute' && current.id === caseId
        ? { ...current, notice }
        : current
    ))
  }

  async function refreshEngagement(id: string) {
    const result = await records.engagement(id)
    if (!result.ok) {
      if ((result.kind === 'denied' || result.kind === 'expired') && onAccessDenied) onAccessDenied()
      return null
    }
    setView((current) => (
      current.name === 'marketplace-detail' && current.id === id && current.tab === 'engagements'
        ? { ...current, record: result.data, phase: 'ready' }
        : current
    ))
    return result.data
  }

  function setEngagementNotice(engagementId: string, notice: string) {
    setView((current) => (
      current.name === 'marketplace-detail' && current.id === engagementId
        ? { ...current, notice }
        : current
    ))
  }

  function mutationResult(
    result: AdminResult<DisputeMutation>,
  ): 'ok' | 'uncertain' | 'conflict' | 'expired' | 'denied' | 'unavailable' | 'rejected' {
    if (result.ok) return 'ok'
    if (result.kind === 'uncertain') return 'uncertain'
    if (result.kind === 'conflict') return 'conflict'
    if (result.kind === 'expired') return 'expired'
    if (result.kind === 'denied') return 'denied'
    if (result.kind === 'unavailable') return 'unavailable'
    return 'rejected'
  }

  async function actDispute(
    record: DisputeCaseDetail | null,
    action: 'start_review' | 'close' | 'reopen',
    note: string,
    key: string,
    expectedRevision: number,
    outcome?: DisputeCaseDetail['case']['closedOutcome'],
  ) {
    if (!record) return 'rejected' as const
    const result = await records.setDisputeCaseStatus(record.case.id, {
      action,
      expectedRevision,
      note,
      ...(action === 'close' && outcome ? { outcome } : {}),
      idempotencyKey: key,
    })
    const kind = mutationResult(result)
    if (kind !== 'ok' || !result.ok) return kind
    revisionRef.current = result.data.case.revision
    await refreshDispute({ clearNotice: false })
    const notice =
      action === 'start_review'
        ? 'Review started.'
        : action === 'reopen'
          ? 'Case reopened. Work closed by Mawahib stays closed.'
          : 'Case closed. The engagement status and payments were not changed.'
    setDisputeNotice(record.case.id, notice)
    return 'ok' as const
  }

  async function actCloseWork(
    record: DisputeCaseDetail | null,
    reason: string,
    key: string,
    initiation: { category: 'report'; reportId: string } | { category: 'support_request'; reference: string } | { category: 'staff_observation' },
    financialFollowUpRequired: boolean,
    expectedRevision: number,
  ) {
    if (!record) return 'rejected' as const
    const status = record.engagement.status
    if (status !== 'in_progress' && status !== 'delivered' && status !== 'disputed') return 'rejected' as const
    const result = await records.closeWork(record.case.id, {
      reason,
      expectedRevision,
      expectedEngagementStatus: status,
      confirmedTitle: record.engagement.title,
      idempotencyKey: key,
      initiation,
      financialFollowUpRequired,
    })
    const kind = mutationResult(result)
    if (kind !== 'ok' || !result.ok) return kind
    revisionRef.current = result.data.case.revision
    await refreshDispute({ clearNotice: false })
    setDisputeNotice(record.case.id, 'Mawahib closed this work. Payments and invoices were not changed.')
    return 'ok' as const
  }

  async function actAssignment(
    record: DisputeCaseDetail | null,
    assigneeStaffMemberId: string | null,
    note: string,
    key: string,
    expectedRevision: number,
  ) {
    if (!record) return 'rejected' as const
    const result = await records.setDisputeCaseAssignment(record.case.id, {
      assigneeStaffMemberId,
      expectedRevision,
      note,
      idempotencyKey: key,
    })
    const kind = mutationResult(result)
    if (kind !== 'ok' || !result.ok) return kind
    revisionRef.current = result.data.case.revision
    await refreshDispute({ clearNotice: false })
    setDisputeNotice(
      record.case.id,
      assigneeStaffMemberId ? 'Assignment updated.' : 'Case unassigned.',
    )
    return 'ok' as const
  }

  async function actResolution(
    record: DisputeCaseDetail | null,
    action: DisputeResolutionAction,
    note: string,
    key: string,
    expectedRevision: number,
  ) {
    if (!record) return 'rejected' as const
    const result = await records.resolveDisputeCase(record.case.id, {
      action,
      expectedRevision,
      expectedEngagementStatus: 'disputed',
      note,
      idempotencyKey: key,
    })
    const kind = mutationResult(result)
    if (kind !== 'ok' || !result.ok) return kind
    revisionRef.current = result.data.case.revision
    await refreshDispute({ clearNotice: false })
    const status = result.data.engagement?.status
    const success = action === 'follow_up'
      ? 'Follow-up recorded. The engagement stays Disputed and the case is not closed. This is not a completed resolution.'
      : status === 'delivered'
        ? 'The engagement is now Delivered. The client can review it again. Payments and invoices were not changed.'
        : 'The engagement is now In progress. The provider can continue and deliver again. Payments, invoices, and earlier deliveries were not changed.'
    setDisputeNotice(record.case.id, success)
    return 'ok' as const
  }

  async function actNote(record: DisputeCaseDetail | null, body: string, key: string) {
    if (!record) return 'rejected' as const
    const result = await records.addDisputeCaseNote(record.case.id, { body, idempotencyKey: key })
    if (!result.ok) {
      if (result.kind === 'uncertain') return 'uncertain' as const
      if (result.kind === 'conflict') return 'conflict' as const
      if (result.kind === 'expired') return 'expired' as const
      if (result.kind === 'denied') return 'denied' as const
      if (result.kind === 'unavailable') return 'unavailable' as const
      return 'rejected' as const
    }
    await refreshDispute({ clearNotice: false })
    setDisputeNotice(record.case.id, 'Internal note saved.')
    return 'ok' as const
  }

  function navigate(section: PortalSection) {
    open(navigateSection(section))
  }

  function submitSearch(event: FormEvent) {
    event.preventDefault()
    open({ name: 'users', query: query.trim(), cursor: null })
  }

  return (
    <PortalFrame
      current={sectionFor(route)}
      title={titleFor(route, view)}
      onNavigate={navigate}
      onSignOut={signOut}
      signOutLabel="Sign out"
      confirmSignOut
      showBack={route.name !== 'home'}
      onBack={goBack}
    >
      <SearchForm
        searchId={searchId}
        query={query}
        setQuery={setQuery}
        onSubmit={submitSearch}
        onClear={() => {
          setQuery('')
          open({ name: 'users', query: '', cursor: null })
        }}
        show={route.name === 'users'}
      />
      {view.name === 'loading' ? <LoadingIndicator label="Loading records" /> : null}
      {view.name === 'overview' ? <Overview overview={view.overview} userTotal={view.userTotal} reportTotals={view.reportTotals} jobTotal={view.jobTotal} engagementTotal={view.engagementTotal} openCases={view.openCases} disputedEngagements={view.disputedEngagements} totalsPhase={view.totalsPhase} onOpen={open} onRefresh={() => setReload((value) => value + 1)} /> : null}
      {view.name === 'denied' ? <p role="alert">Staff access is not active for this account. Contact your administrator.</p> : null}
      {view.name === 'expired' ? <p role="alert">Your session has expired. Sign in again.</p> : null}
      {view.name === 'unavailable' ? <p role="alert">The staff service is temporarily unavailable. Try again.</p> : null}
      {view.name === 'missing' ? <p role="alert">That record is not available.</p> : null}
      {view.name === 'empty' ? <p>{view.message}</p> : null}
      {view.name === 'placeholder' ? <Placeholder section={view.section} /> : null}
      {view.name === 'users' ? (
        <div className="demo-list">
          <p>Total users: {view.totalUsers}</p>
          {view.query.trim() ? <p>Matching accounts: {view.matchCount}</p> : null}
          <p className="quiet-note">Pages are loaded separately. Accounts added or removed can change a later page.</p>
          {view.items.length === 0 ? <p>{view.query.trim() ? 'No accounts match that search.' : 'No product accounts are listed.'}</p> : null}
          {view.items.map((user) => (
            <article key={user.id} className="demo-row">
              <div>
                <p><strong>{user.displayName}</strong></p>
                <p>{user.username}</p>
                <p>{user.email}</p>
                <p>{user.accountType} · {user.accountStatus}{user.deletedAt ? ' · Deleted' : ''}</p>
              </div>
              <button
                type="button"
                className="text-action"
                onClick={() => open({
                  name: 'user',
                  id: user.id,
                  returnTo: {
                    name: 'users',
                    query: view.query,
                    cursor: route.name === 'users' ? route.cursor : null,
                  },
                })}
              >
                View account
              </button>
            </article>
          ))}
          {view.nextCursor ? <button type="button" onClick={() => open({ name: 'users', query: view.query, cursor: view.nextCursor })}>Next</button> : null}
        </div>
      ) : null}
      {view.name === 'user' ? (
        <UserDetail
          user={view.user}
          records={records}
          onAccessDenied={onAccessDenied}
          initialNotice={initialNotice}
          startConfirming={startConfirming}
          onOpenEngagement={(id) => open({ name: 'marketplace-detail', tab: 'engagements', id, returnTo: { ...EMPTY_MARKETPLACE, tab: 'engagements' } })}
        />
      ) : null}
      {view.name === 'disputes' ? (
        <DisputeCaseList
          query={view.query}
          items={view.items}
          nextCursor={view.nextCursor}
          total={view.total}
          matchCount={view.matchCount}
          phase={view.phase}
          onChange={(next) => open({ name: 'disputes', ...next })}
          onOpen={(id) => open({ name: 'dispute', id, returnTo: { ...view.query, cursor: route.name === 'disputes' ? route.cursor : null } })}
          onOpenUser={(id) => open({
            name: 'user',
            id,
            returnTo: { name: 'disputes', ...view.query, cursor: route.name === 'disputes' ? route.cursor : null },
          })}
        />
      ) : null}
      {view.name === 'dispute' ? (
        <DisputeCaseDetailView
          record={view.record}
          phase={view.phase}
          notice={view.notice}
          onOpenUser={(id) => open({
            name: 'user',
            id,
            returnTo: route.name === 'dispute'
              ? { name: 'dispute', id: route.id, returnTo: route.returnTo }
              : { name: 'disputes', ...EMPTY_DISPUTES },
          })}
          onViewInvoice={async (id) => {
            const result = await records.invoiceDocument(id)
            return result.ok ? { url: result.data.url, originalFileName: result.data.originalFileName } : null
          }}
          onStartReview={(note, key, expectedRevision) => actDispute(view.record, 'start_review', note, key, expectedRevision)}
          onClose={(outcome, note, key, expectedRevision) => actDispute(view.record, 'close', note, key, expectedRevision, outcome)}
          onCloseWork={(reason, key, initiation, financialFollowUpRequired, expectedRevision) => actCloseWork(view.record, reason, key, initiation, financialFollowUpRequired, expectedRevision)}
          onReopen={(note, key, expectedRevision) => actDispute(view.record, 'reopen', note, key, expectedRevision)}
          onAssign={(staffMemberId, note, key, expectedRevision) => actAssignment(view.record, staffMemberId, note, key, expectedRevision)}
          onUnassign={(note, key, expectedRevision) => actAssignment(view.record, null, note, key, expectedRevision)}
          onNote={(body, key) => actNote(view.record, body, key)}
          onResolve={(action, note, key, expectedRevision) => actResolution(view.record, action, note, key, expectedRevision)}
          onRefresh={() => refreshDispute()}
          assignees={assignees}
        />
      ) : null}
      {view.name === 'operations' ? <OperationsView overview={view.overview} embedded onRefresh={() => setReload((value) => value + 1)} /> : null}
      {view.name === 'reports' ? (
        <ReportsList
          items={view.items}
          statuses={view.statuses}
          targetTypes={view.targetTypes}
          exactTarget={view.exactTarget}
          nextCursor={view.nextCursor}
          matchCount={view.matchCount}
          phase={view.phase}
          onFilter={(statuses, targetTypes) => open({ name: 'reports', statuses, targetTypes, exactTarget: view.exactTarget, cursor: null })}
          onClearTarget={() => open({ name: 'reports', statuses: view.statuses, targetTypes: view.targetTypes, exactTarget: null, cursor: null })}
          onReset={() => open({ name: 'reports', statuses: [], targetTypes: [], exactTarget: null, cursor: null })}
          onOpen={(id) => open({ name: 'report', id, returnTo: { statuses: view.statuses, targetTypes: view.targetTypes, exactTarget: view.exactTarget, cursor: route.name === 'reports' ? route.cursor : null } })}
          onRelated={(targetType, targetId) => open({ name: 'reports', statuses: view.statuses, targetTypes: view.targetTypes, exactTarget: { targetType, targetId }, cursor: null })}
          onMore={() => open({ name: 'reports', statuses: view.statuses, targetTypes: view.targetTypes, exactTarget: view.exactTarget, cursor: view.nextCursor })}
        />
      ) : null}
      {view.name === 'marketplace' ? (
        <MarketplaceList
          query={view.query}
          items={view.items}
          nextCursor={view.nextCursor}
          total={view.total}
          matchCount={view.matchCount}
          phase={view.phase}
          onChange={(next) => open({ name: 'marketplace', ...next })}
          onOpen={(id) => open({ name: 'marketplace-detail', tab: view.query.tab, id, returnTo: { ...view.query, cursor: route.name === 'marketplace' ? route.cursor : null } })}
          onOpenUser={(id) => open({
            name: 'user',
            id,
            returnTo: { name: 'marketplace', ...view.query, cursor: route.name === 'marketplace' ? route.cursor : null },
          })}
        />
      ) : null}
      {view.name === 'marketplace-detail' ? (
        <MarketplaceDetail
          tab={view.tab}
          record={view.record}
          phase={view.phase}
          notice={view.notice}
          onOpenUser={(id) => open(detailReturn(view.returnTo, id))}
          onOpenJob={(id) => open({ name: 'marketplace-detail', tab: 'jobs', id, returnTo: view.returnTo })}
          onOpenService={(id) => open({ name: 'marketplace-detail', tab: 'services', id, returnTo: view.returnTo })}
          onOpenApplication={(id) => open({ name: 'marketplace-detail', tab: 'applications', id, returnTo: view.returnTo })}
          onOpenEngagement={(id) => open({ name: 'marketplace-detail', tab: 'engagements', id, returnTo: view.returnTo })}
          onOpenApplications={(listingId) => open({ name: 'marketplace', ...EMPTY_MARKETPLACE, tab: 'applications', listingId })}
          onOpenEngagements={(filter) => open({ name: 'marketplace', ...EMPTY_MARKETPLACE, tab: 'engagements', listingId: filter.listingId ?? null, serviceOfferingId: filter.serviceOfferingId ?? null })}
          onOpenDispute={(id) => open({ name: 'dispute', id, returnTo: EMPTY_DISPUTES })}
          onViewInvoice={async (id) => {
            const result = await records.invoiceDocument(id)
            return result.ok ? { url: result.data.url, originalFileName: result.data.originalFileName } : null
          }}
          onRetryInvoice={(id) => records.retryInvoice(id)}
          onCloseEngagement={async (input) => {
            if (view.tab !== 'engagements') {
              return { ok: false as const, kind: 'unavailable' as const }
            }
            const engagementId = view.id
            const successNotice = input.financialFollowUpRequired
              ? 'Mawahib closed this work. Payments and invoices were not changed. Financial follow-up is still outstanding.'
              : 'Mawahib closed this work. Payments and invoices were not changed.'
            const result = await records.closeEngagementWork(engagementId, input)
            if (result.ok) {
              setEngagementNotice(engagementId, successNotice)
              await refreshEngagement(engagementId)
              return result
            }
            if (result.kind === 'uncertain') {
              const fresh = await refreshEngagement(engagementId)
              // Do not attribute another operator's closure to this request.
              if (fresh?.closedByMawahib) {
                setEngagementNotice(engagementId, 'Mawahib already closed this work. Nothing else was changed.')
                return {
                  ok: false as const,
                  kind: 'conflict' as const,
                  code: 'ENGAGEMENT_ALREADY_CLOSED',
                  message: 'Mawahib already closed this work. Nothing else was changed.',
                }
              }
              return result
            }
            if (result.kind === 'conflict') await refreshEngagement(engagementId)
            return result
          }}
          onCancelUnpaid={async (input) => {
            if (view.tab !== 'engagements') {
              return { ok: false as const, kind: 'unavailable' as const }
            }
            const engagementId = view.id
            const successNotice = 'Mawahib cancelled this unpaid work. No refund was issued.'
            const result = await records.cancelUnpaidWork(engagementId, input)
            if (result.ok) {
              setEngagementNotice(engagementId, successNotice)
              await refreshEngagement(engagementId)
              return result
            }
            if (result.kind === 'uncertain') {
              const fresh = await refreshEngagement(engagementId)
              if (fresh?.cancelledByMawahib) {
                setEngagementNotice(engagementId, 'Mawahib already cancelled this unpaid work.')
                return {
                  ok: false as const,
                  kind: 'conflict' as const,
                  code: 'ENGAGEMENT_ALREADY_CANCELLED',
                  message: 'Mawahib already cancelled this unpaid work.',
                }
              }
              return result
            }
            if (result.kind === 'conflict') await refreshEngagement(engagementId)
            return result
          }}
          onRecordFollowUp={async (input) => {
            if (view.tab !== 'engagements') {
              return { ok: false as const, kind: 'unavailable' as const }
            }
            const engagementId = view.id
            const successNotice = 'Financial follow-up recorded. Payments were not changed.'
            const result = await records.recordFinancialFollowUp(engagementId, input)
            if (result.ok) {
              setEngagementNotice(engagementId, successNotice)
              await refreshEngagement(engagementId)
              return result
            }
            if (result.kind === 'uncertain') {
              const fresh = await refreshEngagement(engagementId)
              if (fresh?.staffClosure?.financialFollowUp.state === 'recorded') {
                setEngagementNotice(engagementId, 'Financial follow-up is already recorded.')
                return {
                  ok: false as const,
                  kind: 'conflict' as const,
                  code: 'FOLLOW_UP_ALREADY_RECORDED',
                  message: 'Financial follow-up is already recorded.',
                }
              }
              return result
            }
            if (result.kind === 'conflict') await refreshEngagement(engagementId)
            return result
          }}
        />
      ) : null}
      {view.name === 'staff' ? (
        <StaffView
          query={view.query}
          directory={view.directory}
          audit={view.audit}
          phase={view.phase}
          onChange={(next) => open({ name: 'staff', ...next })}
          onOpenAccount={(id) => open({ name: 'user', id, returnTo: { name: 'staff', ...view.query } })}
          onOpenReport={(id) => open({ name: 'report', id, returnTo: view.query })}
          onOpenJob={(id) => open({ name: 'marketplace-detail', tab: 'jobs', id, returnTo: view.query })}
          onOpenService={(id) => open({ name: 'marketplace-detail', tab: 'services', id, returnTo: view.query })}
          onOpenEngagement={(id) => open({ name: 'marketplace-detail', tab: 'engagements', id, returnTo: view.query })}
        />
      ) : null}
      {view.name === 'growth' ? (
        <GrowthView
          period={view.period}
          snapshot={view.snapshot}
          phase={view.phase}
          onPeriod={(period) => open({ name: 'growth', period })}
        />
      ) : null}
      {view.name === 'payments' ? (
        <PaymentsView
          query={view.query}
          attempts={view.attempts}
          followUps={view.followUps}
          phase={view.phase}
          onChange={(next) => open({ name: 'payments', ...next })}
          onOpenUser={(id) => open({ name: 'user', id, returnTo: { name: 'payments', ...view.query } })}
          onOpenEngagement={(id) => open({ name: 'marketplace-detail', tab: 'engagements', id, returnTo: view.query })}
          onViewInvoice={async (id) => {
            const result = await records.invoiceDocument(id)
            return result.ok ? { url: result.data.url, originalFileName: result.data.originalFileName } : null
          }}
          onRetryInvoice={(id) => records.retryInvoice(id)}
        />
      ) : null}
      {view.name === 'report' ? (
        <ReportDetail
          report={view.report}
          records={records}
          onChanged={() => setReload((value) => value + 1)}
          onOpenAccount={(id) => open({
            name: 'user',
            id,
            returnTo: route.name === 'report'
              ? { name: 'report', id: route.id, returnTo: route.returnTo }
              : { name: 'reports', statuses: [], targetTypes: [], exactTarget: null, cursor: null },
          })}
          onRelated={() => open({
            name: 'reports',
            statuses: 'statuses' in view.returnTo ? view.returnTo.statuses : [],
            targetTypes: 'targetTypes' in view.returnTo ? view.returnTo.targetTypes : [],
            exactTarget: { targetType: view.report.targetType, targetId: view.report.targetId },
            cursor: null,
          })}
        />
      ) : null}
    </PortalFrame>
  )
}

function navigateSection(section: PortalSection): AdminRoute {
  if (section === 'overview') return { name: 'home' }
  if (section === 'users') return { name: 'users', query: '', cursor: null }
  if (section === 'disputes') return { name: 'disputes', ...EMPTY_DISPUTES }
  if (section === 'operations') return { name: 'operations' }
  if (section === 'reports') return { name: 'reports', statuses: ['open'], targetTypes: [], exactTarget: null, cursor: null }
  if (section === 'marketplace') return { name: 'marketplace', ...EMPTY_MARKETPLACE }
  if (section === 'payments') return { name: 'payments', ...EMPTY_PAYMENTS }
  if (section === 'growth') return { name: 'growth', period: 7 }
  if (section === 'staff') return { name: 'staff', ...EMPTY_STAFF }
  return { name: 'home' }
}

function sectionFor(route: AdminRoute): PortalSection {
  if (route.name === 'home') return 'overview'
  if (route.name === 'user') return route.returnTo ? sectionFor(route.returnTo) : 'users'
  if (route.name === 'dispute') return 'disputes'
  if (route.name === 'report' && isStaffQuery(route.returnTo)) return 'staff'
  if (route.name === 'report') return 'reports'
  if (route.name === 'marketplace-detail' && isStaffQuery(route.returnTo)) return 'staff'
  if (route.name === 'marketplace-detail' && isPaymentsQuery(route.returnTo)) return 'payments'
  if (route.name === 'marketplace' || route.name === 'marketplace-detail') return 'marketplace'
  if (route.name === 'payments' || route.name === 'staff' || route.name === 'growth') return route.name
  return route.name
}

function titleFor(route: AdminRoute, view: View): string {
  if (view.name === 'denied') return 'Staff access unavailable'
  if (view.name === 'expired') return 'Session expired'
  if (view.name === 'unavailable') return 'Staff service unavailable'
  if (view.name === 'missing') return 'Record unavailable'
  if (view.name === 'user') return view.user.displayName
  if (route.name === 'home') return 'Overview'
  if (route.name === 'users') return 'Users'
  if (route.name === 'user') return 'Account'
  if (route.name === 'disputes' || route.name === 'dispute') return 'Disputes'
  if (route.name === 'operations') return 'Monitoring'
  if (route.name === 'marketplace' || route.name === 'marketplace-detail') return 'Marketplace'
  if (route.name === 'reports') return 'Reports'
  if (route.name === 'report') return 'Report'
  if (route.name === 'payments') return 'Payments'
  if (route.name === 'growth') return 'Growth'
  return 'Staff'
}

function Overview({ overview, userTotal, reportTotals, jobTotal, engagementTotal, openCases, disputedEngagements, totalsPhase, onOpen, onRefresh }: { overview: OperationsOverview | null; userTotal: number | null; reportTotals: ReportTotals | null; jobTotal: number | null; engagementTotal: number | null; openCases: number | null; disputedEngagements: number | null; totalsPhase: 'loading' | 'ready'; onOpen: (route: AdminRoute) => void; onRefresh: () => void }) {
  const monitoring = monitoringHeadline(overview)
  const value = (phase: 'loading' | 'ready', number: number | null) => {
    if (phase === 'loading') return <span className="metric-skeleton" aria-label="Loading" />
    return number === null ? 'Unavailable' : String(number)
  }
  return (
    <>
      <p className="section-note">Total users counts application accounts that are not deleted, including suspended accounts. Job and engagement totals include every status and exclude deleted records. Other sections omit a total when one is not available.</p>
      <div className="demo-metrics overview-metrics">
        <button type="button" className="demo-metric" onClick={() => onOpen({ name: 'users', query: '', cursor: null })}>
          <span className="metric-title">Total users</span>
          <span className="metric-value">{totalsPhase === 'loading' ? <span className="metric-skeleton" aria-label="Loading" /> : userTotal === null ? 'Unavailable' : String(userTotal)}</span>
          <span className="metric-detail">Active and suspended accounts</span>
        </button>
        <button type="button" className="demo-metric" onClick={() => onOpen({ name: 'reports', statuses: ['open'], targetTypes: [], exactTarget: null, cursor: null })}>
          <span className="metric-title">Open reports</span>
          <span className="metric-value">{totalsPhase === 'loading' ? <span className="metric-skeleton" aria-label="Loading" /> : reportTotals === null ? 'Unavailable' : String(reportTotals.openReports)}</span>
          <span className="metric-detail">{reportTotals === null ? 'Total not available' : `${reportTotals.totalReports} total reports`}</span>
        </button>
        <button type="button" className="demo-metric" onClick={() => onOpen({ name: 'disputes', ...EMPTY_DISPUTES, statuses: ['open', 'in_review'] })}>
          <span className="metric-title">Open staff cases</span>
          <span className="metric-value">{totalsPhase === 'loading' ? <span className="metric-skeleton" aria-label="Loading" /> : openCases === null ? 'Unavailable' : String(openCases)}</span>
          <span className="metric-detail">Open and in review. Not the engagement status.</span>
        </button>
        <button type="button" className="demo-metric" onClick={() => onOpen({ name: 'disputes', ...EMPTY_DISPUTES, engagementState: ['disputed'] })}>
          <span className="metric-title">Currently disputed engagements</span>
          <span className="metric-value">{totalsPhase === 'loading' ? <span className="metric-skeleton" aria-label="Loading" /> : disputedEngagements === null ? 'Unavailable' : String(disputedEngagements)}</span>
          <span className="metric-detail">Business status is disputed. A case can stay open after this changes.</span>
        </button>
        <button type="button" className="demo-metric" onClick={() => onOpen({ name: 'operations' })}>
          <span className="metric-title">Monitoring</span>
          <span className="metric-value">{totalsPhase === 'loading' ? <span className="metric-skeleton" aria-label="Loading" /> : monitoring.value}</span>
          <span className="metric-detail">{monitoring.detail}</span>
        </button>
        <button type="button" className="demo-metric" onClick={() => onOpen({ name: 'marketplace', ...EMPTY_MARKETPLACE, tab: 'jobs' })}>
          <span className="metric-title">Total jobs</span>
          <span className="metric-value">{value(totalsPhase, jobTotal)}</span>
          <span className="metric-detail">All statuses · Excludes deleted</span>
        </button>
        <button type="button" className="demo-metric" onClick={() => onOpen({ name: 'marketplace', ...EMPTY_MARKETPLACE, tab: 'engagements' })}>
          <span className="metric-title">Total engagements</span>
          <span className="metric-value">{value(totalsPhase, engagementTotal)}</span>
          <span className="metric-detail">All statuses · Excludes deleted</span>
        </button>
      </div>
      {overview ? <OperationsView overview={overview} embedded onRefresh={onRefresh} /> : <p>Monitoring readings are not available right now.</p>}
    </>
  )
}

function monitoringHeadline(overview: OperationsOverview | null): { value: string; detail: string } {
  if (!overview) return { value: 'Unavailable', detail: 'The monitoring summary did not load.' }
  const cards = overview.cards
  const count = (matches: (card: OperationsOverview['cards'][number]) => boolean) => cards.filter(matches).length
  const outages = count((card) => !card.stale && card.id === 'uptime' && card.state === 'down')
  const failedReadings = count((card) => !card.stale && card.state === 'down' && card.id !== 'uptime')
  const failed = count((card) => !card.stale && (card.state === 'unavailable' || card.state === 'unknown'))
  const stale = count((card) => card.stale)
  const missing = count((card) => !card.stale && card.state === 'not_configured')
  const unsupported = count((card) => !card.stale && card.state === 'not_available')
  const degraded = count((card) => !card.stale && (card.state === 'degraded' || card.state === 'paused'))
  const current = count((card) => !card.stale && card.state === 'up')
  if (outages > 0) {
    return {
      value: 'Outage reported',
      detail: 'The production monitor reports a service outage.',
    }
  }
  if (failedReadings > 0) {
    return {
      value: 'Needs attention',
      detail: `${failedReadings} ${failedReadings === 1 ? 'reading failed' : 'readings failed'}. That is not a service outage.`,
    }
  }
  if (failed > 0) {
    return {
      value: 'Check failed',
      detail: `${failed} ${failed === 1 ? 'provider check failed' : 'provider checks failed'}. A failed check is not an outage.`,
    }
  }
  if (stale > 0) {
    return {
      value: 'Stale readings',
      detail: `${stale} ${stale === 1 ? 'reading is' : 'readings are'} out of date.`,
    }
  }
  if (missing > 0 || unsupported > 0) {
    const parts = []
    if (missing > 0) parts.push(`${missing} not set up`)
    if (unsupported > 0) parts.push(`${unsupported} not available on the current plan`)
    if (current > 0) parts.push(`${current} current`)
    return { value: 'Setup incomplete', detail: `${parts.join(', ')}. A missing integration is not an outage.` }
  }
  if (degraded > 0) {
    return {
      value: 'Needs attention',
      detail: `${degraded} ${degraded === 1 ? 'reading is' : 'readings are'} degraded or paused.`,
    }
  }
  return { value: 'Readings current', detail: 'No reading in this summary is missing, stale, or down.' }
}

function Placeholder({ section }: { section: PlaceholderSection }) {
  const copy = {
    marketplace: 'Marketplace oversight is not connected. Jobs, services, applications, and engagements will appear here when that API exists.',
  }[section]
  return <p className="demo-panel">{copy}</p>
}

function SearchForm({
  searchId,
  query,
  setQuery,
  onSubmit,
  onClear,
  show,
}: {
  searchId: string
  query: string
  setQuery: (value: string) => void
  onSubmit: (event: FormEvent) => void
  onClear: () => void
  show: boolean
}) {
  if (!show) return null
  return (
    <form className="demo-filters" onSubmit={onSubmit}>
      <label htmlFor={searchId}>Name, username, email, or account id</label>
      <input id={searchId} name="q" value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="actions">
        <button type="submit">Search</button>
        {query.trim() ? (
          <button type="button" className="secondary" onClick={onClear}>
            Clear
          </button>
        ) : null}
      </div>
    </form>
  )
}

function ProductDeletion({
  userId,
  email,
  deleted,
  records,
  onAccessDenied,
  onOpenEngagement,
}: {
  userId: string
  email: string
  deleted: boolean
  records: AdminRecords
  onAccessDenied?: () => void
  onOpenEngagement?: (id: string) => void
}) {
  const reasonId = useId()
  const emailId = useId()
  const [status, setStatus] = useState<DeletionStatus | null>(null)
  const [reason, setReason] = useState('')
  const [confirmedEmail, setConfirmedEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [blockers, setBlockers] = useState<Array<{ engagementId?: string; engagementTitle?: string; explanation?: string }>>([])

  useEffect(() => {
    let active = true
    void records.deletionStatus(userId).then((result) => {
      if (!active) return
      if (!result.ok && result.kind === 'denied') {
        onAccessDenied?.()
        return
      }
      if (result.ok) setStatus(result.data)
    })
    return () => {
      active = false
    }
  }, [userId, notice, onAccessDenied, records])

  if (!status?.closureEnabled && status?.status !== 'processing' && status?.status !== 'cleanup_complete') return null

  async function confirm(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    const result = await records.confirmDeletion(userId, {
      reason: reason.trim(),
      confirmedEmail: confirmedEmail.trim(),
      idempotencyKey: crypto.randomUUID(),
    })
    setBusy(false)
    if (!result.ok && result.kind === 'denied') {
      onAccessDenied?.()
      return
    }
    if (!result.ok) {
      setBlockers(result.blockers ?? [])
      setNotice(result.blockers?.length ? 'Deletion was not confirmed.' : result.message || 'Deletion was not confirmed.')
      return
    }
    setBlockers([])
    setNotice(result.data.outcome === 'replayed' ? 'Deletion is already processing.' : 'Deletion is processing. This account cannot be restored.')
    setReason('')
    setConfirmedEmail('')
  }

  async function retry(taskId: string) {
    if (busy) return
    setBusy(true)
    const result = await records.retryDeletionCleanup(userId, taskId)
    setBusy(false)
    if (!result.ok && result.kind === 'denied') {
      onAccessDenied?.()
      return
    }
    setNotice(result.ok ? 'Cleanup retry was queued.' : 'Cleanup retry was not queued.')
  }

  return (
    <section>
      <h2>Delete account</h2>
      {deleted || status.status !== 'none' ? <p>Deletion does not restore this account. Suspend and restore stay separate.</p> : null}
      {status.status === 'none' && !deleted ? (
        <form onSubmit={(event) => void confirm(event)}>
          <p>Delete {email}. This is permanent and does not override work or payment blockers.</p>
          <label htmlFor={reasonId}>Reason</label>
          <textarea id={reasonId} required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
          <label htmlFor={emailId}>Type the account email</label>
          <input id={emailId} required value={confirmedEmail} onChange={(event) => setConfirmedEmail(event.target.value)} autoComplete="off" />
          <button type="submit" disabled={busy || reason.trim().length < 3 || confirmedEmail.trim().toLowerCase() !== email.toLowerCase()} aria-busy={busy}>
            {busy ? <ButtonSpinner /> : null}
            Delete this account
          </button>
        </form>
      ) : null}
      {status.tasks?.map((task) => (
        <article key={task.id}>
          <p>{task.kind} · {task.status}{task.lastError ? ` · ${task.lastError}` : ''}</p>
          <p>Attempts {task.attempts}{task.nextAttemptAt ? ` · next ${task.nextAttemptAt}` : ''}</p>
          {task.status === 'pending' ? (
            <button type="button" onClick={() => void retry(task.id)} disabled={busy}>Retry cleanup</button>
          ) : null}
        </article>
      ))}
      {status.hasCompletionDestination ? <p>A completion address is retained until the mail window ends. Mail acceptance is not proof it was read.</p> : null}
      {blockers.map((item, index) => (
        <p key={`${item.engagementId ?? 'blocker'}-${index}`}>
          {item.explanation}
          {item.engagementId && onOpenEngagement ? (
            <>
              {' '}
              <button type="button" onClick={() => onOpenEngagement(item.engagementId!)}>
                Open {item.engagementTitle || 'engagement'}
              </button>
            </>
          ) : null}
        </p>
      ))}
      {notice ? <p role="status">{notice}</p> : null}
    </section>
  )
}

function UserDetail({
  user,
  records,
  onAccessDenied,
  initialNotice = null,
  startConfirming = false,
  onOpenEngagement,
}: {
  user: StaffUserDetail
  records: AdminRecords
  onAccessDenied?: () => void
  initialNotice?: string | null
  startConfirming?: boolean
  onOpenEngagement?: (id: string) => void
}) {
  const reasonId = useId()
  const [current, setCurrent] = useState(user)
  const [reason, setReason] = useState('')
  const [confirming, setConfirming] = useState(startConfirming)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [message, setMessage] = useState<string | null>(initialNotice)
  const [history, setHistory] = useState<AccountActionRecord[]>([])
  const alive = useRef(true)
  const desired: 'ACTIVE' | 'SUSPENDED' = current.accountStatus === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED'
  const actionLabel = desired === 'SUSPENDED' ? 'Suspend' : 'Restore'

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  useEffect(() => {
    let active = true
    void records.accountActions(current.id).then((result) => {
      if (!active) return
      if (!result.ok && result.kind === 'denied') {
        onAccessDenied?.()
        return
      }
      if (result.ok) setHistory(result.data.items)
    })
    return () => {
      active = false
    }
  }, [current.id, message, onAccessDenied, records])

  async function confirm(event: FormEvent) {
    event.preventDefault()
    if (busyRef.current) return
    const trimmed = reason.trim()
    if (!trimmed || trimmed.length > 500) return
    busyRef.current = true
    setBusy(true)
    const result = await records.setAccountStatus(current.id, {
      status: desired,
      expectedStatus: current.accountStatus === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
      reason: trimmed,
    })
    if (!alive.current) return
    busyRef.current = false
    setBusy(false)
    if (!result.ok && result.kind === 'denied') {
      onAccessDenied?.()
      return
    }
    if (!result.ok && result.kind === 'conflict') {
      setMessage('This account changed. Refresh it before trying again.')
      return
    }
    if (!result.ok && result.kind === 'uncertain') {
      setMessage('The result is unknown. Refresh the account before trying again.')
      return
    }
    if (!result.ok && result.kind === 'ineligible') {
      setMessage('This account cannot be changed by this action.')
      return
    }
    if (!result.ok && result.kind === 'not-found') {
      setMessage('That record is not available.')
      return
    }
    if (!result.ok) {
      setMessage('The staff service is temporarily unavailable. Try again.')
      return
    }
    setConfirming(false)
    setReason('')
    setMessage(accountStatusMessage(result.data))
    const refreshed = await records.user(current.id)
    if (!alive.current) return
    if (!refreshed.ok && refreshed.kind === 'denied') {
      onAccessDenied?.()
      return
    }
    if (refreshed.ok) setCurrent(refreshed.data)
  }

  return (
    <section className="demo-panel">
      <p>{current.username}</p>
      <p>{current.email}</p>
      <p>
        {current.accountType} · {current.accountStatus}
      </p>
      <p>Created {formatWhen(current.createdAt)}</p>
      <p>{current.deletedAt ? `Deleted ${formatWhen(current.deletedAt)}` : 'Not deleted'}</p>
      <p>
        {current.followersCount} followers · {current.followingCount} following · {current.postsCount} posts
      </p>
      <p>
        {current.clientEngagementCount} client engagements · {current.providerEngagementCount} provider engagements
      </p>
      <p>Simulated payments: {current.simulatedPaymentCount}</p>
      {current.statusAction === 'deleted' ? <p>This deleted account cannot be suspended or restored.</p> : null}
      {current.statusAction === 'ineligible' ? <p>This account cannot be changed by this action.</p> : null}
      {current.statusAction === 'suspend' || current.statusAction === 'restore' ? (
        confirming ? (
          <form onSubmit={(event) => void confirm(event)}>
            <p>
              {actionLabel} {current.displayName} ({current.username})?
            </p>
            <label htmlFor={reasonId}>Reason</label>
            <textarea id={reasonId} name="reason" required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
            {message ? <p role="alert">{message}</p> : null}
            <div className="actions">
              <button type="submit" disabled={busy || reason.trim().length === 0} aria-busy={busy}>
                {busy ? <ButtonSpinner /> : null}
                {`Confirm ${actionLabel.toLowerCase()}`}
              </button>
              <button type="button" className="secondary" onClick={() => setConfirming(false)} disabled={busy}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="actions">
            <button type="button" onClick={() => setConfirming(true)}>
              {actionLabel}
            </button>
          </div>
        )
      ) : null}
      <ProductDeletion userId={current.id} email={current.email} deleted={Boolean(current.deletedAt)} records={records} onAccessDenied={onAccessDenied} onOpenEngagement={onOpenEngagement} />
      {message && !confirming ? <p role="status">{message}</p> : null}
      <h2>Account actions</h2>
      {history.length === 0 ? <p>No account actions are recorded.</p> : null}
      <div className="records">
        {history.map((item) => (
          <article key={item.id} className="record">
            <p>{item.action === 'account_suspended' ? 'Suspended' : item.action === 'account_deleted' ? 'Deleted' : 'Restored'}</p>
            <p>{item.reason}</p>
            <p>{item.previousStatus} to {item.resultingStatus}</p>
            <p>{formatWhen(item.createdAt)}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

function accountStatusMessage(result: { outcome: 'changed' | 'unchanged' | 'observed'; accountStatus: string }) {
  const word = result.accountStatus === 'SUSPENDED' ? 'suspended' : 'active'
  if (result.outcome === 'observed') return `The account is currently ${word}.`
  if (result.outcome === 'unchanged') return `This account is already ${word}.`
  return `The account is now ${word}.`
}

function backRoute(route: AdminRoute): AdminRoute {
  if (route.name === 'user') {
    return route.returnTo ?? { name: 'users', query: '', cursor: null }
  }
  if (route.name === 'dispute') return { name: 'disputes', ...route.returnTo }
  if (route.name === 'report') {
    return isStaffQuery(route.returnTo) ? { name: 'staff', ...route.returnTo } : { name: 'reports', ...route.returnTo }
  }
  if (route.name === 'marketplace-detail') {
    if (isStaffQuery(route.returnTo)) return { name: 'staff', ...route.returnTo }
    return isPaymentsQuery(route.returnTo)
      ? { name: 'payments', ...route.returnTo }
      : { name: 'marketplace', ...route.returnTo }
  }
  return { name: 'home' }
}

function formatWhen(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString()
}

async function load(records: AdminRecords, route: AdminRoute): Promise<View> {
  if (route.name === 'staff') return loadStaff(records, route)
  if (route.name === 'payments') return loadPayments(records, route)
  if (route.name === 'growth') return loadGrowth(records, route.period)
  if (route.name === 'home') {
    const [operationsResult, usersResult, reportsResult, marketplaceResult, disputeResult] = await Promise.all([
      records.operations(),
      records.searchUsers('', null),
      records.reportSummary(),
      records.marketplaceSummary(),
      records.disputeCaseSummary(),
    ])
    if (!operationsResult.ok && (operationsResult.kind === 'denied' || operationsResult.kind === 'expired')) {
      return failure(operationsResult.kind)
    }
    if (!usersResult.ok && (usersResult.kind === 'denied' || usersResult.kind === 'expired')) {
      return failure(usersResult.kind)
    }
    if (!reportsResult.ok && (reportsResult.kind === 'denied' || reportsResult.kind === 'expired')) {
      return failure(reportsResult.kind)
    }
    if (!disputeResult.ok && (disputeResult.kind === 'denied' || disputeResult.kind === 'expired')) {
      return failure(disputeResult.kind)
    }
    return {
      name: 'overview',
      overview: operationsResult.ok ? operationsResult.data : null,
      userTotal: usersResult.ok ? usersResult.data.totalUsers : null,
      reportTotals: reportsResult.ok ? reportsResult.data : null,
      jobTotal: marketplaceResult.ok ? marketplaceResult.data.totalJobs : null,
      engagementTotal: marketplaceResult.ok ? marketplaceResult.data.totalEngagements : null,
      openCases: disputeResult.ok ? disputeResult.data.openCases : null,
      disputedEngagements: disputeResult.ok ? disputeResult.data.disputedEngagements : null,
      totalsPhase: 'ready',
    }
  }
  if (route.name === 'users') {
    const result = await records.searchUsers(route.query, route.cursor)
    if (!result.ok) return failure(result.kind)
    return {
      name: 'users',
      query: route.query,
      items: result.data.items,
      nextCursor: result.data.nextCursor,
      totalUsers: result.data.totalUsers,
      matchCount: result.data.matchCount,
    }
  }
  if (route.name === 'user') return fromOne(await records.user(route.id), (user) => ({ name: 'user', user }))
  if (route.name === 'disputes') {
    const query = { q: route.q, statuses: route.statuses, assignment: route.assignment, engagementState: route.engagementState, cursor: route.cursor }
    const result = await records.disputeCases(query)
    if (!result.ok) {
      const phase = result.kind === 'denied' ? 'denied' : result.kind === 'expired' ? 'expired' : 'unavailable'
      return { name: 'disputes', query, items: [], nextCursor: null, total: null, matchCount: null, phase }
    }
    return { name: 'disputes', query, items: result.data.items, nextCursor: result.data.nextCursor, total: result.data.total, matchCount: result.data.matchCount, phase: 'ready' }
  }
  if (route.name === 'dispute') {
    const result = await records.disputeCase(route.id)
    if (!result.ok) {
      const phase = result.kind === 'denied' ? 'denied' : result.kind === 'expired' ? 'expired' : result.kind === 'not-found' ? 'missing' : 'unavailable'
      return { name: 'dispute', id: route.id, returnTo: route.returnTo, record: null, phase, notice: null }
    }
    return { name: 'dispute', id: route.id, returnTo: route.returnTo, record: result.data, phase: 'ready', notice: null }
  }
  if (route.name === 'operations') {
    return fromOne(await records.operations(), (overview) => ({ name: 'operations', overview }))
  }
  if (route.name === 'reports') {
    const result = await records.reports(route)
    if (!result.ok) {
      const phase = result.kind === 'denied' ? 'denied' : result.kind === 'expired' ? 'expired' : 'unavailable'
      return {
        name: 'reports',
        statuses: route.statuses,
        targetTypes: route.targetTypes,
        exactTarget: route.exactTarget,
        items: [],
        nextCursor: null,
        matchCount: null,
        phase,
      }
    }
    return {
      name: 'reports',
      statuses: route.statuses,
      targetTypes: route.targetTypes,
      exactTarget: route.exactTarget,
      items: result.data.items,
      nextCursor: result.data.nextCursor,
      matchCount: result.data.matchCount,
      phase: 'ready',
    }
  }
  if (route.name === 'report') return fromOne(await records.report(route.id), (report) => ({ name: 'report', report, returnTo: route.returnTo }))
  if (route.name === 'marketplace') return loadMarketplace(records, route)
  if (route.name === 'marketplace-detail') return loadMarketplaceDetail(records, route)
  return { name: 'unavailable' }
}

function marketQuery(route: MarketplaceQuery): MarketplaceQuery {
  return {
    tab: route.tab,
    q: route.q,
    statuses: route.statuses,
    employmentTypes: route.employmentTypes,
    sources: route.sources,
    includeDeleted: route.includeDeleted,
    listingId: route.listingId,
    serviceOfferingId: route.serviceOfferingId,
    cursor: route.cursor,
  }
}

async function loadMarketplace(records: AdminRecords, route: MarketplaceQuery & { name: 'marketplace' }): Promise<View> {
  const query = marketQuery(route)
  const result = route.tab === 'jobs'
    ? await records.jobs(query)
    : route.tab === 'services'
      ? await records.services(query)
      : route.tab === 'applications'
        ? await records.applications(query)
        : await records.engagements(query)
  if (!result.ok) {
    const phase = result.kind === 'denied' ? 'denied' : result.kind === 'expired' ? 'expired' : 'unavailable'
    return { name: 'marketplace', query, items: [], nextCursor: null, total: null, matchCount: null, phase }
  }
  return {
    name: 'marketplace',
    query,
    items: result.data.items,
    nextCursor: result.data.nextCursor,
    total: result.data.total,
    matchCount: result.data.matchCount,
    phase: 'ready',
  }
}

function paymentsQuery(route: PaymentsQuery): PaymentsQuery {
  return {
    q: route.q,
    statuses: route.statuses,
    invoiceStates: route.invoiceStates,
    hideDeletedEngagements: route.hideDeletedEngagements,
    cursor: route.cursor,
    followStates: route.followStates,
    followCursor: route.followCursor,
  }
}

function isPaymentsQuery(value: MarketplaceQuery | PaymentsQuery | StaffQuery): value is PaymentsQuery {
  return 'followStates' in value
}

function isStaffQuery(value: MarketplaceQuery | PaymentsQuery | StaffQuery | ReportListQuery): value is StaffQuery {
  return 'groups' in value
}

function staffQuery(route: StaffQuery): StaffQuery {
  return { q: route.q, groups: route.groups, cursor: route.cursor, directoryCursor: route.directoryCursor }
}

function detailReturn(returnTo: MarketplaceQuery | PaymentsQuery | StaffQuery, id: string): AdminRoute {
  if (isStaffQuery(returnTo)) return { name: 'user', id, returnTo: { name: 'staff', ...returnTo } }
  if (isPaymentsQuery(returnTo)) return { name: 'user', id, returnTo: { name: 'payments', ...returnTo } }
  return { name: 'user', id, returnTo: { name: 'marketplace', ...returnTo } }
}

async function loadStaff(records: AdminRecords, route: StaffQuery & { name: 'staff' }): Promise<View> {
  const query = staffQuery(route)
  const [directory, audit] = await Promise.all([
    records.staffMembers(query),
    records.staffAudit(query),
  ])
  const denied = [directory, audit].find((result) => !result.ok && (result.kind === 'denied' || result.kind === 'expired'))
  if (denied && !denied.ok) {
    return { name: 'staff', query, directory: null, audit: null, phase: denied.kind === 'expired' ? 'expired' : 'denied' }
  }
  return {
    name: 'staff',
    query,
    directory: directory.ok ? directory.data : null,
    audit: audit.ok ? audit.data : null,
    phase: 'ready',
  }
}

async function loadGrowth(records: AdminRecords, period: 7 | 30): Promise<View> {
  const result = await records.growth(period)
  if (!result.ok) {
    const phase = result.kind === 'denied' ? 'denied' : result.kind === 'expired' ? 'expired' : 'unavailable'
    return { name: 'growth', period, snapshot: null, phase }
  }
  return { name: 'growth', period, snapshot: result.data, phase: 'ready' }
}

async function loadPayments(records: AdminRecords, route: PaymentsQuery & { name: 'payments' }): Promise<View> {
  const query = paymentsQuery(route)
  const [attempts, followUps] = await Promise.all([
    records.paymentAttempts(query),
    records.financialFollowUps(query),
  ])
  const denied = [attempts, followUps].find((result) => !result.ok && (result.kind === 'denied' || result.kind === 'expired'))
  if (denied && !denied.ok) return { name: 'payments', query, attempts: null, followUps: null, phase: denied.kind === 'expired' ? 'expired' : 'denied' }
  if (!attempts.ok || !followUps.ok) return { name: 'payments', query, attempts: null, followUps: null, phase: 'unavailable' }
  return { name: 'payments', query, attempts: attempts.data, followUps: followUps.data, phase: 'ready' }
}

async function loadMarketplaceDetail(records: AdminRecords, route: { tab: MarketplaceTab; id: string; returnTo: MarketplaceQuery | PaymentsQuery | StaffQuery }): Promise<View> {
  const result = route.tab === 'jobs'
    ? await records.job(route.id)
    : route.tab === 'services'
      ? await records.service(route.id)
      : route.tab === 'applications'
        ? await records.application(route.id)
        : await records.engagement(route.id)
  if (!result.ok) {
    const phase = result.kind === 'denied' ? 'denied' : result.kind === 'expired' ? 'expired' : result.kind === 'not-found' ? 'ready' : 'unavailable'
    return { name: 'marketplace-detail', tab: route.tab, id: route.id, returnTo: route.returnTo, record: null, phase: phase === 'ready' ? 'ready' : phase, notice: null }
  }
  return { name: 'marketplace-detail', tab: route.tab, id: route.id, returnTo: route.returnTo, record: result.data, phase: 'ready', notice: null }
}

function fromOne<T>(result: AdminResult<T>, present: (value: T) => View): View {
  if (!result.ok) return failure(result.kind)
  return present(result.data)
}

function failure(kind: Exclude<AdminResult<unknown>, { ok: true }>['kind']): View {
  if (kind === 'denied') return { name: 'denied' }
  if (kind === 'expired') return { name: 'expired' }
  if (kind === 'not-found') return { name: 'missing' }
  return { name: 'unavailable' }
}
