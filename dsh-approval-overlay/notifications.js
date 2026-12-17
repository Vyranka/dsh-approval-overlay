import { basename } from 'node:path'

export const MAX_TASK_TITLE_CHARS = 120

function compact(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

function clipTitle(value) {
  const text = compact(value)
  if (text.length <= MAX_TASK_TITLE_CHARS) return text
  return `${text.slice(0, MAX_TASK_TITLE_CHARS - 1)}…`
}

function textOfUserEvent(event) {
  const data = event && event.data
  if (!data) return ''
  const content = Array.isArray(data.content)
    ? data.content
    : Array.isArray(data.message && data.message.content)
      ? data.message.content
      : []
  const parts = []
  for (const block of content) {
    if (block && block.type === 'text' && typeof block.text === 'string') parts.push(block.text)
  }
  return compact(parts.join(' '))
}

/** Fallback task brief when the title service has not produced a title yet. */
export function latestUserTaskBrief(session) {
  try {
    if (!session || typeof session.snapshotEvents !== 'function') return ''
    const events = session.snapshotEvents()
    for (let index = events.length - 1; index >= 0; index--) {
      const event = events[index]
      if (!event || event.type !== 'user/message') continue
      const source = event.data && event.data.source
      // Runtime/time reminders are stored as user messages too; they are not tasks.
      if (source && source.kind && source.kind !== 'user') continue
      return clipTitle(textOfUserEvent(event))
    }
  } catch {
    // A completion reminder must never interfere with the session log.
  }
  return ''
}

/** User-visible ordinary sessions; subagent runs belong to their root's group. */
export function isTopLevelSession(session) {
  if (!session) return false
  const header = session.header || {}
  return header.origin !== 'subagent'
}

export function shouldNotifyTaskCompletion(session, event) {
  if (!session || !event || event.type !== 'turn/end') return false
  const reason = event.data && event.data.reason
  if (!reason || reason.kind !== 'completed') return false
  return isTopLevelSession(session)
}

function completionNoticeBase(session, titleText) {
  const header = session.header || {}
  const sessionPath = typeof header.cwd === 'string' ? header.cwd.trim() : ''
  let sessionLabel = ''
  if (sessionPath) {
    try { sessionLabel = basename(sessionPath) } catch { sessionLabel = '' }
  }
  if (!sessionLabel) {
    const id = String(session.id || '').slice(0, 8)
    sessionLabel = id ? `会话 ${id}` : '会话'
  }
  let title = clipTitle(titleText)
  if (!title) title = latestUserTaskBrief(session)
  return {
    title,
    sessionLabel,
    sessionPath,
    sessionId: String(session.id || ''),
  }
}

/**
 * Build the task-completion notice for one finished top-level turn.
 * `titleText` comes from the live session-title service when available.
 */
export function completionNoticeFor(session, event, titleText) {
  if (!shouldNotifyTaskCompletion(session, event)) return null
  return {
    ...completionNoticeBase(session, titleText),
    turn: event.data && typeof event.data.turn === 'number' ? event.data.turn : 0,
  }
}

/**
 * Summarize one completed root task tree. `outcomes` contains the final stop
 * reason of each distinct descendant task; `rootReasonKind` is the root turn's
 * final turn/end reason.
 */
export function describeTaskGroup(outcomes, rootReasonKind) {
  const list = Array.isArray(outcomes) ? outcomes : []
  const completed = list.filter((outcome) => outcome === 'completed').length
  const failed = list.length - completed
  const rootCompleted = rootReasonKind === 'completed'
  if (rootCompleted && failed === 0) {
    return {
      status: 'success',
      summary: list.length > 0 ? `全部完成（${list.length} 个子任务）` : '全部完成',
    }
  }
  let summary
  if (failed > 0) {
    summary = `部分失败（${list.length} 个子任务：${completed} 完成，${failed} 失败）`
  } else if (list.length > 0) {
    summary = `部分失败（${list.length} 个子任务已完成，根任务未正常结束）`
  } else {
    summary = '部分失败（任务未正常结束）'
  }
  return { status: 'partial', summary }
}

/** Build the aggregated completion notice for a root task tree. */
export function groupCompletionNoticeFor(session, titleText, description) {
  if (!session || !isTopLevelSession(session)) return null
  const partial = Boolean(description && description.status === 'partial')
  return {
    ...completionNoticeBase(session, titleText),
    status: partial ? 'partial' : 'success',
    summary: description && typeof description.summary === 'string' ? description.summary : '',
  }
}
