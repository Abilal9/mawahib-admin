import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type {
  AdminResult,
  MarketplaceQuery,
  MarketplaceTab,
  StaffApplicationDetail,
  StaffApplicationListItem,
  InvoiceRetryResult,
  StaffEngagementDetail,
  StaffEngagementListItem,
  StaffJobDetail,
  StaffJobListItem,
  StaffParty,
  StaffServiceDetail,
  StaffServiceListItem,
} from './adminTypes'
import { fingerprintOf, useActionRequest } from './actionRequest'
import {
  ENGAGEMENT_UNCERTAIN_MESSAGE,
  engagementActionFailureMessage,
} from './engagementActionCopy'
import { financialFollowUpText, initiationFrom, type StaffClosureInitiation } from './staffClosureCopy'
import { ButtonSpinner, LoadingIndicator } from './LoadingIndicator'

type EngagementMutationResult = AdminResult<{ outcome: 'changed' | 'replayed'; closureId?: string; cancellationId?: string }>

export type MarketplacePhase = 'loading' | 'ready' | 'unavailable' | 'denied' | 'expired'

const TABS: Array<{ id: MarketplaceTab; label: string }> = [
  { id: 'jobs', label: 'Jobs' },
  { id: 'services', label: 'Services' },
  { id: 'applications', label: 'Applications' },
  { id: 'engagements', label: 'Engagements' },
]

const STATUS: Record<MarketplaceTab, string[]> = {
  jobs: ['draft', 'open', 'archived', 'closed', 'in_progress', 'completed', 'expired'],
  services: ['draft', 'published', 'archived'],
  applications: ['submitted', 'under_review', 'accepted', 'rejected', 'withdrawn'],
  engagements: ['requested', 'accepted', 'declined', 'cancelled', 'pending_payment', 'payment_failed', 'in_progress', 'delivered', 'disputed', 'completed'],
}

const EMPLOYMENT = ['full_time', 'part_time', 'contract', 'freelance', 'gig']
const SOURCES = ['listing_application', 'service_request', 'direct']

export function MarketplaceList({
  query,
  items,
  nextCursor,
  total,
  matchCount,
  phase,
  onChange,
  onOpen,
  onOpenUser,
}: {
  query: MarketplaceQuery
  items: Array<StaffJobListItem | StaffServiceListItem | StaffApplicationListItem | StaffEngagementListItem>
  nextCursor: string | null
  total: number | null
  matchCount: number | null
  phase: MarketplacePhase
  onChange: (next: MarketplaceQuery) => void
  onOpen: (id: string) => void
  onOpenUser: (id: string) => void
}) {
  const searchId = useId()
  const [draft, setDraft] = useState(query.q)
  useEffect(() => {
    setDraft(query.q)
  }, [query.q])
  function submit(event: FormEvent) {
    event.preventDefault()
    onChange({ ...query, q: draft.trim(), cursor: null })
  }
  return (
    <div className="demo-list">
      <div className="market-tabs" role="tablist" aria-label="Marketplace records">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={query.tab === tab.id}
            onClick={() => onChange({ ...query, tab: tab.id, statuses: [], employmentTypes: [], sources: [], listingId: null, serviceOfferingId: null, cursor: null })}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <form className="market-search" onSubmit={submit}>
        <label htmlFor={searchId}>
          Search
          <input id={searchId} value={draft} onChange={(event) => setDraft(event.target.value)} />
        </label>
        <div className="actions">
          <button type="submit">Search</button>
          {draft.trim() || query.q.trim() ? (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setDraft('')
                onChange({ ...query, q: '', cursor: null })
              }}
            >
              Clear
            </button>
          ) : null}
        </div>
      </form>
      <MarketplaceFilters query={query} onChange={onChange} />
      {query.listingId ? <p>Limited to one job. <button type="button" onClick={() => onChange({ ...query, listingId: null, cursor: null })}>Clear</button></p> : null}
      {query.serviceOfferingId ? <p>Limited to one service. <button type="button" onClick={() => onChange({ ...query, serviceOfferingId: null, cursor: null })}>Clear</button></p> : null}
      <p>Total {labelTab(query.tab)}: {total === null ? 'Unavailable' : String(total)}</p>
      <p>{phase === 'loading' ? <span className="metric-skeleton" aria-hidden="true" /> : matchCount === null ? 'Matching records unavailable' : `Matching ${labelTab(query.tab)}: ${matchCount}`}</p>
      <p className="section-note">Deleted records stay out of the totals unless Include deleted records is on. Draft, archived, and closed records stay in the totals until a status filter narrows them. Counts cover every match, not only this page.</p>
      <div aria-busy={phase === 'loading'}>
        {phase === 'loading' ? <LoadingIndicator compact label={`Loading ${labelTab(query.tab)}`} /> : null}
        {phase === 'unavailable' ? <p role="alert">Marketplace records are temporarily unavailable. The filters are unchanged.</p> : null}
        {phase === 'denied' ? <p role="alert">Staff access is not active for this account.</p> : null}
        {phase === 'expired' ? <p role="alert">Your session has expired. Sign in again.</p> : null}
        {phase === 'ready' && items.length === 0 ? <p>No {labelTab(query.tab)} match these filters.</p> : null}
        {phase === 'ready' ? items.map((item) => (
          <MarketplaceRow key={item.id} tab={query.tab} item={item} onOpen={onOpen} onOpenUser={onOpenUser} />
        )) : null}
        {phase === 'ready' && nextCursor ? <button type="button" onClick={() => onChange({ ...query, cursor: nextCursor })}>Next</button> : null}
      </div>
    </div>
  )
}

export function MarketplaceDetail({
  tab,
  record,
  phase,
  notice = null,
  onOpenUser,
  onOpenJob,
  onOpenService,
  onOpenApplication,
  onOpenEngagement,
  onOpenApplications,
  onOpenEngagements,
  onOpenDispute,
  onViewInvoice,
  onRetryInvoice,
  onCloseEngagement,
  onCancelUnpaid,
  onRecordFollowUp,
}: {
  tab: MarketplaceTab
  record: StaffJobDetail | StaffServiceDetail | StaffApplicationDetail | StaffEngagementDetail | null
  phase: MarketplacePhase
  notice?: string | null
  onOpenUser: (id: string) => void
  onOpenJob: (id: string) => void
  onOpenService: (id: string) => void
  onOpenApplication: (id: string) => void
  onOpenEngagement: (id: string) => void
  onOpenApplications: (listingId: string) => void
  onOpenEngagements: (filter: { listingId?: string; serviceOfferingId?: string }) => void
  onOpenDispute: (id: string) => void
  onViewInvoice: (id: string) => Promise<{ url: string; originalFileName: string } | null>
  onRetryInvoice: (id: string) => Promise<InvoiceRetryResult>
  onCloseEngagement?: (input: EngagementCloseInput) => Promise<EngagementMutationResult>
  onCancelUnpaid?: (input: UnpaidCancelInput) => Promise<EngagementMutationResult>
  onRecordFollowUp?: (input: {
    outcome: 'no_real_funds' | 'simulated_exercise' | 'recorded_outside_provider'
    note: string
    idempotencyKey: string
  }) => Promise<EngagementMutationResult>
}) {
  if (phase === 'loading') return <LoadingIndicator compact label="Loading record" />
  if (phase === 'unavailable') return <p role="alert">This record is temporarily unavailable.</p>
  if (phase === 'denied') return <p role="alert">Staff access is not active for this account.</p>
  if (phase === 'expired') return <p role="alert">Your session has expired. Sign in again.</p>
  if (!record) return <p role="alert">That record is not available.</p>
  if (tab === 'jobs' && 'employmentType' in record) return <JobDetail record={record} onOpenUser={onOpenUser} onOpenApplications={onOpenApplications} onOpenEngagements={onOpenEngagements} onViewInvoice={onViewInvoice} onRetryInvoice={onRetryInvoice} />
  if (tab === 'services' && 'packageCount' in record) return <ServiceDetail record={record as StaffServiceDetail} onOpenUser={onOpenUser} onOpenEngagements={onOpenEngagements} />
  if (tab === 'applications' && 'applicant' in record) return <ApplicationDetail record={record as StaffApplicationDetail} onOpenUser={onOpenUser} onOpenJob={onOpenJob} onOpenEngagement={onOpenEngagement} />
  if (tab === 'engagements' && 'source' in record) {
    return (
      <EngagementDetail
        record={record as StaffEngagementDetail}
        notice={notice}
        onOpenUser={onOpenUser}
        onOpenJob={onOpenJob}
        onOpenService={onOpenService}
        onOpenApplication={onOpenApplication}
        onOpenDispute={onOpenDispute}
        onViewInvoice={onViewInvoice}
        onRetryInvoice={onRetryInvoice}
        onCloseEngagement={onCloseEngagement}
        onCancelUnpaid={onCancelUnpaid}
        onRecordFollowUp={onRecordFollowUp}
      />
    )
  }
  return <p role="alert">That record is not available.</p>
}

function MarketplaceFilters({ query, onChange }: { query: MarketplaceQuery; onChange: (next: MarketplaceQuery) => void }) {
  const [openMenu, setOpenMenu] = useState<'status' | 'employment' | 'source' | null>(null)
  const statuses = STATUS[query.tab].map((id) => ({ id, label: labelWord(id) }))
  const employment = EMPLOYMENT.map((id) => ({ id, label: labelWord(id) }))
  const sources = SOURCES.map((id) => ({ id, label: labelWord(id) }))
  function toggle(group: 'statuses' | 'employmentTypes' | 'sources', id: string) {
    const current = query[group]
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    onChange({ ...query, [group]: next, cursor: null })
  }
  return (
    <>
      <div className="report-filter-bar market-toolbar">
      <FilterMenu
        label="Status"
        summary={selectionSummary(query.statuses, statuses, 'All statuses', 'statuses')}
        open={openMenu === 'status'}
        onToggle={() => setOpenMenu(openMenu === 'status' ? null : 'status')}
        onDone={() => setOpenMenu(null)}
      >
        {statuses.map((item) => (
          <label key={item.id}>
            <input type="checkbox" checked={query.statuses.includes(item.id)} onChange={() => toggle('statuses', item.id)} />
            {item.label}
          </label>
        ))}
      </FilterMenu>
      {query.tab === 'jobs' ? (
        <FilterMenu
          label="Employment type"
          summary={selectionSummary(query.employmentTypes, employment, 'All employment types', 'types')}
          open={openMenu === 'employment'}
          onToggle={() => setOpenMenu(openMenu === 'employment' ? null : 'employment')}
          onDone={() => setOpenMenu(null)}
        >
          {employment.map((item) => (
            <label key={item.id}>
              <input type="checkbox" checked={query.employmentTypes.includes(item.id)} onChange={() => toggle('employmentTypes', item.id)} />
              {item.label}
            </label>
          ))}
        </FilterMenu>
      ) : null}
      {query.tab === 'engagements' ? (
        <FilterMenu
          label="Source"
          summary={selectionSummary(query.sources, sources, 'All sources', 'sources')}
          open={openMenu === 'source'}
          onToggle={() => setOpenMenu(openMenu === 'source' ? null : 'source')}
          onDone={() => setOpenMenu(null)}
        >
          {sources.map((item) => (
            <label key={item.id}>
              <input type="checkbox" checked={query.sources.includes(item.id)} onChange={() => toggle('sources', item.id)} />
              {item.label}
            </label>
          ))}
        </FilterMenu>
      ) : null}
      <label className="market-deleted">
        <input
          type="checkbox"
          checked={query.includeDeleted}
          onChange={(event) => onChange({ ...query, includeDeleted: event.target.checked, cursor: null })}
        />
        Include deleted records
      </label>
      <button
        type="button"
        className="report-clear"
        onClick={() => onChange({
          ...query,
          statuses: [],
          employmentTypes: [],
          sources: [],
          includeDeleted: false,
          listingId: null,
          serviceOfferingId: null,
          cursor: null,
        })}
      >
        Clear filters
      </button>
    </div>
    <div className="report-chips">
        {query.statuses.map((status) => (
          <button key={status} type="button" className="report-chip" onClick={() => toggle('statuses', status)}>
            {labelWord(status)} <span aria-hidden="true">×</span><span className="sr-only">Remove status filter</span>
          </button>
        ))}
        {query.employmentTypes.map((type) => (
          <button key={type} type="button" className="report-chip" onClick={() => toggle('employmentTypes', type)}>
            {labelWord(type)} <span aria-hidden="true">×</span><span className="sr-only">Remove employment type filter</span>
          </button>
        ))}
        {query.sources.map((source) => (
          <button key={source} type="button" className="report-chip" onClick={() => toggle('sources', source)}>
            {labelWord(source)} <span aria-hidden="true">×</span><span className="sr-only">Remove source filter</span>
          </button>
        ))}
      </div>
    </>
  )
}

function FilterMenu({
  label,
  summary,
  open,
  onToggle,
  onDone,
  children,
}: {
  label: string
  summary: string
  open: boolean
  onToggle: () => void
  onDone: () => void
  children: ReactNode
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onDone()
      triggerRef.current?.focus()
    }
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) onDone()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open, onDone])
  return (
    <div className="report-menu" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="report-filter-trigger"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
      >
        <span>{summary}</span>
        <span className="report-chevron" aria-hidden="true" />
      </button>
      {open ? (
        <div className="report-menu-panel" id={panelId}>
          <div className="report-menu-options" role="group" aria-label={label}>
            {children}
          </div>
          <div className="report-menu-footer">
            <button type="button" className="secondary" onClick={() => { onDone(); triggerRef.current?.focus() }}>Done</button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function selectionSummary(selected: string[], options: Array<{ id: string; label: string }>, allLabel: string, plural: string): string {
  if (selected.length === 0) return allLabel
  if (selected.length === 1) return options.find((item) => item.id === selected[0])?.label ?? allLabel
  return `${selected.length} ${plural}`
}

function MarketplaceRow({
  tab,
  item,
  onOpen,
  onOpenUser,
}: {
  tab: MarketplaceTab
  item: StaffJobListItem | StaffServiceListItem | StaffApplicationListItem | StaffEngagementListItem
  onOpen: (id: string) => void
  onOpenUser: (id: string) => void
}) {
  return (
    <article className="demo-row">
      <div>
        {tab === 'jobs' && 'employmentType' in item ? <JobRow item={item} onOpenUser={onOpenUser} /> : null}
        {tab === 'services' && 'packageCount' in item ? <ServiceRow item={item} onOpenUser={onOpenUser} /> : null}
        {tab === 'applications' && 'applicant' in item ? <ApplicationRow item={item} onOpenUser={onOpenUser} /> : null}
        {tab === 'engagements' && 'source' in item ? <EngagementRow item={item} onOpenUser={onOpenUser} /> : null}
      </div>
      <button type="button" className="text-action" onClick={() => onOpen(item.id)}>View</button>
    </article>
  )
}

function JobRow({ item, onOpenUser }: { item: StaffJobListItem; onOpenUser: (id: string) => void }) {
  return (
    <>
      <p><strong>{item.title}</strong>{item.deletedAt ? ' · Deleted' : ''}</p>
      <p>{labelWord(item.status)} · {labelWord(item.employmentType)}{item.companyName ? ` · ${item.companyName}` : ''}</p>
      <p>Poster: <Party party={item.poster} onOpen={onOpenUser} /></p>
      <p>{item.applicationCount} active applications</p>
    </>
  )
}

function ServiceRow({ item, onOpenUser }: { item: StaffServiceListItem; onOpenUser: (id: string) => void }) {
  return (
    <>
      <p><strong>{item.title}</strong>{item.deletedAt ? ' · Deleted' : ''}</p>
      <p>{labelWord(item.status)} · {item.fromPrice ? `From ${item.fromPrice} ${item.currency}` : 'No package price'}</p>
      <p>Owner: <Party party={item.owner} onOpen={onOpenUser} /></p>
    </>
  )
}

function ApplicationRow({ item, onOpenUser }: { item: StaffApplicationListItem; onOpenUser: (id: string) => void }) {
  return (
    <>
      <p><strong>{item.listing?.title ?? 'Job unavailable'}</strong>{item.deletedAt ? ' · Deleted' : ''}</p>
      <p>{labelWord(item.status)}{item.listing?.deleted ? ' · Job deleted' : ''}</p>
      <p>Applicant: <Party party={item.applicant} onOpen={onOpenUser} /></p>
    </>
  )
}

function EngagementRow({ item, onOpenUser }: { item: StaffEngagementListItem; onOpenUser: (id: string) => void }) {
  return (
    <>
      <p><strong>{item.title}</strong>{item.deletedAt ? ' · Deleted' : ''}</p>
      <p>{labelWord(item.status)} · {labelWord(item.source)}</p>
      <p>Client: <Party party={item.client} onOpen={onOpenUser} /> · Provider: <Party party={item.provider} onOpen={onOpenUser} /></p>
      <Payment item={item.payment} />
    </>
  )
}

function JobDetail({ record, onOpenUser, onOpenApplications, onOpenEngagements, onViewInvoice, onRetryInvoice }: { record: StaffJobDetail; onOpenUser: (id: string) => void; onOpenApplications: (listingId: string) => void; onOpenEngagements: (filter: { listingId?: string }) => void; onViewInvoice: (id: string) => Promise<{ url: string; originalFileName: string } | null>; onRetryInvoice: (id: string) => Promise<InvoiceRetryResult> }) {
  return (
    <section className="demo-list">
      <p>{labelWord(record.status)} · {labelWord(record.employmentType)}{record.deletedAt ? ' · Deleted' : ''}</p>
      <p>{record.companyName ?? 'No company name'} · {record.location}</p>
      <p>Poster: <Party party={record.poster} onOpen={onOpenUser} /></p>
      <p>Price: {record.pricing.type} {record.pricing.fixedAmount ?? record.pricing.minAmount ?? 'not set'} {record.pricing.currency}</p>
      <p><button type="button" onClick={() => onOpenApplications(record.id)}>{record.applicationCount} active applications</button></p>
      <p><button type="button" onClick={() => onOpenEngagements({ listingId: record.id })}>{record.engagementCount} active engagements</button></p>
      <h2>Invoices</h2>
      {record.engagements.length === 0 ? <p>No invoice issued</p> : record.engagements.map((engagement) => (
        <article key={engagement.id} className="demo-panel">
          <p><strong>{engagement.title}</strong> · {labelWord(engagement.status)}{engagement.deleted ? ' · Deleted' : ''}</p>
          <p>Client: <Party party={engagement.client} onOpen={onOpenUser} /> · Provider: <Party party={engagement.provider} onOpen={onOpenUser} /></p>
          <PaymentAttempts payments={engagement.payments} onViewInvoice={onViewInvoice} onRetryInvoice={onRetryInvoice} />
        </article>
      ))}
    </section>
  )
}

function ServiceDetail({ record, onOpenUser, onOpenEngagements }: { record: StaffServiceDetail; onOpenUser: (id: string) => void; onOpenEngagements: (filter: { serviceOfferingId?: string }) => void }) {
  return (
    <section className="demo-list">
      <p>{labelWord(record.status)}{record.deletedAt ? ' · Deleted' : ''}</p>
      <p>Owner: <Party party={record.owner} onOpen={onOpenUser} /></p>
      <p>From {record.fromPrice ?? 'no price'} {record.currency}</p>
      {record.packages.map((item) => <p key={item.id}>{labelWord(item.tier)} · {item.price} {item.currency} · {item.deliveryLabel}</p>)}
      <p><button type="button" onClick={() => onOpenEngagements({ serviceOfferingId: record.id })}>{record.engagementCount} active engagements</button></p>
    </section>
  )
}

function ApplicationDetail({ record, onOpenUser, onOpenJob, onOpenEngagement }: { record: StaffApplicationDetail; onOpenUser: (id: string) => void; onOpenJob: (id: string) => void; onOpenEngagement: (id: string) => void }) {
  return (
    <section className="demo-list">
      <p>{labelWord(record.status)}{record.deletedAt ? ' · Deleted' : ''}</p>
      <p>Job: {record.listing ? <button type="button" onClick={() => onOpenJob(record.listing!.id)}>{record.listing.title}</button> : 'Unavailable'}</p>
      <p>Applicant: <Party party={record.applicant} onOpen={onOpenUser} /></p>
      <p>Poster: <Party party={record.poster} onOpen={onOpenUser} /></p>
      {record.engagement ? <p><button type="button" onClick={() => onOpenEngagement(record.engagement!.id)}>Engagement {labelWord(record.engagement.status)}</button></p> : <p>No engagement</p>}
    </section>
  )
}

function EngagementDetail({ record, notice = null, onOpenUser, onOpenJob, onOpenService, onOpenApplication, onOpenDispute, onViewInvoice, onRetryInvoice, onCloseEngagement, onCancelUnpaid, onRecordFollowUp }: {
  record: StaffEngagementDetail
  notice?: string | null
  onOpenUser: (id: string) => void
  onOpenJob: (id: string) => void
  onOpenService: (id: string) => void
  onOpenApplication: (id: string) => void
  onOpenDispute: (id: string) => void
  onViewInvoice: (id: string) => Promise<{ url: string; originalFileName: string } | null>
  onRetryInvoice: (id: string) => Promise<InvoiceRetryResult>
  onCloseEngagement?: (input: EngagementCloseInput) => Promise<EngagementMutationResult>
  onCancelUnpaid?: (input: UnpaidCancelInput) => Promise<EngagementMutationResult>
  onRecordFollowUp?: (input: {
    outcome: 'no_real_funds' | 'simulated_exercise' | 'recorded_outside_provider'
    note: string
    idempotencyKey: string
  }) => Promise<EngagementMutationResult>
}) {
  const statusLabel = record.closedByMawahib
    ? 'Closed by Mawahib'
    : record.cancelledByMawahib
      ? 'Cancelled by Mawahib'
      : labelWord(record.status)
  return (
    <section className="demo-list">
      {notice ? <p role="status">{notice}</p> : null}
      <p>{statusLabel} · {labelWord(record.source)}{record.deletedAt ? ' · Deleted' : ''}</p>
      <p>Client: <Party party={record.client} onOpen={onOpenUser} /> · Provider: <Party party={record.provider} onOpen={onOpenUser} /></p>
      <Payment item={record.payment} />
      {record.listing ? <p><button type="button" onClick={() => onOpenJob(record.listing!.id)}>{record.listing.title}</button></p> : null}
      {record.serviceOffering ? <p><button type="button" onClick={() => onOpenService(record.serviceOffering!.id)}>{record.serviceOffering.title}</button></p> : null}
      {record.applicationId ? <p><button type="button" onClick={() => onOpenApplication(record.applicationId!)}>View application</button></p> : null}
      {record.disputeCaseId ? <p><button type="button" onClick={() => onOpenDispute(record.disputeCaseId!)}>View dispute</button></p> : null}
      <h2>Payment attempts</h2>
      <PaymentAttempts payments={record.payments} onViewInvoice={onViewInvoice} onRetryInvoice={onRetryInvoice} />
      {record.cancelUnpaid?.available && onCancelUnpaid ? (
        <UnpaidCancelForm engagementId={record.id} title={record.title} onCancel={onCancelUnpaid} />
      ) : record.cancelUnpaid?.blockedReason ? <p>{record.cancelUnpaid.blockedReason}</p> : null}
      {record.staffClosure ? <p>{financialFollowUpText(record.staffClosure.financialFollowUp.state)}</p> : null}
      {record.closeWork?.blockedReason ? <p>{record.closeWork.blockedReason}</p> : null}
      {record.closeWork?.route === 'dispute_case' && record.closeWork.openCaseId ? (
        <p><button type="button" onClick={() => onOpenDispute(record.closeWork!.openCaseId!)}>Close this work from its open dispute case</button></p>
      ) : null}
      {record.closeWork?.route === 'engagement' && onCloseEngagement ? (
        <EngagementCloseForm
          engagementId={record.id}
          title={record.title}
          status={record.status}
          closedByMawahib={record.closedByMawahib === true}
          onClose={onCloseEngagement}
        />
      ) : null}
      {record.staffClosure?.financialFollowUp.state === 'outstanding' && onRecordFollowUp ? (
        <FollowUpForm engagementId={record.id} onRecord={onRecordFollowUp} followUpRecorded={false} />
      ) : null}
    </section>
  )
}

type UnpaidCancelInput = {
  reason: string
  expectedEngagementStatus: 'pending_payment'
  confirmedTitle: string
  idempotencyKey: string
}

function UnpaidCancelForm({
  engagementId,
  title,
  onCancel,
}: {
  engagementId: string
  title: string
  onCancel: (input: UnpaidCancelInput) => Promise<EngagementMutationResult>
}) {
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [canRetry, setCanRetry] = useState(false)
  const request = useActionRequest<UnpaidCancelInput>()

  async function submit(retry = false) {
    if (busy || request.busy()) return
    if (!retry && (reason.trim().length < 3 || !confirmed)) {
      setMessage('A reason and confirmation are required. This ends unpaid work and does not issue a refund.')
      return
    }
    const body: UnpaidCancelInput = {
      reason: reason.trim(),
      expectedEngagementStatus: 'pending_payment',
      confirmedTitle: title,
      idempotencyKey: '',
    }
    const fingerprint = fingerprintOf({
      operation: 'cancel-unpaid',
      engagementId,
      reason: body.reason,
      expectedEngagementStatus: body.expectedEngagementStatus,
      confirmedTitle: body.confirmedTitle,
    })
    const started = retry
      ? request.retrySame()
      : request.begin(fingerprint, body)
    if (!started) return
    setBusy(true)
    setMessage(null)
    setCanRetry(false)
    try {
      const result = await onCancel({ ...started.body, idempotencyKey: started.key })
      if (result.ok) {
        request.settle('release')
        setReason('')
        setConfirmed(false)
        setMessage(null)
        return
      }
      if (result.kind === 'uncertain') {
        request.settle('uncertain')
        setMessage(ENGAGEMENT_UNCERTAIN_MESSAGE)
        setCanRetry(true)
        return
      }
      request.settle('release')
      setMessage(engagementActionFailureMessage(result))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="case-form"
      onSubmit={(event) => {
        event.preventDefault()
        void submit(false)
      }}
    >
      <h2>Cancel accepted unpaid work</h2>
      <p className="section-note">This ends “{title}” while it is still awaiting payment. It does not issue a refund.</p>
      {message ? <p role="alert">{message}</p> : null}
      {canRetry ? (
        <button type="button" disabled={busy} aria-busy={busy} onClick={() => void submit(true)}>
          Retry the same request
        </button>
      ) : null}
      <label>
        Staff reason
        <textarea
          value={reason}
          onChange={(event) => {
            setReason(event.target.value)
            setCanRetry(false)
          }}
          maxLength={500}
          disabled={busy}
        />
      </label>
      <label className="confirm-line">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => {
            setConfirmed(event.target.checked)
            setCanRetry(false)
          }}
          disabled={busy}
        />{' '}
        Cancel this engagement as Cancelled by Mawahib.
      </label>
      <button type="submit" disabled={busy} aria-busy={busy}>
        {busy ? <ButtonSpinner /> : null}
        Cancel accepted unpaid work
      </button>
    </form>
  )
}

type EngagementCloseInput = {
  reason: string
  expectedEngagementStatus: 'in_progress' | 'delivered' | 'disputed'
  confirmedTitle: string
  idempotencyKey: string
  initiation: StaffClosureInitiation
  financialFollowUpRequired: boolean
}

function EngagementCloseForm({
  engagementId,
  title,
  status,
  closedByMawahib,
  onClose,
}: {
  engagementId: string
  title: string
  status: string
  closedByMawahib: boolean
  onClose: (input: EngagementCloseInput) => Promise<EngagementMutationResult>
}) {
  const [reason, setReason] = useState('')
  const [category, setCategory] = useState<StaffClosureInitiation['category']>('staff_observation')
  const [reference, setReference] = useState('')
  const [followUpRequired, setFollowUpRequired] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [canRetry, setCanRetry] = useState(false)
  const request = useActionRequest<EngagementCloseInput>()

  if (status !== 'in_progress' && status !== 'delivered' && status !== 'disputed') return null
  if (closedByMawahib) return null

  async function submit(retry = false) {
    if (busy || request.busy()) return
    const initiation = initiationFrom(category, reference)
    if (!retry && (reason.trim().length < 3 || !initiation || !confirmed)) {
      setMessage(
        'A reason, an initiation, and confirmation are required. This ends the work and does not issue a refund or payout.',
      )
      return
    }
    if (!initiation && !retry) return
    const body: EngagementCloseInput = {
      reason: reason.trim(),
      expectedEngagementStatus: status as 'in_progress' | 'delivered' | 'disputed',
      confirmedTitle: title,
      idempotencyKey: '',
      initiation: initiation!,
      financialFollowUpRequired: followUpRequired,
    }
    const fingerprint = fingerprintOf({
      operation: 'close-engagement',
      engagementId,
      reason: body.reason,
      expectedEngagementStatus: body.expectedEngagementStatus,
      confirmedTitle: body.confirmedTitle,
      initiation: body.initiation,
      financialFollowUpRequired: body.financialFollowUpRequired,
    })
    const started = retry ? request.retrySame() : request.begin(fingerprint, body)
    if (!started) return
    setBusy(true)
    setMessage(null)
    setCanRetry(false)
    try {
      const result = await onClose({ ...started.body, idempotencyKey: started.key })
      if (result.ok) {
        request.settle('release')
        setReason('')
        setConfirmed(false)
        setReference('')
        setFollowUpRequired(false)
        setMessage(null)
        return
      }
      if (result.kind === 'uncertain') {
        request.settle('uncertain')
        setMessage(ENGAGEMENT_UNCERTAIN_MESSAGE)
        setCanRetry(true)
        return
      }
      request.settle('release')
      setMessage(engagementActionFailureMessage(result))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void submit(false)
      }}
    >
      <h2>Close work</h2>
      <p className="section-note">
        No open dispute case. This ends “{title}”, which is {status.replaceAll('_', ' ')}. It is not
        acceptance, a refund, or a payout.
      </p>
      {message ? <p role="alert">{message}</p> : null}
      {canRetry ? (
        <button type="button" disabled={busy} aria-busy={busy} onClick={() => void submit(true)}>
          Retry the same request
        </button>
      ) : null}
      <label>
        Staff reason
        <textarea
          value={reason}
          onChange={(event) => {
            setReason(event.target.value)
            setCanRetry(false)
          }}
          disabled={busy}
        />
      </label>
      <label>
        How this started
        <select
          value={category}
          onChange={(event) => {
            setCategory(event.target.value as StaffClosureInitiation['category'])
            setCanRetry(false)
          }}
          disabled={busy}
        >
          <option value="staff_observation">Staff observation</option>
          <option value="report">Existing report</option>
          <option value="support_request">Support request</option>
        </select>
      </label>
      {category === 'staff_observation' ? null : (
        <label>
          {category === 'report' ? 'Report id' : 'Support reference'}
          <input
            value={reference}
            onChange={(event) => {
              setReference(event.target.value)
              setCanRetry(false)
            }}
            disabled={busy}
          />
        </label>
      )}
      <label className="confirm-line">
        <input
          type="checkbox"
          checked={followUpRequired}
          onChange={(event) => {
            setFollowUpRequired(event.target.checked)
            setCanRetry(false)
          }}
          disabled={busy}
        />{' '}
        Financial follow-up is required. Closing does not complete it.
      </label>
      <label className="confirm-line">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => {
            setConfirmed(event.target.checked)
            setCanRetry(false)
          }}
          disabled={busy}
        />{' '}
        Close this engagement as Closed by Mawahib.
      </label>
      <button type="submit" disabled={busy} aria-busy={busy}>
        {busy ? <ButtonSpinner /> : null}
        Close work
      </button>
    </form>
  )
}

function FollowUpForm({
  engagementId,
  onRecord,
}: {
  engagementId: string
  onRecord: (input: {
    outcome: 'no_real_funds' | 'simulated_exercise' | 'recorded_outside_provider'
    note: string
    idempotencyKey: string
  }) => Promise<EngagementMutationResult>
  followUpRecorded?: boolean
}) {
  type FollowUpBody = {
    outcome: 'no_real_funds' | 'simulated_exercise' | 'recorded_outside_provider'
    note: string
    idempotencyKey: string
  }
  const [outcome, setOutcome] = useState<FollowUpBody['outcome']>('no_real_funds')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [canRetry, setCanRetry] = useState(false)
  const request = useActionRequest<FollowUpBody>()

  async function submit(retry = false) {
    if (busy || request.busy()) return
    if (!retry && note.trim().length < 3) {
      setMessage('Enter a note of at least three characters.')
      return
    }
    const body: FollowUpBody = {
      outcome,
      note: note.trim(),
      idempotencyKey: '',
    }
    const fingerprint = fingerprintOf({
      operation: 'financial-follow-up',
      engagementId,
      outcome: body.outcome,
      note: body.note,
    })
    const started = retry ? request.retrySame() : request.begin(fingerprint, body)
    if (!started) return
    setBusy(true)
    setMessage(null)
    setCanRetry(false)
    try {
      const result = await onRecord({ ...started.body, idempotencyKey: started.key })
      if (result.ok) {
        request.settle('release')
        setNote('')
        setMessage(null)
        return
      }
      if (result.kind === 'uncertain') {
        request.settle('uncertain')
        setMessage(ENGAGEMENT_UNCERTAIN_MESSAGE)
        setCanRetry(true)
        return
      }
      request.settle('release')
      setMessage(engagementActionFailureMessage(result))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void submit(false)
      }}
    >
      <h2>Financial follow-up</h2>
      <p className="section-note">
        This records a staff note. It does not change the payment or confirm a provider refund.
        Simulated payments are not real funds.
      </p>
      {message ? <p role="alert">{message}</p> : null}
      {canRetry ? (
        <button type="button" disabled={busy} aria-busy={busy} onClick={() => void submit(true)}>
          Retry the same request
        </button>
      ) : null}
      <label>
        Outcome
        <select
          value={outcome}
          onChange={(event) => {
            setOutcome(event.target.value as FollowUpBody['outcome'])
            setCanRetry(false)
          }}
          disabled={busy}
        >
          <option value="no_real_funds">No real funds</option>
          <option value="simulated_exercise">Simulated exercise</option>
          <option value="recorded_outside_provider">Recorded outside the payment provider</option>
        </select>
      </label>
      <label>
        Note
        <textarea
          value={note}
          onChange={(event) => {
            setNote(event.target.value)
            setCanRetry(false)
          }}
          disabled={busy}
        />
      </label>
      <button type="submit" disabled={busy} aria-busy={busy}>
        {busy ? <ButtonSpinner /> : null}
        Record follow-up
      </button>
    </form>
  )
}

function PaymentAttempts({ payments, onViewInvoice, onRetryInvoice }: { payments: StaffEngagementDetail['payments']; onViewInvoice: (id: string) => Promise<{ url: string; originalFileName: string } | null>; onRetryInvoice: (id: string) => Promise<InvoiceRetryResult> }) {
  const [notice, setNotice] = useState<string | null>(null)
  const [retryingId, setRetryingId] = useState<string | null>(null)
  const [readyIds, setReadyIds] = useState<Record<string, { status: string; hasDocument: boolean; issuedAt: string | null }>>({})
  if (payments.length === 0) return <p>No payment attempts</p>

  async function retry(id: string) {
    if (retryingId) return
    setNotice(null)
    setRetryingId(id)
    try {
      const result = await onRetryInvoice(id)
      if (!result.ok) {
        setNotice(result.message)
        return
      }
      setReadyIds((current) => ({
        ...current,
        [id]: {
          status: result.invoice.status,
          hasDocument: result.invoice.hasDocument,
          issuedAt: result.invoice.issuedAt,
        },
      }))
      setNotice(result.invoice.hasDocument ? 'Invoice ready.' : 'The invoice is still not ready.')
    } finally {
      setRetryingId(null)
    }
  }

  return (
    <div className="demo-list">
      {payments.map((payment) => {
        const invoice = payment.invoice
          ? { ...payment.invoice, ...readyIds[payment.invoice.id] }
          : null
        const retryable = invoice?.retryable && !invoice.hasDocument
        return (
        <article key={payment.id} className="demo-panel">
          <p>Payment {payment.amount} {payment.currency} · {labelWord(payment.status)}</p>
          {payment.simulated ? <p>Simulated — no real payment</p> : null}
          {typeof payment.referencedByProvider === 'boolean' ? (
            <p>{payment.referencedByProvider ? 'Provider reference recorded' : 'No provider reference'}</p>
          ) : null}
          {invoice ? (
            <>
              <p>Invoice {invoice.invoiceNumber}</p>
              <p>{invoice.issuedAt ? `Issued ${new Date(invoice.issuedAt).toLocaleDateString()}` : 'Issue date not recorded'}</p>
              <p>{invoice.amount} {invoice.currency} · {labelWord(invoice.status)}</p>
              {invoice.simulated ? <p>Simulated — no real payment</p> : null}
              {invoice.hasDocument ? (
                <p>
                  <button type="button" onClick={() => void openInvoice(invoice.id, onViewInvoice, setNotice, false)}>View invoice</button>
                  {' '}
                  <button type="button" onClick={() => void openInvoice(invoice.id, onViewInvoice, setNotice, true)}>Download</button>
                </p>
              ) : retryable ? (
                <p>
                  <button type="button" disabled={retryingId !== null} onClick={() => void retry(invoice.id)}>
                    {retryingId === invoice.id ? 'Retrying…' : 'Retry invoice'}
                  </button>
                </p>
              ) : invoice.retryUnavailableReason ? <p>{invoice.retryUnavailableReason}</p> : null}
            </>
          ) : <p>No invoice issued</p>}
        </article>
        )
      })}
      {notice ? <p role="alert">{notice}</p> : null}
    </div>
  )
}

async function openInvoice(
  id: string,
  onViewInvoice: (id: string) => Promise<{ url: string; originalFileName: string } | null>,
  setNotice: (value: string | null) => void,
  download: boolean,
) {
  setNotice(null)
  const file = await onViewInvoice(id)
  if (!file) {
    setNotice('The invoice file is not available.')
    return
  }
  const link = document.createElement('a')
  link.href = file.url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  if (download) link.download = file.originalFileName
  link.click()
}

function Party({ party, onOpen }: { party: StaffParty | null; onOpen: (id: string) => void }) {
  if (!party) return <>Unavailable</>
  return <button type="button" onClick={() => onOpen(party.id)}>{party.displayName}{party.deleted ? ' (deleted)' : ''}</button>
}

function Payment({ item }: { item: StaffEngagementListItem['payment'] }) {
  if (!item) return <p>No payment is recorded.</p>
  return <p>{item.simulated ? 'Simulated' : 'Payment'} {item.amount} {item.currency} · {item.status}</p>
}

function labelTab(tab: MarketplaceTab): string {
  if (tab === 'jobs') return 'jobs'
  if (tab === 'services') return 'services'
  if (tab === 'applications') return 'applications'
  return 'engagements'
}

function labelWord(value: string): string {
  const text = value.replaceAll('_', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
