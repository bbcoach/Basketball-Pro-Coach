// Training tournaments: who is here → random teams → a schedule (knockout bracket
// or everyone-plays-everyone) → results, standings and a final ranking. All plain
// data and pure functions, so the screens only draw it and the logic can be
// tested on its own.
//
// A tournament (`t`):
//   { name, date, phase: 'setup' | 'play', size, format: 'knockout' | 'roundrobin' | 'groups',
//     courts, minutes, gap, start, groups, third, pool: [{ id, name }],
//     teams: [{ id, name, players: [id], group }], matches: [...] }
// A match:
//   { id, round, slot, court, a, b, sa, sb, done, winner, bye, from, next, clock,
//     stage, group, src, third, final, fromLoser }
//   a / b   team ids (null while a knockout place still waits for its feeder match)
//   from    knockout: the two matches whose winners (losers, with fromLoser) play this one
//   next    knockout: { id, side } where the winner goes
//   winner  knockout: the team that goes through (set for a tie too); round robin: unused
//   bye     a first-round place without an opponent: not played, the team just goes on
//   stage   'group' | 'ko' (groups format only; a plain knockout has 'ko' too)
//   group   a group match: the group it belongs to (0 = A)
//   src     the first knockout round after groups: { a, b } = { g, r } (rank r of group g)
//   third   the game for 3rd place; final: the final

import { todayIso } from './dates'

export const SIZES = [1, 2, 3, 4, 5]
export const FORMATS = [['knockout', 'Knockout'], ['roundrobin', 'Round robin'], ['groups', 'Groups + final']]
export const groupLetter = (g) => String.fromCharCode(65 + g)
const QUALIFY = 2 // the best two of every group go on

export function freshTournament() {
  return {
    name: 'Training tournament', date: todayIso(), phase: 'setup',
    size: 2, format: 'knockout', courts: 1, minutes: 8, gap: 2, start: '', groups: 2, third: false,
    pool: [], teams: [], matches: [],
  }
}

export function shuffle(list, rnd = Math.random) {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// How many teams a pool makes at a team size, and how big they get
// ("2–3" when the players do not divide evenly: the rest join teams).
export function teamPlan(nPlayers, size) {
  const n = Math.floor(nPlayers / size)
  if (n < 2) return { teams: 0, min: 0, max: 0 }
  return { teams: n, min: Math.floor(nPlayers / n), max: Math.ceil(nPlayers / n) }
}

export function drawTeams(pool, size, rnd = Math.random, groups = 0) {
  const plan = teamPlan(pool.length, size)
  if (!plan.teams) return []
  const teams = Array.from({ length: plan.teams }, (_, i) => ({ id: 't' + (i + 1), name: 'Team ' + (i + 1), players: [] }))
  shuffle(pool.map((p) => p.id), rnd).forEach((id, i) => teams[i % plan.teams].players.push(id))
  return groups ? regroup(teams, groups) : teams
}

// Teams into groups A, B, … one after the other (the draw order was random)
export const regroup = (teams, groups) => teams.map((x, i) => ({ ...x, group: i % groups }))

// How many groups a number of teams can make: three teams at least in each
export const maxGroups = (nTeams) => Math.min(4, Math.floor(nTeams / 3))
export const groupSizes = (t, groups = t.groups) => Array.from({ length: groups }, (_, g) => t.teams.filter((x) => x.group === g).length)
// null when the groups are fine, otherwise what is wrong
export function groupProblem(t) {
  if (t.format !== 'groups') return null
  const sizes = groupSizes(t)
  const small = sizes.findIndex((n) => n < 3)
  return small >= 0 ? 'Group ' + groupLetter(small) + ' has ' + sizes[small] + ' team' + (sizes[small] === 1 ? '' : 's') + ' — every group needs at least 3.' : null
}

// ── schedule ────────────────────────────────────────────────────────────
// the circle method: every team meets every other once; with an odd number
// somebody has a free round
function roundRobin(ids) {
  const list = ids.slice()
  if (list.length % 2) list.push(null)
  const n = list.length
  const rounds = []
  for (let r = 0; r < n - 1; r++) {
    const m = []
    for (let i = 0; i < n / 2; i++) { const a = list[i]; const b = list[n - 1 - i]; if (a && b) m.push([a, b]) }
    rounds.push(m)
    list.splice(1, 0, list.pop())
  }
  return rounds
}

// the places of a bracket of size p in playing order: 1 v p, then the other
// halves, so the top seeds only meet late
function seedOrder(p) {
  let o = [1]
  while (o.length < p) { const n = o.length * 2; o = o.flatMap((s) => [s, n + 1 - s]) }
  return o
}

const groupRounds = (t) => Math.max(0, ...t.matches.filter((m) => m.stage === 'group').map((m) => m.round))

export function roundName(t, round) {
  if (t.format === 'roundrobin') return 'Round ' + round
  const offset = t.format === 'groups' ? groupRounds(t) : 0
  if (round <= offset) return 'Group stage · round ' + round
  const rounds = Math.max(...t.matches.map((m) => m.round))
  const left = rounds - round
  return left === 0 ? 'Final' : left === 1 ? 'Semi-finals' : left === 2 ? 'Quarter-finals' : 'Round ' + (round - offset)
}
// the heading of one game: the game for 3rd place has its own
export const matchLabel = (t, m) => (m.third ? 'Game for 3rd place' : roundName(t, m.round))

// A knockout needs a winner even when the score is level; a group game or a
// round robin game may end in a draw.
export const needsWinner = (t, m) => t.format === 'knockout' || m.stage === 'ko'

// A bracket whose semi-finals are real games can have a game for 3rd place
export const canHaveThird = (nTeams) => nTeams >= 4

// Teams must already be drawn. Seeds (the knockout order) are the draw order,
// which was random.
export function buildMatches(t) {
  const out = []
  let k = 0
  const mk = (round, a, b, extra) => ({ id: 'm' + ++k, round, slot: 0, court: 1, a, b, sa: 0, sb: 0, done: false, winner: null, bye: false, from: null, next: null, ...extra })
  // a bracket from seeded places: { id } for a known team, { g, r } for "rank r of group g"
  const bracket = (places, offset) => {
    let p = 1
    while (p < places.length) p *= 2
    const order = seedOrder(p)
    let prev = []
    for (let i = 0; i < p; i += 2) {
      const pa = places[order[i] - 1] || null; const pb = places[order[i + 1] - 1] || null
      const m = mk(offset + 1, pa && pa.id ? pa.id : null, pb && pb.id ? pb.id : null, {
        stage: 'ko', bye: !pa || !pb,
        src: (pa && pa.g != null) || (pb && pb.g != null) ? { a: pa && pa.g != null ? pa : null, b: pb && pb.g != null ? pb : null } : null,
      })
      out.push(m); prev.push(m)
    }
    let round = offset + 1
    while (prev.length > 1) {
      round++
      const cur = []
      const last = prev.length === 2
      if (last && t.third && prev.every((m) => !m.bye)) {
        out.push(mk(round, null, null, { stage: 'ko', third: true, fromLoser: true, from: [prev[0].id, prev[1].id] }))
      }
      for (let i = 0; i < prev.length; i += 2) {
        const m = mk(round, null, null, { stage: 'ko', from: [prev[i].id, prev[i + 1].id], final: last })
        prev[i].next = { id: m.id, side: 'a' }; prev[i + 1].next = { id: m.id, side: 'b' }
        out.push(m); cur.push(m)
      }
      prev = cur
    }
  }
  if (t.format === 'roundrobin') {
    roundRobin(t.teams.map((x) => x.id)).forEach((pairs, r) => pairs.forEach(([a, b]) => out.push(mk(r + 1, a, b))))
  } else if (t.format === 'groups') {
    const G = t.groups
    const per = Array.from({ length: G }, (_, g) => roundRobin(t.teams.filter((x) => x.group === g).map((x) => x.id)))
    const rounds = Math.max(...per.map((r) => r.length))
    for (let r = 0; r < rounds; r++) per.forEach((rs, g) => (rs[r] || []).forEach(([a, b]) => out.push(mk(r + 1, a, b, { stage: 'group', group: g }))))
    const seeds = []
    // with three groups the 2nd places go in reverse, so 1st of C does not meet 2nd of C
    for (let rank = 1; rank <= QUALIFY; rank++) for (let i = 0; i < G; i++) seeds.push({ g: G === 3 && rank === 2 ? G - 1 - i : i, r: rank })
    bracket(seeds, rounds)
  } else {
    bracket(t.teams.map((x) => ({ id: x.id })), 0)
  }
  return assignSlots(t, resolve({ ...t, matches: out }).matches)
}

// who plays when and where: a round never starts before the one before has
// been played, and each time slot holds as many matches as there are courts;
// the final always gets a time of its own, after the game for 3rd place
function assignSlots(t, matches) {
  const courts = Math.max(1, t.courts || 1)
  let slot = 0
  const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b)
  const placed = {}
  const put = (list) => {
    list.forEach((m, i) => { placed[m.id] = { slot: slot + Math.floor(i / courts), court: (i % courts) + 1 } })
    if (list.length) slot += Math.ceil(list.length / courts)
  }
  rounds.forEach((r) => {
    const list = matches.filter((m) => m.round === r && !m.bye)
    put(list.filter((m) => !m.final))
    put(list.filter((m) => m.final))
  })
  return matches.map((m) => (placed[m.id] ? { ...m, ...placed[m.id] } : m))
}

export function timeFor(t, slot) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.start || '')
  if (!m) return ''
  return clockAt(+m[1] * 60 + +m[2] + slot * (t.minutes + t.gap))
}
const clockAt = (mins) => { const x = ((mins % 1440) + 1440) % 1440; return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0') }
// playing time of a number of time slots: games and the changeovers between them
const slotsToMinutes = (t, slots) => (slots ? slots * (t.minutes + t.gap) - t.gap : 0)
export const durationText = (mins) => (mins < 60 ? mins + ' min' : Math.floor(mins / 60) + ' h' + (mins % 60 ? ' ' + (mins % 60) + ' min' : ''))

// How long a tournament takes, before the teams are drawn: the schedule for
// that many teams, worked out with stand-in teams. null when it cannot be built.
export function estimate(t, nTeams) {
  if (nTeams < 2) return null
  const teams = Array.from({ length: nTeams }, (_, i) => ({ id: 'e' + i, name: '', players: [] }))
  // the drawn teams when there are any (their groups may have been changed by hand)
  const probe = t.teams.length === nTeams ? t : { ...t, teams: t.format === 'groups' ? regroup(teams, t.groups) : teams }
  if (t.format === 'groups' && (nTeams < 6 || groupProblem(probe))) return null
  const ms = playable({ matches: buildMatches(probe) })
  const slots = new Set(ms.map((m) => m.slot)).size
  const minutes = slotsToMinutes(t, slots)
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.start || '')
  return { games: ms.length, slots, minutes, end: m ? clockAt(+m[1] * 60 + +m[2] + minutes) : '' }
}
// what is left of a running tournament: the time slots that still hold a game to play
export function remaining(t) {
  const slots = new Set(playable(t).filter((m) => !m.done).map((m) => m.slot)).size
  return slotsToMinutes(t, slots)
}

// ── results ─────────────────────────────────────────────────────────────
export function winnerOf(t, m) {
  if (!m.done) return null
  if (m.sa > m.sb) return m.a
  if (m.sb > m.sa) return m.b
  return needsWinner(t, m) ? m.winner : null
}
const loserOf = (t, m) => { const w = winnerOf(t, m); return w ? (w === m.a ? m.b : m.a) : null }

// the team in a place of the knockout after the groups: known once that group
// has been played to the end
function qualifier(t, { g, r }) {
  const games = t.matches.filter((m) => m.stage === 'group' && m.group === g)
  if (!games.length || !games.every((m) => m.done)) return null
  const row = standings(t, g)[r - 1]
  return row ? row.team : null
}

// Knockout places follow from the results of the matches before them (or, after
// the groups, from the group tables); a match whose teams change (an earlier
// result was edited) starts again.
export function resolve(t) {
  if (t.format === 'roundrobin') return t
  const byId = Object.fromEntries(t.matches.map((m) => [m.id, { ...m }]))
  const list = Object.values(byId).sort((x, y) => x.round - y.round)
  list.forEach((m) => {
    if (m.stage === 'group') return
    if (m.from || m.src) {
      let a; let b
      if (m.from) [a, b] = m.from.map((id) => (m.fromLoser ? loserOf(t, byId[id]) : winnerOf(t, byId[id])))
      else { a = m.src.a ? qualifier(t, m.src.a) : null; b = m.src.b ? qualifier(t, m.src.b) : null }
      const same = m.a === a && m.b === b
      m.a = a; m.b = b
      if (!m.bye && !same && m.done) { m.done = false; m.sa = 0; m.sb = 0; m.winner = null }
    }
    if (m.bye) { m.done = true; m.winner = m.a || m.b }
  })
  return { ...t, matches: t.matches.map((m) => byId[m.id]) }
}

export function finishMatch(t, id, sa, sb, winner) {
  const matches = t.matches.map((m) => (m.id === id ? { ...m, sa, sb, done: true, winner: sa === sb ? winner || null : sa > sb ? m.a : m.b } : m))
  return resolve({ ...t, matches })
}
export function reopenMatch(t, id) {
  return resolve({ ...t, matches: t.matches.map((m) => (m.id === id ? { ...m, done: false, winner: null } : m)) })
}

export const playable = (t) => t.matches.filter((m) => !m.bye)
export const isFinished = (t) => t.matches.length > 0 && playable(t).every((m) => m.done)
// the next match in line that has both teams
export function nextMatch(t) {
  return playable(t).filter((m) => !m.done && m.a && m.b).sort((x, y) => x.slot - y.slot || x.court - y.court)[0] || null
}

// The table of everybody, or (with a group) of one group. In the groups format
// only the group games count.
export function standings(t, g) {
  const grouped = g != null
  const teams = grouped ? t.teams.filter((x) => x.group === g) : t.teams
  const rows = Object.fromEntries(teams.map((x) => [x.id, { team: x.id, p: 0, w: 0, l: 0, t: 0, pf: 0, pa: 0, diff: 0, pts: 0 }]))
  const inScope = (m) => (t.format === 'groups' ? m.stage === 'group' && (!grouped || m.group === g) : true)
  playable(t).filter((m) => m.done && inScope(m)).forEach((m) => {
    const A = rows[m.a]; const B = rows[m.b]
    if (!A || !B) return
    A.p++; B.p++; A.pf += m.sa; A.pa += m.sb; B.pf += m.sb; B.pa += m.sa
    if (m.sa > m.sb) { A.w++; B.l++ } else if (m.sb > m.sa) { B.w++; A.l++ } else { A.t++; B.t++ }
  })
  const name = (id) => (t.teams.find((x) => x.id === id) || {}).name || ''
  return Object.values(rows).map((r) => ({ ...r, diff: r.pf - r.pa, pts: r.w * 2 + r.t })).sort((x, y) => y.pts - x.pts || y.diff - x.diff || y.pf - x.pf || name(x.team).localeCompare(name(y.team)))
}

// The final order: the table for a round robin; for a knockout the champion,
// the runner-up, then those who went out in the same round share a place (the
// game for 3rd place splits the two losing semi-finalists). After groups the
// teams that did not go on follow, by their place in the group.
export function ranking(t) {
  if (t.format === 'roundrobin') {
    return standings(t).map((r, i) => ({ place: i + 1, teams: [r.team] }))
  }
  const kos = t.matches.filter((m) => m.stage !== 'group')
  const finalRound = Math.max(...kos.map((m) => m.round))
  const inKo = new Set()
  kos.forEach((m) => { if (m.a) inKo.add(m.a); if (m.b) inKo.add(m.b) })
  const out = {}
  t.teams.forEach((x) => { if (t.format === 'knockout' || inKo.has(x.id)) out[x.id] = 0 })
  playable(t).filter((m) => m.done && m.stage !== 'group' && !m.third).forEach((m) => {
    const w = winnerOf(t, m)
    const l = w === m.a ? m.b : m.a
    if (l) out[l] = Math.max(out[l], m.round)
    if (w && m.round === finalRound) out[w] = finalRound + 1
  })
  const byRound = {}
  Object.entries(out).forEach(([id, r]) => { (byRound[r] = byRound[r] || []).push(id) })
  let list = Object.keys(byRound).map(Number).sort((a, b) => b - a).map((r) => ({ teams: byRound[r] }))
  const third = kos.find((m) => m.third && m.done)
  if (third) {
    const w = winnerOf(t, third)
    const l = w === third.a ? third.b : third.a
    list = list.flatMap((g) => (w && g.teams.includes(w) && g.teams.includes(l) ? [{ teams: [w] }, { teams: [l] }] : [g]))
  }
  if (t.format === 'groups') {
    const rest = []
    for (let g = 0; g < t.groups; g++) standings(t, g).forEach((r, i) => { if (!inKo.has(r.team)) rest.push({ ...r, rank: i }) })
    rest.sort((x, y) => x.rank - y.rank || y.pts - x.pts || y.diff - x.diff || y.pf - x.pf).forEach((r) => list.push({ teams: [r.team] }))
  }
  let place = 1
  return list.map((g) => { const o = { place, teams: g.teams }; place += g.teams.length; return o })
}

// every player's wins and losses (his team's), and the point difference of
// his team's games
export function playerRecords(t) {
  const recs = Object.fromEntries(t.pool.map((p) => [p.id, { id: p.id, name: p.name, w: 0, l: 0, t: 0, diff: 0 }]))
  playable(t).filter((m) => m.done).forEach((m) => {
    ;[[m.a, m.sa, m.sb], [m.b, m.sb, m.sa]].forEach(([tid, mine, theirs]) => {
      const team = t.teams.find((x) => x.id === tid)
      if (!team) return
      const w = winnerOf(t, m)
      team.players.forEach((pid) => {
        const r = recs[pid]; if (!r) return
        r.diff += mine - theirs
        if (w === tid) r.w++; else if (w == null) r.t++; else r.l++
      })
    })
  })
  return Object.values(recs).sort((x, y) => y.w - x.w || y.diff - x.diff || x.name.localeCompare(y.name))
}

// ── changing teams while the tournament runs ────────────────────────────
// Games point at teams, not players, so names and line-ups can change at any
// time without touching a result.
export const renameTeam = (t, id, name) => ({ ...t, teams: t.teams.map((x) => (x.id === id ? { ...x, name: name.slice(0, 18) } : x)) })
export function swapPlayers(t, p, q) {
  const side = (pid) => (pid === p ? q : pid === q ? p : pid)
  return { ...t, teams: t.teams.map((x) => ({ ...x, players: x.players.map(side) })) }
}
// a late arrival: into the pool and onto a team
export function addPlayer(t, teamId, name, id = 'g' + Date.now().toString(36)) {
  const clean = name.trim().slice(0, 32)
  if (!clean) return t
  return { ...t, pool: t.pool.concat([{ id, name: clean[0].toUpperCase() + clean.slice(1) }]), teams: t.teams.map((x) => (x.id === teamId ? { ...x, players: x.players.concat([id]) } : x)) }
}
// someone who leaves; a team keeps at least one player
export function removePlayer(t, pid) {
  const team = t.teams.find((x) => x.players.includes(pid))
  if (!team || team.players.length < 2) return t
  return { ...t, teams: t.teams.map((x) => (x.id === team.id ? { ...x, players: x.players.filter((q) => q !== pid) } : x)) }
}

export const teamName = (t, id) => (t.teams.find((x) => x.id === id) || {}).name || ''
export const teamPlayers = (t, id) => {
  const team = t.teams.find((x) => x.id === id)
  return team ? team.players.map((pid) => (t.pool.find((p) => p.id === pid) || {}).name || '?') : []
}

// what to show for a place that no team holds yet
export function placeLabel(t, m, side) {
  const n = (id) => playable(t).findIndex((x) => x.id === id) + 1
  if (m.from) { const id = m.from[side === 'a' ? 0 : 1]; return (m.fromLoser ? 'Loser' : 'Winner') + ' of game ' + n(id) }
  const sr = m.src && m.src[side]
  if (sr) return (sr.r === 1 ? '1st' : sr.r === 2 ? '2nd' : sr.r + 'th') + ' of group ' + groupLetter(sr.g)
  return '—'
}

const placeWord = (n) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th')
// a plain-text summary to paste into a chat
export function shareText(t) {
  const L = [t.name + (t.date ? ' · ' + t.date : ''), '']
  const finished = isFinished(t)
  const rank = ranking(t)
  if (finished) {
    L.push(t.format === 'roundrobin' ? 'Final table' : 'Final ranking')
    rank.forEach((g) => L.push(placeWord(g.place) + ' ' + g.teams.map((id) => teamName(t, id) + ' (' + teamPlayers(t, id).join(', ') + ')').join(' / ')))
    L.push('')
  }
  if (t.format === 'groups') {
    for (let g = 0; g < t.groups; g++) {
      L.push('Group ' + groupLetter(g))
      standings(t, g).forEach((r, i) => L.push('  ' + (i + 1) + '. ' + teamName(t, r.team) + '  ' + r.w + '–' + (r.l + r.t) + ', ' + r.pts + ' pts'))
    }
    L.push('')
  }
  L.push('Results')
  const labels = []
  playable(t).filter((m) => m.done).forEach((m) => { const l = matchLabel(t, m); if (!labels.includes(l)) labels.push(l) })
  labels.forEach((l) => {
    L.push(l + ':')
    playable(t).filter((m) => m.done && matchLabel(t, m) === l).forEach((m) => L.push('  ' + teamName(t, m.a) + ' ' + m.sa + ' : ' + m.sb + ' ' + teamName(t, m.b)))
  })
  const rec = playerRecords(t).filter((r) => r.w + r.l + r.t > 0)
  if (rec.length) { L.push('', 'Players (W–L)'); rec.forEach((r) => L.push(r.name + '  ' + r.w + '–' + r.l)) }
  return L.join('\n')
}
