// 開發用試驗場：/lab.html?part=characters 會載入 lab/characters.ts，單獨檢查一個部分。不會進正式版。
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export type Lab = {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  controls: OrbitControls
  /** 放 DOM 介面的容器 */
  host: HTMLElement
  sun: THREE.DirectionalLight
}
/** 各部分匯出 default：建立內容，回傳每幀更新函式 */
export type LabPart = (lab: Lab) => void | ((dt: number, time: number) => void) | Promise<void | ((dt: number, time: number) => void)>

const parts = import.meta.glob<{ default: LabPart }>('./*.ts')
const more = import.meta.glob<{ default: LabPart }>('./*.tsx')
const name = new URLSearchParams(location.search).get('part') ?? ''
const load = parts[`./${name}.ts`] ?? more[`./${name}.tsx`]
const host = document.getElementById('root')!

if (!load || name === 'index') {
  host.textContent = `找不到「${name}」。可用：${Object.keys({ ...parts, ...more }).filter((k) => k !== './index.ts').join('、')}`
} else {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(innerWidth, innerHeight)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  document.body.prepend(renderer.domElement)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#a9d8ea')
  const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 100)
  camera.position.set(0, 0.6, 2.4)
  const controls = new OrbitControls(camera, renderer.domElement)
  // 和星球首頁相同的光，離開試驗場後顏色才不會跑掉
  const sun = new THREE.DirectionalLight('#fff0d8', 3)
  sun.position.set(-5, 6, 6)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  scene.add(sun, new THREE.HemisphereLight('#b5d8e2', '#fdebd6', 1.5))
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight)
  })
  const update = await (await load()).default({ scene, camera, renderer, controls, host, sun })
  let last = performance.now()
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    controls.update()
    update?.(dt, now / 1000)
    renderer.render(scene, camera)
  })
}
