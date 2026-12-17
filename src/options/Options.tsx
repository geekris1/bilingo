import { Globe, Keyboard, Plus, Sparkles, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { LanguageSelect, StylePicker, Switch } from '../shared/controls'
import { LogoMark } from '../shared/Logo'
import type { EngineId, Settings } from '../shared/settings'
import { useSettings } from '../shared/useSettings'
import { AIConfigForm } from './AIConfigForm'

export function Options() {
  const [settings, update] = useSettings()
  if (!settings) return null

  return (
    <div className="page">
      <header className="page-header">
        <LogoMark size={28} />
        <h1>Bilingo 设置</h1>
      </header>

      <section className="section">
        <h2>翻译服务</h2>
        <EnginePicker value={settings.engine} onChange={(engine) => update({ engine })} />
        {settings.engine === 'openai' && <AIConfigForm settings={settings} />}
      </section>

      <section className="section">
        <h2>翻译显示</h2>
        <div className="panel">
          <div className="panel-row">
            <label htmlFor="target" className="row-label">
              翻译为
            </label>
            <LanguageSelect id="target" value={settings.targetLang} onChange={(targetLang) => update({ targetLang })} />
          </div>
          <div className="panel-block">
            <span className="row-label">译文样式</span>
            <StylePicker value={settings.style} onChange={(style) => update({ style })} />
          </div>
          <Switch
            label="划词翻译"
            hint="选中网页上的文字后，旁边会出现翻译按钮"
            checked={settings.selection}
            onChange={(selection) => update({ selection })}
          />
          <Switch
            label="悬浮按钮"
            hint="在页面右侧显示翻译开关，可以上下拖动位置"
            checked={settings.floatingButton}
            onChange={(floatingButton) => update({ floatingButton })}
          />
        </div>
      </section>

      <section className="section">
        <h2>自动翻译的网站</h2>
        <SiteList settings={settings} onChange={(alwaysSites) => update({ alwaysSites })} />
      </section>

      <section className="section">
        <h2>快捷键</h2>
        <ShortcutRow />
      </section>
    </div>
  )
}

const ENGINES: { id: EngineId; title: string; desc: string; icon: typeof Globe }[] = [
  {
    id: 'google',
    title: '谷歌翻译',
    desc: '免费，不用配置。浏览器需要能访问谷歌。',
    icon: Globe,
  },
  {
    id: 'openai',
    title: 'AI 翻译',
    desc: '接入兼容 OpenAI 格式的大模型接口，译文更自然。',
    icon: Sparkles,
  },
]

function EnginePicker({ value, onChange }: { value: EngineId; onChange: (id: EngineId) => void }) {
  return (
    <div className="engine-grid" role="radiogroup" aria-label="翻译服务">
      {ENGINES.map(({ id, title, desc, icon: Icon }) => (
        <label key={id} className="engine-card" data-checked={value === id ? '' : undefined}>
          <input type="radio" name="engine" checked={value === id} onChange={() => onChange(id)} />
          <span className="engine-icon">
            <Icon size={18} strokeWidth={1.8} />
          </span>
          <span className="engine-text">
            <span className="engine-title">{title}</span>
            <span className="engine-desc">{desc}</span>
          </span>
        </label>
      ))}
    </div>
  )
}

function toHostname(input: string): string | null {
  const value = input.trim()
  if (!value) return null
  try {
    return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).hostname || null
  } catch {
    return null
  }
}

function SiteList({ settings, onChange }: { settings: Settings; onChange: (sites: string[]) => void }) {
  const [input, setInput] = useState('')
  const [error, setError] = useState('')

  const add = (e: FormEvent) => {
    e.preventDefault()
    const host = toHostname(input)
    if (!host) {
      setError('请输入网址或域名，例如 developer.mozilla.org')
      return
    }
    if (!settings.alwaysSites.includes(host)) onChange([...settings.alwaysSites, host])
    setInput('')
    setError('')
  }

  return (
    <div className="panel">
      <form className="site-add" onSubmit={add}>
        <input
          aria-label="要自动翻译的网站"
          placeholder="输入网址或域名，打开这个网站时自动翻译"
          spellCheck={false}
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            setError('')
          }}
        />
        <button type="submit" className="ghost-btn" disabled={!input.trim()}>
          <Plus size={14} strokeWidth={2} aria-hidden="true" />
          添加
        </button>
      </form>
      {error && <p className="site-error">{error}</p>}
      {settings.alwaysSites.length > 0 && (
        <ul className="site-list">
          {settings.alwaysSites.map((site) => (
            <li key={site}>
              <span>{site}</span>
              <button
                type="button"
                className="icon-btn"
                aria-label={`移除 ${site}`}
                title="移除"
                onClick={() => onChange(settings.alwaysSites.filter((s) => s !== site))}
              >
                <X size={15} strokeWidth={1.8} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ShortcutRow() {
  const [shortcut, setShortcut] = useState<string>()

  useEffect(() => {
    chrome.commands.getAll().then((cmds) => {
      setShortcut(cmds.find((c) => c.name === 'toggle-page')?.shortcut ?? '')
    })
  }, [])

  return (
    <div className="panel">
      <div className="panel-row">
        <span className="row-label with-icon">
          <Keyboard size={16} strokeWidth={1.8} aria-hidden="true" />
          翻译此页面 / 显示原文
        </span>
        <span className="shortcut">
          {shortcut === undefined ? null : shortcut ? <kbd>{shortcut}</kbd> : <span className="muted">未设置</span>}
          <button
            type="button"
            className="ghost-btn"
            onClick={() => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })}
          >
            修改
          </button>
        </span>
      </div>
    </div>
  )
}
