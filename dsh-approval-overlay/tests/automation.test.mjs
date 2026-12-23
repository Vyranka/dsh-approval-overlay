import assert from 'node:assert/strict'
import {
  APPROVAL_MODES,
  autoModeLabel,
  autoModeAtArrival,
  autoNoticeText,
  buildAuditRecord,
  describeQuestionRequest,
  isComputerUseTool,
  isViewingTarget,
  normalizeApprovalMode,
  redactForLog,
  summarizeApprovalArguments,
  targetSessionIds,
} from '../automation.js'

let passed = 0
function test(name, fn) {
  fn()
  passed += 1
  console.log(`PASS ${name}`)
}

test('approval mode defaults to manual and rejects unknown values', () => {
  assert.equal(normalizeApprovalMode(undefined), APPROVAL_MODES.manual)
  assert.equal(normalizeApprovalMode('manual'), APPROVAL_MODES.manual)
  assert.equal(normalizeApprovalMode('computer'), APPROVAL_MODES.computer)
  assert.equal(normalizeApprovalMode('all'), APPROVAL_MODES.all)
  assert.equal(normalizeApprovalMode('everything'), APPROVAL_MODES.manual)
})

test('computer-use tool recognition covers native CUA and current MCP names', () => {
  for (const name of [
    'cua',
    'cua_run_code',
    'cua_reset',
    'mcp__wincu__windows_computer_use_click',
    'mcp__wincu__windows_computer_use',
    'mcp__other__computer_use_drag',
    'computeruse_type',
  ]) assert.equal(isComputerUseTool(name), true, name)
  for (const name of ['pwsh', 'read_file', 'mcp__wincu__browser_tab', 'compute', 'cua_not_a_known_tool']) {
    assert.equal(isComputerUseTool(name), false, name)
  }
})

test('mode 2 auto-allows only while the request root is controlling the computer', () => {
  assert.equal(autoModeAtArrival('manual', true), '')
  assert.equal(autoModeAtArrival(undefined, true), '')
  assert.equal(autoModeAtArrival('computer', false), '')
  assert.equal(autoModeAtArrival('computer', true), 'computer')
  assert.equal(autoModeAtArrival('all', false), 'all')
  assert.equal(autoModeAtArrival('all', true), 'all')
  assert.equal(autoModeAtArrival('everything', true), '')
})

test('auto notice text names the mode', () => {
  assert.equal(autoModeLabel('computer'), '半手动审批')
  assert.equal(autoModeLabel('all'), '自动审批')
  assert.equal(autoModeLabel('manual'), '')
  assert.match(autoNoticeText('computer', 'pwsh'), /半手动审批.*电脑操控中.*pwsh/)
  assert.match(autoNoticeText('all', 'pwsh'), /自动审批.*pwsh/)
  assert.equal(autoNoticeText('manual', 'pwsh'), '')
})

test('audit redaction removes credentials but keeps useful parameter text', () => {
  const redacted = redactForLog({
    command: 'curl -H "Authorization: Bearer abcdef1234567890" https://user:pa55@example.test/path?token=secret',
    env: { API_KEY: 'sk-secret', PATH: '/bin' },
    note: 'password=hunter2',
  })
  assert.equal(redacted.env.API_KEY, '[已脱敏]')
  assert.equal(redacted.env.PATH, '/bin')
  assert.doesNotMatch(JSON.stringify(redacted), /abcdef1234567890|hunter2|pa55|sk-secret/)
  assert.match(JSON.stringify(redacted), /\[已脱敏\]/)
})

test('argument summary records a supplied sandbox level and missing values as unknown', () => {
  const raw = JSON.stringify({ command: 'Get-ChildItem', workdir: 'D:\\work', sandbox_permissions: 'danger-full-access' })
  const parsed = JSON.parse(raw)
  const summary = summarizeApprovalArguments(raw, parsed)
  assert.equal(summary.permissionLevel, 'danger-full-access')
  assert.match(summary.summary, /Get-ChildItem/)
  assert.match(summary.summary, /工作目录/)
  assert.equal(summary.rawLength, raw.length)
  assert.match(summary.rawHash, /^[a-f0-9]{64}$/)

  const missing = summarizeApprovalArguments('{"path":"README.md"}', { path: 'README.md' })
  assert.equal(missing.permissionLevel, 'DSH 未提供')
  assert.match(missing.summary, /README\.md/)
})

test('question classification is based on interaction shape, not a skill name', () => {
  const choice = describeQuestionRequest([
    { id: 'q1', question: 'Pick a color', options: [{ label: 'Red' }, { label: 'Blue' }], multiSelect: true },
  ])
  assert.equal(choice.kind, 'choice')
  assert.equal(choice.status, '等待选择')
  assert.match(choice.summary, /Pick a color/)
  assert.match(choice.summary, /Red \/ Blue（多选）/)

  const plan = describeQuestionRequest([
    { id: 'plan-review', question: 'Approve this plan?', detail: '# Ship the feature\n\nDetails', options: [{ label: 'Approve' }, { label: 'Request changes' }], intent: { kind: 'plan-review', callId: 'call-1' } },
  ])
  assert.equal(plan.kind, 'confirm')
  assert.equal(plan.status, '待确认')
  assert.equal(plan.callId, 'call-1')
  assert.match(plan.summary, /方案：Ship the feature/)
  assert.match(plan.summary, /Approve \/ Request changes/)

  const permission = describeQuestionRequest([
    { id: 'cua-app-access', question: 'Allow this app?', options: [{ label: 'Allow for this session' }, { label: 'Deny' }], intent: { kind: 'approval', approve: 'Allow for this session', reject: 'Deny' } },
  ])
  assert.equal(permission.kind, 'confirm')
  assert.equal(permission.status, '待确认')

  const free = describeQuestionRequest([{ id: 'q2', question: 'What should I name it?' }])
  assert.equal(free.kind, 'answer')
  assert.equal(free.status, '等待回答')
  assert.match(free.summary, /需要填写回答/)
})

test('visibility needs the same active task and no global panel', () => {
  const ids = targetSessionIds('root-1', 'child-1')
  assert.deepEqual(ids, ['root-1', 'child-1'])
  const presence = { desktop: true, visible: true, activeSessionId: 'root-1', activePanelId: null }
  assert.equal(isViewingTarget(presence, ids), true)
  assert.equal(isViewingTarget({ ...presence, activePanelId: 'plugins' }, ids), false)
  assert.equal(isViewingTarget({ ...presence, activeSessionId: 'other' }, ids), false)
  assert.equal(isViewingTarget({ ...presence, desktop: false }, ids), false)
  assert.equal(isViewingTarget({ ...presence, visible: false }, ids), false)
  assert.equal(isViewingTarget(presence, ['child-1']), false)
  assert.equal(isViewingTarget({ ...presence, activeSessionId: 'child-1' }, ids), true)
})

test('audit record is current-request only and contains the required fields', () => {
  const record = buildAuditRecord({
    time: '2026-12-22T13:00:00.000Z',
    mode: 'computer',
    tool: 'pwsh',
    action: 'pwsh',
    permissionLevel: 'danger-full-access',
    summary: 'Get-ChildItem',
    rawLength: 42,
    rawHash: 'a'.repeat(64),
    sessionId: 's1',
    sessionLabel: 'project',
    callId: 'c1',
  })
  assert.equal(record.result, 'allowed-once')
  assert.equal(record.scope, 'current-request')
  assert.equal(record.modeLabel, '半手动审批')
  assert.equal(record.permissionLevel, 'danger-full-access')
  assert.equal(record.tool, 'pwsh')
  assert.equal(record.sessionId, 's1')
})

console.log(`automation tests: passed ${passed}`)
