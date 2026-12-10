import { useEffect, useState } from 'react'
import { useApp } from '../state/store'
import ScreenHeader from './ScreenHeader'
import { ACCENT } from '../state/config'
import { COND } from '../theme'
import { useLandscape } from '../lib/useLandscape'
import { useWakeLock } from '../lib/useWakeLock'
import { playDrillAlert, unlockDrillAlert } from '../lib/drillAlert'

// A plain score for a training game: two teams, big numbers, +1 +2 +3. No game
// to create, nothing to set up — it keeps its own little state on the device
// so it survives closing the app, and stays out of the stat tracker.
const KEY = 'tb.scoreboard.v1'
const FRESH = { a: 0, b: 0, nameA: 'Team A', nameB: 'Team B', log: [], dur: 600, left: 600, endAt: null }
const PRESETS = [5, 8, 10, 12, 15]
const mmss = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY))
    if (s && Number.isFinite(s.a) && Number.isFinite(s.b)) {
      const dur = Number.isFinite(s.dur) ? Math.max(60, Math.min(5940, s.dur)) : FRESH.dur
      return { ...FRESH, ...s, dur, left: Number.isFinite(s.left) ? Math.max(0, Math.min(dur, s.left)) : dur, endAt: Number.isFinite(s.endAt) ? s.endAt : null, log: Array.isArray(s.log) ? s.log.slice(-200) : [] }
    }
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
  const [now, setNow] = useState(() => Date.now())
  // propped up on a bench for the whole game: don't let the screen go dark
  useWakeLock(true)
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(st)) } catch { /* ignore quota errors */ }
  }, [st])

  // The clock keeps time by its end moment, not by counting ticks, so it stays right
  // when the phone sleeps or the app is closed for a minute.
  const running = st.endAt != null
  const left = running ? Math.max(0, Math.ceil((st.endAt - now) / 1000)) : st.left
  useEffect(() => {
    if (!running) return undefined
    const tick = () => setNow(Date.now())
    tick()
    const id = setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [running])
  // time is up: the buzzer, once, and the clock stops at 0:00
  useEffect(() => {
    if (running && st.endAt - now <= 0) {
      if (Date.now() - st.endAt < 5000) playDrillAlert()
      setSt((s) => ({ ...s, left: 0, endAt: null }))
    }
  }, [running, now, st.endAt])
  const start = () => { unlockDrillAlert(); setSt((s) => { const l = s.left > 0 ? s.left : s.dur; return { ...s, left: l, endAt: Date.now() + l * 1000 } }) }
  const pause = () => setSt((s) => (s.endAt == null ? s : { ...s, left: Math.max(0, Math.ceil((s.endAt - Date.now()) / 1000)), endAt: null }))
  const resetClock = () => setSt((s) => ({ ...s, left: s.dur, endAt: null }))
  const setDur = (sec) => setSt((s) => { const d = Math.max(60, Math.min(5940, sec)); return { ...s, dur: d, left: d, endAt: null } })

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
  const reset = () => askConfirm({ title: 'Reset score', message: 'Set both teams back to 0? The team names and the clock stay.', confirmLabel: 'Reset', onConfirm: () => setSt((s) => ({ ...s, a: 0, b: 0, log: [] })) })

  const foot = { flex: 1, textAlign: 'center', padding: '12px 6px', borderRadius: 14, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.85)', fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', userSelect: 'none', touchAction: 'manipulation' }
  const step = { width: 38, height: 42, flex: 'none', borderRadius: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: 20, fontWeight: 700, cursor: 'pointer', userSelect: 'none', touchAction: 'manipulation' }
  const tie = st.a === st.b
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#0b0b0d', display: 'flex', flexDirection: 'column', padding: landscape ? '10px env(safe-area-inset-right, 0px) 10px env(safe-area-inset-left, 0px)' : 'var(--safe-top) 0 calc(var(--safe-bottom) + 12px)' }}>
      <ScreenHeader title="Scoreboard" line="Quick score for training games" onClose={closeScoreboard} style={landscape ? { padding: '0 18px 6px' } : undefined} />
      <div style={{ margin: '0 14px 10px', padding: landscape ? '6px 12px' : '8px 12px 10px', borderRadius: 20, background: 'rgba(255,255,255,.04)', border: '1px solid ' + (left === 0 && !running ? '#ff5d4a' : 'rgba(255,255,255,.08)'), display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div onClick={() => !running && setDur(st.dur - 60)} aria-label="One minute less" style={{ ...step, opacity: running ? 0.3 : 1 }}>−</div>
          <div aria-label="Time left" style={{ flex: 1, minWidth: 0, textAlign: 'center', fontFamily: COND, fontWeight: 800, fontSize: landscape ? 44 : 52, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: left === 0 ? '#ff5d4a' : running && left <= 10 ? ACCENT : '#fff' }}>{mmss(left)}</div>
          <div onClick={() => !running && setDur(st.dur + 60)} aria-label="One minute more" style={{ ...step, opacity: running ? 0.3 : 1 }}>＋</div>
          <div onClick={running ? pause : start} role="button" style={{ minWidth: landscape ? 110 : 86, height: 46, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', background: running ? 'rgba(255,255,255,.1)' : ACCENT, color: running ? '#fff' : '#101012', fontSize: 15, fontWeight: 800, cursor: 'pointer', userSelect: 'none', touchAction: 'manipulation' }}>{running ? '❙❙ Pause' : left === 0 ? '▶ Restart' : left < st.dur ? '▶ Resume' : '▶ Start'}</div>
          <div onClick={resetClock} aria-label="Reset the clock" style={{ ...step, opacity: left === st.dur && !running ? 0.35 : 1 }}>↺</div>
        </div>
        {!running && (
          <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
            {PRESETS.map((m) => (
              <div key={m} onClick={() => setDur(m * 60)} style={{ padding: '5px 12px', borderRadius: 10, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', background: st.dur === m * 60 ? ACCENT : 'rgba(255,255,255,.07)', color: st.dur === m * 60 ? '#101012' : 'rgba(255,255,255,.8)' }}>{m} min</div>
            ))}
          </div>
        )}
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: landscape ? 'row' : 'column', gap: 10, padding: landscape ? '0 14px' : '0 14px' }}>
        <Panel side="a" name={st.nameA} score={st.a} lead={!tie && st.a > st.b} tie={tie} onName={(v) => setSt((s) => ({ ...s, nameA: v }))} onAdd={add('a')} landscape={landscape} />
        <Panel side="b" name={st.nameB} score={st.b} lead={!tie && st.b > st.a} tie={tie} onName={(v) => setSt((s) => ({ ...s, nameB: v }))} onAdd={add('b')} landscape={landscape} />
      </div>
      <div style={{ display: 'flex', gap: 8, padding: landscape ? '10px 14px 0' : '10px 14px 0' }}>
        <div onClick={undo} style={{ ...foot, opacity: st.log.length ? 1 : 0.4 }}>↶ Undo</div>
        <div onClick={swap} style={foot}>⇄ Swap</div>
        <div onClick={reset} style={foot}>Reset score</div>
      </div>
    </div>
  )
}
