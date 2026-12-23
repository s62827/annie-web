# 資料庫與內容發布

網站是靜態檔案。內容放在 Neon 的 PostgreSQL，只有**建置時**會讀取一次，寫進 `src/data/content.json`，再產生網頁。訪客不會連到資料庫，連線字串也不會出現在瀏覽器。

沒有設定資料庫時，網站使用 `src/content` 裡的內容，一樣可以開發和建置。

## 第一次設定

### 1. 建立 Neon 專案

在 Neon 新增專案，區域選 **AWS Asia Pacific (Singapore)**，離台灣最近。其他維持預設。

### 2. 建立兩個角色

1. 打開 Neon 的 **SQL Editor**，貼上 `db/roles.sql` 的全部內容並執行。
2. 在自己的電腦執行兩次，得到兩組密碼：

   ```powershell
   node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
   ```

3. 回到 SQL Editor，換成剛才的密碼後執行：

   ```sql
   alter role web_owner login password '第一組密碼';
   alter role web_build login password '第二組密碼';
   ```

角色一定要用 SQL 建立。用 Neon 主控台的按鈕建立，權限會太大。

### 3. 放好連線字串

在 Neon 按 **Connect**，關掉 Connection pooling，複製連線字串。把裡面的角色和密碼換成下表的角色，主機和資料庫名稱不用改：

```text
postgresql://角色:密碼@ep-……aws.neon.tech/neondb?sslmode=require
```

| 變數 | 角色 | 放在哪裡 |
| --- | --- | --- |
| `DATABASE_URL_OWNER` | `web_owner`，可以寫入 | 只放自己電腦的 `.env` |
| `DATABASE_URL` | `web_build`，唯讀 | 自己電腦的 `.env`，以及部署平台的環境變數 |
| `SITE_URL` | 正式網址，例如 `https://example.com` | 同上 |
| `GITHUB_USER` | GitHub 帳號名稱，見「從 GitHub 帶入專案」 | 同上 |

把 `.env.example` 複製成 `.env` 再填。`.env` 不會進版本控制，但專案在 OneDrive 資料夾裡，會同步到你的 OneDrive。不想同步的話，用完就把 `DATABASE_URL_OWNER` 清空。

不要在 Vercel 安裝 Neon 的整合功能，它會自動放入權限較大的連線字串。

### 4. 建立資料表，放入現有內容

```powershell
npm run db:setup      # 建立資料表，可以重複執行
npm run db:seed       # 放入 src/content 的內容，已有的資料不會被改掉
npm run content:pull  # 讀取一次，確認連線正常
```

最後一個指令會列出「資料庫：幾個專案、幾篇文章、幾則居民問答」，看到就代表連線正常。

## 新增或修改內容

在 Neon 打開 **Tables**，選 `public` 底下的資料表。

- 新增：**Insert > Row**，填好後按 **Submit changes**。
- 修改：點兩下儲存格，改完按 Enter，再按 **Submit**。
- `id`、`created_at`、`updated_at` 不用填。
- `status` 是 `draft` 時不會出現在網站，改成 `published` 才會。

### 文章：`posts`

| 欄位 | 內容 |
| --- | --- |
| `slug` | 網址名稱，只能用小寫英文、數字和連字號。`ai-errors` 的網址是 `/blog/ai-errors/` |
| `title` | 標題 |
| `summary` | 列表和分享預覽用的簡介，300 字以內 |
| `body` | 內文，Markdown 格式 |
| `published_at` | 可以留空，發布時會填入現在的時間。填未來的時間，要等時間到之後再發布一次才會出現 |

Markdown 支援標題、粗體、斜體、清單、引用、程式碼、表格和連結。HTML 會直接顯示成文字。圖片放在 `public/images/`，內文寫 `![說明](/images/檔名.png)`；外部圖片只會變成連結。

### 專案：`projects`

`sort_order` 數字小的排前面，第一個是主要專案。`repo` 和 `demo` 是程式碼和成品的網址，可以留空，只接受 `https://`。`title_lines` 是大標題的斷行，可以留空。`stack` 是文字陣列，例如 `{Python,FastAPI}`。

三個 JSON 欄位的格式如下，欄位名稱要完全一樣，值都用雙引號：

```json
scale       [{"value": "14 萬多", "label": "道題目"}]
work        [{"title": "標題", "body": "說明", "status": "可以省略"}]
challenges  [{"title": "標題", "problem": "問題", "approach": "做法"}]
```

### 個人資料：`profile`

只有一列。這裡的內容全部會公開。

```json
education   [{"school": "學校", "degree": "可以留空", "period": "可以留空"}]
experience  [{"period": "期間", "company": "可以留空", "title": "可以留空", "body": "可以留空"}]
contacts    [{"label": "GitHub", "href": "https://github.com/帳號"}]
```

`about_me` 是文字陣列，一項一句。`contacts` 的 `href` 只接受 `https://` 或 `mailto:`，留空就只顯示文字。

### 居民的補充問答：`resident_topics`

`resident` 填居民代號：`keeper` 阿燈、`miller` 米勒、`astronomer` 星星、`foreman` 阿旗、`maker` 阿築、`writer` 墨墨、`captain` 阿海。`ask` 是問題，40 字以內。`answer` 是文字陣列，一項是一句。問題和原本的相同時，會取代原本的回答。

### 存檔時出現錯誤

訊息會有規則名稱：

| 名稱結尾 | 意思 |
| --- | --- |
| `_slug_format` | `slug` 有大寫、空白或中文 |
| `_ready_to_publish` | 還有必填欄位是空的，先補齊再改成 `published` |
| `_format` | JSON 的欄位名稱不對、少了欄位，或值不是文字 |
| `_link`、`_links` | 連結不是 `https://`（聯絡方式也接受 `mailto:`） |

## 從 GitHub 帶入專案

設定 `GITHUB_USER` 之後，每次建置都會讀取這個帳號的公開 repository，加在專案清單的最後面，星球上也會多一棟建築。資料寫進 `content.json`，不會寫回 Neon。

**一定要填 repository 的說明（Description）**，沒有說明的不會列出。在 repository 頁面右側 About 旁的齒輪修改：

| GitHub 的欄位 | 網站上的用途 |
| --- | --- |
| Description | 標題和簡介。寫成 `記帳機器人：傳訊息就能記帳`，冒號前面是標題 |
| Website | 成品網址 |
| Topics | 技術，和程式語言列在一起 |
| README 的第一段 | 接在簡介後面，只取文字 |

不會列出：私人、fork、已封存、空的 repository，以及這個網站自己。

- 想隱藏某個專案：加上 topic `hidden`。
- 想列出這個網站自己：加上 topic `show`。
- 想寫得更完整：在 Neon 的 `projects` 新增一列，`repo` 填同一個 GitHub 網址。網站會改用你寫的版本，不會重複。

GitHub 每小時只讓同一個 IP 讀取 60 次，部署平台的 IP 是共用的，容易用完。建議在 GitHub 建立 fine-grained token，範圍選 **Public repositories**，不勾任何權限，放進部署平台的環境變數 `GITHUB_TOKEN`。過期後建置會停止並說明原因，線上網站不變。

### 每天自動更新

`.github/workflows/deploy-refresh.yml` 每天凌晨請部署平台重新建置一次。

1. 在部署平台建立 deploy hook。Vercel 在專案的 **Settings > Git > Deploy Hooks**。
2. 在這個網站的 GitHub repository，打開 **Settings > Secrets and variables > Actions**，新增 `DEPLOY_HOOK_URL`，貼上剛才的網址。

不想等到隔天，就到 **Actions > 重新建置網站 > Run workflow**。公開的 repository 連續 60 天沒有任何更新時，GitHub 會停用排程，要到同一頁重新啟用。

## 發布

改完資料庫，網站不會立刻變，要重新建置一次。可以等每天的自動更新，或是手動：

- **Vercel**：專案的 Deployments，最新一筆的選單選 **Redeploy**。設定已寫在 `vercel.json`。
- **Cloudflare Pages、Netlify**：重新部署。建置指令 `npm run build`，輸出資料夾 `dist`，環境變數再加一個 `CONTENT_STRICT=1`。

想先在自己的電腦看：

```powershell
npm run build
npm run preview   # 打開 http://127.0.0.1:4173
```

專案、部落格和文章頁只有建置後才看得到，`npm run dev` 只有星球。

## 出問題時

| 狀況 | 結果 |
| --- | --- |
| 沒有設定 `DATABASE_URL` | 用上次讀取的內容，從未讀取過就用 `src/content` |
| 連不到資料庫 | 自己的電腦：用上次讀取的內容繼續。部署平台：停止建置，線上網站不變 |
| 連不到 GitHub，或讀取次數用完 | 保留上次讀到的 GitHub 專案，繼續建置。從未讀取過時，部署平台會停止建置，線上網站不變 |
| 密碼、帳號名稱、token 錯誤，或內容格式不對 | 停止建置，並說明原因 |
| 所有專案都改成 `draft` | 網站會用回 `src/content` 的專案 |

`src/data/content.json` 要一起放進版本控制，裡面只有已公開的內容。不要手動修改。
