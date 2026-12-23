// vite build 之後執行：產生專案、文章、404、sitemap.xml、robots.txt 和 _headers。
// 用法：node scripts/prerender.mjs [--outDir 路徑]
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { build } from 'vite'
import { load, root } from './lib/load.mjs'

const { values } = parseArgs({ options: { outDir: { type: 'string', default: 'dist' } } })
const outDir = resolve(root, values.outDir)
const home = join(outDir, 'index.html')
if (!existsSync(home)) throw new Error(`找不到 ${home}，請先執行 vite build。`)

function readSiteUrl() {
  const raw = (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`))?.trim()
  if (!raw) {
    console.warn('注意：沒有設定 SITE_URL，所以沒有 canonical、分享圖片和 sitemap.xml。正式發布前要設定。')
    return null
  }
  const url = URL.canParse(raw) ? new URL(raw) : null
  if (!url || !(url.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(url.hostname)) || url.pathname !== '/')
    throw new Error('SITE_URL 要是 https:// 開頭的網站首頁網址，例如 https://example.com')
  return url.origin
}

/** 靜態頁的樣式和字型，輸出到同一個 assets 資料夾，檔名帶雜湊 */
async function buildStyles() {
  const result = await build({
    root, configFile: false, logLevel: 'warn',
    build: {
      outDir, emptyOutDir: false, copyPublicDir: false, assetsInlineLimit: 0,
      rollupOptions: { input: join(root, 'src/pages/pages.css') },
    },
  })
  const css = [result].flat().flatMap((r) => r.output).find((o) => o.fileName.endsWith('.css'))
  return `/${css.fileName}`
}

/** 安全標頭以 vercel.json 為準，這裡轉成 Cloudflare Pages 和 Netlify 的格式 */
async function headersFile() {
  const { headers } = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8'))
  return headers
    .map((rule) => [rule.source.replace('(.*)', '*'), ...rule.headers.map((h) => `  ${h.key}: ${h.value}`)].join('\n'))
    .join('\n\n') + '\n'
}

const siteUrl = readSiteUrl()
const [css, page] = await Promise.all([buildStyles(), load('src/pages/render.tsx')])
const files = { ...page.renderSite({ siteUrl, css }), _headers: await headersFile() }

const index = await readFile(home, 'utf8')
if (!index.includes('og:title')) files['index.html'] = index.replace('</head>', () => `${page.homeTags(siteUrl)}\n  </head>`)

for (const [name, content] of Object.entries(files)) {
  const path = join(outDir, name)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, content)
}
if (siteUrl && !existsSync(join(outDir, 'og.png'))) console.warn('注意：還沒有 public/og.png（1200x630），分享時不會有預覽圖。')
console.log(`已產生 ${Object.keys(files).length} 個檔案：${Object.keys(files).join('、')}`)
