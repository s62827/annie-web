# 安全檢查

檢查日期：2026-12-23。範圍是當天的 `package-lock.json`（81 個套件，含各平台的選用執行檔）、原始碼和線上版。

## 結果

目前沒有已知漏洞，也沒有需要立刻處理的問題。

| 項目 | 結果 |
| --- | --- |
| 已知漏洞 | `npm audit` 0 筆，OSV 查詢 81 個套件 0 筆 |
| 套件來源 | 都來自 registry.npmjs.org，registry 簽章驗證通過 |
| 開發伺服器 | 只監聽 127.0.0.1 |
| 對外請求 | 只有一個：向 Open-Meteo 查台北天氣，不帶任何個人資料 |
| 密鑰 | 原始碼和建置結果都沒有 |
| 公開的個人資料 | 只有 `src/content/profile.ts` 裡的內容，Email 是刻意公開的 |
| 字型、音效、圖片 | 全部自架 |
| 第三方授權 | 建置時輸出 `licenses.md` |

一個會被誤認成漏洞的紀錄：**picomatch 4.0.7** 有一筆高風險通報 GHSA-fc5q-39xc-vjpf，已在 2026-11-18 撤回，理由是「不是安全問題」，所以 npm 和 OSV 都不列。

## 直接相依套件

| 套件 | 版本 | 授權 |
| --- | --- | --- |
| @fontsource-variable/chiron-goround-tc | 5.3.2 | OFL-1.1 |
| gsap | 3.15.1 | GSAP Standard License（非開源，網站可免費使用） |
| react、react-dom | 19.3.1 | MIT |
| three | 0.187.0 | MIT |
| @types/react（開發用） | 19.3.4 | MIT |
| @types/react-dom（開發用） | 19.3.0 | MIT |
| @types/three（開發用） | 0.187.0 | MIT |
| @vitejs/plugin-react（開發用） | 6.3.1 | MIT |
| postgres（開發用，只在建置時使用） | 3.4.11 | Unlicense |
| typescript（開發用） | 7.0.2 | Apache-2.0 |
| vite（開發用） | 8.4.3 | MIT |

## 目前的保護

**安裝套件**（`.npmrc`）

| 設定 | 作用 |
| --- | --- |
| `ignore-scripts=true` | 安裝時不執行套件的腳本 |
| `min-release-age=7` | 不選用上架未滿 7 天的版本。已寫進 `package-lock.json` 的版本不會再檢查 |
| `save-exact=true` | 新增套件時寫入精確版本 |

**線上網站**（`vercel.json`）

- Content-Security-Policy 只允許自己的檔案，加上 `https://api.open-meteo.com`。
- 不能被別的網站嵌入，也不會要求相機、麥克風或定位權限。
- 一律使用 HTTPS。

加入新的外部服務時，要把網址加進 CSP 的 `connect-src`，不然瀏覽器會擋下來。

**程式**

- 網址參數只用來比對固定清單，不會寫進 HTML。
- 資料庫和 GitHub 的內容在建置時檢查格式，連結只接受 `https:` 和 `mailto:`。
- 開發和預覽伺服器綁在 127.0.0.1。不要加 `--host`，也不要改成 0.0.0.0。
- `.env` 和 `.env.*` 不會進版本控制。

## 重新檢查

```powershell
# 漏洞和簽章
npm run security

# 有哪些套件可以更新
npm outdated
```

每月執行一次。看到重大漏洞時不等每月檢查。修補版上架未滿 7 天但必須立刻更新時，只對那一次安裝加 `--min-release-age=0`，不要改 `.npmrc`。

## 使用資料庫時

- 連線字串只放在伺服器端的環境變數。名稱不要用 `VITE_` 開頭，Vite 會把這類變數寫進前端程式。
- 建置用的角色只給讀取權限。在 Neon Console 建立的角色會自動取得 `neon_superuser`，權限太大，要改用 SQL 建立。
- 做法寫在 [DATABASE.md](DATABASE.md)。
