import { useEffect, useState } from 'react'
import { ACCENT } from '../../state/config'
import { COND } from '../../theme'
import { useLandscape } from '../../lib/useLandscape'
import { playDrillAlert, unlockDrillAlert } from '../../lib/drillAlert'
import { tx } from '../../lib/i18n'

// The score and the clock of one game: two big counters (+1 +2 +3 −1) and a
// countdown. Used for the quick score and for every match of a tournament;
// what it shows lives in `st` and is changed through `setSt` (a state setter),
// so whoever uses it decides where it is kept.
//   st: { a, b, nameA, nameB, subA?, subB?, log, dur, left, endAt }
//   actions: extra buttons under it, [{ label, aria, onClick, primary }]
export const mmss = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')

function Panel({ side, name, sub, score, lead, tie, onName, onAdd, landscape }) {
  const mine = side === 'a' ? ACCENT : '#e9eaee'
  const chip = (big) => ({
    flex: big ? 1.4 : 1, minWidth: 0, minHeight: landscape ? (big ? 54 : 46) : big ? 64 : 52, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: big ? mine : 'rgba(255,255,255,.08)', color: big ? '#101012' : '#fff', fontFamily: COND, fontSize: landscape ? (big ? 'clamp(17px, 2.6vw, 28px)' : 'clamp(14px, 2.1vw, 22px)') : big ? 30 : 24, fontWeight: 800,
    cursor: 'pointer', userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'manipulation', border: '1px solid ' + (big ? mine : 'rgba(255,255,255,.1)'),
  })
  const nameStyle = { textAlign: 'center', color: mine, fontFamily: COND, fontStyle: 'italic', fontWeight: 800, fontSize: landscape ? 21 : 24, letterSpacing: '.5px', textTransform: 'uppercase', flex: 'none' }
  return (
    <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: landscape ? 6 : 10, padding: landscape ? '8px 10px 10px' : '8px 14px 12px', borderRadius: 22, background: 'rgba(255,255,255,.04)', border: '2px solid ' + (lead ? mine : 'rgba(255,255,255,.08)'), boxSizing: 'border-box' }}>
      {onName ? (
        <input
          value={name} maxLength={14} onChange={(e) => onName(e.target.value)} onFocus={(e) => e.target.select()} aria-label={tx('Name of {0}', side === 'a' ? tx('team A') : tx('team B'))}
          style={{ ...nameStyle, background: 'transparent', border: 'none', outline: 'none', padding: 0, width: '100%' }}
        />
      ) : (
        <div aria-label={tx('Name of {0}', side === 'a' ? tx('team A') : tx('team B'))} style={{ ...nameStyle, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</div>
      )}
      {sub ? <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.55)', marginTop: -4, flex: 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</div> : null}
      <div
        onClick={() => onAdd(1)} role="button" aria-label={tx('Score of {0}', name)} className="sb-score"
        style={{ flex: 1, minHeight: 0, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: COND, fontWeight: 800, lineHeight: 1, color: tie || lead ? '#fff' : 'rgba(255,255,255,.62)', fontVariantNumeric: 'tabular-nums', cursor: 'pointer', userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'manipulation', overflow: 'hidden' }}
      >
        <span className="sb-num">{score}</span>
      </div>
      <div style={{ display: 'flex', gap: landscape ? 5 : 8 }}>
        <div onClick={() => onAdd(-1)} aria-label={tx('Minus one')} style={{ ...chip(false), flex: 0.8 }}>−1</div>
        <div onClick={() => onAdd(1)} style={chip(true)}>+1</div>
        <div onClick={() => onAdd(2)} style={chip(false)}>+2</div>
        <div onClick={() => onAdd(3)} style={chip(false)}>+3</div>
      </div>
    </div>
  )
}

export function ScoreSurface({ st, setSt, editNames, actions = [] }) {
  const landscape = useLandscape()
  const [now, setNow] = useState(() => Date.now())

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
  }, [running, now, st.endAt, setSt])
  const start = () => { unlockDrillAlert(); setSt((s) => { const l = s.left > 0 ? s.left : s.dur; return { ...s, left: l, endAt: Date.now() + l * 1000 } }) }
  const pause = () => setSt((s) => (s.endAt == null ? s : { ...s, left: Math.max(0, Math.ceil((s.endAt - Date.now()) / 1000)), endAt: null }))
  const resetClock = () => setSt((s) => ({ ...s, left: s.dur, endAt: null }))
  const setDur = (sec) => setSt((s) => { const d = Math.max(60, Math.min(5940, sec)); return { ...s, dur: d, left: d, endAt: null } })

  const add = (side) => (n) => setSt((s) => {
    const next = Math.max(0, s[side] + n)
    const d = next - s[side]
    if (!d) return s
    return { ...s, [side]: next, log: (s.log || []).concat([{ s: side, d }]).slice(-200) }
  })
  const undo = () => setSt((s) => {
    const last = (s.log || [])[(s.log || []).length - 1]
    if (!last) return s
    return { ...s, [last.s]: Math.max(0, s[last.s] - last.d), log: s.log.slice(0, -1) }
  })

  const foot = { flex: 1, textAlign: 'center', padding: '12px 6px', borderRadius: 14, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.85)', fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', userSelect: 'none', touchAction: 'manipulation' }
  const step = { width: 38, height: 42, flex: 'none', borderRadius: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: 20, fontWeight: 700, cursor: 'pointer', userSelect: 'none', touchAction: 'manipulation' }
  const tie = st.a === st.b
  const onNameA = editNames ? (v) => setSt((x) => ({ ...x, nameA: v })) : null
  const onNameB = editNames ? (v) => setSt((x) => ({ ...x, nameB: v })) : null
  const panelA = <Panel side="a" name={st.nameA} sub={st.subA} score={st.a} lead={!tie && st.a > st.b} tie={tie} onName={onNameA} onAdd={add('a')} landscape={landscape} />
  const panelB = <Panel side="b" name={st.nameB} sub={st.subB} score={st.b} lead={!tie && st.b > st.a} tie={tie} onName={onNameB} onAdd={add('b')} landscape={landscape} />
  const timeEl = <div aria-label={tx('Time left')} style={{ textAlign: 'center', fontFamily: COND, fontWeight: 800, fontSize: landscape ? 60 : 68, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: left === 0 ? '#ff5d4a' : running && left <= 10 ? ACCENT : '#fff' }}>{mmss(left)}</div>
  const startBtn = (
    <div onClick={running ? pause : start} role="button" style={{ flex: 1, height: 46, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', background: running ? 'rgba(255,255,255,.1)' : ACCENT, color: running ? '#fff' : '#101012', fontSize: 15, fontWeight: 800, cursor: 'pointer', userSelect: 'none', touchAction: 'manipulation' }}>{running ? tx('❙❙ Pause') : left === 0 ? tx('▶ Restart') : left < st.dur ? tx('▶ Resume') : tx('▶ Start')}</div>
  )
  const small = landscape ? { flex: 1, width: 'auto' } : null
  const minus = <div onClick={() => !running && setDur(st.dur - 60)} aria-label={tx('One minute less')} style={{ ...step, opacity: running ? 0.3 : 1, ...small }}>−</div>
  const plus = <div onClick={() => !running && setDur(st.dur + 60)} aria-label={tx('One minute more')} style={{ ...step, opacity: running ? 0.3 : 1, ...small }}>＋</div>
  const clockReset = <div onClick={resetClock} aria-label={tx('Reset the clock')} style={{ ...step, opacity: left === st.dur && !running ? 0.35 : 1, ...small }}>↺</div>
  const clockBox = { padding: landscape ? '10px 10px 12px' : '10px 12px 12px', borderRadius: 20, background: 'rgba(255,255,255,.04)', border: '1px solid ' + (left === 0 && !running ? '#ff5d4a' : 'rgba(255,255,255,.08)'), display: 'flex', flexDirection: 'column', gap: 8 }
  const btn = (a, i, compact) => (
    <div key={i} onClick={a.onClick} aria-label={a.aria || a.label} style={{ ...foot, ...(compact ? { padding: '10px 4px', fontSize: 13 } : null), ...(a.primary ? { background: ACCENT, color: '#101012', fontWeight: 800, flex: 1.6 } : null) }}>{compact ? (a.short || a.label) : a.label}</div>
  )
  const undoBtn = (compact) => <div key="undo" onClick={undo} aria-label={tx('Undo')} style={{ ...foot, ...(compact ? { flex: 0.8, padding: '10px 4px', fontSize: 13 } : null), opacity: (st.log || []).length ? 1 : 0.4 }}>{tx('↶ Undo')}</div>

  if (landscape) {
    // wide: the clock sits in the middle between the two teams, with the controls under it
    return (
      <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: 10, padding: '0 14px' }}>
        {panelA}
        <div style={{ flex: 'none', width: 'clamp(176px, 28vw, 250px)', display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0, justifyContent: 'center' }}>
          <div style={clockBox}>
            {timeEl}
            <div style={{ display: 'flex', gap: 6 }}>{minus}{plus}{clockReset}</div>
            <div style={{ display: 'flex' }}>{startBtn}</div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>{undoBtn(true)}{actions.map((a, i) => btn(a, i, true))}</div>
        </div>
        {panelB}
      </div>
    )
  }
  return (
    <>
      <div style={{ ...clockBox, margin: '0 14px 10px' }}>
        {timeEl}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{minus}{startBtn}{plus}{clockReset}</div>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10, padding: '0 14px' }}>
        {panelA}
        {panelB}
      </div>
      <div style={{ display: 'flex', gap: 8, padding: '10px 14px 0' }}>{undoBtn(false)}{actions.map((a, i) => btn(a, i, false))}</div>
    </>
  )
}
