import { useEffect, useState } from 'react'
import { getSettings, onSettingsChange, updateSettings, type Settings } from './settings'

export function useSettings() {
  const [settings, setSettings] = useState<Settings | null>(null)

  useEffect(() => {
    getSettings().then(setSettings)
    return onSettingsChange(setSettings)
  }, [])

  const update = (patch: Partial<Settings>) => {
    setSettings((s) => (s ? { ...s, ...patch } : s))
    return updateSettings(patch)
  }

  return [settings, update] as const
}
