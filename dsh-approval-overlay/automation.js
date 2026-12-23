/**
 * Pure rules for the approval modes and the generic wait-for-user reminders.
 * Nothing here touches DSH services or the filesystem, so the rules can be
 * regression-tested without booting the Host.
 */
import { createHash } from 'node:crypto'

export const APPROVAL_MODES = Object.freeze({
  manual: 'manual',
  computer: 'computer',
  all: 'all',
})

const LOG_FILE_MAX_CHARS = 1500

export function normalizeApprovalMode(value) {
  return value === APPROVAL_MODES.computer || value === APPROVAL_MODES.all
    ? value
    : APPROVAL_MODES.manual
}

/**
 * The mode that may auto-allow a tool approval arriving now. Mode 2 only
 * applies while the request's root task has an active computer-use tool call;
 * "all" is not limited by task. An unknown mode never auto-allows.
 */
export function autoModeAtArrival(mode, computerUseActive) {
  const normalized = normalizeApprovalMode(mode)
  if (normalized === APPROVAL_MODES.all) return APPROVAL_MODES.all
  if (normalized === APPROVAL_MODES.computer && computerUseActive === true) return APPROVAL_MODES.computer
  return ''
}

/**
 * Tools whose execution counts as computer control for mode 2.
 * Native DSH CUA uses `cua` / `cua_run_code`. MCP and standalone computer-use
 * providers use their own tool names; these are the maintained prefixes.
 */
const COMPUTER_USE_TOOL = /(?:^|__)(?:cua|cua_run_code|cua_get_api_reference|cua_reset|windows_computer_use|windows_computer_use_[a-z0-9_]+|computer_use|computer_use_[a-z0-9_]+|computeruse|computeruse_[a-z0-9_]+)$/i

export function isComputerUseTool(name) {
  const tool = typeof name === 'string' ? name.trim() : ''
  if (!tool) return false
  return COMPUTER_USE_TOOL.test(tool)
}

export function autoModeLabel(mode) {
  if (mode === APPROVAL_MODES.computer) return '半手动审批'
  if (mode === APPROVAL_MODES.all) return '自动审批'
  return ''
}

export function autoNoticeText(mode, toolName) {
  const tool = String(toolName || '工具')
  if (mode === APPROVAL_MODES.computer) return `半手动审批：电脑操控中已自动允许 ${tool} 的本次审批`
  if (mode === APPROVAL_MODES.all) return `自动审批：已自动允许 ${tool} 的本次审批`
  return ''
}

const SENSITIVE_KEY = /token|secret|password|passwd|authorization|cookie|api[_-]?key|private[_-]?key|credential/i

function redactString(value) {
  return String(value)
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, '$1 [已脱敏]')
    .replace(/\b((?:token|password|passwd|secret|api[_-]?key|authorization|cookie|credential|private[_-]?key)\s*[:=]\s*)(["']?)[^\s"',;&)]+\2/gi, '$1$2[已脱敏]$2')
    .replace(/([a-z][a-z0-9+.-]*:\/\/)[^/\s:@]+:[^/\s@]+@/gi, '$1[已脱敏]@')
}

function redactValue(value, depth = 0) {
  if (depth > 10) return '[深层内容已省略]'
  if (typeof value === 'string') return redactString(value)
  if (Array.isArray(value)) return value.map(item => redactValue(item, depth + 1))
  if (!value || typeof value !== 'object') return value
  const result = {}
  for (const [key, item] of Object.entries(value)) {
    result[key] = SENSITIVE_KEY.test(key) ? '[已脱敏]' : redactValue(item, depth + 1)
  }
  return result
}

/** Redact credentials from a free-form summary before it reaches the audit log. */
export function redactForLog(value) {
  return redactValue(value)
}

function clip(value, max) {
  const text = String(value ?? '')
  return text.length > max ? `${text.slice(0, max)}\n…（已截断）` : text
}

function rawHash(raw) {
  return createHash('sha256').update(raw).digest('hex')
}

/**
 * Build the log's parameter summary. Only fields that DSH actually supplied
 * are recorded; a missing permission level is reported as missing rather than
 * inferred from the tool name or reason.
 */
export function summarizeApprovalArguments(rawArguments, parsedArguments) {
  const raw = typeof rawArguments === 'string' ? rawArguments : ''
  let parsed = parsedArguments
  if (parsed === undefined && raw) {
    try { parsed = JSON.parse(raw) } catch { parsed = undefined }
  }
  let permissionLevel = 'DSH 未提供'
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      && Object.hasOwn(parsed, 'sandbox_permissions')) {
    const value = parsed.sandbox_permissions
    permissionLevel = value === null || value === undefined || value === ''
      ? 'DSH 未提供'
      : typeof value === 'string' ? value : JSON.stringify(value)
  }
  const redacted = redactForLog(parsed)
  let detail = ''
  if (redacted && typeof redacted === 'object' && !Array.isArray(redacted)) {
    if (typeof redacted.command === 'string' && redacted.command.trim()) {
      detail = redacted.command
      if (typeof redacted.workdir === 'string' && redacted.workdir.trim()) {
        detail += `\n\n工作目录：${redacted.workdir}`
      }
    } else {
      const noise = new Set(['description', 'justification', 'sandbox_permissions', 'timeoutMs'])
      const filtered = {}
      for (const [key, value] of Object.entries(redacted)) {
        if (!noise.has(key)) filtered[key] = value
      }
      detail = Object.keys(filtered).length > 0
        ? JSON.stringify(filtered, null, 2)
        : (Object.keys(redacted).length > 0 ? JSON.stringify(redacted, null, 2) : '')
    }
  } else if (typeof redacted === 'string') {
    detail = redacted
  } else if (redacted !== undefined) {
    detail = JSON.stringify(redacted, null, 2)
  }
  if (!detail && raw) detail = redactString(raw)
  return {
    permissionLevel,
    summary: clip(detail, LOG_FILE_MAX_CHARS),
    rawLength: raw.length,
    rawHash: raw ? rawHash(raw) : '',
  }
}

function firstPlanHeading(detail) {
  if (typeof detail !== 'string') return ''
  const match = detail.match(/^#\s+(.+)$/m)
  return match ? match[1].trim() : ''
}

/**
 * Classify a user-questions request without looking at a tool name. Plan reviews
 * and permission-intent questions present fixed allow/deny choices; ordinary
 * questions present selectable options or a free-form answer.
 */
export function describeQuestionRequest(questions) {
  const items = Array.isArray(questions) ? questions.filter(item => item && typeof item === 'object') : []
  let status = '等待回答'
  let kind = 'answer'
  let callId = ''
  if (items.some(item => item.intent && item.intent.kind === 'plan-review')) {
    status = '待确认'
    kind = 'confirm'
  } else if (items.some(item => item.intent && item.intent.kind === 'approval')) {
    status = '待确认'
    kind = 'confirm'
  } else if (items.some(item => Array.isArray(item.options) && item.options.length > 0)) {
    status = '等待选择'
    kind = 'choice'
  }
  for (const item of items) {
    const intent = item.intent && typeof item.intent === 'object' ? item.intent : undefined
    if (!callId && intent && typeof intent.callId === 'string') callId = intent.callId
  }
  const shown = []
  for (const [index, item] of items.slice(0, 3).entries()) {
    const question = typeof item.question === 'string' && item.question.trim()
      ? item.question.trim()
      : (typeof item.header === 'string' && item.header.trim() ? item.header.trim() : '需要你的确认')
    const options = Array.isArray(item.options)
      ? item.options.map(option => typeof option?.label === 'string' ? option.label.trim() : '').filter(Boolean)
      : []
    let body = `${index + 1}. ${question}`
    if (item.intent && item.intent.kind === 'plan-review') {
      const title = firstPlanHeading(item.detail)
      if (title) body += `\n方案：${title}`
    }
    if (options.length > 0) {
      body += `\n选项：${options.join(' / ')}${item.multiSelect ? '（多选）' : ''}`
    } else {
      body += '\n需要填写回答'
    }
    shown.push(body)
  }
  if (items.length > 3) shown.push(`另有 ${items.length - 3} 个问题`)
  const summary = shown.length > 0 ? shown.join('\n\n') : '需要你在 DSH 中确认'
  return { kind, status, callId, summary: clip(summary, 1600) }
}

/**
 * A matching visible task is the active conversation of one of the request's
 * session identities. A settings or other global panel does not count.
 */
export function isViewingTarget(presence, targetSessionIds) {
  if (!presence || presence.desktop !== true || presence.visible !== true) return false
  if (presence.activePanelId !== null && presence.activePanelId !== undefined) return false
  const active = typeof presence.activeSessionId === 'string' ? presence.activeSessionId : ''
  if (!active) return false
  return targetSessionIds.some(id => id && String(id) === active)
}

export function targetSessionIds(rootId, agentId) {
  const ids = []
  if (rootId) ids.push(String(rootId))
  if (agentId && !ids.includes(String(agentId))) ids.push(String(agentId))
  return ids
}

export function buildAuditRecord(entry) {
  return {
    time: entry.time,
    mode: entry.mode,
    modeLabel: autoModeLabel(entry.mode),
    requestType: 'permission-approval',
    tool: entry.tool,
    action: entry.action || entry.tool,
    reason: entry.reason ?? '',
    permissionLevel: entry.permissionLevel,
    parameterSummary: entry.summary,
    parameterLength: entry.rawLength,
    parameterSha256: entry.rawHash,
    sessionId: entry.sessionId ?? '',
    sessionLabel: entry.sessionLabel ?? '',
    callId: entry.callId ?? '',
    result: 'allowed-once',
    scope: 'current-request',
  }
}
