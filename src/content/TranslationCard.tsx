import { ArrowRight, Check, Copy, RotateCw, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { baseLang, detectedName, languageName, sameLanguage } from '../shared/languages'
import { requestTranslate } from '../shared/messages'

export interface AnchorRect {
  left: number
  top: number
  right: number
  bottom: number
}

interface Props {
  text: string
  anchor: AnchorRect
  targetLang: string
  onClose: () => void
}

type Status =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'done'; text: string; from?: string; to: string }

const GAP = 10
const EDGE = 12
const WIDTH = 380

function normalize(s: string) {
  return s.replace(/\s+/g, ' ').trim()
}

async function translateSmart(text: string, target: string) {
  const [first] = await requestTranslate([text], target)
  if (sameLanguage(first.from, target) || normalize(first.text) === normalize(text)) {
    const fallback = baseLang(target) === 'zh' ? 'en' : 'zh-CN'
    const [second] = await requestTranslate([text], fallback)
    return { text: second.text, from: first.from ?? second.from, to: fallback }
  }
  return { text: first.text, from: first.from, to: target }
}

export function TranslationCard({ text, anchor, targetLang, onClose }: Props) {
  const [status, setStatus] = useState<Status>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [copied, setCopied] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    setStatus({ kind: 'loading' })
    translateSmart(text, targetLang)
      .then((r) => !cancelled && setStatus({ kind: 'done', ...r }))
      .catch((e: unknown) => !cancelled && setStatus({ kind: 'error', message: e instanceof Error ? e.message : String(e) }))
    return () => {
      cancelled = true
    }
  }, [text, targetLang, attempt])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const place = () => {
      const vw = window.innerWidth
      const vh = window.innerHeight
      const w = el.offsetWidth
      const h = el.offsetHeight
      const left = Math.max(EDGE, Math.min(anchor.left, vw - w - EDGE))
      let top = anchor.bottom + GAP
      if (top + h > vh - EDGE) {
        const above = anchor.top - GAP - h
        top = above >= EDGE ? above : Math.max(EDGE, vh - h - EDGE)
      }
      setPos({ left, top })
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(el)
    return () => ro.disconnect()
  }, [anchor])

  const copy = async () => {
    if (status.kind !== 'done') return
    try {
      await navigator.clipboard.writeText(status.text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1400)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div
      ref={ref}
      className="bl-card"
      role="dialog"
      aria-label="翻译结果"
      data-ready={pos ? '' : undefined}
      style={{ left: pos?.left ?? anchor.left, top: pos?.top ?? anchor.bottom + GAP, width: `min(${WIDTH}px, calc(100vw - ${EDGE * 2}px))` }}
    >
      <div className="bl-card-head">
        <span className="bl-lang">
          {detectedName(status.kind === 'done' ? status.from : undefined)}
          <ArrowRight size={12} strokeWidth={2} aria-hidden="true" />
          {languageName(status.kind === 'done' ? status.to : targetLang)}
        </span>
        <div className="bl-card-actions">
          <button
            type="button"
            className="bl-icon-btn"
            aria-label={copied ? '已复制' : '复制译文'}
            title={copied ? '已复制' : '复制译文'}
            disabled={status.kind !== 'done'}
            onClick={copy}
          >
            {copied ? <Check size={15} strokeWidth={2} /> : <Copy size={15} strokeWidth={1.8} />}
          </button>
          <button type="button" className="bl-icon-btn" aria-label="关闭" title="关闭（Esc）" onClick={onClose}>
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>
      </div>

      <p className="bl-source">{text}</p>

      <div className="bl-result" aria-live="polite">
        {status.kind === 'loading' && (
          <div className="bl-skeleton" aria-label="正在翻译">
            <span />
            <span />
          </div>
        )}
        {status.kind === 'error' && (
          <div className="bl-error">
            <p>{status.message}</p>
            <button type="button" className="bl-text-btn" onClick={() => setAttempt((n) => n + 1)}>
              <RotateCw size={13} strokeWidth={2} aria-hidden="true" />
              重试
            </button>
          </div>
        )}
        {status.kind === 'done' && <p className="bl-translation">{status.text}</p>}
      </div>
    </div>
  )
}
