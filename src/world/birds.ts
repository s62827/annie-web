import * as THREE from 'three'
import { HALF, type Tick } from './orbit'
import { mat, R, rng } from './terrain'

/** 摺紙小鳥，翅膀在頂點著色器裡拍動 */
const BIRDS = 46
/**
 * 平常繞圈的範圍，畫面座標：中心 x、y，半徑 x、y。都避開標題、選單和地標。
 * edge 是不能越過的那條線：[軸, 位置, 方向]，方向 1 代表要待在比較大的那一側。
 */
type Perch = { at: [number, number, number, number]; edge: ['x' | 'y', number, 1 | -1] }
const wide: Perch[] = [
  { at: [0.7, 0.36, 0.18, 0.12], edge: ['x', 0.2, 1] },
  { at: [-0.62, 0.62, 0.2, 0.1], edge: ['x', -0.16, -1] },
  { at: [0.62, 0.38, 0.2, 0.14], edge: ['x', 0.22, 1] },
  { at: [0.55, 0.5, 0.24, 0.12], edge: ['x', 0.08, 1] },
  { at: [0.62, 0.42, 0.2, 0.13], edge: ['x', 0.2, 1] },
]
const tall: Perch[] = [
  { at: [-0.1, -0.42, 0.6, 0.05], edge: ['y', -0.28, -1] },
  { at: [-0.3, -0.84, 0.5, 0.03], edge: ['y', -0.74, -1] },
  { at: [0, -0.6, 0.7, 0.06], edge: ['y', -0.42, -1] },
  { at: [-0.1, -0.28, 0.6, 0.05], edge: ['y', -0.18, -1] },
  { at: [0.2, 0.06, 0.5, 0.05], edge: ['y', 0.2, -1] },
]
const Y = new THREE.Vector3(0, 1, 0)

/** 一隻鳥的摺紙外形，頭朝 +z。count 是實例數，每隻拍翅的時間錯開 */
export function birdShape(count: number, rand: () => number) {
  const g = new THREE.BufferGeometry()
  const v = [
    // 身體
    [0, 0, 0.17], [0.025, 0, -0.05], [0, 0.03, -0.02], [0, 0, 0.17], [0, 0.03, -0.02], [-0.025, 0, -0.05],
    [0, 0.03, -0.02], [0.03, 0.01, -0.16], [-0.03, 0.01, -0.16],
    // 翅膀
    [0.012, 0.015, 0.07], [0.2, 0.02, -0.05], [0.012, 0.015, -0.06], [-0.012, 0.015, 0.07], [-0.012, 0.015, -0.06], [-0.2, 0.02, -0.05],
  ]
  g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3))
  g.computeVertexNormals()
  g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(count).map(() => rand() * 6.28), 1))
  return g
}
/** 會拍翅膀的材質，time 由使用的人往前推 */
export function birdPaint(time: { value: number }) {
  const m = mat('#ffffff', { side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.18 })
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPhase; uniform float uTime;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat w = smoothstep(.02, .2, abs(position.x)); transformed.y += w * sin(uTime * 9. + aPhase) * .13;')
  }
  return m
}

export function createBirds() {
  const rand = rng(55), time = { value: 0 }
  const mesh = new THREE.InstancedMesh(birdShape(BIRDS, rand), birdPaint(time), BIRDS)
  mesh.frustumCulled = false
  const pos = Array.from({ length: BIRDS }, () => new THREE.Vector3(rand() * 3, rand() * 1.4 - 0.7, 1 + rand() * 2))
  const vel = pos.map(() => new THREE.Vector3(2 + rand(), 0, 0))
  let entered = false
  const acc = new THREE.Vector3(), diff = new THREE.Vector3(), mtx = new THREE.Matrix4(), look = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3()
  const origin = new THREE.Vector3(), centre = new THREE.Vector3(), align = new THREE.Vector3()
  const lead = new THREE.Vector3(), aim = new THREE.Vector3()
  const seat = { at: [0, 0, 0, 0] }

  const step = (dt: number, goal: THREE.Vector3, planet: THREE.Vector3, radius: number, axis: 'x' | 'y', line: number, way: number, shy: number, size: number) => {
    time.value += dt
    for (let i = 0; i < BIRDS; i++) {
      const p = pos[i], u = vel[i]
      acc.set(0, 0, 0); centre.set(0, 0, 0); align.set(0, 0, 0)
      let near = 0
      for (let j = 0; j < BIRDS; j++) {
        if (i === j) continue
        diff.subVectors(p, pos[j])
        const d = diff.length()
        if (d < 1.5) { near++; centre.add(pos[j]); align.add(vel[j]) }
        if (d < 0.5) acc.addScaledVector(diff, (0.5 - d) * 22)
      }
      if (near) {
        acc.addScaledVector(centre.divideScalar(near).sub(p), 0.9)
        acc.addScaledVector(align.divideScalar(near).sub(u), 0.8)
      }
      acc.addScaledVector(diff.subVectors(goal, p), 0.62 + (i % 5) * 0.08)
      diff.subVectors(p, planet)
      const d = diff.length(), keep = radius * 1.2
      if (d < keep) acc.addScaledVector(diff.normalize(), (keep - d) * 16)
      // 閒著的時候不飛到文字和選單上
      const over = (line - p[axis]) * way
      if (over > 0) acc[axis] += way * Math.min(2.5, over) * 14 * shy
      const roof = p.y - HALF * 0.7
      if (roof > 0) acc.y -= roof * 12 * shy
      u.addScaledVector(acc, dt)
      const sp = u.length()
      u.multiplyScalar(Math.min(4.2, Math.max(1.5, sp)) / (sp || 1))
      p.addScaledVector(u, dt)
      look.lookAt(u, origin, Y)
      q.setFromRotationMatrix(look)
      mesh.setMatrixAt(i, mtx.compose(p, q, one.setScalar((0.6 + (i % 7) * 0.05) * size)))
    }
    mesh.instanceMatrix.needsUpdate = true
  }

  return {
    /** 加到場景（不是星球）底下 */
    mesh,
    update(t: Tick) {
      mesh.visible = !t.still
      if (t.still) return
      // 平常在每一站的空曠處繞圈，滑鼠一動就跟過去
      const w = HALF * t.camera.aspect, up = t.camera.aspect < 1, set = up ? tall : wide
      const i = Math.max(0, Math.min(set.length - 2, Math.floor(t.stage))), f = Math.min(1, Math.max(0, t.stage - i))
      for (let k = 0; k < 4; k++) seat.at[k] = THREE.MathUtils.lerp(set[i].at[k], set[i + 1].at[k], f)
      const e = set[Math.round(Math.min(set.length - 1, Math.max(0, t.stage)))].edge
      const [cx, cy, rx, ry] = seat.at
      lead.set((cx + Math.cos(t.time * 0.46) * rx) * w, (cy + Math.sin(t.time * 0.92) * ry) * HALF, 0.6 + Math.sin(t.time * 0.46) * 1.9)
      if (!entered) { // 從空曠的那一側飛進來，不會掠過標題
        entered = true
        const side = cx < 0 && !up ? -1 : 1
        for (let k = 0; k < BIRDS; k++) {
          pos[k].x = side * (w + 0.6 + pos[k].x)
          pos[k].y += cy * HALF
          vel[k].x *= -side
        }
      }
      aim.set(t.pointer.x * w * 0.8, t.pointer.y * HALF * 0.8, 3)
      const follow = Math.min(1, t.active * 1.3)
      lead.lerp(aim, follow)
      // 站與站之間移動時先別管界線，免得鳥群被牆推著跑
      const settled = 1 - Math.min(1, Math.abs(t.stage - Math.round(t.stage)) * 4)
      step(t.dt, lead, t.planet.position, R * t.planet.scale.x, e[0], e[1] * (e[0] === 'x' ? w : HALF), e[2], (1 - follow) * settled, up ? 0.66 : 1)
    },
  }
}
