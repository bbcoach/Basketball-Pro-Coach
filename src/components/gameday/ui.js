import { ACCENT } from '../../state/config'
import { COND } from '../../theme'

// the small pieces of look the Game Day screens share
export const card = { borderRadius: 20, background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.08)', padding: '14px 14px' }
export const cap = { fontSize: 10.5, fontWeight: 700, letterSpacing: '.7px', textTransform: 'uppercase', color: 'rgba(255,255,255,.45)' }
export const h2 = { fontFamily: COND, fontStyle: 'italic', fontWeight: 800, fontSize: 19, color: '#fff', textTransform: 'uppercase', letterSpacing: '.4px' }
export const chip = (on, extra) => ({
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 36, padding: '0 12px', borderRadius: 12, fontSize: 13, fontWeight: 700, cursor: 'pointer', userSelect: 'none', touchAction: 'manipulation', boxSizing: 'border-box',
  background: on ? ACCENT : 'rgba(255,255,255,.07)', color: on ? '#101012' : 'rgba(255,255,255,.85)', border: '1px solid ' + (on ? ACCENT : 'rgba(255,255,255,.1)'), ...extra,
})
export const bigBtn = (enabled = true, extra) => ({
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 16, fontSize: 15, fontWeight: 800, cursor: enabled ? 'pointer' : 'default', userSelect: 'none', touchAction: 'manipulation',
  background: enabled ? ACCENT : 'rgba(255,255,255,.06)', color: enabled ? '#101012' : 'rgba(255,255,255,.3)', ...extra,
})
export const input = { height: 40, boxSizing: 'border-box', borderRadius: 12, border: '1px solid rgba(255,255,255,.12)', background: 'rgba(255,255,255,.06)', color: '#fff', fontSize: 14, fontWeight: 600, padding: '0 12px', outline: 'none', minWidth: 0 }
