import type { TranslateResult } from '../../shared/messages'

const BATCH_URL = 'https://translate.googleapis.com/translate_a/t'
const SINGLE_URL = 'https://translate.googleapis.com/translate_a/single'

let batchSupported = true

async function post(url: string, params: Record<string, string>, body: URLSearchParams) {
  let res: Response
  try {
    res = await fetch(`${url}?${new URLSearchParams(params)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body,
    })
  } catch {
    throw new Error('连不上谷歌翻译，请确认浏览器能访问谷歌（可能需要开代理）')
  }
  if (res.status === 429) throw new RateLimitError()
  if (!res.ok) throw new Error(`谷歌翻译返回错误 ${res.status}`)
  const raw = await res.text()
  try {
    return JSON.parse(raw) as unknown
  } catch {
    throw new RateLimitError()
  }
}

export class RateLimitError extends Error {
  constructor() {
    super('谷歌翻译暂时限制了请求，请稍等一会儿再试，或切换代理节点')
  }
}

function toResult(item: unknown): TranslateResult | null {
  if (typeof item === 'string') return { text: item }
  if (Array.isArray(item) && typeof item[0] === 'string') {
    return { text: item[0], from: typeof item[1] === 'string' ? item[1] : undefined }
  }
  return null
}

function parseBatch(data: unknown, count: number): TranslateResult[] | null {
  if (!Array.isArray(data)) return null
  if (count === 1 && typeof data[0] === 'string') {
    return [{ text: data[0], from: typeof data[1] === 'string' ? data[1] : undefined }]
  }
  if (data.length !== count) return null
  const results = data.map(toResult)
  return results.every((r) => r !== null) ? (results as TranslateResult[]) : null
}

async function translateBatch(texts: string[], to: string): Promise<TranslateResult[] | null> {
  const body = new URLSearchParams()
  for (const t of texts) body.append('q', t)
  const data = await post(BATCH_URL, { client: 'gtx', sl: 'auto', tl: to }, body)
  return parseBatch(data, texts.length)
}

async function translateOne(text: string, to: string): Promise<TranslateResult> {
  const data = await post(
    SINGLE_URL,
    { client: 'gtx', sl: 'auto', tl: to, dt: 't' },
    new URLSearchParams({ q: text }),
  )
  if (!Array.isArray(data) || !Array.isArray(data[0])) throw new Error('谷歌翻译返回了无法识别的结果')
  const segments = data[0] as unknown[]
  const translated = segments
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
    .join('')
  return { text: translated, from: typeof data[2] === 'string' ? data[2] : undefined }
}

export async function googleTranslate(texts: string[], to: string): Promise<TranslateResult[]> {
  if (batchSupported) {
    const results = await translateBatch(texts, to)
    if (results) return results
    batchSupported = false
  }
  return Promise.all(texts.map((t) => translateOne(t, to)))
}
