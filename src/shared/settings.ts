export type DisplayStyle = 'soft' | 'underline' | 'highlight' | 'plain'
export type EngineId = 'google' | 'openai'

export interface OpenAIConfig {
  baseUrl: string
  apiKey: string
  model: string
}

export interface Settings {
  targetLang: string
  style: DisplayStyle
  selection: boolean
  floatingButton: boolean
  floatingTop: number
  alwaysSites: string[]
  engine: EngineId
  openai: OpenAIConfig
}

export const DEFAULT_SETTINGS: Settings = {
  targetLang: 'zh-CN',
  style: 'soft',
  selection: true,
  floatingButton: true,
  floatingTop: 0.62,
  alwaysSites: [],
  engine: 'google',
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    model: '',
  },
}

export const STYLE_OPTIONS: { id: DisplayStyle; label: string }[] = [
  { id: 'soft', label: '淡色' },
  { id: 'underline', label: '虚线' },
  { id: 'highlight', label: '高亮' },
  { id: 'plain', label: '原样' },
]

const KEY = 'settings'

function merge(stored: Partial<Settings> | undefined): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    openai: { ...DEFAULT_SETTINGS.openai, ...stored?.openai },
  }
}

export async function getSettings(): Promise<Settings> {
  const data = await chrome.storage.local.get(KEY)
  return merge(data[KEY] as Partial<Settings> | undefined)
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch }
  await chrome.storage.local.set({ [KEY]: next })
  return next
}

export function onSettingsChange(cb: (s: Settings) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local' && changes[KEY]) cb(merge(changes[KEY].newValue as Partial<Settings>))
  }
  chrome.storage.onChanged.addListener(listener)
  return () => chrome.storage.onChanged.removeListener(listener)
}
