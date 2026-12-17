import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { useSettings } from '../shared/useSettings'
import { FloatingButton } from './FloatingButton'
import type { PageTranslator } from './pageTranslator'
import { SelectionTranslator } from './SelectionTranslator'

interface Props {
  translator: PageTranslator
  host: HTMLElement
}

export function App({ translator, host }: Props) {
  const [settings, update] = useSettings()
  const pageState = useSyncExternalStore(translator.subscribe, translator.getState)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = useCallback((message: string) => setToast(message), [])

  useEffect(() => {
    translator.onError(showToast)
  }, [translator, showToast])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(timer)
  }, [toast])

  if (!settings) return null

  return (
    <>
      <SelectionTranslator host={host} targetLang={settings.targetLang} trigger={settings.selection} />
      {settings.floatingButton && (
        <FloatingButton
          active={pageState.active}
          progress={pageState}
          top={settings.floatingTop}
          onToggle={() => translator.toggle()}
          onMove={(floatingTop) => update({ floatingTop })}
        />
      )}
      {toast && (
        <div className="bl-toast" role="status" onClick={() => setToast(null)}>
          {toast}
        </div>
      )}
    </>
  )
}
