import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../../state/store'
import ScreenHeader from '../ScreenHeader'
import { ACCENT } from '../../state/config'
import { COND } from '../../theme'
import { useLandscape, useWide } from '../../lib/useLandscape'
import { useWakeLock } from '../../lib/useWakeLock'
import { finishMatch, reopenMatch, freshTournament, isFinished, matchLabel, needsWinner, playable, teamName, teamPlayers, timeFor } from '../../lib/tournament'
import { ScoreSurface } from './ScoreSurface'
import QuickScore from './QuickScore'
import Setup from './Setup'
import Tournament from './Tournament'
import TeamEditor from './TeamEditor'
import { h2 } from './ui'
import { plural } from '../../lib/dates'
import { saveJsonItem } from '../../lib/storage'
import { BackHandler } from '../../lib/backNav'
import { tx } from '../../lib/i18n'

// Game Day: everything for a training game or a small tournament in one place.
//   hub        what to do: a quick score, or a tournament (teams, bracket, results)
//   quick      two counters and a clock, nothing to set up
//   setup      who is here, team size, format, the draw
//   tour       the schedule, the table or bracket, the results
//   match      one game of the tournament: counters and clock, then "Finish"
const KEY = 'tb.tournament.v1'
const PEOPLE_KEY = 'tb.gdpeople.v1' // players added by name (not in any squad); they stay for the next tournament

function loadPeople() {
  try {
    const l = JSON.parse(localStorage.getItem(PEOPLE_KEY))
    if (Array.isArray(l)) return l.filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string')
  } catch { /* none saved */ }
  return []
}

function loadT() {
  try {
    const t = JSON.parse(localStorage.getItem(KEY))
    const objs = (l) => Array.isArray(l) && l.every((x) => x && typeof x === 'object')
    if (t && objs(t.matches) && objs(t.teams) && objs(t.pool)) return { ...freshTournament(), ...t }
  } catch { /* none saved, or unreadable */ }
  return null
}

function HubCard({ glyph, title, text, onClick, accent }) {
  return (
    <div className="home-card" onClick={onClick} role="button" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 14px', borderRadius: 20, background: 'rgba(255,255,255,.05)', border: '1px solid ' + (accent ? ACCENT : 'rgba(255,255,255,.1)'), cursor: 'pointer' }}>
      <div style={{ width: 46, height: 46, flex: 'none', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'radial-gradient(circle at 35% 30%, #2a2a2e, #141417)', color: ACCENT, fontSize: 21, fontWeight: 700, fontFamily: COND, boxShadow: '0 0 0 1.5px rgba(232,177,60,.55)' }}>{glyph + '︎'}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 17, fontWeight: 800, color: '#fff' }}>{title}</div>
        <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,.55)', marginTop: 2 }}>{text}</div>
      </div>
      <div style={{ color: 'rgba(255,255,255,.35)', fontSize: 20 }}>›</div>
    </div>
  )
}

// One game of a tournament: the same counters and clock as the quick score,
// kept in the match itself, and a button that files the result.
function MatchScreen({ T, setT, id, onDone }) {
  const { askConfirm, showToast } = useApp()
  const [tie, setTie] = useState(false)
  const m = T.matches.find((x) => x.id === id)
  const dur = Math.max(60, T.minutes * 60)
  const toSt = (x) => {
    const c = x.clock || { dur, left: dur, endAt: null }
    return { a: x.sa, b: x.sb, nameA: teamName(T, x.a), nameB: teamName(T, x.b), subA: teamPlayers(T, x.a).join(' · '), subB: teamPlayers(T, x.b).join(' · '), log: x.log || [], dur: c.dur, left: c.left, endAt: c.endAt }
  }
  // the counters and the clock live in the match; this is the setter they get
  const setSt = useCallback((fn) => setT((prev) => {
    const cur = prev.matches.find((x) => x.id === id)
    if (!cur) return prev
    const c = cur.clock || { dur: Math.max(60, prev.minutes * 60), left: Math.max(60, prev.minutes * 60), endAt: null }
    const s0 = { a: cur.sa, b: cur.sb, log: cur.log || [], dur: c.dur, left: c.left, endAt: c.endAt }
    const nx = typeof fn === 'function' ? fn(s0) : fn
    return { ...prev, matches: prev.matches.map((x) => (x.id === id ? { ...x, sa: nx.a, sb: nx.b, log: nx.log, clock: { dur: nx.dur, left: nx.left, endAt: nx.endAt } } : x)) }
  }), [id, setT])
  if (!m) return null

  const commit = (winner) => {
    const nt = finishMatch(T, id, m.sa, m.sb, winner)
    const lost = T.matches.filter((x) => x.id !== id && x.done && !x.bye && !nt.matches.find((y) => y.id === x.id).done).length
    const apply = () => {
      const c = m.clock
      const left = c && c.endAt ? Math.max(0, Math.ceil((c.endAt - Date.now()) / 1000)) : c ? c.left : dur
      setT({ ...nt, matches: nt.matches.map((x) => (x.id === id ? { ...x, clock: { dur: c ? c.dur : dur, left, endAt: null } } : x)) })
      showToast(tx('Result saved'))
      onDone()
    }
    if (lost) askConfirm({ title: tx('Change a result'), message: tx('{0} later {0|game depends|games depend} on this one and will be played again.', lost), confirmLabel: tx('Save anyway'), onConfirm: apply })
    else apply()
  }
  const finish = () => { if (m.sa === m.sb && needsWinner(T, m)) setTie(true); else commit(undefined) }
  // a game finished by mistake goes back to "being played", its score kept
  const reopen = () => {
    const nt = reopenMatch(T, id)
    const lost = T.matches.filter((x) => x.id !== id && x.done && !x.bye && !nt.matches.find((y) => y.id === x.id).done).length
    const apply = () => { setT(nt); showToast(tx('Game reopened')) }
    askConfirm({ title: tx('Reopen this game'), message: tx('The result is taken out of the table{0}. The score stays, so you can play on.', lost ? ' ' + tx('and {0} later {0|game|games} that depend on it will be played again', lost) : ''), confirmLabel: tx('Reopen'), onConfirm: apply })
  }
  const actions = [{ label: m.done ? tx('Save result') : tx('Finish game'), short: m.done ? tx('Save') : tx('Finish'), aria: m.done ? tx('Save result') : tx('Finish game'), primary: true, onClick: finish }]
  if (m.done) actions.unshift({ label: tx('Reopen'), short: tx('Reopen'), aria: tx('Reopen game'), onClick: reopen })

  return (
    <>
      <ScoreSurface st={toSt(m)} setSt={setSt} actions={actions} />
      {tie && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 998, background: 'rgba(6,6,8,.76)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 26 }}>
          <BackHandler onBack={() => setTie(false)} />
          <div style={{ width: '100%', maxWidth: 320, background: '#141417', border: '1px solid rgba(255,255,255,.11)', borderRadius: 18, padding: 18 }}>
            <div style={{ ...h2 }}>{tx('It is a draw')}</div>
            <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,.55)', margin: '6px 0 14px', lineHeight: 1.5 }}>{tx('A knockout game needs a winner. Play on (add a point) or choose who goes through.')}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[m.a, m.b].map((tid) => (
                <div key={tid} onClick={() => { setTie(false); commit(tid) }} style={{ padding: 12, borderRadius: 12, background: ACCENT, color: '#101012', fontSize: 14, fontWeight: 800, textAlign: 'center', cursor: 'pointer' }}>{tx('{0} goes through', teamName(T, tid))}</div>
              ))}
              <div onClick={() => setTie(false)} style={{ padding: 10, borderRadius: 12, color: 'rgba(255,255,255,.6)', fontSize: 13, fontWeight: 600, textAlign: 'center', cursor: 'pointer' }}>{tx('Play on')}</div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default function GameDay() {
  const { state, closeGameDay, openStatsFromGameDay, askConfirm } = useApp()
  const landscape = useLandscape()
  const roomy = useWide()
  const [T, setTRaw] = useState(loadT)
  const [people, setPeople] = useState(loadPeople)
  useEffect(() => {
    saveJsonItem(PEOPLE_KEY, people)
  }, [people])
  const [view, setView] = useState('hub')
  const [matchId, setMatchId] = useState(null)
  useWakeLock(view === 'quick' || view === 'match')
  useEffect(() => {
    if (T) saveJsonItem(KEY, T)
    else try { localStorage.removeItem(KEY) } catch { /* storage not available */ }
  }, [T])
  // a setter that takes a function or a value and never has to deal with "no tournament yet"
  const setT = useCallback((fn) => setTRaw((prev) => (typeof fn === 'function' ? fn(prev || freshTournament()) : fn)), [])

  const back = () => {
    if (view === 'hub') closeGameDay()
    else if (view === 'match' || view === 'teams') setView('tour')
    else setView('hub')
  }
  const startNew = () => { setTRaw(freshTournament()); setView('setup') }
  const newTournament = () => {
    if (!T || (T.phase === 'setup' && !T.matches.length)) { startNew(); return }
    askConfirm({ title: tx('New tournament'), message: tx('Throw away the current tournament, its teams and results?'), confirmLabel: tx('Start new'), onConfirm: startNew })
  }
  const restart = () => askConfirm({
    title: tx('Change teams or format'), message: tx('Going back to the setup clears the schedule and all results. The players and teams stay.'), confirmLabel: tx('Go back'),
    onConfirm: () => { setT((t) => ({ ...t, phase: 'setup', matches: [] })); setView('setup') },
  })
  const open = (id) => { setMatchId(id); setView('match') }

  const m = view === 'match' && T ? T.matches.find((x) => x.id === matchId) : null
  const gameNo = m ? playable(T).findIndex((x) => x.id === m.id) + 1 : 0
  const time = m ? timeFor(T, m.slot) : ''
  const line = view === 'hub' ? tx('Quick score, tournaments, game stats')
    : view === 'quick' ? tx('Quick score')
      : view === 'setup' ? tx('New tournament')
        : view === 'tour' && T ? T.name
          : view === 'teams' ? tx('Edit teams')
          : m ? tx('Game {0} · {1}{2}{3}{4}', gameNo, matchLabel(T, m), T.courts > 1 ? ' ' + tx('· Court {0}', m.court) : '', time ? ' · ' + time : '', m.done ? tx(' · finished') : '') : ''

  const scoreView = view === 'quick' || view === 'match'
  const wide = landscape && scoreView
  const body = (() => {
    if (view === 'quick') return <QuickScore />
    if (view === 'match' && T && m) return <MatchScreen T={T} setT={setT} id={matchId} onDone={() => setView('tour')} />
    const maxW = { width: '100%', maxWidth: roomy && view !== 'hub' ? 1180 : 560, margin: '0 auto' }
    let inner = null
    if (view === 'hub') {
      const going = T && T.phase === 'play' && T.matches.length
      const done = going ? playable(T).filter((x) => x.done).length : 0
      inner = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '4px 14px 24px' }}>
          <HubCard glyph="⚑" title={tx('Quick score')} text={tx('Two teams, score and clock — nothing to set up')} onClick={() => setView('quick')} />
          {going ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
              <HubCard glyph="♛" title={T.name} text={isFinished(T) ? tx('Finished — see the results') : tx('{0} of {1} games played — continue', done, playable(T).length)} onClick={() => setView('tour')} accent />
              <div onClick={newTournament} style={{ textAlign: 'center', fontSize: 13, fontWeight: 700, color: ACCENT, padding: 8, cursor: 'pointer' }}>{tx('Start a new tournament')}</div>
            </div>
          ) : (
            <HubCard glyph="♛" title={tx('Tournament')} text={T && T.teams.length ? tx('Continue the setup') : tx('Random teams, bracket or round robin, schedule, results')} onClick={() => setView('setup')} />
          )}
          <HubCard glyph="▥" title={tx('Game stats')} text={state.roster.length ? tx('{0} · {1} tracked', plural(state.roster.length, 'player'), plural(state.games.length, 'game')) : tx('Set up your roster, then track a game')} onClick={openStatsFromGameDay} />
        </div>
      )
    } else if (view === 'setup') {
      inner = <Setup wide={roomy} T={T || freshTournament()} setT={setT} people={people} setPeople={setPeople} roster={state.roster} others={state.teams.filter((x) => x.id !== state.activeTeamId)} onCreated={() => setView('tour')} />
    } else if (view === 'tour' && T) {
      inner = <Tournament wide={roomy} T={T} onOpen={open} onRestart={restart} onNew={newTournament} onEditTeams={() => setView('teams')} />
    } else if (view === 'teams' && T) {
      inner = <TeamEditor T={T} setT={setT} />
    }
    return <div key={view} style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}><div style={maxW}>{inner}</div></div>
  })()

  return (
    <div style={{ position: 'absolute', inset: 0, background: '#0b0b0d', display: 'flex', flexDirection: 'column', padding: landscape ? '10px env(safe-area-inset-right, 0px) 10px env(safe-area-inset-left, 0px)' : 'var(--safe-top) 0 calc(var(--safe-bottom) + 12px)' }}>
      <ScreenHeader title={tx('Game Day')} line={wide ? undefined : line} onClose={back} closeLabel={view === 'hub' ? tx('Menu') : tx('‹ Back')} style={landscape ? { padding: '0 18px 6px' } : undefined} />
      {body}
    </div>
  )
}
