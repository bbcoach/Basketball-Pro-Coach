import { Component } from 'react'
import { downloadBackup } from '../lib/backup'
import { tx } from '../lib/i18n'

// The last line of defence: an error while drawing any screen used to leave
// a blank white page, with no way out but clearing the browser — and with it
// all of the coach's data. This catches it, and offers what matters most: get
// the data out as a backup file, then try again. Plain inline styles only,
// since whatever broke may be part of the app's own styling.
export default class CrashScreen extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null, saved: false, saveFailed: false }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error(tx('App crashed'), error, info && info.componentStack)
  }

  render() {
    const { error, saved, saveFailed } = this.state
    if (!error) return this.props.children
    const save = () => {
      try { downloadBackup(); this.setState({ saved: true, saveFailed: false }) } catch { this.setState({ saveFailed: true }) }
    }
    const btn = { padding: '13px 16px', borderRadius: 14, fontSize: 15, fontWeight: 800, textAlign: 'center', cursor: 'pointer', fontFamily: 'system-ui, sans-serif' }
    return (
      <div style={{ minHeight: '100vh', background: '#0a0a0b', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ width: '100%', maxWidth: 380, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 22, fontWeight: 800 }}>{tx('Something went wrong')}</div>
          <div style={{ fontSize: 14, lineHeight: 1.5, color: 'rgba(255,255,255,.75)' }}>{tx('The app ran into an error. Your plays, teams and stats are still on this device. To be safe, save a backup file first, then reload.')}</div>
          <div onClick={save} role="button" style={{ ...btn, background: '#e8b13c', color: '#101012' }}>{saved ? tx('✓ Backup saved') : tx('Save backup file')}</div>
          {saveFailed && <div style={{ fontSize: 13, color: '#e0806f' }}>{tx('The backup file could not be created.')}</div>}
          <div onClick={() => window.location.reload()} role="button" style={{ ...btn, background: 'rgba(255,255,255,.1)', color: '#fff' }}>{tx('Reload the app')}</div>
          <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.5)', wordBreak: 'break-word' }}>{String((error && error.message) || error)}</div>
        </div>
      </div>
    )
  }
}
