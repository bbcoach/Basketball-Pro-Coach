import { TEAM_NAME } from '../state/config'
import { COND, goldText } from '../theme'
import { useBackHandler } from '../lib/backNav'
import Logo from './Logo'
import { tx } from '../lib/i18n'

// `action` is an optional extra button shown left of Menu.
export default function ScreenHeader({ title, line, onClose, closeLabel = tx('Menu'), style, action }) {
  // the system back gesture does what this header's own button does
  useBackHandler(onClose)
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, padding: '0 18px 10px', ...style }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <div onClick={onClose} style={{ cursor: 'pointer' }}>
          <Logo size={30} iconSize={22} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <div className="sh-brand" style={{ fontFamily: COND, fontStyle: 'italic', fontWeight: 800, fontSize: 15, lineHeight: 1.04, ...goldText, textTransform: 'uppercase', letterSpacing: '.5px' }}>{TEAM_NAME}</div>
          <div className="sh-title" style={{ fontFamily: COND, fontStyle: 'italic', fontWeight: 800, fontSize: 22, lineHeight: 1.04, color: '#fff', textTransform: 'uppercase', letterSpacing: '.4px', marginTop: 1 }}>{title}</div>
          {line && <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.45)', marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{line}</div>}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
        {action}
        <div onClick={onClose} style={{ padding: '7px 12px', borderRadius: 12, background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', flex: 'none' }}>{closeLabel}</div>
      </div>
    </div>
  )
}
