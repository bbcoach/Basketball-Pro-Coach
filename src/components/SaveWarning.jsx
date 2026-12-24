import { useEffect, useState } from 'react'
import { useApp } from '../state/store'
import { onSaveFailure } from '../lib/storage'
import { tx } from '../lib/i18n'

// Shown when a save on this device failed (its storage is full): the screen
// still shows the change, but it would be gone after a reload. Stays until
// the coach closes it, and comes back on the next failure.
export default function SaveWarning() {
  const { openBackup } = useApp()
  const [failed, setFailed] = useState(false)
  useEffect(() => onSaveFailure(() => setFailed(true)), [])
  if (!failed) return null
  return (
    <div role="alert" style={{ position: 'fixed', left: 0, right: 0, top: 0, zIndex: 1000, padding: 'calc(env(safe-area-inset-top, 0px) + 8px) 12px 8px', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <div style={{ pointerEvents: 'auto', width: '100%', maxWidth: 520, display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 14, background: '#5c1d17', border: '1px solid #c0392b', boxShadow: '0 10px 30px rgba(0,0,0,.5)', color: '#fff' }}>
        <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, lineHeight: 1.4 }}>
          <div style={{ fontWeight: 800 }}>{tx('Couldn\'t save on this device')}</div>
          <div style={{ color: 'rgba(255,255,255,.85)' }}>{tx('The storage is full, so your last change may be lost after a reload. Save a backup now.')}</div>
        </div>
        <div onClick={() => { setFailed(false); openBackup() }} role="button" style={{ flex: 'none', padding: '8px 12px', borderRadius: 10, background: '#fff', color: '#5c1d17', fontSize: 12.5, fontWeight: 800, cursor: 'pointer' }}>{tx('Backup')}</div>
        <div onClick={() => setFailed(false)} role="button" aria-label={tx('Close')} style={{ flex: 'none', padding: '4px 6px', fontSize: 16, color: 'rgba(255,255,255,.8)', cursor: 'pointer' }}>✕</div>
      </div>
    </div>
  )
}
