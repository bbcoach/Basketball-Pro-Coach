import { useApp } from '../../state/store'
import { ACCENT } from '../../state/config'
import ScreenHeader from '../ScreenHeader'
import RosterEditor, { RosterTools } from '../RosterEditor'
import CoachesEditor from '../CoachesEditor'
import { raised, keycap, field } from '../../theme'
import { BackHandler } from '../../lib/backNav'
import { tx } from '../../lib/i18n'

function TeamsList() {
  const { state, selectTeam, newTeam, askRemoveTeam } = useApp()
  const { teams, activeTeamId } = state
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '0 18px' }}>
      <div onClick={newTeam} style={{ padding: 12, borderRadius: 12, ...keycap(), color: '#101012', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', textAlign: 'center', marginBottom: 10 }}>{tx('＋ New team')}</div>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {teams.map((t) => {
          const active = t.id === activeTeamId
          return (
            <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', borderRadius: 12, ...raised(.05, .08), background: active ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.05)', border: '1px solid ' + (active ? ACCENT : 'rgba(255,255,255,.08)') }}>
              <div onClick={() => selectTeam(t.id)} style={{ flex: 1, minWidth: 0, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.name}</div>
                  {active && <div style={{ padding: '2px 7px', borderRadius: 99, ...keycap(), color: '#101012', fontSize: 9.5, fontWeight: 700, letterSpacing: '.4px', textTransform: 'uppercase', flex: 'none' }}>{tx('Active')}</div>}
                </div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,.45)' }}>{tx('{0} players · {1} games · {2} sessions', t.roster.length, t.games.length, t.sessions.length)}</div>
              </div>
              {teams.length > 1 && <div onClick={() => askRemoveTeam(t.id)} style={{ padding: '7px 10px', borderRadius: 8, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.55)', fontSize: 12, cursor: 'pointer', flex: 'none' }}>✕</div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function TeamDetail() {
  const { state, backToTeamsList, renameTeam } = useApp()
  const { teams, activeTeamId } = state
  const team = teams.find((t) => t.id === activeTeamId)
  if (!team) return null
  // No horizontal padding here: RosterEditor and CoachesEditor already carry
  // their own 18px, since they're also used as the whole content of a tab
  // (Attendance's Roster tab, the stat tracker's Roster tab) with nothing
  // else supplying it there. Stacking this container's padding on top of
  // theirs, as it did before, double-indented every row in My Roster to
  // 36px while the row above it — team name and Back — stayed at 18px, so
  // the roster read as narrower than everything around it. The name row
  // supplies its own 18px instead, matching what those other screens do.
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 18px 10px' }}>
        <input
          type="text" value={team.name} onChange={(e) => renameTeam(e.target.value)} placeholder={tx('Team name')}
          style={{ flex: 1, minWidth: 0, ...field() }}
        />
        <BackHandler onBack={backToTeamsList} />
        <div onClick={backToTeamsList} style={{ padding: '8px 12px', borderRadius: 12, background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', flex: 'none' }}>{tx('‹ Back')}</div>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        <RosterEditor grow={false} toolsElsewhere emptyHint={tx('Add every player on this team once — the roster is shared with game stats and attendance for this team.')} />
        <CoachesEditor emptyHint={tx('Add this team\'s coaches to track their training attendance.')} />
        {/* a team that already has players keeps its import/export/copy tools at
            the very bottom, under both lists; a new one has them at the top */}
        {team.roster.length > 0 && <RosterTools inset />}
      </div>
    </div>
  )
}

function RemoveTeamModal() {
  const { state, closeRemoveTeam, confirmRemoveTeam } = useApp()
  const team = state.teams.find((t) => t.id === state.teamRemoveAsk)
  if (!team) return null
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 99, background: 'rgba(6,6,8,.76)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 26 }}>
      <div style={{ width: '100%', maxWidth: 320, background: '#141417', border: '1px solid rgba(255,255,255,.11)', borderRadius: 18, padding: 18 }}>
        <div style={{ fontFamily: "'Barlow Condensed',sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 19, color: '#fff', textTransform: 'uppercase', letterSpacing: '.4px' }}>{tx('Delete team')}</div>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,.5)', margin: '6px 0 14px', lineHeight: 1.5 }}>{tx('“{0}” has {1} players, {2} games and {3} attendance sessions. Deleting it removes all of that. This cannot be undone.', team.name, team.roster.length, team.games.length, team.sessions.length)}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div onClick={confirmRemoveTeam} style={{ padding: 11, borderRadius: 12, background: '#c0392b', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', textAlign: 'center' }}>{tx('Delete team')}</div>
          <div onClick={closeRemoveTeam} style={{ padding: 10, borderRadius: 12, color: 'rgba(255,255,255,.55)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', textAlign: 'center' }}>{tx('Cancel')}</div>
        </div>
      </div>
    </div>
  )
}

export default function Teams() {
  const { state, closeTeams } = useApp()
  const { teams, teamsDetail } = state
  const line = tx('{0} {0|team|teams}', teams.length)

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 97, background: '#0b0b0d', display: 'flex', flexDirection: 'column', padding: 'var(--safe-top) 0 calc(var(--safe-bottom) + 12px)' }}>
      <ScreenHeader title={tx('Teams & roster')} line={line} onClose={closeTeams} closeLabel={state.teamsFrom ? tx('‹ Back') : tx('Menu')} />
      {teamsDetail ? <TeamDetail /> : <TeamsList />}
      <RemoveTeamModal />
    </div>
  )
}
