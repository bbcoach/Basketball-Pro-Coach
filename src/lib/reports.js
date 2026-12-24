import { tallyFor, gameScore, seasonRecord, gamesPlayed } from './stats'
import { personAttendance, markMeta, personLabel } from './attendance'
import { download } from './download'
import { ACCENT } from '../state/config'
import { playStepSvgs } from './playSvg'
import { HALF, FULL } from './board-geometry'
import { todayIso } from './dates'
import { groupLetter, isFinished, matchLabel, placeLabel, playable, playerRecords, ranking, standings, teamName, teamPlayers, timeFor, winnerOf } from './tournament'
import { tx, txc, ordinal, locale } from './i18n'

const longDate = (d) => d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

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
  return ' · ' + r.w + tx('W') + '–' + r.l + tx('L') + (r.t ? '–' + r.t + tx('T') : '')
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
  return { rows, totRow: { num: '', name: tx('Team'), cells: [tot.pts, tot.fgm + '/' + tot.fga, tot.fg3m + '/' + (tot.fg3m + tot.fg3a), tot.ftm + '/' + (tot.ftm + tot.fta), tot.reb, tot.ast, tot.stl, tot.blk, tot.tov, tot.pf] }, pts: tot.pts }
}

export function exportBoxCsv(players, log, game) {
  const head = [tx('Number'), tx('Player'), 'PTS', 'FGM', 'FGA', '3PM', '3PA', 'FTM', 'FTA', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF']
  const rowsFor = (list) => list.map((p) => {
    const t = tallyFor(log, p.id)
    return [p.num, p.name, t.pts, t.fgm, t.fga, t.fg3m, t.fg3m + t.fg3a, t.ftm, t.ftm + t.fta, t.reb, t.ast, t.stl, t.blk, t.tov, t.pf]
  })
  const rows = game && game.twoTeam
    ? [[game.teamAName || tx('Team A')]].concat(rowsFor(players.filter((p) => p.side === 'A')), [[game.teamBName || tx('Team B')]], rowsFor(players.filter((p) => p.side === 'B')))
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
  const head = ['#', tx('Player'), 'PTS', 'FG', '3P', 'FT', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF']
  const tr = (cells, tag, cls) => "<tr class='" + (cls || '') + "'>" + cells.map((c) => '<' + tag + '>' + esc(c) + '</' + tag + '>').join('') + '</tr>'
  const date = longDate(game ? new Date(game.date + 'T12:00:00') : new Date())
  const opponent = game ? (game.type === 'practice' ? tx('Free play') : (game.opponent ? 'vs ' + game.opponent : tx('Game'))) : ''

  let tablesHtml
  let metaLines
  if (game && game.twoTeam) {
    const teamAName = game.teamAName || tx('Team A')
    const teamBName = game.teamBName || tx('Team B')
    const ptsA = boxRows(players.filter((p) => p.side === 'A'), log).pts
    const ptsB = boxRows(players.filter((p) => p.side === 'B'), log).pts
    tablesHtml = boxTableHtml(head, tr, players.filter((p) => p.side === 'A'), log, teamAName) +
      boxTableHtml(head, tr, players.filter((p) => p.side === 'B'), log, teamBName)
    metaLines = [date, `${teamAName} ${ptsA} – ${ptsB} ${teamBName}`]
  } else {
    tablesHtml = boxTableHtml(head, tr, players, log)
    const res = gameScore(game)
    metaLines = [date, opponent + (res ? ` · ${res.us} – ${res.them}` : ''), tx('{0} logged actions', log.length)]
  }

  const html = `<!doctype html><html><head>${reportHead(tx('Box score'))}<style>
      ${reportStyles('A4 landscape')}
      table{font-size:12px}
      th,td{text-align:center}
      th:nth-child(2),td:nth-child(2){text-align:left}
      tr.total td{font-weight:700;border-top:2px solid #111;border-bottom:none;background:rgba(232,177,60,.1)}
    </style></head><body>
    ${reportHeader({ title: teamName || 'Basketball Pro Coach', subtitle: tx('Box score'), metaLines })}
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
  const head = ['#', tx('Player')].concat(cols.map((c) => c.label))
  const tr = (cells, tag, cls) => "<tr class='" + (cls || '') + "'>" + cells.map((c) => '<' + tag + '>' + esc(c) + '</' + tag + '>').join('') + '</tr>'

  const body = rows.map(({ p, t, gp }, i) => tr([i + 1, p.name].concat(cols.map((c) => c.cell(t, gp))), 'td')).join('')
  const note = cols.some((c) => ['ppg', 'reb', 'ast', 'stl', 'blk', 'tov', 'pf'].indexOf(c.id) >= 0)
    ? tx('PTS totals the season, the rest average per game played')
    : tx('Season totals')

  const generatedDate = longDate(new Date())

  const html = `<!doctype html><html><head>${reportHead(tx('Season stats'))}<style>
      ${reportStyles('A4 landscape')}
      table{font-size:12px}
      th,td{text-align:center}
      th:nth-child(2),td:nth-child(2){text-align:left}
    </style></head><body>
    ${reportHeader({ title: teamName || 'Basketball Pro Coach', subtitle: tx('Season stats'), metaLines: [generatedDate, tx('{0} {0|game|games} tracked', games.length) + recordText(games), note] })}
    <table><thead>${tr(head, 'th')}</thead><tbody>${body || '<tr><td colspan="' + head.length + '" style="color:#aaa;padding:10px 8px">' + tx('No games tracked yet.') + '</td></tr>'}</tbody></table>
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
  const generatedTime = now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })

  const html = `<!doctype html><html><head>${reportHead(tx('Training attendance'))}<style>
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
    ${reportHeader({ title: teamName || 'Basketball Pro Coach', subtitle: tx('Training attendance'), metaLines: [generatedDate, tx('{0} · {1} {1|session|sessions} counted', generatedTime, total)] })}
    <h3>${tx('Players — by attendance')}</h3>
    <table><thead><tr><th></th><th>#</th><th>${tx('Player')}</th><th>${tx('Sessions')}</th><th>${tx('Attendance')}</th></tr></thead>
      <tbody>${playerHtml || '<tr><td colspan="5" style="color:#aaa;padding:10px 8px">' + tx('No players on the roster yet.') + '</td></tr>'}</tbody>
    </table>
    ${coaches.length ? `<h3>${tx('Coaches')}</h3><table><tbody>${coachHtml}</tbody></table>` : ''}
    ${reportFooter()}
    </body></html>`

  openReportWindow(html, 'attendance-summary.html')
}

// Medium length on purpose: a table of twenty sessions with a spelled-out
// weekday and month per row wraps and shoves the other columns around.
function fmtDateRow(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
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
    counts.none ? chip(tx('not recorded'), counts.none) : '',
  ].filter(Boolean).join('')

  const generatedDate = longDate(new Date())

  const html = `<!doctype html><html><head>${reportHead(tx('Attendance — {0}', personLabel(person, kind)))}<style>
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
      subtitle: isCoach ? tx('Coach attendance') : tx('Player attendance'),
      metaLines: [generatedDate, tx('{0} {0|session|sessions} counted', counts.total)],
    })}
    <div class="head">${esc(personLabel(person, kind))} — <span class="rate">${counts.total ? counts.pct + '%' : '–'}</span></div>
    <div class="tally">${summary}</div>
    <table><thead><tr><th>${tx('Session')}</th><th>${tx('Time')}</th><th>${tx('Trained')}</th><th>${tx('Attendance')}</th></tr></thead>
      <tbody>${rowHtml || '<tr><td colspan="4" style="color:#aaa;padding:10px 8px">' + tx('No past sessions yet.') + '</td></tr>'}</tbody>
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
  const tileHtml = (svg, i) => `<div class="tile"><div class="tile-head">${tx('Step {0}', i + 1)}</div><div class="tile-court-wrap" style="padding-top:${padTop}"><div class="tile-court">${svg}</div></div></div>`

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

  const html = `<!doctype html><html><head>${reportHead(play.name || tx('Play'))}<style>
      ${reportStyles('A4 portrait')}
      .page-break{page-break-after:always}
      .tiles{display:grid;grid-template-columns:repeat(${COLS},1fr);gap:14px}
      .tile{border:1px solid #eee;border-radius:12px;overflow:hidden;break-inside:avoid}
      .tile-head{font-family:'Barlow Condensed',sans-serif;font-style:italic;font-weight:700;font-size:11px;text-transform:uppercase;letter-spacing:.4px;color:#fff;background:${ACCENT};padding:5px 9px}
      .tile-court-wrap{position:relative;width:100%}
      .tile-court{position:absolute;inset:0;background:#8a5e34}
    </style></head><body>
    ${reportHeader({ title: play.name || tx('Untitled play'), subtitle: tx('Play — step by step'), metaLines: [generatedDate, tx('{0} {0|step|steps}', svgs.length)] })}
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
  const head = (showTime ? [tx('Time')] : []).concat(t.courts > 1 ? [tx('Court')] : [], [tx('Round'), tx('Game'), tx('Result')])
  const sched = matches.map((m) => tr((showTime ? [timeFor(t, m.slot)] : []).concat(t.courts > 1 ? [m.court] : [], [
    matchLabel(t, m) + (m.stage === 'group' ? ' ' + tx('· Group {0}', groupLetter(m.group)) : ''), (m.a ? name(m.a) : placeLabel(t, m, 'a')) + ' – ' + (m.b ? name(m.b) : placeLabel(t, m, 'b')), m.done ? m.sa + ' : ' + m.sb : '',
  ]), 'td')).join('')
  const rank = ranking(t)
  const placeWord = ordinal
  const tableOf = (rows) => '<table><thead>' + tr(['#', tx('Team'), 'P', 'W', 'L', '+/−', tx('Pts')], 'th') + '</thead><tbody>' + rows.map((r, i) => tr([i + 1, withPlayers(r.team), r.p, r.w, r.l + r.t, r.diff, r.pts], 'td')).join('') + '</tbody></table>'
  const rankTable = '<table><thead>' + tr([tx('Place'), tx('Team')], 'th') + '</thead><tbody>' + rank.map((g) => tr([placeWord(g.place), g.teams.map(withPlayers).join(' / ')], 'td')).join('') + '</tbody></table>'
  const table = t.format === 'roundrobin' ? tableOf(standings(t))
    : t.format === 'groups' ? Array.from({ length: t.groups }, (_, g) => '<h3>' + tx('Group {0}', groupLetter(g)) + '</h3>' + tableOf(standings(t, g))).join('') + '<h3>' + tx('Final ranking') + '</h3>' + rankTable
      : rankTable
  const rec = playerRecords(t).filter((r) => r.w + r.l + r.t > 0)
  const done = isFinished(t)
  const champ = done && rank[0] && rank[0].teams.length === 1 ? rank[0].teams[0] : null
  const banner = champ ? `<div class="champ"><div class="champ-cap">${t.format === 'roundrobin' ? tx('Winners') : tx('Champions')}</div><div class="champ-name">${esc(name(champ))}</div><div class="champ-players">${esc(teamPlayers(t, champ).join(' · '))}</div></div>` : ''
  const players = rec.length ? '<table><thead>' + tr([tx('Player'), 'W–L', '+/−'], 'th') + '</thead><tbody>' + rec.map((r) => tr([r.name, r.w + '–' + r.l, r.diff], 'td')).join('') + '</tbody></table>' : ''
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
    ${reportHeader({ title: t.name, subtitle: done ? tx('Bracket and results') : tx('Game plan and results'), metaLines: [longDate(new Date((t.date || todayIso()) + 'T12:00:00')), tx('{0} teams · {1} min per game', t.teams.length, t.minutes)] })}
    ${banner}
    ${bracketHtml(t)}
    <h3>${txc('tournament', 'Schedule')}</h3>
    <table><thead>${tr(head, 'th')}</thead><tbody>${sched}</tbody></table>
    <h3>${t.format === 'roundrobin' ? tx('Table') : t.format === 'groups' ? tx('Groups') : tx('Ranking')}</h3>
    ${table}
    ${players ? '<h3>' + tx('Players') + '</h3>' + players : ''}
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
      const label = id ? teamName(t, id) : m.bye ? tx('bye') : placeLabel(t, m, side)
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
      ? `<div style="flex:1"></div>${main.map(box).join('')}<div style="flex:1;display:flex;flex-direction:column;justify-content:flex-end"><div class="b-label">${tx('Game for 3rd place')}</div>${box(third)}</div>`
      : main.map(box).join('')
    return `<div class="b-col"><div class="b-head">${esc(head)}</div><div class="b-games">${games}</div></div>`
  }).join('')
  const height = Math.max(150, firstCount * 62 + 20)
  return `<h3>${t.format === 'groups' ? tx('Knockout') : tx('Bracket')}</h3><div class="bracket" style="height:${height}px">${cols}</div>`
}

// Certificates: one A4 page each, for the teams on the first places (`top`),
// for every player of those teams or one per team, in German or English.
const CERT_TEXT = {
  de: { title: 'Urkunde', place: (n) => n + '. Platz', champ: () => 'Turniersieger', with: 'mit', locale: 'de-DE' },
  en: { title: 'Certificate', place: (n) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th') + ' place', champ: (team) => (team ? 'Champions' : 'Champion'), with: 'with', locale: 'en-GB' },
}
const MEDAL = { 1: ACCENT, 2: '#8f969e', 3: '#b0703a' }

// The certificates are drawn on a canvas and saved as a real PDF file rather than
// printed from a web page: a browser prints its own line (address, date, "page 1
// of 1") onto every printed web page, and Safari on iOS cannot be told not to.
// A PDF holds exactly what is drawn, full A4, the same on every device.
const DPI = 200
const MM = DPI / 25.4 // pixels per millimetre
const PAGE_W = 210
const PAGE_H = 297

function certPages(t, { top, perPlayer, lang }) {
  const L = CERT_TEXT[lang] || CERT_TEXT.en
  const pages = []
  ranking(t).filter((g) => g.place <= top).forEach((g) => g.teams.forEach((id) => {
    const players = teamPlayers(t, id)
    const team = teamName(t, id)
    if (perPlayer) players.forEach((p) => pages.push({ place: g.place, big: p, sub: L.with + ' ' + team + (players.length > 1 ? ' · ' + players.filter((q) => q !== p).join(', ') : ''), team: false }))
    else pages.push({ place: g.place, big: team, sub: players.join(' · '), team: true })
  }))
  return pages
}

const loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src })

// the app's mark (the same as markSvg), drawn straight onto the canvas
function drawMark(ctx, x, y, size) {
  const k = size / 48
  ctx.save()
  ctx.translate(x, y); ctx.scale(k, k)
  const halo = ctx.createRadialGradient(24, 24, 0, 24, 24, 23)
  ;[[0.65, MARK_TILE], [0.76, MARK_TILE], [0.86, '#c79835'], [1, MARK_TILE]].forEach(([o, c]) => halo.addColorStop(o, c))
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(24, 24, 23, 0, Math.PI * 2); ctx.fill()
  const sphere = ctx.createRadialGradient(18.3, 17.1, 0, 18.3, 17.1, 24.6)
  ;[[0, '#ffe9b0'], [0.38, '#d49a2e'], [1, '#201405']].forEach(([o, c]) => sphere.addColorStop(o, c))
  ctx.fillStyle = sphere; ctx.beginPath(); ctx.arc(24, 24, 15, 0, Math.PI * 2); ctx.fill()
  ctx.save(); ctx.beginPath(); ctx.arc(24, 24, 15, 0, Math.PI * 2); ctx.clip()
  ctx.globalAlpha = 0.6; ctx.strokeStyle = '#140d03'; ctx.lineWidth = 1.6
  ctx.stroke(new Path2D('M9 24H39M24 9V39M14 12.5C21 18 21 30 14 35.5M34 12.5C27 18 27 30 34 35.5'))
  ctx.restore()
  ctx.restore()
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}

// one line of text, centred; shrunk until it fits `maxW`; `spacing` in mm between letters
function line(ctx, text, { y, size, font, color, maxW, spacing = 0 }) {
  let px = size * MM
  const set = () => { ctx.font = font.replace('$', px + 'px') }
  const width = () => { set(); return ctx.measureText(text).width + spacing * MM * (text.length - 1) }
  while (width() > maxW * MM && px > 8) px *= 0.95
  ctx.fillStyle = color
  ctx.textBaseline = 'alphabetic'
  const cx = (PAGE_W / 2) * MM
  if (!spacing) { ctx.textAlign = 'center'; ctx.fillText(text, cx, y * MM); return }
  ctx.textAlign = 'left'
  let x = cx - width() / 2
  for (const ch of text) { ctx.fillText(ch, x, y * MM); x += ctx.measureText(ch).width + spacing * MM }
}

const BC = "italic 800 $ 'Barlow Condensed', 'Arial Narrow', sans-serif"
const BAR = (w) => w + " $ Barlow, Arial, sans-serif"

async function drawCertificate(ctx, c, { L, eventName, date, mark, club }) {
  const col = MEDAL[c.place] || '#777'
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, PAGE_W * MM, PAGE_H * MM)
  // the double frame
  ctx.strokeStyle = col
  ctx.lineWidth = 2.6 * MM; roundRect(ctx, 13.3 * MM, 13.3 * MM, (PAGE_W - 26.6) * MM, (PAGE_H - 26.6) * MM, 5 * MM); ctx.stroke()
  ctx.lineWidth = 0.6 * MM; roundRect(ctx, 18 * MM, 18 * MM, (PAGE_W - 36) * MM, (PAGE_H - 36) * MM, 3 * MM); ctx.stroke()

  // what goes on the page, top to bottom: [height of the item in mm, how to draw it at a top y]
  const maxW = PAGE_W - 56
  const items = []
  const gap = (mm) => items.push([mm, null])
  if (club) {
    const s = Math.min(80 / club.width, 46 / club.height)
    const w = club.width * s; const h = club.height * s
    items.push([h, (y) => ctx.drawImage(club, (PAGE_W / 2 - w / 2) * MM, y * MM, w * MM, h * MM)])
    gap(14)
  } else if (mark) {
    items.push([23, (y) => {
      ctx.fillStyle = MARK_TILE; roundRect(ctx, (PAGE_W / 2 - 11.5) * MM, y * MM, 23 * MM, 23 * MM, 6.2 * MM); ctx.fill()
      drawMark(ctx, (PAGE_W / 2 - 9.6) * MM, (y + 1.9) * MM, 19.2 * MM)
    }])
    gap(14)
  }
  const text = (size, opts) => items.push([size * 0.78, (y) => line(ctx, opts.text, { ...opts, size, y: y + size * 0.74, maxW })])
  text(24, { text: L.title.toUpperCase(), font: BC, color: '#171717', spacing: 2 })
  gap(10)
  text(7, { text: eventName, font: BAR(700), color: '#171717' })
  gap(2.6)
  text(4.8, { text: date, font: BAR(500), color: '#777' })
  gap(22)
  text(33, { text: L.place(c.place).toUpperCase(), font: BC, color: col })
  if (c.place === 1) { gap(5); text(4.3, { text: L.champ(c.team).toUpperCase(), font: BAR(700), color: '#777', spacing: 0.9 }) }
  gap(18)
  text(19, { text: c.big.toUpperCase(), font: BC, color: '#171717' })
  gap(5)
  text(5.6, { text: c.sub, font: BAR(500), color: '#555' })

  const total = items.reduce((n, [h]) => n + h, 0)
  let y = (PAGE_H - total) / 2
  items.forEach(([h, draw]) => { if (draw) draw(y); y += h })
}

// A PDF with one full-page JPEG per page, written by hand (a few objects and a
// cross-reference table), so no PDF library has to be loaded.
function pdfFromJpegs(jpegs, wPx, hPx, title) {
  const enc = new TextEncoder()
  const parts = []; const offsets = []
  let size = 0
  const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); size += b.length }
  const obj = (n, body) => { offsets[n] = size; push(n + ' 0 obj\n'); body(); push('\nendobj\n') }
  const W = (PAGE_W / 25.4 * 72).toFixed(2); const H = (PAGE_H / 25.4 * 72).toFixed(2)
  const n = jpegs.length
  // 1 catalog, 2 pages, 3 info, then per page: page, contents, image
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'))
  obj(2, () => push('<< /Type /Pages /Count ' + n + ' /Kids [' + jpegs.map((_, i) => (4 + i * 3) + ' 0 R').join(' ') + '] >>'))
  const pdfText = (s) => '(' + s.replace(/[^\x20-\x7e]/g, '').replace(/[\\()]/g, '\\$&') + ')'
  obj(3, () => push('<< /Title ' + pdfText(title) + ' /Producer (Basketball Pro Coach) >>'))
  jpegs.forEach((jpg, i) => {
    const p = 4 + i * 3
    const draw = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q'
    obj(p, () => push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im0 ' + (p + 2) + ' 0 R >> >> /Contents ' + (p + 1) + ' 0 R >>'))
    obj(p + 1, () => push('<< /Length ' + draw.length + ' >>\nstream\n' + draw + '\nendstream'))
    obj(p + 2, () => { push('<< /Type /XObject /Subtype /Image /Width ' + wPx + ' /Height ' + hPx + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n'); push(jpg); push('\nendstream') })
  })
  const xref = size
  const count = 4 + n * 3
  push('xref\n0 ' + count + '\n0000000000 65535 f \n' + Array.from({ length: count - 1 }, (_, i) => String(offsets[i + 1]).padStart(10, '0') + ' 00000 n \n').join(''))
  push('trailer\n<< /Size ' + count + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xref + '\n%%EOF\n')
  return new Blob(parts, { type: 'application/pdf' })
}

// Builds the certificates as a PDF file: { blob, name }, or null when nobody qualifies.
export async function buildCertificatesPdf(t, { top = 3, perPlayer = true, lang = 'de', logo = 'app', clubLogo = '' } = {}) {
  const L = CERT_TEXT[lang] || CERT_TEXT.en
  const pages = certPages(t, { top, perPlayer, lang })
  if (!pages.length) return null
  const date = new Date((t.date || todayIso()) + 'T12:00:00').toLocaleDateString(L.locale, { day: 'numeric', month: 'long', year: 'numeric' })
  if (document.fonts && document.fonts.load) {
    await Promise.all([BC, BAR(700), BAR(500)].map((f) => document.fonts.load(f.replace('$', '40px')).catch(() => {})))
  }
  const club = logo === 'club' && clubLogo ? await loadImage(clubLogo).catch(() => null) : null
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(PAGE_W * MM); canvas.height = Math.round(PAGE_H * MM)
  const ctx = canvas.getContext('2d')
  const jpegs = []
  for (const c of pages) {
    await drawCertificate(ctx, c, { L, eventName: t.name, date, mark: logo === 'app', club })
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.9))
    jpegs.push(new Uint8Array(await blob.arrayBuffer()))
  }
  const name = (lang === 'de' ? 'urkunden-' : 'certificates-') + slugOf(t.name || 'tournament') + '.pdf'
  return { blob: pdfFromJpegs(jpegs, canvas.width, canvas.height, L.title + ' - ' + t.name), name }
}

// Hands the PDF over: the share sheet where it takes files (iPhone, iPad,
// Android: print, save to Files, send), otherwise a download.
export async function deliverPdf({ blob, name }) {
  const file = typeof File === 'function' ? new File([blob], name, { type: 'application/pdf' }) : null
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title: name })
    return
  }
  download(blob, name)
}
