import test from 'node:test'
import assert from 'node:assert/strict'
import { removeDuplicatedToolArguments } from '../approval-format.js'

const args = { action: 'list_plugins', offset: 0, limit: 1 }
const compact = JSON.stringify(args)
const pretty = JSON.stringify(args, null, 2)
const suffix = 'Profile changes persist across sessions; installed Host code runs outside the workspace sandbox.'

test('removes plugin_manager JSON duplicated in the localized justification', () => {
  const reason = `允许本次操作使用 danger-full-access 权限：plugin_manager ${compact}. ${suffix}`
  assert.equal(
    removeDuplicatedToolArguments(reason, 'plugin_manager', compact),
    `允许本次操作使用 danger-full-access 权限：${suffix}`,
  )
  const english = `Allow this operation with danger-full-access permissions: plugin_manager ${compact}. ${suffix}`
  assert.equal(
    removeDuplicatedToolArguments(english, 'plugin_manager', compact),
    `Allow this operation with danger-full-access permissions: ${suffix}`,
  )
})

test('removes pretty-printed args without eating the explanation', () => {
  const reason = `权限范围说明：\nplugin_manager ${pretty}.\n${suffix}`
  const cleaned = removeDuplicatedToolArguments(reason, 'plugin_manager', compact)
  assert.equal(cleaned.includes('list_plugins'), false)
  assert.equal(cleaned.includes('"limit"'), false)
  assert.equal(cleaned.includes(suffix), true)
  assert.equal(cleaned.includes('权限范围说明'), true)
})

test('leaves a reason unchanged when it does not contain the argument JSON', () => {
  const reason = '允许本次操作使用 danger-full-access 权限：需要修改插件配置。'
  assert.equal(removeDuplicatedToolArguments(reason, 'plugin_manager', compact), reason)
})

test('does not remove a different JSON payload or rely on formatting only', () => {
  const other = JSON.stringify({ action: 'install_bundle', target: 'example' })
  const reason = `Allow: plugin_manager ${other}.`
  assert.equal(removeDuplicatedToolArguments(reason, 'plugin_manager', compact), reason)
})

test('removes duplicated args even when the tool name is absent from the prose', () => {
  const reason = `Permission details: ${compact}. ${suffix}`
  const cleaned = removeDuplicatedToolArguments(reason, 'plugin_manager', compact)
  assert.equal(cleaned.includes('list_plugins'), false)
  assert.equal(cleaned.includes(suffix), true)
})

test('matches the same arguments when key order or whitespace differs', () => {
  const reordered = '{ "limit": 1, "offset": 0, "action": "list_plugins" }'
  const reason = `Allow this operation with danger-full-access permissions: plugin_manager ${reordered}. ${suffix}`
  const cleaned = removeDuplicatedToolArguments(reason, 'plugin_manager', compact)
  assert.equal(cleaned, `Allow this operation with danger-full-access permissions: ${suffix}`)
})
