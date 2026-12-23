// /lab.html?part=interiors&room=blog，或 &room=house:teahouse&slug=beaut 看專案的房子（&tone=2 指定配色，&n=6 指定幾種技術）
// 其他參數：&still=1 減少動態，&nudge=id 進場後觸發互動，&free=1 可以拖曳鏡頭，&x=0&z=0.2 旅人位置
import * as THREE from 'three'
import type { LabPart } from './index'
import type { Frame, RoomId } from '../types'
import { createHouse, createRoom } from '../interiors'
import type { Kind } from '../landmarks'
import { profile, projects, type Project } from '../../data'

const q = new URLSearchParams(location.search)

/** 0.13 高的替身 */
function visitor() {
  const g = new THREE.Group()
  const add = (geo: THREE.BufferGeometry, c: string, y: number, z = 0) => {
    const o = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true }))
    o.position.set(0, y, z)
    o.castShadow = o.receiveShadow = true
    g.add(o)
  }
  add(new THREE.CylinderGeometry(0.018, 0.031, 0.068, 8), '#f6c25b', 0.034)
  add(new THREE.IcosahedronGeometry(0.03, 1), '#f3c9a5', 0.093)
  add(new THREE.SphereGeometry(0.032, 8, 5, 0, 6.3, 0, 1.6), '#5a3d36', 0.099, -0.003)
  add(new THREE.ConeGeometry(0.006, 0.014, 5).rotateX(1.57), '#e8b48c', 0.09, 0.032)
  return g
}

export default (({ scene, camera, renderer, controls, host }) => {
  const id = (q.get('room') ?? 'home') as RoomId
  // &photos=1 用假檔名測試相框
  if (q.has('photos')) { profile.photos.portrait = 'portrait.png'; profile.photos.mantel = ['a.png', 'b.png', 'c.png'] }
  // 量建立時間：第一次含 JIT 暖機，第二次是熱的
  const slug = q.get('slug') ?? 'beaut', all = ['TypeScript', 'React', 'PostgreSQL', 'Docker', 'FastAPI', 'LLM API']
  const sample: Project = { ...(projects.find((p) => p.slug === slug) ?? projects[projects.length - 1]), slug, repo: 'https://github.com/', demo: 'https://example.com/' }
  if (q.has('n')) sample.stack = all.slice(0, Number(q.get('n')))
  const make = () => (id.startsWith('house:') ? createHouse(q.has('real') ? projects.find((p) => p.slug === slug)! : sample, id.slice(6) as Kind, q.has('tone') ? Number(q.get('tone')) : undefined) : createRoom(id))
  const once = () => { const t = performance.now(), r = make(); return [r, performance.now() - t] as const }
  const [first, cold] = once()
  first.dispose()
  const [room, warm] = once()
  const me = visitor()
  me.position.set(Number(q.get('x') ?? room.entry.x), 0, Number(q.get('z') ?? room.entry.z))
  me.rotation.y = room.entry.heading
  room.scene.add(me)

  // 試驗場自己的場景清空，不要蓋掉房間
  scene.clear()
  scene.background = null
  const free = q.has('free')
  controls.enabled = free
  let aspect = 0
  const still = q.has('still') || matchMedia('(prefers-reduced-motion: reduce)').matches
  const frame: Frame = {
    dt: 0, time: 0, still, night: 0, mode: 'inside', talking: null,
    walker: { up: new THREE.Vector3(0, 1, 0), forward: new THREE.Vector3(0, 0, 1), speed: 0 },
  }

  const label = document.createElement('div')
  label.style.cssText = 'position:fixed;left:12px;bottom:12px;padding:6px 12px;border-radius:14px;background:#fff8ef;color:#2b5876;font:600 14px sans-serif;z-index:2'
  label.hidden = true
  host.append(label)
  const ray = new THREE.Raycaster(), at = new THREE.Vector2()
  const act = (spotId: string) => {
    const s = room.spots.find((x) => x.id === spotId)
    if (!s) return
    label.hidden = false
    label.textContent = `${s.label}（${s.action.type}）`
    if (s.action.type === 'play') s.action.run()
    else room.nudge(s.id)
  }
  const probe = (x: number, y: number) => {
    ray.setFromCamera(at.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera)
    let best = '', far = Infinity
    for (const s of room.spots) { const d = ray.intersectObjects(s.pick, true)[0]?.distance ?? Infinity; if (d < far) { far = d; best = s.id } }
    return best
  }
  addEventListener('click', (e) => act(probe(e.clientX, e.clientY)))
  const keys = new Set<string>()
  addEventListener('keydown', (e) => keys.add(e.key))
  addEventListener('keyup', (e) => keys.delete(e.key))

  const stats = { cold, warm, calls: 0, triangles: 0, cpu: 0 }
  Object.assign(window, { lab: { room, stats, act, probe, me, THREE, camera, renderer } })
  const nudge = q.get('nudge')
  let waited = 0

  return (dt, time) => {
    if (camera.aspect !== aspect) {
      aspect = camera.aspect
      room.frameFor(aspect)
      camera.fov = room.view.fov
      camera.near = room.view.near
      camera.far = room.view.far
      camera.updateProjectionMatrix()
      camera.position.copy(room.view.position)
      camera.quaternion.copy(room.view.quaternion)
      if (free) controls.target.set(0, 0.25, 0)
    }
    if (!free) { camera.position.copy(room.view.position); camera.quaternion.copy(room.view.quaternion) }
    // 方向鍵走動，順便檢查家具的碰撞
    const vx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')), vz = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'))
    if (vx || vz) {
      const p = me.position, b = room.bounds
      p.x += vx * dt * 0.36
      p.z += vz * dt * 0.36
      me.rotation.y = Math.atan2(vx, vz)
      for (const c of room.blockers) {
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 1e-4, min = c.r + 0.03
        if (d < min) { p.x = c.x + (dx / d) * min; p.z = c.z + (dz / d) * min }
      }
      p.x = THREE.MathUtils.clamp(p.x, b.minX, b.maxX)
      p.z = THREE.MathUtils.clamp(p.z, b.minZ, b.maxZ)
      room.keepIn?.(p)
    }
    if (nudge && waited < 1.2 && (waited += dt) >= 1.2) act(nudge)
    frame.dt = dt
    frame.time = time
    const t = performance.now()
    room.update(frame)
    renderer.autoClear = true
    renderer.info.autoReset = false
    renderer.info.reset()
    renderer.render(room.scene, camera)
    stats.cpu = performance.now() - t
    stats.calls = renderer.info.render.calls
    stats.triangles = renderer.info.render.triangles
    // 試驗場接著會畫自己的空場景，不讓它清掉畫面
    renderer.autoClear = false
  }
}) satisfies LabPart
