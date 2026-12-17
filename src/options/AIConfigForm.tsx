import { Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { requestTranslate } from '../shared/messages'
import { updateSettings, type OpenAIConfig, type Settings } from '../shared/settings'

type Status = { kind: 'idle' } | { kind: 'testing' } | { kind: 'ok'; sample: string } | { kind: 'error'; message: string }

function originPattern(baseUrl: string) {
  const url = new URL(baseUrl)
  return `${url.protocol}//${url.host}/*`
}

export function AIConfigForm({ settings }: { settings: Settings }) {
  const [draft, setDraft] = useState<OpenAIConfig>(settings.openai)
  const [showKey, setShowKey] = useState(false)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })

  const set = (patch: Partial<OpenAIConfig>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setStatus({ kind: 'idle' })
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const config = { ...draft, baseUrl: draft.baseUrl.trim(), model: draft.model.trim(), apiKey: draft.apiKey.trim() }
    let pattern: string
    try {
      pattern = originPattern(config.baseUrl)
    } catch {
      setStatus({ kind: 'error', message: '接口地址格式不对，应该类似 https://api.openai.com/v1' })
      return
    }
    const granted = await chrome.permissions.request({ origins: [pattern] })
    if (!granted) {
      setStatus({ kind: 'error', message: '没有获得访问该接口地址的权限，Bilingo 无法调用它' })
      return
    }
    setStatus({ kind: 'testing' })
    await updateSettings({ openai: config, engine: 'openai' })
    try {
      const [r] = await requestTranslate(['Hello, nice to meet you.'], settings.targetLang)
      setStatus({ kind: 'ok', sample: r.text })
    } catch (err) {
      setStatus({ kind: 'error', message: err instanceof Error ? err.message : String(err) })
    }
  }

  return (
    <form className="panel ai-form" onSubmit={submit}>
      <div className="form-field">
        <label htmlFor="base-url">接口地址</label>
        <input
          id="base-url"
          type="url"
          required
          placeholder="https://api.openai.com/v1"
          value={draft.baseUrl}
          onChange={(e) => set({ baseUrl: e.target.value })}
        />
        <span className="field-hint">填到 /v1 为止，Bilingo 会请求其下的 /chat/completions</span>
      </div>
      <div className="form-field">
        <label htmlFor="api-key">API Key</label>
        <div className="input-with-btn">
          <input
            id="api-key"
            type={showKey ? 'text' : 'password'}
            required
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-..."
            value={draft.apiKey}
            onChange={(e) => set({ apiKey: e.target.value })}
          />
          <button
            type="button"
            className="icon-btn"
            aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
            onClick={() => setShowKey((v) => !v)}
          >
            {showKey ? <EyeOff size={16} strokeWidth={1.8} /> : <Eye size={16} strokeWidth={1.8} />}
          </button>
        </div>
        <span className="field-hint">只保存在本机浏览器里</span>
      </div>
      <div className="form-field">
        <label htmlFor="model">模型</label>
        <input
          id="model"
          required
          spellCheck={false}
          placeholder="例如 deepseek-chat"
          value={draft.model}
          onChange={(e) => set({ model: e.target.value })}
        />
      </div>
      <div className="form-actions">
        <button type="submit" className="solid-btn" disabled={status.kind === 'testing'}>
          {status.kind === 'testing' && <LoaderCircle size={15} className="spin" aria-hidden="true" />}
          保存并测试
        </button>
        <span className="form-status" data-kind={status.kind} aria-live="polite">
          {status.kind === 'testing' && '正在测试…'}
          {status.kind === 'ok' && `可以使用：“${status.sample}”`}
          {status.kind === 'error' && status.message}
        </span>
      </div>
    </form>
  )
}
