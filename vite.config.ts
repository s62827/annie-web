import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // 打包會移除授權聲明，另外輸出一份第三方授權清單
  build: { license: { fileName: 'licenses.md' } },
  plugins: [react()],
  // 只聽本機。Vite 開發伺服器的重大漏洞多半發生在對外網開放時，不要改成 0.0.0.0。
  // 檔案寫完、大小穩定後才重新讀取，避免編輯器存檔途中讀到空檔
  server: { host: '127.0.0.1', port: 5173, watch: { awaitWriteFinish: { stabilityThreshold: 150, pollInterval: 40 } } },
  preview: { host: '127.0.0.1', port: 4173 },
})
