import * as THREE from 'three'
import { gsap } from 'gsap'
import { projects } from '../data'
import { residents as people } from '../data/residents'
import { createBirds } from './birds'
import { createGround } from './ground'
import { createLandmarks } from './landmarks'
import { createNav, type Leg } from './nav'
import { orbitFrame, type Tick } from './orbit'
import { createBalloon, createHouse, createRoom, createSailing, createTraveller, type Room } from './parts'
import { createResidents } from './residents'
import { createSea, pierSite } from './sea'
import { getSettings, onSettings, type KeyName } from './settings'
import { createReactions } from './reactions'
import { createSky } from './sky'
import { createSound } from './sound'
import { taipeiWeather } from './taipei'
import { createWeather, type WeatherKind } from './weather'
import { createQuality } from './quality'
import { behind, blend, newPose, shots, type Shot } from './rig'
import { createDaylight, taipeiNow } from './daylight'
import { createTrees } from './scenery'
import { createLand, createOcean, preparePlots, live, R, SEA, sites, surface } from './terrain'
import type { Frame, HouseId, Mode, RoomId, Spot } from './types'
import { createWalk, flatten, type Input } from './walk'

/** 介面需要知道的狀態，有變才會通知 React */
export type WorldState = {
  mode: Mode
  /** 四個地標，或 house: 加上專案代號 */
  room: RoomId | HouseId | null
  prompt: { id: string; label: string } | null
  veil: string | null
  talking: string | null
  exhibit: string | null
  contact: boolean
  moved: boolean
  dark: boolean
  /** 台北時間（午夜起算的分鐘）與時段 */
  minutes: number
  label: string
  /** 自動前往目的地的途中 */
  going: boolean
  /** 訪客撥過時間或自己選了天氣 */
  shifted: boolean
  /** 著色器編譯完成，可以看了 */
  ready: boolean
  petting: boolean
}
export type World = ReturnType<typeof createWorld>

const VEIL = 0.72
const doorNames: Record<RoomId, string> = { home: '進燈塔', about: '進風車', project: '進天文台', blog: '進小屋' }
const arrows: Record<string, KeyName> = { ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', ShiftRight: 'run' }
const axis: Partial<Record<KeyName, [number, number]>> = { forward: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] }
const nameOf = (code: string) => arrows[code] ?? (Object.entries(getSettings().keys).find(([, c]) => c === code)?.[0] as KeyName | undefined)

export function createWorld(
  canvas: HTMLCanvasElement,
  { pins, still, onChange, onKeyName, onProject }: {
    pins: () => (HTMLElement | null)[]
    still: boolean
    onChange: (s: WorldState) => void
    /** 地圖、選單這類由介面處理的按鍵 */
    onKeyName: (k: KeyName) => void
    onProject: (slug: string) => void
  },
) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  // 正式版不檢查著色器錯誤：檢查會強迫等編譯完成，畫面就會卡住
  renderer.debug.checkShaderErrors = import.meta.env.DEV
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80)

  // ── 天空：台北現在的時間 ──
  const clock = createDaylight()
  const sky = createSky()
  scene.add(sky.group)

  // ── 星球 ──
  const planet = new THREE.Group()
  preparePlots(projects.length)
  const land = createLand()
  const ocean = createOcean()
  for (const m of [land.material, ocean.material].flat()) m.defines = { ...m.defines, SOLID: '' }
  planet.add(land, ocean)
  const ground = createGround(land)
  // 碼頭是和船長聊天、上船的地方，四周留空，鏡頭才不會被樹擋住
  const woods = createTrees(planet, [{ dir: pierSite(ground).dir, radius: 0.26 }])
  const landmarks = createLandmarks(planet, projects)
  scene.add(planet)
  const birds = createBirds()
  scene.add(birds.mesh)

  const solids = [...landmarks.solids, ...woods.spots]
  const sea = createSea(ground, land)
  const weather = createWeather(ground)
  weather.avoid(weather.faces())
  // 天氣每 25 分鐘跟台北同步一次；訪客自己選了天氣就不再蓋掉
  let chosen = false
  const forecast = () => taipeiWeather().then((k) => { if (!chosen) weather.set(k) })
  void forecast()
  const daily = window.setInterval(() => { if (!document.hidden && !chosen) void forecast() }, 25 * 60_000)
  const sound = createSound()
  const reactions = createReactions(landmarks, woods, (n) => sound.play(n))
  planet.add(reactions.root)
  weather.thunder((d) => { if (d < 4.5) sound.play('thunder') })
  /** 建築的牆：鏡頭不能鑽進去。樹幹和石頭太小，不算 */
  const walls = landmarks.solids.filter((b) => b.radius > 0.03)
  const residents = createResidents(ground, solids)
  /** 居民和貓會走動，所以每一格更新位置；radius 是身體的寬度（弧度） */
  const crowd = [...people.map((p) => p.id), 'cat'].map((id) => ({ id, dir: new THREE.Vector3(0, -1, 0), radius: id === 'cat' ? 0.006 : 0.017 }))
  const traveller = createTraveller()
  // 人物不參與「擋住鏡頭就透開」，不然帽子和臉上會出現網點
  for (const root of [residents.root, traveller.root])
    root.traverse((o) => { for (const m of [(o as THREE.Mesh).material ?? []].flat()) m.defines = { ...m.defines, SOLID: '' } })
  traveller.root.visible = false
  const balloon = createBalloon()
  balloon.root.visible = false
  planet.add(sea.root, weather.root, residents.root, traveller.root, balloon.root)
  const sailing = createSailing(landmarks.boat, sea)
  const walk = createWalk(ground, SEA, [...solids, ...crowd], [sea.deck], landmarks.pads)
  const w = walk.walker

  const sun = new THREE.DirectionalLight('#fff', 3)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.03
  const hemi = new THREE.HemisphereLight('#fff', '#fff', 1.4)
  scene.add(sun, sun.target, hemi)

  /** 點地面要走過去時，在地上留一圈記號 */
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.03, 0.04, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#fffaf4', transparent: true, opacity: 0, depthWrite: false }),
  )
  planet.add(ring)

  // ── 狀態 ──
  const s: WorldState = { mode: 'orbit', room: null, prompt: null, veil: null, talking: null, exhibit: null, contact: false, moved: false, dark: false, minutes: 0, label: '', going: false, shifted: false, ready: false, petting: false }
  let told = ''
  const tell = () => {
    const now = JSON.stringify(s)
    if (now === told) return
    told = now
    onChange({ ...s })
  }
  const set = (patch: Partial<WorldState>) => { Object.assign(s, patch); tell() }

  const orbit = { stage: 0, zoom: 0, intro: still ? 1 : 0 }
  const flight = { k: 0, high: 0 }
  let goalStage = 0, active = 0, time = 0, pitch = 0.42, tight = 1
  const pointer = new THREE.Vector2(), lean = new THREE.Vector2()
  const held = new Set<KeyName>()
  const stick: Input = { x: 0, y: 0 }, input: Input = { x: 0, y: 0 }
  const v = new THREE.Vector3(), u = new THREE.Vector3(), east = new THREE.Vector3(), focus = new THREE.Vector3()
  const euler = new THREE.Euler(), extra = new THREE.Quaternion(), mtx = new THREE.Matrix4(), inv = new THREE.Matrix4()
  const orbitPose = newPose(), want = newPose(), cam = newPose()
  const skyUp = new THREE.Vector3(), skyEast = new THREE.Vector3(), disc = { x: 0, y: -4, r: 3 }
  let labelWidth: number[] = []
  const placed: { x: number; y: number; wide: number }[] = []
  const ear = { mode: 'orbit' as Mode, room: null as RoomId | null, night: 0, rain: 0, seaNear: 0, height: 1 }
  let paces = 0, running = false, backing = 0
  const orbitQ = new THREE.Quaternion(), orbitP = new THREE.Vector3()
  const f: Frame = { dt: 0, time: 0, still, night: 0, mode: 'orbit', walker: w, talking: null }
  const grounded = () => s.mode !== 'orbit'

  // ── 門 ──
  const doorSpots: Spot[] = (Object.keys(landmarks.doors) as RoomId[]).map((room) => {
    const leaf = landmarks.doors[room], p = landmarks.entries[room].out
    return { id: `door-${room}`, label: doorNames[room], position: (o) => o.copy(p), reach: 0.3, pick: [leaf], action: { type: 'enter', room } }
  })
  /** 站在水邊時，隨時可以叫船 */
  const shore: Spot = {
    id: 'ferry', label: '坐船出海', reach: 0.3, pick: [], action: { type: 'board' },
    position: (o) => o.copy(w.up).multiplyScalar(walk.radius).addScaledVector(w.forward, 0.27),
    enabled: () => { v.copy(w.up).addScaledVector(w.forward, 0.05).normalize(); return ground.radius(v) < SEA - 0.01 && !walk.open(v) },
  }
  /** 第一個專案是天文台，可以走進去；其他專案的房子，推門就打開專案頁 */
  const houses: Spot[] = landmarks.plots.slice(1).flatMap((p) => {
    if (!p.slug || !p.door || !p.entry) return []
    const { slug, door, entry } = p
    return [{
      id: `house-${slug}`, label: `進「${projects.find((x) => x.slug === slug)?.title ?? '專案'}」`, position: (o: THREE.Vector3) => o.copy(entry.out),
      reach: 0.32, pick: [door], action: { type: 'enter' as const, room: `house:${slug}` as const },
    }]
  })
  const spots: Spot[] = [shore, ...houses, ...sailing.spots, ...residents.spots, ...doorSpots, ...sea.spots, ...weather.spots, ...reactions.spots]

  // ── 降落與離開 ──
  /** 燈塔前面的空地，找一個不在水裡的位置 */
  const landing = (() => {
    const c = sites.home.dir
    const e = new THREE.Vector3(0, 1, 0).cross(c).normalize(), n = new THREE.Vector3().crossVectors(c, e)
    for (let a = 0.21; a > 0.12; a -= 0.01)
      for (const side of [0, 0.35, -0.35, 0.7, -0.7]) {
        const d = c.clone().addScaledVector(n, -a * Math.cos(side)).addScaledVector(e, a * Math.sin(side)).normalize()
        if (walk.open(d) && ground.radius(d) > SEA + 0.03) return d
      }
    return c.clone().addScaledVector(n, -0.13).normalize()
  })()

  const putAt = (dir: THREE.Vector3, face: THREE.Vector3) => {
    walk.place(dir, v.subVectors(face, dir))
    traveller.root.visible = true
  }
  const land_ = (quick = false) => {
    if (s.mode !== 'orbit') return
    putAt(landing, sites.home.dir)
    gsap.killTweensOf(flight)
    set({ mode: 'landing', prompt: null })
    tight = 1
    if (still || quick) {
      flight.k = 1
      flight.high = 0
      set({ mode: 'walk' })
      return
    }
    flight.high = 1.5
    balloon.root.visible = true
    sound.play('takeoff')
    gsap.to(flight, { k: 1, duration: 3.6, ease: 'power2.inOut' })
    gsap.to(flight, {
      high: 0, duration: 3.9, ease: 'sine.inOut',
      onComplete: () => { balloon.root.visible = false; traveller.hop(); sound.play('land'); set({ mode: 'walk' }) },
    })
  }
  /** 從船上起飛時，高度要從海面算，不是海底 */
  let fromSea = false
  /** 放下手邊的事：路線、走到一半的腳步、摸貓、爬樓梯。換場之前都要先做 */
  const settle = () => {
    cancel()
    walk.stop()
    walk.ghost = false
    endPet()
    petGoing = false
    gazing = playing = 0
    hop.t = 1
    gsap.killTweensOf(climb)
    climb.busy = false
  }
  const leave = () => {
    if (s.mode === 'orbit' || s.mode === 'landing' || s.mode === 'leaving') return
    if (busy) return
    if (s.mode === 'inside') return through('', () => { exitRoom(); lift() })
    if (s.mode === 'tower') return through('', () => { exitTower(); lift() })
    lift()
  }
  const lift = () => {
    settle()
    fromSea = s.mode === 'sail'
    if (fromSea) sailing.leave()
    set({ mode: 'leaving', prompt: null, talking: null, exhibit: null, contact: false })
    const done = () => { flight.k = 0; traveller.root.visible = balloon.root.visible = false; flight.high = 0; set({ mode: 'orbit' }) }
    gsap.killTweensOf(flight)
    if (still) return done()
    balloon.root.visible = true
    sound.play('takeoff')
    gsap.to(flight, { high: 1.6, duration: 2, ease: 'power2.in' })
    gsap.to(flight, { k: 0, duration: 3, ease: 'power2.inOut', onComplete: done })
  }

  // ── 轉場與室內 ──
  let busy = false
  const timers = new Set<number>()
  const later = (ms: number, then: () => void) => { const t = window.setTimeout(() => { timers.delete(t); then() }, ms); timers.add(t) }
  const through = (label: string, swap: () => void, prepare?: () => Promise<unknown>) => {
    if (busy) return
    busy = true
    set({ veil: label, prompt: null })
    // 用真實時間計時，畫面跑得慢的電腦也不會卡在轉場
    later(still ? 50 : VEIL * 1000, () => {
      const go = () => {
        swap()
        later(still ? 50 : 180, () => { busy = false; set({ veil: null }) })
      }
      const wait = prepare?.()
      if (!wait) return go()
      let gone = false
      const once = () => { if (!gone) { gone = true; go() } }
      wait.then(once, once)
      later(6000, once)
    })
  }
  const built = new Map<string, Room>()
  const plotOf = (id: RoomId | HouseId) => landmarks.plots.find((p) => `house:${p.slug}` === id)
  /** 門、門口與名字：地標和專案的房子用同一套流程進出 */
  const doorOf = (id: RoomId | HouseId) => {
    const p = plotOf(id)
    if (p) return { leaf: p.door!, entry: p.entry!, centre: p.dir, name: projects.find((x) => x.slug === p.slug)?.title ?? '' }
    const k = id as RoomId
    return { leaf: landmarks.doors[k], entry: landmarks.entries[k], centre: sites[k].dir, name: doorNames[k] }
  }
  // ── 擋住視線的房子整棟淡出 ──
  const homes = [...(Object.keys(sites) as (keyof typeof sites)[]).filter((k) => landmarks.groups[k] && !landmarks.plots.some((p) => p.group === landmarks.groups[k])).map((k) => ({ group: landmarks.groups[k]!, dir: sites[k].dir })), ...landmarks.plots].map((p) => {
    const g = p.group, core = g.position.length(), v = new THREE.Vector3(), base = core + 0.115 * g.scale.x
    let wide = 0, top = core
    const bare: THREE.Object3D[] = []
    g.updateWorldMatrix(true, true)
    g.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.geometry) return
      // 光暈這類自己畫的材質不會跟著淡出，直接關掉
      if ([m.material].flat().some((x) => (x as THREE.ShaderMaterial).isShaderMaterial || (x as THREE.MeshBasicMaterial).isMeshBasicMaterial || (x as THREE.SpriteMaterial).isSpriteMaterial)) return void bare.push(o)
      const a = m.geometry.attributes.position
      for (let i = 0; i < a.count; i += 2) {
        v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld)
        const high = v.length()
        if (high < base) continue
        wide = Math.max(wide, v.angleTo(p.dir))
        top = Math.max(top, high)
      }
    })
    return { dir: p.dir, core, top, wide: wide + 0.004, bare, solids: walls.filter((b) => b.dir.angleTo(p.dir) < wide + 0.02), k: 0, near: 9, wait: 0, hit: false }
  })
  const seen = new THREE.Vector3(), ordered = [...homes]
  /** 鏡頭在屋子裡，或鏡頭到人之間隔著屋子 */
  const covers = (h: (typeof homes)[number], from: THREE.Vector3, slack: number) => {
    if (from.length() < h.top + 0.05 && from.angleTo(h.dir) < h.wide + 0.012 + slack) return true
    const who = traveller.root.position
    for (let i = 1; i < 16; i++) {
      seen.lerpVectors(from, who, i / 16).addScaledVector(w.up, 0.06)
      const high = seen.length()
      if (high > h.top) continue
      for (const b of h.solids) if (seen.angleTo(b.dir) < b.radius + (i < 14 ? 0.016 : -0.004) + slack) return true
    }
    return false
  }
  let look4 = 0
  const clearView = (dt: number, on: boolean) => {
    look4++
    for (const h of homes) {
      h.near = h.dir.angleTo(w.up)
      // 每四格檢查一次就夠了
      if (!on) h.hit = false
      else if (look4 % 4 === 0) h.hit = h.near < 0.7 && (covers(h, cam.pos, h.k ? 0.01 : 0) || covers(h, want.pos, h.k ? 0.01 : 0))
      const hit = h.hit
      h.wait = hit ? 0.25 : h.wait - dt
      h.k = !on || still ? +(hit || (on && h.wait > 0)) : Math.min(1, Math.max(0, h.k + (h.wait > 0 ? dt / 0.22 : -dt / 0.3)))
      for (const o of h.bare) o.layers.set(h.k > 0.4 ? 31 : 0)
    }
    ordered.sort((a, b) => b.k - a.k || a.near - b.near)
    for (const i of [0, 1]) {
      const h = ordered[i]
      if (h.k > 0) { seen.copy(h.dir).transformDirection(camera.matrixWorldInverse); live.uGone.value[i].set(seen.x, seen.y, seen.z, Math.cos(h.wide)) }
      // 她腳底以上的都淡出，腳踩的台階和地基留著
      const low = Math.max(h.core, walk.radius) + 0.006
      if (i) { live.uGoneK.value.z = h.k; live.uGoneK.value.w = low } else { live.uGoneK.value.x = h.k; live.uGoneK.value.y = low }
    }
  }
  /** 對話面板佔畫面多高、畫面往上移了多少（都是比例） */
  let panel = 0, panelAt = 0, raised = 0
  let room: Room | null = null
  /** 室內是平的，用 x、z 和朝向就夠了 */
  const at = { x: 0, z: 0, turn: 0, speed: 0, real: 0 }
  let aim: { x: number; z: number; near: number; then?: () => void } | null = null
  const roomOf = (id: RoomId | HouseId) => {
    const p = plotOf(id)
    const r = built.get(id) ?? ((p?.kind ? createHouse(projects.find((x) => x.slug === p.slug)!, p.kind, p.tone) : createRoom(id as RoomId)) as Room)
    built.set(id, r)
    return r
  }
  const readyRoom = (id: RoomId | HouseId) => {
    const r = roomOf(id)
    r.frameFor(innerWidth / innerHeight)
    return renderer.compileAsync(r.scene, r.view)
  }
  const enterRoom = (id: RoomId | HouseId) => {
    room = roomOf(id)
    Object.assign(at, { x: room.entry.x, z: room.entry.z, turn: room.entry.heading, speed: 0 })
    aim = null
    gsap.killTweensOf(climb)
    climb.t = 0
    climb.busy = false
    room.setLevel?.(0)
    room.scene.add(traveller.root)
    room.frameFor(innerWidth / innerHeight)
    set({ mode: 'inside', room: id, prompt: null })
  }
  const exitRoom = () => {
    const id = s.room
    room = null
    planet.add(traveller.root)
    if (id) {
      const { entry, centre } = doorOf(id)
      const out = entry.out.clone().normalize()
      // 站到台階外面一點，鏡頭才有空間
      out.addScaledVector(u.subVectors(out, centre).normalize(), 0.05).normalize()
      traveller.pet?.(false)
      s.petting = false
      walk.place(out, u.subVectors(out, centre))
      // 人背對著門，鏡頭跟在正後方就會在屋子裡：轉到斜後方，選一個看出去沒有牆的角度
      for (const side of [0.95, -0.95, 1.35, -1.35, 1.8, -1.8]) {
        u.copy(w.forward).applyAxisAngle(w.up, side)
        const free = [0.3, 0.6, 1].every((k) => {
          v.copy(w.up).multiplyScalar(walk.radius).addScaledVector(u, -shots.walk.dist * 1.05 * k).normalize()
          return walls.every((b) => v.angleTo(b.dir) > b.radius + 0.035)
        })
        if (free) { walk.look.copy(u); break }
      }
      behind(cam, w.up, walk.look, walk.radius, shots.walk, pitch, camera.aspect, ground, null)
      tight = 1
    }
    set({ room: null, exhibit: null, mode: 'walk' })
  }
  // ── 燈塔頂樓的陽台 ──
  const tower = { a: Math.PI, yaw: 0, tip: 0 }
  const climb = { t: 0, busy: false }
  const balcony = (a: number, out: THREE.Vector3) => out.set(Math.sin(a) * 0.106, 0.876, Math.cos(a) * 0.106).applyMatrix4(landmarks.groups.home.matrix)
  const toTower = () => {
    room = null
    planet.add(traveller.root)
    traveller.root.visible = false
    // 一開門就面向海灣
    v.copy(sites.contact.dir).applyMatrix4(mtx.copy(landmarks.groups.home.matrix).invert())
    Object.assign(tower, { a: Math.atan2(v.x, v.z), yaw: 0, tip: 0 })
    walk.place(sites.home.dir, u.set(0, -1, 0))
    set({ mode: 'tower', room: null, prompt: { id: 'tower-in', label: '回到塔裡' } })
  }
  const fromTower = () => {
    traveller.root.visible = true
    enterRoom('home')
    climb.t = 1
    room!.setLevel?.(1)
  }
  const exitTower = () => {
    traveller.root.visible = true
    walk.place(landing, u.subVectors(sites.home.dir, landing))
    set({ mode: 'walk' })
  }
  const goStairs = (up: boolean) => {
    if (!room?.stairs || climb.busy) return
    climb.busy = true
    set({ prompt: null })
    gsap.to(climb, {
      t: up ? 1 : 0, duration: still ? 0.01 : room.stairs.seconds, ease: 'sine.inOut',
      onComplete: () => { climb.busy = false; if (!up && room) { room.stairs!.path(0, v); at.x = v.x; at.z = v.z } },
    })
  }

  const roam = (r: Room, dt: number) => {
    let mx = input.x, mz = -input.y
    let go = Math.hypot(mx, mz)
    if (go > 0.12) aim = null
    else if (aim) {
      mx = aim.x - at.x
      mz = aim.z - at.z
      const left = Math.hypot(mx, mz)
      if (left < aim.near) { const then = aim.then; aim = null; then?.(); go = 0 }
      else { mx /= left; mz /= left; go = Math.min(1, 0.4 + left * 5) }
    } else go = 0
    at.speed += ((go > 0.12 ? go : 0) * (running ? 0.6 : 0.36) - at.speed) * (1 - Math.exp(-dt * 9))
    if (go > 0.12) {
      const to = Math.atan2(mx, mz)
      at.turn += Math.atan2(Math.sin(to - at.turn), Math.cos(to - at.turn)) * (1 - Math.exp(-dt * 11))
    }
    if (at.speed < 0.004) { at.speed = at.real = 0; return }
    const bx = at.x, bz = at.z
    at.x += Math.sin(at.turn) * at.speed * dt
    at.z += Math.cos(at.turn) * at.speed * dt
    for (const b of r.blockers) {
      const dx = at.x - b.x, dz = at.z - b.z, d = Math.hypot(dx, dz) || 1e-4, min = b.r + 0.03
      if (d < min) { at.x = b.x + (dx / d) * min; at.z = b.z + (dz / d) * min }
    }
    at.x = Math.min(r.bounds.maxX, Math.max(r.bounds.minX, at.x))
    at.z = Math.min(r.bounds.maxZ, Math.max(r.bounds.minZ, at.z))
    // 依房間真正的牆形擋住
    r.keepIn?.(at)
    const covered = Math.hypot(at.x - bx, at.z - bz) / Math.max(dt, 1e-3)
    at.real += (Math.min(covered, at.speed) - at.real) * (1 - Math.exp(-dt * 14))
    // 被家具卡住就停下來，直接做原本要做的事
    if (aim && Math.hypot(at.x - bx, at.z - bz) < at.speed * dt * 0.12) { const then = aim.then; aim = null; then?.() }
  }

  // ── 互動 ──
  const endTalk = () => {
    if (!s.talking) return
    residents.met(s.talking)
    set({ talking: null })
    tight = 0
  }
  let gaze: Spot | null = null, gazing = 0
  const gazeAt = new THREE.Vector3()
  /** 正在看海裡的動物：這幾秒內重按或重點，都是再看一次，不會突然變成上船 */
  let playing = 0
  const tapped = { x: -999, y: -999 }
  /** 提示剛換掉時，手指可能還是要按前一個 */
  let shown: Spot | null = null, former: Spot | null = null, swapped = 0
  /** 上下船時跳過去，不要直接換位置 */
  const hop = { pos: new THREE.Vector3(), q: new THREE.Quaternion(), t: 1 }, hopQ = new THREE.Quaternion()
  const hopOver = () => { if (still) return; hop.pos.copy(traveller.root.position); hop.q.copy(traveller.root.quaternion); hop.t = 0 }
  let petLeft = 0, petGoing = false
  const startPet = () => {
    const pet = residents.petting
    if (!pet || s.petting) return
    cancel()
    walk.stop()
    petGoing = true
    later(3000, () => { if (!s.petting) petGoing = false })
    const stand = pet.start(w).clone()
    let began = false
    const begin = () => {
      if (began || !petGoing) return
      began = true
      walk.ghost = false
      walk.stop()
      pet.position(focus)
      flatten(w.forward.subVectors(focus, u.copy(w.up).multiplyScalar(walk.radius)), w.up)
      traveller.pet?.(true)
      sound.play('meow')
      gsap.delayedCall(0.7, () => sound.play('purr'))
      petLeft = 4.6
      tight = 0
      set({ petting: true, prompt: null })
    }
    // 只差幾步路，途中的石頭、台階都不擋；萬一還是沒走到，就直接站到貓旁邊
    walk.ghost = true
    walk.goTo(stand, 0.003, begin)
    later(1400, () => {
      if (began || !petGoing || s.mode !== 'walk') { if (!began) walk.ghost = false; return }
      const turn = walk.look.clone()
      walk.place(stand, u.subVectors(pet.position(focus).clone().normalize(), stand))
      walk.look.copy(turn)
      flatten(walk.look, w.up)
      begin()
    })
  }
  /** 小屋裡的貓：在室內用平面座標，站到旁邊蹲下來摸 */
  const petInside = (cat: Spot) => {
    if (s.petting) return
    cat.position(v)
    aim = null
    const x = 0.05, z = -0.06, gap = 0.052
    const dx = at.x - x, dz = at.z - z, d = Math.hypot(dx, dz) || 1
    gsap.to(at, { x: x + (dx / d) * gap, z: z + (dz / d) * gap, duration: 0.35, ease: 'power2.out' })
    at.turn = Math.atan2(-dx, -dz)
    at.speed = at.real = 0
    set({ petting: true, prompt: null })
    traveller.pet?.(true)
    sound.play('meow')
    later(700, () => sound.play('purr'))
    later(4200, () => { traveller.pet?.(false); if (s.petting) set({ petting: false }) })
  }
  /** 撥火：站到爐子旁邊蹲下，用火鉗撥，火旺起來時不要被自己擋住 */
  const stokeFire = (fire: Spot) => {
    if (s.petting) return
    fire.position(v)
    aim = null
    const side = at.x > v.x ? 1 : -1, x = v.x + side * 0.1, z = v.z - 0.015
    gsap.to(at, { x, z, duration: 0.35, ease: 'power2.out' })
    at.turn = Math.atan2(v.x - x, -0.13)
    at.speed = at.real = 0
    set({ petting: true, prompt: null })
    traveller.pet?.(true, true)
    later(350, () => sound.play('stoke'))
    later(2300, () => { traveller.pet?.(false); if (s.petting) set({ petting: false }) })
  }
  const endPet = () => {
    if (!s.petting) return
    petGoing = false
    traveller.pet?.(false)
    residents.petting?.stop()
    tight = 0
    set({ petting: false })
  }

  // ── 自動前往：走路、叫船、靠岸，一路接到目的地 ──
  const nav = createNav(land, ground, SEA, solids, walk.open, crowd)
  let legs: Leg[] = [], stop = 0, arrived: (() => void) | null = null
  /** 目的地；stall 是船多久沒有更接近下一個點；tries 避免一直重算 */
  const target = new THREE.Vector3()
  let stall = 0, closest = 9, tries = 0
  /** 船正開往航線上的哪一點 */
  let steering: THREE.Vector3 | null = null
  const cancel = () => { legs = []; arrived = null; if (steering) { steering = null; sailing.sailTo(null) } if (s.going) set({ going: false }) }
  let near_ = 0.012
  /** near 是離目的地多近就算到了（弧度），找人說話時要留一段距離 */
  const travel = (to: THREE.Vector3, then?: () => void, near = 0.012, again = false) => {
    near_ = near
    tries = again ? tries + 1 : 0
    stall = 0
    closest = 9
    const path = nav.route(w.up, to, s.mode === 'sail')
    if (!path) return false
    target.copy(to)
    legs = path
    stop = 1
    arrived = then ?? null
    set({ going: true })
    step()
    return true
  }
  /** 上船：先把人移到岸邊夠深的水面，船才會停在旁邊，而不是把人拉到船那裡 */
  const embark = () => {
    hopOver()
    const d = new THREE.Vector3()
    find: for (let far = 0.03; far < 0.5; far += 0.02)
      for (let k = 0; k < 12; k++) {
        const turn = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.52
        d.copy(w.up).addScaledVector(u.copy(w.forward).applyAxisAngle(w.up, turn), far).normalize()
        if (ground.radius(d) < SEA - 0.045) { flatten(w.forward.subVectors(d, w.up), d); w.up.copy(d); break find }
      }
    sailing.board(w)
    sound.play('splash')
    tight = 0
    stall = 0
    closest = 9
    set({ mode: 'sail', prompt: null })
  }
  /** 走到一半卡住：從現在的位置重新找路，試三次還是不行就停下來 */
  const detour = () => {
    if (!s.going || s.mode !== 'walk') return
    const goal = target.clone(), then = arrived ?? undefined
    if (tries >= 3 || !travel(goal, then, near_, true)) cancel()
  }
  /** 開始目前這一段；做完會自己接下一段 */
  const step = () => {
    const leg = legs[0]
    if (!leg) { const then = arrived; cancel(); then?.(); return }
    if (leg.by === 'boat') {
      if (s.mode !== 'sail') embark()
      // 換成檢查過船身寬度的水路；最靠岸的那點停不了船，就往外退一點
      for (let i = leg.points.length - 1; i > 0; i--) {
        const way = sailing.route(w.up, leg.points[i])
        if (way) { leg.points = way; stop = 1; return }
      }
      // 這個小灣開不出去：能下船就下船，改用走的
      const dock = tries < 4 ? sailing.dockable(w)?.clone() : null
      if (dock) { const goal = target.clone(), then = arrived ?? undefined; ashore(dock); if (!travel(goal, then, near_, true)) cancel() }
      return
    }
    if (s.mode === 'sail') ashore(leg.points[0])
    const p = leg.points[stop]
    if (!p) { legs.shift(); stop = 0; return step() }
    walk.goTo(p, stop === leg.points.length - 1 ? (legs.length === 1 ? near_ : 0.012) : 0.03, () => { stop++; step() }, detour)
  }
  const ashore = (d: THREE.Vector3) => {
    hopOver()
    sailing.leave()
    walk.place(d, u.copy(d).addScaledVector(w.forward, 0.2))
    tight = 0
    set({ mode: 'walk' })
  }
  /** 開船時沿著航線轉舵 */
  const helm = (dt: number) => {
    const leg = legs[0]
    if (!leg || leg.by !== 'boat') return
    const p = leg.points[stop]
    const last = stop >= leg.points.length - 1
    const left = p ? w.up.angleTo(p) : 0
    if (left < closest - 0.004) { closest = left; stall = 0 } else stall += dt
    // 快到岸，或在淺水邊推不動了：能下船就下船，從那裡重新找路；真的過不去就停下來
    if ((last && legs.length > 1 && left < 0.22) || stall > 4) {
      const dock = legs.length > 1 ? sailing.dockable(w)?.clone() : null
      if (dock && tries < 4) {
        const goal = target.clone(), then = arrived ?? undefined
        ashore(dock)
        if (!travel(goal, then, near_, true)) cancel()
        return
      }
      if (stall > 8) return cancel()
    }
    if (!p || left < (last ? 0.055 : 0.07)) {
      if (!last) { stop++; closest = 9; return }
      legs.shift()
      stop = 0
      return step()
    }
    // 轉舵、減速、頂到岸就倒車，都交給船自己的自動駕駛
    if (steering !== p) { steering = p; sailing.sailTo(p) }
    else if (!sailing.course && stall > 0.5) sailing.sailTo(p)
  }

  const run = (spot: Spot, hit?: THREE.Intersection) => {
    const a = spot.action
    if (room && ['read', 'leave', 'project', 'link'].includes(a.type)) room.nudge(spot.id)
    if (a.type === 'read') sound.play('page')
    if (a.type === 'play') {
      a.run(hit)
      if (room?.id === 'blog' && spot.id === 'cat') return petInside(spot)
      if (room?.id === 'blog' && spot.id === 'fire') return stokeFire(spot)
      if (room) sound.play(spot.id === 'lamp' ? 'lamp' : 'pop')
      // 海裡的動物反應要幾秒，鏡頭轉過去才看得到
      if (spot.reach > 0.45 && (s.mode === 'walk' || s.mode === 'sail')) {
        if (gaze !== spot || gazing <= 0) spot.position(gazeAt).normalize()
        gaze = spot
        gazing = spot.id === 'whale' ? 6.5 : 3.5
        playing = gazing
      }
    }
    else if (a.type === 'talk') {
      walk.stop()
      residents.positionOf(a.resident, focus)
      flatten(w.forward.subVectors(focus, u.copy(w.up).multiplyScalar(walk.radius)), w.up)
      tight = 0
      set({ talking: a.resident, prompt: null })
    } else if (a.type === 'read') set({ exhibit: a.exhibit, prompt: null })
    else if (a.type === 'project') onProject(a.slug)
    else if (a.type === 'link') window.open(a.url, '_blank', 'noopener,noreferrer')
    else if (a.type === 'enter') {
      const { leaf, entry, name } = doorOf(a.room)
      sound.play('door')
      gsap.to(leaf.rotation, { y: -1.9, duration: 0.6, ease: 'back.out(1.6)' })
      gsap.to(leaf.rotation, { y: 0, duration: 0.7, delay: 2.2, ease: 'power2.inOut' })
      walk.ghost = true
      walk.goTo(entry.in, 0.004)
      // 開門的瞬間如果改去別的地方，就不進去了
      later(still ? 0 : 350, () => s.mode !== 'walk' ? void (walk.ghost = false) : through(name, () => { walk.ghost = false; walk.stop(); enterRoom(a.room) }, () => readyRoom(a.room)))
    } else if (a.type === 'climb') goStairs(a.up)
    else if (a.type === 'tower') {
      sound.play('door')
      through('走到陽台', toTower)
    } else if (a.type === 'pet') startPet()
    else if (a.type === 'leave') {
      through('出門', exitRoom)
    } else if (a.type === 'board') {
      cancel()
      embark()
    }
    else if (a.type === 'dock') {
      const to = sailing.dockable(w)?.clone()
      if (to) ashore(to)
    }
  }
  const all = () => (room ? room.spots : spots)
  const usable = (p: Spot) => (p.modes ?? [room ? 'inside' : 'walk']).includes(s.mode) && (p.enabled?.() ?? true)
  const here = new THREE.Vector3()
  const nearest = () => {
    let best: Spot | null = null, far = Infinity
    if (room) here.set(at.x, 0, at.z)
    else here.copy(w.up).multiplyScalar(walk.radius)
    for (const p of all()) {
      if (!p.reach || !usable(p)) continue
      if (playing > 0 && !room && p.action.type !== 'play') continue
      p.position(v)
      if (room) v.y = 0
      u.copy(here)
      // 貓常在門口繞，兩個都按得到時以門為主
      const d = v.distanceTo(u) - (s.prompt?.id === p.id ? 0.05 : 0) + (p.action.type === 'pet' ? 0.15 : 0)
      if (d - (p.action.type === 'pet' ? 0.15 : 0) < p.reach && d < far) { best = p; far = d }
    }
    return best
  }
  const act = () => {
    if (s.mode === 'tower' && !s.veil) { sound.play('door'); return through('回到塔裡', fromTower, () => readyRoom('home')) }
    const now = nearest()
    const p = !room && former && former !== now && performance.now() - swapped < 350 && usable(former) ? former : now
    if (p && !s.talking && !s.veil) run(p)
  }

  // ── 指標 ──
  const ray = new THREE.Raycaster(), pierWood = sea.root.getObjectByName('pier')
  const owner = (o: THREE.Object3D | null) => {
    for (; o; o = o.parent) for (const p of all()) if (p.pick.includes(o) && usable(p)) return p
    return null
  }
  const probe = (x: number, y: number) => {
    ray.setFromCamera(pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), room ? room.view : camera)
    const list = all().filter(usable).flatMap((p) => p.pick)
    return ray.intersectObjects(list, true)[0] ?? null
  }
  let drag: { id: number; x: number; y: number; moved: number } | null = null
  const onDown = (e: PointerEvent) => { if (e.button === 0 && !drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 } }
  const onLost = (e: PointerEvent) => { if (drag?.id === e.pointerId) drag = null }
  let look = 0
  const onMove = (e: PointerEvent) => {
    // 另一根手指在推搖桿，不要拿來轉視角
    if (drag && e.pointerId !== drag.id) return
    pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
    active = 1
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      drag.moved += Math.abs(dx) + Math.abs(dy)
      drag.x = e.clientX
      drag.y = e.clientY
      if (grounded() && drag.moved > 6 && !s.talking) {
        const set = getSettings()
        const yaw = -dx * 0.0052 * set.turnSpeed, tip = dy * 0.0032 * set.turnSpeed * (set.invertY ? -1 : 1)
        if (s.mode === 'tower') { tower.yaw += yaw; tower.tip = Math.min(0.7, Math.max(-0.8, tower.tip + tip)) }
        else { walk.turn(yaw); pitch = Math.min(1, Math.max(0, pitch + tip)) }
      }
    } else if (e.target === canvas && e.pointerType === 'mouse' && ++look % 4 === 0) {
      canvas.style.cursor = probe(e.clientX, e.clientY) ? 'pointer' : grounded() ? 'grab' : ''
    }
  }
  const onUp = (e: PointerEvent) => {
    if (drag && e.pointerId !== drag.id) return
    const tap = drag && drag.moved < 7
    drag = null
    if (!tap || e.target !== canvas || s.veil || s.talking || s.exhibit || s.contact) return
    const hit = probe(e.clientX, e.clientY)
    if (room) {
      const spot = hit && owner(hit.object)
      if (spot?.action.type === 'play') return run(spot, hit!)
      if (spot) {
        spot.position(v)
        if (Math.hypot(v.x - at.x, v.z - at.z) < spot.reach) return run(spot)
        aim = { x: v.x, z: v.z, near: spot.reach * 0.8, then: () => run(spot) }
        return
      }
      const floor = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v)
      if (floor) aim = { x: v.x, z: v.z, near: 0.03 }
      return
    }
    let earth = s.mode === 'walk' || s.mode === 'sail' ? ray.intersectObject(land, false)[0] : null
    // 碼頭的木板也是可以走的地方，不要點穿到後面的海
    const planks = earth && pierWood ? ray.intersectObject(pierWood, false)[0] : null
    if (planks && planks.distance < earth!.distance) earth = planks
    // 海面比海底高，點到水就以水面為準
    const water = earth && ray.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), SEA), v) ? v.clone() : null
    const wetHit = !!water && !!earth && water.distanceTo(ray.ray.origin) < earth.distance - 0.004
    const spot = hit && (!earth || hit.distance < earth.distance + 0.12) ? owner(hit.object) : null
    const again = playing > 0 && gaze && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < 70
    if (spot && !(again && spot.action.type !== 'play')) {
      if (!spot.reach || spot.action.type === 'play' || s.mode !== 'walk') { tapped.x = e.clientX; tapped.y = e.clientY; return run(spot, hit!) }
      spot.position(v)
      if (v.distanceTo(u.copy(w.up).multiplyScalar(walk.radius)) < spot.reach) return run(spot)
      const there = v.clone().normalize()
      if (!travel(there, () => run(spot), (spot.reach * 0.6) / R)) walk.goTo(there, (spot.reach * 0.72) / R, () => run(spot))
      return
    }
    if (!earth && !again) return
    // 鏡頭轉過去看魚時，再點同一個地方會點到海面：當成再看一次，不要開船出去
    if (gaze && (again || (playing > 0 && wetHit && gaze.position(v).angleTo(water!) < 0.16))) return run(gaze)
    endPet()
    if (petGoing) { petGoing = false; walk.ghost = false; residents.petting.stop() }
    v.copy(wetHit ? water! : earth!.point).normalize()
    const near = v.clone()
    if (s.mode === 'walk' && walk.open(near) && near.angleTo(w.up) < 0.16) { cancel(); walk.goTo(near) }
    else if (!travel(near)) return
    v.copy(near)
    ring.position.copy(v).multiplyScalar(Math.max(SEA + 0.01, ground.radius(v)) + 0.008)
    ring.quaternion.setFromUnitVectors(u.set(0, 1, 0), v)
    gsap.fromTo(ring.scale, { x: 1.7, y: 1.7, z: 1.7 }, { x: 0.7, y: 0.7, z: 0.7, duration: 0.7, ease: 'power2.out', overwrite: true })
    gsap.fromTo(ring.material, { opacity: 0.95 }, { opacity: 0, duration: 0.9, ease: 'power1.in', overwrite: true })
  }
  const onKey = (e: KeyboardEvent) => {
    // 放開按鍵一定要處理，不然人會自己一直走
    if (e.type === 'keyup') { const up = nameOf(e.code); if (up) held.delete(up); return }
    if (e.defaultPrevented || !grounded() || e.metaKey || e.ctrlKey || e.altKey) return
    // 地圖、選單、專案頁開著的時候，按鍵都留給它們
    if (document.querySelector('[role="dialog"]')) return held.clear()
    const typing = (e.target as HTMLElement).closest?.('input, textarea, [contenteditable]')
    if (typing || s.talking || s.exhibit || s.contact) return held.clear()
    const k = nameOf(e.code)
    if (k === 'run') held.add(k)
    else if (k && axis[k]) { held.add(k); e.preventDefault() }
    else if (e.repeat) return
    else if (k === 'map' || k === 'menu') onKeyName(k)
    else if ((k === 'act' || e.code === 'Enter') && !(e.target as HTMLElement).closest?.('button, a')) { e.preventDefault(); act() }
  }
  const blur = () => { held.clear(); drag = null }

  const quality = createQuality(renderer, sun, (ratio) => {
    renderer.setPixelRatio(ratio)
    renderer.setSize(innerWidth, innerHeight, false)
  })
  const resize = () => {
    labelWidth = []
    quality.use()
    camera.aspect = innerWidth / innerHeight
    room?.frameFor(camera.aspect)
  }

  // ── 每一格 ──
  const tick = (_: number, ms: number) => {
    if (document.hidden) return
    if (!s.ready) return
    quality.frame(ms)
    const dt = Math.min(ms, 50) / 1000
    if (!still) time += dt
    orbit.stage += (goalStage - orbit.stage) * (still ? 1 : 1 - Math.exp(-dt * 4.2))
    const frame = orbitFrame(orbit.stage, orbit.zoom, camera.aspect)
    const hello = 1 - orbit.intro
    const onGround = grounded()

    lean.lerp(pointer, 1 - Math.exp(-dt * 3))
    const calm = frame.scale > 1.3 ? 0.35 : 1
    extra.setFromEuler(euler.set(-lean.y * 0.12 * calm, lean.x * 0.22 * calm - hello * 2.6 + (orbit.stage < 0.5 ? Math.sin(time * 0.16) * 0.12 : 0), 0))
    orbitQ.copy(extra).multiply(frame.q)
    orbitP.copy(frame.pos)
    orbitP.y -= hello * 3
    const size = frame.scale * (1 - hello * 0.45)
    // 在太空時移動的是星球；降落後星球歸位不動，改成移動鏡頭。兩者換算後畫面完全相同
    inv.compose(orbitP, orbitQ, v.setScalar(size)).invert()
    orbitPose.pos.set(0, 0, 16).applyMatrix4(inv)
    orbitPose.q.copy(orbitQ).invert()
    orbitPose.fov = 30

    if (onGround) {
      planet.position.set(0, 0, 0)
      planet.quaternion.identity()
      planet.scale.setScalar(1)
      let x = stick.x, y = stick.y
      for (const k of held) { x += axis[k]?.[0] ?? 0; y += axis[k]?.[1] ?? 0 }
      // 搖桿推到底也會跑；自動前往時路遠就用跑的
      running = held.has('run') || Math.hypot(stick.x, stick.y) > 0.97 || (s.going && legs.length > 0 && w.up.angleTo(legs[0].points[legs[0].points.length - 1]) > 0.22)
      const far = Math.max(1, Math.hypot(x, y))
      const free = (s.mode === 'walk' || s.mode === 'sail') && !s.talking && !s.exhibit && !s.contact && !s.veil
      input.x = free ? x / far : 0
      input.y = free ? y / far : 0
      if (Math.hypot(input.x, input.y) > 0.12) {
        if (petGoing && !s.petting) { petGoing = false; walk.ghost = false; residents.petting.stop() }
        cancel(); endPet(); playing = 0; if (s.mode === 'walk') gazing = 0 }
      playing = Math.max(0, playing - dt)
      if (petLeft > 0 && (petLeft -= dt) <= 0) endPet()
      if (s.going && s.mode === 'sail') helm(dt)
      if (room) {
        const open = !s.exhibit && !s.veil && !s.petting
        input.x = open ? x / far : 0
        input.y = open ? y / far : 0
        // 站在塔頂時往後退就是下樓
        if (climb.t === 1 && !climb.busy && input.y < -0.5) goStairs(false)
        const high = !!room.stairs && (climb.t > 0 || climb.busy)
        if (high && room.stairs) {
          at.turn = room.stairs.path(climb.t, v)
          at.x = v.x
          at.z = v.z
          at.speed = climb.busy ? 0.3 : 0
          room.setLevel?.(climb.t)
        } else roam(room, dt)
        traveller.root.position.set(at.x, high ? v.y : 0, at.z)
        traveller.root.quaternion.setFromAxisAngle(u.set(0, 1, 0), at.turn)
        traveller.update(dt, time, { speed: climb.busy ? at.speed : at.real })
        f.dt = dt; f.time = time; f.night = clock.read().night; f.mode = s.mode; f.talking = null
        // 室內沒有大氣，也不需要透開遮擋
        live.uGoneK.value.set(0, 0, 0, 0)
        live.uCore.value.set(0, 0, -1e6)
        live.uWho.value.w = 0
        room.update(f)
        const now_ = clock.read()
        s.minutes = Math.floor(now_.minutes)
        s.label = now_.label
        s.dark = now_.dark
        const p = s.exhibit || s.veil || climb.busy || s.petting ? null : nearest()
        s.prompt = p ? { id: p.id, label: p.label } : null
        if (at.speed > 0.1) s.moved = true
        ear.mode = 'inside'; ear.room = s.room && s.room in doorNames ? (s.room as RoomId) : null; ear.night = f.night; ear.rain = weather.state.rain; ear.height = 0; ear.seaNear = 0
        sound.scene(ear)
        if ((climb.busy || at.real > 0.08) && (paces += at.speed * dt) > 0.09) { paces = 0; sound.step('wood') }
        tell()
        return renderer.render(room.scene, room.view)
      }
      if (s.mode === 'walk') {
        for (const c of crowd) {
          if (c.id === 'cat') residents.petting.position(c.dir)
          else residents.positionOf(c.id, c.dir)
          c.dir.normalize()
        }
        // 摸貓時要靠過去，暫時不擋
        crowd[crowd.length - 1].radius = petGoing ? -1 : 0.006
        // 有人走過來，或開始聊天時站太近，就自己往後退
        for (const c of crowd) {
          const room_ = c.id === s.talking ? 0.06 : c.radius + 0.011
          const gap = w.up.angleTo(c.dir)
          if (c.radius > 0 && gap < room_ - 0.0005) { walk.nudge(c.dir, Math.min(room_ - gap, dt * (c.id === s.talking ? 0.07 : 0.2))); backing = 0.12 }
        }
        backing = Math.max(0, backing - dt)
      }
      if (s.mode === 'tower') {
        const open = !s.veil && !s.contact
        const push = open ? x / far : 0
        // 面朝外的時候，往右走是順時針
        tower.a -= push * dt * 1.1
        tower.yaw *= push ? Math.exp(-dt * 2) : 1
        const top = balcony(tower.a, v).clone()
        u.copy(sites.home.dir)
        const out_ = east.copy(top).sub(balcony(tower.a + Math.PI, v)).normalize()
        const face = tower.yaw
        out_.applyAxisAngle(u, face)
        want.pos.copy(top).addScaledVector(u, 0.152)
        // 視線略低於水平，讓海平線落在畫面中上方
        // 星球小、塔又高，海平線在水平線下方很多，視線要跟著壓低
        const dip = Math.acos(R / want.pos.length()) - 0.17 + tower.tip * 0.7
        v.copy(want.pos).addScaledVector(out_, Math.cos(dip)).addScaledVector(u, -Math.sin(dip))
        mtx.lookAt(want.pos, v, u)
        want.q.setFromRotationMatrix(mtx)
        want.fov = camera.aspect < 1 ? 68 : 54
      } else if (s.mode === 'sail') {
        const swell_ = sea.makeWay
        if (swell_) {
          // 鯨魚浮上來的水波把船推開；岸邊水淺就不推
          v.copy(w.up).addScaledVector(u.copy(w.up).sub(swell_).normalize(), dt * 0.085).normalize()
          if (sea.depth(v) > 0.06) { w.up.copy(v); flatten(w.forward, w.up) }
        }
        sailing.update(w, input, f)
        walk.look.lerp(w.forward, 1 - Math.exp(-dt * 1.6))
        flatten(walk.look, w.up)
      } else walk.update(input, dt, running)
      if (gaze && gazing > 0) {
        gazing -= dt
        // 魚群回家重新集合時，鏡頭不要跟著甩過去
        gaze.position(v).normalize()
        if (gaze.id.startsWith('fish') && v.angleTo(gazeAt) > 0.04) gazing = 0
        gazeAt.copy(v)
      }
      if (gaze && gazing > 0) {
        flatten(gaze.position(v).sub(u.copy(w.up).multiplyScalar(walk.radius)), w.up)
        if (walk.look.dot(v) < -0.97) walk.turn(0.1)
        walk.look.lerp(v, 1 - Math.exp(-dt * 3.4))
        flatten(walk.look, w.up)
      }
      if (!s.moved && w.speed > 0.1) s.moved = true

      const base = s.mode === 'sail' || (s.mode === 'leaving' && fromSea) ? SEA : walk.radius
      traveller.root.position.copy(w.up).multiplyScalar(base + flight.high)
      mtx.makeBasis(v.crossVectors(w.up, w.forward), w.up, w.forward)
      traveller.root.quaternion.setFromRotationMatrix(mtx)
      traveller.update(dt, time, { hanging: balloon.root.visible, speed: flight.high ? 0 : Math.max(s.mode === 'walk' ? walk.pace : w.speed, backing > 0 ? 0.2 : 0), talking: !!s.talking, sitting: s.mode === 'sail' })

      if (s.mode !== 'tower') {
      if (s.mode === 'sail') {
        sailing.seat.updateWorldMatrix(true, false)
        sailing.seat.matrixWorld.decompose(traveller.root.position, traveller.root.quaternion, v)
      }
      if (hop.t < 1 && (s.mode === 'sail' || s.mode === 'walk')) {
        hop.t = Math.min(1, hop.t + dt / 0.55)
        const k = THREE.MathUtils.smoothstep(hop.t, 0, 1), root = traveller.root
        root.position.lerpVectors(hop.pos, root.position, k).addScaledVector(w.up, Math.sin(k * Math.PI) * 0.1)
        root.quaternion.copy(hopQ.copy(hop.q).slerp(root.quaternion, k))
      }
      const shot: Shot = s.talking || s.petting ? shots.talk : s.mode === 'sail' ? shots.sail : shots.walk
      if (s.talking) residents.positionOf(s.talking, focus)
      behind(want, w.up, walk.look, base, shot, pitch, camera.aspect, ground, s.talking || s.petting ? focus : null)
      }
      if (flight.k < 1) {
        blend(cam, orbitPose, want, flight.k)
      } else {
        // 換鏡位時慢慢移過去，走路時緊緊跟著
        tight += (1 - tight) * (1 - Math.exp(-dt * (s.talking ? 0.4 : 1.1)))
        const k = still ? 1 : 1 - Math.exp(-dt * (2.6 + tight * 13))
        cam.pos.lerp(want.pos, k)
        cam.q.slerp(want.q, k)
        cam.fov += (want.fov - cam.fov) * k
      }
      camera.position.copy(cam.pos)
      camera.quaternion.copy(cam.q)
      camera.fov = cam.fov
      camera.near = 0.02
    } else {
      planet.position.copy(orbitP)
      planet.quaternion.copy(orbitQ)
      planet.scale.setScalar(size)
      camera.position.set(0, 0, 16)
      camera.quaternion.identity()
      camera.fov = 30
      camera.near = 0.1
    }
    // 對話面板蓋住畫面下半部時，把畫面往上移，兩個人的臉才看得到
    if (s.talking && (panelAt -= dt) < 0) { panelAt = 0.2; const el = document.querySelector('.w-talk'); panel = el ? Math.max(0, 1 - el.getBoundingClientRect().top / innerHeight) : 0 }
    const up_ = s.talking && onGround ? (camera.aspect < 1 ? panel * 0.5 : Math.max(0, panel - 0.22) * 0.5) : 0
    raised += (up_ - raised) * (still ? 1 : 1 - Math.exp(-dt * 5))
    if (raised > 0.002) camera.setViewOffset(innerWidth, innerHeight, 0, raised * innerHeight, innerWidth, innerHeight)
    else if (camera.view?.enabled) camera.clearViewOffset()
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    planet.updateMatrixWorld()

    // ── 光 ──
    const k = onGround ? flight.k : 0
    const day = clock.read()
    // 星球很小，但全島共用台北的時間：光的方向以腳下的地面為準
    v.set(0, 1, 0).applyQuaternion(orbitPose.q)
    if (onGround) skyUp.copy(v).lerp(w.up, k).normalize()
    else skyUp.set(0, 1, 0)
    if (onGround) skyEast.set(1, 0, 0).applyQuaternion(orbitPose.q).lerp(east.crossVectors(u.set(0, 1, 0), w.up).normalize(), k)
    else skyEast.set(1, 0, 0)
    skyEast.addScaledVector(skyUp, -skyEast.dot(skyUp)).normalize()
    // 星球在畫面上的圓；站在地上時改用地平線
    const D = v.copy(planet.position).sub(camera.position).length()
    const half = Math.tan((camera.fov * Math.PI) / 360)
    const rr = R * 1.04 * planet.scale.x
    v.copy(planet.position).applyMatrix4(camera.matrixWorldInverse)
    if (v.z < -0.2 && D > rr * 1.05) {
      disc.x = v.x / -v.z / half / camera.aspect
      disc.y = v.y / -v.z / half
      disc.r = rr / Math.sqrt(D * D - rr * rr) / half
    }
    let horizon = -2
    if (k > 0) {
      const dip = Math.acos(Math.min(1, R / D))
      u.set(0, 0, -1).applyQuaternion(camera.quaternion)
      const flat = Math.asin(THREE.MathUtils.clamp(u.dot(v.copy(camera.position).normalize()), -1, 1))
      horizon = THREE.MathUtils.lerp(-2, Math.max(-1.25, Math.tan(-dip - flat) / half), Math.min(1, Math.max(0, k * 2 - 1)))
    }
    const wx = weather.state
    sky.update({ camera, day, up: skyUp, east: skyEast, horizon, planet: disc, cloud: wx.cloud, flash: wx.flash, time, still })
    sun.color.copy(day.sun)
    sun.intensity = day.power * (1 - wx.cloud * 0.6) + wx.flash * 2.4
    sun.target.position.copy(planet.position)
    if (onGround) sun.target.position.copy(w.up).multiplyScalar(walk.radius * k)
    sky.sunVector(sun.position).multiplyScalar(18).add(sun.target.position)
    const reach = onGround ? THREE.MathUtils.lerp(R * 1.5, 1.7, k) : R * 1.5 * frame.scale
    const sc = sun.shadow.camera
    sc.left = sc.bottom = -reach
    sc.right = sc.top = reach
    sc.near = 1
    sc.far = 40
    sc.updateProjectionMatrix()
    sun.shadow.normalBias = onGround ? 0.012 : 0.03
    hemi.color.copy(day.top).lerp(day.low, 0.35)
    hemi.groundColor.copy(day.ground)
    hemi.intensity = day.fill * (1 - wx.cloud * 0.18) + wx.flash * 1.2
    s.dark = day.dark
    s.minutes = Math.floor(day.minutes)
    s.label = day.label

    live.uTime.value = time
    live.uNight.value = day.night
    live.uCore.value.copy(planet.position).applyMatrix4(camera.matrixWorldInverse)
    live.uAir.value.copy(day.low)
    clearView(dt, onGround && flight.k > 0.98 && s.mode !== 'tower' && s.mode !== 'leaving' && s.mode !== 'landing')
    v.copy(traveller.root.position).addScaledVector(w.up, 0.07)
    if (s.talking || s.petting) v.lerp(u.copy(focus).addScaledVector(w.up, 0.07), 0.5)
    v.applyMatrix4(camera.matrixWorldInverse)
    live.uWho.value.set(v.x, v.y, v.z, flight.k < 0.98 ? 0 : s.talking || s.petting ? 0.3 : s.mode === 'walk' || s.mode === 'sail' ? 0.17 : 0)

    active *= Math.exp(-dt * 0.45)
    const t: Tick = { dt, time, still, stage: orbit.stage, zoom: orbit.zoom, ground: onGround ? 1 : 0, frame, planet, camera, pointer, active }
    landmarks.update(t)
    reactions.update(f)
    birds.update(t)
    if (onGround) birds.mesh.visible = false
    f.dt = dt; f.time = time; f.night = clock.read().night; f.mode = s.mode; f.talking = s.talking
    residents.update(f)
    sea.setClear(k)
    ocean.visible = k < 0.999
    sea.update(f)
    weather.update(f)
    if (balloon.root.visible) {
      balloon.root.position.copy(traveller.root.position)
      balloon.root.quaternion.copy(traveller.root.quaternion)
      balloon.update(dt, time)
    }
    ear.mode = s.mode; ear.room = s.room && s.room in doorNames ? (s.room as RoomId) : null; ear.night = day.night; ear.rain = wx.rain
    ear.height = onGround ? 1 - k : 1
    ear.seaNear = onGround ? Math.max(0, 1 - (walk.radius - SEA) / 0.12) : 0.25
    sound.scene(ear)
    if (s.mode === 'walk' && residents.petting.position(v).distanceTo(traveller.root.position) < 0.9) sound.nearCat()
    if (onGround && w.speed > 0.08 && s.mode === 'walk' && (paces += w.speed * dt) > 0.105) {
      paces = 0
      sound.step(walk.radius < SEA + 0.045 ? 'sand' : 'grass')
    }

    if ((s.mode === 'walk' || s.mode === 'sail') && !s.talking && !s.veil) {
      const p = nearest()
      if (p !== shown) { former = shown; shown = p; swapped = performance.now() }
      s.prompt = p ? { id: p.id, label: p.label } : null
    }
    tell()

    const show = onGround ? 0 : Math.max(0, 1 - Math.abs(orbit.stage - 2) * 3.2) * (1 - orbit.zoom)
    placed.length = 0
    pins().forEach((el, i) => {
      if (!el) return
      // 太空頁只標示得下三塊地，其餘的到星球上看
      const plot = landmarks.plots[i]
      if (!plot || i > 2) { el.style.visibility = 'hidden'; return }
      v.copy(plot.dir).multiplyScalar(surface(plot.dir) + plot.top).applyMatrix4(planet.matrixWorld).project(camera)
      // 標籤不要超出畫面，右邊還要讓開刻度；寬度只在需要時量一次
      const wide = (labelWidth[i] ??= el.offsetWidth) / 2
      const px = Math.min(innerWidth - wide - 34, Math.max(wide + 10, ((v.x + 1) / 2) * innerWidth))
      let py = Math.max(118, ((1 - v.y) / 2) * innerHeight)
      // 手機上標籤會擠在一起：和前面的重疊時，往上讓一格
      for (const b of placed) if (Math.abs(px - b.x) < wide + b.wide + 6 && Math.abs(py - b.y) < 48) py = b.y - 50
      placed.push({ x: px, y: py, wide })
      el.style.transform = `translate(-50%, -100%) translate(${px}px, ${py}px)`
      el.style.opacity = String(show)
      el.style.visibility = show > 0.05 ? 'visible' : 'hidden'
    })
    renderer.render(scene, camera)
  }

  quality.apply()
  resize()
  addEventListener('resize', resize)
  addEventListener('blur', blur)
  addEventListener('keydown', onKey)
  addEventListener('keyup', onKey)
  canvas.addEventListener('pointerdown', onDown)
  addEventListener('pointermove', onMove, { passive: true })
  addEventListener('pointerup', onUp)
  addEventListener('pointercancel', onLost)
  // 減少動態：系統設定或選單任一個打開就算，切換後立刻生效
  const system = matchMedia('(prefers-reduced-motion: reduce)')
  const mix = () => { const q = getSettings(); still = f.still = system.matches || q.calm; sound.set({ on: q.sound, master: q.master, music: q.music, nature: q.nature, effects: q.effects }) }
  const hush = onSettings(mix)
  mix()
  // 趁空檔先把路網準備好，第一次點遠處才不會停頓
  const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500))
  idle(() => nav.prepare(), { timeout: 6000 })
  let gone = false
  const start = () => {
    if (gone || s.ready) return
    set({ ready: true })
    // 封面圖裡的星球已經在定位，3D 直接接上去，不再從下面升起
    orbit.intro = 1
  }
  // 先算一次每個物件的位置與天色，再到背景編譯；最久等 8 秒
  planet.updateMatrixWorld(true)
  renderer.compileAsync(scene, camera).then(start, start)
  later(8000, start)
  // 字型載入後標籤會變寬，重新量一次
  void document.fonts?.ready.then(() => { labelWidth = [] })
  gsap.ticker.add(tick)
  tell()

  if (import.meta.env.DEV || location.search.includes('debug')) Object.assign(window, { __world: { roomSpots: () => room?.spots ?? [], traveller, camera, sea, sailing, crowd, residents, s, walk, spots, run, at, clock, weather, travel, legs: () => legs, land: land_, renderer, scene, planet } })
  return {
    setStage: (n: number) => { goalStage = n },
    zoom(on: boolean) {
      gsap.to(orbit, { zoom: on ? 1 : 0, duration: still ? 0 : 1.5, ease: 'expo.inOut', overwrite: 'auto' })
    },
    land: land_,
    leave,
    act,
    setInput(x: number, y: number) { stick.x = x; stick.y = y },
    endTalk,
    /** 撥動時鐘，null 是回到現在 */
    setClock(minutes: number | null) {
      // 直接問時鐘，不用畫面上的數字：在室內時畫面數字不會每格更新
      const now = Math.floor(taipeiNow())
      clock.setOffset(minutes === null ? 0 : minutes - now)
      if (minutes === null && chosen) { chosen = false; void forecast() }
      set({ shifted: minutes !== null })
    },
    setWeather(kind: WeatherKind) { chosen = true; weather.set(kind); set({ shifted: true }) },
    get fps() { return quality.fps },
    travelTo(id: string) {
      const p = spots.find((x) => x.id === id || x.id === `door-${id}`)
      if (!p || (s.mode !== 'walk' && s.mode !== 'sail')) return false
      return travel(p.position(v).clone().normalize(), () => run(p), (p.reach * 0.6) / R)
    },
    voice: sound.voice,
    openContact: () => set({ contact: true, talking: null }),
    closePanel: () => set({ exhibit: null, contact: false }),
    /** 從地圖直接過去：居民 id 或房間 id */
    go(id: string) {
      const who = people.find((p) => p.id === id)
      through(who ? `去找${who.name}` : '出發', () => {
        settle()
        gsap.killTweensOf(flight)
        flight.k = 1
        flight.high = 0
        balloon.root.visible = false
        if (s.mode === 'inside') exitRoom()
        if (s.mode === 'sail') sailing.leave()
        const spot = spots.find((p) => p.id === id || p.id === `door-${id}`)
        if (!spot) return
        spot.position(focus)
        const d = focus.clone().normalize()
        // 站在對方面前，不要踩在身上或卡進牆裡
        const e = new THREE.Vector3(0, 1, 0).cross(d).normalize(), n = new THREE.Vector3().crossVectors(d, e)
        let at = d
        for (let a = 0; a < 6.3; a += 0.35) {
          const c = d.clone().addScaledVector(n, -0.075 * Math.cos(a)).addScaledVector(e, 0.075 * Math.sin(a)).normalize()
          if (walk.open(c) && solids.every((b) => c.angleTo(b.dir) > b.radius + 0.014)) { at = c; break }
        }
        putAt(at, d)
        set({ mode: 'walk', talking: null, exhibit: null, contact: false })
        // 船長說「上船」：直接坐上去，不用再按一次
        if (id === 'boat') { embark(); hop.t = 1; behind(cam, w.up, walk.look, SEA, shots.sail, pitch, camera.aspect, ground, null) }
        else behind(cam, w.up, walk.look, walk.radius, shots.walk, pitch, camera.aspect, ground, null)
        tight = 1
      })
    },
    dispose() {
      gone = true
      gsap.ticker.remove(tick)
      timers.forEach(clearTimeout)
      clearInterval(daily)
      gsap.killTweensOf([orbit, flight, ring.scale, ring.material])
      built.forEach((r) => r.dispose())
      quality.dispose()
      hush()
      sound.dispose()
      sky.dispose()
      removeEventListener('resize', resize)
      removeEventListener('blur', blur)
      removeEventListener('keydown', onKey)
      removeEventListener('keyup', onKey)
      canvas.removeEventListener('pointerdown', onDown)
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerup', onUp)
      removeEventListener('pointercancel', onLost)
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose()
        ;([] as THREE.Material[]).concat(m.material ?? []).forEach((x) => x.dispose())
      })
      renderer.dispose()
    },
  }
}
