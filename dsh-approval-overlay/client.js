window.__ModuleLoader__.load({
  id: 'dsh-approval-overlay',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement

    const NS = 'approvalOverlaySettings'
    const ENTRY_ID = 'dsh-approval-overlay'
    const SLOT_KEY = 'dsh-approval-overlay#dsh-approval-overlay'
    const MODES = ['manual', 'computer', 'all']
    const DESKTOP_MARKERS = ['data-windows-titlebar']

    const CSS = `
.dsh-approval-mode-settings {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  line-height: 22px;
}
.dsh-approval-mode-copy { display: flex; flex-direction: column; gap: 4px; }
.dsh-approval-mode-title { margin: 0; font-size: 15px; line-height: 24px; font-weight: 600; }
.dsh-approval-mode-description { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dsh-approval-mode-fieldset { border: 0; margin: 0; padding: 0; min-inline-size: 0; display: flex; flex-direction: column; gap: 8px; }
.dsh-approval-mode-legend { padding: 0; margin: 0 0 2px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dsh-approval-mode-option {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 14px 16px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
  cursor: pointer;
}
.dsh-approval-mode-option:hover { border-color: var(--dsw-alias-border-l2); }
.dsh-approval-mode-option.is-selected { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-2); }
.dsh-approval-mode-option.is-disabled { cursor: default; opacity: 0.62; }
.dsh-approval-mode-radio {
  appearance: auto;
  flex: none;
  width: 16px;
  height: 16px;
  margin: 3px 0 0;
  accent-color: var(--dsw-alias-brand-primary);
}
.dsh-approval-mode-option-body { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
.dsh-approval-mode-option-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.dsh-approval-mode-option-label { color: var(--dsw-alias-label-primary); font-size: 14px; line-height: 22px; font-weight: 500; }
.dsh-approval-mode-current {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 18px;
}
.dsh-approval-mode-option-desc { color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dsh-approval-mode-status { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
.dsh-approval-mode-status.is-error { color: var(--dsw-alias-state-error-primary); }
.dsh-approval-mode-status.is-success { color: var(--dsw-alias-state-success-primary); }
.dsh-approval-mode-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.dsh-approval-mode-button {
  height: 36px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: 12px;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.dsh-approval-mode-button:disabled { cursor: default; opacity: 0.5; }
.dsh-approval-mode-button.is-secondary { border-color: var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-primary); }
.dsh-approval-mode-button.is-secondary:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.dsh-approval-mode-button.is-primary { background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-base); }
.dsh-approval-mode-button.is-primary:hover:not(:disabled) { opacity: 0.88; }
.dsh-approval-mode-button:focus-visible, .dsh-approval-mode-option:focus-within { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.dsh-approval-mode-risk-backdrop {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 32%, transparent);
}
.dsh-approval-mode-risk-dialog {
  box-sizing: border-box;
  width: min(560px, 100%);
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 24px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 16px;
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 20px 60px color-mix(in srgb, var(--dsw-alias-label-primary) 20%, transparent);
  font-size: 14px;
  line-height: 22px;
}
.dsh-approval-mode-risk-dialog:focus { outline: none; }
.dsh-approval-mode-risk-title { margin: 0 0 12px; font-size: 15px; line-height: 24px; font-weight: 600; }
.dsh-approval-mode-risk-lead {
  margin: 0 0 12px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-state-warn-primary);
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent);
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  line-height: 22px;
}
.dsh-approval-mode-risk-list { display: flex; flex-direction: column; gap: 8px; margin: 0 0 20px; padding-left: 20px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dsh-approval-mode-code { font-family: Consolas, monospace; }
.dsh-approval-composer {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  min-width: 0;
}
button.dsh-approval-composer-trigger {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  max-width: 100%;
  padding: 0 6px;
  margin: 0;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 18px;
  white-space: nowrap;
  cursor: pointer;
}
button.dsh-approval-composer-trigger:hover:not(:disabled),
button.dsh-approval-composer-trigger[aria-expanded="true"]:not(:disabled) {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
button.dsh-approval-composer-trigger:disabled {
  cursor: default;
  opacity: 0.56;
}
button.dsh-approval-composer-trigger.is-computer {
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 32%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent);
  color: var(--dsw-alias-label-primary);
}
button.dsh-approval-composer-trigger.is-all {
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 32%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent);
  color: var(--dsw-alias-label-primary);
}
.dsh-approval-composer-trigger-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dsh-approval-composer-dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--dsw-alias-state-idle-primary);
}
.dsh-approval-composer-dot.is-computer { background: var(--dsw-alias-state-warn-primary); }
.dsh-approval-composer-dot.is-all { background: var(--dsw-alias-state-warn-primary); }
.dsh-approval-composer-chevron { flex: none; opacity: 0.8; }
button.dsh-approval-composer-trigger:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.dsh-approval-composer-menu {
  position: fixed;
  z-index: 9990;
  box-sizing: border-box;
  width: min(320px, calc(100vw - 16px));
  padding: 6px;
  overflow-y: auto;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 12px;
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 12px 32px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent);
  font-size: 13px;
  line-height: 18px;
}
.dsh-approval-composer-list { display: flex; flex-direction: column; gap: 2px; }
.dsh-approval-composer-item {
  appearance: none;
  box-sizing: border-box;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  margin: 0;
  padding: 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.dsh-approval-composer-item:hover:not([aria-disabled="true"]) { background: var(--dsw-alias-bg-layer-2); }
.dsh-approval-composer-item[aria-checked="true"] { background: var(--dsw-alias-bg-layer-2); }
.dsh-approval-composer-item[aria-disabled="true"] { cursor: default; opacity: 0.56; }
.dsh-approval-composer-item:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.dsh-approval-composer-check {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 18px;
  color: var(--dsw-alias-brand-primary);
}
.dsh-approval-composer-item-body { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: 2px; }
.dsh-approval-composer-item-head { display: flex; align-items: center; gap: 6px; }
.dsh-approval-composer-item-label { font-size: 13px; font-weight: 600; line-height: 18px; }
.dsh-approval-composer-item-desc { color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 19px; }
.dsh-approval-composer-menu-note {
  margin: 4px 8px 2px;
  padding-top: 6px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 19px;
}
.dsh-approval-composer-menu-error {
  margin: 4px 8px 2px;
  color: var(--dsw-alias-state-error-primary);
  font-size: 13px;
  line-height: 19px;
}
`

    const zh = {
      title: '审批处理模式',
      description: '半手动审批和自动审批只会对 DSH 本次发起的工具权限审批返回“允许一次”，不修改全局安全策略、profile、沙箱策略或默认权限，也不会开启“同类都允许”。',
      legend: '选择一种模式（互斥）',
      'mode.manual': '手动审批',
      'mode.manual.desc': '所有权限审批、确认弹窗都按正常人工流程处理；不自动允许新的审批。你明确开启过的“同类都允许”仍按原行为生效。',
      'mode.computer': '半手动审批',
      'mode.computer.desc': '仅当同一个根任务（含子任务）正在执行已识别的电脑操控工具时，自动允许当前这次一次性工具审批；其余时间和其他任务仍为手动。选中状态会保留，操控结束后立即回到手动。',
      'mode.all': '自动审批',
      'mode.all.desc': '所有一次性工具权限审批都自动允许；普通选项、澄清问题、方案选择和 CUA 会话授权仍由你人工处理。',
      'mode.current': '当前',
      'summary.manual': '手动审批',
      'summary.computer': '半手动审批',
      'summary.all': '自动审批',
      'menu.manual.desc': '所有权限审批都由你人工处理',
      'menu.computer.desc': '仅在电脑自动操作中自动审批，其余时间手动',
      'menu.all.desc': '所有一次性工具权限审批自动允许，仅对当前请求生效',
      'short.manual': '手动',
      'short.computer': '半手动',
      'short.all': '自动',
      'composer.global': '全局设置，所有会话共用',
      'composer.triggerTitle': '审批处理模式（全局设置）',
      'trigger.label': '审批处理模式：{mode}（全局设置，所有会话共用）',
      'composer.loading': '审批模式加载中…',
      'composer.unavailable': '审批模式不可用',
      loading: '正在读取配置…',
      unavailable: '当前 DSH 无法读取此插件的配置。',
      readonly: '当前配置由更高层锁定，无法修改。',
      saved: '已切换，切换后到达的请求立即生效。',
      saveFailed: '保存失败，模式未切换。',
      'risk.title': '确认切换到“{mode}”？',
      'risk.lead': '半手动审批和自动审批可能自动允许包含 danger-full-access 等高危权限的一次性工具审批。',
      'risk.scope': '自动允许只等价于点击本次审批的“允许一次”。它不会修改 DSH 全局安全策略、profile、沙箱策略或默认权限，不会开启“同类都允许”，也不会绕过 DSH 自身的权限检查。',
      'risk.cua': 'CUA 应用授权、系统键鼠授权，以及普通选项、澄清问题和方案选择仍会等待你人工处理。',
      'risk.computer': '半手动审批仅在当前任务正在执行电脑操控时自动允许；工具调用结束或你切回手动后立即停止。',
      'risk.all': '自动审批会允许所有一次性工具权限审批。',
      'risk.indicator': '半手动审批或自动审批选中期间，可以在聊天输入框的模式入口或插件详情页切回手动；切换只影响之后到达的请求。',
      'risk.global': '这是全局设置，切换后对所有会话生效。',
      'risk.cancel': '取消',
      'risk.confirm': '确认启用',
      'risk.saving': '正在切换…',
    }

    const en = {
      title: 'Approval handling mode',
      description: 'Semi-manual approval and auto approval only answer DSH tool-approval requests for the current request with “Allow once”. They do not change global security policy, profile, sandbox settings, or default permissions, and they do not enable “Allow same type”.',
      legend: 'Choose one mode (mutually exclusive)',
      'mode.manual': 'Manual approval',
      'mode.manual.desc': 'Permission approvals and confirmation dialogs use the normal human flow; no new approval is answered automatically. “Allow same type” grants that you explicitly enabled keep their existing behavior.',
      'mode.computer': 'Semi-manual approval',
      'mode.computer.desc': 'While the same root task (including its subtasks) is running a recognized computer-use tool, allow the current one-shot tool approval automatically. Other times and tasks stay manual. The selection is retained, and control returns to manual immediately when the computer-use call ends.',
      'mode.all': 'Auto approval',
      'mode.all.desc': 'All one-shot tool permission approvals are allowed automatically. Ordinary choices, clarification questions, plan selections, and CUA session grants still wait for you.',
      'mode.current': 'Current',
      'summary.manual': 'Manual approval',
      'summary.computer': 'Semi-manual approval',
      'summary.all': 'Auto approval',
      'menu.manual.desc': 'You handle every permission approval manually',
      'menu.computer.desc': 'Auto-approve only while controlling the computer; manual otherwise',
      'menu.all.desc': 'Auto-approve all one-shot tool permission approvals for the current request only',
      'short.manual': 'Manual',
      'short.computer': 'Semi-manual',
      'short.all': 'Auto',
      'composer.global': 'Global setting, shared by all sessions',
      'composer.triggerTitle': 'Approval handling mode (global setting)',
      'trigger.label': 'Approval handling mode: {mode} (global setting, shared by all sessions)',
      'composer.loading': 'Loading approval mode…',
      'composer.unavailable': 'Approval mode unavailable',
      loading: 'Loading configuration…',
      unavailable: 'DSH cannot read this plugin configuration.',
      readonly: 'This configuration is locked by a higher layer and cannot be changed.',
      saved: 'Mode switched. Requests arriving after the switch use it immediately.',
      saveFailed: 'Save failed; the mode was not changed.',
      'risk.title': 'Switch to “{mode}”?',
      'risk.lead': 'Semi-manual approval and auto approval may automatically allow one-shot tool approvals that include high-risk permissions such as danger-full-access.',
      'risk.scope': 'Automatic allowance is equivalent to choosing “Allow once” for this request only. It does not change DSH global security policy, profile, sandbox settings, or default permissions, does not enable “Allow same type”, and does not bypass DSH permission checks.',
      'risk.cua': 'CUA app grants, system keyboard and mouse grants, ordinary choices, clarification questions, and plan selections still wait for your answer.',
      'risk.computer': 'Semi-manual approval auto-allows only while the current task is controlling the computer; automatic handling stops when the computer-use tool call ends or when you switch back to manual.',
      'risk.all': 'Auto approval will allow all one-shot tool permission approvals.',
      'risk.indicator': 'While semi-manual approval or auto approval is selected, switch back to manual from the mode control in the chat composer or the plugin settings page. Switching only affects requests that arrive afterwards.',
      'risk.global': 'This is a global setting; the change applies to all sessions.',
      'risk.cancel': 'Cancel',
      'risk.confirm': 'Enable',
      'risk.saving': 'Switching…',
    }

    function normalizeMode(value) {
      return value === 'computer' || value === 'all' ? value : 'manual'
    }

    function useConfigSnapshot(form) {
      const [snapshot, setSnapshot] = React.useState(() => form.getSnapshot())
      React.useEffect(() => {
        const update = () => setSnapshot(form.getSnapshot())
        update()
        return form.subscribe(update)
      }, [form])
      return snapshot
    }

    function modeLabel(t, mode) {
      return t(mode === 'computer' ? 'mode.computer' : mode === 'all' ? 'mode.all' : 'mode.manual')
    }

    function RiskDialog({ mode, saving, error, t, onCancel, onConfirm }) {
      const dialogRef = React.useRef(null)
      const cancelRef = React.useRef(null)
      React.useEffect(() => {
        if (cancelRef.current) cancelRef.current.focus()
      }, [])
      React.useEffect(() => {
        if (saving && dialogRef.current) dialogRef.current.focus()
      }, [saving])
      React.useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            if (!saving) onCancel()
            return
          }
          if (event.key !== 'Tab' || !dialogRef.current) return
          const buttons = [...dialogRef.current.querySelectorAll('button:not([disabled])')]
          if (buttons.length === 0) {
            event.preventDefault()
            dialogRef.current.focus()
            return
          }
          const first = buttons[0]
          const last = buttons[buttons.length - 1]
          const active = document.activeElement
          if (!buttons.includes(active)) {
            event.preventDefault()
            if (event.shiftKey) last.focus()
            else first.focus()
            return
          }
          if (event.shiftKey && active === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && active === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
      }, [saving, onCancel])
      const titleId = React.useId()
      const leadId = React.useId()
      const closeOnBackdrop = (event) => {
        if (event.target === event.currentTarget && !saving) onCancel()
      }
      return ReactDOM.createPortal(
        h('div', { className: 'dsh-approval-mode-risk-backdrop', onMouseDown: closeOnBackdrop },
          h('div', {
            className: 'dsh-approval-mode-risk-dialog',
            ref: dialogRef,
            tabIndex: -1,
            role: 'alertdialog',
            'aria-modal': 'true',
            'aria-labelledby': titleId,
            'aria-describedby': leadId,
          },
          h('h3', { id: titleId, className: 'dsh-approval-mode-risk-title' },
            t('risk.title', { mode: modeLabel(t, mode) })),
          h('p', { id: leadId, className: 'dsh-approval-mode-risk-lead' }, t('risk.lead')),
          h('ul', { className: 'dsh-approval-mode-risk-list' },
            h('li', null, t('risk.scope')),
            h('li', null, mode === 'computer' ? t('risk.computer') : t('risk.all')),
            h('li', null, t('risk.cua')),
            h('li', null, t('risk.indicator')),
            h('li', null, t('risk.global'))),
          error ? h('p', { className: 'dsh-approval-mode-status is-error', role: 'alert' }, error) : null,
          h('div', { className: 'dsh-approval-mode-actions' },
            h('button', {
              type: 'button', className: 'dsh-approval-mode-button is-secondary',
              ref: cancelRef,
              disabled: saving, onClick: onCancel,
            }, t('risk.cancel')),
            h('button', {
              type: 'button', className: 'dsh-approval-mode-button is-primary',
              disabled: saving, onClick: onConfirm,
            }, saving ? t('risk.saving') : t('risk.confirm')))),
        ),
        document.body,
      )
    }

    function SettingsPage({ view, t, configForm }) {
      const snapshot = useConfigSnapshot(configForm)
      const current = normalizeMode(snapshot?.value?.approvalMode)
      const [pending, setPending] = React.useState(null)
      const [savingMode, setSavingMode] = React.useState(null)
      const [error, setError] = React.useState('')
      const [notice, setNotice] = React.useState('')
      const restoreFocusRef = React.useRef(null)
      const writable = Boolean(snapshot?.writable)
      const busy = Boolean(savingMode)

      const save = React.useCallback(async (mode) => {
        setSavingMode(mode)
        setError('')
        setNotice('')
        try {
          const accepted = await configForm.set('approvalMode', mode)
          if (!accepted) {
            setError(t('saveFailed'))
            return false
          }
          setNotice(t('saved'))
          return true
        } catch {
          setError(t('saveFailed'))
          return false
        } finally {
          setSavingMode(null)
        }
      }, [configForm, t])

      const choose = React.useCallback((mode, source) => {
        if (busy || mode === current || !writable) return
        setError('')
        setNotice('')
        if (mode === 'manual') {
          void save('manual')
        } else {
          restoreFocusRef.current = source || null
          setPending(mode)
        }
      }, [busy, current, save, writable])

      const cancelRisk = React.useCallback(() => {
        if (busy) return
        setPending(null)
        setError('')
      }, [busy])

      const confirmRisk = React.useCallback(async () => {
        if (!pending || busy) return
        const accepted = await save(pending)
        if (accepted) setPending(null)
      }, [busy, pending, save])

      React.useEffect(() => {
        if (pending !== null || busy) return
        const target = restoreFocusRef.current
        restoreFocusRef.current = null
        if (target && typeof target.focus === 'function') target.focus()
      }, [pending, busy])

      if (view === 'summary') {
        return h('span', null, t(current === 'computer' ? 'summary.computer' : current === 'all' ? 'summary.all' : 'summary.manual'))
      }

      const disabled = !writable || busy
      if (snapshot?.status === 'loading') {
        return h('div', { className: 'dsh-approval-mode-settings' },
          h('p', { className: 'dsh-approval-mode-status' }, t('loading')))
      }
      if (snapshot?.status === 'unavailable') {
        return h('div', { className: 'dsh-approval-mode-settings' },
          h('p', { className: 'dsh-approval-mode-status is-error', role: 'alert' }, t('unavailable')))
      }

      return h('div', { className: 'dsh-approval-mode-settings' },
        h('div', { className: 'dsh-approval-mode-copy' },
          h('h3', { className: 'dsh-approval-mode-title' }, t('title')),
          h('p', { className: 'dsh-approval-mode-description' }, t('description'))),
        h('fieldset', { className: 'dsh-approval-mode-fieldset' },
          h('legend', { className: 'dsh-approval-mode-legend' }, t('legend')),
          MODES.map(mode => {
            const id = `dsh-approval-mode-${mode}`
            const descId = `${id}-desc`
            const selected = current === mode
            return h('label', {
              key: mode,
              htmlFor: id,
              className: `dsh-approval-mode-option${selected ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}`,
            },
            h('input', {
              id,
              type: 'radio',
              name: 'dsh-approval-mode',
              className: 'dsh-approval-mode-radio',
              checked: selected,
              disabled,
              'aria-describedby': descId,
              onChange: (event) => choose(mode, event.currentTarget),
            }),
            h('span', { className: 'dsh-approval-mode-option-body' },
              h('span', { className: 'dsh-approval-mode-option-head' },
                h('span', { className: 'dsh-approval-mode-option-label' }, modeLabel(t, mode)),
                selected ? h('span', { className: 'dsh-approval-mode-current' }, t('mode.current')) : null),
              h('span', { id: descId, className: 'dsh-approval-mode-option-desc' },
                t(mode === 'computer' ? 'mode.computer.desc' : mode === 'all' ? 'mode.all.desc' : 'mode.manual.desc'))))
          })),
        !writable ? h('p', { className: 'dsh-approval-mode-status', role: 'status' }, t('readonly')) : null,
        error && !pending ? h('p', { className: 'dsh-approval-mode-status is-error', role: 'alert' }, error) : null,
        notice && !pending ? h('p', { className: 'dsh-approval-mode-status is-success', role: 'status' }, notice) : null,
        pending ? h(RiskDialog, {
          mode: pending,
          saving: busy,
          error: error || null,
          t,
          onCancel: cancelRisk,
          onConfirm: confirmRisk,
        }) : null,
      )
    }

    const COMPOSER_MENU_WIDTH = 320
    const COMPOSER_VIEWPORT_PADDING = 8
    const COMPOSER_MENU_GAP = 8
    const COMPOSER_COMPACT_WIDTH = 560

    function modeTone(mode) {
      return mode === 'computer' || mode === 'all' ? mode : 'manual'
    }

    function ChevronIcon({ up }) {
      return h('svg', {
        className: 'dsh-approval-composer-chevron',
        viewBox: '0 0 16 16',
        width: 12,
        height: 12,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.5,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
      }, h('path', { d: up ? 'M3.5 10.25 8 5.75l4.5 4.5' : 'M3.5 5.75 8 10.25l4.5-4.5' }))
    }

    function CheckIcon() {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 16,
        height: 16,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.5,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
      }, h('path', { d: 'm3.25 8.25 3.25 3.25 6.25-7' }))
    }

    function ComposerModeStatus({ t, unavailable }) {
      const label = unavailable ? t('composer.unavailable') : t('composer.loading')
      return h('span', { className: 'dsh-approval-composer' },
        h('button', {
          type: 'button',
          className: 'dsh-approval-composer-trigger is-placeholder',
          disabled: true,
          'aria-label': label,
          title: label,
        },
        h('span', { className: 'dsh-approval-composer-dot', 'aria-hidden': 'true' }),
        h('span', { className: 'dsh-approval-composer-trigger-label' }, label)))
    }

    class ApprovalModeComposerBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { failed: false }
      }

      static getDerivedStateFromError() {
        return { failed: true }
      }

      componentDidCatch(error, info) {
        console.error('[dsh-approval-overlay] approval mode control failed', error, info)
      }

      render() {
        if (this.state.failed) return h(ComposerModeStatus, { t: this.props.t, unavailable: true })
        return this.props.children
      }
    }

    function ComposerModeSlot(props) {
      return h(ApprovalModeComposerBoundary, { t: props.t }, h(ComposerModeControl, props))
    }

    function ComposerModeControl({ t, configForm, sessionId }) {
      const snapshot = useConfigSnapshot(configForm)
      const current = normalizeMode(snapshot?.value?.approvalMode)
      const writable = Boolean(snapshot?.writable)
      const [open, setOpen] = React.useState(false)
      const [pending, setPending] = React.useState(null)
      const [savingMode, setSavingMode] = React.useState(null)
      const [error, setError] = React.useState('')
      const [placement, setPlacement] = React.useState(null)
      const [compact, setCompact] = React.useState(false)
      const triggerRef = React.useRef(null)
      const menuRef = React.useRef(null)
      const focusTriggerOnClose = React.useRef(false)
      const focusTriggerAfterDialog = React.useRef(false)
      const menuId = React.useId()
      const busy = Boolean(savingMode)
      const currentLabel = modeLabel(t, current)
      const visibleLabel = compact
        ? t(current === 'computer' ? 'short.computer' : current === 'all' ? 'short.all' : 'short.manual')
        : currentLabel

      const updatePosition = React.useCallback(() => {
        const trigger = triggerRef.current
        if (!trigger) return
        const triggerRect = trigger.getBoundingClientRect()
        const card = trigger.closest('[data-composer-card]')
        if (!card) {
          console.warn('[dsh-approval-overlay] composer card is unavailable; refusing to open the approval mode menu')
          setOpen(false)
          return
        }
        const cardRect = card.getBoundingClientRect()
        const viewportWidth = window.innerWidth
        const viewportHeight = window.innerHeight
        const menuWidth = Math.min(COMPOSER_MENU_WIDTH, viewportWidth - COMPOSER_VIEWPORT_PADDING * 2)
        const left = Math.max(
          COMPOSER_VIEWPORT_PADDING,
          Math.min(triggerRect.left, viewportWidth - menuWidth - COMPOSER_VIEWPORT_PADDING),
        )
        const bottom = Math.max(
          COMPOSER_VIEWPORT_PADDING,
          viewportHeight - cardRect.top + COMPOSER_MENU_GAP,
        )
        const maxHeight = Math.max(
          0,
          Math.floor(cardRect.top - COMPOSER_MENU_GAP - COMPOSER_VIEWPORT_PADDING),
        )
        setPlacement(previous => {
          if (previous && previous.left === left && previous.bottom === bottom && previous.maxHeight === maxHeight) {
            return previous
          }
          return { left, bottom, maxHeight }
        })
      }, [])

      const save = React.useCallback(async (mode) => {
        setSavingMode(mode)
        setError('')
        try {
          const accepted = await configForm.set('approvalMode', mode)
          if (!accepted) {
            setError(t('saveFailed'))
            return false
          }
          return true
        } catch {
          setError(t('saveFailed'))
          return false
        } finally {
          setSavingMode(null)
        }
      }, [configForm, t])

      const closeMenu = React.useCallback((options = {}) => {
        if (options.focus) focusTriggerOnClose.current = true
        setOpen(false)
        setError('')
      }, [])

      const choose = React.useCallback(async (mode) => {
        if (busy || !writable) return
        if (mode === current) {
          closeMenu({ focus: true })
          return
        }
        if (mode === 'manual') {
          const accepted = await save('manual')
          if (accepted) closeMenu({ focus: true })
          return
        }
        setOpen(false)
        setError('')
        setPending(mode)
      }, [busy, closeMenu, current, save, writable])

      const cancelRisk = React.useCallback(() => {
        if (busy) return
        focusTriggerAfterDialog.current = true
        setPending(null)
        setError('')
      }, [busy])

      const confirmRisk = React.useCallback(async () => {
        if (!pending || busy) return
        const accepted = await save(pending)
        if (accepted) {
          focusTriggerAfterDialog.current = true
          setPending(null)
        }
      }, [busy, pending, save])

      React.useLayoutEffect(() => {
        if (!open) {
          setPlacement(null)
          return
        }
        updatePosition()
      }, [open, updatePosition, current, sessionId])

      React.useEffect(() => {
        if (!open) return undefined
        const onPointerDown = (event) => {
          if (busy) return
          const target = event.target
          if (!(target instanceof Node)) return
          if (menuRef.current && menuRef.current.contains(target)) return
          if (triggerRef.current && triggerRef.current.contains(target)) return
          setOpen(false)
          setError('')
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          if (busy) return
          focusTriggerOnClose.current = true
          setOpen(false)
          setError('')
        }
        const onWindowBlur = () => {
          if (busy) return
          setOpen(false)
          setError('')
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        window.addEventListener('blur', onWindowBlur)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
          window.removeEventListener('blur', onWindowBlur)
        }
      }, [open, busy])

      React.useEffect(() => {
        if (!open) return undefined
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => updatePosition()) : null
        if (observer) {
          if (triggerRef.current) observer.observe(triggerRef.current)
          const card = triggerRef.current?.closest('[data-composer-card]')
          if (card) observer.observe(card)
        }
        window.addEventListener('resize', updatePosition)
        window.addEventListener('scroll', updatePosition, true)
        const visualViewport = window.visualViewport
        if (visualViewport) visualViewport.addEventListener('resize', updatePosition)
        return () => {
          if (observer) observer.disconnect()
          window.removeEventListener('resize', updatePosition)
          window.removeEventListener('scroll', updatePosition, true)
          if (visualViewport) visualViewport.removeEventListener('resize', updatePosition)
        }
      }, [open, updatePosition])

      React.useEffect(() => {
        if (!open) return
        const menu = menuRef.current
        if (!menu) return
        const target = menu.querySelector('[role="menuitemradio"][aria-checked="true"]')
          || menu.querySelector('[role="menuitemradio"]')
        if (target && typeof target.focus === 'function') target.focus()
      }, [open])

      React.useEffect(() => {
        if (!open && focusTriggerOnClose.current) {
          focusTriggerOnClose.current = false
          if (triggerRef.current) triggerRef.current.focus()
        }
      }, [open])

      React.useEffect(() => {
        if (pending === null && focusTriggerAfterDialog.current) {
          focusTriggerAfterDialog.current = false
          if (triggerRef.current) triggerRef.current.focus()
        }
      }, [pending])

      React.useEffect(() => {
        setOpen(false)
        setError('')
      }, [sessionId])

      React.useEffect(() => {
        if (!writable) setOpen(false)
      }, [writable])

      React.useEffect(() => {
        const trigger = triggerRef.current
        if (!trigger) return undefined
        const card = trigger.closest('[data-composer-card]')
        if (!card) return undefined
        const measure = () => setCompact(card.getBoundingClientRect().width < COMPOSER_COMPACT_WIDTH)
        measure()
        if (typeof ResizeObserver === 'function') {
          const observer = new ResizeObserver(measure)
          observer.observe(card)
          return () => observer.disconnect()
        }
        window.addEventListener('resize', measure)
        return () => window.removeEventListener('resize', measure)
      }, [sessionId, snapshot?.status])

      if (snapshot?.status === 'loading' || snapshot?.status === 'unavailable') {
        return h(ComposerModeStatus, { t, unavailable: snapshot?.status === 'unavailable' })
      }

      const onMenuKeyDown = (event) => {
        if (event.key === 'Tab') {
          event.preventDefault()
          if (busy) return
          focusTriggerOnClose.current = true
          setOpen(false)
          setError('')
          return
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
        const menu = menuRef.current
        if (!menu) return
        const items = [...menu.querySelectorAll('[role="menuitemradio"]')]
          .filter(item => item.getAttribute('aria-disabled') !== 'true')
        if (items.length === 0) return
        event.preventDefault()
        const index = items.indexOf(document.activeElement)
        let next = index
        if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % items.length
        else if (event.key === 'ArrowUp') next = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length
        else if (event.key === 'Home') next = 0
        else if (event.key === 'End') next = items.length - 1
        if (items[next]) items[next].focus()
      }

      const onMenuBlur = (event) => {
        if (busy) return
        const next = event.relatedTarget
        if (!next) return
        if (menuRef.current?.contains(next) || triggerRef.current?.contains(next)) return
        setOpen(false)
        setError('')
      }

      const items = MODES.map(mode => {
        const selected = mode === current
        const descriptionId = `${menuId}-${mode}-desc`
        return h('button', {
          key: mode,
          type: 'button',
          role: 'menuitemradio',
          'aria-checked': selected,
          'aria-label': modeLabel(t, mode),
          'aria-describedby': descriptionId,
          'aria-disabled': busy ? 'true' : undefined,
          className: `dsh-approval-composer-item is-${mode}`,
          onClick: () => { if (!busy) void choose(mode) },
        },
        h('span', { className: 'dsh-approval-composer-check', 'aria-hidden': 'true' },
          selected ? h(CheckIcon) : null),
        h('span', { className: 'dsh-approval-composer-item-body' },
          h('span', { className: 'dsh-approval-composer-item-head' },
            h('span', { className: 'dsh-approval-composer-item-label' }, modeLabel(t, mode)),
            h('span', { className: `dsh-approval-composer-dot is-${mode}`, 'aria-hidden': 'true' })),
          h('span', { id: descriptionId, className: 'dsh-approval-composer-item-desc' },
            t(`menu.${mode}.desc`))))
      })

      const menu = open
        ? ReactDOM.createPortal(
          h('div', {
            ref: menuRef,
            className: 'dsh-approval-composer-menu',
            style: {
              left: placement ? placement.left : 0,
              bottom: placement ? placement.bottom : 0,
              maxHeight: placement ? placement.maxHeight : 'calc(100vh - 16px)',
              visibility: placement ? 'visible' : 'hidden',
            },
            onBlur: onMenuBlur,
          },
          h('div', {
            id: menuId,
            className: 'dsh-approval-composer-list',
            role: 'menu',
            'aria-label': t('title'),
            'aria-orientation': 'vertical',
            onKeyDown: onMenuKeyDown,
          }, items),
          h('div', { className: 'dsh-approval-composer-menu-note' }, t('composer.global')),
          error ? h('div', { className: 'dsh-approval-composer-menu-error', role: 'alert' }, error) : null),
          document.body,
        )
        : null

      return h(React.Fragment, null,
        h('span', { className: 'dsh-approval-composer' },
          h('button', {
            ref: triggerRef,
            type: 'button',
            className: `dsh-approval-composer-trigger is-${modeTone(current)}`,
            'aria-haspopup': 'menu',
            'aria-expanded': open,
            'aria-controls': open ? menuId : undefined,
            'aria-label': t('trigger.label', { mode: currentLabel }),
            'aria-busy': busy,
            disabled: !writable || busy,
            title: !writable ? t('readonly') : t('composer.triggerTitle'),
            onClick: () => {
              if (busy || !writable) return
              setOpen(value => !value)
            },
            onKeyDown: (event) => {
              if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
              if (busy || !writable || open) return
              event.preventDefault()
              setOpen(true)
            },
          },
          h('span', { className: `dsh-approval-composer-dot is-${modeTone(current)}`, 'aria-hidden': 'true' }),
          h('span', { className: 'dsh-approval-composer-trigger-label' }, visibleLabel),
          h(ChevronIcon, { up: open })),
        ),
        menu,
        pending ? h(RiskDialog, {
          mode: pending,
          saving: busy,
          error: error || null,
          t,
          onCancel: cancelRisk,
          onConfirm: confirmRisk,
        }) : null,
      )
    }

    function isDesktopWindow() {
      if (DESKTOP_MARKERS.some(marker => document.documentElement.hasAttribute(marker))) return true
      return /Electron/i.test(navigator.userAgent || '')
    }

    function randomClientId() {
      try {
        if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
          return globalThis.crypto.randomUUID()
        }
      } catch { /* fall back to a time-based id */ }
      return `dsh-overlay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
    }

    function presenceDescriptor() {
      const textCodec = {
        mode: 'strict',
        typeSymbol: 'dsh-approval-overlay#Presence',
        create: () => ({ parse: value => value }),
        jsonSchema: { type: 'object', additionalProperties: true },
      }
      return {
        id: 'dsh-approval-overlay/approvalOverlayBridge/presence',
        service: 'approvalOverlayBridge',
        namespace: 'approvalOverlayBridge',
        method: 'presence',
        parameters: [{
          name: 'payload',
          wire: 'payload',
          source: 'json',
          codec: textCodec,
        }],
        result: textCodec,
        invocation: { kind: 'direct' },
      }
    }

    return {
      inject: ['slots', 'locale', 'configForms', 'remote', 'typert', 'uiSession', 'layout', 'uiWorkspace'],
      apply(ctx) {
        try {
          const form = ctx.configForms.get(ENTRY_ID)

          ctx.effect(() => ctx.locale.register(NS, { zh, en }))
          ctx.effect(() => {
            const style = document.createElement('style')
            style.setAttribute('data-dsh-approval-overlay-settings', '')
            style.textContent = CSS
            document.head.appendChild(style)
            return () => { style.remove() }
          })

          ctx.effect(() => ctx.configForms.whileServed([ENTRY_ID], () => ctx.slots.inject(
            'plugins.row.config',
            () => ctx.slots.register({
              name: 'plugins.row.config',
              key: SLOT_KEY,
              locale: NS,
              inject: () => ({ configForm: form }),
            }, SettingsPage),
          )))
          try {
            ctx.effect(() => ctx.configForms.whileServed([ENTRY_ID], () => ctx.slots.inject(
              'conversation.input.left',
              () => ctx.slots.register({
                name: 'conversation.input.left',
                id: 'dsh-approval-overlay-mode-v2',
                order: -10,
                locale: NS,
                inject: () => ({ configForm: form }),
              }, ComposerModeSlot),
            )))
          } catch (error) {
            console.warn('[dsh-approval-overlay] composer mode control unavailable', error)
          }
        } catch (error) {
          console.warn('[dsh-approval-overlay] settings page unavailable', error)
        }

        if (!isDesktopWindow()) return

        let active = true
        let sending = false
        let queued = false
        let pollTimer = null
        let reportedPresenceError = false
        let unmountRemote = null
        const clientId = randomClientId()
        const unsubscribe = []
        let bridgeKey = null

        // DSH 0.4 names associated services `remote:<namespace>` (it still
        // accepts the old dotted key for now); DSH 0.3 only knows the dotted
        // form. Try both and remember whichever one this host understands.
        const getBridgeNamespace = () => {
          const keys = bridgeKey ? [bridgeKey] : ['remote:approvalOverlayBridge', 'remote.approvalOverlayBridge']
          for (const key of keys) {
            try {
              const namespace = ctx.get(key)
              if (namespace && typeof namespace.presence === 'function') {
                bridgeKey = key
                return namespace
              }
            } catch { /* this DSH version does not know this key spelling */ }
          }
          return null
        }

        const readPresence = () => {
          let activeSessionId = null
          try {
            const current = ctx.uiSession.adapter.current.getSnapshot()
            activeSessionId = current && typeof current.key === 'string' ? current.key : null
          } catch { activeSessionId = null }
          let activePanelId = null
          try {
            const info = ctx.layout.panelInfo.getSnapshot()
            activePanelId = info && info.activePanelId !== null && info.activePanelId !== undefined
              ? String(info.activePanelId)
              : null
          } catch { activePanelId = null }
          return {
            clientId,
            desktop: true,
            visible: document.visibilityState === 'visible',
            focused: typeof document.hasFocus === 'function' ? document.hasFocus() : false,
            activeSessionId,
            activePanelId,
          }
        }

        const handleCommand = async (command) => {
          if (!command || command.type !== 'view' || !command.sessionId) return
          try {
            if (ctx.layout && typeof ctx.layout.selectPanel === 'function') ctx.layout.selectPanel(null)
            if (ctx.uiWorkspace && typeof ctx.uiWorkspace.openSession === 'function') {
              ctx.uiWorkspace.openSession(command.sessionId)
            }
            if (command.callId && typeof ctx.get === 'function') {
              await new Promise(resolve => setTimeout(resolve, 90))
              const panels = ctx.get('userQuestionPanels')
              if (panels && typeof panels.reveal === 'function') {
                try { panels.reveal(command.sessionId, command.callId) } catch { /* card may be gone */ }
              }
            }
          } catch (error) {
            console.warn('[dsh-approval-overlay] could not open the requested task', error)
          }
        }

        const sendPresence = async () => {
          if (!active) return
          if (sending) {
            queued = true
            return
          }
          sending = true
          try {
            // The namespace is installed by our own $mount above, so it is not
            // in this plugin's inject list. Read it by key rather than through
            // ctx.remote, whose generated properties are injection-gated.
            const namespace = getBridgeNamespace()
            if (!namespace) {
              throw new Error('approvalOverlayBridge namespace is unavailable')
            }
            const result = await namespace.presence(readPresence())
            if (!result || result.ok !== true) {
              if (!reportedPresenceError) {
                reportedPresenceError = true
                const failure = result && result.error
                console.warn('[dsh-approval-overlay] presence update was rejected', failure && {
                  code: failure.code,
                  message: failure.message,
                } || result)
              }
              return
            }
            if (result && result.ok === true && result.value && result.value.command) {
              await handleCommand(result.value.command)
              queued = true
            }
          } catch (error) {
            if (!reportedPresenceError) {
              reportedPresenceError = true
              console.warn('[dsh-approval-overlay] presence channel is unavailable', error)
            }
            // The Host may be reloading or the Remote may not be mounted yet;
            // the next poll recovers without affecting the native UI.
          } finally {
            sending = false
            if (queued && active) {
              queued = false
              void sendPresence()
            }
          }
        }

        const mount = async () => {
          let unmount
          try {
            unmount = await ctx.remote.$mount({
              package: 'dsh-approval-overlay',
              descriptors: [presenceDescriptor()],
            })
          } catch (error) {
            console.warn('[dsh-approval-overlay] presence channel unavailable', error)
            return
          }
          if (!active) {
            if (typeof unmount === 'function') {
              try { await unmount() } catch { /* already disposed */ }
            }
            return
          }
          unmountRemote = unmount
          try {
            unsubscribe.push(ctx.uiSession.adapter.current.subscribe(() => { void sendPresence() }))
            unsubscribe.push(ctx.layout.panelInfo.subscribe(() => { void sendPresence() }))
          } catch { /* presence polling still works */ }
          for (const event of ['focus', 'blur', 'visibilitychange', 'pageshow']) {
            const listener = () => { void sendPresence() }
            window.addEventListener(event, listener)
            unsubscribe.push(() => window.removeEventListener(event, listener))
          }
          await sendPresence()
          pollTimer = setInterval(() => { void sendPresence() }, 750)
        }
        void mount()

        ctx.effect(() => () => {
          active = false
          if (pollTimer) clearInterval(pollTimer)
          for (const dispose of unsubscribe) {
            try { dispose() } catch { /* ignore */ }
          }
          unsubscribe.length = 0
          const unmount = unmountRemote
          unmountRemote = null
          if (typeof unmount === 'function') {
            try { void Promise.resolve(unmount()).catch(() => {}) } catch { /* ignore */ }
          }
        })
      },
    }
  },
})

// The module's body remains side-effect free; activation happens in apply().
