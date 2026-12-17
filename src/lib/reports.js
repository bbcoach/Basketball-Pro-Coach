import { tallyFor, gameScore, seasonRecord, gamesPlayed } from './stats'
import { personAttendance, markMeta, personLabel } from './attendance'
import { download } from './download'
import { ACCENT } from '../state/config'
import { playStepSvgs } from './playSvg'
import { HALF, FULL } from './board-geometry'
import { todayIso } from './dates'
import { groupLetter, isFinished, matchLabel, placeLabel, playable, playerRecords, ranking, standings, teamName, teamPlayers, timeFor, winnerOf } from './tournament'

const longDate = (d) => d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

function gameSlug(game) {
  if (!game) return 'boxscore'
  const opp = game.type === 'practice' ? 'freeplay' : (game.opponent || 'game').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
  return (game.date || 'boxscore') + '-' + opp
}

function esc(v) {
  return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
}

// Shared print-report styling so every PDF export (box score, attendance, …)
// reads as the same document family instead of drifting apart one export at
// a time. Not bled to the physical page edge — a print/@page margin trick
// that isn't honored the same way in a plain on-screen preview once broke
// the attendance report's header this way, so exports stay in normal flow.
function reportStyles(pageSize) {
  return `
    @page{size:${pageSize};margin:18mm 16mm}
    *{box-sizing:border-box}
    body{font-family:'Barlow',Arial,sans-serif;color:#171717;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact;font-variant-numeric:tabular-nums}
    .topbar{height:5px;background:${ACCENT};border-radius:99px;margin:0 0 20px}
    header{display:flex;align-items:center;gap:12px;margin-bottom:22px}
    .logo{width:38px;height:38px;flex:none;border-radius:11px;background:${MARK_TILE};display:flex;align-items:center;justify-content:center}
    h1{font-family:'Barlow Condensed',sans-serif;font-style:italic;font-weight:800;font-size:23px;letter-spacing:.3px;text-transform:uppercase;margin:0;line-height:1.05}
    h2{font-family:'Barlow Condensed',sans-serif;font-style:italic;font-weight:700;font-size:15px;letter-spacing:.3px;text-transform:uppercase;color:${ACCENT};margin:1px 0 0}
    .meta{margin-left:auto;text-align:right;font-size:11px;color:#888;line-height:1.6}
    .meta .headline{font-size:12.5px;font-weight:700;color:#333}
    h3{font-family:'Barlow Condensed',sans-serif;font-style:italic;font-weight:700;font-size:13px;text-transform:uppercase;letter-spacing:.4px;color:#555;margin:26px 0 8px}
    table{border-collapse:collapse;width:100%;font-size:12.5px}
    th{font-size:9.5px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#999;text-align:left;padding:0 8px 6px;border-bottom:2px solid #222}
    td{padding:8px;border-bottom:1px solid #ececec;vertical-align:middle}
    footer{margin-top:26px;padding-top:10px;border-top:1px solid #eee;display:flex;justify-content:space-between;font-size:9.5px;color:#aaa}
    footer b{color:#777;font-family:'Barlow Condensed',sans-serif;font-style:italic;letter-spacing:.3px}
  `
}

function reportHead(title) {
  return `<meta charset="utf-8"><title>${esc(title)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link href="https://fonts.googleapis.com/css2?family=Barlow:wght@500;600;700&family=Barlow+Condensed:ital,wght@0,700;1,800&display=swap" rel="stylesheet">`
}

// The app's mark — the same gold sphere and halo ring as Logo.jsx and the
// app icon. It keeps its dark tile on paper (see .logo) rather than being
// re-inked for white: the halo is defined by the dark gap between ball and
// ring, which a white ground would wash out, and a printed report showing
// the exact app icon is the more recognisable of the two anyway. Seams run
// slightly heavier than on screen because this renders smaller.
//
// The halo uses fully opaque gradient stops, pre-blended against the tile
// colour, where the on-screen Logo fades gold in and out with stop-opacity.
// Safari's print-to-PDF on iOS drops gradient stop-opacity, which turned
// that transparent gap-and-fade into a solid gold disc. The tile behind is
// always MARK_TILE, so mixing the gold into it up front (85% gold →
// #c79835) draws the same ring with no transparency for a renderer to lose.
const MARK_TILE = '#0a0a0b'
function markSvg(px) {
  return `<svg width="${px}" height="${px}" viewBox="0 0 48 48">
    <defs>
      <radialGradient id="mark-sphere" cx="31%" cy="27%" r="82%">
        <stop offset="0%" stop-color="#ffe9b0"/>
        <stop offset="38%" stop-color="#d49a2e"/>
        <stop offset="100%" stop-color="#201405"/>
      </radialGradient>
      <radialGradient id="mark-halo" cx="50%" cy="50%" r="50%">
        <stop offset="65%" stop-color="${MARK_TILE}"/>
        <stop offset="76%" stop-color="${MARK_TILE}"/>
        <stop offset="86%" stop-color="#c79835"/>
        <stop offset="100%" stop-color="${MARK_TILE}"/>
      </radialGradient>
    </defs>
    <circle cx="24" cy="24" r="23" fill="url(#mark-halo)"/>
    <circle cx="24" cy="24" r="15" fill="url(#mark-sphere)"/>
    <path d="M9 24H39M24 9V39M14 12.5C21 18 21 30 14 35.5M34 12.5C27 18 27 30 34 35.5" fill="none" stroke="#140d03" stroke-width="1.6" opacity=".6"/>
  </svg>`
}

function reportHeader({ title, subtitle, metaLines }) {
  const meta = metaLines.filter(Boolean).map((l, i) => (i === 0 ? `<span class="headline">${esc(l)}</span>` : esc(l))).join('<br>')
  return `<div class="topbar"></div>
    <header>
      <div class="logo">${markSvg(32)}</div>
      <div>
        <h1>${esc(title)}</h1>
        <h2>${esc(subtitle)}</h2>
      </div>
      <div class="meta">${meta}</div>
    </header>`
}

// Empty string, not "0W–0L", when no game has an opponent score entered —
// a record nobody kept shouldn't print as a record of nothing happening.
function recordText(games) {
  const r = seasonRecord(games)
  if (!r.tracked) return ''
  return ' · ' + r.w + 'W–' + r.l + 'L' + (r.t ? '–' + r.t + 'T' : '')
}

function reportFooter() {
  return '<footer><span><b>Basketball Pro Coach</b></span><span>basketballprocoach.com</span></footer>'
}

// Printing used to open the report in a new window/tab via window.open() —
// on a phone (and worse, inside the installed PWA/TWA build) that new
// window can come up with no visible back button or address bar at all,
// leaving a coach stuck on the print preview with no way back into the app.
// A hidden iframe sidesteps the problem entirely: the report is printed
// straight out of an off-screen frame in the *current* document, so nothing
// ever navigates away in the first place — there's nothing to "get back"
// from once the native print/share sheet closes.
function openReportWindow(html, fallbackName) {
  try {
    const iframe = document.createElement('iframe')
    // A4 size (at 96 dpi), still off-screen: Safari on iOS lays the printout out at the
    // frame's own width and then scales it to the paper, so a 1px frame came out too big
    iframe.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:794px;height:1123px;border:0'
    document.body.appendChild(iframe)
    const doc = iframe.contentDocument
    doc.open(); doc.write(html); doc.close()

    let cleaned = false
    const cleanup = () => {
      if (cleaned) return
      cleaned = true
      iframe.remove()
    }
    // `afterprint` fires reliably on desktop once the dialog closes; mobile
    // share sheets don't always fire it, so a generous fallback timer
    // guarantees the iframe doesn't linger forever either way.
    iframe.contentWindow.addEventListener('afterprint', cleanup)
    setTimeout(cleanup, 120000)

    const doPrint = () => {
      try {
        iframe.contentWindow.focus()
        iframe.contentWindow.print()
      } catch {
        // Printing failed outright — fall back to a plain download so the
        // export still goes somewhere instead of a dead end.
        download(new Blob([html], { type: 'text/html' }), fallbackName)
        cleanup()
      }
    }
    // wait for the fonts and for pictures (a club logo) so they are on the paper
    const images = Array.from(doc.images || []).map((img) => (img.complete ? null : new Promise((res) => { img.onload = res; img.onerror = res })))
    const fonts = doc.fonts && doc.fonts.ready ? doc.fonts.ready.catch(() => {}) : new Promise((res) => setTimeout(res, 500))
    Promise.all([fonts, ...images]).then(doPrint, doPrint)
  } catch {
    download(new Blob([html], { type: 'text/html' }), fallbackName)
  }
}

// `players` is either a plain roster array, or one already tagged with a
// `side` ('A'/'B') for a two-team game — box score / CSV export split into
// per-side tables whenever `game.twoTeam` is set, and treat everything as
// one team otherwise (an untagged player has no `.side`, which just never
// matches 'A'/'B' and falls through to the single-table path unaffected).
function boxRows(players, log) {
  const tot = { pts: 0, fgm: 0, fga: 0, fg3m: 0, fg3a: 0, ftm: 0, fta: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0 }
  const rows = players.map((p) => {
    const t = tallyFor(log, p.id)
    Object.keys(tot).forEach((k) => { tot[k] += t[k] || 0 })
    return { num: p.num || '–', name: p.name, cells: [t.pts, t.fgm + '/' + t.fga, t.fg3m + '/' + (t.fg3m + t.fg3a), t.ftm + '/' + (t.ftm + t.fta), t.reb, t.ast, t.stl, t.blk, t.tov, t.pf] }
  })
  // The team total row keeps a genuinely blank number cell — it isn't a
  // player without a number, it's not a player at all, so '–' would be the
  // wrong claim to make there.
  return { rows, totRow: { num: '', name: 'Team', cells: [tot.pts, tot.fgm + '/' + tot.fga, tot.fg3m + '/' + (tot.fg3m + tot.fg3a), tot.ftm + '/' + (tot.ftm + tot.fta), tot.reb, tot.ast, tot.stl, tot.blk, tot.tov, tot.pf] }, pts: tot.pts }
}

export function exportBoxCsv(players, log, game) {
  const head = ['Number', 'Player', 'PTS', 'FGM', 'FGA', '3PM', '3PA', 'FTM', 'FTA', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF']
  const rowsFor = (list) => list.map((p) => {
    const t = tallyFor(log, p.id)
    return [p.num, p.name, t.pts, t.fgm, t.fga, t.fg3m, t.fg3m + t.fg3a, t.ftm, t.ftm + t.fta, t.reb, t.ast, t.stl, t.blk, t.tov, t.pf]
  })
  const rows = game && game.twoTeam
    ? [[game.teamAName || 'Team A']].concat(rowsFor(players.filter((p) => p.side === 'A')), [[game.teamBName || 'Team B']], rowsFor(players.filter((p) => p.side === 'B')))
    : rowsFor(players)
  const csv = [head].concat(rows).map((r) => r.join(',')).join('\n')
  download(new Blob([csv], { type: 'text/csv' }), gameSlug(game) + '.csv')
}

function boxTableHtml(head, tr, players, log, title) {
  const { rows, totRow } = boxRows(players, log)
  const heading = title ? `<h3>${esc(title)}</h3>` : ''
  return heading + '<table><thead>' + tr(head, 'th') + '</thead><tbody>' +
    rows.map((r) => tr([r.num, r.name].concat(r.cells), 'td')).join('') +
    tr([totRow.num, totRow.name].concat(totRow.cells), 'td', 'total') + '</tbody></table>'
}

export function exportBoxPdf(players, log, teamName, game) {
  const head = ['#', 'Player', 'PTS', 'FG', '3P', 'FT', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF']
  const tr = (cells, tag, cls) => "<tr class='" + (cls || '') + "'>" + cells.map((c) => '<' + tag + '>' + esc(c) + '</' + tag + '>').join('') + '</tr>'
  const date = longDate(game ? new Date(game.date + 'T12:00:00') : new Date())
  const opponent = game ? (game.type === 'practice' ? 'Free play' : (game.opponent ? 'vs ' + game.opponent : 'Game')) : ''

  let tablesHtml
  let metaLines
  if (game && game.twoTeam) {
    const teamAName = game.teamAName || 'Team A'
    const teamBName = game.teamBName || 'Team B'
    const ptsA = boxRows(players.filter((p) => p.side === 'A'), log).pts
    const ptsB = boxRows(players.filter((p) => p.side === 'B'), log).pts
    tablesHtml = boxTableHtml(head, tr, players.filter((p) => p.side === 'A'), log, teamAName) +
      boxTableHtml(head, tr, players.filter((p) => p.side === 'B'), log, teamBName)
    metaLines = [date, `${teamAName} ${ptsA} – ${ptsB} ${teamBName}`]
  } else {
    tablesHtml = boxTableHtml(head, tr, players, log)
    const res = gameScore(game)
    metaLines = [date, opponent + (res ? ` · ${res.us} – ${res.them}` : ''), log.length + ' logged actions']
  }

  const html = `<!doctype html><html><head>${reportHead('Box score')}<style>
      ${reportStyles('A4 landscape')}
      table{font-size:12px}
      th,td{text-align:center}
      th:nth-child(2),td:nth-child(2){text-align:left}
      tr.total td{font-weight:700;border-top:2px solid #111;border-bottom:none;background:rgba(232,177,60,.1)}
    </style></head><body>
    ${reportHeader({ title: teamName || 'Basketball Pro Coach', subtitle: 'Box score', metaLines })}
    ${tablesHtml}
    ${reportFooter()}
    </body></html>`

  openReportWindow(html, gameSlug(game) + '.html')
}

// The columns of the season sheet, in order. `cell` builds one value from a
// player's tally (t) and games played (gp); `has` says whether a tally holds
// anything for it, which is how a coach sees what was actually tracked.
const avg = (v, gp) => (gp ? (v / gp).toFixed(1) : '0.0')
export const SEASON_COLS = [
  { id: 'gp', label: 'GP', cell: (t, gp) => gp, has: (t, gp) => gp > 0 },
  { id: 'pts', label: 'PTS', cell: (t) => t.pts, has: (t) => t.pts > 0 },
  { id: 'ppg', label: 'PPG', cell: (t, gp) => avg(t.pts, gp), has: (t) => t.pts > 0 },
  { id: 'fg', label: 'FG', cell: (t) => t.fgm + '/' + t.fga, has: (t) => t.fga > 0 },
  { id: 'fg3', label: '3P', cell: (t) => t.fg3m + '/' + (t.fg3m + t.fg3a), has: (t) => t.fg3m + t.fg3a > 0 },
  { id: 'ft', label: 'FT', cell: (t) => t.ftm + '/' + (t.ftm + t.fta), has: (t) => t.ftm + t.fta > 0 },
  { id: 'reb', label: 'REB', cell: (t, gp) => avg(t.reb, gp), has: (t) => t.reb > 0 },
  { id: 'ast', label: 'AST', cell: (t, gp) => avg(t.ast, gp), has: (t) => t.ast > 0 },
  { id: 'stl', label: 'STL', cell: (t, gp) => avg(t.stl, gp), has: (t) => t.stl > 0 },
  { id: 'blk', label: 'BLK', cell: (t, gp) => avg(t.blk, gp), has: (t) => t.blk > 0 },
  { id: 'tov', label: 'TO', cell: (t, gp) => avg(t.tov, gp), has: (t) => t.tov > 0 },
  { id: 'pf', label: 'PF', cell: (t, gp) => avg(t.pf, gp), has: (t) => t.pf > 0 },
]

function seasonRows(roster, allGames) {
  const games = allGames.filter((g) => g.type !== 'practice')
  const log = games.flatMap((g) => g.log)
  const rows = roster
    .map((p) => ({ p, t: tallyFor(log, p.id), gp: gamesPlayed(games, p.id) }))
    .sort((a, b) => b.t.pts - a.t.pts)
  return { games, rows }
}

// Which columns have anything in them for this roster and these games
export function seasonColsWithData(roster, allGames) {
  const { rows } = seasonRows(roster, allGames)
  return SEASON_COLS.filter((c) => rows.some(({ t, gp }) => c.has(t, gp))).map((c) => c.id)
}

// Free play games are just practice reps, not part of the season record —
// excluded here so a coach's per-game averages aren't diluted by scrimmages.
// `colIds` picks the stat columns (all of them when left out), because a
// sheet full of zeros for what was never tracked looks empty.
export function exportSeasonPdf(roster, allGames, teamName, colIds) {
  const { games, rows } = seasonRows(roster, allGames)
  const cols = SEASON_COLS.filter((c) => !colIds || colIds.indexOf(c.id) >= 0)
  const head = ['#', 'Player'].concat(cols.map((c) => c.label))
  const tr = (cells, tag, cls) => "<tr class='" + (cls || '') + "'>" + cells.map((c) => '<' + tag + '>' + esc(c) + '</' + tag + '>').join('') + '</tr>'

  const body = rows.map(({ p, t, gp }, i) => tr([i + 1, p.name].concat(cols.map((c) => c.cell(t, gp))), 'td')).join('')
  const note = cols.some((c) => ['ppg', 'reb', 'ast', 'stl', 'blk', 'tov', 'pf'].indexOf(c.id) >= 0)
    ? 'PTS totals the season, the rest average per game played'
    : 'Season totals'

  const generatedDate = longDate(new Date())

  const html = `<!doctype html><html><head>${reportHead('Season stats')}<style>
      ${reportStyles('A4 landscape')}
      table{font-size:12px}
      th,td{text-align:center}
      th:nth-child(2),td:nth-child(2){text-align:left}
    </style></head><body>
    ${reportHeader({ title: teamName || 'Basketball Pro Coach', subtitle: 'Season stats', metaLines: [generatedDate, games.length + ' game' + (games.length === 1 ? '' : 's') + ' tracked' + recordText(games), note] })}
    <table><thead>${tr(head, 'th')}</thead><tbody>${body || '<tr><td colspan="' + head.length + '" style="color:#aaa;padding:10px 8px">No games tracked yet.</td></tr>'}</tbody></table>
    ${reportFooter()}
    </body></html>`

  openReportWindow(html, 'season-stats.html')
}

function pctColorFor(pct, hasData) {
  if (!hasData) return '#aaa'
  if (pct >= 80) return '#4da864'
  if (pct >= 55) return '#b8860f'
  return '#c1662e'
}

export function exportAttendancePdf(roster, coaches, sessions, teamName) {
  const today = todayIso()
  const pastSessions = sessions.filter((s) => s.date <= today)
  const total = pastSessions.length

  const playerRows = roster
    .map((p) => {
      const inn = pastSessions.filter((s) => (s.marks || {})[p.id] === 'in').length
      const injured = pastSessions.filter((s) => (s.marks || {})[p.id] === 'inj').length
      const pct = total ? Math.round((inn / total) * 100) : 0
      return { p, inn, injured, pct }
    })
    .sort((a, b) => b.pct - a.pct || b.inn - a.inn)

  const coachRows = coaches
    .map((c) => ({ c, inn: pastSessions.filter((s) => (s.coachMarks || {})[c.id] === 'in').length }))
    .sort((a, b) => b.inn - a.inn)

  const bar = (pct, color) =>
    `<div class="bar"><div class="bar-fill" style="width:${pct}%;background:${color}"></div></div>`

  const playerHtml = playerRows.map(({ p, inn, injured, pct }, i) => {
    const color = pctColorFor(pct, !!total)
    return `<tr>
      <td class="rank">${i + 1}</td>
      <td class="num">${esc(p.num || '–')}</td>
      <td class="name">${esc(p.name)}</td>
      <td class="sessions">${inn} / ${total}${injured ? `<span class="inj"> · ${injured} inj.</span>` : ''}</td>
      <td class="pctcell">${bar(pct, color)}<span class="pct" style="color:${color}">${total ? pct + '%' : '–'}</span></td>
    </tr>`
  }).join('')

  const coachHtml = coachRows.map(({ c, inn }) => `<tr>
      <td class="name" colspan="3">${esc(c.name)}</td>
      <td class="sessions" colspan="2">${inn} / ${total}</td>
    </tr>`).join('')

  const now = new Date()
  const generatedDate = longDate(now)
  const generatedTime = now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

  const html = `<!doctype html><html><head>${reportHead('Training attendance')}<style>
      ${reportStyles('A4 portrait')}
      td.rank{width:22px;color:#bbb;font-weight:700;font-size:11px}
      td.num{width:30px;color:#888;font-weight:700}
      td.name{font-weight:600}
      td.sessions{color:#555;white-space:nowrap}
      .inj{color:#c1662e}
      td.pctcell{display:flex;align-items:center;gap:9px;min-width:140px}
      .bar{flex:1;height:6px;border-radius:99px;background:#eee;overflow:hidden}
      .bar-fill{height:100%;border-radius:99px}
      .pct{flex:none;width:38px;text-align:right;font-weight:700;font-size:12.5px}
    </style></head><body>
    ${reportHeader({ title: teamName || 'Basketball Pro Coach', subtitle: 'Training attendance', metaLines: [generatedDate, generatedTime + ' · ' + total + ' session' + (total === 1 ? '' : 's') + ' counted'] })}
    <h3>Players — by attendance</h3>
    <table><thead><tr><th></th><th>#</th><th>Player</th><th>Sessions</th><th>Attendance</th></tr></thead>
      <tbody>${playerHtml || '<tr><td colspan="5" style="color:#aaa;padding:10px 8px">No players on the roster yet.</td></tr>'}</tbody>
    </table>
    ${coaches.length ? `<h3>Coaches</h3><table><tbody>${coachHtml}</tbody></table>` : ''}
    ${reportFooter()}
    </body></html>`

  openReportWindow(html, 'attendance-summary.html')
}

// Medium length on purpose: a table of twenty sessions with a spelled-out
// weekday and month per row wraps and shoves the other columns around.
function fmtDateRow(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

// One person's attendance, session by session — the sheet a coach wants in
// hand for a conversation about why someone keeps missing Thursdays. Built
// from the same personAttendance() the on-screen detail uses, so the two
// cannot disagree about a count.
export function exportPersonAttendancePdf(person, kind, sessions, teamName, plans) {
  const today = todayIso()
  const { rows, counts } = personAttendance(person, kind, sessions, today, plans)
  const isCoach = kind === 'coach'

  const rowHtml = rows.map((r) => {
    const m = markMeta(r.mark)
    // Print colours are the screen's, except the "absent" grey, which is set
    // light enough to read on a dark board and would be nearly invisible on
    // paper.
    const color = r.mark === 'out' ? '#8a8a8a' : r.mark ? m.color : '#aaaaaa'
    return `<tr>
      <td class="d">${esc(fmtDateRow(r.date))}</td>
      <td class="t">${esc(r.time || '')}</td>
      <td class="pl">${esc(r.planName || '')}</td>
      <td class="mk" style="color:${color};font-weight:700">${esc(m.label)}</td>
    </tr>`
  }).join('')

  const chip = (label, n) => `<span class="chip"><b>${n}</b> ${esc(label)}</span>`
  const summary = [
    chip(isCoach ? 'attended' : 'present', counts.in),
    counts.inj ? chip('injured', counts.inj) : '',
    chip('absent', counts.out),
    counts.none ? chip('not recorded', counts.none) : '',
  ].filter(Boolean).join('')

  const generatedDate = longDate(new Date())

  const html = `<!doctype html><html><head>${reportHead('Attendance — ' + personLabel(person, kind))}<style>
      ${reportStyles('A4 portrait')}
      td.d{font-weight:600;white-space:nowrap}
      td.t{width:58px;color:#777;white-space:nowrap}
      td.pl{color:#777}
      td.mk{width:96px;text-align:right;white-space:nowrap}
      .tally{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 4px}
      .chip{font-size:11.5px;color:#555;background:#f2f2f2;border-radius:99px;padding:5px 11px}
      .chip b{color:#171717;font-size:12.5px}
      .head{font-family:'Barlow Condensed',sans-serif;font-style:italic;font-weight:800;font-size:19px;text-transform:uppercase;letter-spacing:.3px;margin:0 0 10px}
      .rate{font-weight:700;color:${pctColorFor(counts.pct, !!counts.total)}}
    </style></head><body>
    ${reportHeader({
      title: teamName || 'Basketball Pro Coach',
      subtitle: isCoach ? 'Coach attendance' : 'Player attendance',
      metaLines: [generatedDate, counts.total + ' session' + (counts.total === 1 ? '' : 's') + ' counted'],
    })}
    <div class="head">${esc(personLabel(person, kind))} — <span class="rate">${counts.total ? counts.pct + '%' : '–'}</span></div>
    <div class="tally">${summary}</div>
    <table><thead><tr><th>Session</th><th>Time</th><th>Trained</th><th>Attendance</th></tr></thead>
      <tbody>${rowHtml || '<tr><td colspan="4" style="color:#aaa;padding:10px 8px">No past sessions yet.</td></tr>'}</tbody>
    </table>
    ${reportFooter()}
    </body></html>`

  const slug = (personLabel(person, kind) || 'person').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
  openReportWindow(html, 'attendance-' + (slug || 'person') + '.html')
}

// A single still image showing every step of a play at once gets unreadable
// fast — this prints one clean tile per step instead, so a long, many-step
// play stays legible as a handout. Also sidesteps the whole canvas/video
// export pipeline entirely (no MediaRecorder involved).
export function exportPlayStepsPdf(play) {
  const svgs = playStepSvgs(play)
  // The court's ratio is baked in as a padding-top percentage (padding
  // percentages resolve against the container's *width*, so this yields an
  // exact height) rather than the `aspect-ratio` property — Mobile Safari's
  // print/PDF pipeline has been seen ignoring `aspect-ratio` and falling
  // back to some other height for the tile, squashing the court. The
  // padding trick is old enough that every print engine sizes it correctly
  // no matter how it handles the newer property. Half and full court have
  // different ratios (1500×1400 vs 1500×2800), so this has to match
  // whichever the play actually uses, not one fixed number for both.
  const vb = play.view === 'full' ? FULL : HALF
  const [, , vbW, vbH] = vb.split(' ').map(Number)
  const padTop = ((vbH / vbW) * 100).toFixed(3) + '%'
  const tileHtml = (svg, i) => `<div class="tile"><div class="tile-head">Step ${i + 1}</div><div class="tile-court-wrap" style="padding-top:${padTop}"><div class="tile-court">${svg}</div></div></div>`

  // A DIN A4 sheet only has room for so much — rather than let the browser's
  // print engine reflow tiles across pages on its own (which is what used
  // to happen here, and which print/PDF pipelines have proven unreliable
  // about, especially on mobile), lay out fixed 3×3 pages of tiles
  // ourselves and force a hard page break between them. Every page then
  // prints as one predictable A4 sheet instead of an arbitrary, engine-
  // dependent split.
  const COLS = 3
  // A full-court tile is roughly twice as tall as a half-court one (the
  // court itself is twice as long), so 3 rows of them doesn't actually fit
  // on one A4 sheet the way 3 rows of half-court tiles does — cap it at 2
  // rows instead so a full-court page still comes out as one clean sheet.
  const ROWS_PER_PAGE = play.view === 'full' ? 2 : 3
  const PAGE_SIZE = COLS * ROWS_PER_PAGE
  const pages = []
  for (let i = 0; i < svgs.length; i += PAGE_SIZE) pages.push(svgs.slice(i, i + PAGE_SIZE))
  const pagesHtml = pages.map((pageSvgs, p) => {
    const offset = p * PAGE_SIZE
    // Only non-last pages force a break — the footer follows right after
    // this markup as a sibling, not inside the last .page div, so a plain
    // `.page:last-child` selector would never match (the footer is always
    // the actual last child) and every page would break, leaving a stray
    // blank page at the end.
    const cls = p < pages.length - 1 ? 'page page-break' : 'page'
    return `<div class="${cls}"><div class="tiles">${pageSvgs.map((svg, i) => tileHtml(svg, offset + i)).join('')}</div></div>`
  }).join('')

  const generatedDate = longDate(new Date())

  const html = `<!doctype html><html><head>${reportHead(play.name || 'Play')}<style>
      ${reportStyles('A4 portrait')}
      .page-break{page-break-after:always}
      .tiles{display:grid;grid-template-columns:repeat(${COLS},1fr);gap:14px}
      .tile{border:1px solid #eee;border-radius:12px;overflow:hidden;break-inside:avoid}
      .tile-head{font-family:'Barlow Condensed',sans-serif;font-style:italic;font-weight:700;font-size:11px;text-transform:uppercase;letter-spacing:.4px;color:#fff;background:${ACCENT};padding:5px 9px}
      .tile-court-wrap{position:relative;width:100%}
      .tile-court{position:absolute;inset:0;background:#8a5e34}
    </style></head><body>
    ${reportHeader({ title: play.name || 'Untitled play', subtitle: 'Play — step by step', metaLines: [generatedDate, svgs.length + ' step' + (svgs.length === 1 ? '' : 's')] })}
    ${pagesHtml}
    ${reportFooter()}
    </body></html>`

  openReportWindow(html, (play.name || 'play').replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '-steps.html')
}

// A tournament on paper: the schedule with times and results, the table or the
// final ranking, and what each player won.
export function exportTournamentPdf(t) {
  const tr = (cells, tag, cls) => "<tr class='" + (cls || '') + "'>" + cells.map((c) => '<' + tag + '>' + esc(c) + '</' + tag + '>').join('') + '</tr>'
  const name = (id) => teamName(t, id)
  const withPlayers = (id) => name(id) + ' (' + teamPlayers(t, id).join(', ') + ')'
  const matches = playable(t).slice().sort((a, b) => a.slot - b.slot || a.court - b.court)
  const showTime = !!t.start
  const head = (showTime ? ['Time'] : []).concat(t.courts > 1 ? ['Court'] : [], ['Round', 'Game', 'Result'])
  const sched = matches.map((m) => tr((showTime ? [timeFor(t, m.slot)] : []).concat(t.courts > 1 ? [m.court] : [], [
    matchLabel(t, m) + (m.stage === 'group' ? ' · Group ' + groupLetter(m.group) : ''), (m.a ? name(m.a) : placeLabel(t, m, 'a')) + ' – ' + (m.b ? name(m.b) : placeLabel(t, m, 'b')), m.done ? m.sa + ' : ' + m.sb : '',
  ]), 'td')).join('')
  const rank = ranking(t)
  const placeWord = (n) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th')
  const tableOf = (rows) => '<table><thead>' + tr(['#', 'Team', 'P', 'W', 'L', '+/−', 'Pts'], 'th') + '</thead><tbody>' + rows.map((r, i) => tr([i + 1, withPlayers(r.team), r.p, r.w, r.l + r.t, r.diff, r.pts], 'td')).join('') + '</tbody></table>'
  const rankTable = '<table><thead>' + tr(['Place', 'Team'], 'th') + '</thead><tbody>' + rank.map((g) => tr([placeWord(g.place), g.teams.map(withPlayers).join(' / ')], 'td')).join('') + '</tbody></table>'
  const table = t.format === 'roundrobin' ? tableOf(standings(t))
    : t.format === 'groups' ? Array.from({ length: t.groups }, (_, g) => '<h3>Group ' + groupLetter(g) + '</h3>' + tableOf(standings(t, g))).join('') + '<h3>Final ranking</h3>' + rankTable
      : rankTable
  const rec = playerRecords(t).filter((r) => r.w + r.l + r.t > 0)
  const done = isFinished(t)
  const champ = done && rank[0] && rank[0].teams.length === 1 ? rank[0].teams[0] : null
  const banner = champ ? `<div class="champ"><div class="champ-cap">${t.format === 'roundrobin' ? 'Winners' : 'Champions'}</div><div class="champ-name">${esc(name(champ))}</div><div class="champ-players">${esc(teamPlayers(t, champ).join(' · '))}</div></div>` : ''
  const players = rec.length ? '<table><thead>' + tr(['Player', 'W–L', '+/−'], 'th') + '</thead><tbody>' + rec.map((r) => tr([r.name, r.w + '–' + r.l, r.diff], 'td')).join('') + '</tbody></table>' : ''
  const html = `<!doctype html><html><head>${reportHead(t.name)}<style>
      ${reportStyles('A4 portrait')}
      table{font-size:12px;margin-bottom:14px}
      th,td{text-align:left}
      h3{margin:14px 0 6px}
      ${BRACKET_CSS}
      .champ{border:2px solid ${ACCENT};border-radius:14px;padding:12px 16px;text-align:center;margin:0 0 6px;background:#fdf6e7}
      .champ-cap{font-size:10px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#a87a1c}
      .champ-name{font-family:'Barlow Condensed',sans-serif;font-style:italic;font-weight:800;font-size:28px;text-transform:uppercase;line-height:1.1}
      .champ-players{font-size:12px;color:#555}
    </style></head><body>
    ${reportHeader({ title: t.name, subtitle: done ? 'Bracket and results' : 'Game plan and results', metaLines: [longDate(new Date((t.date || todayIso()) + 'T12:00:00')), t.teams.length + ' teams · ' + t.minutes + ' min per game'] })}
    ${banner}
    ${bracketHtml(t)}
    <h3>Schedule</h3>
    <table><thead>${tr(head, 'th')}</thead><tbody>${sched}</tbody></table>
    <h3>${t.format === 'roundrobin' ? 'Table' : t.format === 'groups' ? 'Groups' : 'Ranking'}</h3>
    ${table}
    ${players ? '<h3>Players</h3>' + players : ''}
    ${reportFooter()}
    </body></html>`
  openReportWindow(html, slugOf(t.name || 'tournament') + '.html')
}

const slugOf = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'tournament'

// The knockout drawn as a bracket: one column per round, the winners marked.
// Printed as plain boxes in flex columns, which every print engine lays out the
// same way (no canvas, no SVG lines to go missing).
const BRACKET_CSS = `
  .bracket{display:flex;gap:12px;margin:4px 0 10px;break-inside:avoid}
  .b-col{flex:1;min-width:0;display:flex;flex-direction:column}
  .b-head{font-family:'Barlow Condensed',sans-serif;font-style:italic;font-weight:700;font-size:11.5px;text-transform:uppercase;letter-spacing:.4px;color:${ACCENT};margin-bottom:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .b-games{flex:1;display:flex;flex-direction:column;justify-content:space-around;gap:8px}
  .b-game{border:1px solid #d9d9d9;border-radius:8px;overflow:hidden;font-size:11px}
  .b-game.bye{opacity:.45}
  .b-row{display:flex;gap:6px;padding:5px 7px;align-items:center}
  .b-row + .b-row{border-top:1px solid #ececec}
  .b-row .n{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}
  .b-row .s{font-weight:800}
  .b-row.win{background:#fbefd3}
  .b-row.win .n{font-weight:800}
  .b-row.tbd .n{color:#aaa;font-weight:500}
  .b-label{font-size:9px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#999;margin:10px 0 3px}
`
function bracketHtml(t) {
  if (t.format === 'roundrobin') return ''
  const kos = t.matches.filter((m) => m.stage !== 'group')
  if (!kos.length) return ''
  const rounds = [...new Set(kos.map((m) => m.round))].sort((a, b) => a - b)
  const firstCount = kos.filter((m) => m.round === rounds[0]).length
  const box = (m) => {
    const w = winnerOf(t, m)
    const row = (id, score, side) => {
      const label = id ? teamName(t, id) : m.bye ? 'bye' : placeLabel(t, m, side)
      return `<div class="b-row${m.done && !m.bye && w === id ? ' win' : ''}${id ? '' : ' tbd'}"><span class="n">${esc(label)}</span>${m.done && !m.bye ? `<span class="s">${score}</span>` : ''}</div>`
    }
    return `<div class="b-game${m.bye ? ' bye' : ''}">${row(m.a, m.sa, 'a')}${row(m.b, m.sb, 'b')}</div>`
  }
  const cols = rounds.map((r) => {
    const ms = kos.filter((m) => m.round === r)
    const main = ms.filter((m) => !m.third)
    const third = ms.find((m) => m.third)
    const head = matchLabel(t, main[0] || ms[0])
    const games = third
      ? `<div style="flex:1"></div>${main.map(box).join('')}<div style="flex:1;display:flex;flex-direction:column;justify-content:flex-end"><div class="b-label">Game for 3rd place</div>${box(third)}</div>`
      : main.map(box).join('')
    return `<div class="b-col"><div class="b-head">${esc(head)}</div><div class="b-games">${games}</div></div>`
  }).join('')
  const height = Math.max(150, firstCount * 62 + 20)
  return `<h3>${t.format === 'groups' ? 'Knockout' : 'Bracket'}</h3><div class="bracket" style="height:${height}px">${cols}</div>`
}

// Certificates: one A4 page each, for the teams on the first places (`top`),
// for every player of those teams or one per team, in German or English.
const CERT_TEXT = {
  de: { title: 'Urkunde', place: (n) => n + '. Platz', champ: () => 'Turniersieger', with: 'mit', locale: 'de-DE' },
  en: { title: 'Certificate', place: (n) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th') + ' place', champ: (team) => (team ? 'Champions' : 'Champion'), with: 'with', locale: 'en-GB' },
}
const MEDAL = { 1: ACCENT, 2: '#8f969e', 3: '#b0703a' }

export function exportCertificates(t, { top = 3, perPlayer = true, lang = 'de', logo = 'app', clubLogo = '' } = {}) {
  const L = CERT_TEXT[lang] || CERT_TEXT.en
  const date = new Date((t.date || todayIso()) + 'T12:00:00').toLocaleDateString(L.locale, { day: 'numeric', month: 'long', year: 'numeric' })
  const pages = []
  ranking(t).filter((g) => g.place <= top).forEach((g) => g.teams.forEach((id) => {
    const players = teamPlayers(t, id)
    const team = teamName(t, id)
    if (perPlayer) players.forEach((p) => pages.push({ place: g.place, big: p, sub: L.with + ' ' + team + (players.length > 1 ? ' · ' + players.filter((q) => q !== p).join(', ') : ''), team: false }))
    else pages.push({ place: g.place, big: team, sub: players.join(' · '), team: true })
  }))
  if (!pages.length) return
  const page = (c, i) => {
    const col = MEDAL[c.place] || '#777'
    return `<section class="cert${i < pages.length - 1 ? ' brk' : ''}" style="--c:${col}"><div class="frame">
      <div class="inner">
        ${logo === 'club' && /^data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+$/.test(clubLogo) ? `<img class="club" src="${clubLogo}" alt="">` : logo === 'none' ? '' : `<div class="logo">${markSvg(54)}</div>`}
        <div class="title">${esc(L.title)}</div>
        <div class="event">${esc(t.name)}</div>
        <div class="date">${esc(date)}</div>
        <div class="place">${esc(L.place(c.place))}</div>
        ${c.place === 1 ? `<div class="champ">${esc(L.champ(c.team))}</div>` : ''}
        <div class="big">${esc(c.big)}</div>
        <div class="sub">${esc(c.sub)}</div>
      </div>
    </div></section>`
  }
  const html = `<!doctype html><html lang="${lang}"><head>${reportHead(L.title + ' · ' + t.name)}<style>
    @page{size:A4 portrait;margin:12mm}
    *{box-sizing:border-box}
    body{margin:0;font-family:'Barlow',Arial,sans-serif;color:#171717;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    /* The frame's height follows its width (padding-top is a share of the width), not a
       fixed length: Safari on iOS scales the whole page to its own print margins, so a
       height in mm came out taller than the paper. 136 % fits A4 with any usual margins. */
    .cert{position:relative;width:100%;padding-top:136%;break-inside:avoid;page-break-inside:avoid}
    .frame{position:absolute;inset:0;padding:3mm;border:2.5mm solid var(--c);border-radius:5mm}
    .brk{break-after:page;page-break-after:always}
    .inner{height:100%;border:.6mm solid var(--c);border-radius:3mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:12mm 14mm}
    .logo{width:66px;height:66px;border-radius:18px;background:${MARK_TILE};display:flex;align-items:center;justify-content:center}
    .club{display:block;max-width:62mm;max-height:34mm;object-fit:contain}
    .title{font-family:'Barlow Condensed',sans-serif;font-style:italic;font-weight:800;font-size:64px;letter-spacing:6px;text-transform:uppercase;line-height:1;margin-top:12mm}
    .event{font-size:20px;font-weight:700;margin-top:7mm}
    .date{font-size:14px;color:#777;margin-top:1.5mm}
    .place{font-family:'Barlow Condensed',sans-serif;font-style:italic;font-weight:800;font-size:86px;text-transform:uppercase;color:var(--c);line-height:1;margin-top:16mm}
    .champ{font-size:13px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#777;margin-top:3mm}
    .big{font-family:'Barlow Condensed',sans-serif;font-style:italic;font-weight:800;font-size:50px;text-transform:uppercase;line-height:1.05;margin-top:14mm;max-width:100%;overflow-wrap:anywhere}
    .sub{font-size:16px;color:#555;margin-top:4mm;max-width:100%}
  </style></head><body>${pages.map(page).join('')}</body></html>`
  openReportWindow(html, 'certificates-' + slugOf(t.name || 'tournament') + '.html')
}
