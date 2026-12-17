function jsonCandidates(rawArguments) {
  const raw = String(rawArguments ?? '').trim()
  if (!raw) return []
  const candidates = new Set([raw])
  try {
    const parsed = JSON.parse(raw)
    if (parsed !== null && typeof parsed === 'object') {
      candidates.add(JSON.stringify(parsed))
      const pretty = JSON.stringify(parsed, null, 2)
      candidates.add(pretty)
      candidates.add(pretty.replace(/\n/g, '\r\n'))
    }
  } catch {
    // Non-JSON arguments still have a raw candidate; if the reason quotes them
    // verbatim and the detail block already shows them, drop the duplicate.
  }
  return [...candidates].filter(Boolean).sort((left, right) => right.length - left.length)
}

function parseObject(rawArguments) {
  try {
    const parsed = JSON.parse(String(rawArguments ?? ''))
    if (parsed !== null && typeof parsed === 'object') return parsed
  } catch { /* not JSON */ }
  return undefined
}

function canonicalJson(value) {
  if (Array.isArray(value)) return value.map(canonicalJson)
  if (value !== null && typeof value === 'object') {
    const sorted = {}
    for (const key of Object.keys(value).sort()) sorted[key] = canonicalJson(value[key])
    return sorted
  }
  return value
}

function sameJsonValue(left, right) {
  try {
    return JSON.stringify(canonicalJson(left)) === JSON.stringify(canonicalJson(right))
  } catch {
    return false
  }
}

function scanJsonEnd(text, start) {
  let depth = 0
  let inString = false
  let escaped = false
  for (let index = start; index < text.length; index += 1) {
    const character = text[index]
    if (inString) {
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') inString = false
      continue
    }
    if (character === '"') {
      inString = true
      continue
    }
    if (character === '{' || character === '[') depth += 1
    else if (character === '}' || character === ']') {
      depth -= 1
      if (depth === 0) return index + 1
    }
  }
  return -1
}

function findMatchingJsonAfterToolName(reason, toolName, rawArguments) {
  const expected = parseObject(rawArguments)
  if (!toolName || expected === undefined) return null
  let from = 0
  while (from < reason.length) {
    const index = reason.indexOf(toolName, from)
    if (index < 0) break
    const previous = index > 0 ? reason[index - 1] : ''
    if (previous && /[A-Za-z0-9_]/.test(previous)) {
      from = index + toolName.length
      continue
    }
    let cursor = index + toolName.length
    while (cursor < reason.length && /\s/.test(reason[cursor])) cursor += 1
    const open = reason[cursor]
    if (open === '{' || open === '[') {
      const end = scanJsonEnd(reason, cursor)
      if (end > cursor) {
        try {
          const found = JSON.parse(reason.slice(cursor, end))
          if (sameJsonValue(found, expected)) return { start: index, end }
        } catch { /* keep scanning */ }
      }
    }
    from = index + toolName.length
  }
  return null
}

function removeRange(reason, start, end) {
  if (end < reason.length && (reason[end] === '.' || reason[end] === '。')) end += 1
  while (end < reason.length && /\s/.test(reason[end])) end += 1
  let before = reason.slice(0, start).replace(/[ \t]+$/, '')
  const after = reason.slice(end).replace(/^[ \t]+/, '')
  if (after.length > 0) {
    const last = before.length > 0 ? before[before.length - 1] : ''
    const first = after[0]
    if (last === ':' && /[A-Za-z0-9]/.test(first)) before += ' '
    else if (/[A-Za-z0-9]/.test(last) && /[A-Za-z0-9]/.test(first)) before += ' '
  }
  return `${before}${after}`.trim()
}

/**
 * Remove the tool name + JSON arguments that some tools embed in their
 * approval justification when those arguments are rendered separately as the
 * card's code detail. Returns the original text when no matching group exists.
 */
export function removeDuplicatedToolArguments(reason, toolName, rawArguments) {
  if (typeof reason !== 'string' || !reason.trim()) return reason
  const tool = typeof toolName === 'string' ? toolName : ''
  for (const candidate of jsonCandidates(rawArguments)) {
    const index = reason.indexOf(candidate)
    if (index < 0) continue

    let start = index
    if (tool) {
      let tokenEnd = index
      while (tokenEnd > 0 && /\s/.test(reason[tokenEnd - 1])) tokenEnd -= 1
      if (reason.slice(0, tokenEnd).endsWith(tool)) {
        const toolStart = tokenEnd - tool.length
        const previous = toolStart > 0 ? reason[toolStart - 1] : ''
        if (!previous || !/[A-Za-z0-9_]/.test(previous)) start = toolStart
      }
    }

    let end = index + candidate.length
    if (end < reason.length && (reason[end] === '.' || reason[end] === '。')) end += 1
    return removeRange(reason, start, end)
  }
  const structural = findMatchingJsonAfterToolName(reason, tool, rawArguments)
  if (structural) return removeRange(reason, structural.start, structural.end)
  return reason
}
