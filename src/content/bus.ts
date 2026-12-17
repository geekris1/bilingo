type Listener = (text: string) => void

const listeners = new Set<Listener>()

/** 右键菜单的“翻译选中文字”通过这里通知划词卡片。 */
export const selectionBus = {
  emit(text: string) {
    for (const l of listeners) l(text)
  },
  on(listener: Listener) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}
