/** ok 有顯示卡加速；soft 只能用 CPU 硬算，跑 3D 會非常慢；none 完全不支援 */
export type Gpu = 'ok' | 'soft' | 'none'

export function detectGpu(): Gpu {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (!gl) return 'none'
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name) ? 'soft' : 'ok'
  } catch {
    return 'none'
  }
}
