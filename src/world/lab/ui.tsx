// 介面試驗場：lab.html?part=ui&show=dialogue
// show：land、hud、stick、dialogue、panel、contact、guide、settings、veil
// 其他參數：sky=noon|sunset|night、touch=1、mode=walk|sail|inside、who=居民 id、exhibit=展品 id、met=keeper,miller、filled=1（示範連結）
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import * as THREE from 'three'
import { exhibits, rooms } from '../../content/exhibits'
import { residents } from '../../content/residents'
import { site } from '../../content/site'
import '../../base.css'
import type { Mode } from '../types'
import { ContactCard, Dialogue, Guide, Hud, LandButton, Panel, Settings, Stick, Veil, veilMs } from '../ui'
import type { LabPart } from './index'

const q = new URLSearchParams(location.search)
const skies = { noon: ['#64b7e6', '#e2f4f1'], sunset: ['#f4a58f', '#fee7b4'], night: ['#0a1f3a', '#34688f'] }
const sky = (q.get('sky') ?? 'noon') as keyof typeof skies

const part: LabPart = ({ scene, camera, controls, host, sun }) => {
  backdrop(scene, sun)
  camera.position.set(0, 1.35, 4.2)
  controls.target.set(0, 1.15, 0)
  controls.enabled = false
  createRoot(host).render(<StrictMode><App /></StrictMode>)
}
export default part

type Open = 'dialogue' | 'panel' | 'contact' | 'guide' | 'settings' | null

function App() {
  const show = q.get('show') ?? 'land'
  const [mode, setMode] = useState<Mode>(show === 'land' || show === 'veil' ? 'orbit' : ((q.get('mode') as Mode) ?? 'walk'))
  const [open, setOpen] = useState<Open>(['dialogue', 'panel', 'contact', 'guide', 'settings'].includes(show) ? (show as Open) : null)
  const [who, setWho] = useState(q.get('who') ?? 'keeper')
  const [met, setMet] = useState(q.get('met')?.split(',') ?? [])
  const [veil, setVeil] = useState('')
  const [stick, setStick] = useState('')
  const [near, setNear] = useState(show !== 'hud' || !q.has('alone'))
  const touch = q.has('touch')
  const resident = residents.find((r) => r.id === who)!
  const prompt = !near ? null : { label: mode === 'sail' ? '上岸' : mode === 'inside' ? '走出燈塔' : `和${resident.name}聊天` }

  const travel = (to: Mode, label: string) => {
    setVeil(label)
    setTimeout(() => { setMode(to); setVeil('') }, veilMs() + 500)
  }
  const act = () => (mode === 'walk' ? setOpen('dialogue') : travel('walk', '上岸'))
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyN') setNear((n) => !n)
      if (e.key === ' ' && !open && mode !== 'orbit' && prompt && !(e.target as Element).closest?.('button')) act()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })
  const log = (s: string) => () => { document.title = s; setOpen(null) }

  return (
    <>
      {mode === 'orbit' && (
        <div style={{ position: 'fixed', left: 'clamp(20px, 5vw, 84px)', top: '19svh', color: '#17405a', font: "420 17px/1.85 'Chiron GoRound TC Variable'" }}>
          <h1 style={{ margin: 0, fontWeight: 480, fontSize: 'clamp(48px, 7.2vw, 116px)', lineHeight: 1.24 }}>你好，<br />我是 {site.name}。</h1>
          <p style={{ margin: '20px 0 76px', fontSize: 'clamp(19px, 1.75vw, 27px)', maxWidth: '17em' }}>{site.statement.join('')}</p>
          <LandButton onLand={() => travel('walk', '降落中')} />
        </div>
      )}
      <Hud
        mode={mode} touch={touch} prompt={prompt} muted={!!open} onAct={act} onGuide={() => setOpen('guide')} onMenu={() => setOpen('settings')}
        onLeave={() => travel('orbit', '回到太空')} leaveLabel={mode === 'inside' ? '走出燈塔' : undefined}
      />
      {touch && mode !== 'orbit' && !open && <Stick onChange={(x, y) => setStick(`${x.toFixed(2)}, ${y.toFixed(2)}`)} />}
      {stick && <output id="stick" style={{ position: 'fixed', top: 90, left: 20, color: '#17405a' }}>{stick}</output>}
      {open === 'dialogue' && (
        <Dialogue
          resident={resident} onClose={() => { setMet((m) => [...new Set([...m, who])]); setOpen(null) }}
          onProject={(s) => log(`專案 ${s}`)()} onBoard={log('上船')} onContact={() => setOpen('contact')}
        />
      )}
      {open === 'panel' && <Panel exhibit={exhibits.find((x) => x.id === (q.get('exhibit') ?? 'postgres'))!} onClose={() => setOpen(null)} onProject={(s) => log(`專案 ${s}`)()} />}
      {open === 'contact' && (
        <ContactCard
          contacts={q.has('filled') ? [{ label: 'Email', href: 'mailto:someone@example.com' }, { label: 'GitHub', href: 'https://github.com/example' }, { label: 'LinkedIn', href: '' }] : site.contacts}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'guide' && (
        <Guide
          residents={residents} met={met} places={rooms} onClose={() => setOpen(null)}
          onGo={(to) => { setOpen(null); if ('resident' in to) setWho(to.resident); travel('walk', 'resident' in to ? `去找${residents.find((r) => r.id === to.resident)!.name}` : 'house' in to ? '去看房子' : `去${rooms[to.room].name}`) }}
        />
      )}
      {open === 'settings' && <Settings onClose={() => setOpen(null)} sky shifted={false} minutes={1025} label="黃昏" onTime={() => {}} onWeather={() => {}} />}
      <Veil active={!!veil} label={veil} />
    </>
  )
}

/** 有雪、海、草地的假地面，用來檢查文字在各種底色上讀不讀得到 */
function backdrop(scene: THREE.Scene, sun: THREE.DirectionalLight) {
  const c = document.createElement('canvas')
  c.width = 4
  c.height = 256
  const g = c.getContext('2d')!
  const fill = g.createLinearGradient(0, 0, 0, 256)
  skies[sky].forEach((color, i) => fill.addColorStop(i, color))
  g.fillStyle = fill
  g.fillRect(0, 0, 4, 256)
  scene.background = Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace })
  const geo = new THREE.IcosahedronGeometry(3, 14)
  const at = geo.attributes.position
  const colors: number[] = []
  const tones = ['#ffffff', '#8cc79a', '#2b86ab', '#a78fb8', '#f3d79b', '#5fa377'].map((x) => new THREE.Color(x))
  for (let i = 0; i < at.count; i += 3) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
    const n = Math.sin(x * 2.3 + 1) + Math.sin(z * 2.9 + y) + Math.sin(y * 3.1 + x * 1.7)
    const t = tones[Math.min(5, Math.floor((n + 3) * 1.02))]
    for (let k = 0; k < 3; k++) colors.push(t.r, t.g, t.b)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }))
  ground.position.y = -2.2
  scene.add(ground)
  if (sky === 'night') sun.intensity = 0.5
  if (sky === 'sunset') sun.color.set('#ffb27a')
}
