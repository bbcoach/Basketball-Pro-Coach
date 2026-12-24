import { useApp } from '../../state/store'
import { ACCENT } from '../../state/config'
import {COND, keycap} from '../../theme'
import { useWakeLock } from '../../lib/useWakeLock'
import PlayPreview from './PlayPreview'
import { tx } from '../../lib/i18n'

export default function RunScreen() {
  const { state, planDrills, toggleRunPause, gotoDrill, stopRun } = useApp()
  const { plans, plays, runPlanId, runIdx, runLeft, runPaused } = state
  // A countdown nobody is allowed to touch is the clearest case there is:
  // paused counts too, since a coach pausing to explain something still
  // wants the clock visible when they look back at it.
  useWakeLock(!!runPlanId)
  if (!runPlanId) return null
  const plan = plans.find((x) => x.id === runPlanId)
  const list = planDrills(plan)
  const cur = list[runIdx]
  const next = list[runIdx + 1]
  const curPlay = cur && cur.playId && plays.find((p) => p.id === cur.playId)
  const m = Math.floor(runLeft / 60)
  const sec = runLeft % 60
  const clock = m + ':' + (sec < 10 ? '0' + sec : sec)
  const clockColor = runLeft === 0 ? '#c0392b' : runLeft <= 30 ? ACCENT : '#fff'

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 99, background: '#08080a', display: 'flex', flexDirection: 'column', padding: 'calc(var(--safe-top) + 4px) 24px calc(var(--safe-bottom) + 6px)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.8px', textTransform: 'uppercase', color: ACCENT }}>{plan ? plan.name + ' · ' + (runIdx + 1) + '/' + list.length : ''}</div>
        <div onClick={stopRun} style={{ padding: '7px 12px', borderRadius: 12, background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>{tx('Exit')}</div>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, textAlign: 'center', overflowY: 'auto', padding: '10px 0' }}>
        <div style={{ fontFamily: COND, fontStyle: 'italic', fontWeight: 800, fontSize: 30, lineHeight: 1.05, color: '#fff', textTransform: 'uppercase' }}>{cur ? cur.name : ''}</div>
        <div style={{ fontSize: 12.5, fontWeight: 600, color: 'rgba(255,255,255,.5)', letterSpacing: '.4px', textTransform: 'uppercase' }}>{cur ? (cur.min || 0) + ' min' : ''}</div>
        <div style={{ fontFamily: COND, fontWeight: 700, fontSize: 74, lineHeight: 1, color: clockColor, marginTop: 6 }}>{clock}</div>
        {cur && cur.desc && <div style={{ fontSize: 13, color: 'rgba(255,255,255,.6)', lineHeight: 1.5, maxWidth: 320 }}>{cur.desc}</div>}
        {curPlay && (
          <div style={{ width: 130, aspectRatio: curPlay.view === 'full' ? '1500/2800' : '1500/1400', borderRadius: 12, overflow: 'hidden', background: '#8a5e34', marginTop: 4 }}>
            <PlayPreview play={curPlay} />
          </div>
        )}
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,.42)' }}>{next ? tx('Next: {0} · {1} min', next.name, next.min || 0) : tx('Last drill of the session')}</div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <div onClick={toggleRunPause} style={{ flex: 1, textAlign: 'center', padding: 14, borderRadius: 12, background: 'rgba(255,255,255,.09)', color: '#fff', fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>{runPaused ? tx('Resume') : tx('Pause')}</div>
        <div onClick={() => gotoDrill(runIdx + 1)} style={{ flex: 1, textAlign: 'center', padding: 14, borderRadius: 12, ...keycap(), color: '#101012', fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>{tx('Next drill')}</div>
      </div>
    </div>
  )
}
