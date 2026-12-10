import { useEffect, useState } from 'react'
import { useApp } from '../state/store'
import ScreenHeader from './ScreenHeader'
import { ACCENT } from '../state/config'
import { COND } from '../theme'
import { useLandscape } from '../lib/useLandscape'
import { useWakeLock } from '../lib/useWakeLock'

// A plain score for a training game: two teams, big numbers, +1 +2 +3. No game
// to create, nothing to set up — it keeps its own little state on the device
// so it survives closing the app, and stays out of the stat tracker.
const KEY = 'tb.scoreboard.v1'
const FRESH = { a: 0, b: 0, nameA: 'Team A', nameB: 'Team B', log: [] }

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY))
    if (s && Number.isFinite(s.a) && Number.isFinite(s.b)) return { ...FRESH, ...s, log: Array.isArray(s.log) ? s.log.slice(-200) : [] }
  } catch { /* nothing saved yet, or unreadable */ }
  return FRESH
}

function Panel({ side, name, score, lead, tie, onName, onAdd, landscape }) {
  const mine = side === 'a' ? ACCENT : '#e9eaee'
  const chip = (big) => ({
    flex: big ? 1.4 : 1, minHeight: big ? 64 : 52, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: big ? mine : 'rgba(255,255,255,.08)', color: big ? '#101012' : '#fff', fontFamily: COND, fontSize: big ? 30 : 24, fontWeight: 800,
    cursor: 'pointer', userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'manipulation', border: '1px solid ' + (big ? mine : 'rgba(255,255,255,.1)'),
  })
  return (
    <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10, padding: landscape ? '10px 12px' : '8px 14px 12px', borderRadius: 22, background: 'rgba(255,255,255,.04)', border: '2px solid ' + (lead ? mine : 'rgba(255,255,255,.08)'), boxSizing: 'border-box' }}>
      <input
        value={name} maxLength={14} onChange={(e) => onName(e.target.value)} onFocus={(e) => e.target.select()} aria-label={'Name of ' + (side === 'a' ? 'team A' : 'team B')}
        style={{ background: 'transparent', border: 'none', outline: 'none', textAlign: 'center', color: mine, fontFamily: COND, fontStyle: 'italic', fontWeight: 800, fontSize: 24, letterSpacing: '.5px', textTransform: 'uppercase', padding: 0, width: '100%' }}
      />
      <div
        onClick={() => onAdd(1)} role="button" aria-label={'Score of ' + name}
        style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: COND, fontWeight: 800, lineHeight: 1, fontSize: landscape ? 'min(34vh, 24vw)' : 'min(22vh, 40vw)', color: tie || lead ? '#fff' : 'rgba(255,255,255,.62)', fontVariantNumeric: 'tabular-nums', cursor: 'pointer', userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'manipulation' }}
      >
        {score}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <div onClick={() => onAdd(-1)} aria-label="Minus one" style={{ ...chip(false), flex: 0.8 }}>−1</div>
        <div onClick={() => onAdd(1)} style={chip(true)}>+1</div>
        <div onClick={() => onAdd(2)} style={chip(false)}>+2</div>
        <div onClick={() => onAdd(3)} style={chip(false)}>+3</div>
      </div>
    </div>
  )
}

export default function Scoreboard() {
  const { closeScoreboard, askConfirm } = useApp()
  const landscape = useLandscape()
  const [st, setSt] = useState(load)
  // propped up on a bench for the whole game: don't let the screen go dark
  useWakeLock(true)
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(st)) } catch { /* ignore quota errors */ }
  }, [st])

  const add = (side) => (n) => setSt((s) => {
    const next = Math.max(0, s[side] + n)
    const d = next - s[side]
    if (!d) return s
    return { ...s, [side]: next, log: s.log.concat([{ s: side, d }]).slice(-200) }
  })
  const undo = () => setSt((s) => {
    const last = s.log[s.log.length - 1]
    if (!last) return s
    return { ...s, [last.s]: Math.max(0, s[last.s] - last.d), log: s.log.slice(0, -1) }
  })
  const swap = () => setSt((s) => ({ ...s, a: s.b, b: s.a, nameA: s.nameB, nameB: s.nameA, log: s.log.map((e) => ({ ...e, s: e.s === 'a' ? 'b' : 'a' })) }))
  const reset = () => askConfirm({ title: 'Reset score', message: 'Set both teams back to 0? The team names stay.', confirmLabel: 'Reset', onConfirm: () => setSt((s) => ({ ...s, a: 0, b: 0, log: [] })) })

  const foot = { flex: 1, textAlign: 'center', padding: '12px 6px', borderRadius: 14, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.85)', fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', userSelect: 'none', touchAction: 'manipulation' }
  const tie = st.a === st.b
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#0b0b0d', display: 'flex', flexDirection: 'column', padding: landscape ? '10px env(safe-area-inset-right, 0px) 10px env(safe-area-inset-left, 0px)' : 'var(--safe-top) 0 calc(var(--safe-bottom) + 12px)' }}>
      <ScreenHeader title="Scoreboard" line="Quick score for training games" onClose={closeScoreboard} style={landscape ? { padding: '0 18px 6px' } : undefined} />
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: landscape ? 'row' : 'column', gap: 10, padding: landscape ? '0 14px' : '0 14px' }}>
        <Panel side="a" name={st.nameA} score={st.a} lead={!tie && st.a > st.b} tie={tie} onName={(v) => setSt((s) => ({ ...s, nameA: v }))} onAdd={add('a')} landscape={landscape} />
        <Panel side="b" name={st.nameB} score={st.b} lead={!tie && st.b > st.a} tie={tie} onName={(v) => setSt((s) => ({ ...s, nameB: v }))} onAdd={add('b')} landscape={landscape} />
      </div>
      <div style={{ display: 'flex', gap: 8, padding: landscape ? '10px 14px 0' : '10px 14px 0' }}>
        <div onClick={undo} style={{ ...foot, opacity: st.log.length ? 1 : 0.4 }}>↶ Undo</div>
        <div onClick={swap} style={foot}>⇄ Swap</div>
        <div onClick={reset} style={foot}>Reset</div>
      </div>
    </div>
  )
}
