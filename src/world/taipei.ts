import type { WeatherKind } from './weather'

const KEY = 'annie-taipei-weather'
const FRESH = 20 * 60_000

/** WMO 天氣代碼對應到星球上的四種天氣 */
const kindOf = (code: number): WeatherKind =>
  code >= 95 ? 'storm' : (code >= 51 && code <= 67) || (code >= 80 && code <= 82) ? 'rain' : code >= 2 ? 'cloudy' : 'clear'

/**
 * 台北現在的天氣（Open-Meteo 公開資料，不需要金鑰，也不帶任何訪客資料）。
 * 連不上就當作晴天，不影響網站。
 */
export async function taipeiWeather(): Promise<WeatherKind> {
  try {
    const old = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    if (old && Date.now() - old.at < FRESH) return old.kind
  } catch { /* 無痕模式可能不給用 */ }
  try {
    const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=25.03&longitude=121.56&current=weather_code', {
      signal: AbortSignal.timeout(5000), referrerPolicy: 'no-referrer', credentials: 'omit',
    })
    const code = Number((await r.json())?.current?.weather_code)
    if (!r.ok || !Number.isFinite(code)) return 'clear'
    const kind = kindOf(code)
    try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), kind })) } catch { /* 同上 */ }
    return kind
  } catch {
    return 'clear'
  }
}
