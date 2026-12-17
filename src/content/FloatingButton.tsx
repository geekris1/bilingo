import { Languages } from 'lucide-react'
import { useRef, useState, type PointerEvent } from 'react'
import type { PageState } from '../shared/messages'

interface Props {
  active: boolean
  progress: PageState
  top: number
  onToggle: () => void
  onMove: (top: number) => void
}

const DRAG_THRESHOLD = 4

function clampTop(value: number) {
  return Math.min(0.92, Math.max(0.08, value))
}

export function FloatingButton({ active, progress, top, onToggle, onMove }: Props) {
  const [dragTop, setDragTop] = useState<number | null>(null)
  const drag = useRef<{ startY: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)
  const isMac = navigator.platform.toLowerCase().includes('mac')
  const shortcut = isMac ? '⌥A' : 'Alt+A'
  const working = active && progress.total > 0 && progress.done + progress.failed < progress.total
  const label = active ? '显示原文' : '翻译此页面'

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return
    drag.current = { startY: e.clientY, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d) return
    if (!d.moved && Math.abs(e.clientY - d.startY) < DRAG_THRESHOLD) return
    d.moved = true
    setDragTop(clampTop(e.clientY / window.innerHeight))
  }

  const onPointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    drag.current = null
    e.currentTarget.releasePointerCapture(e.pointerId)
    suppressClick.current = !!d?.moved
    if (d?.moved && dragTop !== null) {
      onMove(dragTop)
      setDragTop(null)
    }
  }

  return (
    <div className="bl-float" style={{ top: `${(dragTop ?? top) * 100}%` }} data-dragging={dragTop !== null ? '' : undefined}>
      <span className="bl-float-tip" aria-hidden="true">
        {label}
        <kbd>{shortcut}</kbd>
      </span>
      <button
        type="button"
        className="bl-float-btn"
        data-active={active ? '' : undefined}
        aria-pressed={active}
        aria-label={`${label}（${shortcut}）`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onClick={() => {
          if (suppressClick.current) {
            suppressClick.current = false
            return
          }
          onToggle()
        }}
      >
        <Languages size={18} strokeWidth={1.9} />
        {working && <span className="bl-float-dot" />}
      </button>
    </div>
  )
}
