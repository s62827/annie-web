/**
 * 角色試驗場：/lab.html?part=characters&view=line
 * view：line 排成一排、face 臉部特寫、walk 走路、talk 說話、sit 坐著、fly 天燈、planet 站在星球上
 * 其他參數：who=居民 id（逗號分隔）、yaw=轉幾度、speed=走路速度、night=0..1、still=1、high=鏡頭高度
 * planet 專用：gap=離多遠（弧度）、go=1 從遠處走過來、talk=1 對話、cat=1 看貓、pet=1 摸貓（side、far、tilt 調鏡頭）、sea=1 連海一起
 */
import * as THREE from 'three'
import { residents } from '../../content/residents'
import { createBalloon, createCat, createResident, createTraveller, type Character, type Pose } from '../characters'
import { createGround } from '../ground'
import { createLandmarks } from '../landmarks'
import { orbitFrame } from '../orbit'
import { createResidents } from '../residents'
import { behind, newPose, shots } from '../rig'
import { createTrees } from '../scenery'
import { createSea } from '../sea'
import { createLand, createOcean, live, SEA } from '../terrain'
import type { Frame } from '../types'
import type { Lab, LabPart } from './index'

const q = new URLSearchParams(location.search)
const view = q.get('view') ?? 'line', night = Number(q.get('night') ?? 0)

const dusk = ({ scene, sun }: Lab) => {
  live.uNight.value = night
  live.uAir.value.set(night ? '#34688f' : '#fdebd6')
  if (!night) return
  sun.intensity = 1.5
  sun.color.set('#a9cdf5')
  scene.background = new THREE.Color('#1b3a5c')
  const hemi = scene.children.find((o) => o instanceof THREE.HemisphereLight) as THREE.HemisphereLight
  hemi.color.set('#24507a')
  hemi.groundColor.set('#34688f')
  hemi.intensity = 0.9
}

/** 排排站 */
const row = (lab: Lab) => {
  const { scene, camera, controls, sun, renderer } = lab
  const yaw = (Number(q.get('yaw') ?? 0) * Math.PI) / 180, who = q.get('who')
  sun.position.set(-1.6, 2, 2)
  Object.assign(sun.shadow.camera, { left: -1, bottom: -1, right: 1, top: 1, far: 8 })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.002
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.04, 40).translate(0, -0.02, 0), new THREE.MeshStandardMaterial({ color: '#aadfb0', roughness: 0.9 }))
  disc.receiveShadow = true
  scene.add(disc)

  const pose = (): Pose => ({
    speed: view === 'walk' ? Number(q.get('speed') ?? 0.3) : 0,
    talking: view === 'talk', sitting: view === 'sit', hanging: view === 'fly', gaze: view === 'face' ? 0 : null, calm: q.has('still'),
  })
  const actors: { c: Character; pose: Pose; id: string }[] = residents.map((r) => ({ c: createResident(r.look), pose: pose(), id: r.id }))
  actors.push({ c: createTraveller(), pose: pose(), id: 'traveller' }, { c: createCat(), pose: pose(), id: 'cat' })
  const cast = who ? actors.filter((a) => who.split(',').includes(a.id)) : actors
  cast.forEach((a, i) => {
    a.c.root.position.x = (i - (cast.length - 1) / 2) * 0.155
    a.c.root.rotation.y = yaw
    scene.add(a.c.root)
  })
  const balloon = createBalloon()
  balloon.root.rotation.y = yaw
  if (view === 'fly') scene.add(balloon.root)
  const tall = { fly: 0.5, face: 0.12 }[view] ?? 0.22
  controls.target.set(0, { fly: 0.2, face: 0.1 }[view] ?? 0.075, 0)
  const far = Math.max((cast.length * 0.155) / camera.aspect, tall) / 2 / Math.tan((15 * Math.PI) / 180)
  camera.position.set(0, controls.target.y + far * Number(q.get('high') ?? 0.12), far * 1.05)
  // 給截圖腳本用
  Object.assign(window, {
    act: (k: 'wave' | 'hop') => cast.forEach((a) => a.c[k]()),
    info: () => renderer.info.render,
    tris: () => [...cast.map((a) => [a.id, a.c.root] as const), ['balloon', balloon.root] as const].map(([id, o]) => [id, (o.children[0] as THREE.Mesh).geometry.attributes.position.count / 3]),
  })
  return (dt: number, time: number) => {
    for (const a of cast) a.c.update(dt, time, a.pose)
    live.uCore.value.set(0, -3, 0).applyMatrix4(camera.matrixWorldInverse)
    balloon.update(dt, time)
  }
}

/** 站在真正的星球上，用走路時的鏡頭看 */
const planetView = (lab: Lab) => {
  const { scene, camera, controls, sun, renderer } = lab
  controls.enabled = false
  const planet = new THREE.Group(), land = createLand()
  planet.add(land)
  scene.add(planet)
  const woods = createTrees(planet), marks = createLandmarks(planet), ground = createGround(land)
  const t0 = performance.now()
  const folk = createResidents(ground, [...marks.solids, ...woods.spots])
  const cost = performance.now() - t0
  const traveller = createTraveller()
  const sea = q.has('sea') ? createSea(ground, land) : null
  planet.add(folk.root, traveller.root, sea?.root ?? createOcean())

  const who = q.get('who') ?? 'keeper', talk = q.has('talk')
  const f: Frame = { dt: 0, time: 0, still: q.has('still'), night, mode: 'walk', walker: { up: new THREE.Vector3(0, 1, 0), forward: new THREE.Vector3(0, 0, 1), speed: 0 }, talking: null }
  const w = f.walker, me = new THREE.Vector3(), e = new THREE.Vector3(), n = new THREE.Vector3(), eye = newPose(), light = new THREE.Vector3(), look = new THREE.Vector3()
  const spot = folk.spots.find((s) => s.id === (q.has('cat') ? 'cat' : who))!
  const start = spot.position(new THREE.Vector3()).clone().normalize()
  let gap = q.has('go') ? 0.4 : Number(q.get('gap') ?? 0.09)
  const from = ((Number(q.get('from') ?? 0)) * Math.PI) / 180
  const m = new THREE.Matrix4()
  sun.shadow.normalBias = 0.004
  sun.shadow.bias = -0.0004
  Object.assign(sun.shadow.camera, { left: -1.2, bottom: -1.2, right: 1.2, top: 1.2, near: 0.1, far: 12 })
  const frame = orbitFrame(0, 0, camera.aspect), pointer = new THREE.Vector2(9, 9)
  Object.assign(window, {
    /** 同一頁交錯比較，避開機器忙不忙的影響：all 是每個人每格都動，lod 是現在的做法，cpu 是固定的運算量 */
    compare: (rounds = 6, n = 600) => {
      const crowd = [...residents.map((r) => createResident(r.look)), createCat(), createTraveller()], still = { speed: 0 }
      const g: Frame = { ...f, dt: 1 / 144 }, out = { all: [] as number[], lod: [] as number[], orbit: [] as number[], cpu: [] as number[] }
      const draw = (r: THREE.Object3D) => { r.updateMatrixWorld(true); r.traverseVisible((o) => { if (o instanceof THREE.SkinnedMesh) o.skeleton.update() }) }
      const time = (k: keyof typeof out, fn: () => void) => {
        const t = performance.now()
        for (let i = 0; i < n; i++) { g.time += g.dt; fn() }
        out[k].push(((performance.now() - t) / n) * 1000)
      }
      for (let i = 0; i < rounds; i++) {
        time('all', () => { for (const c of crowd) { c.update(g.dt, g.time, still); draw(c.root) } })
        g.mode = 'walk'
        time('lod', () => { folk.update(g); traveller.update(g.dt, g.time, w); draw(folk.root); draw(traveller.root) })
        g.mode = 'orbit'
        time('orbit', () => { folk.update(g); draw(folk.root) })
        time('cpu', () => { let x = 0; for (let j = 0; j < 1000; j++) x += Math.sin(j); if (x > 1e9) throw x })
      }
      // 第一輪當暖機，其餘取中位數
      return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, +v.slice(1).sort((a, b) => a - b)[(rounds - 1) >> 1].toFixed(1)]))
    },
    folk,
    /** 手掌在貓座標裡的位置（貓身高為 1）：x 偏離背脊多少、y 高度、z 前後；背脊大約在 y 0.56 */
    palm: () => {
      const hand = traveller.root.children[0] as THREE.SkinnedMesh, puss = spot.pick[0].children[0] as THREE.SkinnedMesh
      scene.updateMatrixWorld(true)
      const p = new THREE.Vector3().setFromMatrixPosition(hand.skeleton.getBoneByName('prop')!.matrixWorld).applyMatrix4(hand.matrixWorld)
      return puss.worldToLocal(p).toArray().map((v) => +v.toFixed(3))
    },
    /** 每位居民站的地方：離地標幾度、離海多高 */
    where: () => ({
      cost: Math.round(cost), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      at: residents.map((r) => { const p = folk.positionOf(r.id, new THREE.Vector3()); return [r.id, +(p.length() - SEA).toFixed(3), p.normalize().toArray().map((v) => +v.toFixed(3))] }),
    }),
  })
  // 摸貓特寫：站到貓旁邊，side 是鏡頭繞到側面的角度
  let seated = false
  const petScene = (dt: number, time: number) => {
    if (!seated) {
      seated = true
      w.up.copy(start).addScaledVector(n.set(0.3, -1, 0.2), 0.08).normalize()
      w.up.copy(folk.petting.start(w))
    }
    folk.petting.position(me)
    look.copy(me).normalize().sub(w.up)
    w.forward.copy(look.addScaledVector(w.up, -look.dot(w.up)).normalize())
    traveller.pet(!q.has('off'))
    folk.update(f)
    traveller.root.position.copy(w.up).multiplyScalar(ground.radius(w.up))
    traveller.root.quaternion.setFromRotationMatrix(m.makeBasis(e.crossVectors(w.up, w.forward), w.up, w.forward))
    traveller.update(dt, time, w)
    const a = (Number(q.get('side') ?? 60) * Math.PI) / 180, d = Number(q.get('far') ?? 0.34)
    look.copy(traveller.root.position).add(me).multiplyScalar(0.5).addScaledVector(w.up, 0.035)
    camera.up.copy(w.up)
    camera.fov = 30
    camera.position.copy(look).addScaledVector(w.forward, Math.cos(a) * d).addScaledVector(e, Math.sin(a) * d).addScaledVector(w.up, d * Number(q.get('tilt') ?? 0.3))
    camera.lookAt(look)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    light.set(-3, 4, 2.5).applyQuaternion(camera.quaternion)
    sun.position.copy(look).add(light)
    sun.target.position.copy(look)
    sun.target.updateMatrixWorld()
    live.uCore.value.set(0, 0, 0).applyMatrix4(camera.matrixWorldInverse)
  }
  return (dt: number, time: number) => {
    f.dt = dt
    f.time = time
    if (q.has('pet')) return petScene(dt, time)
    const speed = q.has('go') && gap > 0.075 ? 0.3 : 0
    gap -= (speed * dt) / 3
    e.set(0, 1, 0).cross(start).normalize()
    n.crossVectors(start, e)
    w.up.copy(start).addScaledVector(n, -Math.cos(from) * gap).addScaledVector(e, Math.sin(from) * gap).normalize()
    w.speed = speed
    spot.position(me)
    look.copy(me).normalize().sub(w.up)
    w.forward.copy(look.addScaledVector(w.up, -look.dot(w.up)).normalize())
    f.talking = talk ? who : null
    folk.update(f)
    sea?.update(f)
    const r = Math.max(ground.radius(w.up), SEA)
    traveller.root.position.copy(w.up).multiplyScalar(r)
    traveller.root.quaternion.setFromRotationMatrix(m.makeBasis(e.crossVectors(w.up, w.forward), w.up, w.forward))
    traveller.update(dt, time, w)
    behind(eye, w.up, w.forward, r, talk ? shots.talk : shots.walk, Number(q.get('high') ?? 0.42), camera.aspect, ground, talk ? me : null)
    camera.position.copy(eye.pos)
    camera.quaternion.copy(eye.q)
    camera.fov = eye.fov
    camera.updateProjectionMatrix()
    // 太陽固定在鏡頭的左後方
    light.set(-3, 4, 2.5).applyQuaternion(eye.q)
    sun.position.copy(w.up).multiplyScalar(3).add(light)
    sun.target.position.copy(w.up).multiplyScalar(3)
    sun.target.updateMatrixWorld()
    camera.updateMatrixWorld()
    live.uCore.value.set(0, 0, 0).applyMatrix4(camera.matrixWorldInverse)
    marks.update({ dt, time, still: false, stage: 0, zoom: 0, ground: 1, frame, planet, camera, pointer, active: 0 })
  }
}

const part: LabPart = (lab) => {
  dusk(lab)
  if (view !== 'planet') return row(lab)
  // OrbitControls 會每格重擺鏡頭，這裡自己控制
  lab.controls.update = () => false
  return planetView(lab)
}
export default part
