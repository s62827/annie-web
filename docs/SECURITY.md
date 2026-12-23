# 安全檢查

檢查日期：2026-12-23。範圍是當天的 `package-lock.json`（84 個套件，含各平台的選用執行檔）、原始碼和正式版建置結果。

## 結果

目前沒有已知漏洞，也沒有需要立刻處理的問題。

| 項目 | 結果 |
| --- | --- |
| 已知漏洞 | `npm audit` 0 筆，OSV 查詢 84 個套件 0 筆 |
| 惡意套件紀錄 | OSV 和 GitHub 的紀錄都沒有涵蓋目前鎖定的版本 |
| 套件來源 | 84 個都來自 registry.npmjs.org，都有 sha512 雜湊，registry 簽章全部驗證通過 |
| 來源證明（provenance） | 84 個中有 34 個提供。three、gsap、typescript 和 @types 系列沒有 |
| 安裝腳本 | 只有 `fsevents`（macOS 專用，Windows 不會安裝） |
| 開發伺服器 | 只監聽 127.0.0.1:5173 |
| 原始碼 | 沒有 `innerHTML`、`eval`、對外請求、密鑰或 Email |
| 正式版建置 | 沒有 source map、本機路徑或外部資源，字型全部自架 |

兩個會被誤認成漏洞的紀錄：

- **picomatch 4.0.7**：GitHub 有一筆高風險通報 GHSA-fc5q-39xc-vjpf，範圍包含這個版本。通報已在 2026-11-18 撤回，理由是「不是安全問題」，所以 npm 和 OSV 都不列。
- **fsevents**：惡意程式紀錄只涵蓋 1.2.11 以前的版本，這裡鎖定的是 2.3.3。

Vite 的重大漏洞 CVE-2026-140097（開發伺服器對外開放時可被遠端執行程式）不影響目前的 8.4.3。除了比對版本範圍，也在隔離的測試專案照通報的步驟試過，注入沒有成功。

## 直接相依套件

「通過」代表 npm、OSV 都沒有有效的漏洞通報，而且簽章驗證成功。

| 套件 | 版本 | 結果 | 授權 |
| --- | --- | --- | --- |
| @fontsource-variable/bodoni-moda | 5.3.1 | 通過 | OFL-1.1 |
| @fontsource-variable/chiron-goround-tc | 5.3.2 | 通過 | OFL-1.1 |
| @fontsource-variable/mona-sans | 5.3.1 | 通過 | OFL-1.1（保留字型名稱 Mona） |
| @fontsource-variable/noto-sans-tc | 5.3.2 | 通過 | OFL-1.1 |
| @fontsource-variable/noto-serif-tc | 5.3.2 | 通過 | OFL-1.1 |
| gsap | 3.15.1 | 通過 | GSAP Standard License（非開源） |
| react | 19.3.1 | 通過 | MIT |
| react-dom | 19.3.1 | 通過 | MIT |
| three | 0.187.0 | 通過 | MIT |
| @types/react（開發用） | 19.3.4 | 通過 | MIT |
| @types/react-dom（開發用） | 19.3.0 | 通過 | MIT |
| @types/three（開發用） | 0.187.0 | 通過 | MIT |
| @vitejs/plugin-react（開發用） | 6.3.1 | 通過 | MIT |
| typescript（開發用） | 7.0.2 | 通過 | Apache-2.0 |
| vite（開發用） | 8.4.3 | 通過 | MIT |

授權重點：

- **GSAP**：任何網站都能免費使用，包含商業用途。禁止的是拿來做「不寫程式就能編輯動畫」、和 Webflow 競爭的工具，也不能移除它的版權聲明。個人作品集沒有問題。
- **字型**：OFL 允許自架和商用，散布時要附上版權與授權文字，字型不能單獨販售。不要自行修改 Mona Sans 後仍以 Mona 為名散布。
- **待處理**：目前建置時會把 JavaScript 裡的授權聲明全部移除，輸出也沒有附授權檔。公開前要補上，做法見下方清單。

## 目前的保護

`.npmrc` 的四個設定都在 npm 11.17.0 實際測過：

| 設定 | 作用 | 限制 |
| --- | --- | --- |
| `ignore-scripts=true` | 安裝時不執行套件的腳本 | `npm run` 的 pre / post 腳本也不會執行 |
| `min-release-age=7` | 不選用上架未滿 7 天的版本 | 只在挑選新版本時有效。已寫進 `package-lock.json` 的版本不會再檢查 |
| `save-exact=true` | 新增套件時寫入精確版本 | 無 |
| `audit-level=low` | 有低風險以上漏洞時，`npm audit` 回傳失敗 | npm 預設就是這樣，沒有額外效果 |

其他保護：

- `vite.config.ts` 把開發和預覽伺服器綁在 127.0.0.1。不要加 `--host`，也不要改成 0.0.0.0。
- `.gitignore` 已排除 `.env` 和 `.env.*`。
- 網址參數只用來比對固定清單，不會直接寫進 HTML。

## 重新檢查

在專案資料夾執行：

```powershell
# 漏洞和簽章。簽章只檢查這台電腦有安裝的套件
npm run security

# 用 OSV 再查一次。後面的陣列是空的就代表沒有
node -e "const l=require('./package-lock.json').packages;const q=Object.keys(l).filter(k=>k).map(k=>({package:{name:k.split('node_modules/').pop(),ecosystem:'npm'},version:l[k].version}));fetch('https://api.osv.dev/v1/querybatch',{method:'POST',body:JSON.stringify({queries:q})}).then(r=>r.json()).then(r=>console.log(q.length,r.results.flatMap((x,i)=>x.vulns?[q[i].package.name+' '+x.vulns.map(v=>v.id)]:[])))"

# 開發伺服器開著時，LISTENING 那行應該只有 127.0.0.1
netstat -ano | findstr :5173

# 有哪些套件可以更新
npm outdated
```

## 公開前要做的事

### 建置與內容

- [ ] 移除沒選上的版型。目前三個版型都會進正式版，任何人都能用 `?variant=` 切換。切換列本身不會出現，但它的 CSS 還在。
- [ ] 在 `vite.config.ts` 加上 `build: { license: { fileName: 'licenses.md' } }`，並在網站放一個連結。已試過，會列出字型、React 和 three 的授權全文。GSAP 只會列出授權名稱與網址。
- [ ] 確認作品內容可以公開，尤其是團隊專案的數字、客戶資訊和截圖。

### 安全標頭

- [ ] 用主機的 HTTP 標頭設定，不要寫在 HTML 的 meta，因為 `frame-ancestors` 在 meta 無效。

```text
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Strict-Transport-Security: max-age=31536000
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

這組 CSP 用當天的正式版在 Edge 測過三個版型，WebGL 和字型正常載入，沒有違規。`font-src` 需要 `data:`，因為 Vite 會把很小的字型檔直接寫進 CSS。

之後如果加入 3D 模型，要跟著放寬，改完重新測試：

| 用到的功能 | 要加的設定 |
| --- | --- |
| GLB 模型內嵌貼圖 | `img-src` 和 `connect-src` 加 `blob:` |
| Draco 或 KTX2 壓縮 | 另加 `worker-src 'self' blob:`，`script-src` 加 `'wasm-unsafe-eval'` |
| Meshopt 壓縮 | `script-src` 加 `'wasm-unsafe-eval'` |

### 資料庫（Neon）

- [ ] 連線字串只放在伺服器端的環境變數。名稱不要用 `VITE_` 開頭，Vite 會把這類變數寫進前端程式。
- [ ] 網站用的角色要用 SQL 建立，只給需要的資料表權限。在 Neon Console 或 API 建立的角色會自動取得 `neon_superuser`，權限太大。
- [ ] 公開頁面用唯讀角色。資料表變更用另一個角色，不放進網站的環境變數。
- [ ] 查詢一律用參數，不要拼接字串。
- [ ] 內容改從資料庫讀取後，連結只接受 `https:` 和 `mailto:`，文章內容不要直接當成 HTML 輸出。

### 表單

- [ ] 任何表單都要在伺服器端限制頻率、檢查欄位和長度。

### 更新

- [ ] 每月執行一次 `npm run security` 和 `npm outdated`。看到重大漏洞時不等每月檢查。
- [ ] 部署時用 `npm ci`，並把 `package-lock.json` 納入版本控制。
- [ ] 修補版上架未滿 7 天但必須立刻更新時，只對那一次安裝加 `--min-release-age=0`，不要改 `.npmrc`。
