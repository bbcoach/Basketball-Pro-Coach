import { useApp } from '../state/store'
import { ACCENT } from '../state/config'
import { COND, keycap, field } from '../theme'
import { download } from '../lib/download'
import { BackHandler } from '../lib/backNav'
import { tx } from '../lib/i18n'

export default function ShareCodeModal() {
  const { state, closeShareCode, showToast } = useApp()
  const shareCode = state.shareCode
  if (!shareCode) return null
  const { title, code } = shareCode

  // navigator.share hands the raw text straight to Messages/WhatsApp/Mail/
  // AirDrop/Notes — no manual copy-paste step where a "smart" quote or a
  // soft-wrapped line break can sneak into the code (exactly what corrupted
  // a pasted code once already). Copy/Save-as-file stay as fallbacks for
  // browsers without the Web Share API (mainly desktop).
  const canNativeShare = typeof navigator.share === 'function'
  const nativeShare = async () => {
    try {
      await navigator.share({ title: tx('Basketball Pro Coach — {0}', title), text: code })
    } catch (err) {
      if (err && err.name !== 'AbortError') showToast(tx('Could not open the share sheet'))
    }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      showToast(tx('Code copied'))
    } catch {
      showToast(tx('Could not copy — select the code manually'))
    }
  }
  const saveFile = () => {
    const slug = title.replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/(^-|-$)/g, '') || 'share'
    download(new Blob([code], { type: 'text/plain' }), slug + '.bpc.txt')
    showToast(tx('File saved'))
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 998, background: 'rgba(6,6,8,.74)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 22 }}>
      <BackHandler onBack={closeShareCode} />
      <div style={{ width: '100%', maxWidth: 340, background: '#141417', border: '1px solid rgba(255,255,255,.11)', borderRadius: 18, padding: 18, boxShadow: '0 24px 60px rgba(0,0,0,.6)' }}>
        <div style={{ fontFamily: COND, fontStyle: 'italic', fontWeight: 800, fontSize: 19, color: '#fff', textTransform: 'uppercase', letterSpacing: '.4px' }}>{tx('Share “{0}”', title)}</div>
        <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.45)', margin: '4px 0 12px' }}>{tx('Send this code to another coach — they paste it into "Import" on their device.')}</div>
        <textarea
          readOnly value={code} rows={4} onFocus={(e) => e.target.select()}
          style={{ width: '100%', ...field(), marginBottom: 10, color: 'rgba(255,255,255,.7)', fontSize: 11, fontFamily: 'monospace', resize: 'none' }}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {canNativeShare && <div onClick={nativeShare} style={{ padding: 12, borderRadius: 12, ...keycap(), color: '#101012', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', textAlign: 'center' }}>{tx('Share…')}</div>}
          <div onClick={copy} style={{ padding: 12, borderRadius: 12, background: canNativeShare ? 'rgba(255,255,255,.09)' : ACCENT, color: canNativeShare ? '#fff' : '#101012', fontSize: 13.5, fontWeight: canNativeShare ? 600 : 700, cursor: 'pointer', textAlign: 'center' }}>{tx('Copy code')}</div>
          <div onClick={saveFile} style={{ padding: 12, borderRadius: 12, background: 'rgba(255,255,255,.09)', color: '#fff', fontSize: 13.5, fontWeight: 600, cursor: 'pointer', textAlign: 'center' }}>{tx('Save as file')}</div>
          <div onClick={closeShareCode} style={{ padding: 10, borderRadius: 12, background: 'transparent', color: 'rgba(255,255,255,.55)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', textAlign: 'center' }}>{tx('Close')}</div>
        </div>
      </div>
    </div>
  )
}
