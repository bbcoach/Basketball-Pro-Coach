import { useState } from 'react'
import { ACCENT } from '../../state/config'
import { addPlayer, groupLetter, removePlayer, renameTeam, swapPlayers } from '../../lib/tournament'
import { card, cap, h2, chip, input } from './ui'
import { tx } from '../../lib/i18n'

// Changing teams while the tournament runs: the tournament's name, team names,
// swapping two players, someone who comes late or has to leave. The games and
// their results stay as they are; they belong to the team, not to its players.
export default function TeamEditor({ T, setT }) {
  const [pick, setPick] = useState(null) // a player picked to swap with another
  const [adding, setAdding] = useState(null) // the team a late arrival joins
  const [newName, setNewName] = useState('')
  const nameOf = (id) => (T.pool.find((p) => p.id === id) || {}).name || '?'

  const tapPlayer = (pid) => {
    if (!pick) { setPick(pid); return }
    if (pick !== pid) setT((t) => swapPlayers(t, pick, pid))
    setPick(null)
  }
  const add = (teamId) => {
    if (!newName.trim()) { setAdding(null); return }
    setT((t) => addPlayer(t, teamId, newName))
    setNewName(''); setAdding(null)
  }
  const pickedTeam = pick ? T.teams.find((x) => x.players.includes(pick)) : null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '0 14px 24px' }}>
      <div style={card}>
        <div style={cap}>{tx('Tournament name')}</div>
        <input value={T.name} onChange={(e) => setT((t) => ({ ...t, name: e.target.value.slice(0, 40) }))} onBlur={() => { if (!T.name.trim()) setT((t) => ({ ...t, name: tx('Training tournament') })) }} aria-label={tx('Tournament name')} style={{ ...input, width: '100%', marginTop: 6 }} />
      </div>
      <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,.55)', lineHeight: 1.5, padding: '0 4px' }}>
        {pick
          ? <span style={{ color: ACCENT, fontWeight: 700 }}>{tx('Now tap the player to swap {0} with — or tap {1} again to cancel.', nameOf(pick), nameOf(pick))}</span>
          : tx('Tap a player, then another one, to swap them. Results stay with the team; the player list on the results follows the new line-ups.')}
      </div>
      {T.teams.map((tm) => (
        <div key={tm.id} style={card}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <input value={tm.name} onChange={(e) => setT((t) => renameTeam(t, tm.id, e.target.value))} onBlur={() => { if (!tm.name.trim()) setT((t) => renameTeam(t, tm.id, tx('Team {0}', T.teams.indexOf(tm) + 1))) }} aria-label={tx('Name of {0}', tm.name)} style={{ ...input, ...h2, flex: 1, height: 34, color: ACCENT, background: 'transparent', border: 'none', padding: 0 }} />
            {T.format === 'groups' && <div style={cap}>{tx('Group {0}', groupLetter(tm.group || 0))}</div>}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {tm.players.map((pid) => (
              <div key={pid} onClick={() => tapPlayer(pid)} role="button" aria-pressed={pick === pid} style={chip(pick === pid, { paddingRight: tm.players.length > 1 && !pick ? 6 : 12 })}>
                <span>{nameOf(pid)}</span>
                {tm.players.length > 1 && !pick && <span onClick={(e) => { e.stopPropagation(); setT((t) => removePlayer(t, pid)) }} aria-label={tx('Take {0} out of {1}', nameOf(pid), tm.name)} style={{ opacity: 0.6, padding: '0 4px', fontSize: 14 }}>✕</span>}
              </div>
            ))}
            {adding === tm.id ? (
              <div style={{ display: 'flex', gap: 6, width: '100%', marginTop: 2 }}>
                <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(tm.id); if (e.key === 'Escape') setAdding(null) }} placeholder={tx('Name')} aria-label={tx('New player for {0}', tm.name)} style={{ ...input, flex: 1 }} />
                <div onClick={() => add(tm.id)} style={chip(true, { height: 40 })}>{tx('Add')}</div>
              </div>
            ) : !pick && (
              <div onClick={() => { setAdding(tm.id); setNewName('') }} style={chip(false, { color: ACCENT })}>{tx('＋ Player')}</div>
            )}
          </div>
          {pickedTeam && pickedTeam.id !== tm.id && <div style={{ fontSize: 11, color: 'rgba(255,255,255,.4)', marginTop: 6 }}>{tx('Tap a player here to swap.')}</div>}
        </div>
      ))}
      <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.4)', padding: '0 4px' }}>{tx('✕ takes a player out (a team keeps at least one). Everything is saved straight away — go back when you are done.')}</div>
    </div>
  )
}
