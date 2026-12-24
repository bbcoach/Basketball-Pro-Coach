import { useEffect, useState } from 'react'
import { useApp } from '../state/store'
import { ACCENT, TEAM_NAME, DONATE_URL } from '../state/config'
import {COND, raised, keycap, haloRing, goldText} from '../theme'
import Logo from './Logo'
import TodayReminder from './TodayReminder'
import { maxStepOf } from '../lib/board-geometry'
import { shouldShowBackupReminder, snoozeBackupReminder } from '../lib/backup'
import { kindOf, KIND_LABEL } from '../lib/playKind'
import { canPromptInstall, promptInstall, shouldShowInstallHint, snoozeInstallHint, subscribeInstallPrompt } from '../lib/installPrompt'
import { plural, todayIso } from '../lib/dates'
import { tx, lang, setLang } from '../lib/i18n'

function playMeta(p) {
  const steps = p.steps || maxStepOf(p.players.concat([p.ball]))
  return (p.view === 'half' ? tx('Halfcourt') : tx('Fullcourt')) + ' · ' + plural(p.players.length, 'player') + ' · ' + tx('{0} {0|step|steps}', steps)
}

// Each card's icon sits in a dark disc wearing the logo's halo ring, so the
// list echoes the mark at the top of the screen. The glyphs carry U+FE0E
// (text presentation): without it iOS swaps ⏱ and ☑ for colour emoji,
// which sat oddly next to the plain symbols on the other cards.
function CardIcon({ glyph }) {
  return (
    <div style={{ width: 38, height: 38, flex: 'none', margin: '0 4px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'radial-gradient(circle at 35% 30%, #2a2a2e, #141417)', boxShadow: haloRing(), color: ACCENT, fontSize: 17, lineHeight: 1, fontWeight: 700, fontFamily: COND }}>
      {glyph + '︎'}
    </div>
  )
}

export default function Home() {
  const { state, toggleBoardMenu, startNewPlay, toggleLoad, openPlayFromHome, removePlay, openPractice, openAttend, openTeams, openSchedule, openGameDay, openInfo, openBackup, openSync, askConfirm, goToSession, goToGame, runPlanCmd, sharePlay, openImport } = useApp()
  const { plays, boardMenu, loadOpen, sessions, drills, plans, games, events, teams, activeTeamId } = state
  const activeTeam = teams.find((t) => t.id === activeTeamId)

  const today = todayIso()
  const upcoming = sessions.filter((s) => s.date >= today).length
    + games.filter((g) => g.type === 'game' && g.date >= today).length
    + events.filter((e) => e.date >= today).length

  // A reminder, like a calendar's: whatever is on today — training, game or
  // event, any team — until a couple of hours after it started. Nothing on
  // today, nothing shown.
  const todayItems = (() => {
    const now = new Date()
    const nowMin = now.getHours() * 60 + now.getMinutes()
    const startMin = (t) => (t && /^\d{1,2}:\d{2}/.test(t) ? parseInt(t.slice(0, 2), 10) * 60 + parseInt(t.slice(3, 5), 10) : null)
    const items = []
    teams.forEach((team) => {
      const tag = { teamId: team.id, teamName: team.name }
      ;(team.sessions || []).forEach((s) => items.push({ ...tag, key: 'training-' + s.id, kind: 'training', date: s.date, time: s.time || '', title: s.label || tx('Training'), sub: '', planId: s.planId, open: () => goToSession(s.id, team.id) }))
      ;(team.games || []).forEach((g) => {
        if (g.type !== 'game') return
        items.push({ ...tag, key: 'game-' + g.id, kind: 'game', date: g.date, time: g.time || '', title: g.opponent ? 'vs ' + g.opponent : tx('Game'), sub: [g.home === 'home' ? tx('Home') : g.home === 'away' ? tx('Away') : '', g.location].filter(Boolean).join(' · '), open: () => goToGame(g.id, team.id) })
      })
      ;(team.events || []).forEach((e) => items.push({ ...tag, key: 'event-' + e.id, kind: 'event', date: e.date, time: e.time || '', title: e.title || tx('Event'), sub: e.location || '', open: openSchedule }))
    })
    return items
      .filter((it) => it.date === today && (startMin(it.time) == null || nowMin <= startMin(it.time) + 120))
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''))
      .slice(0, 3)
  })()

  const hasData = teams.some((t) => (t.roster || []).length || (t.games || []).length || (t.sessions || []).length) || plays.length > 0 || drills.length > 0
  // Teams load from localStorage in an effect after the first render, so
  // hasData starts false on every mount — a useState initializer would
  // capture that and never reconsider once the real data arrives.
  const [showBackupReminder, setShowBackupReminder] = useState(false)
  useEffect(() => { setShowBackupReminder(shouldShowBackupReminder(hasData)) }, [hasData])

  // `beforeinstallprompt` can fire at any point after mount (or never, on
  // Safari) — subscribe rather than checking once, so the hint appears the
  // moment the browser decides the app is installable.
  const [homeFilter, setHomeFilter] = useState('all')
  const nPlays = plays.filter((p) => kindOf(p) === 'play').length
  const nDrills = plays.filter((p) => kindOf(p) === 'drill').length
  const shownPlays = homeFilter === 'all' ? plays : plays.filter((p) => kindOf(p) === homeFilter)

  const [showInstallHint, setShowInstallHint] = useState(false)
  useEffect(() => {
    setShowInstallHint(shouldShowInstallHint())
    return subscribeInstallPrompt(() => setShowInstallHint(shouldShowInstallHint()))
  }, [])

  const cardStyle = { display: 'flex', alignItems: 'center', gap: 14, padding: 18, borderRadius: 18, ...raised(.06, .1), color: '#fff', cursor: 'pointer' }

  return (
    // One scroller for the whole screen, footer included. The footer used to
    // be pinned below a separately scrolling card list, which on a short
    // viewport (Safari with its toolbars, a small phone) cut the list off
    // mid-card with no hint that it scrolled. Now the footer follows the
    // cards: pushed to the bottom by margin-top:auto when everything fits,
    // simply scrolled to when it doesn't. The cards keep their own block
    // wrapper so their vertical margins still collapse as before.
    <>
    <TodayReminder items={todayItems} today={today} plans={plans} multiTeam={teams.length > 1} runPlan={runPlanCmd} openSchedule={openSchedule} />
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(120% 70% at 50% 0%,#1d1d21 0%,#0d0d0f 60%,#08080a 100%)', overflowY: 'auto' }}>
      <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', padding: 'var(--safe-top) 24px calc(var(--safe-bottom) + 6px)' }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 13, marginBottom: 26 }}>
          <Logo size={52} iconSize={38} egg />
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <div style={{ fontFamily: COND, fontStyle: 'italic', fontWeight: 800, fontSize: 26, lineHeight: 1.02, letterSpacing: '.4px', color: '#fff', textTransform: 'uppercase' }}>{TEAM_NAME}</div>
            <div style={{ fontFamily: COND, fontStyle: 'italic', fontWeight: 700, fontSize: 26, lineHeight: 1.02, letterSpacing: '.4px', textTransform: 'uppercase', ...goldText }}>{tx('OVERVIEW')}</div>
          </div>
        </div>

        {showBackupReminder && todayItems.length === 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 14px', borderRadius: 18, background: 'rgba(232,177,60,.09)', border: '1px solid rgba(232,177,60,.3)', marginBottom: 14 }}>
            <div style={{ fontSize: 18, lineHeight: 1, flex: 'none' }}>💾</div>
            <div style={{ flex: 1, minWidth: 0, fontSize: 12, color: 'rgba(255,255,255,.75)', lineHeight: 1.4 }}>{tx('Everything lives only on this device. Worth a quick backup?')}</div>
            <div
              onClick={() => { setShowBackupReminder(false); openBackup() }}
              style={{ flex: 'none', padding: '7px 11px', borderRadius: 8, ...keycap(), color: '#101012', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}
            >{tx('Back up')}</div>
            <div
              onClick={() => { snoozeBackupReminder(); setShowBackupReminder(false) }}
              style={{ flex: 'none', padding: '7px 9px', borderRadius: 8, color: 'rgba(255,255,255,.5)', fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}
            >{tx('Not now')}</div>
          </div>
        )}

        {showInstallHint && todayItems.length === 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 14px', borderRadius: 18, ...raised(.06, .14), marginBottom: 14 }}>
            <div style={{ fontSize: 18, lineHeight: 1, flex: 'none' }}>📲</div>
            <div style={{ flex: 1, minWidth: 0, fontSize: 12, color: 'rgba(255,255,255,.75)', lineHeight: 1.4 }}>
              {canPromptInstall()
                ? tx('Install this app for quicker access from your home screen.')
                : <>{tx('Add this app to your home screen: tap')}{' '}<b>{tx('Share')}</b>{tx(', then')}{' '}<b>{tx('Add to Home Screen')}</b>.</>}
            </div>
            {canPromptInstall() && (
              <div
                onClick={() => promptInstall()}
                style={{ flex: 'none', padding: '7px 11px', borderRadius: 8, ...keycap(), color: '#101012', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}
              >{tx('Install')}</div>
            )}
            <div
              onClick={() => { snoozeInstallHint(); setShowInstallHint(false) }}
              style={{ flex: 'none', padding: '7px 9px', borderRadius: 8, color: 'rgba(255,255,255,.5)', fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}
            >
              {canPromptInstall() ? tx('Not now') : tx('Got it')}
            </div>
          </div>
        )}

        <div
          className="home-card" onClick={toggleBoardMenu}
          style={{ ...cardStyle, background: boardMenu ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.06)', border: boardMenu ? '1px solid rgba(255,255,255,.2)' : '1px solid rgba(255,255,255,.1)', marginBottom: 10 }}
        >
          <CardIcon glyph="⌗" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: '.2px' }}>{tx('Tactics board')}</div>
            <div style={{ fontSize: 12, fontWeight: 500, opacity: 0.62 }}>{tx('Draw and animate your plays')}</div>
          </div>
        </div>

        {boardMenu && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, margin: '0 0 12px', padding: 12, borderRadius: 18, ...raised(.04, .07) }}>
            <div onClick={startNewPlay} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '12px 13px', borderRadius: 12, ...keycap(), color: '#101012', cursor: 'pointer' }}>
              <div style={{ fontSize: 19, lineHeight: 1, fontWeight: 700, fontFamily: COND }}>＋</div>
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>{tx('Create new play')}</div>
            </div>
            <div onClick={toggleLoad} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '12px 13px', borderRadius: 12, ...raised(.06, .09), color: '#fff', cursor: 'pointer' }}>
              <div style={{ fontSize: 16, lineHeight: 1, fontWeight: 700, fontFamily: COND }}>▤</div>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{tx('Load from library')}</div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,.45)' }}>{plays.length ? tx('{0} {0|play|plays} · {1} {1|drill|drills}', nPlays, nDrills) : tx('Nothing saved yet')}</div>
              </div>
              <div style={{ fontSize: 14, color: 'rgba(255,255,255,.4)' }}>{loadOpen ? '▾' : '▸'}</div>
            </div>
            {loadOpen && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {plays.length > 0 && (
                  <div style={{ display: 'flex', background: 'rgba(255,255,255,.05)', borderRadius: 12, padding: 3, gap: 2 }}>
                    {[['all', tx('All')], ['play', tx('Plays')], ['drill', tx('Drills')]].map(([id, label]) => (
                      <div
                        key={id} onClick={() => setHomeFilter(id)}
                        style={{ flex: 1, textAlign: 'center', padding: '6px 4px', borderRadius: 8, fontSize: 11.5, fontWeight: 600, cursor: 'pointer', background: homeFilter === id ? 'rgba(255,255,255,.13)' : 'transparent', color: homeFilter === id ? '#fff' : 'rgba(255,255,255,.5)' }}
                      >
                        {label}
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ maxHeight: 210, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {shownPlays.map((p) => (
                    <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', borderRadius: 12, ...raised(.05, .08) }}>
                      <div onClick={() => openPlayFromHome(p)} style={{ flex: 1, minWidth: 0, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          <div style={{ flex: 'none', padding: '2px 6px', borderRadius: 8, fontSize: 9, fontWeight: 700, letterSpacing: '.4px', textTransform: 'uppercase', background: kindOf(p) === 'drill' ? 'rgba(255,255,255,.12)' : 'rgba(232,177,60,.2)', color: kindOf(p) === 'drill' ? 'rgba(255,255,255,.7)' : ACCENT }}>{KIND_LABEL[kindOf(p)]}</div>
                          <div style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                        </div>
                        <div style={{ fontSize: 11, color: 'rgba(255,255,255,.45)' }}>{playMeta(p)}</div>
                      </div>
                      <div onClick={() => sharePlay(p)} style={{ flex: 'none', padding: '7px 9px', borderRadius: 8, background: 'rgba(232,177,60,.14)', color: ACCENT, fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>{tx('Share')}</div>
                      <div onClick={() => askConfirm({ title: tx('Delete {0}', KIND_LABEL[kindOf(p)].toLowerCase()), message: tx('Delete "{0}"? This can\'t be undone.', p.name), onConfirm: () => removePlay(p) })} style={{ padding: '7px 10px', borderRadius: 8, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.55)', fontSize: 12, cursor: 'pointer' }}>✕</div>
                    </div>
                  ))}
                  {!shownPlays.length && (
                    <div style={{ padding: '10px 2px', fontSize: 12, color: 'rgba(255,255,255,.4)', lineHeight: 1.5 }}>
                      {plays.length ? tx('Nothing filed under {0} yet.', homeFilter === 'drill' ? tx('Drills') : tx('Plays')) : tx('Nothing saved yet — create one and save it from the board.')}
                    </div>
                  )}
                </div>
                <div onClick={openImport} style={{ padding: '9px 4px 2px', textAlign: 'center', fontSize: 12, fontWeight: 600, color: ACCENT, cursor: 'pointer' }}>{tx('Import a play or drill from another coach')}</div>
              </div>
            )}
          </div>
        )}

        <div className="home-card" onClick={openTeams} style={{ ...cardStyle, marginTop: 10 }}>
          <CardIcon glyph="☰" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: '.2px' }}>{tx('Teams & roster')}</div>
            <div style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,.5)' }}>
              {activeTeam ? activeTeam.name + ' · ' + tx('{0} {0|player|players}', activeTeam.roster.length) + ((activeTeam.coaches || []).length ? ' · ' + tx('{0} {0|coach|coaches}', activeTeam.coaches.length) : '') + (teams.length > 1 ? ' ' + tx('· {0} teams', teams.length) : '') : tx('Set up your team roster')}
            </div>
          </div>
        </div>

        <div className="home-card" onClick={openSchedule} style={{ ...cardStyle, marginTop: 10 }}>
          <CardIcon glyph="▦" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: '.2px' }}>{tx('My schedule')}</div>
            <div style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,.5)' }}>{upcoming ? tx('{0} upcoming {0|item|items}', upcoming) : tx('Trainings, games and team events')}</div>
          </div>
        </div>

        <div className="home-card" onClick={openGameDay} style={{ ...cardStyle, marginTop: 10 }}>
          <CardIcon glyph="⚑" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: '.2px' }}>{tx('Game Day')}</div>
            <div style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,.5)' }}>{tx('Quick score, tournaments and game stats')}</div>
          </div>
        </div>

        <div className="home-card" onClick={openPractice} style={{ ...cardStyle, marginTop: 10 }}>
          <CardIcon glyph="⏱" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: '.2px' }}>{tx('Practice')}</div>
            <div style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,.5)' }}>{plans.length || drills.length ? tx('{0} {0|drill|drills} · {1} {1|plan|plans}', drills.length, plans.length) : tx('Build your own drills and sessions')}</div>
          </div>
        </div>

        <div className="home-card" onClick={openAttend} style={{ ...cardStyle, marginTop: 10 }}>
          <CardIcon glyph="☑" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: '.2px' }}>{tx('Attendance')}</div>
            <div style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,.5)' }}>{sessions.length ? tx('{0} {0|session|sessions} tracked', sessions.length) : tx('Track who showed up')}</div>
          </div>
        </div>
      </div>

      <div style={{ marginTop: 'auto', paddingTop: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <a href={DONATE_URL} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12, borderRadius: 12, ...raised(.06, .12), color: ACCENT, fontSize: 13, fontWeight: 700, textDecoration: 'none' }}>
          <span style={{ fontSize: 14 }}>♡</span>
          <span>{tx('Support this project')}</span>
        </a>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '6px 14px' }}>
          <div onClick={() => openInfo('about')} style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,.42)', cursor: 'pointer' }}>{tx('About')}</div>
          <div onClick={() => openInfo('imprint')} style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,.42)', cursor: 'pointer' }}>{tx('Legal notice')}</div>
          <div onClick={() => openInfo('privacy')} style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,.42)', cursor: 'pointer' }}>{tx('Privacy')}</div>
          <div onClick={openBackup} style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,.42)', cursor: 'pointer' }}>{tx('Backup')}</div>
          <div onClick={openSync} style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,.42)', cursor: 'pointer' }}>{tx('Sync devices')}</div>
          <div onClick={() => setLang(lang === 'de' ? 'en' : 'de')} aria-label={lang === 'de' ? 'Switch to English' : 'Auf Deutsch umstellen'} style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,.42)', cursor: 'pointer' }}>🌐 {lang === 'de' ? 'English' : 'Deutsch'}</div>
        </div>
      </div>
      </div>
    </div>
    </>
  )
}
