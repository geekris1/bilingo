export interface Language {
  code: string
  name: string
}

export const LANGUAGES: Language[] = [
  { code: 'zh-CN', name: '简体中文' },
  { code: 'zh-TW', name: '繁體中文' },
  { code: 'en', name: 'English' },
  { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'es', name: 'Español' },
  { code: 'pt', name: 'Português' },
  { code: 'it', name: 'Italiano' },
  { code: 'ru', name: 'Русский' },
  { code: 'vi', name: 'Tiếng Việt' },
  { code: 'th', name: 'ไทย' },
  { code: 'ar', name: 'العربية' },
]

const DETECTED_NAMES: Record<string, string> = {
  zh: '中文',
  'zh-CN': '中文',
  'zh-TW': '中文',
  en: '英语',
  ja: '日语',
  ko: '韩语',
  fr: '法语',
  de: '德语',
  es: '西班牙语',
  pt: '葡萄牙语',
  it: '意大利语',
  ru: '俄语',
  vi: '越南语',
  th: '泰语',
  ar: '阿拉伯语',
}

export function languageName(code: string | undefined): string {
  if (!code) return '自动检测'
  return (
    LANGUAGES.find((l) => l.code === code)?.name ??
    DETECTED_NAMES[code] ??
    DETECTED_NAMES[baseLang(code)] ??
    code
  )
}

export function detectedName(code: string | undefined): string {
  if (!code) return '自动检测'
  return DETECTED_NAMES[code] ?? DETECTED_NAMES[baseLang(code)] ?? code
}

export function baseLang(code: string): string {
  return code.toLowerCase().split('-')[0]
}

export function sameLanguage(a: string | undefined, b: string): boolean {
  if (!a) return false
  return baseLang(a) === baseLang(b)
}

const SCRIPT_TESTS: Record<string, RegExp> = {
  zh: /\p{Script=Han}/u,
  ja: /[\p{Script=Hiragana}\p{Script=Katakana}]/u,
  ko: /\p{Script=Hangul}/u,
  ru: /\p{Script=Cyrillic}/u,
  ar: /\p{Script=Arabic}/u,
  th: /\p{Script=Thai}/u,
}

/** 文本主体已经是目标语言的书写系统时返回 true，用来跳过无需翻译的段落。 */
export function looksLikeTarget(text: string, target: string): boolean {
  const test = SCRIPT_TESTS[baseLang(target)]
  if (!test) return false
  const letters = text.match(/\p{L}/gu)
  if (!letters || letters.length === 0) return true
  let hits = 0
  for (const ch of letters) if (test.test(ch)) hits++
  if (baseLang(target) === 'zh' && /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) {
    return false
  }
  return hits / letters.length >= 0.5
}
