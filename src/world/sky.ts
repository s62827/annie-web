import * as THREE from 'three'
import { RAMP, skyColor, toLab, type Daylight } from './daylight'
import { rng, smooth } from './terrain'

export interface SkyInput {
  camera: THREE.PerspectiveCamera
  day: Daylight
  /** 觀看者腳下的「上」與「東」，單位向量 */
  up: THREE.Vector3
  east: THREE.Vector3
  /** 地平線在畫面上的高度，-1 到 1；看得到整顆星球時給小於 -1.3 的值 */
  horizon: number
  /** 星球在畫面上的中心與半徑（半徑以畫面高度的一半為 1） */
  planet: { x: number; y: number; r: number }
  /** 0 晴，1 陰雨 */
  cloud: number
  /** 0 到 1，閃電 */
  flash: number
  time: number
  still: boolean
}

const D = Math.PI / 180
const lerp = THREE.MathUtils.lerp
const clamp = THREE.MathUtils.clamp
const glf = (n: number) => n.toFixed(4)

// 日、月、星、天幕都直接寫在畫面座標上，不受鏡頭遠近裁切影響；先畫，再被星球蓋過去
const common = /* glsl */ `
  uniform float uAspect, uTan, uK, uHor, uSpan;
  uniform vec3 uUp;
  uniform mat3 uCam;
  // 太空看畫面高度，地面看離地平線的仰角，兩者用 uK 混合
  float skyT(float y, vec3 ray){
    float el = asin(clamp(dot(ray, uUp), -1., 1.)) - uHor;
    return mix((y + .75) / 1.75, el / uSpan, uK);
  }
`
const hash = /* glsl */ `
  uint pcg(uint v){ uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
  float rand2(vec2 p){ uvec2 q = uvec2(p); return float(pcg(q.x + pcg(q.y))) / 4294967295.; }
  float rand3(ivec3 i){ uvec3 q = uvec3(i + 4096); return float(pcg(q.x + pcg(q.y + pcg(q.z)))) / 4294967295.; }
  float noise(vec3 p){
    ivec3 i = ivec3(floor(p)); vec3 f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
    vec4 a = vec4(rand3(i), rand3(i + ivec3(1,0,0)), rand3(i + ivec3(0,1,0)), rand3(i + ivec3(1,1,0)));
    vec4 b = vec4(rand3(i + ivec3(0,0,1)), rand3(i + ivec3(1,0,1)), rand3(i + ivec3(0,1,1)), rand3(i + ivec3(1,1,1)));
    a = mix(a, b, f.z); a.xy = mix(a.xy, a.zw, f.y); return mix(a.x, a.y, f.x);
  }
  float fbm(vec3 p){ return noise(p) * .5 + noise(p * 2.07 + 11.) * .27 + noise(p * 4.21 + 5.) * .15 + noise(p * 8.6 + 2.) * .08; }
`
const domeFrag = /* glsl */ `
  varying vec2 v;
  ${common}
  ${hash}
  uniform vec3 uTop, uMid, uLow, uAir, uGlow, uSunCol, uMoonCol, uPlanet, uSun, uMoon, uSunSide, uFlashAt;
  uniform vec2 uSunAng;
  uniform vec4 uShot;
  uniform float uGlowAmt, uSunAmt, uDisc, uHalo, uStarTan, uMilky, uCloud, uFlash, uShotAmt, uTime, uLowSun, uNight;
  uniform mat3 uStar;
  vec3 lab(vec3 c){
    vec3 q = vec3(c.x + .3963377774 * c.y + .2158037573 * c.z, c.x - .1055613458 * c.y - .0638541728 * c.z, c.x - .0894841775 * c.y - 1.291485548 * c.z);
    q = q * q * q;
    return max(vec3(0.), vec3(4.0767416621 * q.x - 3.3077115913 * q.y + .2309699292 * q.z, -1.2684380046 * q.x + 2.6097574011 * q.y - .3413193965 * q.z, -.0041960863 * q.x - .7034186147 * q.y + 1.707614701 * q.z));
  }
  void main(){
    vec2 s = v * vec2(uAspect, 1.);
    vec3 ray = normalize(uCam * vec3(s * uTan, -1.));
    float t = skyT(v.y, ray);
    vec3 c = lab(mix(uLow, mix(uMid, uTop, smoothstep(${glf(RAMP.top[0])}, ${glf(RAMP.top[1])}, t)), smoothstep(mix(-.34, ${glf(RAMP.low[0])}, uK), ${glf(RAMP.low[1])}, t)));

    // 銀河：沿著一個大圓的星塵，中間有細細的暗帶
    if (uMilky > .004) {
      vec3 sd = normalize(uCam * vec3(s * uStarTan, -1.)) * uStar;
      float b = sd.y + (noise(sd * 1.7 + 9.) - .5) * .12;
      float body = exp(-b * b / .034);
      if (body > .008) {
        float n = fbm(sd * 9. + 3.), fine = noise(sd * 38.);
        float lane = b + (noise(sd * 4.6) - .5) * .13;
        float dust = exp(-lane * lane / .0016) * smoothstep(.3, .62, fbm(sd * 7. + 20.));
        float core = exp(-dot(sd - vec3(.35, 0., -.94), sd - vec3(.35, 0., -.94)) * 1.6);
        float m = body * (.34 + n * .72 + fine * .16) * (1. - dust * .62) * (.62 + core * .75);
        c += mix(vec3(.055, .090, .205), vec3(.125, .115, .195), core * exp(-b * b / .012)) * m * uMilky * smoothstep(.02, .42, t);
      }
    }

    // 星球後方的一圈大氣光
    vec2 q = s - uPlanet.xy * vec2(uAspect, 1.);
    float len = length(q), rim = max(len - uPlanet.z, 0.);
    c += mix(uAir * .55 + .12, uAir * uAir * 1.5 + uAir * .28, uNight) * exp(-rim * mix(5.5, 7., uNight)) * .55 * (1. - uK) * (1. - uCloud * .6);

    // 日出日落：光貼著星球邊緣（地面則是地平線）往兩旁散開
    vec2 away = (v - uSun.xy) * vec2(uAspect, 1.);
    float ds = length(away);
    if (uGlowAmt > .002) {
      float el = asin(clamp(dot(ray, uUp), -1., 1.)) - uHor;
      vec3 flatRay = normalize(ray - uUp * dot(ray, uUp));
      float space = exp(-rim * 3.4) * exp((dot(q / max(len, .001), uSunAng) - 1.) * 2.4);
      float land = exp(-max(el, 0.) / uSpan * 4.2) * exp((dot(flatRay, uSunSide) - 1.) * 2.);
      float near = exp(-ds * ds * 2.6) * .55;
      float g = mix(space, land, uK);
      c = mix(c, uGlow, clamp(max(g, near) + g * near * .6, 0., 1.) * uGlowAmt);
    }

    // 太陽：柔光、內暈、圓盤。低的時候光暈改用混色，才不會一路疊到全白
    float r = uSun.z, out1 = max(ds - r, 0.) / r;
    float veil = uSunAmt * (1. - uCloud * .7);
    c += uSunCol * (exp(-ds * 3.2) * .15 + exp(-out1 * 1.1) * .2) * veil * (1. - uLowSun * .75);
    c = mix(c, mix(vec3(1., .52, .20), vec3(1., .74, .38), exp(-out1 * .9)), clamp(exp(-ds * 3.) * .5 + exp(-out1 * .8) * .5, 0., 1.) * veil * uLowSun * .8);
    float edge = fwidth(ds) + r * .015;
    vec3 face = mix(mix(vec3(1., .93, .74), vec3(1., .38, .13), uLowSun), mix(vec3(1., .985, .93), vec3(1., .84, .42), uLowSun), smoothstep(-1.15, .45, away.y / r));
    c = mix(c, face, smoothstep(r + edge, r - edge, ds) * uDisc);

    // 月暈
    float dm = length((v - uMoon.xy) * vec2(uAspect, 1.));
    float mr = uMoon.z;
    c += (vec3(.86, .86, .80) * exp(-max(dm - mr, 0.) / (mr * .62)) * .13 + vec3(.30, .48, .95) * exp(-dm * 3.6) * .10) * uHalo;

    // 流星
    if (uShotAmt > .001) {
      vec2 pa = s - uShot.zw, ba = uShot.xy - uShot.zw;
      float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
      float d = length(pa - ba * h);
      c += vec3(.92, .95, 1.) * (exp(-d / (.0009 + .0013 * h)) * h * h + exp(-length(s - uShot.xy) / .006) * .8) * uShotAmt;
    }

    // 閃電：雲裡透出來的光，不是整片變白
    if (uFlash > .001) {
      float f = noise(vec3(s * 2.2, uFlashAt.z)) * .6 + .4;
      c += vec3(.72, .76, 1.) * uFlash * f * (.16 + .5 * exp(-dot(s - uFlashAt.xy, s - uFlashAt.xy) * 1.6));
    }

    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
    // 三角分布的抖動，消除色帶
    gl_FragColor.rgb += (rand2(gl_FragCoord.xy) + rand2(gl_FragCoord.xy + 517.) - 1.) / 255.;
  }`

const starVert = /* glsl */ `
  attribute vec3 aTint; attribute vec3 aStar;
  varying vec3 vTint; varying float vA; varying float vBig;
  ${common}
  uniform mat3 uStar; uniform float uStarTan, uTime, uAmount, uPx;
  void main(){
    vec3 w = uStar * position, c = w * uCam;
    vec2 n = c.xy / max(-c.z, .001) / uStarTan / vec2(uAspect, 1.);
    float t = skyT(n.y, w);
    // 亮的先出來，天全黑才看得到小的
    float seen = smoothstep(aStar.z * .8, aStar.z * .8 + .2, uAmount) * smoothstep(-.02, .5, t);
    float tw = sin(uTime * (.7 + aStar.y * 2.3) + aStar.y * 90.) * sin(uTime * (.37 + aStar.y) + aStar.y * 40.);
    vA = seen * (1. - .38 * (.5 + .5 * tw) * (1.2 - clamp(t, 0., 1.)));
    vTint = aTint; vBig = smoothstep(3., 7., aStar.x);
    gl_PointSize = max(1.5, aStar.x * uPx);
    gl_Position = c.z > -.05 || seen < .003 ? vec4(2., 2., 2., 1.) : vec4(n, 1., 1.);
  }`
const starFrag = /* glsl */ `
  varying vec3 vTint; varying float vA; varying float vBig;
  void main(){
    float d = length(gl_PointCoord - .5) * 2.;
    float a = mix(smoothstep(1., .25, d), smoothstep(.36, .2, d) + exp(-d * d * 7.) * .34 * (1. - d), vBig) * vA;
    if (a < .004) discard;
    gl_FragColor = vec4(vTint, a);
    #include <colorspace_fragment>
  }`

const moonVert = /* glsl */ `
  attribute vec3 aTint; varying vec3 vN, vTint;
  uniform vec3 uMoon; uniform float uAspect;
  void main(){ vN = normal; vTint = aTint; gl_Position = vec4(uMoon.xy + position.xy * uMoon.z / vec2(uAspect, 1.), 1., 1.); }`
const moonFrag = /* glsl */ `
  varying vec3 vN, vTint;
  uniform vec3 uLight, uSkyAt, uMoonCol; uniform float uShow, uDark, uHalo;
  void main(){
    float d = dot(normalize(vN), uLight);
    float lit = smoothstep(-.1, .12, d);
    vec3 dayside = vTint * uMoonCol * (.70 + .36 * max(d, 0.));
    // 暗面是天空的顏色，加一點地球反照
    vec3 c = mix(uSkyAt + vec3(.13, .15, .19) * uHalo + vTint * vec3(.010, .014, .024), dayside, lit);
    gl_FragColor = vec4(c, mix(lit * .62, 1., uDark) * uShow);
    #include <colorspace_fragment>
  }`

/** 低多邊形的月球：淺淺的隕石坑，面向我們的這一面固定不變 */
function moonGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position
  const rand = rng(5), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  // x, y（正面看的位置）, 半徑, 深度
  const pits = [[-0.34, 0.3, 0.46, 0.05], [0.3, 0.2, 0.3, 0.05], [-0.12, -0.46, 0.34, 0.06], [0.52, -0.42, 0.24, 0.05], [0.34, 0.68, 0.24, 0.05], [-0.76, -0.2, 0.24, 0.05]]
    .map(([x, y, r, d]) => ({ dir: new THREE.Vector3(x, y, Math.sqrt(Math.max(0.02, 1 - x * x - y * y))).normalize(), r, d }))
  const tone = (q: THREE.Vector3) => {
    let k = 0
    for (const s of pits) k = Math.max(k, smooth(s.r * 1.05, s.r * 0.6, q.angleTo(s.dir)))
    return k
  }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    // 同一個頂點會重複出現，抖動量必須只由位置決定
    const n = Math.sin(v.x * 91.7 + v.y * 47.3 + v.z * 63.1) * 43758.5
    let h = 1 + ((n - Math.floor(n)) - 0.5) * 0.02
    for (const s of pits) {
      const d = v.angleTo(s.dir) / s.r
      h += s.d * (0.35 * Math.exp(-(((d - 1.05) / 0.2) ** 2)) - smooth(1, 0.5, d))
    }
    p.setXYZ(i, v.x * h, v.y * h, v.z * h)
  }
  g.computeVertexNormals()
  const tint = new Float32Array(p.count * 3), light = new THREE.Color('#fff8ea'), sea = new THREE.Color('#d3cbd6'), col = new THREE.Color()
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2)
    col.lerpColors(light, sea, tone(v.copy(a).add(b).add(c).normalize()) * 0.9).multiplyScalar(0.98 + rand() * 0.035)
    for (let k = 0; k < 3; k++) col.toArray(tint, (i + k) * 3)
  }
  g.setAttribute('aTint', new THREE.BufferAttribute(tint, 3))
  g.deleteAttribute('uv')
  return g
}

/** 不規則的星空：大多很小，少數很亮，銀河附近特別密。y 是銀河面的法線 */
function starGeometry() {
  const rand = rng(88), COUNT = 6400, BAND = 3400
  const pos = new Float32Array(COUNT * 3), tint = new Float32Array(COUNT * 3), data = new Float32Array(COUNT * 3)
  const v = new THREE.Vector3(), c = new THREE.Color(), white = new THREE.Color('#fff8ee')
  const warm = new THREE.Color('#ffc48c'), cool = new THREE.Color('#a9c8ff')
  const gauss = () => (rand() + rand() + rand() + rand() - 2) * 0.86
  for (let i = 0; i < COUNT; i++) {
    const band = i < BAND
    if (band) {
      const a = rand() * Math.PI * 2, y = gauss() * 0.2
      v.set(Math.cos(a), y, Math.sin(a)).normalize()
    } else {
      const y = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - y * y)
      v.set(r * Math.cos(a), y, r * Math.sin(a))
      // 一部分聚成小星群
      if (rand() < 0.3 && i > BAND + 20) {
        const o = (i - 1 - Math.floor(rand() * 6)) * 3
        v.set(pos[o] + gauss() * 0.09, pos[o + 1] + gauss() * 0.09, pos[o + 2] + gauss() * 0.09).normalize()
      }
    }
    v.toArray(pos, i * 3)
    const m = band ? rand() ** 5 * 0.4 : rand() ** 7
    const w = rand()
    c.copy(white).lerp(w < 0.3 ? warm : cool, w < 0.3 ? rand() * 0.9 : rand() * 0.75).multiplyScalar(band ? 0.32 + 0.45 * rand() : 0.6 + 0.4 * Math.min(1, m * 3 + rand() * 0.5))
    c.toArray(tint, i * 3)
    data[i * 3] = 1.4 + m * 9 + rand() * 0.8
    data[i * 3 + 1] = rand()
    data[i * 3 + 2] = 1 - Math.min(1, m * 1.6 + rand() * 0.35)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aTint', new THREE.BufferAttribute(tint, 3))
  g.setAttribute('aStar', new THREE.BufferAttribute(data, 3))
  return g
}

/** 球面內插，a 往 b 走 t */
const arc = (a: THREE.Vector3, b: THREE.Vector3, t: number) => {
  const w = Math.acos(clamp(a.dot(b), -1, 1)), s = Math.sin(w)
  if (s < 1e-4) return a.lerp(b, t).normalize()
  return a.multiplyScalar(Math.sin((1 - t) * w) / s).addScaledVector(b, Math.sin(t * w) / s).normalize()
}

export function createSky() {
  const u = {
    uAspect: { value: 1 }, uTan: { value: 0.27 }, uK: { value: 0 }, uHor: { value: 0 }, uSpan: { value: 0.5 }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uCam: { value: new THREE.Matrix3() },
    uTop: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uLow: { value: new THREE.Vector3() }, uAir: { value: new THREE.Color() },
    uGlow: { value: new THREE.Color() }, uGlowAmt: { value: 0 }, uSunCol: { value: new THREE.Color() }, uSunAmt: { value: 0 }, uDisc: { value: 1 }, uLowSun: { value: 0 }, uNight: { value: 0 },
    uSun: { value: new THREE.Vector3() }, uSunAng: { value: new THREE.Vector2(1, 0) }, uSunSide: { value: new THREE.Vector3(1, 0, 0) },
    uMoon: { value: new THREE.Vector3() }, uMoonCol: { value: new THREE.Color('#fff4de') }, uHalo: { value: 0 },
    uPlanet: { value: new THREE.Vector3() }, uStar: { value: new THREE.Matrix3() }, uStarTan: { value: 0.6 }, uMilky: { value: 0 }, uAmount: { value: 0 }, uPx: { value: 1 },
    uCloud: { value: 0 }, uFlash: { value: 0 }, uFlashAt: { value: new THREE.Vector3() }, uShot: { value: new THREE.Vector4() }, uShotAmt: { value: 0 }, uTime: { value: 0 },
    uLight: { value: new THREE.Vector3(0, 0, 1) }, uSkyAt: { value: new THREE.Color() }, uShow: { value: 0 }, uDark: { value: 0 },
  }
  const flat = { uniforms: u, depthTest: true, depthFunc: THREE.LessEqualDepth, depthWrite: false }
  const dome = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    ...flat, vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: domeFrag,
  }))
  // 放在最遠處、排在所有實心物件之後畫：被星球擋住的部分直接略過。
  // 不標成 transparent，才會排在水面等透明物件之前
  const stars = new THREE.Points(starGeometry(), new THREE.ShaderMaterial({ ...flat, vertexShader: starVert, fragmentShader: starFrag, blending: THREE.AdditiveBlending }))
  const moon = new THREE.Mesh(moonGeometry(), new THREE.ShaderMaterial({ ...flat, vertexShader: moonVert, fragmentShader: moonFrag, blending: THREE.CustomBlending }))
  const group = new THREE.Group()
  ;[dome, stars, moon].forEach((o, i) => {
    o.frustumCulled = false
    o.renderOrder = 900 + i
    group.add(o)
  })
  stars.onBeforeRender = (r) => { u.uPx.value = r.getPixelRatio() * clamp(r.domElement.clientHeight / 900, 0.8, 1.35) }

  const right = new THREE.Vector3(), over = new THREE.Vector3(), back = new THREE.Vector3(), north = new THREE.Vector3(), east = new THREE.Vector3(), up = new THREE.Vector3()
  const tmp = new THREE.Vector3(), sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3(), sunLight = new THREE.Vector3(), moonLight = new THREE.Vector3(), light = new THREE.Vector3(0, 1, 0)
  const trueSun = new THREE.Vector3(), trueMoon = new THREE.Vector3(), limb = new THREE.Vector2()
  const m4 = new THREE.Matrix4(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), spin = new THREE.Quaternion(), tilt = new THREE.Quaternion()
  const pole = new THREE.Vector3(0, Math.sin(25 * D), Math.cos(25 * D))
  /** 太空視角的基準：面向南方，東在左、西在右 */
  const space = new THREE.Quaternion()
  tilt.setFromEuler(new THREE.Euler(0.5, 0.2, -0.95))
  const buf = new Float32Array(3)

  /** 當地的仰角、方位角 → 世界方向 */
  const aim = (alt: number, az: number, out: THREE.Vector3) =>
    out.copy(up).multiplyScalar(Math.sin(alt)).addScaledVector(east, Math.cos(alt) * Math.sin(az * D)).addScaledVector(north, Math.cos(alt) * Math.cos(az * D))
  /** 畫面座標 → 世界方向 */
  const cast = (x: number, y: number, out: THREE.Vector3) =>
    out.copy(right).multiplyScalar(x * u.uAspect.value * u.uTan.value).addScaledVector(over, y * u.uTan.value).sub(back).normalize()
  /** 世界方向 → 畫面座標；在背後就丟到畫面外 */
  const project = (d: THREE.Vector3, out: THREE.Vector3) => {
    const z = -d.dot(back)
    if (z < 0.05) { out.x = 9; out.y = 9; return }
    out.x = d.dot(right) / z / u.uTan.value / u.uAspect.value
    out.y = d.dot(over) / z / u.uTan.value
  }
  /** 太空視角：從星球左肩升起，越過上方，落到右側邊緣。標題在左上，所以整段都留在右邊 */
  const path = (p: number, lift: number, planet: SkyInput['planet'], out: THREE.Vector3) => {
    const A = u.uAspect.value, reach = planet.r + 0.14
    const end = Math.max(8, Math.asin(clamp((-0.5 - planet.y) / planet.r, -1, 1)) / D, Math.acos(clamp(((0.88 - planet.x) * A) / reach, -1, 1)) / D)
    const start = Math.max(end + 20, 126)
    let a = lerp(start, end, clamp(p, -0.12, 1.12))
    // 星球在左半邊時，文字在右邊，路線左右對調
    a = lerp(180 - a, a, smooth(-0.2, 0.2, planet.x)) * D
    limb.set(Math.cos(a), Math.sin(a))
    const d = planet.r + 0.05 + lift
    return cast(planet.x + (limb.x * d) / A, planet.y + limb.y * d, out)
  }
  const tone = (c: THREE.Color, cloud: number, out: THREE.Vector3) => {
    toLab(c.r, c.g, c.b, buf)
    // 陰天：亮的保持夠亮，暗的更暗，文字對比不會因此跌破
    const L = buf[0]
    const grey = L < 0.56 ? L * 0.88 : L > 0.74 ? 0.752 + (L - 0.74) * 0.55 : lerp(0.4928, 0.752, (L - 0.56) / 0.18)
    out.set(lerp(L, grey, cloud), buf[1] * (1 - 0.74 * cloud) - 0.004 * cloud, buf[2] * (1 - 0.74 * cloud) - 0.014 * cloud)
  }
  const hash1 = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }

  return {
    group: group as THREE.Object3D,
    update({ camera, day, up: upIn, east: eastIn, horizon, planet, cloud, flash, time, still }: SkyInput) {
      const now = time // 減少動態時外面已經把時間停住，歸零反而會讓星星一起閃一下
      const alt = day.sunDir.altitude, malt = day.moonDir.altitude
      camera.updateMatrixWorld()
      camera.matrixWorld.extractBasis(right, over, back)
      right.normalize(); over.normalize(); back.normalize()
      u.uCam.value.set(right.x, over.x, back.x, right.y, over.y, back.y, right.z, over.z, back.z)
      const tan = (u.uTan.value = Math.tan((camera.fov * D) / 2) / camera.zoom)
      u.uAspect.value = camera.aspect
      const k = (u.uK.value = smooth(-1.3, -0.7, horizon))
      up.copy(upIn).normalize()
      east.copy(eastIn).addScaledVector(up, -eastIn.dot(up)).normalize()
      north.crossVectors(up, east)
      u.uUp.value.copy(up)
      const hor = (u.uHor.value = Math.asin(clamp(cast(0, horizon, tmp).dot(up), -1, 1)))
      const span = (u.uSpan.value = Math.atan(tan) * 2 * 0.66)
      u.uPlanet.value.set(planet.x, planet.y, planet.r)

      // 天色
      tone(day.top, cloud, u.uTop.value)
      tone(day.mid, cloud, u.uMid.value)
      tone(day.low, cloud, u.uLow.value)
      u.uAir.value.copy(day.low)
      u.uGlow.value.copy(day.glow)
      u.uCloud.value = cloud
      const clear = 1 - cloud
      const golden = smooth(-13, -1.5, alt) * smooth(17, 2, alt)
      u.uGlowAmt.value = golden * (day.nightArc > 0.5 || day.sunArc < 0.5 ? 0.78 : 0.95) * (1 - cloud * 0.72)

      // 太陽。小星球的地平線比視線低，仰角從看得到的地平線算起，再壓縮進畫面
      const cap = span * 0.8, deg = alt * D
      const lift = (a: number) => hor + (a > 0 ? cap * (1 - Math.exp(-a / cap)) : a)
      aim(lift(deg), day.sunDir.azimuth, sunDir)
      const small = smooth(0.7, 1.3, camera.aspect)
      const rise = alt > 0 ? lerp(0.13, 0.225, small) * (1 - Math.exp(-alt / 9)) : alt * 0.045
      path(day.sunArc, Math.max(-0.5, rise), planet, tmp)
      u.uSunAng.value.copy(limb)
      sunLight.copy(right).multiplyScalar(limb.x * 0.95).addScaledVector(over, Math.max(0.3, limb.y) + 0.14).addScaledVector(back, 0.66).normalize()
      arc(tmp, sunDir, k)
      project(tmp, u.uSun.value)
      u.uSunSide.value.copy(sunDir).addScaledVector(up, -sunDir.dot(up)).normalize()
      const low = smooth(18, 1, alt), phone = lerp(0.72, 1, small)
      u.uSun.value.z = lerp(0.058, 0.098, low) * phone
      u.uSunCol.value.copy(day.sun).lerp(day.glow, 0.25 + low * 0.3)
      u.uSunAmt.value = smooth(-9, -0.5, alt) * lerp(0.95, 1.25, low)
      u.uLowSun.value = smooth(11, 1.5, alt)
      u.uDisc.value = smooth(-7, -4, alt) * Math.max(0, 1 - cloud * 1.35)

      // 月亮。太空視角整晚都看得到；地面則照真實的升落
      aim(lift(malt * D), day.moonDir.azimuth, moonDir)
      const np = day.nightArc, up01 = Math.min(np, 1 - np)
      const nrise = up01 > 0 ? lerp(0.13, 0.23, small) * (1 - Math.exp(-up01 * 11)) : up01 * 2.4
      path(np, Math.max(-0.5, nrise), planet, tmp)
      moonLight.copy(right).multiplyScalar(limb.x * 0.8).addScaledVector(over, Math.max(0.3, limb.y) + 0.2).addScaledVector(back, 0.7).normalize()
      arc(tmp, moonDir, k)
      project(tmp, u.uMoon.value)
      u.uMoon.value.z = 0.082 * phone
      const deep = smooth(-1, -9, alt), full = 0.5 - 0.5 * Math.cos(day.phase * 2 * Math.PI)
      // 白天的月亮只有在地面、而且真的升起時才淡淡看得到
      const daytime = k * smooth(0.05, 0.3, full)
      u.uShow.value = lerp(daytime, 1, deep) * (1 - cloud * 0.92)
      u.uDark.value = deep
      u.uNight.value = deep
      u.uHalo.value = deep * (0.35 + 0.65 * full) * (1 - cloud * 0.55)
      // 亮面朝向太陽：取月亮所在處，太陽方向的切線（右、上），再依月相轉到正面
      const sa = day.sunDir.azimuth * D, ma = day.moonDir.azimuth * D, mr = malt * D
      trueSun.set(Math.cos(deg) * Math.sin(sa), Math.cos(deg) * Math.cos(sa), Math.sin(deg))
      trueMoon.set(Math.cos(mr) * Math.sin(ma), Math.cos(mr) * Math.cos(ma), Math.sin(mr))
      let tx = trueSun.x * Math.cos(ma) - trueSun.y * Math.sin(ma)
      let ty = -(trueSun.x * Math.sin(ma) + trueSun.y * Math.cos(ma)) * Math.sin(mr) + trueSun.z * Math.cos(mr)
      const tl = Math.hypot(tx, ty) || 1
      // 太空視角沒有當地的仰角，盈月亮右邊、虧月亮左邊，略微朝下
      const wax = day.phase < 0.5 ? 1 : -1
      tx = lerp(wax * 0.93, tx / tl, k)
      ty = lerp(-0.36, ty / tl, k)
      const el = day.phase * 2 * Math.PI, se = Math.abs(Math.sin(el)) / (Math.hypot(tx, ty) || 1)
      u.uLight.value.set(tx * se, ty * se, -Math.cos(el))
      const my = u.uMoon.value.y
      skyColor(day, lerp((my + 0.75) / 1.75, (Math.asin(clamp(moonDir.dot(up), -1, 1)) - hor) / span, k), u.uSkyAt.value)

      // 星空跟著恆星時繞北極轉，撥動時鐘就會看到它轉
      spin.setFromAxisAngle(pole, -day.turn * D)
      m4.makeBasis(right.copy(east).negate(), up, north)
      qa.setFromRotationMatrix(m4)
      qb.copy(space).slerp(qa, k).multiply(spin).multiply(tilt)
      u.uStar.value.setFromMatrix4(m4.makeRotationFromQuaternion(qb))
      u.uStarTan.value = lerp(0.62, tan, k)
      u.uAmount.value = smooth(-3, -17, alt) * clear * clear
      u.uMilky.value = smooth(-10, -20, alt) * clear * clear * lerp(1, 0.62, full)
      u.uTime.value = now % 3600

      // 流星：每 13 秒一個機會
      const slot = Math.floor(now / 13), age = (now - slot * 13 - 2 - hash1(slot) * 9) / 0.95
      const fly = age > 0 && age < 1 && !still && hash1(slot + 0.5) < 0.72
      u.uShotAmt.value = fly ? Math.sin(Math.PI * Math.sqrt(age)) * smooth(-10, -17, alt) * clear * 0.9 : 0
      if (fly) {
        const dir = hash1(slot + 3) < 0.5 ? -1 : 1, slope = 0.32 + hash1(slot + 7) * 0.4, A = camera.aspect
        const x = (hash1(slot + 11) * 1.2 - 0.6) * A + dir * age * 0.75, y = 0.62 + hash1(slot + 13) * 0.3 - age * 0.75 * slope
        const trail = 0.34 * Math.sin(Math.PI * Math.min(1, age * 1.1 + 0.05)) + 0.01
        u.uShot.value.set(x, y, x - dir * trail, y + trail * slope)
      }

      // 閃電每次從不同位置亮
      if (flash > 0.001) {
        if (u.uFlash.value <= 0.001) u.uFlashAt.value.set((hash1(time) * 1.6 - 0.8) * camera.aspect, 0.2 + hash1(time + 1) * 0.6, hash1(time + 2) * 50)
        u.uFlash.value = flash * lerp(0.85, 0.6, deep)
      } else u.uFlash.value = 0

      // 主光：太陽下山後慢慢轉到月亮。兩者都在地平線上方，沿球面走不會穿過地底，也不會跳
      const soft = (a: number, min: number) => min + Math.log1p(Math.exp((a - min) / 5)) * 5
      aim(Math.min(72, soft(alt, 11)) * D, day.sunDir.azimuth, tmp)
      arc(sunLight, tmp, k)
      aim(Math.min(72, soft(malt, 24)) * D, day.moonDir.azimuth, tmp)
      arc(moonLight, tmp, k)
      light.copy(arc(sunLight, moonLight, smooth(-3.2, -10, alt)))
    },
    /** 投影子的那道光在世界中的方向：白天是太陽，晚上是月亮 */
    sunVector: (out: THREE.Vector3) => out.copy(light),
    dispose() {
      for (const o of [dome, stars, moon]) { o.geometry.dispose(); o.material.dispose() }
    },
  }
}
export type Sky = ReturnType<typeof createSky>
