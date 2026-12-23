// 近看地標：/lab.html?part=landmarks&site=home&d=1.6&h=.5&a=20&night=1&marks=1。點地標會有反應，still=1 是減少動態
import * as THREE from 'three'
import { createLandmarks } from '../landmarks'
import { createTrees } from '../scenery'
import { createReactions } from '../reactions'
import { createLand, createOcean, live, plotDir, preparePlots, R, sites, stand, type SiteKey } from '../terrain'
import { orbitFrame } from '../orbit'
import type { Frame } from '../types'
import type { LabPart } from './index'

const part: LabPart = ({ scene, camera, controls, sun, renderer }) => {
  const q = new URLSearchParams(location.search), n = (k: string, d: number) => Number(q.get(k) ?? d)
  // n=6 是六個專案；plot=3 看第三塊空地
  const names = ['醫事類國家考試 AI 題庫平台', 'annie-web', '記帳小幫手', 'realtime-chat-server', '咖啡店點餐系統', 'Taipei Bus Tracker', '讀書計畫', 'image-search-api', '植物日記', 'weather-notify-bot', '食譜收藏夾', 'go-url-shortener', '旅行地圖', 'pomodoro-cli', '相簿整理工具', 'note-sync', '單字卡', 'mini-redis', '第十九個專案', 'extra-20']
  const langs = [undefined, 'TypeScript', 'Python', 'Go', 'Python', 'TypeScript']
  const projects = Array.from({ length: n('n', 1) }, (_, i) => ({ slug: `${names[i % 20]}-${i}`, title: names[i % 20], language: langs[i % 6] }))
  preparePlots(projects.length)
  const site = q.has('plot') ? { dir: plotDir(n('plot', 0)), height: 0.12 } : sites[(q.get('site') ?? 'home') as SiteKey], night = n('night', 0)
  const t0 = performance.now()
  const planet = new THREE.Group()
  planet.add(createLand(), createOcean())
  const t1 = performance.now()
  const trees = createTrees(planet)
  const t2 = performance.now()
  const marks = createLandmarks(planet, projects)
  ;(window as unknown as { built: number[] }).built = [t1 - t0, t2 - t1, performance.now() - t2].map(Math.round)
  ;(window as unknown as { marks: unknown }).marks = marks
  ;(window as unknown as { info: unknown }).info = renderer.info
  const react = createReactions(marks, trees)
  planet.add(react.root)
  ;(window as unknown as { react: unknown }).react = { react, trees }
  const ray = new THREE.Raycaster(), at = new THREE.Vector2()
  renderer.domElement.addEventListener('click', (e) => {
    ray.setFromCamera(at.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera)
    const hit = ray.intersectObjects(react.spots.flatMap((s) => s.pick), true)[0]
    for (let o: THREE.Object3D | null = hit?.object ?? null; o; o = o.parent) {
      const s = react.spots.find((s) => s.pick.includes(o!))
      if (s?.action.type === 'play') return s.action.run(hit)
    }
  })
  // 把要看的地標轉到正上方
  planet.quaternion.copy(stand(site.dir)).invert()
  planet.position.y = -R * (1 + Math.max(-0.0133, site.height) * 0.15)
  scene.add(planet)
  const a = (n('a', 15) * Math.PI) / 180, d = n('d', 1.8)
  controls.target.set(n('x', 0), n('y', 0.35), 0)
  camera.position.set(Math.sin(a) * d, n('h', 0.5), Math.cos(a) * d)
  sun.shadow.camera.left = sun.shadow.camera.bottom = -2.2
  sun.shadow.camera.right = sun.shadow.camera.top = 2.2
  sun.shadow.normalBias = 0.012
  if (night) {
    sun.color.set('#a9cdf5'); sun.intensity = 1.4; sun.position.set(5, 6, 2)
    scene.background = new THREE.Color('#1b3a5c')
    scene.traverse((o) => { if ((o as THREE.HemisphereLight).isHemisphereLight) { const h = o as THREE.HemisphereLight; h.color.set('#24507a'); h.groundColor.set('#34688f'); h.intensity = 0.9 } })
  }
  live.uNight.value = night
  live.uAir.value.set(night ? '#34688f' : '#e2f4f1')
  if (q.has('marks')) {
    const add = (dir: THREE.Vector3, radius: number, color: string, top: number) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(radius * top, radius * top, 0.004, 24), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5 }))
      m.position.copy(dir).multiplyScalar(top)
      m.quaternion.copy(stand(dir))
      planet.add(m)
    }
    for (const s of marks.solids) add(s.dir, s.radius, '#ff2050', R * 1.045)
    for (const s of marks.pads) add(s.dir, s.radius, '#2060ff', s.top + 0.002)
    for (const e of [...Object.values(marks.entries), ...marks.plots.flatMap((p) => p.entry ?? [])]) for (const p of [e.out, e.in]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.13, 0.03).translate(0, 0.065, 0), new THREE.MeshBasicMaterial({ color: '#00c060' }))
      m.position.copy(p); m.quaternion.copy(stand(p.clone().normalize())); planet.add(m)
    }
  }
  renderer.shadowMap.needsUpdate = true
  const frame = orbitFrame(0, 0, camera.aspect), pointer = new THREE.Vector2(9, 9)
  const still = q.has('still'), f = { dt: 0, time: 0, still, night, mode: 'orbit', talking: null } as unknown as Frame
  return (dt, time) => {
    planet.updateMatrixWorld()
    live.uTime.value = time
    live.uCore.value.copy(planet.position).applyMatrix4(camera.matrixWorldInverse)
    marks.update({ dt, time, still, stage: 0, zoom: 0, ground: 1, frame, planet, camera, pointer, active: 0 })
    f.dt = dt; f.time = time
    react.update(f)
  }
}
export default part
