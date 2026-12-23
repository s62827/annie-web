// 天氣試驗場：/lab.html?part=weather&view=space|ground&kind=clear|cloudy|rain|storm&poke=3&night=1
// 加上 step=1 會停住時間，由 lab.seek(秒) 逐格推進，截圖才會每次一樣
import * as THREE from 'three'
import { createGround } from '../ground'
import { orbitFrame } from '../orbit'
import { behind, newPose, shots } from '../rig'
import { createLand, createOcean, live, SEA, stand } from '../terrain'
import type { Frame } from '../types'
import { createWeather, type WeatherKind } from '../weather'
import type { LabPart } from './index'

const part: LabPart = ({ scene, camera, renderer, controls, sun }) => {
  const q = new URLSearchParams(location.search)
  const space = q.get('view') !== 'ground', night = Number(q.get('night') ?? 0)
  const target = Number(q.get('poke') ?? 0), still = matchMedia('(prefers-reduced-motion: reduce)').matches

  const planet = new THREE.Group()
  const land = createLand()
  const ground = createGround(land)
  const weather = createWeather(ground)
  planet.add(land, createOcean(), weather.root)
  scene.add(planet)
  weather.set((q.get('kind') as WeatherKind) ?? 'clear')
  const cloudAt = (i: number) => weather.spots[i].position(new THREE.Vector3())

  // 天空
  const top = new THREE.Color(night ? '#0a1f3a' : '#86cbe6'), low = new THREE.Color(night ? '#34688f' : '#fdebd6')
  const grey = new THREE.Color(night ? '#1b2738' : '#8fa3b4'), bright = new THREE.Color('#dfe6ff')
  const uTop = { value: new THREE.Color() }, uLow = { value: new THREE.Color() }
  const dome = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uTop, uLow }, depthTest: false, depthWrite: false,
    vertexShader: 'varying float y; void main(){ y = position.y; gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: 'varying float y; uniform vec3 uTop, uLow; void main(){ gl_FragColor = vec4(mix(uLow, uTop, smoothstep(-.75, 1., y)), 1.); \n#include <colorspace_fragment>\n }',
  }))
  dome.frustumCulled = false
  dome.renderOrder = -10
  scene.add(dome)
  const hemi = scene.children.find((o) => o instanceof THREE.HemisphereLight) as THREE.HemisphereLight
  if (night) { sun.color.set('#a9cdf5'); sun.position.set(5, 6, 4); hemi.color.set('#1b3a5e'); hemi.groundColor.set('#34688f') }
  const power = night ? 1.5 : 3, fill = night ? 0.75 : 1.5

  // 旅人：站在雲附近的陸地上，面向雲
  const walker = { up: new THREE.Vector3(0, 1, 0), forward: new THREE.Vector3(0, 0, 1), speed: 0 }
  const away = Number(q.get('away') ?? 0.6)
  {
    const c = cloudAt(target).normalize(), f = stand(c)
    let best = Infinity
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2
      const d = new THREE.Vector3(Math.cos(a) * Math.sin(away), Math.cos(away), Math.sin(a) * Math.sin(away)).applyQuaternion(f)
      const g = ground.radius(d), between = d.clone().lerp(c, 0.5).normalize()
      // 中間不要有山擋住
      const cost = g < SEA + 0.02 ? 9 : Math.abs(g - 3.06) + Math.max(0, ground.radius(between) - 3.06) * 2 + Math.max(0, ground.radius(c) - 3.1)
      if (cost < best) { best = cost; walker.up.copy(d) }
    }
    walker.forward.copy(c).addScaledVector(walker.up, -c.dot(walker.up)).normalize()
    walker.forward.applyAxisAngle(walker.up, Number(q.get('turn') ?? 0.15))
  }
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.08, 3, 7), new THREE.MeshStandardMaterial({ color: '#f0745f', flatShading: true }))
  body.castShadow = true
  body.position.copy(walker.up).multiplyScalar(ground.radius(walker.up) + 0.07)
  body.quaternion.copy(stand(walker.up))
  body.visible = !space
  planet.add(body)

  const cam = sun.shadow.camera
  cam.left = cam.bottom = -4.5
  cam.right = cam.top = 4.5
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.03
  if (space) {
    const s = Number(q.get('zoom') ?? 1)
    const o = orbitFrame(0, 0, camera.aspect)
    planet.scale.setScalar(o.scale)
    camera.position.set(0, 0, 16 / s)
    if (q.get('face') !== 'home') {
      // 把那朵雲轉到左上，看得到整條雨
      const c = cloudAt(target).normalize()
      const to = new THREE.Vector3(...(q.get('face') === 'front' ? [0.1, 0.25, 0.96] : [-0.55, 0.68, 0.5]) as [number, number, number]).normalize()
      const east = new THREE.Vector3(1, 0, 0).addScaledVector(to, -to.x).normalize()
      planet.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(east, to, east.clone().cross(to))).multiply(stand(c).invert())
      const p = c.applyQuaternion(planet.quaternion).multiplyScalar(3.75 * o.scale * (1 - 1 / s))
      camera.position.x = controls.target.x = p.x
      camera.position.y = controls.target.y = p.y
    } else planet.quaternion.copy(o.q)
  } else {
    const g = ground.radius(walker.up)
    const pose = newPose()
    behind(pose, walker.up, walker.forward, g, shots.walk, Number(q.get('pitch') ?? 0.3), camera.aspect, ground)
    camera.fov = pose.fov
    camera.updateProjectionMatrix()
    camera.up.copy(walker.up)
    camera.position.copy(pose.pos)
    controls.target.copy(pose.pos).add(new THREE.Vector3(0, 0, -1).applyQuaternion(pose.q))
    cam.near = 0.1
    cam.far = 30
  }
  cam.updateProjectionMatrix()
  controls.update()

  const frame: Frame = { dt: 0, time: 0, still, night, mode: space ? 'orbit' : 'walk', walker, talking: null }
  const run = (dt: number) => {
    frame.dt = dt
    frame.time += dt
    live.uTime.value = frame.time
    live.uNight.value = night
    live.uCore.value.copy(planet.position).applyMatrix4(camera.matrixWorldInverse)
    live.uAir.value.copy(uLow.value)
    weather.update(frame)
    const { cloud, flash } = weather.state
    uTop.value.copy(top).lerp(grey, cloud * 0.75).lerp(bright, flash * 0.3)
    uLow.value.copy(low).lerp(grey, cloud * 0.55).lerp(bright, flash * 0.3)
    sun.intensity = power * (1 - cloud * 0.6)
    hemi.intensity = fill * (1 - cloud * 0.15) + flash * 0.6
  }

  // 點擊測試
  const ray = new THREE.Raycaster(), at = new THREE.Vector2()
  let hits = 0
  renderer.domElement.addEventListener('click', (e) => {
    ray.setFromCamera(at.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera)
    const open = weather.spots.filter((s) => s.enabled?.() !== false)
    const hit = ray.intersectObjects(open.flatMap((s) => s.pick))[0]
    const spot = open.find((s) => s.pick.includes(hit?.object))
    if (spot?.action.type === 'play') { hits++; spot.action.run() }
  })

  const step = q.has('step')
  const lab = {
    weather, renderer, thunder: [] as number[], peaks: [] as number[],
    get hits() { return hits },
    /** 推進到下一道雷之後 after 秒 */
    bolt(after: number) {
      const n = this.thunder.length
      while (this.thunder.length === n && this.now < 60) this.seek(this.now + 1 / 60)
      return [this.now, this.seek(this.now + after).flash]
    },
    now: 0,
    seek(t: number) {
      while (this.now < t - 1e-6) { run(1 / 60); this.now += 1 / 60 }
      return { ...weather.state }
    },
    screen(i: number) {
      const p = cloudAt(i).applyMatrix4(planet.matrixWorld).project(camera)
      return [Math.round(((p.x + 1) / 2) * innerWidth), Math.round(((1 - p.y) / 2) * innerHeight), p.z]
    },
  }
  weather.thunder((d) => lab.thunder.push(Math.round(d * 100) / 100))
  Object.assign(window, { lab, weather })
  if (step) { run(1 / 60); if (q.has('poke')) weather.poke(target) }
  else if (q.has('poke')) setTimeout(() => weather.poke(target), 1200)
  return (dt) => { if (!step) run(dt) }
}
export default part
