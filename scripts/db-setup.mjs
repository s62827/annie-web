// 建立或更新資料表。可以重複執行，不會刪除資料。
import { readFile } from 'node:fs/promises'
import { asOwner } from './lib/db.mjs'

const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8')

await asOwner(async (sql) => {
  // 整份檔案在同一個交易裡執行，任何一段失敗就全部取消
  await sql.begin((tx) => tx.unsafe(schema).simple())
  console.log('資料表已是最新版本。')
})
