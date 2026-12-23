// 天空試驗場：/lab.html?part=sky&hour=17.1&view=space
// 參數：hour 0–24（不給就是現在）、view space|ground、date 2026-06-21、cloud、flash、az 地面視角的方位、
//       t 固定時間、speed 每秒前進幾小時、x y s 星球的位置與大小、text=0 隱藏標題
import * as THREE from 'three'
import { createDaylight, taipeiAt } from '../daylight'
import { createSky } from '../sky'
import { at, createLand, createOcean, live, R, stand, surface } from '../terrain'
import type { LabPart } from './index'

const part: LabPart = ({ scene, camera, controls, host, sun }) => {
  const q = new URLSearchParams(location.search)
  const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d)
  const ground = q.get('view') === 'ground'
  controls.enabled = false
  scene.background = null

  const planet = new THREE.Group()
  planet.add(createLand(), createOcean())
  scene.add(planet)
  const sky = createSky()
  scene.add(sky.group)
  const hemi = scene.children.find((o) => o instanceof THREE.HemisphereLight) as THREE.HemisphereLight
  scene.add(sun.target)

  const clock = createDaylight()
  const base = q.has('date') ? Date.parse(`${q.get('date')}T04:00:00Z`) : Date.now()
  let hour = num('hour', NaN)
  const speed = num('speed', 0)

  const up = new THREE.Vector3(0, 1, 0), east = new THREE.Vector3(1, 0, 0), look = new THREE.Vector3(), v = new THREE.Vector3()
  const spot = at(num('lat', 13), num('lon', 258))
  const disc = { x: 0, y: -4, r: 3 }
  camera.fov = ground ? 50 : 30
  camera.near = 0.02
  const scale = num('s', 0.94)
  if (ground) planet.quaternion.copy(stand(spot).invert())
  else {
    planet.position.set(num('x', 2.35), num('y', -0.75), 0)
    planet.scale.setScalar(scale)
    // 和首頁一樣，燈塔的位置朝前上方
    const face = new THREE.Vector3(0.1, 0.86, 0.5).normalize(), x = new THREE.Vector3(1, 0, 0).addScaledVector(face, -face.x).normalize()
    planet.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, face, v.crossVectors(x, face))).multiply(stand(at(24, 0)).invert())
  }
  camera.updateProjectionMatrix()
  const reach = ground ? 4 : R * 1.5 * scale
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 40 })
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.03

  const text = document.createElement('div')
  text.style.cssText = 'position:fixed;inset:0;padding:26px 5vw;font:650 18px/1.5 "Chiron GoRound TC Variable","Noto Sans TC",sans-serif;transition:color .8s'
  text.innerHTML = ground ? '<b></b>' : '<b></b><h1 style="font-size:6.6vw;font-weight:560;line-height:1.28;margin:15vh 0 3vh">你好，<br>我是 Annie。</h1><p style="font-size:1.7vw;margin:0">把不穩定的 AI，做成可以放心交付的<br>系統。</p>'
  if (q.get('text') !== '0') host.append(text)
  const tag = text.querySelector('b')!
  // 截圖用：不必重新載入就能換時間
  Object.assign(window, { setHour: (h: number) => { hour = h } })

  return (dt, now) => {
    if (speed) hour = ((hour || 0) + dt * speed) % 24
    const day = clock.read(Number.isNaN(hour) ? undefined : taipeiAt(hour, base))
    const time = num('t', now)
    let horizon = -2
    if (ground) {
      // 預設面向正在天上的那一個，稍微偏開，讓它落在三分之一的位置
      const body = day.sunDir.altitude > -9 ? day.sunDir : day.moonDir
      const az = (num('az', body.azimuth - 14) * Math.PI) / 180
      const eye = surface(spot) + 0.2
      look.set(Math.sin(az), 0, -Math.cos(az))
      camera.position.set(0, eye, 0).addScaledVector(look, -0.5)
      const h = camera.position.length(), dip = Math.acos(R / h)
      up.copy(camera.position).normalize()
      east.set(1, 0, 0).addScaledVector(up, -up.x).normalize()
      camera.up.copy(up)
      camera.lookAt(v.copy(camera.position).add(look).addScaledVector(up, -0.03))
      camera.updateMatrixWorld()
      v.copy(look).addScaledVector(up, -look.dot(up)).normalize().multiplyScalar(Math.cos(dip)).addScaledVector(up, -Math.sin(dip))
      horizon = v.add(camera.position).project(camera).y
    } else {
      camera.position.set(0, 0, 16)
      camera.lookAt(0, 0, 0)
      const half = Math.tan((15 * Math.PI) / 180) * 16
      disc.x = planet.position.x / (half * camera.aspect)
      disc.y = planet.position.y / half
      disc.r = (R * 1.04 * scale) / half
    }
    sky.update({ camera, day, up, east, horizon, planet: disc, cloud: num('cloud', 0), flash: num('flash', 0), time, still: q.has('still') })

    sun.color.copy(day.sun)
    sun.intensity = day.power * (1 - num('cloud', 0) * 0.65)
    sky.sunVector(sun.position).multiplyScalar(16).add(planet.position)
    sun.target.position.copy(planet.position)
    hemi.color.copy(day.top).lerp(day.low, 0.35)
    hemi.groundColor.copy(day.ground)
    hemi.intensity = day.fill
    live.uTime.value = time
    live.uNight.value = day.night
    live.uAir.value.copy(day.low)
    live.uCore.value.copy(planet.position).applyMatrix4(camera.matrixWorldInverse)

    text.style.color = day.dark ? '#fff6ec' : '#17405a'
    const m = Math.floor(day.minutes)
    tag.textContent = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} ${day.label}`
  }
}
export default part
