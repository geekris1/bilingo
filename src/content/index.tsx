import { createRoot } from 'react-dom/client'
import tokensCss from '../shared/tokens.css?inline'
import type { TabMessage } from '../shared/messages'
import { getSettings, onSettingsChange, type Settings } from '../shared/settings'
import { App } from './App'
import { selectionBus } from './bus'
import pageCss from './page.css?inline'
import { PageTranslator } from './pageTranslator'
import uiCss from './ui.css?inline'

function injectPageStyle() {
  if (document.getElementById('bilingo-page-style')) return
  const style = document.createElement('style')
  style.id = 'bilingo-page-style'
  style.textContent = pageCss
  ;(document.head ?? document.documentElement).appendChild(style)
}

function mountUI(translator: PageTranslator) {
  const host = document.createElement('bilingo-root')
  host.setAttribute('translate', 'no')
  const shadow = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = tokensCss + uiCss
  const container = document.createElement('div')
  container.className = 'bl-root'
  shadow.append(style, container)
  document.documentElement.appendChild(host)
  createRoot(container).render(<App translator={translator} host={host} />)
}

function applySettings(translator: PageTranslator, next: Settings, prev?: Settings) {
  document.documentElement.dataset.bilingoStyle = next.style
  translator.setTarget(next.targetLang)
  if (
    prev &&
    (prev.engine !== next.engine ||
      prev.openai.model !== next.openai.model ||
      prev.openai.baseUrl !== next.openai.baseUrl)
  ) {
    translator.refresh()
  }
}

async function main() {
  if (document.querySelector('bilingo-root') || !(document.documentElement instanceof HTMLElement)) return

  const translator = new PageTranslator()
  let settings = await getSettings()
  injectPageStyle()
  applySettings(translator, settings)
  mountUI(translator)

  onSettingsChange((next) => {
    applySettings(translator, next, settings)
    settings = next
  })

  chrome.runtime.onMessage.addListener((msg: TabMessage, _sender, sendResponse) => {
    switch (msg?.type) {
      case 'toggle-page':
        translator.toggle()
        sendResponse({ active: translator.isActive() })
        break
      case 'get-state':
        sendResponse({ ...translator.getState(), active: translator.isActive() })
        break
      case 'translate-selection':
        selectionBus.emit(msg.text)
        sendResponse({ ok: true })
        break
    }
  })

  if (settings.alwaysSites.includes(location.hostname)) translator.start()
}

main()
