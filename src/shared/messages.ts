export interface TranslateResult {
  text: string
  from?: string
}

export type TranslateResponse =
  | { ok: true; results: TranslateResult[] }
  | { ok: false; error: string }

export interface TranslateRequest {
  type: 'translate'
  texts: string[]
  to: string
}

export type TabMessage =
  | { type: 'toggle-page' }
  | { type: 'get-state' }
  | { type: 'translate-selection'; text: string }

export interface PageState {
  active: boolean
  total: number
  done: number
  failed: number
}

export const IDLE_STATE: PageState = { active: false, total: 0, done: 0, failed: 0 }

export async function requestTranslate(texts: string[], to: string): Promise<TranslateResult[]> {
  const req: TranslateRequest = { type: 'translate', texts, to }
  const res = (await chrome.runtime.sendMessage(req)) as TranslateResponse | undefined
  if (!res) throw new Error('扩展后台没有响应，请刷新页面后重试')
  if (!res.ok) throw new Error(res.error)
  return res.results
}
