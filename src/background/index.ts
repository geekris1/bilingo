import type { TabMessage, TranslateRequest, TranslateResponse, TranslateResult } from '../shared/messages'
import { getSettings, type Settings } from '../shared/settings'
import { googleTranslate, RateLimitError } from './engines/google'
import { openaiTranslate } from './engines/openai'

const CACHE_LIMIT = 5000
const MAX_CONCURRENT = 4

const cache = new Map<string, TranslateResult>()

function cacheGet(key: string) {
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
  }
  return hit
}

function cacheSet(key: string, value: TranslateResult) {
  cache.set(key, value)
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!)
}

let running = 0
const waiting: (() => void)[] = []

async function withSlot<T>(task: () => Promise<T>): Promise<T> {
  if (running >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiting.push(resolve))
  running++
  try {
    return await task()
  } finally {
    running--
    waiting.shift()?.()
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function runEngine(texts: string[], to: string, settings: Settings) {
  if (settings.engine === 'openai') return openaiTranslate(texts, to, settings.openai)
  for (let attempt = 0; ; attempt++) {
    try {
      return await googleTranslate(texts, to)
    } catch (e) {
      if (!(e instanceof RateLimitError) || attempt >= 2) throw e
      await sleep(1000 * 2 ** attempt)
    }
  }
}

async function translate(texts: string[], to: string): Promise<TranslateResult[]> {
  const settings = await getSettings()
  const prefix = settings.engine === 'openai' ? `openai:${settings.openai.model}` : 'google'
  const keyOf = (t: string) => `${prefix}|${to}|${t}`

  const results: (TranslateResult | undefined)[] = texts.map((t) => cacheGet(keyOf(t)))
  const missing = texts.filter((_, i) => !results[i])
  if (missing.length > 0) {
    const fresh = await withSlot(() => runEngine(missing, to, settings))
    let j = 0
    results.forEach((r, i) => {
      if (r) return
      const value = fresh[j++]
      results[i] = value
      cacheSet(keyOf(texts[i]), value)
    })
  }
  return results as TranslateResult[]
}

chrome.runtime.onMessage.addListener((msg: TranslateRequest, _sender, sendResponse) => {
  if (msg?.type !== 'translate') return
  translate(msg.texts, msg.to)
    .then((results) => sendResponse({ ok: true, results } satisfies TranslateResponse))
    .catch((e: unknown) =>
      sendResponse({ ok: false, error: e instanceof Error ? e.message : String(e) } satisfies TranslateResponse),
    )
  return true
})

function sendToTab(tabId: number | undefined, message: TabMessage) {
  if (tabId === undefined || tabId < 0) return
  chrome.tabs.sendMessage(tabId, message).catch(() => {})
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'bilingo-selection',
      title: '翻译“%s”',
      contexts: ['selection'],
    })
    chrome.contextMenus.create({
      id: 'bilingo-page',
      title: '翻译此页面 / 显示原文',
      contexts: ['page'],
    })
  })
})

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'bilingo-selection' && info.selectionText) {
    sendToTab(tab?.id, { type: 'translate-selection', text: info.selectionText })
  } else if (info.menuItemId === 'bilingo-page') {
    sendToTab(tab?.id, { type: 'toggle-page' })
  }
})

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'toggle-page') sendToTab(tab?.id, { type: 'toggle-page' })
})
