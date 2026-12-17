import { useEffect, useState } from 'react'
import { LogoMark } from '../shared/Logo'
import { selectionBus } from './bus'
import { TranslationCard, type AnchorRect } from './TranslationCard'

interface Props {
  host: HTMLElement
  targetLang: string
  /** 关闭时不显示划词图标，只响应右键菜单。 */
  trigger: boolean
}

interface Pending {
  text: string
  x: number
  y: number
  rect: AnchorRect
}

const MAX_LENGTH = 3000

function readSelection(): { text: string; rect: AnchorRect } | null {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null
  const text = sel.toString().trim()
  if (!text || text.length > MAX_LENGTH || !/\p{L}/u.test(text)) return null
  const r = sel.getRangeAt(0).getBoundingClientRect()
  return { text, rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }
}

function isEditable(target: EventTarget | null) {
  return target instanceof Element && !!target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')
}

export function SelectionTranslator({ host, targetLang, trigger }: Props) {
  const [pending, setPending] = useState<Pending | null>(null)
  const [card, setCard] = useState<{ text: string; rect: AnchorRect } | null>(null)

  useEffect(() => {
    const inside = (e: Event) => e.composedPath().includes(host)

    const onMouseUp = (e: MouseEvent) => {
      if (!trigger || e.button !== 0 || inside(e) || isEditable(e.target)) return
      setTimeout(() => {
        const found = readSelection()
        setPending(found ? { ...found, x: e.clientX, y: e.clientY } : null)
      }, 0)
    }
    const onMouseDown = (e: MouseEvent) => {
      if (inside(e)) return
      setPending(null)
      setCard(null)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPending(null)
        setCard(null)
      }
    }
    const onScroll = () => setPending(null)

    document.addEventListener('mouseup', onMouseUp, true)
    document.addEventListener('mousedown', onMouseDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('scroll', onScroll, { capture: true, passive: true })
    const offBus = selectionBus.on((text) => {
      const found = readSelection()
      const vw = window.innerWidth
      const fallback = { left: vw / 2 - 180, top: 80, right: vw / 2 + 180, bottom: 80 }
      setPending(null)
      setCard({ text: text.trim(), rect: found?.rect ?? fallback })
    })
    return () => {
      document.removeEventListener('mouseup', onMouseUp, true)
      document.removeEventListener('mousedown', onMouseDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('scroll', onScroll, true)
      offBus()
    }
  }, [host, trigger])

  const vw = window.innerWidth
  const vh = window.innerHeight

  return (
    <>
      {pending && !card && (
        <button
          type="button"
          className="bl-trigger"
          aria-label="翻译选中的文字"
          title="翻译选中的文字"
          style={{
            left: Math.min(pending.x + 10, vw - 40),
            top: pending.y + 14 > vh - 40 ? pending.y - 44 : pending.y + 14,
          }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setCard({ text: pending.text, rect: pending.rect })
            setPending(null)
          }}
        >
          <LogoMark size={22} />
        </button>
      )}
      {card && (
        <TranslationCard
          key={card.text}
          text={card.text}
          anchor={card.rect}
          targetLang={targetLang}
          onClose={() => setCard(null)}
        />
      )}
    </>
  )
}
