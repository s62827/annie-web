import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { residents } from '../content/residents'
import type { Tick } from './orbit'
import { at, builtUp, footing, front, mat, newFooting, patch, paths, R, rng, scatter, shade, simplex, sites, smooth, stand } from './terrain'

const Y = new THREE.Vector3(0, 1, 0)

/** 頂點顏色：底部暗、上緣亮，樹才有體積 */
const shaded = (g: THREE.BufferGeometry, from: number, to: number, low = 0.62) => {
  const o = g.index ? g.toNonIndexed() : g
  o.deleteAttribute('uv')
  const p = o.attributes.position, c = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const k = low + (1.06 - low) * smooth(from, to, p.getY(i))
    c[i * 3] = c[i * 3 + 1] = k; c[i * 3 + 2] = k ** 0.8
  }
  o.setAttribute('color', new THREE.BufferAttribute(c, 3))
  return o
}

/** 不能種樹的地方：地標正面、居民身邊、降落點、小路 */
const keepClear = (extra: { dir: THREE.Vector3; radius: number }[]) => {
  const north = new THREE.Vector3(), east = new THREE.Vector3(), places: { dir: THREE.Vector3; radius: number }[] = [{ dir: front('home', 12), radius: 0.12 }, ...extra]
  for (const r of residents) {
    const s = sites[r.near].dir
    east.crossVectors(Y, s).normalize()
    north.crossVectors(s, east)
    places.push({ dir: s.clone().addScaledVector(east, (r.east * Math.PI) / 180).addScaledVector(north, (r.north * Math.PI) / 180).normalize(), radius: 0.075 })
  }
  const all = builtUp()
  return (d: THREE.Vector3, path: number) =>
    path < 0.1 || all.some((s) => {
      if (d.dot(s.dir) < 0.949) return false // 離開 0.32 弧度以外就不用看
      const a = d.angleTo(s.dir)
      // 南面是正面，留得比較開，從太空也看得到門
      const south = (s.dir.y - d.y) / Math.max(a, 0.01)
      return a < s.radius * 0.55 || (a < 0.22 && south > 0) || south > 0.7
    }) || places.some((p) => d.distanceTo(p.dir) < p.radius)
}

/** 種樹。spots 的 radius 是樹幹半徑（弧度），走路的人要避開 */
/** extra 是額外要空出來的地方，例如碼頭 */
export function createTrees(planet: THREE.Group, extra: { dir: THREE.Vector3; radius: number }[] = []) {
  const rand = rng(33), taken = keepClear(extra), f = newFooting()
  const pine = mergeGeometries([[0.082, 0.13, 0.1], [0.066, 0.12, 0.175], [0.046, 0.11, 0.25]].map(([r, h, y], i) =>
    shaded(new THREE.ConeGeometry(r, h, 7, 1, false, i * 0.5).translate(0, y, 0), y - h / 2, y + h / 2)))
  const puff = mergeGeometries([[0.07, 0, 0.16, 0], [0.05, 0.05, 0.13, 0.02], [0.046, -0.045, 0.14, 0.022], [0.044, 0.006, 0.215, -0.012]].map(([r, x, y, z]) =>
    shaded(new THREE.IcosahedronGeometry(r, r > 0.06 ? 1 : 0).translate(x, y, z), 0.09, 0.22)))
  const trunk = shaded(new THREE.CylinderGeometry(0.011, 0.02, 0.122, 6).translate(0, 0.034, 0), -0.01, 0.06, 0.7)

  type Tree = { dir: THREE.Vector3; radius: number; pos: THREE.Vector3; q: THREE.Quaternion; size: THREE.Vector3; kind: 0 | 1; slot: number; color: THREE.Color }
  const spots: Tree[] = []
  const pines = ['#3d937b', '#4ba685', '#2f8375', '#5bb58d'].map((h) => new THREE.Color(h))
  const puffs = ['#f3a091', '#f8c3b0', '#7cc58f', '#fbd9c4', '#94d199'].map((h) => new THREE.Color(h))
  const counts = [0, 0]
  for (let tries = 0; spots.length < 300 && tries < 6000; tries++) {
    scatter(rand, f)
    const e = f.high
    // 成林，不是平均撒點
    if (e < 0.08 || e > 0.42 || simplex.noise3d(f.dir.x * 2.6, f.dir.y * 2.6 + 20, f.dir.z * 2.6) < -0.05 || f.normal.dot(f.dir) < 0.86) continue
    if (taken(f.dir, f.path) || spots.some((t) => t.dir.dot(f.dir) > 0.99986)) continue
    const kind = rand() < (e < 0.2 ? 0.42 : 0.12) ? 1 : 0, s = 0.72 + rand() * 0.6, set = kind ? puffs : pines
    spots.push({
      dir: f.dir.clone(), radius: (0.024 * s) / R, pos: f.pos.clone().addScaledVector(f.dir, -0.006), kind, slot: counts[kind]++,
      q: stand(f.dir).multiply(new THREE.Quaternion().setFromAxisAngle(Y, rand() * 6)), size: new THREE.Vector3(s, s * (0.9 + rand() * 0.35), s), color: set[(rand() * set.length) | 0],
    })
  }
  const leaf = () => mat('#ffffff', { vertexColors: true, roughness: 0.95 })
  const crowns: THREE.InstancedMesh[] = [new THREE.InstancedMesh(pine, leaf(), counts[0]), new THREE.InstancedMesh(puff, leaf(), counts[1])]
  // 樹幹和樹冠用同樣的設定，著色器只要編譯一次
  const bark = new THREE.Color('#9a7464')
  const trunks = new THREE.InstancedMesh(trunk, leaf(), spots.length)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), bend = new THREE.Quaternion(), e = new THREE.Euler()
  /** 讓一棵樹歪向 x、z（弧度） */
  const pose = (i: number, x: number, z: number) => {
    const t = spots[i]
    m.compose(t.pos, q.copy(t.q).multiply(bend.setFromEuler(e.set(x, 0, z))), t.size)
    crowns[t.kind].setMatrixAt(t.slot, m)
    trunks.setMatrixAt(i, m)
    crowns[t.kind].instanceMatrix.needsUpdate = trunks.instanceMatrix.needsUpdate = true
  }
  const lookup: number[][] = [[], []]
  spots.forEach((t, i) => {
    pose(i, 0, 0)
    crowns[t.kind].setColorAt(t.slot, t.color)
    trunks.setColorAt(i, bark)
    lookup[t.kind][t.slot] = i
    shade(t.dir, 0.05, 0.16)
  })
  for (const c of crowns) { c.castShadow = c.receiveShadow = true; c.name = 'trees' }
  trunks.castShadow = true
  for (const o of [...crowns, trunks]) o.matrixAutoUpdate = false
  planet.add(...crowns, trunks)

  createStones(planet)
  // 花草只有走在地面才看得到，等畫面出來、閒下來再種
  const later = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 800))
  later(() => createMeadow(planet, taken), { timeout: 4000 })
  return {
    spots, pose, meshes: [...crowns, trunks],
    /** 由射線打到的物件與編號找出是哪一棵 */
    find: (o: THREE.Object3D, id = 0) => (o === trunks ? id : lookup[crowns.indexOf(o as THREE.InstancedMesh)]?.[id] ?? -1),
  }
}
export type Trees = ReturnType<typeof createTrees>

/** 沿著小路鋪的石板 */
function createStones(planet: THREE.Group) {
  const rand = rng(71), f = newFooting(), list: THREE.Matrix4[] = []
  const side = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), turn = new THREE.Quaternion()
  let carry = 0
  for (const road of paths) for (let i = 0; i < road.length - 1; i++) {
    const a = road[i], b = road[i + 1], len = a.distanceTo(b)
    side.crossVectors(a, b).normalize()
    for (; carry < len; carry += 0.031) {
      d.copy(a).lerp(b, carry / len).addScaledVector(side, (list.length % 2 ? 1 : -1) * 0.0055 + (rand() - 0.5) * 0.006).normalize()
      if (!footing(d, f) || f.high < 0.01) continue
      const s = 0.8 + rand() * 0.45
      list.push(new THREE.Matrix4().compose(f.pos, q.setFromUnitVectors(Y, f.normal).multiply(turn.setFromAxisAngle(Y, rand() * 6)), new THREE.Vector3(s, 1, s * (0.8 + rand() * 0.3))))
    }
    carry -= len
  }
  const o = new THREE.InstancedMesh(shaded(new THREE.CylinderGeometry(0.036, 0.043, 0.026, 7).translate(0, -0.003, 0), -0.02, 0.01, 0.9), mat('#ffffff', { vertexColors: true, roughness: 0.95 }), list.length)
  const tone = new THREE.Color()
  list.forEach((m, i) => { o.setMatrixAt(i, m); o.setColorAt(i, tone.setHSL(0.07, 0.24, 0.72 + rand() * 0.09)) })
  o.receiveShadow = true
  planet.add(o)
}

/** 草、花、小石頭。走到地面才長出來，從太空看不會變成雜訊 */
function createMeadow(planet: THREE.Group, taken: (d: THREE.Vector3, path: number) => boolean) {
  const rand = rng(72), f = newFooting()
  const near = (m: THREE.MeshStandardMaterial) => patch(m, 'meadow', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 root = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
      transformed *= 1. - smoothstep(1.4, 2.1, length(root.xyz) / length(modelViewMatrix[0].xyz));`)
  })
  const blade = (x: number, z: number, h: number, a: number) => {
    const g = new THREE.BufferGeometry(), c = Math.cos(a) * 0.006, s = Math.sin(a) * 0.006
    g.setAttribute('position', new THREE.Float32BufferAttribute([x - c, 0, z - s, x + c, 0, z + s, x * 1.9, h, z * 1.9], 3))
    g.computeVertexNormals()
    return shaded(g, 0, h, 0.7)
  }
  const grass = mergeGeometries([blade(0.008, 0, 0.042, 1.2), blade(-0.007, 0.005, 0.035, 0.2), blade(0, -0.008, 0.038, 2.3), blade(-0.004, -0.002, 0.05, 0.8)])
  const petal = shaded(new THREE.ConeGeometry(0.014, 0.012, 6).rotateX(Math.PI).translate(0, 0.043, 0), 0.03, 0.05, 0.9)
  const stem = shaded(new THREE.CylinderGeometry(0.002, 0.002, 0.04, 3).translate(0, 0.02, 0), 0, 0.04, 0.5)
  const rock = shaded(new THREE.IcosahedronGeometry(0.03, 0).scale(1.2, 0.7, 1).translate(0, 0.008, 0), -0.01, 0.03, 0.66)
  const all = builtUp(), field = new THREE.Group()
  field.name = 'meadow'
  field.visible = false
  planet.add(field)
  const sow = (g: THREE.BufferGeometry, n: number, colors: string[], ok: (h: number) => boolean, clump: number) => {
    const o = new THREE.InstancedMesh(g, near(mat('#ffffff', { vertexColors: true, side: THREE.DoubleSide })), n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), t = new THREE.Quaternion(), set = colors.map((c) => new THREE.Color(c))
    let i = 0
    for (let tries = 0; i < n && tries < n * 14; tries++) {
      scatter(rand, f)
      if (!ok(f.high) || f.path < 0.022 || simplex.noise3d(f.dir.x * 5, f.dir.y * 5 + clump, f.dir.z * 5) < 0) continue
      if (all.some((s) => s.dir.distanceTo(f.dir) < 0.17) || (taken(f.dir, f.path) && rand() < 0.6)) continue
      const s = 0.75 + rand() * 0.6
      o.setMatrixAt(i, m.compose(f.pos, q.setFromUnitVectors(Y, f.normal).multiply(t.setFromAxisAngle(Y, rand() * 6)), new THREE.Vector3(s, s, s)))
      o.setColorAt(i++, set[(rand() * set.length) | 0])
    }
    o.count = i
    o.receiveShadow = true
    o.raycast = () => {}
    field.add(o)
  }
  const green = (h: number) => h > 0.06 && h < 0.4
  sow(grass, 900, ['#7cc58a', '#93d08e', '#66b684', '#b4dc93'], green, 0)
  sow(mergeGeometries([petal, stem]), 260, ['#ffffff', '#ff9d8a', '#ffd276', '#c9b3f0'], green, 40)
  sow(rock, 130, ['#c9b6c4', '#ddcfd0', '#a99bb8'], (h) => h > 0.02 && h < 0.8, 80)
}

export function createClouds() {
  const rand = rng(44)
  const group = new THREE.Group()
  const m = mat('#ffffff', { roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.12 })
  for (let i = 0; i < 13; i++) {
    const parts: THREE.BufferGeometry[] = []
    const n = 3 + ((rand() * 3) | 0)
    for (let k = 0; k < n; k++) {
      const s = 0.12 + rand() * 0.13
      parts.push(new THREE.IcosahedronGeometry(s, 1).scale(1.25, 0.72, 1).translate((k - n / 2) * 0.17, rand() * 0.05, (rand() - 0.5) * 0.12))
    }
    const c = new THREE.Mesh(mergeGeometries(parts), m)
    const d = at(-50 + rand() * 105, i * 27.7 + rand() * 14)
    c.position.copy(d).multiplyScalar(R * (1.3 + rand() * 0.1))
    c.quaternion.copy(stand(d))
    c.castShadow = true
    group.add(c)
  }
  return {
    group,
    update(t: Tick) {
      group.rotation.y = t.time * 0.022
    },
  }
}
