import { useState } from 'react'
import { ACCENT } from '../../state/config'
import { SIZES, FORMATS, teamPlan, drawTeams, buildMatches, regroup, maxGroups, groupLetter, groupProblem, estimate, durationText } from '../../lib/tournament'
import { card, cap, h2, chip, bigBtn, input } from './ui'
import { tx } from '../../lib/i18n'

// Setting a tournament up: who is here, how big the teams are, how it is played,
// then the draw (which can be done again, and corrected by swapping players).
export default function Setup({ T, setT, roster, others, people, setPeople, onCreated, wide }) {
  const [guestIn, setGuestIn] = useState('')
  const [pick, setPick] = useState(null) // a player picked in the teams below, to swap with another
  const [showOthers, setShowOthers] = useState(false)

  const cands = roster.map((p) => ({ id: p.id, name: p.name, num: p.num }))
  const sel = T.sel || cands.map((c) => c.id)
  const guests = people // players added by name, kept for the next tournament
  const otherPlayers = others.flatMap((tm) => tm.roster.map((p) => ({ id: p.id, name: p.name, team: tm.name })))
  const all = cands.concat(guests, otherPlayers)
  const chosen = all.filter((c) => sel.includes(c.id))
  const plan = teamPlan(chosen.length, T.size)
  const drawn = T.teams.length > 0

  // changing who plays or how big the teams are makes the draw stale
  const patch = (p, stale) => setT((t) => ({ ...t, ...p, ...(stale ? { teams: [] } : null) }))
  const toggle = (id) => patch({ sel: sel.includes(id) ? sel.filter((x) => x !== id) : sel.concat([id]) }, true)
  // one or many names at once ("Max, Tom, Jonas" or one per line); a name that is already there gets a number
  const addGuests = () => {
    const taken = new Set(all.map((c) => c.name.toLowerCase()))
    const fresh = []
    guestIn.split(/[,;\n]+/).map((n) => n.trim().slice(0, 32)).filter(Boolean).map((n) => n[0].toUpperCase() + n.slice(1)).forEach((n, i) => {
      let name = n
      for (let k = 2; taken.has(name.toLowerCase()); k++) name = n + ' ' + k
      taken.add(name.toLowerCase())
      fresh.push({ id: 'g' + Date.now().toString(36) + i, name })
    })
    if (!fresh.length) return
    setPeople(guests.concat(fresh))
    patch({ sel: sel.concat(fresh.map((g) => g.id)) }, true)
    setGuestIn('')
  }
  // a pasted list (one name per line) must not run together in a one-line field
  const pasteNames = (e) => {
    const t = e.clipboardData.getData('text')
    if (!/[\r\n]/.test(t)) return
    e.preventDefault()
    setGuestIn((v) => (v ? v + ', ' : '') + t.trim().split(/\r?\n+/).join(', '))
  }
  const removeGuest = (id) => { setPeople(guests.filter((g) => g.id !== id)); patch({ sel: sel.filter((x) => x !== id) }, true) }
  const draw = () => { setPick(null); setT((t) => ({ ...t, pool: chosen.map((c) => ({ id: c.id, name: c.name })), teams: drawTeams(chosen, t.size, Math.random, t.format === 'groups' ? t.groups : 0) })) }
  const setFormat = (format) => setT((t) => ({ ...t, format, teams: format === 'groups' ? regroup(t.teams, t.groups) : t.teams }))
  const setGroups = (groups) => setT((t) => ({ ...t, groups, teams: regroup(t.teams, groups) }))
  // a team into the next group, to even the groups out by hand
  const moveTeam = (id) => setT((t) => ({ ...t, teams: t.teams.map((x) => (x.id === id ? { ...x, group: ((x.group || 0) + 1) % t.groups } : x)) }))
  const groupsMax = maxGroups(plan.teams)
  const est = estimate(T, plan.teams)
  const problem = T.format === 'groups' ? (plan.teams < 6 ? tx('Groups need at least 6 teams (3 in each group).') : drawn ? groupProblem(T) : null) : null
  const rename = (id, name) => setT((t) => ({ ...t, teams: t.teams.map((x) => (x.id === id ? { ...x, name: name.slice(0, 18) } : x)) }))
  const swap = (tid, pid) => {
    if (!pick) { setPick({ tid, pid }); return }
    if (pick.pid === pid) { setPick(null); return }
    setT((t) => ({
      ...t,
      teams: t.teams.map((x) => {
        if (x.id === pick.tid && x.id === tid) return x
        if (x.id === pick.tid) return { ...x, players: x.players.map((q) => (q === pick.pid ? pid : q)) }
        if (x.id === tid) return { ...x, players: x.players.map((q) => (q === pid ? pick.pid : q)) }
        return x
      }),
    }))
    setPick(null)
  }
  const create = () => { setT((t) => ({ ...t, phase: 'play', matches: buildMatches(t) })); onCreated() }
  const nameOf = (id) => (T.pool.find((p) => p.id === id) || {}).name || '?'

  const stepper = (label, value, set, min, max, unit) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ ...cap, flex: 1 }}>{label}</div>
      <div onClick={() => set(Math.max(min, value - 1))} aria-label={tx('Less {0}', label)} style={chip(false, { width: 36, padding: 0 })}>−</div>
      <div style={{ minWidth: 62, textAlign: 'center', fontSize: 15, fontWeight: 800, color: '#fff' }}>{value}{unit}</div>
      <div onClick={() => set(Math.min(max, value + 1))} aria-label={tx('More {0}', label)} style={chip(false, { width: 36, padding: 0 })}>＋</div>
    </div>
  )

  return (
    <div style={{ display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: 12, alignItems: 'start', padding: wide ? '0 18px 24px' : '0 14px 24px' }}>
      {/* on a wide screen the squad stays in view on the left while the rest is set up on the right */}
      <div style={{ ...card, ...(wide ? { position: 'sticky', top: 0 } : null) }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
          <div style={h2}>{tx('Who is here?')}</div>
          <div style={{ flex: 1, ...cap, textAlign: 'right' }}>{tx('{0} {0|player|players}', chosen.length)}</div>
          <div onClick={() => patch({ sel: cands.map((c) => c.id).concat(guests.map((g) => g.id)) }, true)} style={chip(false, { minHeight: 28, padding: '0 9px', fontSize: 11.5 })}>{tx('All')}</div>
          <div onClick={() => patch({ sel: [] }, true)} style={chip(false, { minHeight: 28, padding: '0 9px', fontSize: 11.5 })}>{tx('None')}</div>
        </div>
        {cands.length > 0 && <div style={{ ...cap, marginBottom: 6 }}>{tx('Your squad')}</div>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {cands.map((c) => <div key={c.id} onClick={() => toggle(c.id)} role="checkbox" aria-checked={sel.includes(c.id)} style={chip(sel.includes(c.id))}>{c.name}</div>)}
        </div>
        {guests.length > 0 && <div style={{ ...cap, margin: (cands.length ? '12px' : '0') + ' 0 6px' }}>{tx('Added by name')}</div>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {guests.map((g) => (
            <div key={g.id} role="checkbox" aria-checked={sel.includes(g.id)} style={chip(sel.includes(g.id), { paddingRight: 6 })}>
              <span onClick={() => toggle(g.id)}>{g.name}</span>
              <span onClick={() => removeGuest(g.id)} aria-label={tx('Remove {0}', g.name)} style={{ opacity: 0.65, padding: '0 4px', fontSize: 14 }}>✕</span>
            </div>
          ))}
        </div>
        <div style={{ ...cap, margin: '12px 0 6px' }}>{cands.length ? tx('Someone not in the squad?') : tx('Who is here? Just type the names.')}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input value={guestIn} onChange={(e) => setGuestIn(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addGuests() }} onPaste={pasteNames} placeholder={tx('Names, separated by commas')} aria-label={tx('Add players by name')} style={{ ...input, flex: 1 }} />
          <div onClick={addGuests} role="button" style={chip(false, { height: 40 })}>{tx('Add')}</div>
        </div>
        <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.4)', marginTop: 6 }}>{tx('Added players stay in the list for the next tournament. Tap ✕ to remove one. Tap “None” above to play with added players only.')}</div>
        {others.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <div onClick={() => setShowOthers((v) => !v)} style={{ fontSize: 12.5, fontWeight: 700, color: ACCENT, cursor: 'pointer' }}>{tx('{0} Players of your other teams', showOthers ? '▾' : '▸')}</div>
            {showOthers && others.map((tm) => (
              <div key={tm.id} style={{ marginTop: 8 }}>
                <div style={cap}>{tm.name}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 5 }}>
                  {tm.roster.map((p) => <div key={p.id} onClick={() => toggle(p.id)} role="checkbox" aria-checked={sel.includes(p.id)} style={chip(sel.includes(p.id))}>{p.name}</div>)}
                  {tm.roster.length === 0 && <div style={{ fontSize: 12, color: 'rgba(255,255,255,.4)' }}>{tx('No players.')}</div>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
      <div style={card}>
        <div style={{ ...h2, marginBottom: 10 }}>{tx('How is it played?')}</div>
        <div style={cap}>{tx('Name')}</div>
        <input value={T.name} onChange={(e) => patch({ name: e.target.value.slice(0, 40) })} onBlur={() => { if (!T.name.trim()) patch({ name: tx('Training tournament') }) }} aria-label={tx('Tournament name')} style={{ ...input, width: '100%', margin: '6px 0 12px' }} />
        <div style={cap}>{tx('Players per team')}</div>
        <div style={{ display: 'flex', gap: 6, margin: '6px 0 4px' }}>
          {SIZES.map((n) => <div key={n} onClick={() => patch({ size: n }, true)} style={chip(T.size === n, { flex: 1 })}>{n}v{n}</div>)}
        </div>
        <div style={{ fontSize: 12.5, color: plan.teams ? 'rgba(255,255,255,.6)' : '#e0806f', marginBottom: 12 }}>
          {plan.teams
            ? tx('{0} teams of {1}{2}', plan.teams, plan.min === plan.max ? plan.min : plan.min + '–' + plan.max, plan.min !== plan.max ? tx(' (the rest join a team)') : '')
            : tx('Needs at least {0} players for 2 teams of {1}', 2 * T.size, T.size)}
        </div>
        <div style={cap}>{tx('Format')}</div>
        <div style={{ display: 'flex', gap: 6, margin: '6px 0 12px' }}>
          {FORMATS.map(([id, label]) => <div key={id} onClick={() => setFormat(id)} style={chip(T.format === id, { flex: 1, padding: '0 6px', fontSize: 13 })}>{label}</div>)}
        </div>
        {T.format === 'groups' && (
          <>
            <div style={cap}>{tx('Groups')}</div>
            <div style={{ display: 'flex', gap: 6, margin: '6px 0 4px' }}>
              {[2, 3, 4].map((n) => <div key={n} onClick={n <= groupsMax ? () => setGroups(n) : undefined} style={chip(T.groups === n, { flex: 1, opacity: n <= groupsMax ? 1 : 0.35 })}>{n}</div>)}
            </div>
            <div style={{ fontSize: 12.5, color: problem ? '#e0806f' : 'rgba(255,255,255,.6)', marginBottom: 12 }}>
              {problem || tx('Everyone plays everyone in their group, then the best two of each group go into the knockout.')}
            </div>
          </>
        )}
        {T.format !== 'roundrobin' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <div style={{ ...cap, flex: 1 }}>{tx('Game for 3rd place')}</div>
            <div onClick={() => patch({ third: false })} style={chip(!T.third, { minHeight: 34, padding: '0 14px' })}>{tx('No')}</div>
            <div onClick={() => patch({ third: true })} style={chip(!!T.third, { minHeight: 34, padding: '0 14px' })}>{tx('Yes')}</div>
          </div>
        )}
        <div style={cap}>{tx('Courts')}</div>
        <div style={{ display: 'flex', gap: 6, margin: '6px 0 12px' }}>
          {[1, 2, 3, 4].map((n) => <div key={n} onClick={() => patch({ courts: n })} style={chip(T.courts === n, { flex: 1 })}>{n}</div>)}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {stepper(tx('Game length'), T.minutes, (v) => patch({ minutes: v }), 2, 40, ' min')}
          {stepper(tx('Changeover'), T.gap, (v) => patch({ gap: v }), 0, 10, ' min')}
          <div style={{ borderRadius: 14, background: est ? 'rgba(232,177,60,.1)' : 'rgba(255,255,255,.04)', border: '1px solid ' + (est ? 'rgba(232,177,60,.45)' : 'rgba(255,255,255,.07)'), padding: '10px 12px' }}>
            <div style={{ ...cap, color: est ? ACCENT : undefined }}>{tx('Estimated time')}</div>
            {est ? (
              <>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#fff', marginTop: 2 }}>about {durationText(est.minutes)}{est.end ? <span style={{ fontSize: 14, fontWeight: 700, color: 'rgba(255,255,255,.65)' }}>{' '}{tx('· ends around {0}', est.end)}</span> : null}</div>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,.55)', marginTop: 2 }}>{tx('{0} games in {1} {1|time slot|time slots}{2} · {3} min per game + {4} min changeover. Timeouts and breaks not included.', est.games, est.slots, T.courts > 1 ? ' ' + tx('on {0} courts', T.courts) : '', T.minutes, T.gap)}</div>
              </>
            ) : <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,.5)', marginTop: 2 }}>{tx('Shows up once there are enough players for this format.')}</div>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ ...cap, flex: 1 }}>{tx('First game at (optional, adds clock times)')}</div>
            <input type="time" value={T.start} onChange={(e) => patch({ start: e.target.value })} aria-label={tx('First game at')} style={{ ...input, width: 110, textAlign: 'center' }} />
          </div>
        </div>
      </div>

      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: drawn ? 10 : 0 }}>
          <div style={{ ...h2, flex: 1 }}>{tx('Teams')}</div>
          <div onClick={plan.teams ? draw : undefined} style={bigBtn(!!plan.teams, { minHeight: 40, padding: '0 16px', fontSize: 14 })}>{drawn ? tx('Draw again') : tx('Draw teams')}</div>
        </div>
        {drawn && (
          <>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,.5)', marginBottom: 8 }}>{tx('Not happy? Tap a player, then another one, to swap them.')}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {T.teams.map((tm) => (
                <div key={tm.id} style={{ borderRadius: 14, background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.07)', padding: 10 }}>
                  {T.format === 'groups' && <div onClick={() => moveTeam(tm.id)} role="button" aria-label={tx('Move {0} to the next group', tm.name)} style={chip(false, { float: 'right', minHeight: 28, padding: '0 10px', fontSize: 12, marginTop: 2 })}>{tx('Group {0} ⇄', groupLetter(tm.group || 0))}</div>}
                  <input value={tm.name} onChange={(e) => rename(tm.id, e.target.value)} aria-label={tx('Name of {0}', tm.name)} style={{ ...input, height: 32, width: T.format === 'groups' ? 'calc(100% - 96px)' : '100%', fontFamily: "'Barlow Condensed',sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 17, textTransform: 'uppercase', color: ACCENT, background: 'transparent', border: 'none', padding: 0, marginBottom: 6 }} />
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {tm.players.map((pid) => <div key={pid} onClick={() => swap(tm.id, pid)} style={chip(pick && pick.pid === pid)}>{nameOf(pid)}</div>)}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div onClick={drawn && !problem ? create : undefined} style={bigBtn(drawn && !problem)}>{T.format === 'knockout' ? tx('Create bracket') : tx('Create schedule')}</div>
      {!drawn && <div style={{ textAlign: 'center', fontSize: 12, color: 'rgba(255,255,255,.4)', marginTop: -4 }}>{tx('Draw the teams first.')}</div>}
      {drawn && problem && <div style={{ textAlign: 'center', fontSize: 12, color: '#e0806f', marginTop: -4 }}>{problem}</div>}
      </div>
    </div>
  )
}
