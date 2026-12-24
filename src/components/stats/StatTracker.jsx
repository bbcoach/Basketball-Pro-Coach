import { useState } from 'react'
import { useApp } from '../../state/store'
import ScrollX from '../ScrollX'
import { ACCENT } from '../../state/config'
import ScreenHeader from '../ScreenHeader'
import Tabs from '../Tabs'
import RosterLink from '../RosterLink'
import ActionHint from '../ActionHint'
import { STAT_DEFS, STAT_LABEL, tallyFor, teamTally, OPP_ID, OPP_DEFS, oppPts, gameScore, seasonRecord, gamesPlayed, playedIn } from '../../lib/stats'
import { COND, raised, keycap, chipSurface, field, centred } from '../../theme'
import { exportBoxCsv, exportBoxPdf, exportSeasonPdf, SEASON_COLS, seasonColsWithData } from '../../lib/reports'
import { TEAM_NAME } from '../../state/config'
import { useLandscape } from '../../lib/useLandscape'
import { useWakeLock } from '../../lib/useWakeLock'
import { fmtDate } from '../../lib/dates'
import { tx } from '../../lib/i18n'

// Two-team tracking folds the active team's roster and any imported
// opposing roster into one list, each player tagged with which side they're
// tracked on. Untagged own-roster players default to A, untagged imported
// players default to B, so importing/splitting only ever needs to record
// the exceptions.
function gamePlayers(roster, game) {
  const sides = game.sides || {}
  const own = roster.map((p) => ({ ...p, side: sides[p.id] || 'A', imported: false }))
  const imported = (game.importedPlayers || []).map((p) => ({ ...p, side: sides[p.id] || 'B', imported: true }))
  return own.concat(imported)
}

function sidePts(players, log, side) {
  return teamTally(log.filter((e) => players.find((p) => p.id === e.p)?.side === side)).pts
}

function ScoreBar({ teamAName, teamBName, ptsA, ptsB, style }) {
  return (
    <div style={{ textAlign: 'center', fontSize: 13, fontWeight: 700, color: '#fff', ...style }}>
      {teamAName} <span style={{ color: ACCENT }}>{ptsA}</span>
      {' – '}
      <span style={{ color: ACCENT }}>{ptsB}</span> {teamBName}
    </div>
  )
}

function sortedRoster(roster, onCourt) {
  return roster.slice().sort((a, b) => {
    const ca = onCourt.indexOf(a.id) >= 0 ? 0 : 1
    const cb = onCourt.indexOf(b.id) >= 0 ? 0 : 1
    if (ca !== cb) return ca - cb
    const na = parseInt(a.num, 10)
    const nb = parseInt(b.num, 10)
    if (Number.isNaN(na) && Number.isNaN(nb)) return String(a.num).localeCompare(String(b.num))
    if (Number.isNaN(na)) return 1
    if (Number.isNaN(nb)) return -1
    return na - nb
  })
}

function gameTitle(g) {
  if (g.type === 'practice') return tx('Free play')
  return g.opponent ? 'vs ' + g.opponent : tx('New game')
}

function GamesTab() {
  const { state, newGame, openGame, removeGame, askConfirm, openRoster } = useApp()
  const { games } = state
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '0 18px' }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <div onClick={() => newGame('game')} style={{ flex: 1, padding: 12, borderRadius: 12, ...keycap(), color: '#101012', fontSize: 13, fontWeight: 700, cursor: 'pointer', textAlign: 'center' }}>{tx('＋ New game')}</div>
        <div onClick={() => newGame('practice')} style={{ flex: 1, padding: 12, borderRadius: 12, background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', textAlign: 'center' }}>{tx('＋ Free play')}</div>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {games.map((g) => {
          const t = teamTally(g.log)
          const res = gameScore(g)
          return (
            <div key={g.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', borderRadius: 12, ...raised(.05, .08) }}>
              <div onClick={() => openGame(g.id)} style={{ flex: 1, minWidth: 0, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: '#fff' }}>{gameTitle(g)}</div>
                {/* Our points are dropped from this line whenever the result
                    badge is showing them anyway — otherwise the same number
                    appears twice in one row. */}
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,.45)' }}>{tx('{0}{1}{2} · {3} logged', fmtDate(g.date), g.time ? ' · ' + g.time : '', res ? '' : ' ' + tx('· {0} pts', t.pts), g.log.length)}</div>
              </div>
              {/* A loss takes the warning orange rather than the destructive
                  red used for delete — losing a game is not an error. */}
              {res && (
                <div style={{ flex: 'none', display: 'flex', alignItems: 'baseline', gap: 5 }}>
                  <span style={{ fontFamily: COND, fontStyle: 'italic', fontWeight: 800, fontSize: 14, color: res.outcome === 'W' ? '#5bbf72' : res.outcome === 'L' ? '#d9843c' : 'rgba(255,255,255,.5)' }}>{res.outcome}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,.8)' }}>{res.us}:{res.them}</span>
                </div>
              )}
              <div onClick={() => askConfirm({ title: tx('Delete game'), message: tx('Delete {0} ({1})? {2} logged actions will be lost.', gameTitle(g), fmtDate(g.date), g.log.length), onConfirm: () => removeGame(g) })} style={{ padding: '7px 10px', borderRadius: 8, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.55)', fontSize: 12, cursor: 'pointer', flex: 'none' }}>✕</div>
            </div>
          )
        })}
        {!games.length && <div style={{ padding: '12px 2px', fontSize: 12, color: 'rgba(255,255,255,.4)', lineHeight: 1.5 }}>{tx('No games yet — start a new game or free play above. Past games stay here so you can pull them up again later.')}</div>}
      </div>
      {state.roster.length > 0 ? <RosterLink from="stats" style={{ marginTop: 10 }} /> : <div style={{ marginTop: 10 }}><ActionHint text={tx('No players yet.')} actionLabel={tx('Add roster')} onAction={() => openRoster('stats')} /></div>}
    </div>
  )
}

function NoActiveGame() {
  const { set } = useApp()
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 30px' }}>
      <ActionHint text={tx('No game selected yet.')} actionLabel={tx('Go to Games')} onAction={() => set({ statsTab: 'games' })} />
    </div>
  )
}

function TwoTeamToggle({ game }) {
  const { set, toggleTwoTeam } = useApp()
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none' }}>
      <div
        onClick={toggleTwoTeam}
        style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '7px 11px', borderRadius: 12, fontSize: 11.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', background: game.twoTeam ? ACCENT : 'rgba(255,255,255,.06)', color: game.twoTeam ? '#101012' : 'rgba(255,255,255,.6)' }}
      >
        <span style={{ fontSize: 12 }}>{game.twoTeam ? '☑' : '☐'}</span>{' '}{tx('Track two teams')}</div>
      {game.twoTeam && (
        <div onClick={() => set({ twoTeamModalOpen: true })} style={{ padding: '7px 11px', borderRadius: 12, fontSize: 11.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', background: 'rgba(255,255,255,.06)', color: 'rgba(255,255,255,.7)' }}>{tx('Manage teams →')}</div>
      )}
    </div>
  )
}

// Landscape trades width for height, and height is scarce on a phone turned
// sideways — the full editor's three stacked rows would eat most of it, so
// this condenses date/opponent/home-away/location to a read-only summary
// line (still editable by rotating back to portrait) and keeps only the
// two-team controls interactive, since those are what landscape is for.
function GameMetaSummary({ game, score }) {
  const isGame = game.type === 'game'
  const summary = fmtDate(game.date) + (game.time ? ' · ' + game.time : '') +
    (isGame ? ' · ' + (game.opponent ? 'vs ' + game.opponent : tx('Opponent TBD')) + (game.home ? ' · ' + (game.home === 'home' ? tx('Home') : tx('Away')) : '') : tx(' · Free play'))
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 18px 10px' }}>
      <div style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.6)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{summary}</div>
      {score && <div style={{ flex: 'none', fontSize: 13, fontWeight: 700, color: ACCENT, whiteSpace: 'nowrap' }}>{score}</div>}
      <TwoTeamToggle game={game} />
    </div>
  )
}

function GameMetaEditor({ game }) {
  const { setGameDate, setGameOpponent, setGameTime, setGameHome, setGameLocation } = useApp()
  const isGame = game.type === 'game'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '0 18px 10px' }}>
      <div style={{ display: 'flex', gap: 6 }}>
        <input
          type="date" value={game.date} onChange={(e) => setGameDate(e.target.value)}
          style={{ flex: 'none', width: 118, ...field() }}
        />
        <input
          type="time" value={game.time || ''} onChange={(e) => setGameTime(e.target.value)}
          style={{ flex: 'none', width: 92, ...field() }}
        />
        {isGame ? (
          <input
            type="text" value={game.opponent} onChange={(e) => setGameOpponent(e.target.value)} placeholder={tx('Opponent name')}
            style={{ flex: 1, minWidth: 0, ...field() }}
          />
        ) : (
          <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', padding: '0 4px', fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.5)' }}>{tx('Free play')}</div>
        )}
      </div>
      {isGame && (
        <div style={{ display: 'flex', gap: 6 }}>
          <div
            onClick={() => setGameHome(game.home === 'home' ? '' : 'home')}
            style={{ ...centred, flex: 'none', padding: '8px 11px', borderRadius: 12, fontSize: 12, fontWeight: 600, cursor: 'pointer', background: game.home === 'home' ? 'rgba(255,255,255,.11)' : 'rgba(255,255,255,.06)', color: game.home === 'home' ? '#fff' : 'rgba(255,255,255,.6)', border: '1px solid ' + (game.home === 'home' ? ACCENT : 'transparent') }}
          >{tx('Home')}</div>
          <div
            onClick={() => setGameHome(game.home === 'away' ? '' : 'away')}
            style={{ ...centred, flex: 'none', padding: '8px 11px', borderRadius: 12, fontSize: 12, fontWeight: 600, cursor: 'pointer', background: game.home === 'away' ? 'rgba(255,255,255,.11)' : 'rgba(255,255,255,.06)', color: game.home === 'away' ? '#fff' : 'rgba(255,255,255,.6)', border: '1px solid ' + (game.home === 'away' ? ACCENT : 'transparent') }}
          >{tx('Away')}</div>
          <input
            type="text" value={game.location || ''} onChange={(e) => setGameLocation(e.target.value)} placeholder={tx('Location (optional)')}
            style={{ flex: 1, minWidth: 0, ...field() }}
          />
        </div>
      )}
      <TwoTeamToggle game={game} />
    </div>
  )
}

// Logging a stat changes a number somewhere in a list of a dozen rows, and
// during a game nobody is looking at the list — they are looking at the
// court. A brief highlight on the tally that just moved is the confirmation
// that the tap landed on the right player.
//
// The animation is restarted by giving the element a key that changes only
// when *this* player gets a new entry, so a stat logged for someone else
// re-renders the row without re-triggering it. The recency check is for
// mounts that aren't a new stat at all — switching back to the Live tab
// would otherwise flash whoever was last logged, minutes ago.
const BUMP_MS = 1500
function bumpKey(log, id) {
  for (let i = log.length - 1; i >= 0; i--) {
    if (log[i].p === id) return { key: i + ':' + (log[i].ts || 0), fresh: Date.now() - (log[i].ts || 0) < BUMP_MS }
  }
  return { key: 'none', fresh: false }
}

function PlayerRow({ p, log, onCourt, selPlayer, selectStatPlayer, toggleCourt, compact }) {
  const t = tallyFor(log, p.id)
  const on = selPlayer === p.id
  const court = onCourt.indexOf(p.id) >= 0
  const bump = bumpKey(log, p.id)
  return (
    <div
      onClick={() => selectStatPlayer(p)}
      style={{ display: 'flex', alignItems: 'center', gap: compact ? 8 : 10, padding: compact ? '7px 9px' : '8px 10px', borderRadius: 12, cursor: 'pointer', background: on ? 'rgba(255,255,255,.13)' : 'rgba(255,255,255,.05)', border: '1px solid ' + (on ? ACCENT : 'rgba(255,255,255,.08)') }}
    >
      <div style={{ width: compact ? 26 : 30, height: compact ? 26 : 30, flex: 'none', borderRadius: 99, display: 'flex', alignItems: 'center', justifyContent: 'center', ...chipSurface(), background: on ? ACCENT : 'rgba(255,255,255,.10)', color: on ? '#101012' : '#fff', fontWeight: 700, fontSize: compact ? 13 : 15 }}>{p.num || '–'}</div>
      {/* The full "PTS · REB · AST" line is dropped here rather than shrunk,
          since it's fixed-width and would otherwise win the space against
          the name (flex:1, minWidth:0) — exactly what made names unreadably
          truncated in the two-column landscape layout this is used for. */}
      <div style={{ flex: 1, minWidth: 0, fontSize: compact ? 12.5 : 13, fontWeight: 600, color: court ? '#fff' : 'rgba(255,255,255,.55)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
      {compact
        ? <div key={bump.key} className={bump.fresh ? 'stat-bump' : undefined} style={{ fontSize: 11, fontWeight: 700, color: ACCENT, flex: 'none' }}>{t.pts}</div>
        : <div key={bump.key} className={bump.fresh ? 'stat-bump' : undefined} style={{ fontSize: 11, color: 'rgba(255,255,255,.5)', flex: 'none' }}>{tx('{0} PTS · {1} REB · {2} AST', t.pts, t.reb, t.ast)}</div>}
      <div
        onClick={(e) => { e.stopPropagation(); toggleCourt(p) }}
        style={{ padding: compact ? '4px 7px' : '5px 8px', borderRadius: 8, fontSize: 10, fontWeight: 700, letterSpacing: '.4px', cursor: 'pointer', flex: 'none', background: court ? '#5bbf72' : 'rgba(255,255,255,.05)', color: court ? '#101012' : 'rgba(255,255,255,.5)', border: '1px solid ' + (court ? '#5bbf72' : 'rgba(255,255,255,.1)') }}
      >
        {court ? 'ON' : 'OFF'}
      </div>
    </div>
  )
}

function PlayerColumn({ title, players, onCourt, style, ...rowProps }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, ...style }}>
      {title && <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.7px', textTransform: 'uppercase', color: 'rgba(255,255,255,.4)' }}>{title}</div>}
      {sortedRoster(players, onCourt).map((p) => <PlayerRow key={p.id} p={p} onCourt={onCourt} {...rowProps} />)}
    </div>
  )
}

function PromptHint({ text }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 11px', borderRadius: 12, ...raised(.06, .1) }}>
      <div style={{ fontSize: 13, lineHeight: 1 }}>☝</div>
      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'rgba(255,255,255,.8)' }}>{text}</div>
    </div>
  )
}

function StatPad({ selPlayer, onCourt, logStat, columns = 3 }) {
  const enabled = selPlayer && onCourt.indexOf(selPlayer) >= 0
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns},1fr)`, gap: 6 }}>
      {STAT_DEFS.map((sd) => (
        <div
          key={sd.k}
          onClick={() => logStat(sd.k)}
          style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '11px 4px', borderRadius: 12, cursor: 'pointer',
            background: enabled ? (sd.pos ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.045)') : 'rgba(255,255,255,.05)',
            border: '1px solid ' + (enabled && sd.pos ? 'rgba(255,255,255,.18)' : 'rgba(255,255,255,.09)'),
            color: enabled ? '#fff' : 'rgba(255,255,255,.62)',
          }}
        >
          <div style={{ fontSize: 14.5, fontWeight: 700, letterSpacing: '.2px' }}>{sd.label}</div>
          <div style={{ fontSize: 9.5, fontWeight: 600, opacity: enabled ? 0.6 : 0.75, textTransform: 'uppercase', letterSpacing: '.6px' }}>{sd.sub}</div>
        </div>
      ))}
    </div>
  )
}

// The scoreboard the app was missing. Tracking only your own players means
// the log can tell you everything about how your team played and nothing
// about whether you won, so this keeps the other side's score too — three
// taps, no roster, no player selection.
//
// Deliberately not accent-coloured: accent means "your team" everywhere else
// in this screen, and these three buttons sit a thumb's width from the ones
// that credit your own players. Muted and captioned is the point.
function OppScoreBar({ game, ourPts }) {
  const { logOppScore } = useApp()
  const them = oppPts(game.log)
  const num = { fontFamily: COND, fontWeight: 700, fontSize: 21, lineHeight: 1 }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 11px', borderRadius: 12, ...raised(.05, .09) }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
          <span style={{ ...num, color: ACCENT }}>{ourPts}</span>
          <span style={{ ...num, fontSize: 15, color: 'rgba(255,255,255,.3)' }}>:</span>
          <span style={{ ...num, color: '#fff' }}>{them}</span>
        </div>
        <div style={{ fontSize: 9.5, fontWeight: 600, letterSpacing: '.6px', textTransform: 'uppercase', color: 'rgba(255,255,255,.38)', marginTop: 3 }}>{tx('Us · them')}</div>
      </div>
      {OPP_DEFS.map((o) => (
        <div
          key={o.k}
          onClick={() => logOppScore(o.k)}
          style={{ flex: 'none', minWidth: 42, textAlign: 'center', padding: '10px 8px', borderRadius: 10, ...raised(.08, .12), color: '#fff', fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}
        >
          {o.label}
        </div>
      ))}
    </div>
  )
}

function LastActionBar({ lastAction, selPlayer, undoStat }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ flex: 1, minWidth: 0, fontSize: 11, color: selPlayer ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.75)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{lastAction}</div>
      <div onClick={undoStat} style={{ padding: '7px 11px', borderRadius: 12, background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', flex: 'none' }}>{tx('Undo')}</div>
    </div>
  )
}

function LiveTab({ game }) {
  const { state, openRoster, selectStatPlayer, toggleCourt, logStat, undoStat } = useApp()
  const { roster, selPlayer } = state
  const { log, onCourt } = game
  const landscape = useLandscape()
  const players = gamePlayers(roster, game)
  // With no players there's nothing to "select above" — showing that prompt
  // anyway squeezed the flex-1 player list area down to a sliver on short
  // screens, visually overlapping it with the "No players yet" hint above.
  const promptOpen = players.length > 0 && !(selPlayer && onCourt.indexOf(selPlayer) >= 0)
  const promptText = !selPlayer ? tx('Select a player above to start logging') : tx('On the bench — tap the OFF badge in his row to sub him in')

  let lastAction
  if (!selPlayer) lastAction = players.length ? tx('Select a player, then tap a stat') : tx('Add players to the roster first')
  else if (onCourt.indexOf(selPlayer) < 0) {
    const bp = players.find((x) => x.id === selPlayer)
    lastAction = tx('{0} is on the bench — tap the OFF badge to sub him in', bp ? (bp.num ? '#' + bp.num + ' ' : '') + bp.name : tx('This player'))
  } else {
    const e = log[log.length - 1]
    if (!e) lastAction = tx('Tap a stat to log it')
    // An opponent basket has no player to name, and running it through the
    // roster lookup below would print the useless "Last: player — …".
    else if (e.p === OPP_ID) lastAction = tx('Last: {0}', STAT_LABEL[e.k])
    else { const p = players.find((x) => x.id === e.p); lastAction = tx('Last: {0} — {1}', p ? (p.num ? '#' + p.num + ' ' : '') + p.name : 'player', STAT_LABEL[e.k]) }
  }

  const rowProps = { log, selPlayer, selectStatPlayer, toggleCourt, compact: landscape }
  const padProps = { selPlayer, onCourt, logStat }
  // Free play has no opponent to score, and a two-team game already keeps a
  // real A–B score from both rosters.
  const showOpp = !game.twoTeam && game.type !== 'practice'
  const scoreText = game.twoTeam ? sidePts(players, log, 'A') + ' – ' + sidePts(players, log, 'B') : null

  if (landscape) {
    // A landscape phone has width to spare, so the stat grid belongs in a
    // side column, not a full-width bar — the latter looked fine on a
    // short/narrow phone but ate exactly the height the player lists need
    // on a bigger or taller landscape screen, leaving them barely visible.
    return (
      // overflowY here is a safety net, not the normal path: the minHeight
      // floors below mean the fixed controls (stat pad, undo) could in
      // theory be pushed past the bottom of a very short screen — better to
      // let the whole tab scroll to reach them than to clip them silently.
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        <GameMetaSummary game={game} score={scoreText} />
        <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: 10, padding: '0 18px 10px' }}>
          {game.twoTeam ? (
            <>
              <PlayerColumn title={game.teamAName || tx('Team A')} players={players.filter((p) => p.side === 'A')} onCourt={onCourt} style={{ flex: 1, minWidth: 0, minHeight: 92, overflowY: 'auto' }} {...rowProps} />
              <PlayerColumn title={game.teamBName || tx('Team B')} players={players.filter((p) => p.side === 'B')} onCourt={onCourt} style={{ flex: 1, minWidth: 0, minHeight: 92, overflowY: 'auto' }} {...rowProps} />
            </>
          ) : (
            <PlayerColumn players={players} onCourt={onCourt} style={{ flex: 1, minWidth: 0, minHeight: 92, overflowY: 'auto' }} {...rowProps} />
          )}
          {!players.length && <div style={{ padding: '10px 2px' }}><ActionHint text={tx('No players yet.')} actionLabel={tx('Add roster')} onAction={() => openRoster('stats')} /></div>}
          <div style={{ flex: '0 0 260px', display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {promptOpen ? <div style={{ flex: 1, minWidth: 0 }}><PromptHint text={promptText} /></div> : <div style={{ flex: 1, minWidth: 0, fontSize: 11, color: 'rgba(255,255,255,.45)', overflow: 'hidden' }}>{lastAction}</div>}
            </div>
            <StatPad {...padProps} columns={4} />
            {showOpp && <OppScoreBar game={game} ourPts={teamTally(log).pts} />}
            <div onClick={undoStat} style={{ flex: 'none', padding: '7px 11px', borderRadius: 12, background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', textAlign: 'center' }}>{tx('Undo')}</div>
          </div>
        </div>
      </div>
    )
  }

  return (
    // overflowY here is a safety net, not the normal path: the minHeight
    // floor below means the fixed controls (stat pad, undo) could in theory
    // be pushed past the bottom of a very short screen — better to let the
    // whole tab scroll to reach them than to clip them silently.
    <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
      <GameMetaEditor game={game} />
      {players.length ? (
        // A floor, not a fixed size: with many players this still shrinks
        // and scrolls normally, but on a short screen (Safari's URL bar
        // eating viewport height) it won't get squeezed all the way down to
        // where the first row — the one thing you need to tap — is hidden.
        <div style={{ flex: 1, minHeight: 92, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5, padding: '0 18px 10px' }}>
          {game.twoTeam ? (
            <>
              <ScoreBar teamAName={game.teamAName || tx('Team A')} teamBName={game.teamBName || tx('Team B')} ptsA={sidePts(players, log, 'A')} ptsB={sidePts(players, log, 'B')} style={{ padding: '0 0 6px' }} />
              <PlayerColumn title={game.teamAName || tx('Team A')} players={players.filter((p) => p.side === 'A')} onCourt={onCourt} {...rowProps} />
              <PlayerColumn title={game.teamBName || tx('Team B')} players={players.filter((p) => p.side === 'B')} onCourt={onCourt} style={{ marginTop: 6 }} {...rowProps} />
            </>
          ) : (
            <PlayerColumn players={players} onCourt={onCourt} {...rowProps} />
          )}
        </div>
      ) : (
        // Deliberately *not* inside a flex:1/overflow:auto region — on a
        // short screen (e.g. Safari's URL bar eating viewport height) that
        // region can get squeezed down to a sliver, clipping this hint to
        // just its top edge instead of showing it. A plain block always
        // renders at its full height.
        <div style={{ padding: '10px 18px' }}><ActionHint text={tx('No players yet.')} actionLabel={tx('Add roster')} onAction={() => openRoster('stats')} /></div>
      )}

      {promptOpen && <div style={{ margin: '0 18px 8px' }}><PromptHint text={promptText} /></div>}

      {showOpp && (
        <div style={{ flex: 'none', padding: '2px 18px 8px' }}>
          <OppScoreBar game={game} ourPts={teamTally(log).pts} />
        </div>
      )}

      <div style={{ flex: 'none', padding: '2px 18px 0' }}>
        <StatPad {...padProps} />
      </div>

      <div style={{ flex: 'none', padding: '12px 18px 0' }}>
        <LastActionBar lastAction={lastAction} selPlayer={selPlayer} undoStat={undoStat} />
      </div>
    </div>
  )
}

const BOX_HEAD = ['PTS', 'FG', '3P', 'FT', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF']

function BoxTable({ players, log, title, game, setPlayedFlag }) {
  return (
    <div style={{ minWidth: 38 + 150 + BOX_HEAD.length * 46, display: 'flex', flexDirection: 'column', gap: 3, marginBottom: title ? 14 : 0 }}>
      {title && <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.7px', textTransform: 'uppercase', color: 'rgba(255,255,255,.4)', padding: '0 6px 4px' }}>{title}</div>}
      <div style={{ display: 'flex', padding: '0 6px 6px', fontSize: 10, fontWeight: 700, letterSpacing: '.7px', textTransform: 'uppercase', color: 'rgba(255,255,255,.4)' }}>
        <div style={{ width: 38, flex: 'none' }}>{tx('GP')}</div>
        <div style={{ width: 150, flex: 'none' }}>{tx('Player')}</div>
        {BOX_HEAD.map((h) => <div key={h} style={{ width: 46, flex: 'none', textAlign: 'center' }}>{h}</div>)}
      </div>
      {players.map((p) => {
        const t = tallyFor(log, p.id)
        const played = playedIn(game, p.id)
        const cells = [
          String(t.pts), t.fgm + '/' + t.fga, t.fg3m + '/' + (t.fg3m + t.fg3a),
          t.ftm + '/' + (t.ftm + t.fta), String(t.reb), String(t.ast),
          String(t.stl), String(t.blk), String(t.tov), String(t.pf),
        ]
        const cellStyle = (i) => (i === 0
          ? { width: 46, flex: 'none', textAlign: 'center', color: ACCENT, fontWeight: 700 }
          : { width: 46, flex: 'none', textAlign: 'center', color: 'rgba(255,255,255,.85)', fontWeight: 500 })
        return (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', padding: '9px 6px', borderRadius: 12, background: 'rgba(255,255,255,.05)', fontSize: 12, color: '#fff', opacity: played ? 1 : 0.55 }}>
            {/* played / did not play: what the Season tab counts as a game played */}
            <div
              onClick={() => setPlayedFlag(p.id, !played)} role="checkbox" aria-checked={played} aria-label={tx('Played: {0}', p.name)}
              style={{ width: 38, flex: 'none', display: 'flex', alignItems: 'center', cursor: 'pointer', alignSelf: 'stretch' }}
            >
              <div style={{ width: 22, height: 22, borderRadius: 7, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', background: played ? ACCENT : 'transparent', border: '2px solid ' + (played ? ACCENT : 'rgba(255,255,255,.3)'), color: '#101012', fontSize: 13, fontWeight: 800 }}>{played ? '✓' : ''}</div>
            </div>
            <div style={{ width: 150, flex: 'none', display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
              <div style={{ fontWeight: 700, color: 'rgba(255,255,255,.5)', width: 20, flex: 'none' }}>{p.num || '–'}</div>
              <div style={{ flex: 1, minWidth: 0, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
            </div>
            {cells.map((c, i) => <div key={i} style={cellStyle(i)}>{c}</div>)}
          </div>
        )
      })}
      {!players.length && <div style={{ padding: '8px 6px', fontSize: 11.5, color: 'rgba(255,255,255,.4)' }}>{tx('No players.')}</div>}
    </div>
  )
}

function BoxTab({ game }) {
  const { state, openRoster, askReset, showToast, setPlayedFlag } = useApp()
  const { roster } = state
  const { log } = game
  const players = gamePlayers(roster, game)
  const nPlayed = players.filter((p) => playedIn(game, p.id)).length
  const allPlayed = nPlayed === players.length
  const teamAName = game.teamAName || tx('Team A')
  const teamBName = game.teamBName || tx('Team B')

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '0 18px' }}>
      {game.twoTeam && (
        <ScoreBar teamAName={teamAName} teamBName={teamBName} ptsA={sidePts(players, log, 'A')} ptsB={sidePts(players, log, 'B')} style={{ padding: '0 0 10px' }} />
      )}
      {players.length > 0 && (
        // who counts as having played: the GP boxes below, also all at once
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 2px 8px', fontSize: 12, color: 'rgba(255,255,255,.6)', fontWeight: 600 }}>
          <span style={{ flex: 1 }}>{tx('{0} of {1} played — tick who counts as a game played', nPlayed, players.length)}</span>
          <div onClick={() => setPlayedFlag(players.map((p) => p.id), !allPlayed)} style={{ padding: '6px 10px', borderRadius: 10, background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>{allPlayed ? tx('None') : tx('All')}</div>
        </div>
      )}
      {players.length ? (
        <ScrollX style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
          {game.twoTeam ? (
            <>
              <BoxTable players={players.filter((p) => p.side === 'A')} log={log} title={teamAName} game={game} setPlayedFlag={setPlayedFlag} />
              <BoxTable players={players.filter((p) => p.side === 'B')} log={log} title={teamBName} game={game} setPlayedFlag={setPlayedFlag} />
            </>
          ) : (
            <BoxTable players={players} log={log} game={game} setPlayedFlag={setPlayedFlag} />
          )}
        </ScrollX>
      ) : (
        // Not inside the flex:1/overflow:auto region above — that can get
        // squeezed to a sliver on a short screen, clipping this hint.
        <ActionHint text={tx('No players yet.')} actionLabel={tx('Add roster')} onAction={() => openRoster('stats')} />
      )}
      <div style={{ display: 'flex', gap: 6, paddingTop: 12 }}>
        <div onClick={() => { exportBoxPdf(players, log, TEAM_NAME, game); showToast(tx('Opening PDF…')) }} style={{ flex: 1, textAlign: 'center', padding: 11, borderRadius: 12, background: 'rgba(255,255,255,.09)', color: '#fff', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>PDF</div>
        <div onClick={() => { exportBoxCsv(players, log, game); showToast(tx('CSV downloaded')) }} style={{ flex: 1, textAlign: 'center', padding: 11, borderRadius: 12, background: 'rgba(255,255,255,.09)', color: '#fff', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>CSV</div>
        <div onClick={askReset} style={{ flex: 1, textAlign: 'center', padding: 11, borderRadius: 12, background: 'rgba(255,255,255,.06)', color: 'rgba(255,255,255,.7)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>{tx('Reset')}</div>
      </div>
    </div>
  )
}

// Per-game box scores are useful in the moment, but a coach also needs to
// see how a player is trending across the whole season — so this pools
// every tracked game's log into one combined log and reuses the exact same
// `tallyFor` aggregation the single-game box score uses (it's log-array
// agnostic), then divides by games-played to get per-game averages.
// PTS and PPG both get their own column — a season total answers "how many
// has this player scored", a per-game average answers "how many do they
// usually score", and neither substitutes for the other once games start
// piling up unevenly (an injury, a player who joined mid-season). BOX_HEAD's
// single "PTS" is right for a one-game box score, where those two questions
// have the same answer, so this builds its own header rather than reusing
// it here.
const SEASON_HEAD = ['PTS', 'PPG'].concat(BOX_HEAD.slice(1))

function SeasonTable({ rows }) {
  return (
    <div style={{ minWidth: 176 + 46 + SEASON_HEAD.length * 46, display: 'flex', flexDirection: 'column', gap: 3 }}>
      <div style={{ display: 'flex', padding: '0 6px 6px', fontSize: 10, fontWeight: 700, letterSpacing: '.7px', textTransform: 'uppercase', color: 'rgba(255,255,255,.4)' }}>
        <div style={{ width: 176, flex: 'none' }}>{tx('Player')}</div>
        <div style={{ width: 46, flex: 'none', textAlign: 'center' }}>{tx('GP')}</div>
        {SEASON_HEAD.map((h) => <div key={h} style={{ width: 46, flex: 'none', textAlign: 'center' }}>{h}</div>)}
      </div>
      {rows.map(({ p, t, gp }, i) => {
        const avg = (v) => (gp ? (v / gp).toFixed(1) : '0.0')
        const cells = [
          String(t.pts), avg(t.pts), t.fgm + '/' + t.fga, t.fg3m + '/' + (t.fg3m + t.fg3a),
          t.ftm + '/' + (t.ftm + t.fta), avg(t.reb), avg(t.ast),
          avg(t.stl), avg(t.blk), avg(t.tov), avg(t.pf),
        ]
        const cellStyle = (i2) => (i2 <= 1
          ? { width: 46, flex: 'none', textAlign: 'center', color: ACCENT, fontWeight: 700 }
          : { width: 46, flex: 'none', textAlign: 'center', color: 'rgba(255,255,255,.85)', fontWeight: 500 })
        return (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', padding: '9px 6px', borderRadius: 12, background: 'rgba(255,255,255,.05)', fontSize: 12, color: '#fff' }}>
            <div style={{ width: 176, flex: 'none', display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
              <div style={{ width: 16, flex: 'none', fontWeight: 700, color: 'rgba(255,255,255,.3)' }}>{i + 1}</div>
              <div style={{ fontWeight: 700, color: 'rgba(255,255,255,.5)', width: 20, flex: 'none' }}>{p.num || '–'}</div>
              <div style={{ flex: 1, minWidth: 0, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
            </div>
            <div style={{ width: 46, flex: 'none', textAlign: 'center', color: 'rgba(255,255,255,.7)', fontWeight: 600 }}>{gp}</div>
            {cells.map((c, i2) => <div key={i2} style={cellStyle(i2)}>{c}</div>)}
          </div>
        )
      })}
    </div>
  )
}

// Which stats go on the season PDF: a sheet full of zeros for what was never
// tracked looks empty, so the choice starts out as what has numbers in it.
function SeasonPdfPicker({ withData, picked, setPicked, onCreate, onClose }) {
  const toggle = (id) => setPicked((cur) => (cur.indexOf(id) >= 0 ? cur.filter((x) => x !== id) : cur.concat([id])))
  const quick = { padding: '7px 11px', borderRadius: 10, background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }
  return (
    <div onClick={onClose} style={{ position: 'absolute', inset: 0, zIndex: 99, background: 'rgba(6,6,8,.76)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 22 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 340, background: '#141417', border: '1px solid rgba(255,255,255,.11)', borderRadius: 18, padding: 18 }}>
        <div style={{ fontFamily: "'Barlow Condensed',sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 19, color: '#fff', textTransform: 'uppercase', letterSpacing: '.4px' }}>{tx('Season PDF')}</div>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,.5)', margin: '6px 0 12px', lineHeight: 1.5 }}>{tx('Choose the stats on the sheet. Ones nobody has numbers for are left out to start with.')}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {SEASON_COLS.map((c) => {
            const on = picked.indexOf(c.id) >= 0
            const empty = withData.indexOf(c.id) < 0
            return (
              <div key={c.id} onClick={() => toggle(c.id)} role="checkbox" aria-checked={on} style={{ minWidth: 58, padding: '8px 10px', boxSizing: 'border-box', textAlign: 'center', borderRadius: 11, cursor: 'pointer', fontSize: 13, fontWeight: 700, background: on ? ACCENT : 'rgba(255,255,255,.06)', color: on ? '#101012' : empty ? 'rgba(255,255,255,.4)' : 'rgba(255,255,255,.85)', border: '1px solid ' + (on ? ACCENT : 'rgba(255,255,255,.1)') }}>
                {c.label}
                {empty && <div style={{ fontSize: 9, fontWeight: 600, opacity: 0.8, marginTop: 1 }}>{tx('no data')}</div>}
              </div>
            )
          })}
        </div>
        <div style={{ display: 'flex', gap: 6, margin: '12px 0' }}>
          <div onClick={() => setPicked(withData)} style={quick}>{tx('Tracked only')}</div>
          <div onClick={() => setPicked(SEASON_COLS.map((c) => c.id))} style={quick}>{tx('All')}</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <div onClick={onClose} style={{ flex: 1, padding: 11, borderRadius: 12, background: 'rgba(255,255,255,.08)', color: 'rgba(255,255,255,.8)', fontSize: 13, fontWeight: 600, cursor: 'pointer', textAlign: 'center' }}>{tx('Cancel')}</div>
          <div onClick={picked.length ? onCreate : undefined} style={{ flex: 1.4, padding: 11, borderRadius: 12, background: picked.length ? ACCENT : 'rgba(255,255,255,.06)', color: picked.length ? '#101012' : 'rgba(255,255,255,.3)', fontSize: 13, fontWeight: 700, cursor: picked.length ? 'pointer' : 'default', textAlign: 'center' }}>{tx('Create PDF')}</div>
        </div>
      </div>
    </div>
  )
}

function SeasonTab() {
  const { state, openRoster, showToast } = useApp()
  const { roster } = state
  const [pdfPick, setPdfPick] = useState(null) // the chosen column ids while the picker is open
  // Free play games are just practice reps, not part of the season record —
  // excluded here so a coach's per-game averages aren't diluted by scrimmages.
  const games = state.games.filter((g) => g.type !== 'practice')
  const log = games.flatMap((g) => g.log)
  const rec = seasonRecord(games)
  const rows = roster
    .map((p) => {
      const t = tallyFor(log, p.id)
      const gp = gamesPlayed(games, p.id)
      return { p, t, gp }
    })
    .sort((a, b) => b.t.pts - a.t.pts)

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '0 18px' }}>
      <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.4)', padding: '0 6px 10px' }}>
        {tx('{0} {0|game|games} tracked', games.length)}{/* Only games whose opponent score was actually kept can count
            towards a record, so this stays absent until one is. */}
        {rec.tracked > 0 && <> · <span style={{ color: 'rgba(255,255,255,.7)', fontWeight: 700 }}>{rec.w}W–{rec.l}L{rec.t ? '–' + rec.t + 'T' : ''}</span></>}
        {tx('{0}· PTS totals the season, the rest average per game played', ' ')}</div>
      {roster.length ? (
        <ScrollX style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
          <SeasonTable rows={rows} />
        </ScrollX>
      ) : (
        // Not inside the flex:1/overflow:auto region above — that can get
        // squeezed to a sliver on a short screen, clipping this hint.
        <ActionHint text={tx('No players yet.')} actionLabel={tx('Add roster')} onAction={() => openRoster('stats')} />
      )}
      <div style={{ display: 'flex', gap: 6, paddingTop: 12 }}>
        <div onClick={() => setPdfPick(seasonColsWithData(roster, games))} style={{ flex: 1, textAlign: 'center', padding: 11, borderRadius: 12, background: 'rgba(255,255,255,.09)', color: '#fff', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>PDF</div>
      </div>
      {pdfPick && (
        <SeasonPdfPicker
          withData={seasonColsWithData(roster, games)} picked={pdfPick} setPicked={setPdfPick} onClose={() => setPdfPick(null)}
          onCreate={() => { exportSeasonPdf(roster, games, TEAM_NAME, pdfPick); setPdfPick(null); showToast(tx('Opening PDF…')) }}
        />
      )}
    </div>
  )
}

function ResetModal() {
  const { state, closeReset, resetGame, resetRoster } = useApp()
  if (!state.resetAsk) return null
  const game = state.games.find((g) => g.id === state.activeGameId)
  const logLen = game ? game.log.length : 0
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 99, background: 'rgba(6,6,8,.76)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 26 }}>
      <div style={{ width: '100%', maxWidth: 320, background: '#141417', border: '1px solid rgba(255,255,255,.11)', borderRadius: 18, padding: 18 }}>
        <div style={{ fontFamily: "'Barlow Condensed',sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 19, color: '#fff', textTransform: 'uppercase', letterSpacing: '.4px' }}>{tx('Reset game')}</div>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,.5)', margin: '6px 0 14px', lineHeight: 1.5 }}>{tx('{0} logged actions for {1} players. This cannot be undone.', logLen, state.roster.length)}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div onClick={resetGame} style={{ padding: 11, borderRadius: 12, background: '#c0392b', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', textAlign: 'center' }}>{tx('Clear all stats')}</div>
          <div onClick={resetRoster} style={{ padding: 11, borderRadius: 12, background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer', textAlign: 'center' }}>{tx('Clear stats and roster')}</div>
          <div onClick={closeReset} style={{ padding: 10, borderRadius: 12, color: 'rgba(255,255,255,.55)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', textAlign: 'center' }}>{tx('Cancel')}</div>
        </div>
      </div>
    </div>
  )
}

function TwoTeamModal() {
  const {
    state, set, setTeamAName, setTeamBName, setPlayerSide, openImportSheet, closeImportSheet, importTeamRoster, removeImportedPlayer, askConfirm,
  } = useApp()
  const { roster, games, activeGameId, teams, activeTeamId, importSheetOpen } = state
  const game = games.find((g) => g.id === activeGameId)
  if (!state.twoTeamModalOpen || !game) return null

  const players = gamePlayers(roster, game)
  const otherTeams = teams.filter((t) => t.id !== activeTeamId)
  const activeTeamName = teams.find((t) => t.id === activeTeamId)?.name

  const sidePill = (p, side) => (
    <div
      key={side} onClick={() => setPlayerSide(p.id, side)}
      style={{ padding: '5px 9px', borderRadius: 8, fontSize: 10.5, fontWeight: 700, cursor: 'pointer', background: p.side === side ? ACCENT : 'rgba(255,255,255,.06)', color: p.side === side ? '#101012' : 'rgba(255,255,255,.55)' }}
    >
      {side}
    </div>
  )

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 99, background: 'rgba(6,6,8,.9)', display: 'flex', flexDirection: 'column', padding: 'calc(var(--safe-top) + 4px) 20px var(--safe-bottom)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingBottom: 14 }}>
        <div style={{ fontFamily: "'Barlow Condensed',sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 20, color: '#fff', textTransform: 'uppercase', letterSpacing: '.4px' }}>{tx('Two teams')}</div>
        <div onClick={() => set({ twoTeamModalOpen: false, importSheetOpen: false })} style={{ padding: '7px 13px', borderRadius: 12, background: 'rgba(255,255,255,.09)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>{tx('Done')}</div>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="text" value={game.teamAName || ''} onChange={(e) => setTeamAName(e.target.value)} placeholder={activeTeamName || tx('Team A')}
            style={{ flex: 1, minWidth: 0, ...field() }}
          />
          <input
            type="text" value={game.teamBName || ''} onChange={(e) => setTeamBName(e.target.value)} placeholder={tx('Opponent')}
            style={{ flex: 1, minWidth: 0, ...field() }}
          />
        </div>

        <div>
          <div onClick={openImportSheet} style={{ padding: '10px 12px', borderRadius: 12, ...raised(.06, .09), color: '#fff', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', textAlign: 'center' }}>{tx('⇩ Import another team\'s roster')}</div>
          {importSheetOpen && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8, padding: 10, borderRadius: 12, ...raised(.04, .07) }}>
              {otherTeams.map((t) => (
                <div
                  key={t.id} onClick={() => importTeamRoster(t.id)}
                  style={{ padding: '9px 11px', borderRadius: 12, background: 'rgba(255,255,255,.06)', color: '#fff', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
                >
                  {tx('{0} · {1} players', t.name, t.roster.length)}</div>
              ))}
              {!otherTeams.length && <div style={{ padding: '4px 2px', fontSize: 11.5, color: 'rgba(255,255,255,.4)' }}>{tx('No other teams to import from — add one under “Teams & roster”.')}</div>}
              <div onClick={closeImportSheet} style={{ padding: '7px 2px', fontSize: 11.5, fontWeight: 600, color: 'rgba(255,255,255,.5)', cursor: 'pointer', textAlign: 'center' }}>{tx('Cancel')}</div>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.7px', textTransform: 'uppercase', color: 'rgba(255,255,255,.4)' }}>{tx('Assign players')}</div>
          {players.map((p) => (
            <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 12, ...raised(.05, .08) }}>
              <div style={{ width: 26, height: 26, flex: 'none', borderRadius: 99, display: 'flex', alignItems: 'center', justifyContent: 'center', ...chipSurface(.10), color: '#fff', fontWeight: 700, fontSize: 12 }}>{p.num || '–'}</div>
              <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}{p.imported ? <span style={{ color: 'rgba(255,255,255,.4)', fontWeight: 500 }}>{' '}{tx('· imported')}</span> : ''}</div>
              {sidePill(p, 'A')}
              {sidePill(p, 'B')}
              {p.imported && (
                <div
                  onClick={() => askConfirm({ title: tx('Remove player'), message: tx('Remove {0} from this game?', p.name), onConfirm: () => removeImportedPlayer(p.id) })}
                  style={{ padding: '5px 8px', borderRadius: 8, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.55)', fontSize: 11, cursor: 'pointer' }}
                >
                  ✕
                </div>
              )}
            </div>
          ))}
          {!players.length && <div style={{ padding: '10px 2px', fontSize: 12, color: 'rgba(255,255,255,.4)' }}>{tx('No players yet — add your roster or import another team\'s.')}</div>}
        </div>
      </div>
    </div>
  )
}

export default function StatTracker() {
  const { state, set, closeStats } = useApp()
  const { roster, games, activeGameId, statsTab, teams, activeTeamId } = state
  const game = games.find((g) => g.id === activeGameId)
  const teamName = teams.find((t) => t.id === activeTeamId)?.name
  const gameLine = (teamName ? teamName + ' · ' : '') + (game
    ? gameTitle(game) + ' · ' + fmtDate(game.date)
    : (roster.length ? tx('{0} {0|player|players} · {1} {1|game|games}', roster.length, games.length) : tx('Set up your roster, then track a game')))
  // Landscape is mainly for the Live tab's two-team layout, where every
  // pixel of height matters — the portrait top/bottom padding below is
  // sized to clear a notch that, rotated, is no longer at the top anyway.
  // It moves to one of the *sides* instead, covering content flush against
  // that edge — every inner element already adds its own 18px of breathing
  // room on top of this, so the safe-area inset alone is all that's needed
  // here (whichever side actually has the cutout; the other resolves to 0).
  const landscape = useLandscape()
  // Only the Live tab: that's the one where the device sits on the scorer's
  // table through a whole quarter, getting tapped a few times a minute at
  // most. The other tabs are read-and-move-on, and holding the screen awake
  // for them would just cost battery.
  useWakeLock(statsTab === 'live' && !!game)

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 97, background: '#0b0b0d', display: 'flex', flexDirection: 'column', padding: landscape ? '16px env(safe-area-inset-right, 0px) 10px env(safe-area-inset-left, 0px)' : 'var(--safe-top) 0 calc(var(--safe-bottom) + 12px)' }}>
      <ScreenHeader title={tx('Game stats')} line={gameLine} onClose={closeStats} closeLabel={state.statsFrom === 'gameday' ? tx('‹ Back') : tx('Menu')} />
      <Tabs tabs={[['games', tx('Games')], ['live', tx('Live')], ['box', tx('Box score')], ['season', tx('Season')]]} active={statsTab} onChange={(k) => set({ statsTab: k })} />
      {statsTab === 'games' && <GamesTab />}
      {(statsTab === 'live' || statsTab === 'roster') && (game ? <LiveTab game={game} /> : <NoActiveGame />)}
      {statsTab === 'box' && (game ? <BoxTab game={game} /> : <NoActiveGame />)}
      {statsTab === 'season' && <SeasonTab />}
      <ResetModal />
      <TwoTeamModal />
    </div>
  )
}
