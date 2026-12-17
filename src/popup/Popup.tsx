import { Languages, RotateCw, Settings, Undo2 } from 'lucide-react'
import { LogoMark } from '../shared/Logo'
import { useActiveTab, type ActiveTab } from './useActiveTab'

const isMac = navigator.platform.toLowerCase().includes('mac')
const SHORTCUT = isMac ? '⌥A' : 'Alt+A'

export function Popup() {
  const tab = useActiveTab()

  return (
    <div className="popup">
      <header className="popup-header">
        <div className="brand">
          <LogoMark size={22} />
          <span className="brand-name">Bilingo</span>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="打开设置"
          title="设置"
          onClick={() => chrome.runtime.openOptionsPage()}
        >
          <Settings size={17} strokeWidth={1.8} />
        </button>
      </header>

      <section className="page-panel">
        <PageAction tab={tab} />
      </section>
    </div>
  )
}

function PageAction({ tab }: { tab: ActiveTab }) {
  if (tab.availability === 'unsupported') {
    return (
      <>
        <button type="button" className="primary-btn" disabled>
          <Languages size={18} strokeWidth={1.9} />
          <span>翻译此页面</span>
        </button>
        <p className="page-note">浏览器内置页面和扩展商店页面不能翻译</p>
      </>
    )
  }

  if (tab.availability === 'reload') {
    return (
      <>
        <button
          type="button"
          className="primary-btn"
          onClick={() => {
            if (tab.id !== undefined) chrome.tabs.reload(tab.id)
            window.close()
          }}
        >
          <RotateCw size={17} strokeWidth={1.9} />
          <span>刷新页面以启用翻译</span>
        </button>
        <p className="page-note">这个页面是在安装 Bilingo 之前打开的</p>
      </>
    )
  }

  const { active, total, done, failed } = tab.page
  const pending = Math.max(0, total - done - failed)

  return (
    <>
      <button
        type="button"
        className={active ? 'primary-btn is-active' : 'primary-btn'}
        disabled={tab.availability === 'checking'}
        onClick={tab.toggle}
      >
        {active ? <Undo2 size={17} strokeWidth={1.9} /> : <Languages size={18} strokeWidth={1.9} />}
        <span>{active ? '显示原文' : '翻译此页面'}</span>
        <kbd>{SHORTCUT}</kbd>
      </button>
      {active && (
        <p className="page-note" aria-live="polite">
          已翻译 <b>{done}</b> 段
          {failed > 0 ? <span className="note-warn">，{failed} 段失败</span> : pending > 0 && <>，滚动页面会继续翻译</>}
        </p>
      )}
    </>
  )
}
