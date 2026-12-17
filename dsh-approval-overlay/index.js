/**
 * DSH 权限申请与任务完成浮窗 — Host 插件。
 *
 * 工具审批在 DSH 桌面版窗口不在前台时由原生浮窗接管；DSH 在前台或辅助进程不可用时，
 * 原样交给后续的 answerer（页面内审批）。浮窗待处理期间 DSH 回到前台时，先取消浮窗
 * 再把请求交回页面。顶层会话没有子任务时立即发完成提醒；有子任务时按根代理树聚合，
 * 整组结束后只发一次完成提醒。
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import readline from 'node:readline'
import { removeDuplicatedToolArguments } from './approval-format.js'
import {
  completionNoticeFor,
  describeTaskGroup,
  groupCompletionNoticeFor,
  isTopLevelSession,
  shouldNotifyTaskCompletion,
} from './notifications.js'

const PLUGIN_DIR = dirname(fileURLToPath(import.meta.url))
const HELPER_PATH = join(PLUGIN_DIR, 'helper', 'ApprovalOverlay.exe')
// 开发调试用：插件目录的上一级存在 debug flag 时写日志。正式使用不创建该文件。
const DEBUG_FLAG = join(PLUGIN_DIR, '..', 'overlay-debug.flag')
const DEBUG_LOG = join(PLUGIN_DIR, '..', 'overlay-debug.log')
const STAGE_ROOT = join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'dsh-approval-overlay')
const FOCUS_TIMEOUT_MS = 800
const FOREGROUND_POLL_MS = 200
const GROUP_QUIET_MS = 300
const RESTART_BACKOFF_MS = 5000
const MAX_REASON_CHARS = 1600
const MAX_ARGUMENT_CHARS = 20000

function debug(...parts) {
  try {
    if (!existsSync(DEBUG_FLAG)) return
    const text = parts.map((part) => {
      if (typeof part === 'string') return part
      try { return JSON.stringify(part) } catch { return String(part) }
    }).join(' ')
    appendFileSync(DEBUG_LOG, `${new Date().toISOString()} ${text}\n`, 'utf8')
  } catch {
    // Debug output must never affect the approval flow.
  }
}

function clip(value, max) {
  const text = String(value ?? '')
  return text.length > max ? `${text.slice(0, max)}\n…（已截断）` : text
}

/**
 * 把 helper 复制到用户目录，并按内容哈希命名。这样不直接运行工作区里可能带 Low
 * 完整性标签的可执行文件；插件更新时也不会覆盖仍在运行的旧 helper。
 */
function stageHelper() {
  try {
    const data = readFileSync(HELPER_PATH)
    const hash = createHash('sha256').update(data).digest('hex').slice(0, 16)
    const targetName = `ApprovalOverlay-${hash}.exe`
    const target = join(STAGE_ROOT, targetName)
    mkdirSync(STAGE_ROOT, { recursive: true })
    let needsCopy = true
    try {
      const stat = statSync(target)
      if (stat.isFile() && stat.size === data.length) needsCopy = false
    } catch { /* target does not exist yet */ }
    if (needsCopy) copyFileSync(HELPER_PATH, target)
    try {
      for (const name of readdirSync(STAGE_ROOT)) {
        if (name === targetName) continue
        if (/^ApprovalOverlay-[0-9a-f]+\.exe$/i.test(name)) {
          try { unlinkSync(join(STAGE_ROOT, name)) } catch { /* still running */ }
        }
      }
    } catch { /* best-effort cleanup */ }
    debug('helper staged', { source: HELPER_PATH, target })
    return target
  } catch (error) {
    debug('helper staging failed; using the bundled helper path', String(error && error.stack ? error.stack : error))
    return HELPER_PATH
  }
}

function localizedReason(req) {
  const fallback = typeof req.reason === 'string' ? req.reason : ''
  const map = req.displayReason
  if (!map || typeof map !== 'object') return fallback
  let language = 'en'
  try {
    language = String(Intl.DateTimeFormat().resolvedOptions().locale || 'en').split('-')[0].toLowerCase()
  } catch { /* keep en */ }
  for (const candidate of [language, 'zh', 'en']) {
    const value = map[candidate]
    if (typeof value === 'string' && value.trim()) return value
  }
  for (const value of Object.values(map)) {
    if (typeof value === 'string' && value.trim()) return value
  }
  return fallback
}

// DSH approval cards show the tool's concrete operation as code-like detail.
// Keep that primary; the approval reason already carries the justification and
// permission target, so don't repeat those fields in the detail.
function formatArguments(parsed) {
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return typeof parsed === 'string' ? parsed : JSON.stringify(parsed, null, 2)
  }
  if (typeof parsed.command === 'string' && parsed.command.trim()) {
    let detail = parsed.command
    if (typeof parsed.workdir === 'string' && parsed.workdir.trim()) {
      detail += `\n\n工作目录：${parsed.workdir}`
    }
    return detail
  }
  const noise = new Set(['description', 'justification', 'sandbox_permissions', 'timeoutMs'])
  const filtered = {}
  for (const key of Object.keys(parsed)) {
    if (noise.has(key)) continue
    filtered[key] = parsed[key]
  }
  if (Object.keys(filtered).length === 0) {
    return Object.keys(parsed).length > 0 ? JSON.stringify(parsed, null, 2) : ''
  }
  return JSON.stringify(filtered, null, 2)
}

function toolCallArguments(req) {
  if (!req.callId) return { raw: '', detail: '' }
  try {
    const session = req.agent.session
    if (!session || typeof session.snapshotEvents !== 'function') return { raw: '', detail: '' }
    const events = session.snapshotEvents()
    const start = Math.max(0, events.length - 3000)
    for (let index = events.length - 1; index >= start; index--) {
      const event = events[index]
      if (!event || event.type !== 'tool/call') continue
      if (!event.data || event.data.callId !== req.callId) continue
      const raw = event.data.arguments
      if (typeof raw !== 'string' || !raw) return { raw: '', detail: '' }
      try {
        return { raw, detail: clip(formatArguments(JSON.parse(raw)), MAX_ARGUMENT_CHARS) }
      } catch {
        return { raw, detail: clip(raw, MAX_ARGUMENT_CHARS) }
      }
    }
  } catch (error) {
    debug('lookup tool call failed', String(error))
  }
  return { raw: '', detail: '' }
}

export function apply(ctx) {
  // DSH Desktop 的 Host 进程是 Electron 的 Node 模式子进程；不同版本的
  // DSH_PROFILE 未必传到 Host 进程，因此以 Windows + Electron 为准。
  const isDesktopHost = process.env.DSH_PROFILE === 'desktop' || Boolean(process.versions.electron)
  if (process.platform !== 'win32' || !isDesktopHost) {
    debug('skip: requires Windows DSH Desktop host', {
      platform: process.platform,
      profile: process.env.DSH_PROFILE || '',
      electron: process.versions.electron || '',
      execPath: process.execPath,
      pid: process.pid,
      ppid: process.ppid,
    })
    return
  }
  debug('activating overlay host', {
    electron: process.versions.electron || '',
    execPath: process.execPath,
    pid: process.pid,
    ppid: process.ppid,
    profile: process.env.DSH_PROFILE || '',
  })
  if (!existsSync(HELPER_PATH)) {
    debug('skip: helper executable is missing', HELPER_PATH)
    return
  }
  const helperPath = stageHelper()

  let child = null
  let helperReader = null
  let helperDead = false
  let helperReady = false
  let disposed = false
  let lastExitAt = 0
  let sequence = 0
  const focusWaiters = new Map()
  const overlayWaiters = new Map()
  const grants = new Map()
  const taskGroups = new Map()
  const childRunRoots = new Map()
  const sessionCache = new Map()

  function nextId(prefix) {
    sequence += 1
    return `${prefix}${process.pid.toString(36)}-${Date.now().toString(36)}-${sequence.toString(36)}`
  }

  function sendToHelper(message) {
    try {
      if (!child || helperDead) return false
      const stdin = child.stdin
      if (!stdin || stdin.destroyed || !stdin.writable) return false
      stdin.write(`${JSON.stringify(message)}\n`)
      return true
    } catch (error) {
      debug('send to helper failed', String(error))
      return false
    }
  }

  function sessionInfo(agent) {
    let session = agent && agent.session
    if (!session || !session.header) {
      return { id: 'unknown', cwd: '', subagent: false }
    }
    let subagent = false
    let guard = 0
    const seen = new Set()
    while (session.header.origin === 'subagent' && typeof session.header.parentSession === 'string' && guard < 64) {
      subagent = true
      if (seen.has(session.id)) break
      seen.add(session.id)
      guard += 1
      let parent
      try { parent = ctx.get('agents')?.get?.(session.header.parentSession) } catch { parent = undefined }
      if (!parent || !parent.session) {
        return { id: session.header.parentSession, cwd: session.header.cwd || '', subagent: true }
      }
      session = parent.session
    }
    return {
      id: session.id,
      cwd: (session.header && session.header.cwd) || '',
      subagent: subagent || (session.header && session.header.origin === 'subagent'),
    }
  }

  function rootLabel(cwd, id) {
    if (typeof cwd === 'string' && cwd.trim()) return cwd.trim()
    return `会话 ${String(id).slice(0, 8)}`
  }

  function hasGrant(rootId, toolName) {
    const set = grants.get(rootId)
    return Boolean(set && set.has(toolName))
  }

  function addGrant(root, toolName) {
    try {
      if (!root || !root.id || !toolName) return
      let set = grants.get(root.id)
      if (!set) {
        set = new Set()
        grants.set(root.id, set)
      }
      if (set.has(toolName)) return
      set.add(toolName)
      debug('grant added', { rootId: String(root.id), toolName })
    } catch (error) {
      debug('addGrant failed', String(error))
    }
  }

  function titleForSession(session) {
    try {
      const service = ctx.get('sessionTitle')
      if (!service || typeof service.get !== 'function') return ''
      const snapshot = service.get(session)
      return snapshot && typeof snapshot.title === 'string' ? snapshot.title : ''
    } catch (error) {
      debug('session title lookup failed', String(error))
      return ''
    }
  }

  function sendCompletionNotice(notice) {
    if (disposed) return
    const id = nextId('n')
    if (!ensureHelper()) {
      debug('completion notification skipped: helper unavailable', { id })
      return
    }
    const message = {
      type: 'complete',
      id,
      title: notice.title,
      sessionLabel: notice.sessionLabel,
      sessionPath: notice.sessionPath,
    }
    if (notice.status) message.status = notice.status
    if (notice.summary) message.summary = notice.summary
    const sent = sendToHelper(message)
    if (!sent) {
      debug('completion notification send failed', { id })
      return
    }
    debug('completion notification sent', {
      id,
      title: notice.title,
      sessionLabel: notice.sessionLabel,
      turn: notice.turn,
      status: notice.status,
      summary: notice.summary,
    })
  }

  function handleSessionEvent(session, event) {
    try {
      if (session) cacheSessionForGroups(session)
      if (!event || event.type !== 'turn/end') return
      const header = session && session.header ? session.header : {}
      const reasonKind = event.data && event.data.reason ? event.data.reason.kind : null
      const notify = shouldNotifyTaskCompletion(session, event)
      debug('session turn end', {
        origin: header.origin || null,
        parent: Boolean(header.parentSession),
        reason: reasonKind,
        notify,
      })
      if (!isTopLevelSession(session)) return
      handleRootTurnEnd(session, event)
    } catch (error) {
      debug('completion handler failed', String(error && error.stack ? error.stack : error))
    }
  }

  function finishFocus(qid, value) {
    const finish = focusWaiters.get(qid)
    if (finish) finish(value)
  }

  function finishOverlay(id, result) {
    const entry = overlayWaiters.get(id)
    if (!entry) return
    overlayWaiters.delete(id)
    entry.finish(result)
  }

  function onHelperGone(which) {
    if (which !== child) return
    child = null
    helperDead = true
    helperReady = false
    lastExitAt = Date.now()
    debug('helper is gone')
    if (helperReader) {
      try { helperReader.close() } catch { /* ignore */ }
      helperReader = null
    }
    for (const finish of [...focusWaiters.values()]) finish(null)
    for (const id of [...overlayWaiters.keys()]) finishOverlay(id, { kind: 'fallback' })
  }

  function handleHelperLine(message) {
    if (!message || typeof message !== 'object') return
    switch (message.type) {
      case 'ready':
        helperReady = true
        debug('helper ready', message)
        break
      case 'focus': {
        const value = message.dshForeground === true ? true : message.dshForeground === false ? false : null
        debug('focus reply', { qid: message.qid, dshForeground: message.dshForeground, foregroundPid: message.foregroundPid, foregroundName: message.foregroundName })
        if (typeof message.qid === 'string') finishFocus(message.qid, value)
        break
      }
      case 'answer':
        debug('overlay answer', { id: message.id, decision: message.decision })
        if (typeof message.id === 'string') {
          finishOverlay(message.id, { kind: 'answer', decision: message.decision })
        }
        break
      case 'log':
        debug('helper log', String(message.message || ''))
        break
      default:
        debug('helper message', message)
    }
  }

  function ensureHelper() {
    if (disposed) return null
    if (child && !helperDead) return child
    if (helperDead && Date.now() - lastExitAt < RESTART_BACKOFF_MS) return null
    try {
      const spawned = spawn(helperPath, [
        '--host-pid', String(process.pid),
        '--parent-pid', String(process.ppid),
      ], {
        cwd: dirname(helperPath),
        stdio: ['pipe', 'pipe', 'ignore'],
        windowsHide: true,
      })
      child = spawned
      helperDead = false
      helperReady = false
      helperReader = readline.createInterface({ input: spawned.stdout, crlfDelay: Infinity })
      helperReader.on('line', (line) => {
        if (!line) return
        let message
        try { message = JSON.parse(line) } catch { debug('helper non-json line', line.slice(0, 300)); return }
        handleHelperLine(message)
      })
      spawned.stdin.on('error', (error) => debug('helper stdin error', String(error && error.message ? error.message : error)))
      spawned.stdout.on('error', (error) => debug('helper stdout error', String(error && error.message ? error.message : error)))
      spawned.on('error', (error) => {
        debug('helper process error', String(error && error.message ? error.message : error))
        onHelperGone(spawned)
      })
      spawned.on('exit', (code, signal) => {
        debug('helper exit', { code, signal })
        onHelperGone(spawned)
      })
      debug('helper spawned', { pid: spawned.pid, hostPid: process.pid, parentPid: process.ppid, helperPath })
      return spawned
    } catch (error) {
      debug('helper spawn failed', String(error && error.stack ? error.stack : error))
      child = null
      helperDead = true
      lastExitAt = Date.now()
      return null
    }
  }

  function queryForeground() {
    return new Promise((resolve) => {
      if (!ensureHelper()) {
        resolve(null)
        return
      }
      const qid = nextId('f')
      let done = false
      const finish = (value) => {
        if (done) return
        done = true
        clearTimeout(timer)
        focusWaiters.delete(qid)
        resolve(value === true ? true : value === false ? false : null)
      }
      const timer = setTimeout(() => {
        debug('focus query timed out', qid)
        finish(null)
      }, FOCUS_TIMEOUT_MS)
      focusWaiters.set(qid, finish)
      if (!sendToHelper({ type: 'focus', qid })) finish(null)
    })
  }

  // While an overlay approval is pending, notice the moment DSH comes back to
  // the foreground so the native page approval can take over. Keeping both
  // answerers live would leave a ghost page card when the overlay answers, so
  // the overlay is dismissed before the page waterfall is entered.
  function startForegroundWatch() {
    let stopped = false
    let timer = null
    let resolveWatch
    const promise = new Promise((resolve) => { resolveWatch = resolve })
    const tick = async () => {
      if (stopped) return
      const foreground = await queryForeground()
      if (stopped) return
      if (foreground === true) {
        stopped = true
        resolveWatch(true)
        return
      }
      timer = setTimeout(tick, FOREGROUND_POLL_MS)
    }
    tick()
    return {
      promise,
      cancel() {
        stopped = true
        if (timer) {
          clearTimeout(timer)
          timer = null
        }
      },
    }
  }

  function showOverlay(req, root) {
    if (!ensureHelper()) return null
    const id = nextId('r')
    const sessionPath = typeof root.cwd === 'string' ? root.cwd : ''
    const argument = toolCallArguments(req)
    const reasonText = localizedReason(req)
    const cleanedReason = argument.detail
      ? removeDuplicatedToolArguments(reasonText, req.toolName, argument.raw)
      : reasonText
    const message = {
      type: 'add',
      id,
      tool: String(req.toolName || 'unknown'),
      reason: clip(cleanedReason, MAX_REASON_CHARS),
      arguments: argument.detail,
      subagent: Boolean(root.subagent),
      sessionPath,
      sessionLabel: sessionPath ? basename(sessionPath) : rootLabel('', root.id),
      requestId: String(root.id),
    }
    let removeAbort = () => {}
    const promise = new Promise((resolve) => {
      const finish = (result) => {
        try { removeAbort() } catch { /* ignore */ }
        resolve(result)
      }
      overlayWaiters.set(id, { finish })
      const signal = req.signal
      const onAbort = () => {
        if (typeof id === 'string') sendToHelper({ type: 'cancel', id })
        finishOverlay(id, { kind: 'cancel' })
      }
      if (signal) {
        if (signal.aborted) {
          finishOverlay(id, { kind: 'cancel' })
        } else {
          signal.addEventListener('abort', onAbort, { once: true })
          removeAbort = () => signal.removeEventListener('abort', onAbort)
        }
      }
      if (overlayWaiters.has(id) && !sendToHelper(message)) {
        finishOverlay(id, { kind: 'fallback' })
      }
    })
    return { promise, id }
  }

  function cacheSessionForGroups(session) {
    if (!session || !session.id) return
    const id = String(session.id)
    if (sessionCache.has(id)) return
    if (sessionCache.size >= 2048) {
      const oldest = sessionCache.keys().next().value
      if (oldest !== undefined) sessionCache.delete(oldest)
    }
    sessionCache.set(id, session)
  }

  function sessionForGroup(sessionId) {
    const id = String(sessionId || '')
    if (!id) return undefined
    try {
      const agents = ctx.get('agents')
      const agent = agents && typeof agents.get === 'function' ? agents.get(id) : undefined
      if (agent && agent.session) return agent.session
    } catch { /* optional lookup */ }
    try {
      const sessions = ctx.get('sessions')
      const session = sessions && typeof sessions.get === 'function' ? sessions.get(id) : undefined
      if (session) return session
    } catch { /* optional lookup */ }
    return sessionCache.get(id)
  }

  function rootSessionIdFor(sessionId) {
    let current = String(sessionId || '')
    const seen = new Set()
    for (let depth = 0; depth < 64 && current; depth += 1) {
      if (seen.has(current)) return current
      seen.add(current)
      const session = sessionForGroup(current)
      const header = session && session.header ? session.header : null
      if (!header) return current
      if (header.origin === 'subagent' && typeof header.parentSession === 'string' && header.parentSession) {
        current = String(header.parentSession)
        continue
      }
      return current
    }
    return current
  }

  function taskGroupRootForSubagent(info) {
    if (!info) return null
    const agents = ctx.get('agents')
    const subagents = ctx.get('subagents')
    const candidates = []
    if (info.id) candidates.push(String(info.id))
    if (info.parentSessionId) candidates.push(String(info.parentSessionId))
    if (agents && typeof agents.get === 'function') {
      for (const candidate of candidates) {
        let agent
        try { agent = agents.get(candidate) } catch { agent = undefined }
        if (!agent) continue
        if (subagents && typeof subagents.rootOf === 'function') {
          try {
            const root = subagents.rootOf(agent)
            if (root) {
              const id = String(root.id || (root.session && root.session.id) || '')
              if (id) return { id, agent: root }
            }
          } catch { /* fall back to header ancestry */ }
        }
        const header = agent.session && agent.session.header ? agent.session.header : null
        if (header && header.origin !== 'subagent') {
          const id = String(header.id || (agent.session && agent.session.id) || '')
          if (id) return { id, agent }
        }
      }
    }
    const parentId = info.parentSessionId ? rootSessionIdFor(info.parentSessionId) : ''
    if (parentId) return { id: parentId, agent: undefined }
    const childId = info.id ? rootSessionIdFor(info.id) : ''
    if (childId) return { id: childId, agent: undefined }
    return null
  }

  function ensureTaskGroup(rootId, rootAgent) {
    let group = taskGroups.get(rootId)
    if (!group) {
      group = {
        rootId,
        rootSession: rootAgent && rootAgent.session ? rootAgent.session : null,
        rootAgent: rootAgent || null,
        rootReasonKind: null,
        rootTurnEnded: false,
        children: new Map(),
        runIds: new Set(),
        workerRunning: false,
        workerCancel: null,
      }
      taskGroups.set(rootId, group)
    } else if (!group.rootAgent && rootAgent) {
      group.rootAgent = rootAgent
      if (!group.rootSession && rootAgent.session) group.rootSession = rootAgent.session
    }
    return group
  }

  function activeRunCount(group) {
    let count = 0
    for (const child of group.children.values()) count += child.activeRuns
    return count
  }

  function handleSubagentStart(info) {
    try {
      if (disposed || !info || !info.runId) return
      const target = taskGroupRootForSubagent(info)
      if (!target || !target.id) {
        debug('subagent start without a root', { id: info.id || '', parentSessionId: info.parentSessionId || '' })
        return
      }
      const group = ensureTaskGroup(target.id, target.agent)
      const childId = String(info.id || info.parentSessionId || info.runId)
      let child = group.children.get(childId)
      if (!child) {
        child = { activeRuns: 0, latestStopReason: null, runIds: new Set() }
        group.children.set(childId, child)
      }
      if (!child.runIds.has(info.runId)) {
        child.runIds.add(info.runId)
        child.activeRuns += 1
        group.runIds.add(info.runId)
        childRunRoots.set(info.runId, target.id)
      }
      debug('subagent start', {
        rootId: target.id,
        childId,
        local: Boolean(info.local),
        active: activeRunCount(group),
      })
    } catch (error) {
      debug('subagent start handler failed', String(error && error.stack ? error.stack : error))
    }
  }

  function handleSubagentEnd(info) {
    try {
      if (disposed || !info || !info.runId) return
      const target = taskGroupRootForSubagent(info)
      const rootId = childRunRoots.get(info.runId) || (target && target.id) || ''
      if (!rootId) {
        debug('subagent end without a root', { id: info.id || '', parentSessionId: info.parentSessionId || '' })
        return
      }
      const group = ensureTaskGroup(rootId, target && target.id === rootId ? target.agent : undefined)
      const childId = String(info.id || info.parentSessionId || info.runId)
      let child = group.children.get(childId)
      if (!child) {
        child = { activeRuns: 0, latestStopReason: null, runIds: new Set() }
        group.children.set(childId, child)
      }
      if (child.runIds.has(info.runId)) {
        child.runIds.delete(info.runId)
        if (child.activeRuns > 0) child.activeRuns -= 1
      }
      child.latestStopReason = typeof info.stopReason === 'string' && info.stopReason ? info.stopReason : 'error'
      group.runIds.delete(info.runId)
      childRunRoots.delete(info.runId)
      debug('subagent end', {
        rootId,
        childId,
        stopReason: child.latestStopReason,
        active: activeRunCount(group),
      })
    } catch (error) {
      debug('subagent end handler failed', String(error && error.stack ? error.stack : error))
    }
  }

  function handleRootTurnEnd(session, event) {
    const rootId = String(session && session.id ? session.id : '')
    if (!rootId) return
    const group = taskGroups.get(rootId)
    const reasonKind = event && event.data && event.data.reason && typeof event.data.reason.kind === 'string'
      ? event.data.reason.kind
      : null
    if (group) {
      group.rootSession = session
      group.rootReasonKind = reasonKind
      group.rootTurnEnded = true
      try {
        const agents = ctx.get('agents')
        const live = agents && typeof agents.get === 'function' ? agents.get(rootId) : undefined
        if (live) group.rootAgent = live
      } catch { /* keep the last known agent */ }
      debug('task group turn end', {
        rootId,
        reason: reasonKind,
        children: group.children.size,
        active: activeRunCount(group),
      })
      startTaskGroupWorker(group)
      return
    }
    if (!shouldNotifyTaskCompletion(session, event)) return
    const notice = completionNoticeFor(session, event, titleForSession(session))
    if (notice) sendCompletionNotice(notice)
  }

  function makeCancelToken() {
    let cancelled = false
    let resolveCancel
    const cancelPromise = new Promise((resolve) => { resolveCancel = resolve })
    return {
      get cancelled() { return cancelled },
      cancel() {
        if (cancelled) return
        cancelled = true
        resolveCancel(true)
      },
      race(promise) {
        return Promise.race([Promise.resolve(promise), cancelPromise])
      },
      sleep(ms) {
        return new Promise((resolve) => {
          let timer = null
          let done = false
          const finish = () => {
            if (done) return
            done = true
            if (timer !== null) clearTimeout(timer)
            resolve()
          }
          timer = setTimeout(finish, ms)
          cancelPromise.then(finish)
        })
      },
    }
  }

  async function waitForTaskGroupQuiet(root, group, token) {
    while (!token.cancelled && !disposed) {
      const subagents = ctx.get('subagents')
      const canWaitTree = Boolean(subagents && typeof subagents.waitForTreeWork === 'function')
      if (canWaitTree) {
        let joined = false
        try {
          joined = Boolean(await token.race(subagents.waitForTreeWork(root)))
        } catch (error) {
          debug('task group tree wait failed', String(error && error.message ? error.message : error))
        }
        if (token.cancelled || disposed) return false
        try {
          await token.race(root.whenIdle())
        } catch (error) {
          debug('task group root idle wait failed', String(error && error.message ? error.message : error))
        }
        if (token.cancelled || disposed) return false
        if (joined || activeRunCount(group) > 0 || root.status === 'running') continue
        await token.sleep(GROUP_QUIET_MS)
        if (token.cancelled || disposed) return false
        if (activeRunCount(group) > 0 || root.status === 'running') continue
        let joinedLate = false
        try {
          joinedLate = Boolean(await token.race(subagents.waitForTreeWork(root)))
        } catch (error) {
          debug('task group tree recheck failed', String(error && error.message ? error.message : error))
        }
        if (token.cancelled || disposed) return false
        if (!joinedLate && activeRunCount(group) === 0 && root.status !== 'running') return true
        continue
      }

      if (activeRunCount(group) > 0) {
        await token.sleep(200)
        if (token.cancelled || disposed) return false
        continue
      }
      try {
        await token.race(root.whenIdle())
      } catch { if (token.cancelled) return false }
      if (token.cancelled || disposed) return false
      if (activeRunCount(group) > 0 || root.status === 'running') continue
      await token.sleep(GROUP_QUIET_MS)
      if (token.cancelled || disposed) return false
      if (activeRunCount(group) === 0 && root.status !== 'running') return true
    }
    return false
  }

  async function waitForTaskGroupQuietByEvents(group, token) {
    while (!token.cancelled && !disposed) {
      if (activeRunCount(group) > 0) {
        await token.sleep(200)
        if (token.cancelled || disposed) return false
        continue
      }
      await token.sleep(GROUP_QUIET_MS)
      if (token.cancelled || disposed) return false
      if (activeRunCount(group) === 0) return true
    }
    return false
  }

  function clearTaskGroup(group) {
    if (!group) return
    if (group.workerCancel) {
      group.workerCancel.cancel()
      group.workerCancel = null
    }
    group.workerRunning = false
    for (const runId of group.runIds) childRunRoots.delete(runId)
    group.runIds.clear()
    group.children.clear()
    if (taskGroups.get(group.rootId) === group) taskGroups.delete(group.rootId)
  }

  function startTaskGroupWorker(group) {
    if (!group || group.workerRunning || !group.rootTurnEnded || !group.children.size) return
    const token = makeCancelToken()
    group.workerRunning = true
    group.workerCancel = token
    const run = async () => {
      try {
        let root = group.rootAgent
        try {
          const agents = ctx.get('agents')
          const live = agents && typeof agents.get === 'function' ? agents.get(group.rootId) : undefined
          if (live) {
            root = live
            group.rootAgent = live
          }
        } catch { /* use the last known agent */ }
        const quiet = root
          ? await waitForTaskGroupQuiet(root, group, token)
          : await waitForTaskGroupQuietByEvents(group, token)
        if (!quiet || token.cancelled || disposed) return
        if (taskGroups.get(group.rootId) !== group) return
        if (activeRunCount(group) > 0) return

        const session = group.rootSession
          || (root && root.session)
          || sessionForGroup(group.rootId)
        if (!session) {
          debug('task group settled without a session', { rootId: group.rootId })
          return
        }
        group.rootSession = session
        const outcomes = []
        for (const child of group.children.values()) outcomes.push(child.latestStopReason)
        if (outcomes.length === 0) {
          clearTaskGroup(group)
          return
        }
        const description = describeTaskGroup(outcomes, group.rootReasonKind)
        const notice = groupCompletionNoticeFor(session, titleForSession(session), description)
        debug('task group settled', {
          rootId: group.rootId,
          children: outcomes.length,
          status: description.status,
          summary: description.summary,
        })
        if (notice) sendCompletionNotice(notice)
        clearTaskGroup(group)
      } catch (error) {
        debug('task group worker failed', String(error && error.stack ? error.stack : error))
      } finally {
        if (taskGroups.get(group.rootId) === group) {
          group.workerRunning = false
          group.workerCancel = null
        }
      }
    }
    void run().catch((error) => debug('task group worker crashed', String(error && error.stack ? error.stack : error)))
  }

  async function handleApproval(req, next) {
    if (disposed) return next()
    let delegated = false
    let claimed = false
    const delegate = () => {
      delegated = true
      return next()
    }
    try {
      if (!req || !req.agent || !req.toolName) return delegate()
      if (req.signal && req.signal.aborted) return 'cancelled'
      let root = sessionInfo(req.agent)
      if (hasGrant(root.id, req.toolName)) {
        debug('auto-allow by grant', { toolName: req.toolName, rootId: String(root.id) })
        return 'allowed-once'
      }
      const foreground = await queryForeground()
      if (req.signal && req.signal.aborted) return 'cancelled'
      if (foreground !== false) return delegate()
      root = sessionInfo(req.agent)
      if (hasGrant(root.id, req.toolName)) {
        debug('auto-allow by grant after focus check', { toolName: req.toolName, rootId: String(root.id) })
        return 'allowed-once'
      }
      const overlay = showOverlay(req, root)
      if (!overlay) return delegate()
      claimed = true
      const foregroundWatch = startForegroundWatch()
      let result
      try {
        result = await Promise.race([
          overlay.promise,
          foregroundWatch.promise.then(() => ({ kind: 'handoff' })),
        ])
      } finally {
        foregroundWatch.cancel()
      }
      if (result.kind === 'handoff') {
        debug('approval handed off to DSH page', { id: overlay.id })
        sendToHelper({ type: 'cancel', id: overlay.id })
        finishOverlay(overlay.id, { kind: 'handoff' })
        if (req.signal && req.signal.aborted) return 'cancelled'
        return delegate()
      }
      if (result.kind === 'fallback') return delegate()
      if (result.kind === 'cancel') return 'cancelled'
      if (result.kind === 'unload') return 'unavailable'
      if (result.kind !== 'answer') return 'unavailable'
      if (result.decision === 'reject') return 'rejected'
      if (result.decision === 'allow-same') {
        addGrant(root, req.toolName)
        return 'allowed-once'
      }
      if (result.decision === 'allow') return 'allowed-once'
      return 'unavailable'
    } catch (error) {
      debug('approval handler failed', String(error && error.stack ? error.stack : error))
      if (claimed || delegated) return 'unavailable'
      return next()
    }
  }

  ctx.on('approval/request', handleApproval, { prepend: true })
  ctx.on('session/event', handleSessionEvent)
  ctx.on('subagent/start', handleSubagentStart)
  ctx.on('subagent/end', handleSubagentEnd)
  ctx.on('agent/disposed', (payload) => {
    try {
      const id = payload && payload.agent && payload.agent.id
      if (typeof id === 'string' && grants.has(id)) {
        grants.delete(id)
        debug('grants cleared for disposed agent', id)
      }
      const group = typeof id === 'string' ? taskGroups.get(id) : undefined
      if (group) {
        debug('task group dropped after root agent disposal', { rootId: id })
        clearTaskGroup(group)
      }
    } catch (error) {
      debug('agent/disposed handler failed', String(error))
    }
  })

  ctx.effect(() => {
    ensureHelper()
    return () => {
      disposed = true
      for (const id of [...overlayWaiters.keys()]) finishOverlay(id, { kind: 'unload' })
      overlayWaiters.clear()
      for (const finish of [...focusWaiters.values()]) finish(null)
      focusWaiters.clear()
      grants.clear()
      for (const group of [...taskGroups.values()]) clearTaskGroup(group)
      taskGroups.clear()
      childRunRoots.clear()
      sessionCache.clear()
      const current = child
      if (current) {
        try {
          sendToHelper({ type: 'shutdown' })
          current.stdin.end()
        } catch { /* ignore */ }
        const timer = setTimeout(() => {
          try { current.kill() } catch { /* ignore */ }
        }, 700)
        timer.unref?.()
      }
      child = null
      helperDead = true
      helperReady = false
      debug('plugin disposed')
    }
  })
}
