import { defineManifest } from '@crxjs/vite-plugin'
import pkg from './package.json' with { type: 'json' }

export default defineManifest({
  manifest_version: 3,
  name: 'Bilingo',
  description: '划词翻译与整页双语对照',
  version: pkg.version,
  minimum_chrome_version: '120',
  icons: {
    16: 'icons/icon-16.png',
    32: 'icons/icon-32.png',
    48: 'icons/icon-48.png',
    128: 'icons/icon-128.png',
  },
  action: {
    default_title: 'Bilingo',
    default_popup: 'src/popup/index.html',
    default_icon: {
      16: 'icons/icon-16.png',
      32: 'icons/icon-32.png',
    },
  },
  options_page: 'src/options/index.html',
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  content_scripts: [
    {
      matches: ['http://*/*', 'https://*/*'],
      js: ['src/content/index.tsx'],
      run_at: 'document_idle',
    },
  ],
  permissions: ['storage', 'contextMenus', 'activeTab'],
  host_permissions: ['https://translate.googleapis.com/*'],
  optional_host_permissions: ['https://*/*', 'http://*/*'],
  commands: {
    'toggle-page': {
      suggested_key: { default: 'Alt+A', mac: 'Alt+A' },
      description: '翻译此页面 / 显示原文',
    },
  },
})
