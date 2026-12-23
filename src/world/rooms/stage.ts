// 房間共用的舞台：材質、光暈、火焰、窗景、鏡頭與互動點
import * as THREE from 'three'
import { exhibits } from '../../content/exhibits'
import type { Frame, HouseId, RoomId, Spot } from '../types'
import { ATLAS, bake, Sculpt, seeded, type P } from './sculpt'
import { BODY, walkable, type Walk } from './solid'

export interface Room {
  id: RoomId | HouseId
  /** 自己的背景與燈光，在室內時取代星球來畫 */
  scene: THREE.Scene
  /** 已經對好的鏡頭 */
  view: THREE.PerspectiveCamera
  /** 依畫面比例調整鏡頭，直式手機會退遠並看到整棟剖面 */
  frameFor(aspect: number): void
  /** heading 是繞 y 軸的角度，前方為 (sin, 0, cos)，0 面向鏡頭 */
  entry: { x: number; z: number; heading: number }
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
  blockers: { x: number; z: number; r: number }[]
  spots: Spot[]
  /** 觸發某個互動點的小動作。play 會自己呼叫；read 和 leave 由整合端在點擊時呼叫 */
  nudge(spotId: string): void
  /** 可以爬的樓梯：t 從 0（地面）到 1（頂端），寫入腳踩的位置，回傳朝向 */
  stairs?: { seconds: number; path(t: number, out: THREE.Vector3): number }
  /** 爬樓梯時鏡頭跟著升高，0 地面、1 頂端 */
  setLevel?(t: number): void
  /** 把位置推回走得到的地方，牆和家具都算在內 */
  keepIn?(p: { x: number; z: number }): void
  /** 檢查用 */
  walk?: Walk
  update(f: Frame): void
  dispose(): void
}

/** 閃爍頻道：0 恆亮，1 火，2 燈，3 各房間自訂 */
export const FIRE = 1, LAMP = 2, OWN = 3

const HEAD = /* glsl */ `
varying vec3 vFx; varying vec3 vAt;`

/** 全房間共用的著色：頂點色、光澤、自發光、掃光，最後把過曝的地方柔和收住 */
function skin(map: THREE.Texture, u: { chan: THREE.IUniform; mark: THREE.IUniform; low: THREE.IUniform; high: THREE.IUniform }, side: THREE.Side = THREE.FrontSide) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.86, side })
  m.customProgramCacheKey = () => 'annie-room'
  m.onBeforeCompile = (s) => {
    s.uniforms.uChan = u.chan
    s.uniforms.uMark = u.mark
    s.uniforms.uLow = u.low
    s.uniforms.uHigh = u.high
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 aFx;${HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFx = aFx;
        #ifdef USE_INSTANCING
          vAt = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;
        #else
          vAt = (modelMatrix * vec4(position, 1.)).xyz;
        #endif`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>${HEAD}\nuniform float uChan[4]; uniform vec3 uMark, uLow, uHigh;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .3, vFx.x);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vFx.y * uChan[int(vFx.z + .5)];\ndiffuseColor.rgb *= 1. - min(vFx.y, 1.);')
      .replace('#include <opaque_fragment>', `
        {
          vec3 V = normalize(vViewPosition);
          vec3 R = inverseTransformDirection(reflect(-V, normal), viewMatrix);
          // 假的環境反射：黃銅不需要環境貼圖也有上亮下暗
          float up = smoothstep(-.35, .85, R.y), rim = pow(1. - saturate(dot(V, normal)), 3.);
          outgoingLight += vFx.x * (mix(uLow, uHigh, up) * (diffuseColor.rgb * .75 + rim * .25) + uHigh * diffuseColor.rgb * pow(saturate(1. - abs(R.x * .8 + R.y * .5 - .55) * 3.), 2.) * .7);
          // 展品定時掃過一道光
          float band = 1. - smoothstep(0., .03, abs(vAt.x * .55 + vAt.y - uMark.x));
          outgoingLight += (diffuseColor.rgb * .5 + vec3(.16, .13, .08)) * band * uMark.y;
          outgoingLight += diffuseColor.rgb * uMark.z;
          // 收過曝：大部分照最亮的色版等比縮，火光旁才會是橘色而不是死黃
          vec3 each = min(outgoingLight, .7) + .3 * (1. - exp(-max(outgoingLight - .7, 0.) / .42));
          float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), soft = min(peak, .7) + .3 * (1. - exp(-max(peak - .7, 0.) / .42));
          outgoingLight = mix(each, outgoingLight * (soft / max(peak, 1e-4)), .6);
        }
        #include <opaque_fragment>`)
  }
  return m
}

/** 加法混合的小光點：光暈、星芒、灰塵、火星、螢火蟲，全部一次畫完 */
export const SOFT = 0, STAR = 1, DOT = 2
export const HOLD = 0, WINK = 1, DUST = 2, SPARK = 3, FLY = 4, TWINKLE = 5, BURST = 6
class Glows {
  private a: number[] = []
  private c: number[] = []
  private f: number[] = []
  private m: number[] = []
  /** size 是世界單位；push 往鏡頭推多少，避免被牆切掉 */
  add(x: number, y: number, z: number, size: number, hex: string, gain = 1, o: { shape?: number; chan?: number; move?: number; phase?: number; sx?: number; sy?: number; speed?: number } = {}) {
    const c = new THREE.Color(hex)
    this.a.push(x, y, z, size)
    this.c.push(c.r * gain, c.g * gain, c.b * gain)
    this.f.push(o.shape ?? SOFT, o.chan ?? 0, o.phase ?? 0)
    this.m.push(o.move ?? HOLD, o.sx ?? 0, o.sy ?? 0, o.speed ?? 1)
  }
  build(time: THREE.IUniform, chan: THREE.IUniform, still: THREE.IUniform, burst: THREE.IUniform) {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(this.a), 4))
    g.setAttribute('iCol', new THREE.InstancedBufferAttribute(new Float32Array(this.c), 3))
    g.setAttribute('iFx', new THREE.InstancedBufferAttribute(new Float32Array(this.f), 3))
    g.setAttribute('iMove', new THREE.InstancedBufferAttribute(new Float32Array(this.m), 4))
    g.instanceCount = this.a.length / 4
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uTime: time, uChan: chan, uStill: still, uBurst: burst },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 iAt, iMove; attribute vec3 iCol, iFx;
        uniform float uTime, uChan[4], uStill; uniform vec4 uBurst;
        varying vec2 vP; varying vec3 vC; varying float vS;
        void main() {
          vec3 p = iAt.xyz; float t = uTime, k = 1., grow = 1., ph = iFx.z;
          if (iMove.x == 1.) { // 星芒：偶爾亮一下
            float l = fract(t * .17 * iMove.w + ph);
            k = max(smoothstep(0., .05, l) * smoothstep(.15, .06, l), uStill * .55); grow = .5 + .5 * k;
          } else if (iMove.x == 2.) { // 灰塵
            vec3 h = fract(vec3(ph * 7.13, ph * 13.7, ph * 29.1) + t * vec3(.011, .007, .009) * iMove.w);
            p += (h - .5) * vec3(iMove.y, iMove.z, iMove.y);
            k = (.55 + .45 * sin(t * 1.3 + ph * 40.)) * smoothstep(0., .15, h.y) * smoothstep(1., .85, h.y);
          } else if (iMove.x == 3.) { // 火星往上飄
            float l = fract(t * .45 * iMove.w + ph);
            p += vec3(sin(t * 3. + ph * 30.) * iMove.y * l, iMove.z * l, 0.);
            k = (1. - l) * smoothstep(0., .08, l) * (1. - uStill);
          } else if (iMove.x == 4.) { // 螢火蟲
            float a = t * .5 * iMove.w + ph * 50.;
            p += vec3(sin(a) + .5 * sin(a * 2.3), .7 * sin(a * 1.3 + 1.), cos(a * .8)) * iMove.y;
            k = max(pow(.5 + .5 * sin(t * 1.4 * iMove.w + ph * 60.), 3.), uStill * .7);
          } else if (iMove.x == 6.) { // 按到東西時，從那裡迸開的星星
            float l = clamp(uBurst.w, 0., 1.), e = 1. - (1. - l) * (1. - l) * (1. - l);
            p = uBurst.xyz + vec3(cos(ph * 6.2832), sin(ph * 6.2832), 0.) * (.02 + iMove.y * e * (1. - uStill)) - vec3(0., .035 * l * l, 0.);
            k = uBurst.w < 1. ? smoothstep(1., .45, l) : 0.; grow = k * (.6 + .6 * sin(l * 3.1416));
          } else if (iMove.x == 5.) k = .7 + .3 * sin(t * (1. + ph * 2.) + ph * 60.);
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          // 大光暈往鏡頭推，透視縮放一起補償，看起來位置不變
          float near = iFx.x == 0. ? min(iAt.w * .7, .3) : .012, s = (-mv.z - near) / -mv.z;
          mv.xyz *= s;
          mv.xy += position.xy * iAt.w * grow * s;
          vP = position.xy; vS = iFx.x; vC = iCol * k * uChan[int(iFx.y + .5)];
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vC; varying float vS;
        void main() {
          float d = length(vP), a;
          if (vS < .5) { a = max(0., 1. - d); a = a * a * (.35 + .65 * a); }
          else if (vS < 1.5) {
            vec2 q = abs(vP);
            a = max(0., 1. - d) * (.012 / (q.x * q.y + .012)) * smoothstep(1., .2, d) + exp(-d * d * 60.);
          } else a = smoothstep(1., .35, d);
          gl_FragColor = vec4(vC * a, 1.);
          #include <colorspace_fragment>
        }`,
    }))
    mesh.frustumCulled = false
    mesh.renderOrder = 20
    return mesh
  }
}

/** 低面數火焰：幾片削角的火舌，在頂點著色器裡竄動 */
export function flames(list: { x: number; y: number; z: number; r: number; h: number }[], time: THREE.IUniform, heat: THREE.IUniform) {
  const pos: number[] = [], seed: number[] = []
  const rand = seeded(5)
  const levels = [[0.45, 0], [1, 0.22], [0.72, 0.55], [0, 1]]
  for (const f of list) for (const [inner, scale] of [[0, 1], [1, 0.6]]) {
    const s = rand() * 9, n = 5
    for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) {
      const q = (k: number, l: number) => {
        const a = ((k + l * 0.5) / n) * Math.PI * 2 + s
        return [f.x + Math.sin(a) * f.r * levels[l][0] * scale, f.y + f.h * levels[l][1] * scale, f.z + Math.cos(a) * f.r * levels[l][0] * scale + inner * f.r * 0.75]
      }
      const shade = 0.85 + rand() * 0.3
      for (const tri of [[q(i, j), q(i + 1, j), q(i + 1, j + 1)], [q(i, j), q(i + 1, j + 1), q(i, j + 1)]]) for (const v of tri) {
        pos.push(...v)
        seed.push(f.y, inner, s, shade)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4))
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uTime: time, uHeat: heat },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime, uHeat; varying vec3 vC;
      void main() {
        vec3 p = position; float h = p.y - aSeed.x, t = uTime * 6. + aSeed.z * 3.;
        float k = clamp(h * 14., 0., 1.);
        p.y = aSeed.x + h * uHeat * (.86 + .22 * sin(t) + .12 * sin(t * 2.3));
        p.x += k * k * (.007 * sin(t * .9 + h * 40.) + .004 * sin(t * 1.9)); p.z += k * k * .005 * cos(t * .8);
        vec3 hot = mix(vec3(1., .72, .2), vec3(.93, .27, .12), k);
        vC = mix(hot, vec3(1., .93, .62), aSeed.y * (1. - k * .45)) * aSeed.w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.);\n#include <colorspace_fragment>\n}',
  }))
  m.renderOrder = 2
  return m
}

/** 窗景：把視線投到窗後的一塊布景上，移動時會有深度。body 寫 vec3 view(vec2 p, vec2 q)，p 是布景座標，q 是窗內座標 −1..1 */
export function glass(panes: { at: P; ry: number; w: number; h: number; round?: boolean }[], body: string, time: THREE.IUniform, depth = 0.5) {
  const s = new Sculpt(), extra: number[] = []
  for (const p of panes) {
    const start = s.n
    s.at(p.at[0], p.at[1], p.at[2], { ry: p.ry }, () => {
      if (!p.round) s.face('#ffffff', [-p.w / 2, -p.h / 2, 0], [p.w / 2, -p.h / 2, 0], [p.w / 2, p.h / 2, 0], [-p.w / 2, p.h / 2, 0])
      else for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2, b = ((i + 1) / 20) * Math.PI * 2, r = p.w / 2
        s.face('#ffffff', [0, 0, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(b) * r, Math.sin(b) * r, 0], [Math.cos(b) * r, Math.sin(b) * r, 0])
      }
    })
    for (let i = start; i < s.n; i++) extra.push(p.at[0], p.at[1], p.at[2], p.ry)
  }
  const g = s.build()
  g.setAttribute('aPane', new THREE.Float32BufferAttribute(extra, 4))
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uTime: time },
    vertexShader: /* glsl */ `
      attribute vec4 aPane; varying vec2 vQ; varying vec3 vV; varying vec3 vO;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        vec3 r = vec3(cos(aPane.w), 0., -sin(aPane.w)), n = vec3(sin(aPane.w), 0., cos(aPane.w)), d = w.xyz - cameraPosition;
        vO = vec3(dot(w.xyz, r), w.y, 0.); vV = vec3(dot(d, r), d.y, -dot(d, n));
        vQ = vec2(dot(w.xyz - aPane.xyz, r), w.y - aPane.y);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec2 vQ; varying vec3 vV; varying vec3 vO;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
      ${body}
      void main() {
        vec2 p = vO.xy + vV.xy / max(vV.z, .15) * ${depth.toFixed(2)};
        gl_FragColor = vec4(view(p, vQ), 1.);
        #include <colorspace_fragment>
      }`,
  }))
  return mesh
}

/** 光柱：上窄下寬的加法錐面 */
export function shaft(top: P, bottom: P, r0: number, r1: number, hex: string, gain: number, n = 20) {
  const a = new THREE.Vector3(...top), b = new THREE.Vector3(...bottom), len = a.distanceTo(b)
  const g = new THREE.CylinderGeometry(r0, r1, len, n, 1, true)
  const c = new THREE.Color(hex).multiplyScalar(gain)
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uC: { value: c } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float vY; varying vec3 vN, vV; void main(){ vY = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform vec3 uC; varying float vY; varying vec3 vN, vV;
      void main(){ float e = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uC * smoothstep(0., .85, e) * pow(vY, 1.5), 1.);
      #include <colorspace_fragment>
      }`,
  }))
  m.position.copy(a).lerp(b, 0.5)
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.sub(b).normalize())
  m.renderOrder = 18
  return m
}

/** 一塊會動或可以點的零件。沒有特別指定就是固定的家具 */
export class Part extends Sculpt {
  mesh: THREE.Mesh
  /** 烘焙陰影的強度，會轉動的零件要調低 */
  ao = 1
  solid = true
  cast = true
  receive = true
  /** 走路時會不會被擋住 */
  block = true
  mark: Mark | null = null
  constructor(seed: number, parent: THREE.Object3D, readonly count = 0) {
    // 第一塊是固定家具，用量最大
    super(seed, seed === 3 ? 60000 : 1500)
    this.mesh = count ? new THREE.InstancedMesh(new THREE.BufferGeometry(), undefined, count) : new THREE.Mesh()
    if (count) { this.ao = 0; this.solid = false; this.mesh.frustumCulled = false }
    parent.add(this.mesh)
  }
  put(x: number, y: number, z: number, ry = 0) {
    this.mesh.position.set(x, y, z)
    this.mesh.rotation.y = ry
    return this
  }
}

/** 可以點的東西共用一組掃光；kick 是被點到之後的餘勁，1 慢慢降到 0 */
export type Mark = { kick: number; u: { value: THREE.Vector3 }; lo: number; hi: number; phase: number; shine: boolean; hook?: () => void }

type View = { target: P; pitch: number; w: number; h: number }
const byPitch = (v: View) => v.pitch, byH = (v: View) => v.h, byW = (v: View) => v.w, byX = (v: View) => v.target[0], byY = (v: View) => v.target[1], byZ = (v: View) => v.target[2]

export class Stage {
  readonly scene = new THREE.Scene()
  readonly spots: Spot[] = []
  readonly uTime = { value: 0 }
  readonly uStill = { value: 0 }
  readonly uChan = { value: [1, 1, 1, 1] }
  readonly uHeat = { value: 1 }
  readonly glow = new Glows()
  readonly marks = new Map<string, Mark>()
  private list: Mark[] = []
  readonly view = new THREE.PerspectiveCamera(27, 16 / 9, 0.05, 30)
  private target = new THREE.Vector3()
  level = 0
  private aspect = 16 / 9
  /** 不會動的東西全部在這裡 */
  readonly fixed: Part
  /** 繩子、旗子這類細碎的固定物，不參與遮蔽，牆上才不會留下髒印子 */
  readonly loose: Part
  time = 0
  private parts: Part[] = []
  private low = { value: new THREE.Color('#3a2a3a') }
  private high = { value: new THREE.Color('#fff0d0') }
  private none = { value: new THREE.Vector3(-99, 0, 0) }
  private atlas: THREE.CanvasTexture
  private gone = false
  private photos: THREE.Texture[] = []
  private door: Mark | null = null

  constructor(readonly id: RoomId | HouseId, draw: (c: CanvasRenderingContext2D) => void, text = '在學證明航海日誌稿A') {
    const cv = document.createElement('canvas')
    cv.width = cv.height = ATLAS
    const c = cv.getContext('2d')!
    const all = () => {
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.globalAlpha = 1
      c.fillStyle = '#ffffff'
      c.fillRect(0, 0, ATLAS, ATLAS)
      draw(c)
    }
    all()
    this.atlas = new THREE.CanvasTexture(cv)
    this.atlas.colorSpace = THREE.SRGBColorSpace
    this.atlas.anisotropy = 4
    // 圓體還沒載入時先用系統字，載好再重畫一次
    if (!document.fonts.check(FONT(40), text)) document.fonts.load(FONT(40), text).then((f) => {
      if (!f.length || this.gone) return
      all()
      this.atlas.needsUpdate = true
    }, () => {})
    this.fixed = this.part()
    this.loose = this.part()
    this.loose.solid = false
  }

  part(o: { parent?: THREE.Object3D; count?: number; mark?: Mark; ao?: number } = {}) {
    const p = new Part(this.parts.length + 3, o.parent ?? this.scene, o.count)
    p.mark = o.mark ?? null
    if (o.ao !== undefined) p.ao = o.ao
    this.parts.push(p)
    return p
  }

  /** 相框裡的照片：進房間才載入，載好之前露出底下原本的圖。cover 裁切，不會變形；不吃燈光，膚色才不會被染橘 */
  photo(parent: THREE.Object3D, file: string, w: number, h: number, at: P, rx = 0) {
    const url = /^(https?:|data:|\/)/.test(file) ? file : `${import.meta.env.BASE_URL}photos/${encodeURIComponent(file)}`
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: '#f1ece6' }))
    m.position.set(...at)
    m.rotation.x = rx
    m.visible = false
    parent.add(m)
    new THREE.TextureLoader().load(url, (tex) => {
      if (this.gone) return tex.dispose()
      const img = tex.image as HTMLImageElement, k = img.width / img.height / (w / h)
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = 4
      if (k > 1) { tex.repeat.x = 1 / k; tex.offset.x = (1 - 1 / k) / 2 }
      // 太高的照片裁掉多一點下面，臉通常在上半部
      else { tex.repeat.y = k; tex.offset.y = (1 - k) * 0.62 }
      m.material.map = tex
      m.material.needsUpdate = true
      m.visible = true
      this.photos.push(tex)
    }, undefined, () => console.warn(`照片載入失敗：${url}`))
  }

  /** 金屬反射的上下色 */
  shine(low: string, high: string) { this.low.value.set(low); this.high.value.set(high) }

  mark(id: string, shine = true, hook?: () => void) {
    const m: Mark = { kick: 0, u: { value: new THREE.Vector3(-99, 0, 0) }, lo: 0, hi: 0, phase: this.marks.size * 0.37, shine, hook }
    this.marks.set(id, m)
    this.list.push(m)
    return m
  }

  /** at 是旅人站的地方 */
  spot(id: string, label: string, parts: (Part | THREE.Object3D)[], at: readonly [x: number, z: number], reach: number, action: Spot['action'], enabled?: () => boolean) {
    this.spots.push({
      id, label, reach, action, enabled, modes: ['inside'],
      position: (out) => out.set(at[0], 0, at[1]),
      pick: parts.map((p) => (p instanceof Part ? p.mesh : p)),
    })
  }
  read(id: string, verb: string, parts: (Part | THREE.Object3D)[], at: readonly [number, number], reach = 0.16) {
    const e = exhibits.find((x) => x.id === id)
    if (e) this.spot(id, verb + e.name, parts, at, reach, { type: 'read', exhibit: id })
  }
  play(id: string, label: string, parts: (Part | THREE.Object3D)[], at: readonly [number, number], reach = 0.15) {
    this.spot(id, label, parts, at, reach, { type: 'play', run: () => this.nudge(id) })
  }
  leave(m: Mark, parts: (Part | THREE.Object3D)[], at: readonly [number, number], reach = 0.15) {
    this.door = m
    this.spot('door', '出門', parts, at, reach, { type: 'leave' })
  }

  /** 迸開的位置與進度（0 剛按下，1 結束） */
  private uBurst = { value: new THREE.Vector4(0, 0, 0, 1) }
  nudge = (id: string) => {
    const m = this.marks.get(id)
    if (!m) return
    // 爐火和貓有自己的反應；門要走了，不用
    const spot = this.spots.find((x) => x.id === id)
    if (spot && spot.action.type === 'play' && id !== 'fire' && id !== 'cat' && spot.pick.length) {
      const box = new THREE.Box3()
      for (const o of spot.pick) box.expandByObject(o)
      const c = box.getCenter(new THREE.Vector3())
      this.uBurst.value.set(c.x, c.y, Math.min(box.max.z, c.z + 0.08) + 0.01, 0)
    }
    m.kick = 1
    m.hook?.()
  }

  /** 全部造型完成後：建立網格、烘焙、加上掃光 */
  finish(shade = '#5a3a55') {
    const base = skin(this.atlas, { chan: this.uChan, mark: this.none, low: this.low, high: this.high })
    const mats = new Map<Mark, THREE.Material>()
    for (const p of this.parts) {
      p.mesh.geometry = p.build()
      let m: THREE.Material = base
      if (p.mark) {
        m = mats.get(p.mark) ?? skin(this.atlas, { chan: this.uChan, mark: p.mark.u, low: this.low, high: this.high })
        mats.set(p.mark, m)
      }
      p.mesh.material = m
      p.mesh.castShadow = p.cast
      p.mesh.receiveShadow = p.receive
    }
    this.scene.updateMatrixWorld(true)
    bake(this.parts.map((p) => ({ geometry: p.mesh.geometry, matrix: p.mesh.matrixWorld, amount: p.ao, solid: p.solid })), shade)
    const box = new THREE.Box3()
    for (const [m] of mats) {
      box.makeEmpty()
      for (const p of this.parts) if (p.mark === m && !p.count) box.expandByObject(p.mesh)
      if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(1, 0.4, 1))
      m.lo = box.min.x * 0.55 + box.min.y - 0.04
      m.hi = box.max.x * 0.55 + box.max.y + 0.04
    }
    for (let i = 0; i < 16; i++) this.glow.add(0, 0, 0, i % 2 ? 0.026 : 0.0065, ['#fff1b8', '#ffd27a', '#ffffff', '#ffb39a'][i % 4], 1.5, { shape: i % 2 ? STAR : DOT, move: BURST, phase: (i + (i % 3) * 0.2) / 16, sx: 0.075 + (i % 3) * 0.022 })
    this.scene.add(this.glow.build(this.uTime, this.uChan, this.uStill, this.uBurst))
  }

  /** 每幀共用的部分：時間、掃光、餘勁。回傳這一幀動畫該前進的秒數 */
  tick(f: Frame) {
    const dt = f.still ? 0 : f.dt
    this.time += dt
    this.uTime.value = this.time
    this.uStill.value = f.still ? 1 : 0
    if (this.uBurst.value.w < 1) this.uBurst.value.w = Math.min(1, this.uBurst.value.w + f.dt / 0.9)
    for (let i = 0; i < this.list.length; i++) {
      const m = this.list[i]
      m.kick = m.kick > 0.002 ? m.kick * Math.exp(-f.dt * (m === this.door ? 1.6 : 2.1)) : 0
      const u = m.u.value
      u.z = m.kick * 0.35
      if (!m.shine) continue
      // 每 6 秒左右掃一次；減少動態時改成固定的淡淡提亮
      const t = (this.time * 0.16 + m.phase) % 1
      u.x = m.lo + (m.hi - m.lo) * Math.min(1, t / 0.16)
      u.y = f.still || t > 0.16 ? 0 : 1
      if (f.still) u.z += 0.06
    }
    return dt
  }

  /** 橫式和直式各一種取景，中間比例平滑過渡。high 是爬到樓上時的另一組 */
  frame(wide: View, tall: View, high?: [wide: View, tall: View]) {
    const mix = THREE.MathUtils.lerp, half = Math.tan((this.view.fov * Math.PI) / 360)
    const aim = () => {
      const t = THREE.MathUtils.smoothstep(1.35 - this.aspect, 0, 0.75), l = high ? THREE.MathUtils.smoothstep(this.level, 0, 1) : 0
      const pick = (f: (v: View) => number) => { const a = mix(f(wide), f(tall), t); return l ? mix(a, mix(f(high![0]), f(high![1]), t), l) : a }
      const pitch = pick(byPitch), dist = Math.max(pick(byH) / 2 / half, pick(byW) / 2 / (half * this.aspect))
      this.target.set(pick(byX), pick(byY), pick(byZ))
      this.view.position.set(0, Math.sin(pitch), Math.cos(pitch)).multiplyScalar(dist).add(this.target)
      this.view.lookAt(this.target)
    }
    this.setLevel = (t) => { this.level = t; aim() }
    return (aspect: number) => {
      this.aspect = this.view.aspect = aspect
      aim()
      this.view.updateProjectionMatrix()
    }
  }
  setLevel: (t: number) => void = () => {}

  /** 背景漸層，加一點雜訊避免色帶 */
  sky(stops: string[], stars = 0) {
    const W = 64, H = 256, px = new Uint8Array(W * H * 4), rand = seeded(3)
    const rgb = stops.map((s) => { const v = parseInt(s.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255] })
    for (let y = 0; y < H; y++) {
      const t = (1 - y / (H - 1)) * (rgb.length - 1), i = Math.min(rgb.length - 2, Math.floor(t)), k = t - i, m = k * k * (3 - 2 * k)
      for (let x = 0; x < W; x++) {
        const n = (rand() - 0.5) * 3.2, o = (y * W + x) * 4
        for (let c = 0; c < 3; c++) px[o + c] = Math.max(0, Math.min(255, rgb[i][c] + (rgb[i + 1][c] - rgb[i][c]) * m + n))
        px[o + 3] = 255
      }
    }
    const t = new THREE.DataTexture(px, W, H)
    t.colorSpace = THREE.SRGBColorSpace
    t.minFilter = t.magFilter = THREE.LinearFilter
    t.needsUpdate = true
    this.scene.background = t
    for (let i = 0; i < stars; i++) {
      const y = 0.1 + rand() * 2.6
      this.glow.add((rand() - 0.5) * 6, y, -2 - rand() * 1.5, 0.006 + rand() * rand() * 0.014, rand() < 0.3 ? '#ffd9b0' : '#dfe9ff', Math.min(1, 0.35 + y * 0.4), { shape: DOT, move: TWINKLE, phase: rand() })
    }
  }

  /** 四周壓暗，像聚光燈下的展示台 */
  vignette(hex: string, amount: number) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color(hex) }, uA: { value: amount } },
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'varying vec2 v; uniform vec3 uC; uniform float uA; void main(){ float d = dot(v * vec2(.72, .78), v * vec2(.72, .78)); gl_FragColor = vec4(uC, smoothstep(.35, 1.25, d) * uA);\n#include <colorspace_fragment>\n}',
    }))
    m.frustumCulled = false
    m.renderOrder = 100
    this.scene.add(m)
  }

  /** 主光：唯一會投影的一盞 */
  key(hex: string, power: number, from: P, to: P, angle: number, soft = 4) {
    const l = new THREE.SpotLight(hex, power, 0, angle, 0.7, 1.2)
    l.position.set(...from)
    l.target.position.set(...to)
    l.castShadow = true
    l.shadow.mapSize.set(1024, 1024)
    l.shadow.radius = soft
    l.shadow.bias = -0.0008
    l.shadow.normalBias = 0.004
    l.shadow.camera.near = 0.08
    l.shadow.camera.far = 4
    this.scene.add(l, l.target)
    return l
  }
  bulb(hex: string, power: number, at: P, range = 1.2, decay = 1.6) {
    const l = new THREE.PointLight(hex, power, range, decay)
    l.position.set(...at)
    this.scene.add(l)
    return l
  }
  fill(sky: string, ground: string, power: number) {
    const l = new THREE.HemisphereLight(sky, ground, power)
    this.scene.add(l)
    return l
  }

  /** 補上共用的欄位 */
  room({ inside, ...r }: Pick<Room, 'entry' | 'bounds' | 'blockers' | 'frameFor' | 'update' | 'stairs' | 'setLevel'> & { dispose?: () => void; inside?: (x: number, z: number) => boolean }): Room {
    r.frameFor(16 / 9)
    this.scene.updateMatrixWorld(true)
    const b = r.bounds, walk = walkable(
      this.parts.filter((p) => p !== this.loose && !p.count && p.block).map((p) => ({ geometry: p.mesh.geometry, matrix: p.mesh.matrixWorld })),
      inside ?? ((x, z) => x > b.minX - BODY && x < b.maxX + BODY && z > b.minZ - BODY && z < b.maxZ + BODY), r.blockers, r.entry,
    )
    return { ...r, walk, keepIn: walk.keepIn, id: this.id, scene: this.scene, view: this.view, spots: this.spots, nudge: this.nudge, dispose: () => { r.dispose?.(); this.dispose() } }
  }

  dispose = () => {
    this.gone = true
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose()
      for (const x of ([] as THREE.Material[]).concat(m.material ?? [])) x.dispose()
      if (o instanceof THREE.InstancedMesh || o instanceof THREE.Light) o.dispose()
    })
    this.atlas.dispose()
    for (const t of this.photos) t.dispose()
    if (this.scene.background instanceof THREE.Texture) this.scene.background.dispose()
    this.scene.clear()
  }
}

export const FONT = (px: number, weight = 700) => `${weight} ${px}px 'Chiron GoRound TC Variable','Noto Sans TC Variable','PingFang TC','Microsoft JhengHei',sans-serif`
