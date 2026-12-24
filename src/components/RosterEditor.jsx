import { useRef, useState } from 'react'
import { useApp } from '../state/store'
import { ACCENT } from '../state/config'
import { parseRosterCsv } from '../lib/rosterCsv'
import { raised, keycap, chipSurface, field, centred } from '../theme'
import PlayerDetail from './PlayerDetail'
import RosterCopyModal from './RosterCopyModal'
import { tx } from '../lib/i18n'

// Keys as parseRosterCsv writes them, labels for the import preview.
const CSV_EXTRA_FIELDS = [
  ['dob', 'DOB'], ['email', tx('Email')], ['phone', tx('Phone')], ['address', tx('Address')],
  ['parentName', tx('Parent')], ['parentPhone', tx('Parent phone')], ['parentEmail', tx('Parent email')],
]

const pill = { padding: '7px 11px', borderRadius: 12, background: 'rgba(255,255,255,.06)', color: 'rgba(255,255,255,.6)', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', flex: 'none' }

// Import / export / copy-from-team: a row of buttons, a line of help, and the
// two dialogs they open. `inset` pads it for a screen that places it on its own.
export function RosterTools({ inset = false }) {
  const { state, importRosterPlayers, exportRosterCsv } = useApp()
  const { roster } = state
  const csvFileRef = useRef(null)
  const [csvPreview, setCsvPreview] = useState(null)
  const [csvError, setCsvError] = useState(null)
  const [copyOpen, setCopyOpen] = useState(false)
  const otherTeams = state.teams.filter((t) => t.id !== state.activeTeamId)

  const pickCsvFile = () => { setCsvError(null); csvFileRef.current?.click() }
  const onCsvFile = async (e) => {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const found = parseRosterCsv(await file.text())
      // Re-importing the same list shouldn't double up the squad.
      const have = new Set(roster.map((p) => p.name.trim().toLowerCase()))
      const fresh = found.filter((p) => !have.has(p.name.trim().toLowerCase()))
      if (!fresh.length) setCsvError(tx('Everyone in that file is already on the roster.'))
      else setCsvPreview({ players: fresh, skipped: found.length - fresh.length })
    } catch (err) {
      setCsvError(err.message || tx('Could not read that file.'))
    }
  }
  const confirmCsvImport = () => {
    importRosterPlayers(csvPreview.players)
    setCsvPreview(null)
  }

  return (
    <div style={inset ? { padding: '6px 18px 18px' } : { paddingTop: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingBottom: csvError ? 6 : 8 }}>
        <div onClick={pickCsvFile} style={pill}>{tx('Import CSV')}</div>
        <div onClick={exportRosterCsv} style={pill}>{tx('Export CSV')}</div>
        {otherTeams.length > 0 && <div onClick={() => setCopyOpen(true)} style={pill}>{tx('Copy from team')}</div>}
        <input ref={csvFileRef} type="file" accept=".csv,.txt,text/csv,text/plain" onChange={onCsvFile} style={{ display: 'none' }} />
      </div>
      <div style={{ fontSize: 11, color: csvError ? '#d98a6a' : 'rgba(255,255,255,.35)', lineHeight: 1.4, paddingBottom: 12 }}>
        {csvError || tx('Import a list with number and name — any common spreadsheet export works. Export writes every detail except the photo.')}
      </div>

      {csvPreview && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 99, background: 'rgba(6,6,8,.76)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 26 }}>
          <div style={{ width: '100%', maxWidth: 340, background: '#141417', border: '1px solid rgba(255,255,255,.11)', borderRadius: 18, padding: 18 }}>
            <div style={{ fontFamily: "'Barlow Condensed',sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 19, color: '#fff', textTransform: 'uppercase', letterSpacing: '.4px' }}>{tx('Import roster')}</div>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,.5)', margin: '6px 0 12px', lineHeight: 1.5 }}>{tx('Found {0} {0|player|players} in this file.', csvPreview.players.length)}{csvPreview.skipped > 0 && tx(' {0} already on the roster and skipped.', csvPreview.skipped)}
            </div>
            <div style={{ maxHeight: 190, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 14 }}>
              {csvPreview.players.map((p, i) => {
                const extra = CSV_EXTRA_FIELDS.filter(([k]) => p[k]).map(([, label]) => label)
                return (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 9px', borderRadius: 8, background: 'rgba(255,255,255,.05)' }}>
                    <div style={{ width: 24, flex: 'none', textAlign: 'center', fontSize: 12, fontWeight: 700, color: p.num ? ACCENT : 'rgba(255,255,255,.3)' }}>{p.num || '–'}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                      {/* Confirms the extra columns actually landed on the right
                          player before committing — the whole reason this file
                          existed was to bring more than name and number in. */}
                      {!!extra.length && <div style={{ fontSize: 10.5, color: 'rgba(255,255,255,.4)', marginTop: 1 }}>+ {extra.join(' · ')}</div>}
                    </div>
                  </div>
                )
              })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div onClick={confirmCsvImport} style={{ padding: 11, borderRadius: 12, ...keycap(), color: '#101012', fontSize: 13, fontWeight: 700, cursor: 'pointer', textAlign: 'center' }}>{tx('Import {0}', csvPreview.players.length)}</div>
              <div onClick={() => setCsvPreview(null)} style={{ padding: 10, borderRadius: 12, color: 'rgba(255,255,255,.55)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', textAlign: 'center' }}>{tx('Cancel')}</div>
            </div>
          </div>
        </div>
      )}
      {copyOpen && <RosterCopyModal onClose={() => setCopyOpen(false)} />}
    </div>
  )
}

// `toolsElsewhere`: the screen puts the tools (RosterTools) itself once the
// roster has players — see TeamDetail, which wants them under the coaches too.
export default function RosterEditor({ emptyHint, grow = true, toolsElsewhere = false }) {
  const { state, set, addPlayer, editPlayer, cancelEditPlayer, removePlayer, openPlayerDetail, askConfirm } = useApp()
  const { roster, nameIn, numIn, editId } = state
  // Import, export and copy lead the screen while there is nobody on the
  // roster yet (a new team starts with them); once it has players they are
  // out of the way, under the list.
  const toolsAbove = !roster.length
  const toolsBelow = !!roster.length && !toolsElsewhere
  return (
    <div style={{ flex: grow ? 1 : 'none', minHeight: 0, display: 'flex', flexDirection: 'column', padding: '0 18px' }}>
      <div style={{ display: 'flex', gap: 6, paddingBottom: 12 }}>
        <input
          type="text" value={numIn} onChange={(e) => set({ numIn: e.target.value })} placeholder="#"
          style={{ width: 54, flex: 'none', ...field(), textAlign: 'center' }}
        />
        <input
          type="text" value={nameIn} onChange={(e) => set({ nameIn: e.target.value })} placeholder={tx('Player name')}
          style={{ flex: 1, minWidth: 0, ...field() }}
        />
        <div onClick={addPlayer} style={{ ...centred, padding: '10px 14px', borderRadius: 12, ...keycap(), color: '#101012', fontSize: 13, fontWeight: 700, cursor: 'pointer', flex: 'none' }}>{editId ? tx('Save') : tx('Add')}</div>
        {editId && <div onClick={cancelEditPlayer} style={{ ...centred, padding: '10px 12px', borderRadius: 12, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.7)', fontSize: 13, fontWeight: 600, cursor: 'pointer', flex: 'none' }}>✕</div>}
      </div>
      {toolsAbove && <RosterTools />}
      <div style={{ flex: grow ? 1 : 'none', minHeight: 0, overflowY: grow ? 'auto' : 'visible', display: 'flex', flexDirection: 'column', gap: 5 }}>
        {roster.map((p) => (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 10px', borderRadius: 12, ...raised(.05, .08), background: editId === p.id ? 'rgba(255,255,255,.11)' : 'rgba(255,255,255,.05)', border: '1px solid ' + (editId === p.id ? ACCENT : 'rgba(255,255,255,.08)') }}>
            {/* Everything but the pencil and delete buttons opens the extended
                profile — birth date, contact, a parent's for a youth player, a
                photo. The pencil keeps doing the one thing it always has:
                a quick rename or renumber without leaving the list. */}
            <div onClick={() => openPlayerDetail(p)} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              {/* The number stays the badge here regardless of a photo — a
                  coach scanning the list is matching jersey numbers, and a
                  row of photos doesn't sort or scan the way numbers do. The
                  photo has its place in the profile sheet this opens. */}
              <div style={{ width: 30, height: 30, flex: 'none', borderRadius: 99, display: 'flex', alignItems: 'center', justifyContent: 'center', ...chipSurface(.10), color: '#fff', fontWeight: 700, fontSize: 15 }}>{p.num || '–'}</div>
              <div style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
              <div style={{ flex: 'none', fontSize: 13, color: 'rgba(255,255,255,.3)' }}>›</div>
            </div>
            <div onClick={() => editPlayer(p)} style={{ padding: '6px 9px', borderRadius: 8, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.55)', fontSize: 12, cursor: 'pointer', flex: 'none' }}>✎</div>
            <div onClick={() => askConfirm({ title: tx('Remove player'), message: tx('Remove {0}? This can\'t be undone.', p.name), onConfirm: () => removePlayer(p) })} style={{ padding: '6px 9px', borderRadius: 8, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.55)', fontSize: 12, cursor: 'pointer', flex: 'none' }}>✕</div>
          </div>
        ))}
        {!roster.length && <div style={{ padding: '12px 2px', fontSize: 12, color: 'rgba(255,255,255,.4)', lineHeight: 1.5 }}>{emptyHint}</div>}
      </div>

      {toolsBelow && <RosterTools />}
      <PlayerDetail />
    </div>
  )
}
