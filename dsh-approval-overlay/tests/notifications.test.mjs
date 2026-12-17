import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_TASK_TITLE_CHARS,
  completionNoticeFor,
  describeTaskGroup,
  groupCompletionNoticeFor,
  isTopLevelSession,
  latestUserTaskBrief,
  shouldNotifyTaskCompletion,
} from '../notifications.js'

function makeSession(options = {}) {
  return {
    id: options.id || 'session-abcdef',
    header: options.header || { cwd: 'D:\\work\\插件制作' },
    snapshotEvents: () => options.events || [],
  }
}

function completed(turn = 3) {
  return { type: 'turn/end', data: { turn, reason: { kind: 'completed' } } }
}

test('a completed top-level turn becomes a completion notice', () => {
  const session = makeSession()
  const notice = completionNoticeFor(session, completed(4), '整理权限审批浮窗')
  assert.equal(notice.title, '整理权限审批浮窗')
  assert.equal(notice.sessionLabel, '插件制作')
  assert.equal(notice.sessionPath, 'D:\\work\\插件制作')
  assert.equal(notice.sessionId, 'session-abcdef')
  assert.equal(notice.turn, 4)
  assert.equal(shouldNotifyTaskCompletion(session, completed(4)), true)
})

test('only completed turn/end events notify', () => {
  const session = makeSession()
  for (const reason of ['aborted', 'blocked', 'error', 'max-tokens', 'interrupted', 'forked']) {
    const event = { type: 'turn/end', data: { turn: 2, reason: { kind: reason } } }
    assert.equal(shouldNotifyTaskCompletion(session, event), false, reason)
    assert.equal(completionNoticeFor(session, event, 'ignored'), null, reason)
  }
  assert.equal(shouldNotifyTaskCompletion(session, { type: 'turn/start', data: {} }), false)
})

test('subagent sessions do not produce task-completion notices', () => {
  const session = makeSession({ header: { cwd: 'D:\\work\\插件制作', origin: 'subagent' } })
  assert.equal(shouldNotifyTaskCompletion(session, completed()), false)
  assert.equal(completionNoticeFor(session, completed(), '子任务'), null)
})

test('titles are collapsed and clipped with an ellipsis', () => {
  const session = makeSession()
  const notice = completionNoticeFor(session, completed(), '  第一行\n\n第二行   ' + '很长'.repeat(100))
  assert.ok(notice.title.length <= MAX_TASK_TITLE_CHARS)
  assert.ok(notice.title.endsWith('…'))
  assert.equal(notice.title.includes('\n'), false)
  assert.ok(notice.title.startsWith('第一行 第二行'))
})

test('the latest real user prompt is the fallback when no title exists', () => {
  const session = makeSession({
    events: [
      { type: 'user/message', data: { source: { kind: 'runtime-context' }, content: [{ type: 'text', text: 'runtime reminder' }] } },
      { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: '请实现任务完成通知' }] } },
      { type: 'assistant/message', data: { content: [{ type: 'text', text: 'ignored' }] } },
      { type: 'user/message', data: { source: { kind: 'time-context' }, content: [{ type: 'text', text: 'time reminder' }] } },
    ],
  })
  assert.equal(latestUserTaskBrief(session), '请实现任务完成通知')
  const notice = completionNoticeFor(session, completed(), '')
  assert.equal(notice.title, '请实现任务完成通知')
})

test('missing cwd falls back to a short session label', () => {
  const session = makeSession({ id: 'session-deadbeef', header: { cwd: '' } })
  const notice = completionNoticeFor(session, completed(), '任务')
  assert.equal(notice.sessionLabel, '会话 session-')
  assert.equal(notice.sessionPath, '')
})

test('title text is also clipped when passed in', () => {
  const session = makeSession()
  const notice = completionNoticeFor(session, completed(), 'x'.repeat(MAX_TASK_TITLE_CHARS + 20))
  assert.equal(notice.title.length, MAX_TASK_TITLE_CHARS)
  assert.ok(notice.title.endsWith('…'))
})

test('ordinary sessions are top-level while subagent sessions are not', () => {
  assert.equal(isTopLevelSession(makeSession()), true)
  assert.equal(isTopLevelSession(makeSession({ header: { cwd: 'D:\\work', origin: 'subagent' } })), false)
  assert.equal(isTopLevelSession(makeSession({ header: { cwd: 'D:\\work', origin: 'side' } })), true)
})

test('a task group reports all complete only when root and children completed', () => {
  assert.deepEqual(describeTaskGroup(['completed', 'completed'], 'completed'), {
    status: 'success',
    summary: '全部完成（2 个子任务）',
  })
})

test('a task group reports partial failure when a child fails or is interrupted', () => {
  assert.deepEqual(describeTaskGroup(['completed', 'error'], 'completed'), {
    status: 'partial',
    summary: '部分失败（2 个子任务：1 完成，1 失败）',
  })
  assert.deepEqual(describeTaskGroup(['completed', 'aborted'], 'completed'), {
    status: 'partial',
    summary: '部分失败（2 个子任务：1 完成，1 失败）',
  })
})

test('a task group does not claim success if the root turn did not finish normally', () => {
  const description = describeTaskGroup(['completed', 'completed'], 'aborted')
  assert.equal(description.status, 'partial')
  assert.match(description.summary, /部分失败/)
})

test('group completion notices carry status and summary and keep session labels', () => {
  const session = makeSession()
  const notice = groupCompletionNoticeFor(session, '整理权限审批浮窗', describeTaskGroup(['completed', 'completed'], 'completed'))
  assert.equal(notice.status, 'success')
  assert.equal(notice.summary, '全部完成（2 个子任务）')
  assert.equal(notice.sessionLabel, '插件制作')
  const partial = groupCompletionNoticeFor(session, '整理权限审批浮窗', describeTaskGroup(['completed', 'error'], 'completed'))
  assert.equal(partial.status, 'partial')
  assert.match(partial.summary, /部分失败/)
})

test('group completion notices are never built for subagent sessions', () => {
  const session = makeSession({ header: { cwd: 'D:\\work\\插件制作', origin: 'subagent' } })
  assert.equal(groupCompletionNoticeFor(session, '子任务', describeTaskGroup(['completed'], 'completed')), null)
})
