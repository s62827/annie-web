// 屋外的世界。整片背景由一個著色器畫，窗戶是真的開口，所以從窗裡和房子四周看到的是同一個地方。
// 所有房子共用同一支程式，只換參數
import * as THREE from 'three'

/** 遠、中、近三層地景的輪廓 */
export const HILLS = 0, PEAKS = 1, LEAVES = 2, CITY = 3, FLAT = 4, PINES = 5, ARCHES = 6
/** 飄落的東西 */
export const NONE = 0, SNOW = 1, LEAF = 2, RAIN = 3, FLIES = 4
export type Vista = {
  /** 天空由上到下 */
  sky: [string, string, string]
  /** 三層地景：[輪廓, 顏色, 底部高度, 起伏] */
  far: Layer; mid: Layer; near: Layer
  /** 太陽或月亮：x、y、半徑、顏色 */
  sun?: [x: number, y: number, r: number, hex: string]
  cloud?: number; mist?: number; stars?: number; aurora?: number
  /** 山頭的雪、亮燈的窗 */
  snow?: number; lit?: number
  /** 近景是水面 */
  water?: string
  fall?: number; fallHex?: string
  birds?: number
}
type Layer = [shape: number, hex: string, y: number, h: number]

export function vista(v: Vista, seed: number, time: THREE.IUniform, still: THREE.IUniform) {
  const c = (h: string) => new THREE.Color(h), L = [v.far, v.mid, v.near]
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: {
      uTime: time, uStill: still, uSeed: { value: seed % 17 }, uSky: { value: v.sky.map(c) }, uHex: { value: L.map((l) => c(l[1])) },
      uForm: { value: L.map((l) => new THREE.Vector3(l[0], l[2], l[3])) },
      uSun: { value: new THREE.Vector4(...(v.sun ? [v.sun[0], v.sun[1], v.sun[2], 1] as const : [0, 0, 0.1, 0] as const)) }, uSunC: { value: c(v.sun?.[3] ?? '#ffffff') },
      uAir: { value: new THREE.Vector4(v.cloud ?? 0, v.mist ?? 0.4, v.stars ?? 0, v.aurora ?? 0) },
      uDeco: { value: new THREE.Vector4(v.snow ?? 0, v.lit ?? 0, v.water ? 1 : 0, v.birds ?? 0) },
      uWater: { value: c(v.water ?? '#ffffff') }, uFall: { value: v.fall ?? 0 }, uFallC: { value: c(v.fallHex ?? '#ffffff') },
    },
    depthWrite: false,
    // 畫在最遠處，被房子擋住的地方不會浪費
    vertexShader: 'varying vec3 vF; void main(){ vec4 f = inverse(projectionMatrix * viewMatrix) * vec4(position.xy, 1., 1.); vF = f.xyz / f.w; gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uStill, uSeed, uFall; uniform vec3 uSky[3], uHex[3], uForm[3], uSunC, uWater, uFallC; uniform vec4 uSun, uAir, uDeco; varying vec3 vF;
      float h1(float n){ return fract(sin(n * 91.7 + uSeed) * 43758.5); }
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5); }
      float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }
      float jag(float x){ float i = floor(x), f = x - i; return mix(h1(i), h1(i + 1.), f); }
      // 輪廓高度 0..1；k 帶出明暗面
      float form(float t, float x, out float k) {
        k = 1.;
        if (t < .5) return .5 + .3 * sin(x * 1.7 + uSeed) + .2 * sin(x * 3.9 + uSeed * 2.);
        if (t < 1.5) { float e = .02, a = jag(x * 1.6) * .75 + jag(x * 4.3 + 7.) * .25, b = jag((x + e) * 1.6) * .75 + jag((x + e) * 4.3 + 7.) * .25; k = b > a ? .88 : 1.08; return a; }
        if (t < 2.5) { float a = 0.; for (int i = 0; i < 3; i++) { float f = float(i), u = x * (2.1 + f * 1.3) + f * 3.7, c = fract(u) - .5; a = max(a, sqrt(max(0., .25 - c * c)) * 1.1 + h1(floor(u) + f * 20.) * .5); } return a; }
        if (t < 3.5) { float i = floor(x * 6.5), f = fract(x * 6.5) - .5, h = h1(i), r = h1(i + 40.); k = .9 + .2 * r; return h * .7 + (r > .5 ? max(0., .32 - abs(f) * .7) : 0.); }
        if (t < 4.5) return 0.;
        if (t < 5.5) { float a = 0.; for (int i = 0; i < 2; i++) { float f = float(i), u = x * (5. + f * 3.) + f * 2.3, c = abs(fract(u) - .5) * 2.; a = max(a, (1. - c) * (.45 + .55 * h1(floor(u) + f * 30.))); } return a; }
        return .62;
      }
      void main() {
        vec3 dir = vF - cameraPosition; vec2 p = cameraPosition.xy + dir.xy * ((-3. - cameraPosition.z) / dir.z);
        float t = uTime, k;
        vec3 c = mix(uSky[2], uSky[1], smoothstep(-.1, .55, p.y)); c = mix(c, uSky[0], smoothstep(.4, 1.7, p.y));
        vec2 s = p - uSun.xy; float sd = length(s);
        c += uSunC * uSun.w * (exp(-sd * 3.4) * .34 + exp(-sd * 9.) * .3); c = mix(c, mix(uSunC, vec3(1.), .45), smoothstep(uSun.z, uSun.z - .012, sd) * uSun.w);
        if (uAir.z > 0.) { vec2 g = p * 17., i = floor(g), o = fract(g) - .5; float r = h2(i); c += step(.83, r) * smoothstep(.11 * r, 0., length(o - (vec2(h2(i + 3.), h2(i + 7.)) - .5) * .6)) * uAir.z * smoothstep(0., .5, p.y) * (.65 + .35 * sin(t * 2. + r * 80.)); }
        if (uAir.w > 0.) for (int i = 0; i < 2; i++) { float f = float(i), w = .62 + f * .28 + .13 * sin(p.x * 1.7 + t * .22 + f * 2.) + .06 * sin(p.x * 4.1 - t * .3), a = smoothstep(w - .02, w + .05, p.y) * exp(-max(0., p.y - w) * 3.2) * (.55 + .45 * ns(vec2(p.x * 13. + t * .3, f * 5.))); c += mix(vec3(.2, .95, .62), vec3(.55, .35, .95), clamp((p.y - w) * 1.7 + f * .3, 0., 1.)) * a * uAir.w; }
        if (uAir.x > 0.) { float n = ns(vec2(p.x * 1.5 + t * .02, p.y * 4.2)) * .65 + ns(vec2(p.x * 4. + t * .03, p.y * 9.)) * .35; c = mix(c, mix(vec3(1.), uSunC, .25), smoothstep(.55, .72, n) * uAir.x * smoothstep(-.05, .3, p.y)); }
        for (int b = 0; b < 6; b++) { float f = float(b); if (f >= uDeco.w) break; vec2 q = p - vec2(mod(f * .83 + t * (.05 + .012 * f) + uSeed, 4.4) - 2.2, .34 + .16 * fract(f * .37) + .03 * sin(t * .7 + f)); float w = .045 + .014 * fract(f * .7), y = abs(q.x) * (.75 + .5 * sin(t * 5. + f * 2.)) - q.x * q.x * 9.; c = mix(c, vec3(.22, .27, .38), step(abs(q.x), w) * smoothstep(.009, .003, abs(q.y - y))); }
        for (int i = 0; i < 3; i++) {
          float f = float(i), base = uForm[i].y, e = form(uForm[i].x, p.x * (1. - f * .16) + f * 5.3, k) * uForm[i].z, top = base + e, d = top - p.y;
          float solid = smoothstep(-.002, .003, d);
          vec3 q = uHex[i] * k;
          if (uForm[i].x == 1.) q = mix(q, vec3(.96, .97, 1.) * (k * .5 + .5), uDeco.x * smoothstep(.45, .62, (p.y - base) / max(uForm[i].z, .01) + .16 * (ns(p * 14.) - .5)));
          if (uForm[i].x == 3.) { vec2 g = p * vec2(52., 40.); q += vec3(1., .72, .34) * step(.62, h2(floor(g) + f * 9.)) * step(.3, fract(g.x)) * step(.34, fract(g.y)) * uDeco.y * smoothstep(.02, .05, d); }
          if (uForm[i].x == 6.) { float u = fract(p.x * 3.2) - .5, y = p.y - base; solid *= 1. - step(y, uForm[i].z * .46 - u * u * .55) * step(abs(u), .36); }
          if (uForm[i].x == 2. || uForm[i].x == 5.) q *= .9 + .2 * ns(p * vec2(15., 19.) + f * 4.);
          // 越往下越亮的霧，把前後層分開
          q = mix(q, uSky[2], uAir.y * (1. - f * .3) * smoothstep(.0, .5, d));
          c = mix(c, q, solid);
        }
        float shore = uForm[2].y;
        if (uDeco.z > 0. && p.y < shore) {
          float d = shore - p.y; vec3 w = mix(mix(uWater, uSky[2], .45), uWater, smoothstep(0., .5, d));
          float g = ns(vec2(p.x * 9. + sin(p.y * 40. + t * .8) * .5, d * 60. / (1. + d * 3.) - t * .5));
          w += uSunC * step(.7, g) * (.12 + .6 * uSun.w * exp(-abs(p.x - uSun.x) * 3.)) * exp(-d * 1.6);
          c = mix(c, w, smoothstep(0., .004, d));
        }
        if (uFall > 0.) for (int i = 0; i < 3; i++) {
          float f = float(i), z = 5. + f * 3.; vec2 g = p * z;
          if (uFall > 2.5 && uFall < 3.5) { g = vec2(p.x * 26. + p.y * 4. + f * 7., p.y * 3.4 + t * (5. + f)); float r = h2(floor(g)); c = mix(c, uFallC, step(.55, r) * smoothstep(.12, .0, abs(fract(g.x) - .5)) * smoothstep(0., .3, fract(g.y)) * smoothstep(.75, .4, fract(g.y)) * .34); continue; }
          float up = uFall > 3.5 ? -.12 : 1.; g += vec2(sin(t * .6 + p.y * 3. + f) * .5, t * (.42 + f * .1) * up);
          vec2 n = floor(g), o = fract(g) - .5 - (vec2(h2(n + 1.), h2(n + 5.)) - .5) * .55; float r = h2(n), a = r * 6.3 + t * (r - .5) * 3.;
          if (uFall > 1.5 && uFall < 2.5) { o = mat2(cos(a), -sin(a), sin(a), cos(a)) * o; o.x *= 1.9; }
          float dotR = uFall > 3.5 ? .05 : .1 + r * .05, on = smoothstep(dotR, dotR * .6, length(o)) * step(.45, r);
          c = uFall > 3.5 ? c + uFallC * smoothstep(.16, 0., length(o)) * step(.72, r) * pow(.5 + .5 * sin(t * 1.6 + r * 60.), 2.) : mix(c, uFallC * (.85 + .3 * h2(n + 9.)), on);
        }
        c += (h2(gl_FragCoord.xy * .37) - .5) / 200.;
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }))
  m.frustumCulled = false
  m.renderOrder = 3
  return m
}
