// Training tournaments: who is here → random teams → a schedule (knockout bracket
// or everyone-plays-everyone) → results, standings and a final ranking. All plain
// data and pure functions, so the screens only draw it and the logic can be
// tested on its own.
//
// A tournament (`t`):
//   { name, date, phase: 'setup' | 'play', size, format: 'knockout' | 'roundrobin',
//     courts, minutes, gap, start, pool: [{ id, name }], teams: [{ id, name, players: [id] }],
//     matches: [...] }
// A match:
//   { id, round, slot, court, a, b, sa, sb, done, winner, bye, from, next, clock }
//   a / b   team ids (null while a knockout place still waits for its feeder match)
//   from    knockout: the two matches whose winners play this one (null in round 1)
//   next    knockout: { id, side } where the winner goes
//   winner  knockout: the team that goes through (set for a tie too); round robin: unused
//   bye     a first-round place without an opponent: not played, the team just goes on

export const SIZES = [1, 2, 3, 4, 5]
export const FORMATS = [['knockout', 'Knockout'], ['roundrobin', 'Round robin']]

export function freshTournament() {
  return {
    name: 'Training tournament', date: new Date().toISOString().slice(0, 10), phase: 'setup',
    size: 2, format: 'knockout', courts: 1, minutes: 8, gap: 2, start: '',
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

export function drawTeams(pool, size, rnd = Math.random) {
  const plan = teamPlan(pool.length, size)
  if (!plan.teams) return []
  const teams = Array.from({ length: plan.teams }, (_, i) => ({ id: 't' + (i + 1), name: 'Team ' + (i + 1), players: [] }))
  shuffle(pool.map((p) => p.id), rnd).forEach((id, i) => teams[i % plan.teams].players.push(id))
  return teams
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

export function roundName(t, round) {
  if (t.format !== 'knockout') return 'Round ' + round
  const rounds = Math.max(...t.matches.map((m) => m.round))
  const left = rounds - round
  return left === 0 ? 'Final' : left === 1 ? 'Semi-finals' : left === 2 ? 'Quarter-finals' : 'Round ' + round
}

// Teams must already be drawn. Seeds (the knockout order) are the draw order,
// which was random.
export function buildMatches(t) {
  const ids = t.teams.map((x) => x.id)
  const out = []
  let k = 0
  const mk = (round, a, b, extra) => ({ id: 'm' + ++k, round, slot: 0, court: 1, a, b, sa: 0, sb: 0, done: false, winner: null, bye: false, from: null, next: null, ...extra })
  if (t.format === 'roundrobin') {
    roundRobin(ids).forEach((pairs, r) => pairs.forEach(([a, b]) => out.push(mk(r + 1, a, b))))
  } else {
    let p = 1
    while (p < ids.length) p *= 2
    const order = seedOrder(p)
    let prev = []
    for (let i = 0; i < p; i += 2) {
      const a = ids[order[i] - 1] || null; const b = ids[order[i + 1] - 1] || null
      const m = mk(1, a, b, { bye: !a || !b })
      out.push(m); prev.push(m)
    }
    let round = 1
    while (prev.length > 1) {
      round++
      const cur = []
      for (let i = 0; i < prev.length; i += 2) {
        const m = mk(round, null, null, { from: [prev[i].id, prev[i + 1].id] })
        prev[i].next = { id: m.id, side: 'a' }; prev[i + 1].next = { id: m.id, side: 'b' }
        out.push(m); cur.push(m)
      }
      prev = cur
    }
  }
  return assignSlots(t, resolve({ ...t, matches: out }).matches)
}

// who plays when and where: a round never starts before the one before has
// been played, and each time slot holds as many matches as there are courts
function assignSlots(t, matches) {
  const courts = Math.max(1, t.courts || 1)
  let slot = 0
  const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b)
  const placed = {}
  rounds.forEach((r) => {
    const list = matches.filter((m) => m.round === r && !m.bye)
    list.forEach((m, i) => { placed[m.id] = { slot: slot + Math.floor(i / courts), court: (i % courts) + 1 } })
    if (list.length) slot += Math.ceil(list.length / courts)
  })
  return matches.map((m) => (placed[m.id] ? { ...m, ...placed[m.id] } : m))
}

export function timeFor(t, slot) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.start || '')
  if (!m) return ''
  const mins = (+m[1] * 60 + +m[2] + slot * (t.minutes + t.gap)) % 1440
  return String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0')
}

// ── results ─────────────────────────────────────────────────────────────
export function winnerOf(t, m) {
  if (!m.done) return null
  if (m.sa > m.sb) return m.a
  if (m.sb > m.sa) return m.b
  return t.format === 'knockout' ? m.winner : null
}

// Knockout places follow from the results of the matches before them; a
// match whose teams change (an earlier result was edited) starts again.
export function resolve(t) {
  if (t.format !== 'knockout') return t
  const byId = Object.fromEntries(t.matches.map((m) => [m.id, { ...m }]))
  const list = Object.values(byId).sort((x, y) => x.round - y.round)
  list.forEach((m) => {
    if (m.round === 1) {
      if (m.bye) { m.done = true; m.winner = m.a || m.b }
    } else {
      const w = m.from.map((id) => winnerOf(t, byId[id]))
      const same = m.a === w[0] && m.b === w[1]
      m.a = w[0]; m.b = w[1]
      if (!same && m.done) { m.done = false; m.sa = 0; m.sb = 0; m.winner = null }
    }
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

export function standings(t) {
  const rows = Object.fromEntries(t.teams.map((x) => [x.id, { team: x.id, p: 0, w: 0, l: 0, t: 0, pf: 0, pa: 0, diff: 0, pts: 0 }]))
  playable(t).filter((m) => m.done).forEach((m) => {
    const A = rows[m.a]; const B = rows[m.b]
    if (!A || !B) return
    A.p++; B.p++; A.pf += m.sa; A.pa += m.sb; B.pf += m.sb; B.pa += m.sa
    if (m.sa > m.sb) { A.w++; B.l++ } else if (m.sb > m.sa) { B.w++; A.l++ } else { A.t++; B.t++ }
  })
  const name = (id) => (t.teams.find((x) => x.id === id) || {}).name || ''
  return Object.values(rows).map((r) => ({ ...r, diff: r.pf - r.pa, pts: r.w * 2 + r.t })).sort((x, y) => y.pts - x.pts || y.diff - x.diff || y.pf - x.pf || name(x.team).localeCompare(name(y.team)))
}

// The final order: the table for a round robin, and for a knockout the
// champion, the runner-up, then those who went out in the same round share a place.
export function ranking(t) {
  if (t.format !== 'knockout') {
    const rows = standings(t)
    return rows.map((r, i) => ({ place: i + 1, teams: [r.team] }))
  }
  const finalRound = Math.max(...t.matches.map((m) => m.round))
  const out = {}
  t.teams.forEach((x) => { out[x.id] = 0 })
  playable(t).filter((m) => m.done).forEach((m) => {
    const w = winnerOf(t, m)
    const l = w === m.a ? m.b : m.a
    if (l) out[l] = Math.max(out[l], m.round)
    if (w && m.round === finalRound) out[w] = finalRound + 1
  })
  const groups = {}
  Object.entries(out).forEach(([id, r]) => { (groups[r] = groups[r] || []).push(id) })
  let place = 1
  return Object.keys(groups).map(Number).sort((a, b) => b - a).map((r) => { const g = { place, teams: groups[r] }; place += groups[r].length; return g })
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

export const teamName = (t, id) => (t.teams.find((x) => x.id === id) || {}).name || ''
export const teamPlayers = (t, id) => {
  const team = t.teams.find((x) => x.id === id)
  return team ? team.players.map((pid) => (t.pool.find((p) => p.id === pid) || {}).name || '?') : []
}

const placeWord = (n) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th')
// a plain-text summary to paste into a chat
export function shareText(t) {
  const L = [t.name + (t.date ? ' · ' + t.date : ''), '']
  const finished = isFinished(t)
  const rank = ranking(t)
  if (finished) {
    L.push(t.format === 'knockout' ? 'Final ranking' : 'Final table')
    rank.forEach((g) => L.push(placeWord(g.place) + ' ' + g.teams.map((id) => teamName(t, id) + ' (' + teamPlayers(t, id).join(', ') + ')').join(' / ')))
    L.push('')
  }
  L.push('Results')
  ;[...new Set(playable(t).map((m) => m.round))].sort((a, b) => a - b).forEach((r) => {
    const ms = playable(t).filter((m) => m.round === r && m.done)
    if (!ms.length) return
    L.push(roundName(t, r) + ':')
    ms.forEach((m) => L.push('  ' + teamName(t, m.a) + ' ' + m.sa + ' : ' + m.sb + ' ' + teamName(t, m.b)))
  })
  const rec = playerRecords(t).filter((r) => r.w + r.l + r.t > 0)
  if (rec.length) { L.push('', 'Players (W–L)'); rec.forEach((r) => L.push(r.name + '  ' + r.w + '–' + r.l)) }
  return L.join('\n')
}
