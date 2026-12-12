import { useState, type FormEvent } from 'react'
import type {
  DisputeCaseDetail,
  DisputeCaseListItem,
  DisputeCaseOutcome,
  DisputeCaseQuery,
  DisputeCaseStatus,
  DisputeResolutionAction,
  DisputeResolutionOption,
} from './adminTypes'
import { fingerprintOf, useActionRequest } from './actionRequest'
import { assigneeAssignmentExplanation, assigneeMembershipSuffix } from './assigneeStatus'
import { ButtonSpinner, LoadingIndicator } from './LoadingIndicator'
import { initiationFrom, type StaffClosureInitiation } from './staffClosureCopy'

const STATUSES: DisputeCaseStatus[] = ['open', 'in_review', 'closed']
const ASSIGNMENTS = ['unassigned', 'mine', 'others'] as const
const ENGAGEMENT = ['disputed', 'not_disputed'] as const
const OUTCOMES: DisputeCaseOutcome[] = ['parties_resolved', 'no_staff_action', 'payment_follow_up', 'invalid_or_duplicate', 'other']
const RESOLUTION_ACTIONS: DisputeResolutionAction[] = ['return_to_client_review', 'further_work', 'follow_up']

const STATUS_LABEL: Record<string, string> = { open: 'Open', in_review: 'In review', closed: 'Closed' }
const ASSIGNMENT_LABEL: Record<string, string> = { unassigned: 'Unassigned', mine: 'Assigned to me', others: 'Assigned to another operator' }
const ENGAGEMENT_LABEL: Record<string, string> = { disputed: 'Currently disputed', not_disputed: 'Not currently disputed' }
const OUTCOME_LABEL: Record<string, string> = {
  parties_resolved: 'Parties resolved it',
  no_staff_action: 'No staff action needed',
  payment_follow_up: 'Payment follow-up',
  invalid_or_duplicate: 'Invalid or duplicate',
  other: 'Other',
  returned_for_client_review: 'Returned to client review',
  further_work_agreed: 'Further work agreed',
  closed_by_mawahib: 'Closed by Mawahib',
}
const RESOLUTION_COPY: Record<DisputeResolutionAction, { title: string; button: string; confirm: string }> = {
  return_to_client_review: {
    title: 'Return to client review',
    button: 'Return to client review',
    confirm: 'I understand this returns the engagement to Delivered for the client to review. It does not accept the work, collect payment, release funds, or create an invoice.',
  },
  further_work: {
    title: 'Further work agreed',
    button: 'Record further work',
    confirm: 'I understand this returns the engagement to In progress so the provider can continue and deliver again. Payments, invoices, and earlier deliveries stay as they are. This records an agreement I have already established.',
  },
  follow_up: {
    title: 'Follow-up still required',
    button: 'Record follow-up',
    confirm: 'I understand this keeps the engagement Disputed and does not close the case. It is not a completed resolution.',
  },
}

export function DisputeCaseList({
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
  query: DisputeCaseQuery
  items: DisputeCaseListItem[]
  nextCursor: string | null
  total: number | null
  matchCount: number | null
  phase: 'loading' | 'ready' | 'unavailable' | 'denied' | 'expired'
  onChange: (next: DisputeCaseQuery) => void
  onOpen: (id: string) => void
  onOpenUser: (id: string) => void
}) {
  const [draft, setDraft] = useState(query.q)
  function toggle<T extends string>(group: 'statuses' | 'assignment' | 'engagementState', id: T) {
    const current = query[group] as T[]
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    onChange({ ...query, [group]: next, cursor: null })
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    onChange({ ...query, q: draft.trim(), cursor: null })
  }
  return (
    <div className="demo-list">
      <form className="market-search" onSubmit={submit}>
        <label>
          Search
          <input value={draft} onChange={(event) => setDraft(event.target.value)} />
        </label>
        <button type="submit">Search</button>
      </form>
      <div className="report-filter-bar">
        <FilterChoices label="Handling status" options={STATUSES} selected={query.statuses} labels={STATUS_LABEL} onToggle={(id) => toggle('statuses', id)} />
        <FilterChoices label="Assignment" options={[...ASSIGNMENTS]} selected={query.assignment} labels={ASSIGNMENT_LABEL} onToggle={(id) => toggle('assignment', id)} />
        <FilterChoices label="Engagement" options={[...ENGAGEMENT]} selected={query.engagementState} labels={ENGAGEMENT_LABEL} onToggle={(id) => toggle('engagementState', id)} />
        <button type="button" className="report-clear" onClick={() => onChange({ ...query, statuses: [], assignment: [], engagementState: [], cursor: null })}>Clear filters</button>
      </div>
      <div className="report-chips">
        {[...query.statuses, ...query.assignment, ...query.engagementState].map((token) => (
          <button key={token} type="button" className="report-chip" onClick={() => {
            if (query.statuses.includes(token as DisputeCaseStatus)) toggle('statuses', token as DisputeCaseStatus)
            else if ((ASSIGNMENTS as readonly string[]).includes(token)) toggle('assignment', token as typeof ASSIGNMENTS[number])
            else toggle('engagementState', token as typeof ENGAGEMENT[number])
          }}>{STATUS_LABEL[token] ?? ASSIGNMENT_LABEL[token] ?? ENGAGEMENT_LABEL[token]} <span aria-hidden="true">×</span></button>
        ))}
      </div>
      <p>{phase === 'loading' ? <span className="metric-skeleton" aria-hidden="true" /> : matchCount === null || total === null ? 'Matching cases unavailable' : `${matchCount} of ${total}`}</p>
      <div aria-busy={phase === 'loading'}>
        {phase === 'loading' ? <LoadingIndicator compact label="Loading dispute cases" /> : null}
        {phase === 'unavailable' ? <p role="alert">Dispute cases are temporarily unavailable. The filters are unchanged.</p> : null}
        {phase === 'denied' ? <p role="alert">Staff access is not active for this account.</p> : null}
        {phase === 'expired' ? <p role="alert">Your session has expired. Sign in again.</p> : null}
        {phase === 'ready' && items.length === 0 ? <p>No dispute cases match these filters.</p> : null}
        {phase === 'ready' ? items.map((item) => (
          <article key={item.id} className="demo-row">
            <div>
              <p><strong>{item.engagement.title}</strong> <span className="status-badge">{STATUS_LABEL[item.status]}</span></p>
              <p>Client: {person(item.client, onOpenUser)} · Provider: {person(item.provider, onOpenUser)}</p>
              <p>{item.assignee ? `${item.assignee.isSelf ? 'Assigned to me' : `Assigned to ${item.assignee.label}`}${assigneeMembershipSuffix(item.assignee.membershipStatus)}` : 'Unassigned'}</p>
              <p>{item.reason ?? 'No dispute reason is recorded.'}</p>
              <p>Opened {new Date(item.openedAt).toLocaleString()}{item.engagementStillDisputed ? ' · Engagement is still disputed' : ''}</p>
            </div>
            <button type="button" className="text-action" onClick={() => onOpen(item.id)}>View case</button>
          </article>
        )) : null}
        {phase === 'ready' && nextCursor ? <button type="button" onClick={() => onChange({ ...query, cursor: nextCursor })}>Next</button> : null}
      </div>
    </div>
  )
}

export function DisputeCaseDetailView({
  record,
  phase,
  notice,
  onOpenUser,
  onViewInvoice,
  onStartReview,
  onClose,
  onCloseWork,
  onReopen,
  onAssign,
  onUnassign,
  onNote,
  onResolve,
  onRefresh,
  assignees,
}: {
  record: DisputeCaseDetail | null
  phase: 'loading' | 'ready' | 'unavailable' | 'denied' | 'expired' | 'missing' | 'conflict'
  notice: string | null
  onOpenUser: (id: string) => void
  onViewInvoice: (id: string) => Promise<{ url: string; originalFileName: string } | null>
  onStartReview: (note: string, key: string, expectedRevision: number) => Promise<ActionResult>
  onClose: (outcome: DisputeCaseOutcome, note: string, key: string, expectedRevision: number) => Promise<ActionResult>
  onCloseWork: (reason: string, key: string, initiation: StaffClosureInitiation, financialFollowUpRequired: boolean, expectedRevision: number) => Promise<ActionResult>
  onReopen: (note: string, key: string, expectedRevision: number) => Promise<ActionResult>
  onAssign: (staffMemberId: string, note: string, key: string, expectedRevision: number) => Promise<ActionResult>
  onUnassign: (note: string, key: string, expectedRevision: number) => Promise<ActionResult>
  onNote: (body: string, key: string) => Promise<ActionResult>
  onResolve: (action: DisputeResolutionAction, note: string, key: string, expectedRevision: number) => Promise<ActionResult>
  onRefresh: () => Promise<void>
  assignees: Array<{ staffMemberId: string; label: string; isSelf: boolean; conflicted: boolean }>
}) {
  if (phase === 'loading') return <LoadingIndicator compact label="Loading dispute case" />
  if (phase === 'unavailable') return <p role="alert">This dispute case is temporarily unavailable.</p>
  if (phase === 'denied') return <p role="alert">Staff access is not active for this account.</p>
  if (phase === 'expired') return <p role="alert">Your session has expired. Sign in again.</p>
  if (phase === 'missing' || !record) return <p role="alert">That dispute case is not available.</p>
  const assignee = record.assignment.assignee
  return (
    <div className="demo-list">
      {notice ? <p role="alert">{notice}</p> : null}
      <section className="demo-panel">
        <h2>Case summary</h2>
        <p>Handling status: {STATUS_LABEL[record.case.status]}</p>
        <p>Engagement status: {engagementWorkStatus(record.engagement.status, record.engagement.closedByMawahib)}</p>
        {record.case.status === 'closed' && record.case.engagementStillDisputed ? <p>Case closed. The engagement is still disputed.</p> : null}
        {record.case.closedOutcome ? <p>Outcome: {OUTCOME_LABEL[record.case.closedOutcome]}</p> : null}
        {record.case.closedNote ? <p>{record.case.closedNote}</p> : null}
        {record.businessDisputeEnded ? <p>{businessEndSentence(record.businessDisputeEnded)}</p> : null}
      </section>
      <section className="demo-panel">
        <h2>Participants</h2>
        <p>Client: {person(record.client, onOpenUser)}</p>
        <p>Provider: {person(record.provider, onOpenUser)}</p>
      </section>
      <section className="demo-panel">
        <h2>Engagement</h2>
        <p>{record.engagement.title}</p>
        <p>Current business status: {engagementWorkStatus(record.engagement.status, record.engagement.closedByMawahib)}{record.engagement.deleted ? ' · Deleted' : ''}</p>
        {record.related.job ? <p>Job: {record.related.job.title} · {label(record.related.job.status)}</p> : null}
        {record.related.service ? <p>Service: {record.related.service.title} · {label(record.related.service.status)}</p> : null}
        {record.related.application ? <p>Application: {label(record.related.application.status)}</p> : null}
      </section>
      <section className="demo-panel">
        <h2>Dispute reason</h2>
        <p>{record.dispute.reason ?? 'No dispute reason is recorded.'}</p>
        <h3>Engagement status history</h3>
        {record.engagementHistory.map((event) => (
          <p key={event.id}>{engagementHistoryText(event)} · {event.by} · {new Date(event.at).toLocaleString()}</p>
        ))}
      </section>
      <section className="demo-panel">
        <h2>Payments and invoices</h2>
        {record.payments.length === 0 ? <p>No payment is recorded.</p> : record.payments.map((payment) => (
          <article key={payment.id}>
            <p>Payment {payment.amount} {payment.currency} · {label(payment.status)}</p>
            {payment.simulated ? <p>Simulated — no real payment</p> : null}
            {payment.invoice ? (
              <>
                <p>Invoice {payment.invoice.invoiceNumber} · {payment.invoice.total} {payment.invoice.currency} · {label(payment.invoice.status)}</p>
                {payment.invoice.simulated ? <p>Simulated — no real payment</p> : null}
                {payment.invoice.documentAvailable ? <button type="button" onClick={() => void openInvoice(payment.invoice!.id, onViewInvoice)}>View invoice</button> : null}
              </>
            ) : <p>No invoice issued</p>}
          </article>
        ))}
      </section>
      <section className="demo-panel case-form">
        <h2>Assignment</h2>
        <p>{assignee ? `${assignee.label}${assigneeMembershipSuffix(assignee.membershipStatus)}${assignee.isSelf ? ' · Assigned to me' : ''}` : 'Unassigned'}</p>
        {record.viewer.canAct && !record.viewer.allowedActions.some((action) => action === 'start_review' || action === 'note' || action === 'close' || action === 'reopen') ? (
          <p>{record.assignment.assignee
            ? assigneeAssignmentExplanation(
                record.assignment.assignee.label,
                record.assignment.assignee.membershipStatus,
                record.viewer.allowedActions.includes('assign') || record.viewer.allowedActions.includes('unassign'),
              )
            : 'Assign this case to a reviewer before handling it.'}</p>
        ) : null}
        {record.viewer.canAct ? <AssignmentForm record={record} assignees={assignees} onAssign={onAssign} onUnassign={onUnassign} onRefresh={onRefresh} /> : null}
      </section>
      <section className="demo-panel case-form">
        <h2>Review</h2>
        <p>Handling status: {STATUS_LABEL[record.case.status]}</p>
        {record.viewer.allowedActions.includes('start_review') ? <ReviewForm caseId={record.case.id} revision={record.case.revision} onStartReview={onStartReview} onRefresh={onRefresh} /> : null}
        {record.viewer.allowedActions.includes('reopen') ? <ReopenForm caseId={record.case.id} revision={record.case.revision} onReopen={onReopen} onRefresh={onRefresh} /> : null}
      </section>
      <section className="demo-panel case-form">
        <h2>Internal notes</h2>
        {record.notes.length === 0 ? <p>No internal notes yet.</p> : record.notes.map((note) => (
          <p key={note.id}>{note.kind === 'follow_up' ? 'Follow-up · ' : ''}{note.author.label} · {new Date(note.createdAt).toLocaleString()} · {note.body}</p>
        ))}
        {record.viewer.allowedActions.includes('note') ? <NoteForm caseId={record.case.id} onNote={onNote} onRefresh={onRefresh} /> : null}
      </section>
      {handlesCase(record) ? (
        <section className="demo-panel case-form">
          <h2>Business resolution</h2>
          <p className="section-note">These choices change the engagement only through a validated transition. Payments and invoices stay as they are.</p>
          <p>Current engagement status: {engagementWorkStatus(record.engagement.status, record.engagement.closedByMawahib)}</p>
          {record.engagement.closedByMawahib ? <p className="section-note">This work remains Closed by Mawahib. Reopening the case does not restart it.</p> : null}
          {RESOLUTION_ACTIONS.map((action) => {
            const choice = resolutionChoice(record, action)
            return choice.available
              ? <ResolutionForm key={action} caseId={record.case.id} action={action} revision={record.case.revision} onResolve={onResolve} onRefresh={onRefresh} />
              : choice.reason ? <p key={action}>{RESOLUTION_COPY[action].title}: {choice.reason}</p> : null
          })}
        </section>
      ) : null}
      {record.viewer.canAct && record.viewer.allowedActions.includes('close_work') ? (
        <section className="demo-panel case-form">
          <h2>Close work</h2>
          <p className="section-note">This closes the work as Closed by Mawahib. It is not client acceptance, a refund, or a payout. Payments and invoices stay unchanged. Closing the case alone does not do this.</p>
          <CloseWorkForm caseId={record.case.id} title={record.engagement.title} revision={record.case.revision} onCloseWork={onCloseWork} onRefresh={onRefresh} />
        </section>
      ) : null}
      {record.viewer.canAct && record.viewer.allowedActions.includes('close') ? (
        <section className="demo-panel case-form">
          <h2>Administrative closure</h2>
          <p className="section-note">Closing this case does not change the engagement status, restore an earlier status, or change any payment.</p>
          <CloseForm caseId={record.case.id} revision={record.case.revision} onClose={onClose} onRefresh={onRefresh} />
        </section>
      ) : null}
      <section className="demo-panel">
        <h2>History</h2>
        {record.history.length === 0 ? <p>No staff actions yet.</p> : record.history.map((event) => (
          <p key={event.id}>{actionLabel(event.action)} · {event.actor.label} · {new Date(event.createdAt).toLocaleString()} · {label(event.previousStatus)} → {label(event.resultingStatus)}{event.engagementStatusAtAction ? ` · Engagement ${label(event.engagementStatusAtAction)} → ${label(event.engagementResultingStatus ?? event.engagementStatusAtAction)}` : ''} · {event.reason}</p>
        ))}
      </section>
      {record.viewer.canAct ? null : <p>You are linked to a participant in this engagement.</p>}
    </div>
  )
}

type ActionResult = 'ok' | 'uncertain' | 'conflict' | 'expired' | 'denied' | 'unavailable' | 'rejected'

const UNCERTAIN_MESSAGE = 'The result is uncertain. Try the action again when you are ready.'

function finishStaffAction(
  result: ActionResult,
  request: { settle: (outcome: 'uncertain' | 'release') => void; release: () => void },
  setConflict: (value: boolean) => void,
  setMessage: (value: string | null) => void,
  setCanRetry: (value: boolean) => void,
  rejected: string,
  onSuccess: () => void,
) {
  if (result === 'conflict') {
    request.settle('release')
    setConflict(true)
    setCanRetry(false)
    setMessage('This case changed. Refresh the case before trying again.')
    return
  }
  setConflict(false)
  if (result === 'uncertain') {
    request.settle('uncertain')
    setCanRetry(true)
    setMessage(UNCERTAIN_MESSAGE)
    return
  }
  request.settle('release')
  setCanRetry(false)
  if (result === 'ok') {
    onSuccess()
    return
  }
  if (result === 'expired') {
    setMessage('Your session has expired. Sign in again.')
    return
  }
  if (result === 'denied') {
    setMessage('Staff access is not active for this account.')
    return
  }
  if (result === 'unavailable') {
    setMessage('The staff service is temporarily unavailable. Nothing was saved. Try again.')
    return
  }
  setMessage(rejected)
}

function ActionFeedback({
  message,
  conflict,
  canRetry,
  busy,
  onRetry,
  onRefresh,
}: {
  message: string | null
  conflict: boolean
  canRetry?: boolean
  busy?: boolean
  onRetry?: () => void
  onRefresh: () => Promise<void>
}) {
  if (!message && !conflict && !canRetry) return null
  return (
    <>
      {message ? <p role="alert">{message}</p> : null}
      {canRetry && onRetry ? (
        <button type="button" disabled={busy} aria-busy={busy} onClick={onRetry}>Retry the same request</button>
      ) : null}
      {conflict ? <button type="button" className="secondary" onClick={() => void onRefresh()}>Refresh case</button> : null}
    </>
  )
}

function AssignmentForm({ record, assignees, onAssign, onUnassign, onRefresh }: {
  record: DisputeCaseDetail
  assignees: Array<{ staffMemberId: string; label: string; isSelf: boolean; conflicted: boolean }>
  onAssign: (staffMemberId: string, note: string, key: string, expectedRevision: number) => Promise<ActionResult>
  onUnassign: (note: string, key: string, expectedRevision: number) => Promise<ActionResult>
  onRefresh: () => Promise<void>
}) {
  type Body =
    | { kind: 'assign'; staffMemberId: string; note: string; expectedRevision: number }
    | { kind: 'unassign'; note: string; expectedRevision: number }
  const [choice, setChoice] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const [canRetry, setCanRetry] = useState(false)
  const request = useActionRequest<Body>()
  const me = assignees.find((item) => item.isSelf && !item.conflicted)

  async function submit(body: Body, retry = false) {
    if (busy || request.busy()) return
    if (!retry && !body.note.trim()) {
      setMessage('A reason is required for this assignment.')
      setConflict(false)
      return
    }
    const fingerprint = fingerprintOf({
      operation: body.kind === 'assign' ? 'assign' : 'unassign',
      caseId: record.case.id,
      staffMemberId: body.kind === 'assign' ? body.staffMemberId : null,
      note: body.note.trim(),
      expectedRevision: body.expectedRevision,
    })
    const started = retry ? request.retrySame() : request.begin(fingerprint, {
      ...body,
      note: body.note.trim(),
    })
    if (!started) return
    setBusy(true)
    setMessage(null)
    setCanRetry(false)
    try {
      const result = started.body.kind === 'assign'
        ? await onAssign(started.body.staffMemberId, started.body.note, started.key, started.body.expectedRevision)
        : await onUnassign(started.body.note, started.key, started.body.expectedRevision)
      finishStaffAction(result, request, setConflict, setMessage, setCanRetry, 'That assignment was not saved.', () => {
        setReason('')
        setMessage(null)
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ActionFeedback
        message={message}
        conflict={conflict}
        canRetry={canRetry}
        busy={busy}
        onRetry={() => void submit({ kind: 'unassign', note: reason, expectedRevision: record.case.revision }, true)}
        onRefresh={async () => { setConflict(false); setMessage(null); setCanRetry(false); request.release(); await onRefresh() }}
      />
      <label>Operator
        <select value={choice} disabled={busy} onChange={(event) => { setChoice(event.target.value); setCanRetry(false) }}>
          <option value="">Choose an operator</option>
          {assignees.filter((item) => !item.conflicted).map((item) => (
            <option key={item.staffMemberId} value={item.staffMemberId}>{item.label}{item.isSelf ? ' (you)' : ''}</option>
          ))}
        </select>
      </label>
      <label>Reason for this assignment
        <textarea value={reason} disabled={busy} onChange={(event) => { setReason(event.target.value); setCanRetry(false) }} />
      </label>
      <div className="actions">
        {me ? (
          <button
            type="button"
            className="secondary"
            disabled={busy}
            aria-busy={busy}
            onClick={() => void submit({ kind: 'assign', staffMemberId: me.staffMemberId, note: reason, expectedRevision: record.case.revision })}
          >
            {busy ? <ButtonSpinner /> : null}
            Assign to me
          </button>
        ) : null}
        <button
          type="button"
          disabled={!choice || busy}
          aria-busy={busy}
          onClick={() => void submit({ kind: 'assign', staffMemberId: choice, note: reason, expectedRevision: record.case.revision })}
        >
          {busy ? <ButtonSpinner /> : null}
          {record.assignment.assignee ? 'Reassign' : 'Assign'}
        </button>
        {record.viewer.allowedActions.includes('unassign') ? (
          <button
            type="button"
            className="secondary"
            disabled={busy}
            aria-busy={busy}
            onClick={() => void submit({ kind: 'unassign', note: reason, expectedRevision: record.case.revision })}
          >
            {busy ? <ButtonSpinner /> : null}
            Unassign
          </button>
        ) : null}
      </div>
    </>
  )
}

function ReviewForm({ caseId, revision, onStartReview, onRefresh }: {
  caseId: string
  revision: number
  onStartReview: (note: string, key: string, expectedRevision: number) => Promise<ActionResult>
  onRefresh: () => Promise<void>
}) {
  type Body = { note: string; expectedRevision: number }
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const [canRetry, setCanRetry] = useState(false)
  const request = useActionRequest<Body>()

  async function submit(retry = false) {
    if (busy || request.busy()) return
    if (!retry && !note.trim()) {
      setMessage('A note is required to start review.')
      setConflict(false)
      return
    }
    const body = { note: note.trim(), expectedRevision: revision }
    const fingerprint = fingerprintOf({ operation: 'start_review', caseId, note: body.note, expectedRevision: body.expectedRevision })
    const started = retry ? request.retrySame() : request.begin(fingerprint, body)
    if (!started) return
    setBusy(true)
    setMessage(null)
    setCanRetry(false)
    try {
      const result = await onStartReview(started.body.note, started.key, started.body.expectedRevision)
      finishStaffAction(result, request, setConflict, setMessage, setCanRetry, 'Review was not started.', () => {
        setNote('')
        setMessage(null)
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <p className="section-note">A review note is required. Assignment does not happen when this action is used.</p>
      <ActionFeedback
        message={message}
        conflict={conflict}
        canRetry={canRetry}
        busy={busy}
        onRetry={() => void submit(true)}
        onRefresh={async () => { setConflict(false); setMessage(null); setCanRetry(false); request.release(); await onRefresh() }}
      />
      <label>Review note
        <textarea value={note} disabled={busy} onChange={(event) => { setNote(event.target.value); setCanRetry(false) }} />
      </label>
      <div className="actions">
        <button type="button" disabled={busy} aria-busy={busy} onClick={() => void submit(false)}>
          {busy ? <ButtonSpinner /> : null}
          Start review
        </button>
      </div>
    </>
  )
}

function NoteForm({ caseId, onNote, onRefresh }: {
  caseId: string
  onNote: (body: string, key: string) => Promise<ActionResult>
  onRefresh: () => Promise<void>
}) {
  type Body = { body: string }
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const [canRetry, setCanRetry] = useState(false)
  const request = useActionRequest<Body>()

  async function submit(retry = false) {
    if (busy || request.busy()) return
    if (!retry && !body.trim()) {
      setMessage('Write the note before adding it.')
      setConflict(false)
      return
    }
    const payload = { body: body.trim() }
    const fingerprint = fingerprintOf({ operation: 'note', caseId, body: payload.body })
    const started = retry ? request.retrySame() : request.begin(fingerprint, payload)
    if (!started) return
    setBusy(true)
    setMessage(null)
    setCanRetry(false)
    try {
      const result = await onNote(started.body.body, started.key)
      finishStaffAction(result, request, setConflict, setMessage, setCanRetry, 'The note was not saved.', () => {
        setBody('')
        setMessage(null)
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ActionFeedback
        message={message}
        conflict={conflict}
        canRetry={canRetry}
        busy={busy}
        onRetry={() => void submit(true)}
        onRefresh={async () => { setConflict(false); setMessage(null); setCanRetry(false); request.release(); await onRefresh() }}
      />
      <label>Internal note
        <textarea value={body} disabled={busy} onChange={(event) => { setBody(event.target.value); setCanRetry(false) }} />
      </label>
      <div className="actions">
        <button type="button" disabled={busy} aria-busy={busy} onClick={() => void submit(false)}>
          {busy ? <ButtonSpinner /> : null}
          Add note
        </button>
      </div>
    </>
  )
}

function CloseWorkForm({ caseId, title, revision, onCloseWork, onRefresh }: {
  caseId: string
  title: string
  revision: number
  onCloseWork: (reason: string, key: string, initiation: StaffClosureInitiation, financialFollowUpRequired: boolean, expectedRevision: number) => Promise<ActionResult>
  onRefresh: () => Promise<void>
}) {
  type Body = {
    reason: string
    initiation: StaffClosureInitiation
    financialFollowUpRequired: boolean
    expectedRevision: number
  }
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [category, setCategory] = useState<StaffClosureInitiation['category']>('staff_observation')
  const [reference, setReference] = useState('')
  const [followUpRequired, setFollowUpRequired] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const [canRetry, setCanRetry] = useState(false)
  const request = useActionRequest<Body>()

  async function submit(retry = false) {
    if (busy || request.busy()) return
    const initiation = initiationFrom(category, reference)
    if (!retry) {
      if (reason.trim().length < 3) {
        setMessage('A staff reason is required.')
        setConflict(false)
        return
      }
      if (!initiation) {
        setMessage(category === 'report' ? 'Enter the existing report id.' : 'Enter a short support reference. Do not paste an email.')
        setConflict(false)
        return
      }
      if (!confirmed) {
        setMessage(`Confirm that “${title}” will be Closed by Mawahib. This ends the work and does not issue a refund or payout.`)
        setConflict(false)
        return
      }
    }
    if (!initiation && !retry) return
    const body: Body = {
      reason: reason.trim(),
      initiation: initiation!,
      financialFollowUpRequired: followUpRequired,
      expectedRevision: revision,
    }
    const fingerprint = fingerprintOf({
      operation: 'close-work',
      caseId,
      reason: body.reason,
      initiation: body.initiation,
      financialFollowUpRequired: body.financialFollowUpRequired,
      expectedRevision: body.expectedRevision,
      confirmedTitle: title,
    })
    const started = retry ? request.retrySame() : request.begin(fingerprint, body)
    if (!started) return
    setBusy(true)
    setMessage(null)
    setCanRetry(false)
    try {
      const result = await onCloseWork(
        started.body.reason,
        started.key,
        started.body.initiation,
        started.body.financialFollowUpRequired,
        started.body.expectedRevision,
      )
      finishStaffAction(result, request, setConflict, setMessage, setCanRetry, 'The work was not closed.', () => {
        setReason('')
        setConfirmed(false)
        setReference('')
        setFollowUpRequired(false)
        setMessage(null)
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ActionFeedback
        message={message}
        conflict={conflict}
        canRetry={canRetry}
        busy={busy}
        onRetry={() => void submit(true)}
        onRefresh={async () => { setConflict(false); setMessage(null); setCanRetry(false); request.release(); await onRefresh() }}
      />
      <label>Staff reason
        <textarea value={reason} disabled={busy} onChange={(event) => { setReason(event.target.value); setCanRetry(false) }} />
      </label>
      <label>How this started
        <select
          value={category}
          disabled={busy}
          onChange={(event) => {
            setCategory(event.target.value as StaffClosureInitiation['category'])
            setCanRetry(false)
          }}
        >
          <option value="staff_observation">Staff observation</option>
          <option value="report">Existing report</option>
          <option value="support_request">Support request</option>
        </select>
      </label>
      {category === 'staff_observation' ? null : (
        <label>{category === 'report' ? 'Report id' : 'Support reference'}
          <input value={reference} disabled={busy} onChange={(event) => { setReference(event.target.value); setCanRetry(false) }} />
        </label>
      )}
      <label className="confirm-line">
        <input type="checkbox" checked={followUpRequired} disabled={busy} onChange={(event) => { setFollowUpRequired(event.target.checked); setCanRetry(false) }} />
        Financial follow-up is required. Closing the work does not complete it, and this does not change the payment.
      </label>
      <p className="section-note">Simulated payments are not real funds. Recording follow-up later does not confirm a provider refund.</p>
      <label className="confirm-line">
        <input type="checkbox" checked={confirmed} disabled={busy} onChange={(event) => { setConfirmed(event.target.checked); setCanRetry(false) }} />
        Close “{title}” as Closed by Mawahib. This ends the work. It is not acceptance, a refund, or a payout.
      </label>
      <div className="actions">
        <button type="button" disabled={busy} aria-busy={busy} onClick={() => void submit(false)}>
          {busy ? <ButtonSpinner /> : null}
          Close work
        </button>
      </div>
    </>
  )
}

function CloseForm({ caseId, revision, onClose, onRefresh }: {
  caseId: string
  revision: number
  onClose: (outcome: DisputeCaseOutcome, note: string, key: string, expectedRevision: number) => Promise<ActionResult>
  onRefresh: () => Promise<void>
}) {
  type Body = { outcome: DisputeCaseOutcome; note: string; expectedRevision: number }
  const [outcome, setOutcome] = useState<DisputeCaseOutcome>('no_staff_action')
  const [note, setNote] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const [canRetry, setCanRetry] = useState(false)
  const request = useActionRequest<Body>()

  async function submit(retry = false) {
    if (busy || request.busy()) return
    if (!retry) {
      if (!note.trim()) {
        setMessage('A closing note is required.')
        setConflict(false)
        return
      }
      if (!confirmed) {
        setMessage('Confirm that closing the case leaves the engagement and payments unchanged.')
        setConflict(false)
        return
      }
    }
    const body = { outcome, note: note.trim(), expectedRevision: revision }
    const fingerprint = fingerprintOf({
      operation: 'close-case',
      caseId,
      outcome: body.outcome,
      note: body.note,
      expectedRevision: body.expectedRevision,
    })
    const started = retry ? request.retrySame() : request.begin(fingerprint, body)
    if (!started) return
    setBusy(true)
    setMessage(null)
    setCanRetry(false)
    try {
      const result = await onClose(started.body.outcome, started.body.note, started.key, started.body.expectedRevision)
      finishStaffAction(result, request, setConflict, setMessage, setCanRetry, 'The case was not closed.', () => {
        setNote('')
        setConfirmed(false)
        setMessage(null)
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ActionFeedback
        message={message}
        conflict={conflict}
        canRetry={canRetry}
        busy={busy}
        onRetry={() => void submit(true)}
        onRefresh={async () => { setConflict(false); setMessage(null); setCanRetry(false); request.release(); await onRefresh() }}
      />
      <label>Outcome
        <select value={outcome} disabled={busy} onChange={(event) => { setOutcome(event.target.value as DisputeCaseOutcome); setCanRetry(false) }}>
          {OUTCOMES.map((item) => <option key={item} value={item}>{OUTCOME_LABEL[item]}</option>)}
        </select>
      </label>
      <label>Closing note
        <textarea value={note} disabled={busy} onChange={(event) => { setNote(event.target.value); setCanRetry(false) }} />
      </label>
      <label className="confirm-line">
        <input type="checkbox" checked={confirmed} disabled={busy} onChange={(event) => { setConfirmed(event.target.checked); setCanRetry(false) }} />
        I understand this does not change the engagement status or any payment.
      </label>
      <div className="actions">
        <button type="button" disabled={busy} aria-busy={busy} onClick={() => void submit(false)}>
          {busy ? <ButtonSpinner /> : null}
          Close case
        </button>
      </div>
    </>
  )
}

function ReopenForm({ caseId, revision, onReopen, onRefresh }: {
  caseId: string
  revision: number
  onReopen: (note: string, key: string, expectedRevision: number) => Promise<ActionResult>
  onRefresh: () => Promise<void>
}) {
  type Body = { note: string; expectedRevision: number }
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const [canRetry, setCanRetry] = useState(false)
  const request = useActionRequest<Body>()

  async function submit(retry = false) {
    if (busy || request.busy()) return
    if (!retry && !note.trim()) {
      setMessage('A reason is required to reopen the case.')
      setConflict(false)
      return
    }
    const body = { note: note.trim(), expectedRevision: revision }
    const fingerprint = fingerprintOf({ operation: 'reopen', caseId, note: body.note, expectedRevision: body.expectedRevision })
    const started = retry ? request.retrySame() : request.begin(fingerprint, body)
    if (!started) return
    setBusy(true)
    setMessage(null)
    setCanRetry(false)
    try {
      const result = await onReopen(started.body.note, started.key, started.body.expectedRevision)
      finishStaffAction(result, request, setConflict, setMessage, setCanRetry, 'The case was not reopened.', () => {
        setNote('')
        setMessage(null)
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ActionFeedback
        message={message}
        conflict={conflict}
        canRetry={canRetry}
        busy={busy}
        onRetry={() => void submit(true)}
        onRefresh={async () => { setConflict(false); setMessage(null); setCanRetry(false); request.release(); await onRefresh() }}
      />
      <p className="section-note">Reopening this case does not restart the work. Work closed by Mawahib stays closed.</p>
      <label>Reason to reopen
        <textarea value={note} disabled={busy} onChange={(event) => { setNote(event.target.value); setCanRetry(false) }} />
      </label>
      <div className="actions">
        <button type="button" className="secondary" disabled={busy} aria-busy={busy} onClick={() => void submit(false)}>
          {busy ? <ButtonSpinner /> : null}
          Reopen case
        </button>
      </div>
    </>
  )
}

function ResolutionForm({ caseId, action, revision, onResolve, onRefresh }: {
  caseId: string
  action: DisputeResolutionAction
  revision: number
  onResolve: (action: DisputeResolutionAction, note: string, key: string, expectedRevision: number) => Promise<ActionResult>
  onRefresh: () => Promise<void>
}) {
  type Body = { action: DisputeResolutionAction; note: string; expectedRevision: number }
  const copy = RESOLUTION_COPY[action]
  const request = useActionRequest<Body>()
  const [note, setNote] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const [canRetry, setCanRetry] = useState(false)

  async function submit(retry = false) {
    if (busy || request.busy()) return
    if (!retry) {
      if (!note.trim()) {
        setMessage('An explanatory note is required.')
        setConflict(false)
        return
      }
      if (!confirmed) {
        setMessage(copy.confirm)
        setConflict(false)
        return
      }
    }
    const body = { action, note: note.trim(), expectedRevision: revision }
    const fingerprint = fingerprintOf({
      operation: action,
      caseId,
      note: body.note,
      expectedRevision: body.expectedRevision,
    })
    const started = retry ? request.retrySame() : request.begin(fingerprint, body)
    if (!started) return
    setBusy(true)
    setMessage(null)
    setCanRetry(false)
    try {
      const result = await onResolve(started.body.action, started.body.note, started.key, started.body.expectedRevision)
      finishStaffAction(result, request, setConflict, setMessage, setCanRetry, 'That resolution was not saved.', () => {
        setNote('')
        setConfirmed(false)
        setMessage(null)
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <h3>{copy.title}</h3>
      <ActionFeedback
        message={message}
        conflict={conflict}
        canRetry={canRetry}
        busy={busy}
        onRetry={() => void submit(true)}
        onRefresh={async () => { setConflict(false); setMessage(null); setCanRetry(false); request.release(); await onRefresh() }}
      />
      <label>{copy.title} note
        <textarea value={note} disabled={busy} onChange={(event) => { setNote(event.target.value); setCanRetry(false) }} />
      </label>
      <label className="confirm-line">
        <input type="checkbox" checked={confirmed} disabled={busy} onChange={(event) => { setConfirmed(event.target.checked); setCanRetry(false) }} />
        {copy.confirm}
      </label>
      <div className="actions">
        <button type="button" disabled={busy} aria-busy={busy} onClick={() => void submit(false)}>
          {busy ? <ButtonSpinner /> : null}
          {copy.button}
        </button>
      </div>
    </div>
  )
}

function handlesCase(record: DisputeCaseDetail) {
  return record.viewer.allowedActions.some((action) => action === 'start_review' || action === 'note' || action === 'close' || action === 'reopen' || action === 'return_to_client_review' || action === 'further_work' || action === 'follow_up')
}

function resolutionChoice(record: DisputeCaseDetail, action: DisputeResolutionAction): DisputeResolutionOption {
  return record.resolutions?.[action] ?? {
    available: record.viewer.allowedActions.includes(action),
    reason: null,
  }
}

function businessEndSentence(end: NonNullable<DisputeCaseDetail['businessDisputeEnded']>) {
  const when = new Date(end.at).toLocaleString()
  const status = label(end.toStatus)
  if (end.kind === 'staff_resolution' && end.toStatus === 'cancelled') {
    return `Mawahib closed this work on ${when}. This is not client acceptance. Payments and invoices were not changed.`
  }
  if (end.kind === 'staff_resolution') {
    return `${end.actorLabel ?? 'A staff operator'} moved this engagement to ${status} on ${when} and closed this case.`
  }
  if (end.kind === 'participant' && end.by) {
    return `The ${end.by} marked the engagement ${status} on ${when}. This did not change the staff case.`
  }
  return `The engagement moved to ${status} on ${when}. This did not change the staff case.`
}

function actionLabel(value: string) {
  if (value === 'returned_for_client_review') return 'Returned to client review'
  if (value === 'further_work_agreed') return 'Further work agreed'
  if (value === 'follow_up_recorded') return 'Follow-up recorded'
  if (value === 'closed') return 'Case closed'
  return label(value)
}

function FilterChoices<T extends string>({ label, options, selected, labels, onToggle }: {
  label: string
  options: T[]
  selected: T[]
  labels: Record<string, string>
  onToggle: (id: T) => void
}) {
  return (
    <fieldset>
      <legend>{label}</legend>
      {options.map((option) => (
        <label key={option}>
          <input type="checkbox" checked={selected.includes(option)} onChange={() => onToggle(option)} />
          {labels[option]}
        </label>
      ))}
    </fieldset>
  )
}

function person(party: { id: string; displayName: string; deleted: boolean } | null, onOpen: (id: string) => void) {
  if (!party) return 'Unavailable'
  return <button type="button" onClick={() => onOpen(party.id)}>{party.displayName}{party.deleted ? ' (deleted)' : ''}</button>
}

function label(value: string) {
  return value.replaceAll('_', ' ')
}

export function engagementWorkStatus(status: string, closedByMawahib?: boolean) {
  if (closedByMawahib) return 'Closed by Mawahib'
  if (status === 'cancelled') return 'Cancelled'
  return label(status)
}

export function engagementHistoryText(event: { fromStatus: string | null; toStatus: string; note: string | null }) {
  const staffClosed = event.fromStatus === 'disputed' && event.toStatus === 'cancelled'
  const to = staffClosed ? 'Closed by Mawahib' : label(event.toStatus)
  const from = event.fromStatus ? `${label(event.fromStatus)} → ` : ''
  const note = !staffClosed && event.note ? ` · ${event.note}` : ''
  return `${from}${to}${note}`
}

async function openInvoice(id: string, onViewInvoice: (id: string) => Promise<{ url: string; originalFileName: string } | null>) {
  const file = await onViewInvoice(id)
  if (!file) return
  const link = document.createElement('a')
  link.href = file.url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.click()
}
