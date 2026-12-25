import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  actsOf, baseAt, carrierMap, cleanFreehandPath, dist, layupStop, makeBoard, maxStepOf, nearestHoop, normEnt, pruneLay, setAct, startState, stepAtTime,
  CONE_TEAM, isCone, BALL_TEAM, isBall, stepSecs,
} from '../lib/board-geometry'
import { HINTS } from '../lib/content'
import { DEFAULT_NOTE_STYLE, NOTE_MAX, chevHit, finishPath, hitNote, moveNote, noteBBox, noteLength, normNotes, noteVisible, TEXT_MAX } from '../lib/notes'
import { encodePlayShare, encodeDrillShare, decodeShare } from '../lib/share'
import { exportPlayStepsPdf } from '../lib/reports'
import { kindOf } from '../lib/playKind'
import { playDrillAlert, unlockDrillAlert } from '../lib/drillAlert'
import { OPP_ID } from '../lib/stats'
import { saveJsonItem } from '../lib/storage'
import { byDateDesc, fmtDate, todayIso } from '../lib/dates'
import { tx, locale } from '../lib/i18n'

const LS = {
  plays: 'tb.plays.v1',
  roster: 'tb.roster.v1',
  game: 'tb.game.v1',
  games: 'tb.games.v1',
  drills: 'tb.drills.v1',
  plans: 'tb.plans.v1',
  sessions: 'tb.sessions.v1',
  teams: 'tb.teams.v1',
  activeTeam: 'tb.activeTeam.v1',
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}
// a failed write is reported (lib/storage.js), not swallowed
function saveJson(key, val) {
  saveJsonItem(key, val)
}

// 'high' | 'medium' | 'low': what was chosen on this device, else medium on a
// touch screen (phones, tablets) and high on a computer
function loadQuality3d() {
  const q = loadJson('tb.quality3d.v1', null)
  if (q === 'high' || q === 'medium' || q === 'low') return q
  return (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ? 'medium' : 'high'
}

function initialState() {
  const s0 = startState()
  return {
    screen: 'home', // 'home' | 'board' | 'stats' | 'attend' | 'practice' | 'teams' | 'schedule'
    boardMenu: false, loadOpen: false, infoPage: null, backupOpen: false, syncOpen: false,
    confirmAsk: null, // { title, message, confirmLabel, onConfirm }
    toast: null, // { id, text }
    boardNotice: null, // { id, text, focusId } — shown on the court itself

    // board
    view: 'half', tool: 'move', playing: false, t: 0, speed: 1, step: 1, steps: 1,
    players: s0.players, ball: s0.ball, sel: null, seq: 6,
    // free drawing and text on the board (lib/notes.js); noteSel is the one being edited
    notes: [], noteSel: null, noteStyle: { ...DEFAULT_NOTE_STYLE, ...loadJson('tb.noteStyle.v1', {}) },
    hint: tx('Step 1 — drag players, pick a tool, draw the path'),
    autoDef: false, helpDef: false, defenseDelay: 0, fullScreen: false,
    // the 3D view of the board (view only): always starts in 2D
    view3d: false, cam3d: 'court', povId: null,
    paths3d: loadJson('tb.paths3d.v1', true) !== false, // the step's routes drawn on the 3D floor
    // how much the 3D view asks of the device: chosen by hand and remembered on it
    // (a tablet that can't keep up needs 'low'; a phone or a computer rarely does)
    quality3d: loadQuality3d(),
    currentId: null, playName: tx('Untitled play'),
    sheetOpen: false, saveOpen: false, renameId: null, nameDraft: '', kindDraft: 'play', libFilter: 'all',
    shareOpen: false,
    shareStatus: tx('Sends the current play to your team'),
    videoExporting: false,
    plays: [],
    shareCode: null, // { title, code } — the coach-to-coach export/import sheet
    importOpen: false, importErr: '', importText: '',

    // teams (each team owns its own roster, games and attendance sessions)
    teams: [], activeTeamId: null, teamsDetail: false, teamsFrom: null, teamRemoveAsk: null,

    // stat tracker (roster is shared with attendance, scoped to the active team)
    statsTab: 'games', statsFrom: null, roster: [], selPlayer: null, nameIn: '', numIn: '', editId: null, playerDetailId: null,
    games: [], activeGameId: null, resetAsk: false, importSheetOpen: false, twoTeamModalOpen: false,

    // coaches (scoped to the active team, tracked mainly for attendance/pay)
    coaches: [], coachNameIn: '', coachEditId: null, coachDetailId: null,

    // training attendance
    attendTab: 'sessions', sessions: [], openSession: null,

    // schedule — lets a coach plan ahead: schedule a future training or
    // game (written into the sections above), or note a team event (its
    // own scoped entity, since nothing else in the app models those)
    events: [], evKind: 'training', evTitleIn: '', evDateIn: '', evTimeIn: '', evHome: '', evLocationIn: '', evEditId: null,

    // practice
    practiceTab: 'plans', drills: [], plans: [], openPlan: null,
    dName: '', dMin: '', dDesc: '', dPlayId: null, dCategory: '', dEdit: null,
    runPlanId: null, runIdx: 0, runLeft: 0, runPaused: false,
  }
}

const AppContext = createContext(null)

export function AppProvider({ children }) {
  const [state, setState] = useState(initialState)
  const stateRef = useRef(state)
  stateRef.current = state

  const set = (patch) => setState((s) => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) }))

  const history = useRef([])
  const drag = useRef(null)
  const svgRef = useRef(null)
  const contentRef = useRef(null)
  const rafRef = useRef(0)
  const lastRef = useRef(0)
  const runTimerRef = useRef(0)
  const toastTimerRef = useRef(0)
  const noticeTimerRef = useRef(0)

  // ── load persisted data once ──────────────────────────────
  useEffect(() => {
    const plays = loadJson(LS.plays, [])
    const drills = loadJson(LS.drills, [])
    const plans = loadJson(LS.plans, [])

    let teams = loadJson(LS.teams, [])
    if (!teams.length) {
      // migrate the pre-teams flat roster/games/sessions into a single default team
      const roster = loadJson(LS.roster, [])
      const coaches = [] // coaches are new — no pre-teams data to migrate
      const events = [] // events are new — no pre-teams data to migrate
      let games = loadJson(LS.games, [])
      if (!games.length) {
        // migrate the even older single-game record (pre-dates per-game history) too
        const legacy = loadJson(LS.game, null)
        if (legacy && legacy.log && legacy.log.length) {
          games = [{
            id: 'gm' + Date.now(), date: todayIso(), type: 'game',
            opponent: legacy.opponent || '', log: legacy.log, onCourt: legacy.onCourt || [],
          }]
        }
      }
      const sessions = loadJson(LS.sessions, [])
      teams = [{ id: 'tm' + Date.now(), name: tx('My Team'), roster, coaches, games, sessions, events }]
      saveJson(LS.teams, teams)
    }
    // Teams saved before coaches/events existed won't have those fields yet.
    // The list is every collection the mirror below reads: those reads have
    // no fallback, so one missing array is a white screen on load — and since
    // it lives in localStorage, on every load after that too. applyBackup()
    // writes restored team records through unchecked (file restore and QR
    // device sync both go that way), so an older or truncated backup is a
    // real way to get here, not a hypothetical one.
    const TEAM_LISTS = ['roster', 'coaches', 'games', 'sessions', 'events']
    if (teams.some((t) => TEAM_LISTS.some((k) => !Array.isArray(t[k])))) {
      teams = teams.map((t) => {
        const fixed = { ...t }
        TEAM_LISTS.forEach((k) => { if (!Array.isArray(fixed[k])) fixed[k] = [] })
        return fixed
      })
      saveJson(LS.teams, teams)
    }
    let activeTeamId = loadJson(LS.activeTeam, null)
    if (!activeTeamId || !teams.some((t) => t.id === activeTeamId)) {
      activeTeamId = teams[0].id
      saveJson(LS.activeTeam, activeTeamId)
    }
    const active = teams.find((t) => t.id === activeTeamId)
    set({
      plays, drills, plans, teams, activeTeamId,
      roster: active.roster, coaches: active.coaches, games: active.games, sessions: active.sessions, events: active.events,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── persisted collection setters ──────────────────────────
  // roster/games/sessions live inside the active team's record; the flat
  // state.roster/games/sessions are a mirror of whichever team is active, so
  // every existing screen keeps reading/writing them without knowing teams exist.
  const persistTeamField = (field, fn) => setState((s) => {
    const value = typeof fn === 'function' ? fn(s[field]) : fn
    const teams = s.teams.map((t) => (t.id === s.activeTeamId ? { ...t, [field]: value } : t))
    saveJson(LS.teams, teams)
    return { ...s, teams, [field]: value }
  })
  const persistRoster = (fn) => persistTeamField('roster', fn)
  const persistCoaches = (fn) => persistTeamField('coaches', fn)
  const persistGames = (fn) => persistTeamField('games', fn)
  const persistSessions = (fn) => persistTeamField('sessions', fn)
  const persistEvents = (fn) => persistTeamField('events', fn)
  const persistDrills = (fn) => setState((s) => {
    const drills = typeof fn === 'function' ? fn(s.drills) : fn
    saveJson(LS.drills, drills)
    return { ...s, drills }
  })
  const persistPlans = (fn) => setState((s) => {
    const plans = typeof fn === 'function' ? fn(s.plans) : fn
    saveJson(LS.plans, plans)
    return { ...s, plans }
  })
  const persistPlays = (fn) => setState((s) => {
    const plays = typeof fn === 'function' ? fn(s.plays) : fn
    saveJson(LS.plays, plays)
    return { ...s, plays }
  })

  // ── board helpers ──────────────────────────────────────────
  const nSteps = () => makeBoard(stateRef.current).nSteps()

  // Pieces added on the board get 'p'/'c'/'b' + seq as their id. A loaded
  // play brings its own ids, so seq has to move past the highest of them —
  // otherwise the next added player can share an id with one already on the
  // court, and dragging one would drag both. Plays saved while that could
  // happen may already hold a duplicate; it gets a fresh id here.
  const withLoadedPlayers = (list, seq) => {
    const ids = new Set()
    let next = list.reduce((m, x) => Math.max(m, (parseInt(String(x.id).replace(/^\D+/, ''), 10) || 0) + 1), seq)
    const players = list.map((x) => {
      const e = normEnt(x)
      if (ids.has(e.id)) e.id = String(e.id).replace(/\d+$/, '') + next++
      ids.add(e.id)
      return e
    })
    return { players, seq: next }
  }

  const snapshot = () => {
    const s = stateRef.current
    history.current.push(JSON.stringify({ players: s.players, ball: s.ball, steps: s.steps, step: s.step, notes: s.notes }))
    if (history.current.length > 40) history.current.shift()
  }

  const pt = (e) => {
    const svg = svgRef.current
    const content = contentRef.current
    if (!svg || !content) return { x: 0, y: 0 }
    const p = svg.createSVGPoint()
    p.x = e.clientX; p.y = e.clientY
    // Read the CTM off the content group, not the outer <svg> — in the
    // Tactics Board's landscape layout that group carries the on-screen
    // rotation, so its CTM maps screen taps straight back to the same
    // logical (portrait-authored) coordinates the rest of the app uses,
    // with no orientation-specific math anywhere else.
    const m = content.getScreenCTM()
    if (!m) return { x: 0, y: 0 }
    const q = p.matrixTransform(m.inverse())
    return { x: q.x, y: q.y }
  }

  const onDown = (e) => {
    if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId)
    const p = pt(e)
    const s = stateRef.current
    const tool = s.tool
    if (tool === 'addOff' || tool === 'addDef') {
      snapshot()
      const off = tool === 'addOff'
      // The lowest number not already on the court, so deleting D2 and
      // adding again gives a new D2 rather than a second D3.
      const used = new Set(s.players.filter((x) => x.team === (off ? 'off' : 'def')).map((x) => String(x.label).replace(/^D/, '')))
      let n = 1
      while (used.has(String(n))) n++
      // The tool stays on, like the cone and ball tools: setting up a
      // defence means four or five taps in a row, and dropping back to Move
      // after each one meant reopening the Add menu every time.
      set((st) => ({
        players: st.players.concat([{ id: 'p' + st.seq, team: off ? 'off' : 'def', label: off ? String(n) : 'D' + n, x: p.x, y: p.y, acts: [] }]),
        seq: st.seq + 1, playing: false,
      }))
      return
    }
    if (tool === 'addCone') {
      snapshot()
      // Stays selected too: cones come in fours and sixes.
      set((st) => ({
        players: st.players.concat([{ id: 'c' + st.seq, team: CONE_TEAM, label: '', x: p.x, y: p.y, acts: [] }]),
        seq: st.seq + 1, playing: false,
      }))
      return
    }
    if (tool === 'addBall') {
      snapshot()
      // Stays selected like the cone tool: a drill with balls usually needs
      // several of them.
      set((st) => ({
        players: st.players.concat([{ id: 'b' + st.seq, team: BALL_TEAM, label: '', x: p.x, y: p.y, acts: [] }]),
        seq: st.seq + 1, playing: false,
      }))
      return
    }
    // Free drawing and labels (lib/notes.js). Draw starts a stroke that the
    // pointer then extends; Text drops a still-empty label that the bar
    // below fills in; both stay on, like the add tools.
    if (tool === 'draw') {
      if (s.notes.length >= NOTE_MAX) { showToast(tx('That is a lot of notes on one play')); return }
      snapshot()
      const st = s.noteStyle
      const id = 'n' + s.seq
      const note = { id, step: st.all ? 0 : s.step, kind: st.shape, color: st.color, w: st.w, pts: st.shape === 'path' ? [p] : [p, p] }
      drag.current = { noteDraw: id }
      set((x) => ({ notes: x.notes.filter((n) => n.kind !== 'text' || n.text).concat([note]), noteSel: null, sel: null, seq: x.seq + 1, playing: false }))
      return
    }
    // the chevron of a long label unfolds / folds it
    if (tool === 'move' || tool === 'text') {
      const ch = s.notes.find((n) => n.kind === 'text' && n.text && noteVisible(n, s.step) && chevHit(n, p, s.noteSel))
      if (ch) {
        set((x) => ({ notes: x.notes.map((n) => (n.id !== ch.id ? n : n.open ? { ...n, open: false } : { ...n, open: true })) }))
        return
      }
    }
    if (tool === 'text') {
      const hit = hitNote(s.notes.filter((n) => n.kind === 'text'), p, s.step, s.noteSel)
      if (hit) {
        drag.current = { noteMove: hit, last: p, moved: false }
        set((x) => ({ noteSel: hit, sel: null, playing: false, notes: x.notes.filter((n) => n.kind !== 'text' || n.text || n.id === hit) }))
        return
      }
      if (s.notes.length >= NOTE_MAX) { showToast(tx('That is a lot of notes on one play')); return }
      const st = s.noteStyle
      const id = 'n' + s.seq
      snapshot()
      set((x) => ({
        notes: x.notes.filter((n) => n.kind !== 'text' || n.text).concat([{ id, step: st.all ? 0 : s.step, kind: 'text', color: st.color, size: st.size, pts: [p], text: '' }]),
        noteSel: id, sel: null, seq: x.seq + 1, playing: false,
      }))
      return
    }
    // The ✕ at the corner of the selected note
    if (tool === 'move' && s.noteSel) {
      const cur = s.notes.find((n) => n.id === s.noteSel)
      if (cur && noteVisible(cur, s.step)) {
        const b = noteBBox(cur, s.noteSel)
        if (Math.hypot(p.x - b.x1, p.y - b.y0) < 54) {
          snapshot()
          set((x) => ({ notes: x.notes.filter((n) => n.id !== cur.id), noteSel: null }))
          return
        }
      }
    }
    const board = makeBoard(s)
    const id = board.hit(p, s.t)
    if (tool === 'erase') {
      if (!id) {
        const nid = hitNote(s.notes, p, s.step, s.noteSel)
        if (!nid) return
        snapshot()
        set((x) => ({ notes: x.notes.filter((n) => n.id !== nid), noteSel: x.noteSel === nid ? null : x.noteSel }))
        return
      }
      snapshot()
      const k = s.step
      const strip = (e2) => {
        const e3 = normEnt(e2)
        const cur = e3.acts.filter((a) => a.step === k)
        return { ...e3, acts: cur.length ? e3.acts.filter((a) => a.step !== k) : e3.acts.slice(0, -1) }
      }
      if (id === 'ball') { set((st) => ({ ball: strip(st.ball) })); set((st) => pruneLay(st.players, st.ball)); return }
      const ent = board.entity(id)
      if (ent && actsOf(ent).length) set((st) => ({ players: st.players.map((x) => (x.id === id ? strip(x) : x)) }))
      else set((st) => ({ players: st.players.filter((x) => x.id !== id) }))
      // erasing half of a layup (the run or the shot) takes the other half too
      set((st) => pruneLay(st.players, st.ball))
      return
    }
    if (!id) {
      if (tool === 'move') {
        const nid = hitNote(s.notes, p, s.step, s.noteSel)
        if (nid) {
          drag.current = { noteMove: nid, last: p, moved: false }
          set({ noteSel: nid, sel: null, playing: false })
          return
        }
      }
      set({ sel: null, noteSel: null })
      return
    }
    // The undo snapshot waits for the first actual move: a tap that only
    // selects a player changed nothing, and shouldn't cost an Undo press.
    if (tool === 'move') { drag.current = { id, moved: false }; set({ sel: id, noteSel: null, playing: false, t: 0, step: 1 }); return }
    // Everything past here draws a route or moves the ball, and a cone does
    // neither — it has no legs to run a cut and no hands to pass with. Move
    // and Erase are the only tools that mean anything on one.
    if (isCone(board.entity(id))) return
    const k = s.step
    const tappedBall = id === 'ball' || isBall(board.entity(id))
    // A ball can be dribbled, passed or shot, but it doesn't cut or screen.
    if (tappedBall && !['dribble', 'pass', 'shot', 'layup'].includes(tool)) return
    const t0 = (k - 1) / nSteps()
    // Dribble, pass and shot belong to whoever has the ball at the start of
    // this step. Pass and shot used to start from the ball no matter which
    // player was tapped, and dribble could be drawn for anyone; now tapping
    // anyone else explains why nothing happens. Tapping the ball itself
    // still works — for a dribble it means its handler.
    //
    // With several balls on the court, each has its own holder: a player
    // holding any of them may dribble, and a pass or shot starts from the
    // ball that player (or the tapped ball) actually is.
    const BALL_VERB = { dribble: 'dribble', pass: 'pass', shot: 'shoot', layup: tx('lay it up') }
    let who = id
    let ballId = null
    if (BALL_VERB[tool]) {
      const nn = Math.max(nSteps(), k)
      const holders = [{ id: 'ball', ent: s.ball }].concat(s.players.filter(isBall).map((b) => ({ id: b.id, ent: b })))
        .map((h) => ({ ...h, holder: carrierMap(s.players, h.ent, nn)[k] || null }))
      const mine = tappedBall ? holders.find((h) => h.id === id) : holders.find((h) => h.holder && h.holder.id === id)
      const runs = tool === 'dribble' || tool === 'layup' // drawn on whoever has the ball
      if (runs && tappedBall && mine && mine.holder) who = mine.holder.id
      const ok = runs ? !!(mine && mine.holder && who === mine.holder.id) : !!mine
      // Said on the court, where the coach is looking, rather than as a
      // toast at the bottom edge — that sat right on top of the very tools
      // it was about. Whoever does have a ball gets a pulse.
      if (!ok) {
        const someone = holders.find((h) => h.holder)
        showBoardNotice(tx('Only the player with the ball can {0}', BALL_VERB[tool]), someone ? someone.holder.id : 'ball')
        return
      }
      ballId = mine.id
    }
    if (tool === 'layup') {
      // the carrier's run (a dribble) and the ball's shot at the rim, one pair
      // that every renderer draws as a layup (see pruneLay in board-geometry)
      snapshot()
      const hoop = nearestHoop(p)
      drag.current = { id: who, draw: 'layup', step: k, ballId }
      const run = (e2) => setAct(e2, k, 'dribble', p, { lay: ballId })
      const shot = (e2) => setAct(e2, k, 'shot', hoop, { lay: true })
      set((st) => ({
        players: st.players.map((x) => (x.id === who ? run(x) : x.id === ballId ? shot(x) : x)),
        ball: ballId === 'ball' ? shot(st.ball) : st.ball, sel: who, playing: false, t: t0,
      }))
      return
    }
    if (tool === 'pass' || tool === 'shot') {
      snapshot()
      drag.current = { id: ballId, draw: tool, step: k }
      if (ballId === 'ball') set((st) => ({ ball: setAct(st.ball, k, tool, p), sel: 'ball', playing: false, t: t0 }))
      else set((st) => ({ players: st.players.map((x) => (x.id === ballId ? setAct(x, k, tool, p) : x)), sel: ballId, playing: false, t: t0 }))
      return
    }
    if (tappedBall) return
    snapshot()
    drag.current = { id: who, draw: tool, step: k }
    set((st) => ({ players: st.players.map((x) => (x.id === who ? setAct(x, k, tool, p) : x)), sel: who, playing: false, t: t0 }))
  }

  const onMove = (e) => {
    if (!drag.current) return
    const p = pt(e)
    const d = drag.current
    if (d.noteDraw) {
      set((s) => ({
        notes: s.notes.map((n) => {
          if (n.id !== d.noteDraw) return n
          if (n.kind !== 'path') return { ...n, pts: [n.pts[0], p] }
          const l = n.pts[n.pts.length - 1]
          return Math.hypot(l.x - p.x, l.y - p.y) < 10 ? n : { ...n, pts: n.pts.concat([p]) }
        }),
      }))
      return
    }
    if (d.noteMove) {
      const dx = p.x - d.last.x; const dy = p.y - d.last.y
      if (!d.moved) { if (Math.hypot(dx, dy) < 6) return; snapshot(); d.moved = true }
      d.last = p
      set((s) => ({ notes: s.notes.map((n) => (n.id === d.noteMove ? moveNote(n, dx, dy) : n)) }))
      return
    }
    if (!d.draw) {
      if (!d.moved) { snapshot(); d.moved = true }
      if (d.id === 'ball') set((s) => ({ ball: { ...s.ball, x: p.x, y: p.y } }))
      else set((s) => ({ players: s.players.map((x) => (x.id === d.id ? { ...x, x: p.x, y: p.y } : x)) }))
      return
    }
    const push = (ent) => {
      const acts = actsOf(ent)
      const i = acts.findIndex((a) => a.step === d.step)
      if (i < 0) return ent
      const a = acts[i]
      if (Math.hypot(a.pts[a.pts.length - 1].x - p.x, a.pts[a.pts.length - 1].y - p.y) < 26) return ent
      const na = acts.slice()
      na[i] = { ...a, pts: a.pts.concat([p]) }
      return { ...ent, acts: na }
    }
    if (d.id === 'ball') set((s) => ({ ball: push(s.ball) }))
    else set((s) => ({ players: s.players.map((x) => (x.id === d.id ? push(x) : x)) }))
  }

  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (d.noteDraw) {
      const cur = stateRef.current.notes.find((n) => n.id === d.noteDraw)
      // a tap, not a stroke: nothing was drawn, so it does not cost an Undo either
      if (!cur || noteLength(cur) < (cur.kind === 'path' ? 24 : 44)) {
        history.current.pop()
        set((s) => ({ notes: s.notes.filter((n) => n.id !== d.noteDraw) }))
      } else if (cur.kind === 'path') {
        set((s) => ({ notes: s.notes.map((n) => (n.id === cur.id ? { ...n, pts: finishPath(n.pts) } : n)) }))
      }
      return
    }
    if (d.noteMove) return
    if (d.draw) {
      const s = stateRef.current
      const board = makeBoard(s)
      const ent = board.entity(d.id)
      const a = ent && actsOf(ent).find((z) => z.step === d.step)
      if (a) {
        const startPos = d.id === 'ball' ? board.ballStart(a.step) : isBall(ent) ? board.ballStart(a.step, null, ent) : baseAt(ent, a.step)
        const last = a.pts[a.pts.length - 1]
        const tiny = Math.hypot(startPos.x - last.x, startPos.y - last.y) < 45
        if (tiny) {
          const strip = (e2) => ({ ...normEnt(e2), acts: actsOf(e2).filter((z) => z.step !== d.step) })
          if (d.id === 'ball') set((st) => ({ ball: strip(st.ball) }))
          else set((st) => ({ players: st.players.map((x) => (x.id === d.id ? strip(x) : x)) }))
          // a layup whose run came to nothing takes its shot with it
          if (d.draw === 'layup') set((st) => pruneLay(st.players, st.ball))
        } else if (d.draw === 'layup') {
          // the run ends close under the rim: a stroke that ends near it is
          // taken up to it, one that stops short is carried on to it
          const sm = cleanFreehandPath(a.pts)
          const end = sm[sm.length - 1]
          const hoop = nearestHoop(end)
          const stop = layupStop(end, hoop)
          const pts = dist(end, hoop) <= 420 ? sm.slice(0, -1).concat([stop]) : sm.concat([stop])
          const fix = (e2) => ({ ...normEnt(e2), acts: actsOf(e2).map((z) => (z.step === d.step && z.lay === d.ballId ? { ...z, pts } : z.step === d.step && z.type === 'shot' && z.lay ? { ...z, pts: [hoop] } : z)) })
          set((st) => ({ players: st.players.map((x) => (x.id === d.id || x.id === d.ballId ? fix(x) : x)), ball: d.ballId === 'ball' ? fix(st.ball) : st.ball, steps: Math.max(st.steps, d.step) }))
        } else {
          // A finger drawing a route naturally wobbles a little — smooth
          // that out once the stroke is finished rather than while it's
          // still being drawn, so live feedback stays immediate.
          const smoothed = cleanFreehandPath(a.pts)
          const setSmoothed = (e2) => ({ ...normEnt(e2), acts: actsOf(e2).map((z) => (z.step === d.step ? { ...z, pts: smoothed } : z)) })
          if (d.id === 'ball') set((st) => ({ ball: setSmoothed(st.ball), steps: Math.max(st.steps, d.step) }))
          else set((st) => ({ players: st.players.map((x) => (x.id === d.id ? setSmoothed(x) : x)), steps: Math.max(st.steps, d.step) }))
        }
      }
    }
  }

  // ── playback ────────────────────────────────────────────────
  const tick = (now) => {
    if (!stateRef.current.playing) return
    const dt = (now - (lastRef.current || now)) / 1000
    lastRef.current = now
    const n = nSteps()
    set((s) => {
      // the step it is in sets the pace: a long path takes longer
      let t = s.t + (dt / (stepSecs(s.players, stepAtTime(s.t, n)) * n)) * s.speed
      if (t >= 1) t -= 1
      return { t }
    })
    rafRef.current = requestAnimationFrame(tick)
  }
  const togglePlay = () => {
    const playing = !stateRef.current.playing
    if (playing) set({ noteSel: null })
    if (!playing) set({ step: stepAtTime(stateRef.current.t, nSteps()), playing })
    else set({ playing })
    cancelAnimationFrame(rafRef.current)
    lastRef.current = 0
    if (playing) rafRef.current = requestAnimationFrame(tick)
  }
  useEffect(() => () => { cancelAnimationFrame(rafRef.current); clearInterval(runTimerRef.current) }, [])

  const setView = (view) => { set({ view, playing: false, t: 0 }); cancelAnimationFrame(rafRef.current) }

  const addStep = () => {
    const n2 = nSteps() + 1
    set({ noteSel: null, steps: n2, step: n2, t: (n2 - 1) / n2, playing: false, hint: tx('Step {0} starts where step {1} ended', n2, n2 - 1) })
  }
  const delStep = () => {
    const n = nSteps()
    if (n < 2) return
    snapshot()
    const drop = (e2) => ({ ...normEnt(e2), acts: actsOf(e2).filter((a) => a.step !== n) })
    const n2 = n - 1
    set((s) => ({ players: s.players.map(drop), ball: drop(s.ball), notes: s.notes.filter((x) => x.step !== n), noteSel: null, steps: n2, step: Math.min(s.step, n2), t: (Math.min(s.step, n2) - 1) / n2, playing: false }))
  }
  const gotoStep = (nn) => set({ noteSel: null, step: nn, t: (nn - 1) / nSteps(), playing: false, hint: tx('Step {0} — draw the actions of this step', nn) })

  const undo = () => {
    const prev = history.current.pop()
    if (!prev) return
    const o = JSON.parse(prev)
    set({ players: o.players, ball: o.ball, notes: o.notes || [], noteSel: null, steps: o.steps || 1, step: o.step || 1, t: 0, playing: false })
  }
  const clearRoutes = () => {
    snapshot()
    set((s) => ({ players: s.players.map((p) => ({ ...normEnt(p), acts: [] })), ball: { ...normEnt(s.ball), acts: [] }, t: 0, steps: 1, step: 1, playing: false }))
  }
  const resetAll = () => {
    snapshot()
    const s0 = startState()
    set({ players: s0.players, ball: s0.ball, notes: [], noteSel: null, t: 0, steps: 1, step: 1, playing: false, sel: null, currentId: null, playName: tx('Untitled play') })
  }

  const setTool = (id) => set((s) => ({ tool: id, hint: HINTS[id], noteSel: null, notes: s.notes.some((n) => n.kind === 'text' && !n.text) ? s.notes.filter((n) => n.kind !== 'text' || n.text) : s.notes }))

  // ── notes: the options bar under the court ──────────────────
  // Style changes also reach the note being edited, so tapping a label and
  // picking another colour just works.
  const setNoteStyle = (patch) => set((s) => {
    const noteStyle = { ...s.noteStyle, ...patch }
    saveJson('tb.noteStyle.v1', noteStyle)
    const cur = s.notes.find((n) => n.id === s.noteSel)
    if (!cur) return { noteStyle }
    const up = {}
    if (patch.color) up.color = patch.color
    if (patch.w && cur.kind !== 'text') up.w = patch.w
    if (patch.size && cur.kind === 'text') up.size = patch.size
    if ('all' in patch) up.step = patch.all ? 0 : s.step
    return { noteStyle, notes: s.notes.map((n) => (n.id === cur.id ? { ...n, ...up } : n)) }
  })
  const setNoteText = (text) => set((s) => ({ notes: s.notes.map((n) => (n.id === s.noteSel && n.kind === 'text' ? { ...n, text: String(text).slice(0, TEXT_MAX) } : n)) }))
  const deleteNote = () => {
    snapshot()
    set((s) => ({ notes: s.notes.filter((n) => n.id !== s.noteSel), noteSel: null }))
  }
  // Done: leave the tool, drop a label that never got a word
  const doneNotes = () => set((s) => ({ tool: 'move', noteSel: null, hint: HINTS.move, notes: s.notes.filter((n) => n.kind !== 'text' || n.text) }))
  const clearNotes = () => {
    snapshot()
    set({ notes: [], noteSel: null })
  }

  const toggleHelpDef = () => set((s) => ({ helpDef: !s.helpDef, hint: s.helpDef ? tx('Defenders mirror their man') : tx('Defenders now help off the ball') }))
  const toggleAutoDef = () => set((s) => ({ autoDef: !s.autoDef, hint: s.autoDef ? tx('Defenders stay put unless you draw their path') : tx('Defenders now shadow their nearest attacker') }))

  // ── plays (save / load) ────────────────────────────────────
  const fileBase = () => (stateRef.current.playName || '').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'play'

  const openSave = () => set((s) => ({ saveOpen: true, renameId: null, playing: false, nameDraft: s.playName === 'Untitled play' ? '' : s.playName, kindDraft: kindOf(s.plays.find((p) => p.id === s.currentId)) }))
  const closeSave = () => set({ saveOpen: false, renameId: null })
  const openSheet = () => set((s) => ({ sheetOpen: true, playing: false, nameDraft: s.playName === 'Untitled play' ? '' : s.playName, kindDraft: kindOf(s.plays.find((p) => p.id === s.currentId)) }))
  const closeSheet = () => set({ sheetOpen: false })
  const renamePlay = (p) => set({ saveOpen: true, sheetOpen: false, renameId: p.id, nameDraft: p.name, kindDraft: kindOf(p) })

  const savePlay = () => {
    const s = stateRef.current
    const kind = s.kindDraft === 'drill' ? 'drill' : 'play'
    const label = kind === 'drill' ? tx('Drill') : tx('Play')
    const name = (s.nameDraft || '').trim() || (label + ' ' + (s.plays.length + 1))
    if (s.renameId) {
      // Renaming is also where an existing entry can be re-categorized.
      persistPlays((ps) => ps.map((x) => (x.id === s.renameId ? { ...x, name, kind } : x)))
      set((st) => ({ saveOpen: false, renameId: null, playName: st.currentId === s.renameId ? name : st.playName }))
      showToast(label + ' renamed')
      return
    }
    const n = nSteps()
    const snap = { view: s.view, steps: n, players: JSON.parse(JSON.stringify(s.players.map(normEnt))), ball: JSON.parse(JSON.stringify(normEnt(s.ball))), notes: s.notes.filter((x) => x.kind !== 'text' || x.text) }
    const existing = s.plays.find((p) => p.name.toLowerCase() === name.toLowerCase())
    const id = existing ? existing.id : 'pl' + Date.now()
    const entry = { id, name, kind, ts: Date.now(), ...snap }
    persistPlays((ps) => (ps.some((x) => x.id === id) ? ps.map((x) => (x.id === id ? entry : x)) : [entry].concat(ps)))
    set({ currentId: id, playName: name, sheetOpen: false, saveOpen: false, renameId: null, hint: tx('Saved as “{0}”', name) })
    showToast(label + ' saved')
  }
  // "open" — from the home screen's Load list: fresh board, undo history cleared.
  const openPlayFromHome = (p) => {
    history.current = []
    const d = JSON.parse(JSON.stringify(p))
    set((s) => ({
      screen: 'board', boardMenu: false, loadOpen: false,
      view: d.view, ...withLoadedPlayers(d.players, s.seq), ball: normEnt(d.ball), notes: normNotes(d.notes), noteSel: null,
      steps: d.steps || maxStepOf(d.players.concat([d.ball])), step: 1, currentId: p.id, playName: p.name,
      t: 0, playing: false, sel: null, tool: 'move',
    }))
  }
  // "load" — from the in-board "My plays" sheet: swaps the board, keeps undo history.
  const loadPlayFromSheet = (p) => {
    snapshot()
    const d = JSON.parse(JSON.stringify(p))
    set((s) => ({
      view: d.view, ...withLoadedPlayers(d.players, s.seq), ball: normEnt(d.ball), notes: normNotes(d.notes), noteSel: null,
      steps: d.steps || maxStepOf(d.players.concat([d.ball])), step: 1, currentId: p.id, playName: p.name,
      sheetOpen: false, t: 0, playing: false, sel: null,
    }))
  }
  const removePlay = (p) => {
    persistPlays((ps) => ps.filter((x) => x.id !== p.id))
    if (stateRef.current.currentId === p.id) set({ currentId: null })
  }
  const startNewPlay = () => {
    const s0 = startState()
    history.current = []
    set({
      screen: 'board', boardMenu: false, loadOpen: false, view: 'half', players: s0.players, ball: s0.ball, notes: [], noteSel: null,
      t: 0, steps: 1, step: 1, playing: false, sel: null, tool: 'move', currentId: null, playName: tx('Untitled play'),
    })
  }
  const goHome = () => set({ screen: 'home', boardMenu: true, loadOpen: false, playing: false })
  const toggleBoardMenu = () => set((s) => ({ boardMenu: !s.boardMenu }))
  const toggleLoad = () => set((s) => ({ loadOpen: !s.loadOpen }))

  // ── coach-to-coach sharing (plays & drills) ──────────────────
  // A lightweight, serverless alternative to full account sync: export a
  // single play or drill as a self-contained text code (lib/share.js) that
  // another coach pastes back in on their own device — nothing round-trips
  // through a server, so it fits the app's "everything stays on your
  // device" privacy stance.
  const openShareCode = (title, code) => set({ shareCode: { title, code } })
  const closeShareCode = () => set({ shareCode: null })
  const sharePlay = (p) => openShareCode(p.name, encodePlayShare(p))
  // the play on the board right now (saved or not), for the share sheet
  const shareCurrentPlay = () => {
    const s = stateRef.current
    const saved = s.plays.find((p) => p.id === s.currentId)
    const name = s.playName || (saved && saved.name) || tx('Play')
    set({ shareOpen: false })
    sharePlay({ name, kind: saved ? saved.kind : 'play', view: s.view, steps: nSteps(), players: JSON.parse(JSON.stringify(s.players.map(normEnt))), ball: JSON.parse(JSON.stringify(normEnt(s.ball))), notes: s.notes.filter((x) => x.kind !== 'text' || x.text) })
  }
  const shareDrill = (d) => openShareCode(d.name, encodeDrillShare(d, stateRef.current.plays))

  const openImport = () => set({ importOpen: true, importText: '', importErr: '' })
  const closeImport = () => set({ importOpen: false })
  const setImportText = (t) => set({ importText: t, importErr: '' })
  const submitImport = () => {
    const s = stateRef.current
    let decoded
    try {
      decoded = decodeShare(s.importText)
    } catch (e) {
      set({ importErr: e.message })
      return
    }
    if (decoded.kind === 'play') {
      const { name, kind, view, steps, players, ball, notes } = decoded.payload
      persistPlays((ps) => [{ id: 'pl' + Date.now(), name: name || tx('Imported play'), kind: kindOf({ kind }), ts: Date.now(), view, steps, players, ball, notes: normNotes(notes) }].concat(ps))
      showToast(kindOf({ kind }) === 'drill' ? tx('Drill imported') : tx('Play imported'))
    } else {
      const { name, min, desc, category, play } = decoded.payload
      let playId = null
      if (play) {
        playId = 'pl' + Date.now()
        persistPlays((ps) => [{ id: playId, name: play.name || name, ts: Date.now(), view: play.view, steps: play.steps, players: play.players, ball: play.ball, notes: normNotes(play.notes) }].concat(ps))
      }
      persistDrills((ds) => ds.concat([{ id: 'dr' + Date.now(), name, min: min || 10, desc: desc || '', category: category || '', playId, fav: false }]))
      showToast(tx('Drill imported'))
    }
    set({ importOpen: false })
  }

  // ── share modal ──────────────────────────────────────────────
  const openShare = () => set((s) => ({ shareOpen: true, playing: false, shareStatus: tx('Step {0} of {1} · {2}', s.step, nSteps(), s.view === 'half' ? tx('Halfcourt') : tx('Fullcourt')) }))
  const closeShareModal = () => set({ shareOpen: false })
  const doExportSteps = () => {
    const s = stateRef.current
    exportPlayStepsPdf({ name: s.playName, view: s.view, steps: nSteps(), players: s.players, ball: s.ball, notes: s.notes })
    set({ shareOpen: false, shareStatus: tx('Opening PDF…') })
  }
  // Renders off-screen (no capture of the live, already-animating board —
  // see videoExport.js for why that's what sank the first attempt at this)
  // and downloads straight to a file, the same way downloadBackup() does.
  // Keeps the share sheet open with a progress readout for the few seconds
  // this takes, the same convention DeviceSyncModal's busy screens use,
  // rather than the instant PDF export's close-immediately. The encoder
  // library is a genuinely heavy dependency for a feature most sessions
  // never touch, so it's loaded on demand here rather than bundled into
  // every page load the way a top-of-file import would.
  const doExportVideo = async () => {
    const s = stateRef.current
    const play = { view: s.view, steps: nSteps(), players: s.players, ball: s.ball, notes: s.notes, autoDef: s.autoDef, helpDef: s.helpDef, defenseDelay: s.defenseDelay }
    set({ videoExporting: true, shareStatus: tx('Encoding video… 0%') })
    try {
      const { renderPlayVideo } = await import('../lib/videoExport')
      const blob = await renderPlayVideo(play, {
        speed: s.speed,
        onProgress: (frac) => set({ shareStatus: tx('Encoding video… {0}%', Math.round(frac * 100)) }),
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileBase() + '.mp4'
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      set({ shareOpen: false, videoExporting: false, shareStatus: tx('Sends the current play to your team') })
      showToast(tx('Video saved'))
    } catch {
      set({ shareOpen: false, videoExporting: false, shareStatus: tx('Sends the current play to your team') })
      showToast(tx('Couldn\'t export video on this device'))
    }
  }

  // The same, filmed in 3D (see renderPlayVideo3d): portrait, from the
  // overview camera. A little slower than the top-down clip, since every
  // frame is a 3D picture.
  const doExportVideo3d = async (wide = false) => {
    const s = stateRef.current
    const play = { view: s.view, steps: nSteps(), players: s.players, ball: s.ball, notes: s.notes, autoDef: s.autoDef, helpDef: s.helpDef, defenseDelay: s.defenseDelay }
    set({ videoExporting: true, shareStatus: tx('Encoding 3D video… 0%') })
    try {
      const { renderPlayVideo3d } = await import('../lib/videoExport')
      // filmed from the overview camera, unless the side line, one player or
      // the director's cut is what the coach is watching
      const cam = ['tv', 'follow', 'director'].includes(s.cam3d) ? s.cam3d : s.cam3d === 'pov' ? 'follow' : 'overview'
      const blob = await renderPlayVideo3d(play, {
        cam, povId: s.povId,
        speed: s.speed,
        wide: wide === true,
        onProgress: (frac) => set({ shareStatus: tx('Encoding 3D video… {0}%', Math.round(frac * 100)) }),
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileBase() + (wide === true ? '-3d-wide' : '-3d') + '.mp4'
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      set({ shareOpen: false, videoExporting: false, shareStatus: tx('Sends the current play to your team') })
      showToast(tx('Video saved'))
    } catch {
      set({ shareOpen: false, videoExporting: false, shareStatus: tx('Sends the current play to your team') })
      showToast(tx('Couldn\'t export the 3D video on this device'))
    }
  }

  // Half-court in full screen wastes the one thing full screen is for —
  // showing the whole play as big as possible — so it always switches to
  // full court, and restores whatever view the coach had been editing in
  // once they exit rather than silently changing their preference for good.
  // 3D view: a way of looking at the play, not part of it — never saved with
  // a play or remembered between visits (the app always opens in 2D), and
  // switching it leaves the time and the step where they are.
  const setView3d = (on) => set({ view3d: !!on })
  const setCam3d = (cam3d) => set(cam3d === 'free' ? { cam3d, hint: tx('Drag to look around · pinch to zoom · double-tap to reset') } : { cam3d })
  const setQuality3d = (q) => { saveJson('tb.quality3d.v1', q); set({ quality3d: q }) }
  const setPaths3d = (on) => { saveJson('tb.paths3d.v1', !!on); set({ paths3d: !!on }) }
  // the player camera: following the next player (attackers first, then
  // defenders), or through his eyes if that is what's on
  const cyclePov = () => set((st) => {
    const people = st.players.filter((q) => q.team === 'off').concat(st.players.filter((q) => q.team === 'def'))
    if (!people.length) return {}
    const playerCam = st.cam3d === 'pov' || st.cam3d === 'follow'
    const i = people.findIndex((q) => q.id === st.povId)
    if (!playerCam) return { cam3d: 'follow', povId: i >= 0 ? people[i].id : people[0].id }
    return { povId: people[(i + 1) % people.length].id }
  })
  // behind him ⇄ through his eyes
  const toggleEyes = () => set((st) => ({ cam3d: st.cam3d === 'pov' ? 'follow' : 'pov' }))
  const enterFullScreen = () => set((s) => ({ fullScreen: true, playing: false, view: 'full', preFullScreenView: s.view }))
  const exitFullScreen = () => set((s) => ({ fullScreen: false, view: s.preFullScreenView || s.view }))

  // ── navigation ──────────────────────────────────────────────
  // Landing on "Games" with an empty roster is a dead end — you can start a
  // game, but Live tracking then has no players to tap. Send a first-time
  // coach straight to "Roster" instead, where the fix actually is.
  const openStats = () => set({ screen: 'stats', playing: false, statsTab: 'games' })
  // the stat tracker also opens from Game Day, and "back" then goes back there
  const openStatsFromGameDay = () => set({ screen: 'stats', statsFrom: 'gameday', playing: false, statsTab: 'games' })
  const closeStats = () => set({ screen: stateRef.current.statsFrom === 'gameday' ? 'gameday' : 'home', statsFrom: null, activeGameId: null, statsTab: 'games' })
  const openAttend = () => set({ screen: 'attend' })
  const closeAttend = () => set({ screen: 'home', openSession: null })
  const openPractice = () => set({ screen: 'practice' })
  const closePractice = () => set({ screen: 'home', openPlan: null })
  const openTeams = () => set({ screen: 'teams', teamsDetail: false, teamsFrom: null })
  // The roster and the coaches are edited in one place only: Teams & roster.
  // Attendance and the stat tracker jump straight to the active team there,
  // and back (button or gesture) returns to where the coach came from.
  const openRoster = (from) => set({ screen: 'teams', teamsDetail: true, teamsFrom: from || null })
  const closeTeams = () => {
    const from = stateRef.current.teamsFrom
    set({ screen: from || 'home', teamsDetail: false, teamsFrom: null })
  }
  const openSchedule = () => set({ screen: 'schedule' })
  const openGameDay = () => set({ screen: 'gameday' })
  const closeGameDay = () => set({ screen: 'home' })
  const closeSchedule = () => set({ screen: 'home' })
  // Schedule can show entries from every team at once — opening one that
  // belongs to a team other than the currently active one has to switch
  // teams first, or the target screen would look for it in the wrong team's
  // data and come up empty.
  const goToSession = (id, teamId) => {
    if (teamId && teamId !== stateRef.current.activeTeamId) switchTeam(teamId)
    set({ screen: 'attend', openSession: id })
  }
  const goToGame = (id, teamId) => {
    if (teamId && teamId !== stateRef.current.activeTeamId) switchTeam(teamId)
    set({ screen: 'stats', activeGameId: id, statsTab: 'live', selPlayer: null })
  }
  const openInfo = (page) => set({ infoPage: page })
  const closeInfo = () => set({ infoPage: null })
  const openBackup = () => set({ backupOpen: true })
  const closeBackup = () => set({ backupOpen: false })
  const openSync = () => set({ syncOpen: true })
  const closeSync = () => set({ syncOpen: false })

  // Generic confirmation gate for destructive actions (delete/reset).
  // Call with a message and the action to run if the user confirms.
  const askConfirm = (ask) => set({ confirmAsk: ask })
  const closeConfirm = () => set({ confirmAsk: null })
  const runConfirm = () => {
    const ask = stateRef.current.confirmAsk
    set({ confirmAsk: null })
    if (ask && ask.onConfirm) ask.onConfirm()
  }

  // Brief, self-dismissing confirmation for actions with no other visible
  // feedback (an export that just opens a new tab or downloads a file, an
  // add that scrolls a long list). Re-showing it resets the clock rather
  // than layering toasts, since only one is ever shown at a time.
  const showBoardNotice = (text, focusId) => {
    clearTimeout(noticeTimerRef.current)
    const id = Date.now()
    set({ boardNotice: { id, text, focusId } })
    noticeTimerRef.current = setTimeout(() => {
      set((s) => (s.boardNotice && s.boardNotice.id === id ? { boardNotice: null } : {}))
    }, 2300)
  }
  const showToast = (text, kind) => {
    clearTimeout(toastTimerRef.current)
    const id = Date.now()
    set({ toast: { id, text, kind } })
    toastTimerRef.current = setTimeout(() => {
      set((s) => (s.toast && s.toast.id === id ? { toast: null } : {}))
    }, 2200)
  }

  // ── teams ───────────────────────────────────────────────────
  // Switching teams re-points the flat roster/games/sessions mirror at the
  // newly active team and drops any in-progress game/session view, since
  // those ids belonged to the previous team's data.
  // The same reset applies whichever way the active team changes (switch,
  // new team, removing the active one) — a half-typed edit belongs to the
  // team it was started in.
  const activateTeam = (t) => {
    saveJson(LS.activeTeam, t.id)
    return {
      activeTeamId: t.id, roster: t.roster, coaches: t.coaches, games: t.games, sessions: t.sessions, events: t.events,
      activeGameId: null, statsTab: 'games', openSession: null, selPlayer: null, editId: null, nameIn: '', numIn: '', playerDetailId: null,
      coachEditId: null, coachNameIn: '', coachDetailId: null, evEditId: null, evTitleIn: '', evDateIn: '', evTimeIn: '', evHome: '', evLocationIn: '',
    }
  }
  const switchTeam = (id) => {
    const t = stateRef.current.teams.find((x) => x.id === id)
    if (t) set(activateTeam(t))
  }
  const selectTeam = (id) => { switchTeam(id); set({ teamsDetail: true }) }
  const backToTeamsList = () => { if (stateRef.current.teamsFrom) closeTeams(); else set({ teamsDetail: false }) }
  const newTeam = () => {
    const s = stateRef.current
    const entry = { id: 'tm' + Date.now(), name: tx('New team {0}', s.teams.length + 1), roster: [], coaches: [], games: [], sessions: [], events: [] }
    const teams = s.teams.concat([entry])
    saveJson(LS.teams, teams)
    set({ teams, ...activateTeam(entry), teamsDetail: true })
  }
  const renameTeam = (v) => {
    const s = stateRef.current
    const teams = s.teams.map((t) => (t.id === s.activeTeamId ? { ...t, name: v } : t))
    saveJson(LS.teams, teams)
    set({ teams })
  }
  const askRemoveTeam = (id) => set({ teamRemoveAsk: id })
  const closeRemoveTeam = () => set({ teamRemoveAsk: null })
  const confirmRemoveTeam = () => {
    const s = stateRef.current
    const id = s.teamRemoveAsk
    if (!id || s.teams.length <= 1) { set({ teamRemoveAsk: null }); return }
    const teams = s.teams.filter((t) => t.id !== id)
    saveJson(LS.teams, teams)
    if (s.activeTeamId === id) set({ teams, ...activateTeam(teams[0]), teamsDetail: false, teamRemoveAsk: null })
    else set({ teams, teamRemoveAsk: null })
  }

  // ── stat tracker ────────────────────────────────────────────
  const addPlayer = () => {
    const s = stateRef.current
    const name = (s.nameIn || '').trim()
    if (!name) return
    // No fallback to the next free number: a coach who left it blank meant
    // to leave it blank, not to get whatever number the roster's length
    // happened to land on. Every place a number displays shows '–' instead.
    const num = (s.numIn || '').trim()
    if (s.editId) patchPlayer(s.editId, { name, num })
    else persistRoster((r) => r.concat([{ id: 'rp' + Date.now(), name, num }]))
    set({ nameIn: '', numIn: '', editId: null })
    showToast(s.editId ? tx('Player updated') : tx('Player added'))
  }
  // Bulk add from a CSV import. A number the file actually gave that clashes
  // with somebody already on the roster gets bumped to a free one — two
  // players can't share a jersey. A row the file simply didn't number stays
  // unnumbered; that's not this importer's guess to make.
  // A file with contact columns carries those straight onto the new player —
  // see rosterCsv.js for which header names it recognises.
  const ROSTER_EXTRA_FIELDS = ['dob', 'email', 'phone', 'address', 'parentName', 'parentPhone', 'parentEmail']
  const importRosterPlayers = (list) => {
    const existing = stateRef.current.roster
    const used = new Set(existing.map((p) => String(p.num)).filter(Boolean))
    let next = 1
    const stamp = Date.now()
    const add = list.map((p, i) => {
      let num = String(p.num || '').trim()
      if (num && used.has(num)) {
        while (used.has(String(next))) next++
        num = String(next)
      }
      if (num) used.add(num)
      const extra = {}
      ROSTER_EXTRA_FIELDS.forEach((k) => { if (p[k]) extra[k] = p[k] })
      return { id: 'rp' + stamp + '-' + i, name: p.name, num, ...extra }
    })
    if (!add.length) return
    persistRoster((r) => r.concat(add))
    showToast(tx('{0} {0|player|players} imported', add.length))
  }
  // ── one person on several teams ────────────────────────────────
  // A player who plays in more than one age group has one record per team (the
  // number, and everything the team records, is per team), but the records
  // belong to the same person: they share a personId, given the first time one
  // is copied to another team. Those details that are about the person — name,
  // birth date, contact, parent, photo — are kept the same on every team's
  // record, whichever one is edited. The number stays per team.
  const PERSON_FIELDS = ['name', 'dob', 'email', 'phone', 'address', 'parentName', 'parentPhone', 'parentEmail', 'photo']
  const patchPlayer = (id, patch) => setState((s) => {
    const me = s.roster.find((x) => x.id === id)
    if (!me) return s
    const shared = me.personId ? Object.fromEntries(Object.entries(patch).filter(([k]) => PERSON_FIELDS.includes(k))) : null
    const teams = s.teams.map((t) => ({
      ...t,
      roster: t.roster.map((x) => {
        if (t.id === s.activeTeamId && x.id === id) return { ...x, ...patch }
        if (shared && Object.keys(shared).length && x.personId === me.personId) return { ...x, ...shared }
        return x
      }),
    }))
    saveJson(LS.teams, teams)
    return { ...s, teams, roster: teams.find((t) => t.id === s.activeTeamId).roster }
  })
  // Copies players from one team's roster onto another's, as new records on
  // the target: everything about the person comes along (number, birth date,
  // contact, parent, photo) and the two records are linked (see above). What
  // the source team recorded — its games, attendance — stays with that team. A
  // number somebody on the target already wears is left blank rather than
  // guessed at; somebody already there (same person or same name) is skipped.
  // Returns how many were copied and how many lost their number.
  const copyPlayersBetween = (fromId, toId, ids) => {
    // worked out from the current state first, so the counts can be reported
    // (an updater function may run later, or twice)
    const s0 = stateRef.current
    const from = s0.teams.find((t) => t.id === fromId); const to = s0.teams.find((t) => t.id === toId)
    if (!from || !to) return { copied: 0, blanked: 0 }
    const stamp = Date.now()
    const linked = {}
    let blanked = 0
    const used = new Set(to.roster.map((p) => String(p.num)).filter(Boolean))
    const have = new Set(to.roster.map((p) => p.name.trim().toLowerCase()))
    const havePerson = new Set(to.roster.map((p) => p.personId).filter(Boolean))
    const add = []
    from.roster.filter((p) => ids.includes(p.id)).forEach((p, i) => {
      if (have.has(p.name.trim().toLowerCase()) || (p.personId && havePerson.has(p.personId))) return
      const personId = p.personId || 'pe' + stamp + '-' + i
      linked[p.id] = personId
      const { id: _id, ...rest } = p
      let num = String(p.num || '').trim()
      if (num && used.has(num)) { num = ''; blanked++ }
      if (num) used.add(num)
      add.push({ ...rest, personId, id: 'rp' + stamp + 'c' + i + toId, num })
    })
    if (!add.length) return { copied: 0, blanked: 0 }
    setState((s) => {
      const teams = s.teams.map((t) => {
        if (t.id === fromId) return { ...t, roster: t.roster.map((x) => (linked[x.id] && !x.personId ? { ...x, personId: linked[x.id] } : x)) }
        if (t.id === toId) return { ...t, roster: t.roster.concat(add) }
        return t
      })
      saveJson(LS.teams, teams)
      return { ...s, teams, roster: teams.find((t) => t.id === s.activeTeamId).roster }
    })
    return { copied: add.length, blanked }
  }
  const copyRosterPlayers = (fromId, ids) => {
    const { copied, blanked } = copyPlayersBetween(fromId, stateRef.current.activeTeamId, ids)
    if (!copied) { showToast(tx('Nobody to copy')); return }
    showToast(tx('{0} {0|player|players} copied', copied) + (blanked ? ' ' + tx('· {0} without a number (taken)', blanked) : ''))
  }
  // One player of this team to another team (from the player's profile).
  const copyPlayerToTeam = (playerId, teamId) => {
    const { copied, blanked } = copyPlayersBetween(stateRef.current.activeTeamId, teamId, [playerId])
    const t = stateRef.current.teams.find((x) => x.id === teamId)
    if (!copied) { showToast(tx('Already on {0}', t ? t.name : tx('that team'))); return }
    showToast(tx('Copied to {0}{1}', t ? t.name : tx('the team'), blanked ? tx(' · number taken there, left blank') : ''))
  }
  // Stops a player's details being kept the same on other teams (this team's
  // record keeps what it has; the other teams' records stay linked to each other)
  const unlinkPlayer = (id) => persistRoster((r) => r.map((x) => { if (x.id !== id) return x; const { personId: _p, ...rest } = x; return rest }))
  const exportRosterCsv = async () => {
    const s = stateRef.current
    if (!s.roster.length) { showToast(tx('No players to export yet')); return }
    const { rosterToCsv } = await import('../lib/rosterCsv')
    const { download } = await import('../lib/download')
    const team = (s.teams.find((t) => t.id === s.activeTeamId) || {}).name || 'roster'
    const base = team.replace(/[^a-z0-9äöüß]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'roster'
    download(new Blob([rosterToCsv(s.roster)], { type: 'text/csv;charset=utf-8' }), base + '-roster.csv')
    showToast(tx('Roster exported'))
  }
  const editPlayer = (p) => set({ editId: p.id, nameIn: p.name, numIn: p.num })
  const cancelEditPlayer = () => set({ editId: null, nameIn: '', numIn: '' })
  const removePlayer = (p) => {
    persistRoster((r) => r.filter((x) => x.id !== p.id))
    if (stateRef.current.editId === p.id) set({ editId: null, nameIn: '', numIn: '' })
  }
  // The extended profile — birth date, contact details, a parent/guardian's
  // for a youth player, a photo — lives on the same player record as the
  // number and name, and is edited a field at a time from PlayerDetail
  // rather than through a staged draft: there's no add/cancel step here, so
  // whatever's typed is what's saved, the same way renaming a team works.
  const updatePlayer = (id, patch) => patchPlayer(id, patch)
  const openPlayerDetail = (p) => set({ playerDetailId: p.id })
  const closePlayerDetail = () => set({ playerDetailId: null })

  // ── coaches ─────────────────────────────────────────────────
  const addCoach = () => {
    const s = stateRef.current
    const name = (s.coachNameIn || '').trim()
    if (!name) return
    if (s.coachEditId) persistCoaches((c) => c.map((x) => (x.id === s.coachEditId ? { ...x, name } : x)))
    else persistCoaches((c) => c.concat([{ id: 'co' + Date.now(), name }]))
    set({ coachNameIn: '', coachEditId: null })
    showToast(s.coachEditId ? tx('Coach updated') : tx('Coach added'))
  }
  const editCoach = (c) => set({ coachEditId: c.id, coachNameIn: c.name })
  const cancelEditCoach = () => set({ coachEditId: null, coachNameIn: '' })
  const removeCoach = (c) => {
    persistCoaches((cs) => cs.filter((x) => x.id !== c.id))
    if (stateRef.current.coachEditId === c.id) set({ coachEditId: null, coachNameIn: '' })
  }
  // Same shape as the player profile, minus what only makes sense for a
  // player: no birth date, no parent/guardian section, and no CSV columns —
  // a club's roster export doesn't carry its coaches.
  const updateCoach = (id, patch) => persistCoaches((cs) => cs.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  const openCoachDetail = (c) => set({ coachDetailId: c.id })
  const closeCoachDetail = () => set({ coachDetailId: null })

  const selectStatPlayer = (p) => set((s) => ({ selPlayer: s.selPlayer === p.id ? null : p.id }))
  const logStat = (key) => {
    const s = stateRef.current
    if (!s.activeGameId) return
    if (!s.selPlayer) { if (s.roster.length) set({ statsTab: 'live' }); else openRoster('stats'); return }
    const game = s.games.find((g) => g.id === s.activeGameId)
    if (!game || game.onCourt.indexOf(s.selPlayer) < 0) return
    persistGames((gs) => gs.map((x) => (x.id === s.activeGameId ? { ...x, log: x.log.concat([{ p: s.selPlayer, k: key, ts: Date.now() }]) } : x)))
  }
  // No player selection and no on-court check, unlike logStat: the opponent
  // has no roster here, and requiring a selected player would mean the score
  // couldn't be kept at all until someone was picked.
  const logOppScore = (key) => {
    const s = stateRef.current
    if (!s.activeGameId) return
    persistGames((gs) => gs.map((x) => (x.id === s.activeGameId ? { ...x, log: x.log.concat([{ p: OPP_ID, k: key, ts: Date.now() }]) } : x)))
  }
  const undoStat = () => {
    const s = stateRef.current
    persistGames((gs) => gs.map((x) => (x.id === s.activeGameId ? { ...x, log: x.log.slice(0, -1) } : x)))
  }
  const toggleCourt = (p) => {
    const s = stateRef.current
    persistGames((gs) => gs.map((x) => {
      if (x.id !== s.activeGameId) return x
      const on = x.onCourt.indexOf(p.id) >= 0
      const onCourt = on ? x.onCourt.filter((y) => y !== p.id) : x.onCourt.concat([p.id])
      // whoever has ever been switched on played in the game (counts for GP)
      const played = on || (x.played || []).indexOf(p.id) >= 0 ? (x.played || []) : (x.played || []).concat([p.id])
      // switching a player on again takes back an earlier "did not play"
      return { ...x, onCourt, played, dnp: on ? x.dnp : (x.dnp || []).filter((y) => y !== p.id) }
    }))
  }
  // The coach's own say in who played (the GP column): true = played,
  // false = did not play. `ids` may be one id or a list.
  const setPlayedFlag = (ids, value) => {
    const s = stateRef.current
    const list = [].concat(ids)
    persistGames((gs) => gs.map((x) => {
      if (x.id !== s.activeGameId) return x
      const played = (x.played || []).filter((y) => list.indexOf(y) < 0)
      const dnp = (x.dnp || []).filter((y) => list.indexOf(y) < 0)
      return value ? { ...x, played: played.concat(list), dnp } : { ...x, played, dnp: dnp.concat(list) }
    }))
  }
  const askReset = () => set({ resetAsk: true })
  const closeReset = () => set({ resetAsk: false })
  const resetGame = () => {
    const s = stateRef.current
    persistGames((gs) => gs.map((x) => (x.id === s.activeGameId ? { ...x, log: [] } : x)))
    set({ resetAsk: false, selPlayer: null, statsTab: 'live' })
  }
  const resetRoster = () => {
    const s = stateRef.current
    persistGames((gs) => gs.map((x) => (x.id === s.activeGameId ? { ...x, log: [] } : x)))
    persistRoster(() => [])
    set({ resetAsk: false, selPlayer: null, editId: null, nameIn: '', numIn: '', playerDetailId: null, statsTab: 'games' })
  }

  // ── games ───────────────────────────────────────────────────
  const newGame = (type) => {
    const id = 'gm' + Date.now()
    const entry = { id, date: todayIso(), type, opponent: '', time: '', home: '', location: '', log: [], onCourt: [] }
    persistGames((gs) => [entry].concat(gs).sort(byDateDesc))
    set({ activeGameId: id, statsTab: 'live', selPlayer: null })
  }
  const removeGame = (g) => {
    persistGames((gs) => gs.filter((x) => x.id !== g.id))
    if (stateRef.current.activeGameId === g.id) set({ activeGameId: null })
  }
  const openGame = (id) => set({ activeGameId: id, statsTab: 'live', selPlayer: null })
  const setGameDate = (v) => {
    if (!v) return
    const s = stateRef.current
    persistGames((gs) => gs.map((x) => (x.id === s.activeGameId ? { ...x, date: v } : x))
      .sort(byDateDesc))
  }
  const setGameOpponent = (v) => {
    const s = stateRef.current
    persistGames((gs) => gs.map((x) => (x.id === s.activeGameId ? { ...x, opponent: v } : x)))
  }
  const setGameTime = (v) => {
    const s = stateRef.current
    persistGames((gs) => gs.map((x) => (x.id === s.activeGameId ? { ...x, time: v } : x)))
  }
  const setGameHome = (v) => {
    const s = stateRef.current
    persistGames((gs) => gs.map((x) => (x.id === s.activeGameId ? { ...x, home: v } : x)))
  }
  const setGameLocation = (v) => {
    const s = stateRef.current
    persistGames((gs) => gs.map((x) => (x.id === s.activeGameId ? { ...x, location: v } : x)))
  }

  // Two-team tracking is entirely optional per-game metadata (twoTeam,
  // teamAName/teamBName, importedPlayers, sides) — every reader treats a
  // missing field as "off", so games created before this feature (or with
  // it left off) behave exactly as before with no migration needed.
  const patchGame = (patch) => {
    const s = stateRef.current
    persistGames((gs) => gs.map((x) => (x.id === s.activeGameId ? { ...x, ...(typeof patch === 'function' ? patch(x) : patch) } : x)))
  }
  const toggleTwoTeam = () => patchGame((x) => ({ twoTeam: !x.twoTeam }))
  const setTeamAName = (v) => patchGame({ teamAName: v })
  const setTeamBName = (v) => patchGame({ teamBName: v })
  const setPlayerSide = (playerId, side) => patchGame((x) => ({ sides: { ...(x.sides || {}), [playerId]: side } }))
  const openImportSheet = () => set({ importSheetOpen: true })
  const closeImportSheet = () => set({ importSheetOpen: false })
  const importTeamRoster = (teamId) => {
    const s = stateRef.current
    const team = s.teams.find((t) => t.id === teamId)
    if (!team) return
    const stamp = Date.now()
    const imported = (team.roster || []).map((p, i) => ({ id: 'imp' + stamp + '_' + i, name: p.name, num: p.num }))
    const current = s.games.find((g) => g.id === s.activeGameId)
    patchGame({ importedPlayers: imported, teamBName: (current && current.teamBName) || team.name })
    set({ importSheetOpen: false })
  }
  const removeImportedPlayer = (playerId) => patchGame((x) => ({ importedPlayers: (x.importedPlayers || []).filter((p) => p.id !== playerId) }))

  // ── attendance ──────────────────────────────────────────────
  const newSession = () => {
    const id = 'ses' + Date.now()
    const date = todayIso()
    const entry = { id, date, time: '', label: fmtDate(date), marks: {}, coachMarks: {} }
    persistSessions((ss) => [entry].concat(ss).sort(byDateDesc))
    set({ openSession: id })
  }
  const removeSession = (s) => persistSessions((ss) => ss.filter((x) => x.id !== s.id))
  const openSession = (id) => set({ openSession: id })
  const backToSessions = () => set({ openSession: null })
  const setSessionDate = (v) => {
    if (!v) return
    const s = stateRef.current
    persistSessions((ss) => ss.map((x) => (x.id === s.openSession ? { ...x, date: v, label: fmtDate(v) } : x))
      .sort(byDateDesc))
  }
  const setSessionTime = (v) => {
    const s = stateRef.current
    persistSessions((ss) => ss.map((x) => (x.id === s.openSession ? { ...x, time: v } : x)))
  }
  const setSessionPlan = (planId) => {
    const s = stateRef.current
    persistSessions((ss) => ss.map((x) => (x.id === s.openSession ? { ...x, planId } : x)))
  }
  const markAttendance = (playerId, val) => {
    const s = stateRef.current
    persistSessions((ss) => ss.map((x) => {
      if (x.id !== s.openSession) return x
      const m = { ...x.marks }
      if (m[playerId] === val) delete m[playerId]
      else m[playerId] = val
      return { ...x, marks: m }
    }))
  }
  const markCoachAttendance = (coachId, val) => {
    const s = stateRef.current
    persistSessions((ss) => ss.map((x) => {
      if (x.id !== s.openSession) return x
      const m = { ...(x.coachMarks || {}) }
      if (m[coachId] === val) delete m[coachId]
      else m[coachId] = val
      return { ...x, coachMarks: m }
    }))
  }

  // ── schedule ────────────────────────────────────────────────
  const sortEvents = (es) => es.slice().sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))
  const scheduleSession = (date, time) => {
    const id = 'ses' + Date.now()
    const entry = { id, date, time: time || '', label: fmtDate(date), marks: {}, coachMarks: {} }
    persistSessions((ss) => [entry].concat(ss).sort(byDateDesc))
  }
  const scheduleGame = (date, opponent, time, home, location) => {
    const id = 'gm' + Date.now()
    const entry = { id, date, type: 'game', opponent: opponent || '', time: time || '', home: home || '', location: location || '', log: [], onCourt: [] }
    persistGames((gs) => [entry].concat(gs).sort(byDateDesc))
  }
  // The add form doubles as training/game/event creation — which one it
  // writes to depends on evKind, except while editing (evEditId set),
  // which is always an event: trainings/games are edited on their own
  // screens, not from here.
  const addScheduleItem = () => {
    const s = stateRef.current
    const date = s.evDateIn || ''
    if (!date) return
    const time = s.evTimeIn || ''
    if (!s.evEditId && s.evKind === 'training') { scheduleSession(date, time); set({ evDateIn: '', evTimeIn: '' }); showToast(tx('Training scheduled')); return }
    if (!s.evEditId && s.evKind === 'game') {
      scheduleGame(date, (s.evTitleIn || '').trim(), time, s.evHome, (s.evLocationIn || '').trim())
      set({ evTitleIn: '', evDateIn: '', evTimeIn: '', evHome: '', evLocationIn: '' })
      showToast(tx('Game scheduled'))
      return
    }
    const title = (s.evTitleIn || '').trim()
    if (!title) return
    const location = (s.evLocationIn || '').trim()
    if (s.evEditId) persistEvents((es) => sortEvents(es.map((x) => (x.id === s.evEditId ? { ...x, title, date, time, location } : x))))
    else persistEvents((es) => sortEvents(es.concat([{ id: 'ev' + Date.now(), title, date, time, location }])))
    set({ evTitleIn: '', evDateIn: '', evTimeIn: '', evLocationIn: '', evEditId: null })
    showToast(s.evEditId ? tx('Event updated') : tx('Event added'))
  }
  // Imported .ics entries always become events — they carry no attendance
  // marks or stat log, so a real training/game is never the right shape.
  const importIcsEvents = (parsedItems) => {
    const stamp = Date.now()
    const entries = parsedItems.map((it, i) => ({ id: 'ev' + stamp + '_' + i, title: it.title, date: it.date, time: it.time || '', location: it.location || '' }))
    persistEvents((es) => sortEvents(es.concat(entries)))
  }
  // Games pulled from a federation's own schedule (see lib/scheduleImport.js)
  // carry an importId (source + league id + that source's own match number)
  // so re-running the import after the league adds a few more fixtures only
  // ever adds the new ones, rather than duplicating everything already here.
  const importScheduleGames = (entries) => {
    const s = stateRef.current
    const existingIds = new Set(s.games.map((g) => g.importId).filter(Boolean))
    const fresh = entries.filter((e) => !existingIds.has(e.importId))
    const stamp = Date.now()
    const made = fresh.map((e, i) => ({
      id: 'gm' + stamp + '_' + i, date: e.date, type: 'game', opponent: e.opponent || '',
      time: e.time || '', home: e.home || '', location: e.location || '', log: [], onCourt: [], importId: e.importId,
    }))
    if (made.length) persistGames((gs) => made.concat(gs).sort(byDateDesc))
    const skipped = entries.length - made.length
    showToast(tx('{0} {0|game|games} imported', made.length) + (skipped ? ' ' + tx('({0} already there)', skipped) : ''))
  }
  // Editing/removing an event persists to whichever team is active at save
  // time — since Schedule can show every team's events at once, switch to
  // the owning team first so the edit lands in the right team's data.
  const editEvent = (e, teamId) => {
    if (teamId && teamId !== stateRef.current.activeTeamId) switchTeam(teamId)
    set({ evEditId: e.id, evTitleIn: e.title, evDateIn: e.date, evTimeIn: e.time || '', evLocationIn: e.location || '', evKind: 'event' })
  }
  const cancelEditEvent = () => set({ evEditId: null, evTitleIn: '', evDateIn: '', evTimeIn: '', evLocationIn: '' })
  const removeEvent = (e, teamId) => {
    if (teamId && teamId !== stateRef.current.activeTeamId) switchTeam(teamId)
    persistEvents((es) => es.filter((x) => x.id !== e.id))
    if (stateRef.current.evEditId === e.id) set({ evEditId: null, evTitleIn: '', evDateIn: '', evTimeIn: '', evLocationIn: '' })
  }

  // ── practice ────────────────────────────────────────────────
  const planDrills = (plan) => {
    if (!plan) return []
    const s = stateRef.current
    return (plan.items || []).map((id) => s.drills.find((d) => d.id === id)).filter(Boolean)
  }
  const newPlan = () => {
    const id = 'pn' + Date.now()
    const d = new Date()
    persistPlans((ps) => [{ id, name: tx('Session {0}', d.toLocaleDateString(locale)), items: [] }].concat(ps))
    set({ openPlan: id })
  }
  const openPlan = (id) => set({ openPlan: id })
  const backToPlans = () => set({ openPlan: null })
  const removePlan = (id) => persistPlans((ps) => ps.filter((x) => x.id !== id))
  const setPlanName = (v) => {
    const s = stateRef.current
    persistPlans((ps) => ps.map((x) => (x.id === s.openPlan ? { ...x, name: v } : x)))
  }
  const movePlanItem = (planId, i, to) => persistPlans((ps) => ps.map((x) => {
    if (x.id !== planId) return x
    const items = (x.items || []).slice()
    if (to < 0 || to >= items.length) return x
    const tmp = items[i]; items[i] = items[to]; items[to] = tmp
    return { ...x, items }
  }))
  const removePlanItem = (planId, i) => persistPlans((ps) => ps.map((x) => (x.id === planId ? { ...x, items: (x.items || []).filter((_, j) => j !== i) } : x)))
  const addDrillToPlan = (planId, drillId) => {
    persistPlans((ps) => ps.map((x) => (x.id === planId ? { ...x, items: (x.items || []).concat([drillId]) } : x)))
  }
  const addDrill = () => {
    const s = stateRef.current
    const name = (s.dName || '').trim()
    if (!name) return
    const min = parseInt(s.dMin, 10) || 10
    const desc = (s.dDesc || '').trim()
    const playId = s.dPlayId || null
    const category = (s.dCategory || '').trim()
    if (s.dEdit) persistDrills((ds) => ds.map((x) => (x.id === s.dEdit ? { ...x, name, min, desc, playId, category } : x)))
    else persistDrills((ds) => ds.concat([{ id: 'dr' + Date.now(), name, min, desc, playId, category, fav: false }]))
    set({ dName: '', dMin: '', dDesc: '', dPlayId: null, dCategory: '', dEdit: null })
    showToast(s.dEdit ? tx('Drill updated') : tx('Drill added'))
  }
  const editDrill = (d) => set({ dEdit: d.id, dName: d.name, dMin: String(d.min || ''), dDesc: d.desc || '', dPlayId: d.playId || null, dCategory: d.category || '' })
  const cancelDrill = () => set({ dEdit: null, dName: '', dMin: '', dDesc: '', dPlayId: null, dCategory: '' })
  const removeDrill = (d) => {
    persistDrills((ds) => ds.filter((x) => x.id !== d.id))
    persistPlans((ps) => ps.map((x) => ({ ...x, items: (x.items || []).filter((id) => id !== d.id) })))
  }
  const toggleDrillFavorite = (d) => {
    persistDrills((ds) => ds.map((x) => (x.id === d.id ? { ...x, fav: !x.fav } : x)))
  }
  const addExampleDrills = () => persistDrills((ds) => ds.concat([
    { id: 'dr' + Date.now(), name: tx('Warm-up & mobility'), min: 10, category: tx('Warm-up') },
    { id: 'dr' + (Date.now() + 1), name: tx('Two-ball handling'), min: 10, category: tx('Ball handling') },
    { id: 'dr' + (Date.now() + 2), name: tx('Spot shooting'), min: 15, category: tx('Shooting') },
    { id: 'dr' + (Date.now() + 3), name: tx('3 on 2 transition'), min: 15, category: tx('Transition') },
  ]))

  const startRun = (planId) => {
    const plan = stateRef.current.plans.find((p) => p.id === planId)
    const list = planDrills(plan)
    if (!list.length) return
    unlockDrillAlert()
    clearInterval(runTimerRef.current)
    set({ runPlanId: planId, runIdx: 0, runLeft: (list[0].min || 5) * 60, runPaused: false })
    runTimerRef.current = setInterval(() => {
      // Nothing left to count: skip the no-op state update (and re-render)
      // every second until the coach moves on.
      if (stateRef.current.runPaused || !stateRef.current.runLeft) return
      // Fires exactly once, on the tick that counts down to zero — a coach
      // mid-explanation needs the buzzer, not a slowly reddening number.
      if (stateRef.current.runLeft === 1) playDrillAlert()
      set((s) => ({ runLeft: Math.max(0, s.runLeft - 1) }))
    }, 1000)
  }
  const stopRun = () => { clearInterval(runTimerRef.current); set({ runPlanId: null, runIdx: 0, runLeft: 0, runPaused: false }) }
  const gotoDrill = (i) => {
    const s = stateRef.current
    const plan = s.plans.find((p) => p.id === s.runPlanId)
    const list = planDrills(plan)
    if (i >= list.length) { stopRun(); return }
    set({ runIdx: i, runLeft: (list[i].min || 5) * 60, runPaused: false })
  }
  const toggleRunPause = () => set((s) => ({ runPaused: !s.runPaused }))
  const runPlanCmd = (id) => {
    const s = stateRef.current
    const p = s.plans.find((x) => x.id === id)
    if (!p || !(p.items || []).length) { set({ openPlan: id }); return }
    startRun(id)
  }

  const api = useMemo(() => ({
    set, svgRef, contentRef,
    nSteps,
    onDown, onMove, onUp,
    togglePlay, setView, addStep, delStep, gotoStep,
    undo, clearRoutes, resetAll, setTool, toggleAutoDef, toggleHelpDef,
    setNoteStyle, setNoteText, deleteNote, doneNotes, clearNotes,
    openSave, closeSave, openSheet, closeSheet, renamePlay, savePlay,
    openPlayFromHome, loadPlayFromSheet, removePlay, startNewPlay, goHome, toggleBoardMenu, toggleLoad,
    openShare, closeShareModal, doExportSteps, doExportVideo, doExportVideo3d,
    closeShareCode, sharePlay, shareDrill, shareCurrentPlay,
    openImport, closeImport, setImportText, submitImport,
    enterFullScreen, exitFullScreen, setView3d, setCam3d, setPaths3d, setQuality3d, cyclePov,
    toggleEyes, openStats, openStatsFromGameDay, closeStats, openAttend, closeAttend, openPractice, closePractice, openTeams, openRoster, closeTeams, openInfo, closeInfo,
    openSchedule, closeSchedule, openGameDay, closeGameDay, goToSession, goToGame, openBackup, closeBackup, openSync, closeSync,
    askConfirm, closeConfirm, runConfirm, showToast,
    selectTeam, backToTeamsList, newTeam, renameTeam, askRemoveTeam, closeRemoveTeam, confirmRemoveTeam,
    addPlayer, editPlayer, cancelEditPlayer, removePlayer, importRosterPlayers, copyRosterPlayers, copyPlayerToTeam, unlinkPlayer, exportRosterCsv, updatePlayer, openPlayerDetail, closePlayerDetail, selectStatPlayer, logStat, logOppScore, undoStat, toggleCourt, setPlayedFlag,
    addCoach, editCoach, cancelEditCoach, removeCoach, updateCoach, openCoachDetail, closeCoachDetail,
    addScheduleItem, editEvent, cancelEditEvent, removeEvent, importIcsEvents, importScheduleGames,
    askReset, closeReset, resetGame, resetRoster,
    newGame, removeGame, openGame, setGameDate, setGameOpponent, setGameTime, setGameHome, setGameLocation,
    toggleTwoTeam, setTeamAName, setTeamBName, setPlayerSide, openImportSheet, closeImportSheet, importTeamRoster, removeImportedPlayer,
    newSession, removeSession, openSession, backToSessions, setSessionDate, setSessionTime, setSessionPlan, markAttendance, markCoachAttendance,
    planDrills, newPlan, openPlan, backToPlans, removePlan, setPlanName,
    movePlanItem, removePlanItem, addDrillToPlan, addDrill, editDrill, cancelDrill, removeDrill, toggleDrillFavorite, addExampleDrills,
    stopRun, gotoDrill, toggleRunPause, runPlanCmd,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [])

  const value = useMemo(() => ({ state, ...api }), [state, api])
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
