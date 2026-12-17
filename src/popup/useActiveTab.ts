import { useCallback, useEffect, useState } from 'react'
import { IDLE_STATE, type PageState, type TabMessage } from '../shared/messages'

export type Availability = 'checking' | 'ready' | 'unsupported' | 'reload'

export interface ActiveTab {
  id: number | undefined
  hostname: string
  availability: Availability
  page: PageState
  toggle: () => Promise<void>
}

function send<T>(tabId: number, message: TabMessage) {
  return chrome.tabs.sendMessage(tabId, message) as Promise<T>
}

export function useActiveTab(): ActiveTab {
  const [id, setId] = useState<number>()
  const [hostname, setHostname] = useState('')
  const [availability, setAvailability] = useState<Availability>('checking')
  const [page, setPage] = useState<PageState>(IDLE_STATE)

  const poll = useCallback(async (tabId: number) => {
    try {
      const state = await send<PageState | undefined>(tabId, { type: 'get-state' })
      if (!state) throw new Error('no content script')
      setPage(state)
      setAvailability('ready')
    } catch {
      setAvailability('reload')
    }
  }, [])

  useEffect(() => {
    let timer = 0
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (!tab?.id) {
        setAvailability('unsupported')
        return
      }
      setId(tab.id)
      let url: URL | null = null
      try {
        url = tab.url ? new URL(tab.url) : null
      } catch {
        url = null
      }
      if (!url || !/^https?:$/.test(url.protocol) || url.hostname === 'chromewebstore.google.com') {
        setHostname(url?.protocol.replace(':', '') ?? '')
        setAvailability('unsupported')
        return
      }
      setHostname(url.hostname)
      const tabId = tab.id
      poll(tabId)
      timer = window.setInterval(() => poll(tabId), 700)
    })
    return () => clearInterval(timer)
  }, [poll])

  const toggle = useCallback(async () => {
    if (id === undefined) return
    try {
      await send(id, { type: 'toggle-page' })
      await poll(id)
    } catch {
      setAvailability('reload')
    }
  }, [id, poll])

  return { id, hostname, availability, page, toggle }
}
