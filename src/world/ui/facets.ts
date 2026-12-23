const mix = (a: number, b: number, k: number) => Math.round(a + (b - a) * k)
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** 同一個顏色的受光面（k > 0）與背光面（k < 0），陰影偏藍，和星球的光一致 */
export function shade(hex: string, k: number) {
  const from = rgb(hex)
  const to = rgb(k > 0 ? '#fffaf4' : '#17405a')
  return `rgb(${from.map((v, i) => mix(v, to[i], Math.abs(k))).join(' ')})`
}
