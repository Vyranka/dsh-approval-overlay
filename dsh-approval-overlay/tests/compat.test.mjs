import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
assert.equal(manifest.engines.dsh, '>=0.2.2-rc.1 <0.5.0-0')
console.log('PASS engines range spans DSH 0.2.2-rc.1 through 0.4.x')

let loadedModule = null
const previousWindow = globalThis.window
const previousDocument = globalThis.document
const previousSetInterval = globalThis.setInterval
const previousClearInterval = globalThis.clearInterval
const previousWarn = console.warn

const fakeDocument = {
  visibilityState: 'visible',
  hasFocus: () => true,
  activeElement: null,
  documentElement: { hasAttribute: name => name === 'data-windows-titlebar' },
  head: { appendChild() {} },
  body: { appendChild() {}, removeChild() {} },
  createElement: () => ({ setAttribute() {}, remove() {}, style: {}, textContent: '' }),
  addEventListener() {},
  removeEventListener() {},
  querySelector: () => null,
  getElementById: () => null,
}

const fakeWindow = {
  __ModuleLoader__: { load(module) { loadedModule = module } },
  addEventListener() {},
  removeEventListener() {},
  innerWidth: 1280,
  innerHeight: 800,
}

try {
  globalThis.window = fakeWindow
  globalThis.document = fakeDocument
  globalThis.setInterval = () => 0
  globalThis.clearInterval = () => {}
  console.warn = () => {}

  await import('../client.js')
  assert.equal(loadedModule && loadedModule.id, 'dsh-approval-overlay')

  const React = {
    Component: class {},
    Fragment: {},
    createElement() {},
    useCallback: callback => callback,
    useEffect() {},
    useId: () => 'test',
    useLayoutEffect() {},
    useMemo: callback => callback(),
    useRef: () => ({ current: null }),
    useState: value => [typeof value === 'function' ? value() : value, () => {}],
  }
  const ReactDOM = { createPortal() {} }
  const client = loadedModule.factory((id) => {
    if (id === 'react') return React
    if (id === 'react-dom') return ReactDOM
    throw new Error(`unexpected client module: ${id}`)
  })

  function makeContext(get) {
    const disposers = []
    return {
      effect(callback) {
        const dispose = callback()
        if (typeof dispose === 'function') disposers.push(dispose)
        return () => {}
      },
      locale: { register: () => () => {} },
      configForms: {
        get: () => ({ getSnapshot: () => ({}), subscribe: () => () => {} }),
        whileServed: (_entries, callback) => {
          callback()
          return () => {}
        },
      },
      slots: {
        inject: (_hole, callback) => {
          callback()
          return () => {}
        },
        register: () => () => {},
      },
      remote: { $mount: async () => () => {} },
      uiSession: {
        adapter: {
          current: {
            getSnapshot: () => ({}),
            subscribe: () => () => {},
          },
        },
      },
      layout: {
        selectPanel() {},
        panelInfo: {
          getSnapshot: () => ({ activePanelId: null }),
          subscribe: () => () => {},
        },
      },
      get,
      dispose() {
        for (const dispose of disposers) dispose()
      },
    }
  }

  async function activate(label, lookup) {
    const presenceCalls = []
    const keysTried = []
    const bridge = {
      presence(payload) {
        presenceCalls.push(payload)
        return Promise.resolve({ ok: true, value: {} })
      },
    }
    const ctx = makeContext((key) => {
      keysTried.push(key)
      const result = lookup(key)
      if (result === 'throw') throw new Error(`unknown service key ${key}`)
      return result === 'bridge' ? bridge : undefined
    })
    client.apply(ctx)
    await new Promise(resolve => setTimeout(resolve, 30))
    assert.ok(presenceCalls.length > 0, `${label}: presence should be sent`)
    assert.equal(presenceCalls[0].desktop, true, `${label}: presence should be marked desktop`)
    ctx.dispose()
    return keysTried
  }

  let keys = await activate('0.4 colon key', key => (
    key === 'remote:approvalOverlayBridge' || key === 'remote.approvalOverlayBridge' ? 'bridge' : undefined
  ))
  assert.ok(keys.includes('remote:approvalOverlayBridge'))

  keys = await activate('0.3 dotted key', key => (
    key === 'remote.approvalOverlayBridge' ? 'bridge' : undefined
  ))
  assert.ok(keys.includes('remote:approvalOverlayBridge'))
  assert.ok(keys.includes('remote.approvalOverlayBridge'))

  keys = await activate('0.3 dotted key with throwing colon lookup', (key) => {
    if (key === 'remote:approvalOverlayBridge') return 'throw'
    return key === 'remote.approvalOverlayBridge' ? 'bridge' : undefined
  })
  assert.ok(keys.includes('remote:approvalOverlayBridge'))
  assert.ok(keys.includes('remote.approvalOverlayBridge'))

  console.log('PASS remote bridge works with DSH 0.4 colon key and DSH 0.3 dotted key')
} finally {
  globalThis.window = previousWindow
  globalThis.document = previousDocument
  globalThis.setInterval = previousSetInterval
  globalThis.clearInterval = previousClearInterval
  console.warn = previousWarn
}
