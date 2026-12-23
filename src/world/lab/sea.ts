import * as THREE from 'three'
import { createGround } from '../ground'
import { createTrees } from '../scenery'
import { createLandmarks } from '../landmarks'
import { createSailing } from '../sailing'
import { createSea } from '../sea'
import { createLand, live, SEA, sites } from '../terrain'
import { createTraveller } from '../characters'
import type { Frame } from '../types'
import type { LabPart } from './index'

/**
 * 海的試驗場：/lab.html?part=sea&view=pier
 * view：greet 和海龜打招呼（搭配 play=秒數）、harbour 從陸地看港口、pier 碼頭側面、deck 站在碼頭上、top 俯視、boat 跟著船（自動航行）、side 船的側面、bow 船頭、low 貼近水面、fish 魚群、whale 鯨魚、jelly 水母、turtle 海龜、far 整顆星球
 * 其他參數：night=1 夜晚、still=1 減少動態、play=秒數 每隔幾秒觸發一次互動
 */
const part: LabPart = ({ scene, camera, controls, renderer, host, sun }) => {
  const q = new URLSearchParams(location.search)
  const view = q.get('view') ?? 'pier', night = Number(q.get('night') ?? 0), every = Number(q.get('play') ?? 0)
  const land = createLand()
  const ground = createGround(land)
  const planet = new THREE.Group()
  scene.add(planet)
  planet.add(land)
  createTrees(planet)
  const landmarks = createLandmarks(planet)
  const t0 = performance.now()
  const sea = createSea(ground, land)
  const cost = performance.now() - t0
  planet.add(sea.root)
  const sailing = createSailing(landmarks.boat, sea)
  const boatParts = new Set<THREE.Object3D>()
  landmarks.boat.traverse((o) => boatParts.add(o))
  const rider = createTraveller()
  planet.add(rider.root)
  sea.setClear(Number(q.get('clear') ?? 1))

  // 光線取自白天與夜晚兩站
  const hemi = scene.children.find((o) => o instanceof THREE.HemisphereLight) as THREE.HemisphereLight
  const top = new THREE.Color('#86cbe6').lerp(new THREE.Color('#0a1f3a'), night), low = new THREE.Color('#fdebd6').lerp(new THREE.Color('#34688f'), night)
  sun.color.set('#fff0d8').lerp(new THREE.Color('#a9cdf5'), night)
  sun.intensity = 3 - night * 1.5
  hemi.color.copy(top).lerp(low, 0.35)
  hemi.groundColor.copy(low)
  hemi.intensity = 1.5 - night * 0.75
  scene.background = top.clone().lerp(low, 0.45)
  live.uAir.value.copy(low)
  live.uNight.value = night

  const up = new THREE.Vector3(), ahead = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3(), left = new THREE.Vector3(), v = new THREE.Vector3()
  const f: Frame = { dt: 0, time: 0, still: q.has('still'), night, mode: 'walk', walker: { up: sites.home.dir.clone(), forward: new THREE.Vector3(1, 0, 0), speed: 0 }, talking: null }
  controls.enabled = q.has('free')
  camera.near = 0.02
  camera.fov = 40
  camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.012
  sun.shadow.bias = -0.0006
  const info = document.createElement('pre')
  info.style.cssText = 'position:fixed;left:12px;bottom:8px;margin:0;font:12px monospace;color:#fff;text-shadow:0 1px 2px #0008'
  host.append(info)

  /** 以 up 為腳下、ahead 為前方，擺鏡頭 */
  const shoot = (back: number, high: number, side: number, aimAhead: number, aimHigh: number, base = SEA) => {
    left.crossVectors(up, ahead)
    eye.copy(up).multiplyScalar(base + high).addScaledVector(ahead, -back).addScaledVector(left, side)
    look.copy(up).multiplyScalar(base + aimHigh).addScaledVector(ahead, aimAhead)
  }
  const spot = (id: string) => sea.spots.find((s) => s.id === id)!
  const target = q.get('at') ?? 'fish-0'
  let wait = every
  const sail = ['boat', 'side', 'bow'].includes(view), input = { x: 0, y: 0 }
  let mean = 0.016, first = true, turnFor = 0
  camera.up.copy(sea.pierDir)
  /** 自動駕駛：往開闊的海灣開，偶爾左右轉 */
  const drive = (dt: number) => {
    const w = f.walker
    left.crossVectors(w.up, w.forward)
    v.subVectors(sites.contact.dir, w.up)
    const home = Math.atan2(-v.dot(left), v.dot(w.forward))
    turnFor += dt
    input.y = 1
    input.x = v.length() > 0.16 ? Math.max(-1, Math.min(1, home * 1.4)) : Math.sin(turnFor * 0.35) * 0.9
    sailing.update(w, input, f)
  }
  return (dt, time) => {
    f.dt = dt
    f.time = time
    const { pier } = sea
    if (view === 'greet') { pier.spot(0.17, 0, f.walker.up); f.walker.forward.copy(pier.heading) }
    if (view === 'deck' || view === 'pier') { pier.spot(0.12, 0, f.walker.up); f.walker.forward.copy(pier.heading) }
    if (view === 'top' || view === 'harbour') f.walker.up.copy(sea.berth)
    else if (['fish', 'whale', 'turtle', 'low', 'jelly', 'far'].includes(view)) f.walker.up.copy(up.lengthSq() < 0.5 ? spot(view === 'fish' || view === 'low' ? target : view === 'whale' || view === 'turtle' ? view : 'fish-0').position(v).normalize() : up)
    if (sail) {
      f.mode = 'sail'
      if (first) { sea.update({ ...f, mode: 'walk', dt: 2 }); sailing.board(f.walker) }
      drive(dt)
    }
    first = false
    sea.update(f)
    rider.root.visible = sail || view === 'deck' || view === 'greet'
    if (sail) {
      sailing.seat.getWorldPosition(rider.root.position)
      sailing.seat.getWorldQuaternion(rider.root.quaternion)
    } else {
      rider.root.position.copy(f.walker.up).multiplyScalar(sea.deck.radius)
      rider.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(left.crossVectors(f.walker.up, f.walker.forward), f.walker.up, f.walker.forward))
    }
    rider.update(dt, time, { speed: 0, talking: false, sitting: sail })
    if (every && (wait -= dt) < 0) {
      wait = every
      const a = spot(view === 'whale' || view === 'turtle' ? view : view === 'greet' ? 'turtle' : target).action
      if (a.type === 'play') a.run()
    }
    ahead.copy(pier.heading)
    if (view === 'deck') { pier.spot(0.08, 0, up); shoot(0.98, 0.4, 0, 0.24, 0.13, pier.deck.radius) }
    else if (view === 'pier') { pier.spot(0.13, 0, up); shoot(-0.35, 0.75, 1.35, -0.05, 0.02) }
    else if (view === 'harbour') { pier.spot(-0.02, 0.01, up); shoot(1.1, 0.6, 0.25, 0.4, 0.05, pier.deck.radius) }
    else if (view === 'top') { pier.spot(0.16, 0.07, up); shoot(0.25, 1.7, 0, 0.05, 0) }
    else if (view === 'greet') {
      // 從側面看海龜和旅人
      spot('turtle').position(v).normalize()
      up.copy(f.walker.up)
      ahead.subVectors(v, up).addScaledVector(up, -v.dot(up) + 1).normalize()
      const gap = v.distanceTo(up) * SEA
      shoot(0.2, 0.3, -pier.hand * 0.3, gap * 0.75, 0.03)
    }
    else if (sail) {
      up.copy(f.walker.up)
      ahead.lerp(f.walker.forward, 1 - Math.exp(-dt * 1.6))
      ahead.copy(f.walker.forward)
      if (view === 'boat') shoot(1.45, 0.55, 0, 0.35, 0.115)
      else if (view === 'side') shoot(0.25, 0.28, 1.0, 0.02, 0.14)
      else shoot(-0.85, 0.3, -0.5, 0, 0.12)
    }
    else if (view === 'far') { up.copy(sites.contact.dir); ahead.set(0, 1, 0).addScaledVector(up, -up.y).normalize(); shoot(6, 7, 0, 0, -2) }
    else {
      const id = view === 'fish' || view === 'low' ? target : view === 'jelly' ? 'fish-0' : view
      spot(id).position(v)
      up.lerp(v.normalize(), up.lengthSq() < 0.5 ? 1 : Math.min(1, dt * 2)).normalize()
      ahead.addScaledVector(up, -ahead.dot(up)).normalize()
      if (view === 'low') shoot(0.7, 0.12, 0, 0.3, 0)
      else if (view === 'whale') shoot(1.05, 0.5, 0.5, 0, 0)
      else shoot(0.42, 0.42, 0.1, 0, -0.04)
    }
    if (!controls.enabled) {
      camera.position.copy(eye)
      camera.up.copy(up)
      camera.lookAt(look)
    } else if (!controls.target.lengthSq()) {
      camera.position.copy(eye)
      camera.up.copy(up)
      controls.target.copy(look)
    }
    // 光從左後方來，陰影範圍跟著鏡頭
    v.copy(up).multiplyScalar(0.75).addScaledVector(left.crossVectors(up, ahead), 0.55).addScaledVector(ahead, 0.2).normalize()
    sun.target.position.copy(up).multiplyScalar(view === 'far' ? 0 : SEA)
    sun.position.copy(sun.target.position).addScaledVector(v, 12)
    sun.target.updateMatrixWorld()
    const sc = sun.shadow.camera
    sc.left = sc.bottom = view === 'far' ? -4.5 : -1.7
    sc.right = sc.top = -sc.left
    sc.near = 1
    sc.far = 30
    sc.updateProjectionMatrix()
    live.uCore.value.set(0, 0, 0).applyMatrix4(camera.matrixWorldInverse)
    let own = 0, cast = 0
    sea.root.traverseVisible((o) => { if (o instanceof THREE.Mesh && !boatParts.has(o)) { own++; if (o.castShadow) cast++ } })
    info.textContent = `sea ${own} + shadow ${cast}  calls ${renderer.info.render.calls}  tris ${renderer.info.render.triangles}  build ${cost.toFixed(0)}ms  fps ${(1 / (mean += (dt - mean) * 0.02)).toFixed(0)}`
  }
}
export default part
