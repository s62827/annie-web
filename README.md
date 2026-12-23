# Annie 的小行星

![Annie 的小行星](public/og.png)

可以走進去玩的個人網站。從太空看見一顆小行星，降落之後在島上散步，跟居民聊天認識 Annie。

- **居民**各自知道 Annie 的一部分：技術、專案、經歷，還有這個網站怎麼做的
- **建築**可以推門進去，燈塔能爬到頂樓看海平線
- **海**可以搭船，點到海的另一邊會自動換船過去
- **天空**照台北現在的時間與天氣變化，日出、夕陽、月相都是真的
- 不想玩的人，往下捲就是一般的作品集網頁

## 技術

| 部分 | 使用 |
|---|---|
| 介面 | React 19、TypeScript、Vite 8 |
| 3D | Three.js（WebGL），模型與地形由程式生成 |
| 動畫 | GSAP |
| 內容 | `src/content/` 的檔案，加上建置時讀取的 GitHub 公開專案，產生靜態網頁。也可以改接 PostgreSQL（Neon） |
| 天氣 | Open-Meteo |

## 開始

需要 Node.js 24。

```bash
npm ci
npm run dev
```

打開 http://127.0.0.1:5173 。沒有設定資料庫也能執行，內容會用 `src/content/` 裡的檔案。

| 指令 | 用途 |
|---|---|
| `npm run build` | 讀取內容、檢查型別、產生靜態網頁到 `dist/` |
| `npm run preview` | 在本機看建置結果 |
| `npm test` | 執行測試 |
| `npm run security` | 掃描套件漏洞並核對簽章 |
| `npm run db:setup`、`npm run db:seed` | 建立資料表、寫入初始內容，見 [docs/DATABASE.md](docs/DATABASE.md) |

## 目錄

```
src/content   網站內容：個人資料、專案、居民的對話
src/data      合併資料庫與本機內容
src/site      太空頁、專案頁、設定
src/world     星球：地形、居民、海、天空、天氣、室內、聲音
src/pages     專案與文章的靜態網頁
db、scripts   資料表與內容工具
docs          資料庫、資安說明
```

## 新增專案

在 GitHub 新增一個公開的 repository，並填好說明（Description）。下次建置時，島上會自動多一棟房子，可以走進去看。

要自己寫完整介紹，就編輯 `src/content/projects.ts`；有接 Neon 時，也可以在 `projects` 資料表新增一筆。

## 資安

套件鎖定版本、不執行安裝腳本、只安裝上架滿 7 天的版本。連線字串只放在 `.env`，不進版本庫，也不會出現在前端程式裡。詳見 [docs/SECURITY.md](docs/SECURITY.md)。

## 授權

程式碼採用 [MIT License](LICENSE)。個人資料、履歷文字與文章不在授權範圍內，請勿轉載。
第三方套件與字型依各自的授權使用。
