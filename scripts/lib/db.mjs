// 資料庫連線共用工具。連線字串、主機、帳號和密碼都不會出現在輸出裡。
import postgres from 'postgres'

/** 讀取並檢查環境變數裡的連線字串，格式不對時丟出不含內容的錯誤 */
export function readTarget(name) {
  const raw = process.env[name]?.trim()
  if (!raw) return null
  let url
  try {
    url = new URL(raw)
  } catch {
    throw new Error(`${name} 不是有效的連線字串。請從 Neon 的 Connect 視窗重新複製。`)
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.username || url.pathname.length < 2)
    throw new Error(`${name} 要以 postgresql:// 開頭，並包含角色、主機和資料庫名稱。`)
  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
  }
}

export function connect(target, options = {}) {
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(target.host)
  return postgres({
    ...target,
    // 一律驗證伺服器憑證。只有本機測試用的資料庫不走 TLS
    ssl: local ? false : 'verify-full',
    max: 1,
    connect_timeout: 10,
    idle_timeout: 5,
    // Neon 的 pooled 連線不適合用 prepared statement
    prepare: false,
    onnotice: (n) => n.severity === 'WARNING' && console.warn(`注意：${n.message}`),
    ...options,
  })
}

const hints = {
  '28P01': '密碼不對，或這個角色還沒有設定密碼。',
  28000: '這個角色不能登入。請確認已用 SQL 設定密碼。',
  '3D000': '找不到這個資料庫。請檢查連線字串最後的資料庫名稱。',
  '42P01': '找不到資料表。請先執行 npm run db:setup。',
  42703: '資料表是舊版。請先執行 npm run db:setup。',
  42501: '這個角色的權限不足。請確認環境變數放的是正確角色的連線字串。',
  23505: '資料重複，slug 或同一位居民的問題不能重複。',
}

/** 連得到資料庫，但帳號或資料庫名稱設定錯誤。這種情況重試沒有用 */
export const isConfigError = (e) => /^(28|3D)/.test(e?.code ?? '')
export const isConnectionError = (e) => /^(E[A-Z_]+|CONNECT_TIMEOUT|CONNECTION_\w+|DEADLINE|08\w{3}|57P0\d|53\d{3})$/.test(e?.code ?? '')

export function explain(error, target) {
  let message = String(error?.message ?? error)
  if (target) {
    const parts = [target.password, target.host, target.host.split('.')[0], target.username, target.database]
    for (const p of parts.filter((x) => x && x.length > 2)) message = message.replaceAll(p, '***')
  }
  message = message.replace(/postgres(ql)?:\/\/\S+/g, '***')
  return [hints[error?.code], error?.constraint_name && `不符合規則 ${error.constraint_name}。`, `${message}${error?.code ? `（${error.code}）` : ''}`]
    .filter(Boolean)
    .join(' ')
}

/** db:setup 和 db:seed 共用：用 web_owner 連線，做完關閉，失敗時回傳錯誤代碼 */
export async function asOwner(run) {
  let target, sql
  try {
    target = readTarget('DATABASE_URL_OWNER')
    if (!target) throw new Error('沒有設定 DATABASE_URL_OWNER。請把 web_owner 的連線字串放進 .env，做法見 docs/DATABASE.md。')
    sql = connect(target)
    await run(sql)
  } catch (e) {
    console.error(`失敗，資料庫沒有變更：${explain(e, target)}`)
    process.exitCode = 1
  } finally {
    await sql?.end({ timeout: 5 })
  }
}
