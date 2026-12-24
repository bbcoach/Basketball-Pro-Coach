import { useEffect, useRef, useState } from 'react'
import { useApp } from '../state/store'
import { downloadBackup, parseBackup, applyBackup } from '../lib/backup'
import { keycap } from '../theme'
import { STORAGE_LIMIT, persistenceState, requestPersistence, storageUsage } from '../lib/storage'
import { BackHandler } from '../lib/backNav'
import { tx, locale } from '../lib/i18n'

export default function BackupModal() {
  const { state, closeBackup } = useApp()
  const fileRef = useRef(null)
  const [pending, setPending] = useState(null)
  const [status, setStatus] = useState(null)
  const [persist, setPersist] = useState(null) // 'persisted' | 'not' | 'unsupported'
  useEffect(() => { if (state.backupOpen) persistenceState().then(setPersist) }, [state.backupOpen])

  if (!state.backupOpen) return null

  const used = storageUsage()
  const share = Math.min(1, used / STORAGE_LIMIT)
  const mb = (b) => (b / 1048576).toFixed(b < 1048576 ? 2 : 1) + ' MB'
  const keep = async () => {
    const ok = await requestPersistence()
    setPersist(ok ? 'persisted' : 'not')
    if (!ok) setStatus({ ok: false, text: tx('The browser didn\'t allow it. Installing the app on the Home Screen helps; backup files are the safe way either way.') })
  }

  const close = () => { setPending(null); setStatus(null); closeBackup() }

  const doExport = () => {
    try {
      downloadBackup()
      setStatus({ ok: true, text: tx('Backup file saved.') })
    } catch {
      setStatus({ ok: false, text: tx('Could not create the backup file.') })
    }
  }

  const pickFile = () => { setStatus(null); fileRef.current?.click() }

  const onFile = async (e) => {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      setPending(parseBackup(text))
    } catch (err) {
      setStatus({ ok: false, text: err.message })
    }
  }

  const confirmRestore = () => {
    try { applyBackup(pending) } catch (err) { setPending(null); setStatus({ ok: false, text: err.message }); return }
    setStatus({ ok: true, text: tx('Restored — reloading…') })
    setTimeout(() => window.location.reload(), 500)
  }

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 99, background: 'rgba(6,6,8,.76)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 26 }}>
      <BackHandler onBack={close} />
      <div style={{ width: '100%', maxWidth: 340, background: '#141417', border: '1px solid rgba(255,255,255,.11)', borderRadius: 18, padding: 18 }}>
        <div style={{ fontFamily: "'Barlow Condensed',sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 19, color: '#fff', textTransform: 'uppercase', letterSpacing: '.4px' }}>{tx('Backup')}</div>

        {pending ? (
          <>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,.5)', margin: '6px 0 16px', lineHeight: 1.5 }}>{tx('Backup from {0} · {1} {1|team|teams}. This replaces everything currently on this device — it can\'t be undone.', pending.exportedAt ? new Date(pending.exportedAt).toLocaleString(locale) : tx('an unknown date'), pending.teamCount)}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div onClick={confirmRestore} style={{ padding: 11, borderRadius: 12, background: '#c0392b', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', textAlign: 'center' }}>{tx('Replace everything')}</div>
              <div onClick={() => setPending(null)} style={{ padding: 10, borderRadius: 12, color: 'rgba(255,255,255,.55)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', textAlign: 'center' }}>{tx('Cancel')}</div>
            </div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,.5)', margin: '6px 0 16px', lineHeight: 1.5 }}>{tx('Everything lives only on this device. Save a backup file now and then, so a lost phone or a cleared browser doesn\'t mean starting over.')}</div>
            <div style={{ marginBottom: 14, padding: '10px 12px', borderRadius: 12, background: 'rgba(255,255,255,.05)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'rgba(255,255,255,.7)', fontWeight: 600 }}>
                <span>{tx('Storage used')}</span><span>{tx('{0} of about {1}', mb(used), mb(STORAGE_LIMIT))}</span>
              </div>
              <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,.1)', marginTop: 6, overflow: 'hidden' }}>
                <div style={{ width: Math.max(2, share * 100) + '%', height: '100%', background: share > 0.8 ? '#d9843c' : '#5bbf72' }} />
              </div>
              {share > 0.8 && <div style={{ fontSize: 11.5, color: '#d9843c', marginTop: 6, lineHeight: 1.4 }}>{tx('Almost full. Save a backup, then remove old plays or player photos you no longer need.')}</div>}
              {persist === 'persisted' && <div style={{ fontSize: 11.5, color: '#5bbf72', marginTop: 8, lineHeight: 1.4 }}>{tx('✓ Kept permanently: the browser won\'t delete it to free up space.')}</div>}
              {persist === 'not' && (
                <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.65)', marginTop: 8, lineHeight: 1.4 }}>{tx('The browser may delete this data when space runs low.{0}', ' ')}
                  <span onClick={keep} role="button" style={{ color: '#e8b13c', fontWeight: 700, cursor: 'pointer' }}>{tx('Keep it permanently')}</span>
                </div>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div onClick={doExport} style={{ padding: 11, borderRadius: 12, ...keycap(), color: '#101012', fontSize: 13, fontWeight: 700, cursor: 'pointer', textAlign: 'center' }}>{tx('Save backup file')}</div>
              <div onClick={pickFile} style={{ padding: 11, borderRadius: 12, background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', textAlign: 'center' }}>{tx('Restore from file…')}</div>
              <input ref={fileRef} type="file" accept="application/json" onChange={onFile} style={{ display: 'none' }} />
              {status && <div style={{ fontSize: 11.5, color: status.ok ? '#5bbf72' : '#d9843c', textAlign: 'center', lineHeight: 1.4, padding: '2px 4px' }}>{status.text}</div>}
              <div onClick={close} style={{ padding: 10, borderRadius: 12, color: 'rgba(255,255,255,.55)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', textAlign: 'center' }}>{tx('Close')}</div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
