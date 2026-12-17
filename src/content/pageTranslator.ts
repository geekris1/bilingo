import { looksLikeTarget, sameLanguage } from '../shared/languages'
import { IDLE_STATE, requestTranslate, type PageState, type TranslateResult } from '../shared/messages'

const TAG = 'bilingo-t'
const HOST_TAG = 'bilingo-root'

const SKIP_SELECTOR = [
  'script', 'style', 'noscript', 'template', 'code', 'pre', 'kbd', 'samp', 'var',
  'textarea', 'input', 'select', 'option', 'button', 'svg', 'math', 'canvas',
  'video', 'audio', 'iframe', '[contenteditable=""]', '[contenteditable="true"]',
  '[translate="no"]', '.notranslate', TAG, HOST_TAG,
].join(',')

const EXTRACT_SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'SVG', TAG.toUpperCase()])
const INLINE_DISPLAYS = new Set(['inline', 'inline-block', 'contents', 'ruby', 'ruby-text'])

const BATCH_MAX_ITEMS = 24
const BATCH_MAX_CHARS = 3500
const MAX_IN_FLIGHT = 3

type UnitState = 'waiting' | 'queued' | 'loading' | 'done' | 'failed' | 'skipped'

interface Unit {
  el: HTMLElement
  text: string
  state: UnitState
  wrapper: HTMLElement | null
}

function collapse(text: string) {
  return text.replace(/\s+/g, ' ').trim()
}

function extractText(el: Element): string {
  let out = ''
  const walk = (node: Node) => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === Node.TEXT_NODE) out += child.nodeValue
      else if (child.nodeType === Node.ELEMENT_NODE && !EXTRACT_SKIP.has((child as Element).tagName.toUpperCase())) {
        if ((child as Element).tagName === 'BR') out += ' '
        else walk(child)
      }
    }
  }
  walk(el)
  return collapse(out)
}

function worthTranslating(text: string, target: string) {
  if (text.length < 2 || text.length > 5000) return false
  const letters = text.match(/\p{L}/gu)
  if (!letters || letters.length < 2) return false
  if (/^(https?:\/\/|www\.)\S+$/i.test(text)) return false
  return !looksLikeTarget(text, target)
}

export class PageTranslator {
  private target = 'zh-CN'
  private active = false
  private generation = 0
  private units = new Map<HTMLElement, Unit>()
  private queue: Unit[] = []
  private inFlight = 0
  private flushTimer = 0
  private mutationTimer = 0
  private dirty = new Set<Node>()
  private cache = new Map<string, TranslateResult>()
  private state: PageState = IDLE_STATE
  private listeners = new Set<() => void>()
  private notifyScheduled = false
  private errorHandler: ((message: string) => void) | null = null
  private lastErrorAt = 0

  private io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        this.io.unobserve(entry.target)
        const unit = this.units.get(entry.target as HTMLElement)
        if (unit && unit.state === 'waiting') this.enqueue(unit)
      }
    },
    { rootMargin: '600px 0px' },
  )

  private mo = new MutationObserver((records) => {
    for (const r of records) {
      if (this.isOwnNode(r.target)) continue
      if (r.type === 'characterData') {
        this.dirty.add(r.target)
        continue
      }
      for (const node of r.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE && !this.isOwnNode(node)) this.dirty.add(node)
        else if (node.nodeType === Node.TEXT_NODE) this.dirty.add(node)
      }
    }
    if (this.dirty.size > 0 && !this.mutationTimer) {
      this.mutationTimer = window.setTimeout(() => this.processMutations(), 400)
    }
  })

  // ---------- 对外接口 ----------

  subscribe = (cb: () => void) => {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  getState = () => this.state

  onError(handler: (message: string) => void) {
    this.errorHandler = handler
  }

  isActive() {
    return this.active
  }

  setTarget(lang: string) {
    if (lang === this.target) return
    this.target = lang
    this.cache.clear()
    if (this.active) {
      this.stop()
      this.start()
    }
  }

  start() {
    if (this.active || !document.body) return
    this.active = true
    this.generation++
    this.scan(document.body)
    this.mo.observe(document.body, { childList: true, subtree: true, characterData: true })
    this.notify()
  }

  stop() {
    if (!this.active) return
    this.active = false
    this.generation++
    this.mo.disconnect()
    this.io.disconnect()
    clearTimeout(this.flushTimer)
    clearTimeout(this.mutationTimer)
    this.flushTimer = 0
    this.mutationTimer = 0
    this.dirty.clear()
    this.queue = []
    this.inFlight = 0
    for (const unit of this.units.values()) unit.wrapper?.remove()
    document.querySelectorAll(TAG).forEach((n) => n.remove())
    this.units.clear()
    this.notify()
  }

  toggle() {
    if (this.active) this.stop()
    else this.start()
  }

  /** 网站内容变化后（比如切换目标语言或翻译服务）重新翻译。 */
  refresh() {
    this.cache.clear()
    if (this.active) {
      this.stop()
      this.start()
    }
  }

  // ---------- 扫描段落 ----------

  private isOwnNode(node: Node) {
    const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement
    return !!el?.closest(`${TAG},${HOST_TAG}`)
  }

  private collectBlocks(root: Element): HTMLElement[] {
    const displayCache = new Map<Element, string>()
    const displayOf = (el: Element) => {
      let d = displayCache.get(el)
      if (d === undefined) {
        d = getComputedStyle(el).display
        displayCache.set(el, d)
      }
      return d
    }
    const blockOf = (start: Element | null): HTMLElement | null => {
      for (let el = start; el && el !== document.documentElement; el = el.parentElement) {
        if (!INLINE_DISPLAYS.has(displayOf(el))) return el as HTMLElement
      }
      return null
    }

    const blocks = new Set<HTMLElement>()
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !/\p{L}/u.test(node.nodeValue)) return NodeFilter.FILTER_REJECT
        const parent = node.parentElement
        if (!parent || parent.closest(SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT
        return NodeFilter.FILTER_ACCEPT
      },
    })
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const block = blockOf(node.parentElement)
      if (block && block !== document.body) blocks.add(block)
    }

    const hasInnerBlock = new Set<HTMLElement>()
    for (const block of blocks) {
      for (let p = block.parentElement; p; p = p.parentElement) {
        if (blocks.has(p)) {
          hasInnerBlock.add(p)
          break
        }
      }
    }
    return [...blocks].filter((b) => !hasInnerBlock.has(b))
  }

  private scan(root: Element) {
    for (const el of this.collectBlocks(root)) {
      if (this.units.has(el)) continue
      const text = extractText(el)
      if (!worthTranslating(text, this.target)) continue
      const unit: Unit = { el, text, state: 'waiting', wrapper: null }
      this.units.set(el, unit)
      this.io.observe(el)
    }
    this.notify()
  }

  private processMutations() {
    this.mutationTimer = 0
    if (!this.active) return
    const roots = new Set<Element>()
    for (const node of this.dirty) {
      const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement
      if (!el || !el.isConnected) continue
      const owner = this.findUnit(el)
      if (owner) this.recheck(owner)
      else roots.add(el)
    }
    this.dirty.clear()
    for (const [el, unit] of this.units) {
      if (!el.isConnected) {
        this.units.delete(el)
        this.io.unobserve(el)
        unit.wrapper?.remove()
      }
    }
    for (const root of roots) this.scan(root)
    this.notify()
  }

  private findUnit(el: Element): Unit | undefined {
    for (let p: Element | null = el; p && p !== document.body; p = p.parentElement) {
      const unit = this.units.get(p as HTMLElement)
      if (unit) return unit
    }
    return undefined
  }

  private recheck(unit: Unit) {
    const text = extractText(unit.el)
    if (text === unit.text) {
      if (unit.wrapper && !unit.wrapper.isConnected) unit.el.appendChild(unit.wrapper)
      return
    }
    unit.wrapper?.remove()
    unit.wrapper = null
    unit.text = text
    if (!worthTranslating(text, this.target)) {
      unit.state = 'skipped'
      return
    }
    unit.state = 'waiting'
    this.io.observe(unit.el)
  }

  // ---------- 翻译队列 ----------

  private enqueue(unit: Unit) {
    const cached = this.cache.get(unit.text)
    this.ensureWrapper(unit)
    if (cached) {
      this.render(unit, cached)
      return
    }
    unit.state = 'queued'
    this.setLoading(unit)
    this.queue.push(unit)
    if (!this.flushTimer) this.flushTimer = window.setTimeout(() => this.flush(), 60)
  }

  private flush() {
    this.flushTimer = 0
    while (this.queue.length > 0 && this.inFlight < MAX_IN_FLIGHT) {
      const batch: Unit[] = []
      let chars = 0
      while (this.queue.length > 0 && batch.length < BATCH_MAX_ITEMS) {
        const next = this.queue[0]
        if (batch.length > 0 && chars + next.text.length > BATCH_MAX_CHARS) break
        batch.push(this.queue.shift()!)
        chars += next.text.length
      }
      this.send(batch)
    }
  }

  private async send(batch: Unit[]) {
    const generation = this.generation
    this.inFlight++
    for (const u of batch) u.state = 'loading'
    const texts = [...new Set(batch.map((u) => u.text))]
    try {
      const results = await requestTranslate(texts, this.target)
      if (generation !== this.generation) return
      const byText = new Map(texts.map((t, i) => [t, results[i]]))
      for (const unit of batch) {
        const result = byText.get(unit.text)
        if (!result) continue
        this.cache.set(unit.text, result)
        this.render(unit, result)
      }
    } catch (e) {
      if (generation !== this.generation) return
      for (const unit of batch) this.setFailed(unit)
      this.reportError(e instanceof Error ? e.message : String(e))
    } finally {
      if (generation === this.generation) {
        this.inFlight--
        this.notify()
        if (this.queue.length > 0) this.flush()
      }
    }
  }

  private reportError(message: string) {
    const now = Date.now()
    if (now - this.lastErrorAt < 8000) return
    this.lastErrorAt = now
    this.errorHandler?.(message)
  }

  // ---------- 渲染译文 ----------

  private ensureWrapper(unit: Unit) {
    if (unit.wrapper) return unit.wrapper
    const wrapper = document.createElement(TAG)
    wrapper.setAttribute('translate', 'no')
    wrapper.className = 'notranslate'
    const short = unit.text.length <= 48 && !/[.!?。！？:：]$/.test(unit.text)
    wrapper.dataset.mode = short ? 'inline' : 'block'
    unit.wrapper = wrapper
    unit.el.appendChild(wrapper)
    return wrapper
  }

  private setLoading(unit: Unit) {
    const w = this.ensureWrapper(unit)
    w.dataset.state = 'loading'
    w.replaceChildren()
    const dots = document.createElement('span')
    dots.className = 'bl-dots'
    dots.setAttribute('aria-label', '正在翻译')
    for (let i = 0; i < 3; i++) dots.appendChild(document.createElement('i'))
    w.appendChild(dots)
  }

  private setFailed(unit: Unit) {
    unit.state = 'failed'
    const w = this.ensureWrapper(unit)
    w.dataset.state = 'failed'
    const btn = document.createElement('span')
    btn.className = 'bl-retry'
    btn.setAttribute('role', 'button')
    btn.tabIndex = 0
    btn.textContent = '翻译失败，点击重试'
    const retry = (e: Event) => {
      e.preventDefault()
      e.stopPropagation()
      this.enqueue(unit)
      this.notify()
    }
    btn.addEventListener('click', retry)
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') retry(e)
    })
    w.replaceChildren(btn)
  }

  private render(unit: Unit, result: TranslateResult) {
    const translated = collapse(result.text)
    if (!translated || sameLanguage(result.from, this.target) || translated === unit.text) {
      unit.state = 'skipped'
      unit.wrapper?.remove()
      unit.wrapper = null
      this.notify()
      return
    }
    unit.state = 'done'
    const w = this.ensureWrapper(unit)
    w.dataset.state = 'done'
    const span = document.createElement('span')
    span.className = 'bl-text'
    span.textContent = translated
    w.replaceChildren(span)
    if (!w.isConnected) unit.el.appendChild(w)
    this.notify()
  }

  // ---------- 状态 ----------

  private notify() {
    if (this.notifyScheduled) return
    this.notifyScheduled = true
    requestAnimationFrame(() => {
      this.notifyScheduled = false
      let total = 0
      let done = 0
      let failed = 0
      for (const u of this.units.values()) {
        if (u.state === 'skipped') continue
        total++
        if (u.state === 'done') done++
        else if (u.state === 'failed') failed++
      }
      this.state = { active: this.active, total, done, failed }
      for (const cb of this.listeners) cb()
    })
  }
}
