import { useApp } from '../state/store'
import { raised } from '../theme'
import { ACCENT } from '../state/config'
import { tx } from '../lib/i18n'

// The roster lives in one place, Teams & roster. Attendance and the stat
// tracker only show it, with this row as the way to change it: it opens the
// active team there, and back returns here.
export default function RosterLink({ from, coaches = false, style }) {
  const { state, openRoster } = useApp()
  const n = state.roster.length
  const c = (state.coaches || []).length
  const text = tx('{0} {0|player|players}', n) + (coaches && c ? ' · ' + tx('{0} {0|coach|coaches}', c) : '')
  return (
    <div onClick={() => openRoster(from)} style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, cursor: 'pointer', ...raised(.04, .07), ...style }}>
      <div style={{ fontSize: 14, color: ACCENT, flex: 'none' }}>☰</div>
      <div style={{ flex: 1, minWidth: 0, fontSize: 12, color: 'rgba(255,255,255,.6)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        <span style={{ fontWeight: 700, color: '#fff' }}>{tx('Roster')}</span> · {text}
      </div>
      <div style={{ flex: 'none', fontSize: 12, fontWeight: 700, color: ACCENT }}>{tx('Edit roster ›')}</div>
    </div>
  )
}
