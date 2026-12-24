import { useEffect, useState } from 'react'
import { useApp } from '../../state/store'
import { ScoreSurface } from './ScoreSurface'
import { saveJsonItem } from '../../lib/storage'
import { tx } from '../../lib/i18n'

// A plain score for a training game: two teams, big numbers, +1 +2 +3, a clock.
// No game to create, nothing to set up — it keeps its own little state on the
// device so it survives closing the app, and stays out of the stat tracker.
const KEY = 'tb.scoreboard.v1'
const FRESH = { a: 0, b: 0, nameA: tx('Team A'), nameB: tx('Team B'), log: [], dur: 600, left: 600, endAt: null }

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

export default function QuickScore() {
  const { askConfirm } = useApp()
  const [st, setSt] = useState(load)
  useEffect(() => {
    saveJsonItem(KEY, st)
  }, [st])
  const swap = () => setSt((s) => ({ ...s, a: s.b, b: s.a, nameA: s.nameB, nameB: s.nameA, log: s.log.map((e) => ({ ...e, s: e.s === 'a' ? 'b' : 'a' })) }))
  const reset = () => askConfirm({ title: tx('Reset score'), message: tx('Set both teams back to 0? The team names and the clock stay.'), confirmLabel: tx('Reset'), onConfirm: () => setSt((s) => ({ ...s, a: 0, b: 0, log: [] })) })
  return <ScoreSurface st={st} setSt={setSt} editNames actions={[{ label: tx('⇄ Swap'), short: '⇄', aria: tx('Swap sides'), onClick: swap }, { label: tx('Reset score'), short: tx('Reset'), aria: tx('Reset score'), onClick: reset }]} />
}
