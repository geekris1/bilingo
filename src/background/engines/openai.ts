import { languageName } from '../../shared/languages'
import type { TranslateResult } from '../../shared/messages'
import type { OpenAIConfig } from '../../shared/settings'

function endpoint(baseUrl: string) {
  return `${baseUrl.replace(/\/+$/, '')}/chat/completions`
}

async function complete(config: OpenAIConfig, system: string, user: string): Promise<string> {
  if (!config.apiKey || !config.model) {
    throw new Error('AI 翻译还没配置好，请在设置页填写 API Key 和模型名')
  }
  let res: Response
  try {
    res = await fetch(endpoint(config.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    })
  } catch {
    throw new Error('连不上 AI 接口，请检查接口地址和网络，或在设置页重新授权该地址')
  }
  if (res.status === 401) throw new Error('AI 接口拒绝了 API Key，请检查 Key 是否正确')
  if (res.status === 429) throw new Error('AI 接口限流或额度用完了，请稍后再试')
  if (!res.ok) throw new Error(`AI 接口返回错误 ${res.status}`)
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  const content = data.choices?.[0]?.message?.content
  if (typeof content !== 'string') throw new Error('AI 接口返回了无法识别的结果')
  return content.trim()
}

function systemPrompt(to: string) {
  return [
    `You are a professional translator. Translate the user's text into ${languageName(to)} (${to}).`,
    'Keep the meaning, tone and formatting. Keep proper nouns, code, URLs and numbers unchanged.',
    'Output only the translation, without explanations.',
  ].join(' ')
}

function parseArray(content: string, count: number): string[] | null {
  const start = content.indexOf('[')
  const end = content.lastIndexOf(']')
  if (start < 0 || end <= start) return null
  try {
    const arr = JSON.parse(content.slice(start, end + 1)) as unknown
    if (Array.isArray(arr) && arr.length === count && arr.every((x) => typeof x === 'string')) {
      return arr as string[]
    }
  } catch {
    return null
  }
  return null
}

export async function openaiTranslate(
  texts: string[],
  to: string,
  config: OpenAIConfig,
): Promise<TranslateResult[]> {
  if (texts.length === 1) {
    return [{ text: await complete(config, systemPrompt(to), texts[0]) }]
  }
  const system = `${systemPrompt(to)} The input is a JSON array of strings. Reply with a JSON array of the same length, where each item is the translation of the item at the same index.`
  const content = await complete(config, system, JSON.stringify(texts))
  const arr = parseArray(content, texts.length)
  if (arr) return arr.map((text) => ({ text }))
  return Promise.all(texts.map(async (t) => ({ text: await complete(config, systemPrompt(to), t) })))
}
