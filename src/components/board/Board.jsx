import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../state/store'
import { ACCENT } from '../../state/config'
import {COND, keycap, sunken} from '../../theme'
import { useLandscape } from '../../lib/useLandscape'
import { useWakeLock } from '../../lib/useWakeLock'
import ScreenHeader from '../ScreenHeader'
import Court from './Court'
import Court3D, { RouteKey, EyesPill } from './Court3D'
import { webgl3dSupported } from '../../board3d/support'
import SaveModal from './modals/SaveModal'
import PlaysSheet from './modals/PlaysSheet'
import ShareModal from './modals/ShareModal'
import ScrollX from '../ScrollX'
import { NOTE_COLORS, NOTE_SHAPES, TEXT_MAX } from '../../lib/notes'
import { useBackHandler } from '../../lib/backNav'
import { tx, txc } from '../../lib/i18n'

// The ︎ (text variation selector) after each icon forces plain
// glyph rendering instead of a platform color-emoji fallback — without it,
// a symbol missing from the Barlow Condensed font (e.g. the Cut arrow) can
// fall back to an emoji glyph whose painted shape doesn't sit centered in
// its own box the way a text glyph does, even though the box itself is.
const TOOLS = [
  ['move', '✥︎', tx('Move')],
  ['cut', '↗︎', tx('Cut')],
  ['dribble', '∿︎', tx('Dribble')],
  ['screen', '⊤︎', tx('Screen')],
  ['pass', '⇢︎', tx('Pass')],
  ['handoff', '⇄︎', tx('Handoff')],
  ['shot', '◎︎', tx('Shot')],
  ['layup', '⤴︎', tx('Layup')],
  ['rebound', '⤵︎', tx('Rebound')],
  ['addOff', '＋︎', tx('Offense')],
  ['addDef', '✕︎', tx('Defense')],
  ['addCone', '▲︎', tx('Cone')],
  ['addBall', '●︎', tx('Ball')],
  ['draw', '✎︎', tx('Draw')],
  ['text', 'T︎', tx('Text')],
  ['erase', '⌫︎', tx('Erase')],
]
// The normal toolbar shows the tools that draw a play; the ones that put
// things on the court (or take them off) sit behind one "Add" tile. Twelve
// tiles in a scrolling strip meant the last few were always out of sight.
const DRAW_TOOLS = TOOLS.slice(0, 7)
const PLAYER_TOOLS = TOOLS.slice(7)

// Full screen gets every tool the normal toolbar has — a coach sketching an
// adjustment while the team watches the big screen shouldn't have to drop out
// of full screen to reach Shot or a cone. Twelve tiles won't fit a phone, so
// the strip scrolls, capped at five clear ones plus the sliver of a sixth
// showing through the edge fade.
//
// That sliver is the whole reason the cap isn't a round number of tiles. Cut
// to exactly N tiles, the last one sits fully inside the mask and reads as a
// washed-out button — a rendering fault, not an invitation. Cut mid-tile and
// the fade does what it is for: a piece of something, cropped, which is what
// "there is more this way" actually looks like.
//
// So the cap is five tiles, the five gaps that follow them, and one fade
// width. FS_FADE_* mirror the mask widths in index.css — change them there
// and the strip stops cutting where the fade starts.
//
// On a tablet none of this would bind on its own: the bar would simply show
// all twelve, which is why the tiles carry an explicit size and the cap is
// derived from it rather than left to whatever fits.
const FS_MAX_VISIBLE = 5
const FS_GAP = 4
const FS_TILE_W = 52
const FS_TILE_H = 30
const FS_FADE_X = 34
const FS_FADE_Y = 28
const fsCap = (tile, fade) => FS_MAX_VISIBLE * tile + FS_MAX_VISIBLE * FS_GAP + fade

function Header({ compact }) {
  const { state, goHome, enterFullScreen, setView3d } = useApp()
  const { playName } = state
  // Same two-line header as every other screen: brand, title, then the
  // play's name, with Menu on the right.
  // In the landscape side panel it sits flush with the controls below it.
  // Full screen sits up here, beside Menu, rather than in a corner of the
  // court: a button on the court swallows every tap on a player standing
  // under it.
  const fsButton = (
    <div onClick={enterFullScreen} title={tx('Full screen')} aria-label={tx('Full screen')} role="button" style={{ width: 32, height: 32, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,.08)', color: '#fff', cursor: 'pointer', flex: 'none' }}><FsIcon size={16} /></div>
  )
  // 2D top view ⇄ 3D view. One button, lit while 3D is on; next to full
  // screen rather than on the court, for the same reason.
  const viewButton = webgl3dSupported() && (
    <div onClick={() => setView3d(!state.view3d)} title={tx('3D view')} aria-label={tx('3D view')} role="button" aria-pressed={state.view3d} style={{ height: 32, minWidth: 38, padding: '0 8px', boxSizing: 'border-box', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: state.view3d ? ACCENT : 'rgba(255,255,255,.08)', color: state.view3d ? '#101012' : '#fff', fontSize: 12.5, fontWeight: 700, letterSpacing: '.3px', cursor: 'pointer', flex: 'none' }}>3D</div>
  )
  return <ScreenHeader title={tx('Tactics Board')} line={playName} onClose={goHome} action={<>{viewButton}{fsButton}</>} style={compact ? { padding: '0 4px 6px' } : undefined} />
}

// Play, the steps and the scrubber share one row: the step chips sit where
// the eye already is when scrubbing, and the row they used to fill is gone.
function PlaybackBar() {
  const { state, set, togglePlay, gotoStep, addStep, nSteps } = useApp()
  const { t, playing, speed, step } = state
  const landscape = useLandscape()
  const n = nSteps()
  const editStep = playing ? Math.min(n, Math.floor(Math.max(0, Math.min(0.999999, t)) * n) + 1) : step
  const chip = (active) => ({
    minWidth: 26, height: 26, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 8, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
    background: active ? ACCENT : 'rgba(255,255,255,.06)', color: active ? '#101012' : 'rgba(255,255,255,.72)', border: '1px solid ' + (active ? ACCENT : 'rgba(255,255,255,.09)'),
  })
  return (
    <div style={{ display: 'flex', flexWrap: landscape ? 'wrap' : 'nowrap', alignItems: 'center', gap: 8, padding: landscape ? '6px 4px' : '10px 16px 6px' }}>
      <div
        onClick={togglePlay}
        style={{ width: 42, height: 42, flex: 'none', borderRadius: 99, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', ...keycap(), color: '#101012', fontSize: 17, fontWeight: 700 }}
      >
        {playing ? '❙❙' : '▶'}
      </div>
      <div style={landscape ? { display: 'flex', gap: 4, flexWrap: 'wrap', order: 3, width: '100%', justifyContent: 'center' } : { display: 'flex', gap: 4, flex: 'none', maxWidth: '45%', overflowX: 'auto' }} className={landscape ? undefined : 'scrollx'}>
        {Array.from({ length: n }, (_, i) => i + 1).map((nn) => (
          <div key={nn} onClick={() => gotoStep(nn)} style={chip(nn === editStep)}>{nn}</div>
        ))}
        <div onClick={addStep} style={{ ...chip(false), color: 'rgba(255,255,255,.78)' }}>＋</div>
      </div>
      <input type="range" min="0" max="1" step="0.002" value={t} onChange={(e) => set({ t: parseFloat(e.target.value), playing: false })} style={{ flex: 1, minWidth: 50 }} />
      <div
        onClick={() => set((s) => ({ speed: s.speed === 1 ? 1.5 : s.speed === 1.5 ? 0.5 : 1 }))}
        style={{ padding: '7px 8px', borderRadius: 8, background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: 11, fontWeight: 600, cursor: 'pointer', flex: 'none', minWidth: 32, textAlign: 'center' }}
      >
        {speed}×
      </div>
    </div>
  )
}

// The tiles of the row under the playback bar — the drawing tools in 2D, the
// camera choices in 3D — look and size alike, so the layout doesn't jump.
const tileStyle = (active, landscape) => ({
  flex: '1 1 0', minWidth: 0, minHeight: landscape ? 44 : 50, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, padding: '7px 2px', borderRadius: 12, cursor: 'pointer',
  border: '1px solid ' + (active ? ACCENT : 'rgba(255,255,255,.09)'), background: active ? ACCENT : 'rgba(255,255,255,.06)', color: active ? '#101012' : 'rgba(255,255,255,.78)',
})
const TILE_ICON = { fontSize: 15, lineHeight: '15px', height: 15, fontWeight: 700, fontFamily: COND }
const TILE_LABEL = { fontSize: 10, lineHeight: '13px', fontWeight: 600, letterSpacing: '-.1px', whiteSpace: 'nowrap' }
const tileRowStyle = (landscape, cols = 4) => (landscape ? { display: 'grid', gridTemplateColumns: 'repeat(' + cols + ', 1fr)', gap: 5 } : { display: 'flex', gap: 5 })

// The cameras of the 3D view, for the tile row and the full-screen pills:
// low on the court, high on the side line, one player (tap again for the
// next one; behind him or through his eyes), free to turn and zoom, or the
// director cutting between them.
function useCameras() {
  const { state, setCam3d, cyclePov } = useApp()
  const who = state.players.find((p) => p.id === state.povId) || state.players.find((p) => p.team === 'off')
  const playerCam = state.cam3d === 'follow' || state.cam3d === 'pov'
  return [
    { id: 'court', icon: '▤︎', label: tx('Court'), active: state.cam3d === 'court', onClick: () => setCam3d('court') },
    { id: 'tv', icon: '▭︎', label: tx('TV'), active: state.cam3d === 'tv', onClick: () => setCam3d('tv') },
    { id: 'player', icon: '◉︎', label: who ? tx('Player {0}', who.label || '') : tx('Player'), active: playerCam, onClick: cyclePov },
    { id: 'free', icon: '↻︎', label: tx('Free'), active: state.cam3d === 'free', onClick: () => setCam3d('free') },
    { id: 'director', icon: '✂︎', label: tx('Director'), active: state.cam3d === 'director', onClick: () => setCam3d('director') },
  ]
}

// In the 3D view the drawing tools do nothing, so their row becomes the
// cameras, and whether the step's paths are drawn on the floor. Back to 2D
// to change the play is the lit 3D button at the top.
function CameraRow() {
  const { state, setPaths3d } = useApp()
  const landscape = useLandscape()
  const cams = useCameras()
  const tile = (active) => tileStyle(active, landscape)
  return (
    <div style={{ padding: landscape ? '2px 4px 8px' : '2px 12px 8px' }}>
      <div style={tileRowStyle(landscape, 3)}>
        {cams.map((c) => (
          <div key={c.id} onClick={c.onClick} style={tile(c.active)} aria-pressed={c.active}>
            <div style={TILE_ICON}>{c.icon}</div><div style={TILE_LABEL}>{c.label}</div>
          </div>
        ))}
        <div onClick={() => setPaths3d(!state.paths3d)} style={tile(state.paths3d)} aria-pressed={state.paths3d}>
          <div style={TILE_ICON}>∿︎</div><div style={TILE_LABEL}>{tx('Paths')}</div>
        </div>
      </div>
    </div>
  )
}

function ToolsRow() {
  const { state, setTool } = useApp()
  const landscape = useLandscape()
  const [open, setOpen] = useState(false)
  const playerTool = PLAYER_TOOLS.find(([id]) => id === state.tool)
  const tile = (active) => tileStyle(active, landscape)
  const icon = TILE_ICON
  const label = TILE_LABEL
  const rowStyle = tileRowStyle(landscape)
  return (
    <div style={{ position: 'relative', padding: landscape ? '2px 4px 8px' : '2px 12px 8px' }}>
      {open && (
        <div style={{ position: 'absolute', left: landscape ? 4 : 12, right: landscape ? 4 : 12, bottom: '100%', marginBottom: 4, zIndex: 20, ...(landscape ? rowStyle : { display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)' }), gap: 6, padding: 8, borderRadius: 16, background: '#17171b', border: '1px solid rgba(255,255,255,.12)', boxShadow: '0 12px 30px rgba(0,0,0,.6)' }}>
          {PLAYER_TOOLS.map(([id, ic, lb]) => (
            <div key={id} onClick={() => { setTool(id); setOpen(false) }} style={tile(state.tool === id)}>
              <div style={icon}>{ic}</div><div style={label}>{lb}</div>
            </div>
          ))}
        </div>
      )}
      <div style={rowStyle}>
        {DRAW_TOOLS.map(([id, ic, lb]) => (
          <div key={id} onClick={() => { setTool(id); setOpen(false) }} style={tile(state.tool === id)}>
            <div style={icon}>{ic}</div><div style={label}>{lb}</div>
          </div>
        ))}
        <div onClick={() => setOpen((v) => !v)} style={tile(!!playerTool || open)}>
          <div style={icon}>{playerTool ? playerTool[1] : '＋︎'}</div><div style={label}>{playerTool ? playerTool[2] : txc('tool', 'Add')}</div>
        </div>
      </div>
    </div>
  )
}

// Under the court while drawing or typing a label: shape (or the label's
// text), colour, thickness or size, and which steps it shows in. It also
// opens for a note picked with the Move tool, to change or delete it.
function NoteBar({ floating }) {
  const { state, setTool, setNoteStyle, setNoteText, deleteNote, doneNotes } = useApp()
  const landscape = useLandscape()
  const { tool, notes, noteSel, noteStyle: st, step } = state
  const cur = notes.find((n) => n.id === noteSel)
  const text = tool === 'text' || (cur && cur.kind === 'text')
  const color = cur ? cur.color : st.color
  const w = cur && cur.kind !== 'text' ? cur.w : st.w
  const size = cur && cur.kind === 'text' ? cur.size : st.size
  const all = cur ? cur.step === 0 : st.all
  const inputRef = useRef(null)
  const curKind = cur ? cur.kind : null
  // after the tap that placed the label has finished — the browser would
  // otherwise move the focus away again as that tap ends
  useEffect(() => {
    if (!noteSel || curKind !== 'text') return undefined
    const id = setTimeout(() => { if (inputRef.current) inputRef.current.focus() }, 80)
    return () => clearTimeout(id)
  }, [noteSel, curKind])
  const chip = (on, extra) => ({ minWidth: 36, height: 38, padding: '0 9px', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 12, fontSize: 13, fontWeight: 700, cursor: 'pointer', flex: 'none', whiteSpace: 'nowrap', background: on ? ACCENT : 'rgba(255,255,255,.07)', color: on ? '#101012' : 'rgba(255,255,255,.85)', border: '1px solid ' + (on ? ACCENT : 'rgba(255,255,255,.1)'), ...extra })
  const lbl = { fontSize: 10, fontWeight: 700, letterSpacing: '.6px', textTransform: 'uppercase', color: 'rgba(255,255,255,.4)', flex: 'none' }
  const row = { display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }
  const done = <div onClick={doneNotes} style={chip(true, { padding: '0 14px', marginLeft: 'auto' })}>{tx('Done')}</div>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 7, padding: floating ? '10px 12px' : landscape ? '4px 4px 8px' : '4px 12px 8px', ...(floating ? { borderRadius: 16, background: 'rgba(14,14,16,.96)', border: '1px solid rgba(255,255,255,.14)', boxShadow: '0 12px 30px rgba(0,0,0,.6)' } : null) }}>
      {text ? (
        <div style={row}>
          <textarea
            ref={inputRef} rows={2} value={cur && cur.kind === 'text' ? cur.text : ''} disabled={!cur || cur.kind !== 'text'} maxLength={TEXT_MAX}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder={cur ? tx('Type the label…') : tx('Tap the court to place a label')}
            style={{ flex: 1, minWidth: 0, height: 54, boxSizing: 'border-box', resize: 'none', borderRadius: 12, border: '1px solid ' + (cur ? ACCENT : 'rgba(255,255,255,.12)'), background: 'rgba(255,255,255,.06)', color: '#fff', fontSize: 15, fontWeight: 600, lineHeight: '19px', padding: '8px 12px', outline: 'none', fontFamily: 'inherit' }}
          />
          {tool === 'text' && !cur && <div onClick={() => setTool('draw')} style={chip(false)}>✎</div>}
          {cur && <div onClick={deleteNote} aria-label={tx('Delete note')} style={chip(false, { color: '#e0806f' })}>⌫</div>}
          {done}
        </div>
      ) : (
        <div style={row}>
          {cur ? (
            <>
              <span style={lbl}>{tx('Selected')}</span>
              <div onClick={deleteNote} style={chip(false, { color: '#e0806f' })}>{tx('⌫ Delete')}</div>
            </>
          ) : (
            <>
              {NOTE_SHAPES.map(([id, ic, lb]) => (
                <div key={id} onClick={() => setNoteStyle({ shape: id })} aria-label={lb} title={lb} style={chip(st.shape === id, { minWidth: 34, padding: '0 6px', fontSize: 16 })}>{ic}</div>
              ))}
              <div onClick={() => setTool('text')} aria-label={tx('Text')} title={tx('Text')} style={chip(false, { minWidth: 34, padding: '0 6px', fontSize: 16 })}>T</div>
            </>
          )}
          {done}
        </div>
      )}
      <div style={{ ...row, justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 6 }}>
        <div style={row}>
          {NOTE_COLORS.map((c) => (
            <div key={c} onClick={() => setNoteStyle({ color: c })} aria-label={tx('Colour {0}', c)} style={{ width: 26, height: 26, borderRadius: 99, background: c, flex: 'none', cursor: 'pointer', boxSizing: 'border-box', border: color === c ? '3px solid #101012' : '2px solid rgba(255,255,255,.25)', boxShadow: color === c ? '0 0 0 2px #fff' : 'none' }} />
          ))}
        </div>
        {text ? (
          <div style={row}>
            {[[1, 'S'], [2, 'M'], [3, tx('Title')]].map(([v, lb]) => <div key={v} onClick={() => setNoteStyle({ size: v })} style={chip(size === v, { minWidth: 32, padding: '0 8px', fontSize: 12.5 })}>{lb}</div>)}
          </div>
        ) : (
          <div style={row}>
            {[1, 2].map((v) => (
              <div key={v} onClick={() => setNoteStyle({ w: v })} aria-label={v === 1 ? tx('Thin') : tx('Thick')} style={chip(w === v, { minWidth: 36, padding: '0 8px' })}>
                <div style={{ width: 20, height: v === 1 ? 2 : 5, borderRadius: 3, background: w === v ? '#101012' : '#fff' }} />
              </div>
            ))}
          </div>
        )}
        <div onClick={() => setNoteStyle({ all: !all })} style={chip(all, { fontSize: 12, padding: '0 9px' })} title={tx('Which steps show it')}>{all ? tx('All steps') : tx('Step {0}', (cur && cur.step) || step)}</div>
      </div>
    </div>
  )
}

function FooterButtons() {
  const { undo, openSave, openShare } = useApp()
  const landscape = useLandscape()
  const [more, setMore] = useState(false)
  const btn = { flex: 1, textAlign: 'center', padding: landscape ? '8px 6px' : '10px 6px', borderRadius: 12, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.85)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }
  return (
    <>
      <div style={landscape ? { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, padding: '2px 4px 0' } : { display: 'flex', gap: 6, padding: '2px 12px 0' }}>
        <div onClick={undo} style={btn}>{tx('↶ Undo')}</div>
        <div onClick={openSave} style={btn}>{tx('Save')}</div>
        <div onClick={openShare} style={btn}>{tx('Share')}</div>
        <div onClick={() => setMore(true)} style={btn}>{tx('⋯ More')}</div>
      </div>
      {more && <MoreSheet onClose={() => setMore(false)} />}
    </>
  )
}

// Everything that isn't part of drawing or showing a play, in one place.
function MoreSheet({ onClose }) {
  const { state, set, setView, setView3d, setPaths3d, setQuality3d, openSheet, enterFullScreen, toggleAutoDef, toggleHelpDef, delStep, nSteps, clearRoutes, clearNotes, resetAll, askConfirm } = useApp()
  const run = (fn) => () => { onClose(); fn() }
  const askClearRoutes = () => askConfirm({ title: tx('Clear paths'), message: tx('Clear all drawn paths for this play? Player and ball positions stay put. This can\'t be undone.'), onConfirm: clearRoutes })
  const askClearNotes = () => askConfirm({ title: tx('Clear drawings & labels'), message: tx('Remove all drawings and labels from this play? Players and paths stay. This can\'t be undone.'), onConfirm: clearNotes })
  const askResetAll = () => askConfirm({ title: tx('Reset board'), message: tx('Reset the board to its starting layout? This clears positions and paths and can\'t be undone.'), onConfirm: resetAll })
  const row = { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 12px', borderRadius: 12, background: 'rgba(255,255,255,.05)', color: '#fff', fontSize: 13.5, fontWeight: 600, cursor: 'pointer' }
  const cap = { fontSize: 10, fontWeight: 700, letterSpacing: '.7px', textTransform: 'uppercase', color: 'rgba(255,255,255,.4)', padding: '10px 4px 2px' }
  const toggle = (on) => (
    <span style={{ width: 42, height: 24, borderRadius: 99, background: on ? ACCENT : 'rgba(255,255,255,.15)', position: 'relative', flex: 'none' }}>
      <span style={{ position: 'absolute', top: 3, left: on ? 21 : 3, width: 18, height: 18, borderRadius: 99, background: '#fff' }} />
    </span>
  )
  const seg = (active, label, onClick) => (
    <div onClick={onClick} style={{ flex: 1, textAlign: 'center', padding: '8px 4px', borderRadius: 9, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', background: active ? 'rgba(255,255,255,.14)' : 'transparent', color: active ? '#fff' : 'rgba(255,255,255,.5)' }}>{label}</div>
  )
  return (
    <div onClick={onClose} style={{ position: 'absolute', inset: 0, zIndex: 80, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 520, maxHeight: '85%', overflowY: 'auto', background: '#141417', borderRadius: '22px 22px 0 0', border: '1px solid rgba(255,255,255,.1)', padding: '10px 14px calc(var(--safe-bottom) + 10px)', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ width: 40, height: 4, borderRadius: 2, background: 'rgba(255,255,255,.2)', alignSelf: 'center', margin: '2px 0 6px' }} />
        <div onClick={run(openSheet)} style={row}><span style={{ width: 20, textAlign: 'center' }}>▤</span>{tx('My plays & drills')}</div>
        <div onClick={run(enterFullScreen)} style={row}><span style={{ width: 20, textAlign: 'center' }}>⤢</span>{tx('Full screen')}</div>
        <div style={cap}>{tx('Court')}</div>
        <div style={{ display: 'flex', ...sunken(.07), borderRadius: 12, padding: 3, gap: 2 }}>
          {seg(state.view === 'half', tx('Halfcourt'), () => setView('half'))}
          {seg(state.view === 'full', tx('Fullcourt'), () => setView('full'))}
        </div>
        {webgl3dSupported() && (
          <div style={{ display: 'flex', ...sunken(.07), borderRadius: 12, padding: 3, gap: 2 }}>
            {seg(!state.view3d, tx('Top view'), () => setView3d(false))}
            {seg(state.view3d, tx('3D view'), () => setView3d(true))}
          </div>
        )}
        {state.view3d && webgl3dSupported() && (
          <div onClick={() => setPaths3d(!state.paths3d)} style={{ ...row, justifyContent: 'space-between' }}>
            <span>{tx('Show paths in 3D')}</span>
            {toggle(state.paths3d)}
          </div>
        )}
        {state.view3d && webgl3dSupported() && (
          // Chosen by hand, and remembered on the device: an old tablet needs
          // Low, a new phone or a computer runs High without a thought.
          <>
            <div style={{ display: 'flex', ...sunken(.07), borderRadius: 12, padding: 3, gap: 2 }}>
              {seg(state.quality3d === 'low', tx('Low'), () => setQuality3d('low'))}
              {seg(state.quality3d === 'medium', tx('Medium'), () => setQuality3d('medium'))}
              {seg(state.quality3d === 'high', tx('High'), () => setQuality3d('high'))}
            </div>
            <div style={{ fontSize: 11, fontWeight: 500, color: 'rgba(255,255,255,.45)', padding: '0 6px 2px' }}>{tx('3D quality — if the 3D view runs slowly on this device, choose Low')}</div>
          </>
        )}
        <div style={cap}>{tx('Defense')}</div>
        <div onClick={toggleAutoDef} style={{ ...row, justifyContent: 'space-between' }}>
          <span>{tx('Defenders follow their man')}</span>
          {toggle(state.autoDef)}
        </div>
        {state.autoDef && (
          // Off by default: plain mirroring is what most coaches expect when
          // they've placed the defense themselves.
          <div onClick={toggleHelpDef} style={{ ...row, justifyContent: 'space-between' }}>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span>{tx('Help defense')}</span>
              <span style={{ fontSize: 11, fontWeight: 500, color: 'rgba(255,255,255,.45)' }}>{tx('Sag into the lane, deny the pass, close out')}</span>
            </span>
            {toggle(state.helpDef)}
          </div>
        )}
        {state.autoDef && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px' }}>
            <span style={{ fontSize: 11, color: 'rgba(255,255,255,.5)', fontWeight: 600 }}>{tx('Tight')}</span>
            <input type="range" min="0" max="1" step="0.05" value={state.defenseDelay} onChange={(e) => set({ defenseDelay: parseFloat(e.target.value) })} style={{ flex: 1 }} />
            <span style={{ fontSize: 11, color: 'rgba(255,255,255,.5)', fontWeight: 600 }}>{tx('Loose')}</span>
          </div>
        )}
        <div style={cap}>{tx('Edit')}</div>
        {nSteps() > 1 && <div onClick={run(delStep)} style={row}><span style={{ width: 20, textAlign: 'center' }}>−</span>{tx('Delete last step')}</div>}
        <div onClick={run(askClearRoutes)} style={row}><span style={{ width: 20, textAlign: 'center' }}>⌫</span>{tx('Clear paths')}</div>
        {state.notes.length > 0 && <div onClick={run(askClearNotes)} style={row}><span style={{ width: 20, textAlign: 'center' }}>✎</span>{tx('Clear drawings & labels')}</div>}
        <div onClick={run(askResetAll)} style={{ ...row, color: '#e0806f' }}><span style={{ width: 20, textAlign: 'center' }}>↺</span>{tx('Reset board')}</div>
      </div>
    </div>
  )
}

// Full screen strips away everything but the court so a coach can prop the
// device up during a timeout — but that shouldn't mean losing the ability
// to step through the play; these mirror the step chips of the playback row in
// a compact, presentation-friendly form.
function FullScreenControls() {
  const { state, gotoStep, addStep, nSteps } = useApp()
  const { step, playing, t } = state
  const landscape = useLandscape()
  const n = nSteps()
  const editStep = playing ? Math.min(n, Math.floor(Math.max(0, Math.min(0.999999, t)) * n) + 1) : step
  const circleBtn = (disabled) => ({
    width: 44, height: 44, flex: 'none', borderRadius: 99, display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'rgba(255,255,255,.16)', color: disabled ? 'rgba(255,255,255,.3)' : '#fff', fontSize: 19, fontWeight: 700, cursor: disabled ? 'default' : 'pointer',
  })
  return (
    <div style={landscape
      ? { position: 'absolute', top: '50%', transform: 'translateY(-50%)', left: 'calc(10px + env(safe-area-inset-left, 0px))', zIndex: 60, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }
      : { position: 'absolute', bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))', left: 16, zIndex: 60, display: 'flex', alignItems: 'center', gap: 8 }}>
      <div onClick={() => editStep > 1 && gotoStep(editStep - 1)} style={circleBtn(editStep <= 1)}>‹</div>
      <div style={{ padding: '8px 4px', borderRadius: 99, background: 'rgba(255,255,255,.16)', color: '#fff', fontSize: 12.5, fontWeight: 700, minWidth: 44, textAlign: 'center' }}>{editStep} / {n}</div>
      <div onClick={() => editStep < n && gotoStep(editStep + 1)} style={circleBtn(editStep >= n)}>›</div>
      <div onClick={addStep} style={{ ...circleBtn(false), width: 38, height: 38, fontSize: 17 }}>＋</div>
    </div>
  )
}

// Full screen in 3D: the camera choice where the drawing tools would be.
function FullScreenCamera() {
  const { state, setPaths3d } = useApp()
  const landscape = useLandscape()
  const cams = useCameras()
  const pill = (active) => ({ padding: '9px 14px', borderRadius: 99, background: active ? ACCENT : 'rgba(10,10,12,.62)', color: active ? '#101012' : '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' })
  return (
    <>
      <div style={landscape
        ? { position: 'absolute', top: 'calc(64px + env(safe-area-inset-top, 0px))', right: 16, zIndex: 60, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }
        : { position: 'absolute', top: 'calc(70px + env(safe-area-inset-top, 0px))', left: 16, right: 16, zIndex: 60, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {cams.map((c) => <div key={c.id} onClick={c.onClick} style={pill(c.active)}>{c.label}</div>)}
        <div onClick={() => setPaths3d(!state.paths3d)} style={pill(state.paths3d)}>{tx('Paths')}</div>
        <EyesPill style={{ padding: '9px 14px', fontSize: 12.5 }} />
      </div>
      {/* the key to the route colours: below the buttons upright, up in the left corner when wide */}
      <RouteKey style={landscape
        ? { zIndex: 60, left: 'calc(16px + env(safe-area-inset-left, 0px))', top: 'calc(16px + env(safe-area-inset-top, 0px))', right: 200 }
        : { zIndex: 60, left: 16, right: 16, top: 'calc(162px + env(safe-area-inset-top, 0px))' }} />
    </>
  )
}

function loadToolBarPos(key) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

// The grip alone is easy to miss on a busy court background, so the bar also
// says so in words — once. Shown until a coach has actually moved it, then
// never again.
const HINT_KEY = 'tb.fsToolsHint.v1'
function loadToolBarHintSeen() {
  try {
    return localStorage.getItem(HINT_KEY) === '1'
  } catch {
    return true
  }
}

// The default (undragged) placement — a row near the top in portrait, a
// column in the landscape side margin — same spot as before this became
// draggable.
function defaultToolBarStyle(landscape) {
  return landscape
    ? { top: 'calc(64px + env(safe-area-inset-top, 0px))', bottom: 'calc(74px + env(safe-area-inset-bottom, 0px))', right: 16, left: 'auto', flexDirection: 'column' }
    : { top: 'calc(70px + env(safe-area-inset-top, 0px))', left: 16, right: 16, flexDirection: 'row' }
}

// A coach may want the tool bar somewhere the default spot doesn't suit —
// off to one side, closer to the players, out of the way of a specific
// play. Either the grip handle or a press-and-hold anywhere on the bar
// picks it up; the chosen spot is remembered per orientation (portrait/
// landscape lay out completely differently, so a spot picked in one rarely
// makes sense in the other) and restored next time full screen opens.
const HOLD_MS = 300
function FullScreenTools() {
  const { state, setTool, undo } = useApp()
  const landscape = useLandscape()
  const tools = TOOLS
  const storageKey = 'tb.fsToolsPos.' + (landscape ? 'landscape' : 'portrait') + '.v1'
  const barRef = useRef(null)
  const dragRef = useRef(null)
  const holdRef = useRef(null)
  const pressRef = useRef(null)
  // Set once a drag has happened, so the click that lands right after it
  // doesn't also switch tools; cleared on the next press.
  const draggedRef = useRef(false)
  const [pos, setPos] = useState(() => loadToolBarPos(storageKey))
  const [dragging, setDragging] = useState(false)
  const [hintSeen, setHintSeen] = useState(() => loadToolBarHintSeen())

  useEffect(() => { setPos(loadToolBarPos(storageKey)) }, [storageKey])

  const beginDrag = (clientX, clientY) => {
    const bar = barRef.current
    if (!bar) return
    const rect = bar.getBoundingClientRect()
    dragRef.current = { startX: clientX, startY: clientY, originX: rect.left, originY: rect.top }
    draggedRef.current = true
    setDragging(true)

    const onMove = (ev) => {
      const d = dragRef.current
      if (!d) return
      const bw = bar.offsetWidth
      const bh = bar.offsetHeight
      const nx = Math.max(4, Math.min(window.innerWidth - bw - 4, d.originX + (ev.clientX - d.startX)))
      const ny = Math.max(4, Math.min(window.innerHeight - bh - 4, d.originY + (ev.clientY - d.startY)))
      setPos({ x: nx, y: ny })
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      dragRef.current = null
      setDragging(false)
      setHintSeen(true)
      try { localStorage.setItem(HINT_KEY, '1') } catch { /* ignore quota errors */ }
      setPos((p) => {
        try { localStorage.setItem(storageKey, JSON.stringify(p)) } catch { /* ignore quota errors */ }
        return p
      })
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const clearHold = () => {
    if (holdRef.current) { clearTimeout(holdRef.current); holdRef.current = null }
    pressRef.current = null
  }

  const onHandleDown = (e) => {
    e.preventDefault()
    // The grip is the explicit affordance — no hold needed, and the bar's
    // own press-and-hold shouldn't arm on top of it.
    e.stopPropagation()
    beginDrag(e.clientX, e.clientY)
  }

  // Press and hold anywhere on the bar picks it up too, so the natural
  // "just grab the thing" instinct works without having to spot the grip.
  // A short tap still selects a tool, and sliding a finger before the hold
  // completes cancels it (that's a scroll, not a deliberate hold).
  const onBarDown = (e) => {
    draggedRef.current = false
    if (dragRef.current) return
    pressRef.current = { x: e.clientX, y: e.clientY }
    holdRef.current = setTimeout(() => {
      holdRef.current = null
      const p = pressRef.current
      if (!p) return
      if (navigator.vibrate) navigator.vibrate(20)
      beginDrag(p.x, p.y)
    }, HOLD_MS)
  }
  const onBarMove = (e) => {
    const p = pressRef.current
    if (!holdRef.current || !p) return
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) clearHold()
  }

  const onToolClick = (fn) => {
    if (draggedRef.current) { draggedRef.current = false; return }
    fn()
  }

  const showHint = !hintSeen && !pos

  // The bar itself no longer scrolls — only the strip inside it does. The
  // grip has to stay put, and with a dozen tiles it used to scroll out of
  // reach along with everything else.
  const wrapStyle = {
    position: 'absolute', zIndex: 60, display: 'flex', gap: FS_GAP,
    ...defaultToolBarStyle(landscape),
    ...(pos ? { top: pos.y, left: pos.x, right: 'auto', bottom: 'auto', flexDirection: landscape ? 'column' : 'row' } : null),
    alignItems: 'center', justifyContent: 'center',
    opacity: dragging ? 0.85 : 1,
    userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none',
  }

  // touchAction has to follow the scroll axis. It was hard-coded to 'pan-x'
  // for both orientations, which silently blocked the landscape column's
  // vertical scroll — invisible while six tools always fitted, not any more.
  const stripStyle = {
    display: 'flex', gap: FS_GAP,
    // Shrinks below the cap when the screen is narrower than seven tiles —
    // without this the strip held its capped width, pushed the grip off the
    // left edge of a phone and overflowed the bar in both directions.
    flex: '0 1 auto', minWidth: 0, minHeight: 0,
    flexDirection: landscape ? 'column' : 'row',
    alignItems: landscape ? 'stretch' : 'center',
    ...(landscape
      ? { maxHeight: fsCap(FS_TILE_H, FS_FADE_Y), overflowY: 'auto', overflowX: 'hidden' }
      : { maxWidth: fsCap(FS_TILE_W, FS_FADE_X), overflowX: 'auto', overflowY: 'hidden' }),
    // A press-and-hold would otherwise raise the text-selection callout on
    // touch, and scrolling would fight the drag once it has started.
    touchAction: dragging ? 'none' : landscape ? 'pan-y' : 'pan-x',
  }

  const tileStyle = (active) => ({
    flex: 'none', boxSizing: 'border-box',
    display: 'flex', flexDirection: landscape ? 'row' : 'column',
    alignItems: 'center', justifyContent: 'center', gap: landscape ? 5 : 1,
    ...(landscape ? { height: FS_TILE_H, padding: '0 9px' } : { width: FS_TILE_W, padding: '5px 2px' }),
    borderRadius: 12, cursor: 'pointer', overflow: 'hidden',
    background: active ? ACCENT : 'rgba(255,255,255,.16)', color: active ? '#101012' : '#fff',
  })

  return (
    <div
      ref={barRef} style={wrapStyle}
      onPointerDown={onBarDown} onPointerMove={onBarMove}
      onPointerUp={clearHold} onPointerCancel={clearHold} onPointerLeave={clearHold}
    >
      <div
        onPointerDown={onHandleDown}
        style={{ flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', width: landscape ? 'auto' : 18, height: landscape ? 18 : 'auto', alignSelf: 'stretch', borderRadius: 8, background: 'rgba(255,255,255,.1)', color: 'rgba(255,255,255,.6)', fontSize: 12, cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none' }}
      >
        ⠿
      </div>
      {showHint && (
        <div style={{ flex: 'none', padding: '4px 6px', borderRadius: 8, ...keycap(), color: '#101012', fontSize: 8, fontWeight: 700, letterSpacing: '.2px', whiteSpace: 'nowrap' }}>{tx('Hold to move')}</div>
      )}
      <ScrollX axis={landscape ? 'y' : 'x'} style={stripStyle}>
        {tools.map(([id, icon, label]) => {
          const active = state.tool === id
          const row = landscape
          return (
            <div key={id} onClick={() => onToolClick(() => setTool(id))} style={tileStyle(active)}>
              <div style={{ fontSize: 12.5, lineHeight: '13px', height: 13, fontWeight: 700, fontFamily: COND }}>{icon}</div>
              <div style={{ fontSize: row ? 9.5 : 8.5, lineHeight: '10px', fontWeight: 600, letterSpacing: '.1px', whiteSpace: 'nowrap' }}>{label}</div>
            </div>
          )
        })}
        <div onClick={() => onToolClick(undo)} style={tileStyle(false)}>
          <div style={{ fontSize: 12.5, lineHeight: '13px', height: 13, fontWeight: 700, fontFamily: COND }}>↺︎</div>
          <div style={{ fontSize: landscape ? 9.5 : 8.5, lineHeight: '10px', fontWeight: 600, letterSpacing: '.1px', whiteSpace: 'nowrap' }}>{tx('Undo')}</div>
        </div>
      </ScrollX>
    </div>
  )
}

// Enter and exit full screen are the same pair of arrows, pointing out and
// pointing in — drawn rather than typed, so both render the same on every
// platform and font.
function FsIcon({ exit, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {exit
        ? <><path d="M4 14h6v6M20 10h-6V4" /><path d="M14 10l7-7M3 21l7-7" /></>
        : <><path d="M15 3h6v6M9 21H3v-6" /><path d="M21 3l-7 7M3 21l7-7" /></>}
    </svg>
  )
}

export default function Board() {
  const { state, exitFullScreen, togglePlay, setView3d } = useApp()
  useBackHandler(exitFullScreen, !!state.fullScreen)
  const { fullScreen, playing, hint, boardNotice } = state
  const use3d = state.view3d && webgl3dSupported()
  // the drawing / label options replace the tool row while one of those tools (or a picked note) is in use
  const noteBarOn = !use3d && (state.tool === 'draw' || state.tool === 'text' || !!state.noteSel)
  // The hint used to hold a line of its own under the toolbar for good. Now
  // it shows over the court for a moment whenever it changes, then fades.
  const [hintOn, setHintOn] = useState(false)
  useEffect(() => {
    if (!hint) return undefined
    setHintOn(true)
    const id = setTimeout(() => setHintOn(false), 2600)
    return () => clearTimeout(id)
  }, [hint])

  const landscape = useLandscape()
  // Full screen exists to be propped up and looked at during a timeout —
  // the one place in the app where nobody is touching the device on
  // purpose, and the worst possible moment for it to lock itself.
  useWakeLock(fullScreen)

  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: landscape ? 'row' : 'column', background: '#0b0b0d', padding: fullScreen ? 0 : landscape ? 14 : 'var(--safe-top) 0 calc(var(--safe-bottom) - 4px) 0', overflow: 'hidden' }}>
      {fullScreen && (
        <>
          <div onClick={exitFullScreen} title={tx('Exit full screen')} aria-label={tx('Exit full screen')} role="button" style={{ position: 'absolute', top: 'calc(14px + env(safe-area-inset-top, 0px))', right: 14, zIndex: 60, width: 40, height: 40, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(10,10,12,.62)', color: '#fff', cursor: 'pointer' }}><FsIcon exit size={20} /></div>
          <div onClick={() => setView3d(!state.view3d)} title={tx('3D view')} aria-label={tx('3D view')} role="button" aria-pressed={use3d} style={{ position: 'absolute', top: 'calc(14px + env(safe-area-inset-top, 0px))', right: 62, zIndex: 60, display: webgl3dSupported() ? 'flex' : 'none', width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', background: use3d ? ACCENT : 'rgba(10,10,12,.62)', color: use3d ? '#101012' : '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>3D</div>
          {use3d ? <FullScreenCamera /> : <FullScreenTools />}
          {noteBarOn && <div style={{ position: 'absolute', left: 12, right: 12, bottom: 'calc(72px + env(safe-area-inset-bottom, 0px))', zIndex: 70, maxWidth: 520, margin: '0 auto' }}><NoteBar floating /></div>}
          <FullScreenControls />
          <div
            onClick={togglePlay}
            style={{
              position: 'absolute', bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))', right: 16,
              zIndex: 60, width: 46, height: 46, borderRadius: 99, display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'rgba(255,255,255,.16)', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer',
            }}
          >
            {playing ? '❙❙' : '▶'}
          </div>
        </>
      )}
      {!fullScreen && !landscape && <Header />}

      {/* In full screen the court gives up strips for its fixed buttons —
          exit and the step controls; in landscape exit and play on the right,
          the steps on the left — so no player can ever end up under one. A
          button over the court eats every tap on whoever is standing there. */}
      <div style={{ display: 'flex', flex: '1 1 0', alignSelf: 'stretch', position: 'relative', overflow: 'hidden', margin: landscape ? 0 : '0 12px', borderRadius: 18, background: '#08080a', border: '1px solid rgba(255,255,255,.1)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.07),0 8px 24px rgba(0,0,0,.5)', padding: !fullScreen ? 9 : landscape ? '9px 66px 9px 66px' : 'calc(66px + env(safe-area-inset-top, 0px)) 9px calc(70px + env(safe-area-inset-bottom, 0px))' }}>
        {use3d ? <Court3D /> : <Court />}
        {boardNotice && (
          // The outer box only centres; toast-pop animates transform, which
          // would otherwise wipe out a translateX(-50%) centring.
          <div style={{ position: 'absolute', left: 0, right: 0, top: fullScreen ? 'calc(110px + env(safe-area-inset-top, 0px))' : 16, zIndex: 61, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
          <div key={boardNotice.id} className="toast-pop" style={{ maxWidth: '90%', display: 'flex', alignItems: 'center', gap: 9, padding: '11px 16px', borderRadius: 14, background: 'rgba(14,14,16,.94)', border: '1.5px solid ' + ACCENT, boxShadow: '0 10px 30px rgba(0,0,0,.6), 0 0 24px rgba(232,177,60,.25)', color: '#fff', fontSize: 13.5, fontWeight: 600, pointerEvents: 'none' }}>
            <span style={{ width: 18, height: 18, flex: 'none', borderRadius: '50%', border: '1.5px solid ' + ACCENT, color: ACCENT, fontSize: 11, fontWeight: 800, lineHeight: '15px', textAlign: 'center' }}>i</span>
            <span>{boardNotice.text}</span>
          </div>
          </div>
        )}
        {!fullScreen && hint && (
          <div style={{ position: 'absolute', left: '50%', bottom: 16, transform: 'translateX(-50%)', maxWidth: '86%', padding: '8px 14px', borderRadius: 99, background: 'rgba(10,10,12,.78)', color: '#fff', fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', pointerEvents: 'none', opacity: hintOn ? 1 : 0, transition: 'opacity .4s' }}>{hint}</div>
        )}
      </div>

      {!fullScreen && (
        <div
          className={landscape ? 'scrollx' : undefined}
          style={landscape
            ? { display: 'flex', flexDirection: 'column', gap: 2, flex: '0 0 312px', marginLeft: 12, overflowY: 'auto' }
            : { display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 2, flex: 'none' }}
        >
          {landscape && <Header compact />}
          <PlaybackBar />
          {use3d ? <CameraRow /> : noteBarOn ? <NoteBar /> : <ToolsRow />}
          <FooterButtons />
        </div>
      )}

      <SaveModal />
      <PlaysSheet />
      <ShareModal />
    </div>
  )
}
