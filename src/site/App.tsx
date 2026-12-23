import { useCallback, useEffect, useRef, useState } from 'react'
import '@fontsource-variable/chiron-goround-tc/index.css'
import { exhibits, rooms } from '../content/exhibits'
import { projects } from '../data'
import { residents } from '../data/residents'
import { site } from '../data'
import { go, reducedMotion, useQuery } from './query'
import { createWorld, type World, type WorldState } from '../world/createWorld'
import { getSettings, useSettings } from '../world/settings'
import { ContactCard, Dialogue, Guide, Hud, LandButton, Panel, Settings, Stick, Veil } from '../world/ui'
import { createDaylight } from '../world/daylight'
import { detectGpu } from './gpu'
import { ProjectSheet } from './ProjectSheet'
import { Space } from './Space'
import './site.css'

const isTouch = () => matchMedia('(pointer: coarse)').matches

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pins = useRef<(HTMLElement | null)[]>([])
  const world = useRef<World>(null)
  const stage = useRef(0)
  const [state, setState] = useState<WorldState | null>(null)
  const [met, setMet] = useState<string[]>([])
  const [guide, setGuide] = useState(false)
  const [menu, setMenu] = useState(false)
  const settings = useSettings()
  const [touch, setTouch] = useState(isTouch)
  // 沒有顯示卡加速就先不跑 3D，只放封面圖；按下「降落」才載入
  const [power] = useState(detectGpu)
  const [flat, setFlat] = useState(() => power === 'none' || (power === 'soft' && !new URLSearchParams(location.search).has('land')))
  /** 封面圖依台北現在的天色挑一張 */
  const [sky] = useState(() => {
    const d = createDaylight().read()
    return { name: d.night > 0.5 ? 'night' : d.label === '黃昏' || d.label === '清晨' ? 'dusk' : 'day', dark: d.dark }
  })
  const q = useQuery()
  const slug = q.get('project')
  const open = projects.find((p) => p.slug === slug)

  useEffect(() => {
    // 先讓文字畫出來，下一格再開始準備星球
    if (flat) return
    let gone = false
    let w: World | null = null
    const start = () => {
      if (gone) return
      try {
      w = world.current = createWorld(canvas.current!, { pins: () => pins.current, still: reducedMotion() || getSettings().calm, onChange: setState, onProject: (slug) => go({ project: slug }), onKeyName: (k) => (k === 'map' ? setGuide(true) : setMenu(true)) })
      w.setStage(stage.current)
      if (open) w.zoom(true)
      // 網址帶著 ?land 就直接站在島上，方便分享
      if (new URLSearchParams(location.search).has('land')) w.land(true)
      } catch (e) {
        // 3D 開不起來時，留在封面圖加文字的版本，內容一樣看得到
        console.warn('這台裝置無法顯示 3D 星球。', e)
        setFlat(true)
      }
    }
    const id = requestAnimationFrame(() => setTimeout(start, 0))
    return () => { gone = true; cancelAnimationFrame(id); w?.dispose() }
  }, [flat])

  // 直接打開 ?land 時，世界還沒準備好之前也不要閃過太空頁
  const [asked] = useState(() => new URLSearchParams(location.search).has('land'))
  const direct = asked && !flat
  const mode = state?.mode ?? (direct ? 'walk' : 'orbit')
  const down = mode !== 'orbit'
  useEffect(() => { if (!down) world.current?.zoom(!!open) }, [open?.slug, down])
  useEffect(() => {
    document.documentElement.toggleAttribute('data-landed', down)
    return () => document.documentElement.removeAttribute('data-landed')
  }, [down])
  useEffect(() => {
    const on = (e: PointerEvent) => setTouch(e.pointerType === 'touch')
    addEventListener('pointerdown', on)
    return () => removeEventListener('pointerdown', on)
  }, [])

  // 分頁標題跟著現在的狀態走；切到別的分頁時提醒一聲
  useEffect(() => {
    const place = !state?.room ? null
      : state.room in rooms ? rooms[state.room as keyof typeof rooms].name
      : `「${projects.find((p) => `house:${p.slug}` === state.room)?.title ?? '專案'}」小屋`
    const name = open ? `${open.title}｜${site.name} 的小行星`
      : mode === 'sail' ? `在 ${site.name} 的小行星上航行`
      : mode === 'tower' ? `在 ${site.name} 的燈塔上看海`
      : place ? `在 ${site.name} 的${place}裡`
      : down ? `正在 ${site.name} 的小行星上散步`
      : site.title
    const show = () => { document.title = document.hidden ? `燈塔還亮著，${site.name} 的小行星等你回來` : name }
    show()
    document.addEventListener('visibilitychange', show)
    return () => document.removeEventListener('visibilitychange', show)
  }, [open?.slug, mode, down, state?.room])

  // 瀏覽器的上一頁、下一頁也能降落和離開
  const wantLand = q.has('land')
  useEffect(() => {
    if (!state?.ready) return
    if (wantLand && mode === 'orbit') world.current?.land()
    else if (!wantLand && down && mode !== 'landing' && mode !== 'leaving') world.current?.leave()
  }, [wantLand, mode, state?.ready])

  const land = () => {
    if (!world.current) return void location.assign('?land')
    world.current.land()
    go({ land: '', project: null })
  }
  const leave = () => { setGuide(false); world.current!.leave(); go({ land: null }) }
  const project = useCallback((s: string) => go({ project: s }), [])
  const talker = residents.find((r) => r.id === state?.talking)
  const exhibit = exhibits.find((x) => x.id === state?.exhibit)

  return (
    <div className="site" data-dark={(state?.ready ? state.dark : sky.dark) && !open ? '' : undefined}>
      <div className="s-poster" data-sky={sky.name} aria-hidden="true" />
      <canvas ref={canvas} className="s-canvas" data-on={state?.ready ? '' : undefined} aria-label={down ? 'Annie 的小行星，可以走動、和居民聊天' : undefined} role={down ? 'img' : undefined} aria-hidden={down ? undefined : true} />
      <Space
        hidden={!!open || down}
        pins={pins}
        onStage={(v) => { stage.current = v; world.current?.setStage(v) }}
        onProject={project}
        flat={flat}
        land={power === 'none' ? undefined : <LandButton onLand={land} />}
        onMenu={() => setMenu(true)}
      />
      {!direct && !flat && <p className="s-wait" role="status" data-done={state?.ready ? "" : undefined}>{state?.ready ? "" : "星球準備中"}</p>}
      <div className="s-world" inert={open ? true : undefined}>
        {down && state && !open && (
          <Hud
            mode={mode} touch={touch} prompt={state.prompt}
            muted={!!talker || !!exhibit || !!state?.contact || guide || menu || state.veil !== null}
            onAct={() => world.current!.act()} onLeave={leave} onGuide={() => setGuide(true)} onMenu={() => setMenu(true)}
          />
        )}
        {down && state && touch && !talker && !exhibit && !guide && !menu && ['walk', 'sail', 'inside', 'tower'].includes(mode) && (
          <Stick onChange={(x, y) => world.current!.setInput(x, y)} />
        )}
        {talker && (
          <Dialogue
            key={talker.id} resident={talker}
            onClose={() => { setMet((m) => (m.includes(talker.id) ? m : [...m, talker.id])); world.current!.endTalk() }}
            onProject={project}
            onBoard={() => { world.current!.endTalk(); world.current!.go('boat') }}
            onContact={() => world.current!.openContact()}
            onLine={(n) => world.current?.voice(talker.id, n)}
          />
        )}
        {exhibit && <Panel exhibit={exhibit} onClose={() => world.current!.closePanel()} onProject={project} />}
        {state?.contact && <ContactCard contacts={site.contacts} onClose={() => world.current!.closePanel()} />}
        {guide && (
          <Guide
            residents={residents} met={met} places={rooms} houses={projects.slice(1, 15).map(({ slug, title }) => ({ slug, title }))} onClose={() => setGuide(false)}
            onGo={(to) => { setGuide(false); go({ land: '' }); world.current!.go('resident' in to ? to.resident : 'house' in to ? `house-${to.house}` : to.room) }}
          />
        )}
      </div>
      {menu && <div className="s-world"><Settings
        onClose={() => setMenu(false)} sky={!flat} shifted={!!state?.shifted} minutes={state?.minutes ?? 0} label={state?.label ?? ''}
        onTime={(m) => world.current!.setClock(m)} onWeather={(k) => world.current!.setWeather(k)}
      /></div>}
      {settings.showFps && <Fps read={() => world.current?.fps ?? 0} />}
      <Veil active={state ? state.veil !== null || (direct && !state.ready) : direct} label={state?.veil ?? (direct ? '準備降落' : '')} />
      {open && <ProjectSheet project={open} onClose={() => go({ project: null })} />}
    </div>
  )
}

function Fps({ read }: { read: () => number }) {
  const [n, set] = useState(0)
  useEffect(() => {
    const t = setInterval(() => set(read()), 500)
    return () => clearInterval(t)
  }, [])
  return <output className="s-fps">{n} FPS</output>
}
