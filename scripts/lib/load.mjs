// 用 Vite 讀取 src 裡的 TypeScript 模組，讓腳本和網站使用同一份內容與型別
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

export const root = fileURLToPath(new URL('../../', import.meta.url))

export async function load(path) {
  const { module } = await runnerImport(`${root}${path}`.replaceAll('\\', '/'), { root, configFile: false, logLevel: 'error' })
  return module
}
