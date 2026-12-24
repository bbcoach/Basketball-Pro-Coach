import { useRef, useState } from 'react'
import { useApp } from '../../state/store'
import { ACCENT } from '../../state/config'
import { COND } from '../../theme'
import { exportTournamentPdf, buildCertificatesPdf, deliverPdf } from '../../lib/reports'
import { BackHandler } from '../../lib/backNav'
import { readLogo } from '../../lib/photo'
import { saveJsonItem } from '../../lib/storage'
import { durationText, groupLetter, isFinished, remaining, matchLabel, nextMatch, placeLabel, playable, playerRecords, ranking, shareText, standings, teamName, teamPlayers, timeFor, winnerOf } from '../../lib/tournament'
import { card, cap, h2, chip, bigBtn } from './ui'
import { tx, txc, ordinal, lang as appLang } from '../../lib/i18n'

const placeWord = ordinal

function Side({ T, id, label, win, align }) {
  const known = !!id
  return (
    <div style={{ flex: 1, minWidth: 0, textAlign: align }}>
      <div style={{ fontSize: 14.5, fontWeight: win ? 800 : 700, color: !known ? 'rgba(255,255,255,.35)' : win ? ACCENT : '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{known ? teamName(T, id) : label}</div>
      {known && <div style={{ fontSize: 11, color: 'rgba(255,255,255,.45)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{teamPlayers(T, id).join(' · ')}</div>}
    </div>
  )
}

function MatchRow({ T, m, next, onOpen, time }) {
  const ready = !!(m.a && m.b)
  const w = winnerOf(T, m)
  const feeder = (side) => placeLabel(T, m, side)
  const live = !m.done && (m.sa > 0 || m.sb > 0 || (m.clock && m.clock.endAt))
  return (
    <div
      onClick={ready ? () => onOpen(m.id) : undefined} role={ready ? 'button' : undefined} aria-label={ready ? tx('Open {0} against {1}', teamName(T, m.a), teamName(T, m.b)) : undefined}
      style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', borderRadius: 16, background: next ? 'rgba(232,177,60,.1)' : 'rgba(255,255,255,.04)', border: '1px solid ' + (next ? ACCENT : 'rgba(255,255,255,.07)'), cursor: ready ? 'pointer' : 'default', opacity: ready ? 1 : 0.7 }}
    >
      {(time || T.courts > 1) && (
        <div style={{ flex: 'none', width: 40, textAlign: 'center', lineHeight: 1.25 }}>
          {time && <div style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>{time}</div>}
          {T.courts > 1 && <div style={{ ...cap, fontSize: 10 }}>{tx('Court {0}', m.court)}</div>}
        </div>
      )}
      <Side T={T} id={m.a} label={feeder('a')} win={m.done && w === m.a} align="left" />
      <div style={{ flex: 'none', minWidth: 62, textAlign: 'center' }}>
        <div style={{ fontFamily: COND, fontWeight: 800, fontSize: m.done || live ? 24 : 15, color: m.done ? '#fff' : live ? ACCENT : 'rgba(255,255,255,.4)', fontVariantNumeric: 'tabular-nums' }}>
          {m.done || live ? m.sa + ' : ' + m.sb : next ? tx('NEXT') : 'vs'}
        </div>
        {m.stage === 'group' && <div style={{ ...cap, fontSize: 9.5, marginTop: 1 }}>{tx('Group {0}', groupLetter(m.group))}</div>}
      </div>
      <Side T={T} id={m.b} label={feeder('b')} win={m.done && w === m.b} align="right" />
    </div>
  )
}

function Schedule({ T, onOpen }) {
  const list = playable(T)
  const slots = [...new Set(list.map((m) => m.slot))].sort((a, b) => a - b)
  const nx = nextMatch(T)
  let lastLabel = null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.4)', padding: '0 4px' }}>{tx('Tap a game to score it — or to correct a result afterwards.')}</div>
      {slots.map((s) => {
        const ms = list.filter((m) => m.slot === s)
        const time = timeFor(T, s)
        const label = matchLabel(T, ms[0])
        const head = label !== lastLabel
        lastLabel = label
        return (
          <div key={s} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {head && <div style={{ ...cap, color: ACCENT, padding: '10px 4px 0' }}>{label}</div>}
            {ms.map((m) => <MatchRow key={m.id} T={T} m={m} time={time} next={nx && nx.id === m.id} onOpen={onOpen} />)}
          </div>
        )
      })}
    </div>
  )
}

function Table({ T, g, title }) {
  const rows = standings(T, g)
  const cut = g != null ? 2 : 0 // the places that go on to the knockout
  const th = { ...cap, textAlign: 'center', width: 34, flex: 'none' }
  const td = { textAlign: 'center', width: 34, flex: 'none', fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,.85)', fontVariantNumeric: 'tabular-nums' }
  return (
    <div style={card}>
      {title && <div style={{ ...h2, marginBottom: 6 }}>{title}</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0 4px 8px' }}>
        <div style={{ ...cap, width: 18 }}>#</div><div style={{ ...cap, flex: 1 }}>{tx('Team')}</div>
        <div style={th}>{tx('P')}</div><div style={th}>{tx('W')}</div><div style={th}>{tx('L')}</div><div style={{ ...th, width: 42 }}>+/−</div><div style={th}>{tx('Pts')}</div>
      </div>
      {rows.map((r, i) => (
        <div key={r.team} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '9px 4px', borderTop: '1px solid rgba(255,255,255,.06)' }}>
          <div style={{ width: 18, fontWeight: 800, color: i < Math.max(cut, 1) ? ACCENT : 'rgba(255,255,255,.5)' }}>{i + 1}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{teamName(T, r.team)}</div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,.45)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{teamPlayers(T, r.team).join(' · ')}</div>
          </div>
          <div style={td}>{r.p}</div><div style={td}>{r.w}</div><div style={td}>{r.l + r.t ? r.l + (r.t ? '+' + r.t : '') : 0}</div>
          <div style={{ ...td, width: 42 }}>{r.diff > 0 ? '+' + r.diff : r.diff}</div><div style={{ ...td, color: '#fff', fontWeight: 800 }}>{r.pts}</div>
        </div>
      ))}
      <div style={{ fontSize: 11, color: 'rgba(255,255,255,.4)', padding: '8px 4px 0' }}>{tx('{0}2 points for a win, 1 for a draw; then point difference, then points scored.', cut ? tx('The top two go on. ') : '')}</div>
    </div>
  )
}

function Bracket({ T, onOpen }) {
  const all = T.matches.filter((m) => m.stage !== 'group')
  const rounds = [...new Set(all.map((m) => m.round))].sort((a, b) => a - b)
  const nx = nextMatch(T)
  return (
    <div style={{ overflowX: 'auto', paddingBottom: 6 }} className="scrollx">
      <div style={{ display: 'flex', gap: 12, minWidth: 'min-content' }}>
        {rounds.map((r) => (
          <div key={r} style={{ display: 'flex', flexDirection: 'column', width: 164, flex: 'none' }}>
            <div style={{ ...cap, color: ACCENT, padding: '0 2px 8px' }}>{matchLabel(T, all.find((m) => m.round === r && !m.third) || all.find((m) => m.round === r))}</div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-around', gap: 10 }}>
              {all.filter((m) => m.round === r).map((m) => {
                const w = winnerOf(T, m)
                const ready = !m.bye && m.a && m.b
                const empty = (side) => (m.from || (m.src && m.src[side]) ? placeLabel(T, m, side) : m.bye ? tx('bye') : '—')
                const row = (id, score, side) => (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 9px', background: m.done && w === id ? 'rgba(232,177,60,.14)' : 'transparent' }}>
                    <div style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: m.done && w === id ? 800 : 600, color: id ? (m.done && w === id ? ACCENT : '#fff') : 'rgba(255,255,255,.3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{id ? teamName(T, id) : empty(side)}</div>
                    {m.done && !m.bye && <div style={{ fontFamily: COND, fontWeight: 800, fontSize: 17, color: '#fff' }}>{score}</div>}
                  </div>
                )
                return (
                  <div key={m.id}>
                  {m.third && <div style={{ ...cap, padding: '0 2px 4px' }}>{tx('Game for 3rd place')}</div>}
                  <div
                    onClick={ready ? () => onOpen(m.id) : undefined} role={ready ? 'button' : undefined}
                    style={{ borderRadius: 14, overflow: 'hidden', background: 'rgba(255,255,255,.04)', border: '1px solid ' + (nx && nx.id === m.id ? ACCENT : 'rgba(255,255,255,.08)'), cursor: ready ? 'pointer' : 'default', opacity: m.bye ? 0.55 : 1 }}
                  >
                    {row(m.a, m.sa, 'a')}
                    <div style={{ height: 1, background: 'rgba(255,255,255,.07)' }} />
                    {row(m.b, m.sb, 'b')}
                  </div>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// Certificates to print: for the winners or the top three, one per team or one
// per player, in German or English (the people holding them may not read the app's language)
const LOGO_KEY = 'tb.clubLogo.v1' // the club logo for certificates (a data URL), kept for next time
const loadLogo = () => { try { const v = JSON.parse(localStorage.getItem(LOGO_KEY)); return typeof v === 'string' ? v : '' } catch { return '' } }

function CertificateDialog({ T, onClose }) {
  const { showToast } = useApp()
  const rank = ranking(T)
  const [clubLogo, setClubLogo] = useState(loadLogo)
  const [logo, setLogo] = useState(() => (loadLogo() ? 'club' : 'app'))
  const fileRef = useRef(null)
  const onLogoFile = async (e) => {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = await readLogo(file)
      if (!saveJsonItem(LOGO_KEY, data)) return
      setClubLogo(data); setLogo('club'); setReady(null)
    } catch (err) { showToast(err.message || tx('Couldn\'t read that picture.')) }
  }
  const removeLogo = () => { try { localStorage.removeItem(LOGO_KEY) } catch { /* storage not available */ } setClubLogo(''); setLogo('app'); setReady(null) }
  // the PDF is made, then handed to the share sheet (print, save, send) or downloaded;
  // if the phone wants a fresh tap for sharing, the button offers exactly that
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(null)
  const send = async (pdf) => {
    try { await deliverPdf(pdf); onClose() } catch (err) {
      if (err && err.name === 'AbortError') return // share sheet closed without choosing
      setReady(pdf)
    }
  }
  const make = async () => {
    setBusy(true)
    try {
      const pdf = await buildCertificatesPdf(T, { top, perPlayer, lang, logo, clubLogo })
      if (pdf) { setReady(pdf); await send(pdf) }
    } catch { showToast(tx('Couldn\'t make the PDF.')) } finally { setBusy(false) }
  }
  const pickLogo = (v) => { if (v === 'club' && !clubLogo) { if (fileRef.current) fileRef.current.click() } else setLogo(v) }
  const [top, setTop] = useState(3)
  const [perPlayer, setPerPlayer] = useState(true)
  const [lang, setLang] = useState(appLang)
  const teams = rank.filter((g) => g.place <= top).flatMap((g) => g.teams)
  const count = perPlayer ? teams.reduce((n, id) => n + teamPlayers(T, id).length, 0) : teams.length
  const row = (label, opts, value, set0) => { const set = (v) => { setReady(null); set0(v) }; return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ ...cap, marginBottom: 6 }}>{label}</div>
      <div style={{ display: 'flex', gap: 6 }}>{opts.map(([v, l]) => <div key={l} onClick={() => set(v)} style={chip(value === v, { flex: 1 })}>{l}</div>)}</div>
    </div>
  ) }
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 998, background: 'rgba(6,6,8,.76)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 22 }}>
      <BackHandler onBack={onClose} />
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label={tx('Certificates')} style={{ width: '100%', maxWidth: 360, maxHeight: '100%', overflowY: 'auto', boxSizing: 'border-box', background: '#141417', border: '1px solid rgba(255,255,255,.11)', borderRadius: 18, padding: 18 }}>
        <div style={{ ...h2, marginBottom: 4 }}>{tx('Certificates')}</div>
        <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,.55)', marginBottom: 14, lineHeight: 1.5 }}>{tx('A PDF file with one A4 page each, to print or save. A club logo is kept for next time.')}</div>
        {row(tx('For'), [[1, tx('Winners')], [2, tx('Top 2')], [3, tx('Top 3')]], top, setTop)}
        {row(tx('One per'), [[true, tx('Player')], [false, tx('Team')]], perPlayer, setPerPlayer)}
        {row(tx('Language'), [['de', tx('Deutsch')], ['en', tx('English')]], lang, setLang)}
        {row(tx('Logo'), [['app', tx('App')], ['club', clubLogo ? tx('Club') : tx('＋ Club')], ['none', tx('None')]], logo, pickLogo)}
        {clubLogo && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '-4px 0 12px' }}>
            <div style={{ width: 52, height: 52, flex: 'none', borderRadius: 10, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 4, boxSizing: 'border-box' }}>
              <img src={clubLogo} alt={tx('Club logo')} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
            </div>
            <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,.55)' }}>
              <span onClick={() => fileRef.current && fileRef.current.click()} style={{ color: ACCENT, fontWeight: 700, cursor: 'pointer' }}>{tx('Change')}</span>
              {' · '}
              <span onClick={removeLogo} style={{ color: ACCENT, fontWeight: 700, cursor: 'pointer' }}>{tx('Remove')}</span>
            </div>
          </div>
        )}
        <input ref={fileRef} type="file" accept="image/*" onChange={onLogoFile} style={{ display: 'none' }} />
        {ready ? (
          <div onClick={() => send(ready)} style={bigBtn(true, { marginTop: 4 })}>{tx('Share or save the PDF')}</div>
        ) : (
          <div onClick={count > 0 && !busy ? make : undefined} style={bigBtn(count > 0 && !busy, { marginTop: 4 })}>{busy ? tx('Making the PDF…') : tx('PDF with {0} {0|certificate|certificates}', count)}</div>
        )}
        {ready && <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.45)', textAlign: 'center', marginTop: 6 }}>{tx('Ready. From the share menu you can print it or save it to Files.')}</div>}
        <div onClick={onClose} style={{ padding: 10, marginTop: 4, color: 'rgba(255,255,255,.6)', fontSize: 13, fontWeight: 600, textAlign: 'center', cursor: 'pointer' }}>{tx('Cancel')}</div>
      </div>
    </div>
  )
}

function Results({ T, onRestart, onNew }) {
  const { showToast } = useApp()
  const [certs, setCerts] = useState(false)
  const done = isFinished(T)
  const rank = ranking(T)
  const rec = playerRecords(T).filter((r) => r.w + r.l + r.t > 0)
  const share = async () => {
    const text = shareText(T)
    try {
      if (navigator.share) { await navigator.share({ title: T.name, text }); return }
      await navigator.clipboard.writeText(text)
      showToast(tx('Results copied'))
    } catch { /* cancelled */ }
  }
  const champ = done && rank[0] ? rank[0].teams[0] : null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {champ && (
        <div style={{ ...card, textAlign: 'center', border: '1px solid ' + ACCENT, background: 'rgba(232,177,60,.08)' }}>
          <div style={{ ...cap, color: ACCENT }}>{T.format === 'roundrobin' ? tx('Table leaders') : tx('Champions')}</div>
          <div style={{ fontFamily: COND, fontStyle: 'italic', fontWeight: 800, fontSize: 32, color: '#fff', textTransform: 'uppercase', lineHeight: 1.1, margin: '4px 0' }}>{teamName(T, champ)}</div>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,.7)', fontWeight: 600 }}>{teamPlayers(T, champ).join(' · ')}</div>
        </div>
      )}
      {!done && <div style={{ ...card, fontSize: 13, color: 'rgba(255,255,255,.6)' }}>{tx('The final result appears when every game has been played. Here is how it stands:')}</div>}
      <div style={card}>
        <div style={{ ...h2, marginBottom: 8 }}>{T.format === 'roundrobin' ? tx('Table') : tx('Ranking')}</div>
        {rank.map((g) => (
          <div key={g.place} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0', borderTop: '1px solid rgba(255,255,255,.06)' }}>
            <div style={{ width: 34, fontWeight: 800, color: g.place === 1 ? ACCENT : 'rgba(255,255,255,.6)' }}>{placeWord(g.place)}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              {g.teams.map((id) => (
                <div key={id}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#fff' }}>{teamName(T, id)}</div>
                  <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.5)' }}>{teamPlayers(T, id).join(' · ')}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {rec.length > 0 && (
        <div style={card}>
          <div style={{ ...h2, marginBottom: 8 }}>{tx('Players')}</div>
          {rec.map((r, i) => (
            <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderTop: i ? '1px solid rgba(255,255,255,.06)' : 'none' }}>
              <div style={{ flex: 1, fontSize: 14, fontWeight: 600, color: '#fff' }}>{r.name}</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#fff', fontVariantNumeric: 'tabular-nums' }}>{r.w}–{r.l}{r.t ? '–' + r.t : ''}</div>
              <div style={{ width: 44, textAlign: 'right', fontSize: 12, color: 'rgba(255,255,255,.5)', fontVariantNumeric: 'tabular-nums' }}>{r.diff > 0 ? '+' + r.diff : r.diff}</div>
            </div>
          ))}
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,.4)', paddingTop: 6 }}>{tx('Wins and losses of the player\'s team, and its point difference in those games.')}</div>
        </div>
      )}
      <div style={{ display: 'flex', gap: 8 }}>
        <div onClick={share} style={chip(false, { flex: 1, minHeight: 44 })}>{tx('Share results')}</div>
        <div onClick={() => exportTournamentPdf(T)} style={chip(false, { flex: 1, minHeight: 44 })}>PDF</div>
      </div>
      {done && <div onClick={() => setCerts(true)} style={bigBtn(true, { minHeight: 46, fontSize: 14 })}>{tx('★ Certificates for the winners')}</div>}
      {certs && <CertificateDialog T={T} onClose={() => setCerts(false)} />}
      <div style={{ display: 'flex', gap: 8 }}>
        <div onClick={onRestart} style={chip(false, { flex: 1, minHeight: 40, fontSize: 12.5, color: 'rgba(255,255,255,.65)' })}>{tx('Back to setup')}</div>
        <div onClick={onNew} style={chip(false, { flex: 1, minHeight: 40, fontSize: 12.5, color: '#e0806f' })}>{tx('New tournament')}</div>
      </div>
    </div>
  )
}

export default function Tournament({ T, onOpen, onRestart, onNew, onEditTeams, wide }) {
  const [tab, setTab] = useState('schedule')
  const ko = T.format === 'knockout'
  const grp = T.format === 'groups'
  const list = playable(T)
  const played = list.filter((m) => m.done).length
  const nx = nextMatch(T)
  const finished = isFinished(T)
  const tabs = [['schedule', txc('tournament', 'Schedule')], ['table', ko ? tx('Bracket') : grp ? tx('Groups') : tx('Table')], ['results', tx('Results')]]
  // wide: the schedule stays on the left, the tabs (table or bracket, results) are on the right
  const shown = wide ? tabs.filter(([id]) => id !== 'schedule') : tabs
  const cur = wide && tab === 'schedule' ? 'table' : tab
  return (
    <div style={{ display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: 12, alignItems: 'start', padding: wide ? '0 18px 24px' : '0 14px 24px' }}>
      <div style={{ ...card, display: 'flex', alignItems: 'center', gap: 10, gridColumn: '1 / -1' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{T.name}</div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,.55)', marginTop: 2 }}>
            {tx('{0} teams of {1}{2} · {3}', T.teams.length, T.size, T.pool.length % T.teams.length ? '+' : '', ko ? tx('knockout') : grp ? tx('{0} groups + final', T.groups) : tx('round robin'))}
          </div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,.55)', marginTop: 1 }}>
            {tx('{0} of {1} games played', played, list.length)}{!finished && remaining(T) > 0 ? <span style={{ color: ACCENT, fontWeight: 700 }}>{' '}{tx('· about {0} left', durationText(remaining(T)))}</span> : null}
          </div>
        </div>
        {nx && <div onClick={() => onOpen(nx.id)} style={bigBtn(true, { minHeight: 42, padding: '0 14px', fontSize: 14 })}>{tx('▶ Next game')}</div>}
        {finished && <div style={{ ...cap, color: ACCENT }}>{tx('Finished')}</div>}
        <div onClick={onEditTeams} aria-label={tx('Edit teams')} style={chip(false, { minHeight: 42, padding: '0 11px', fontSize: 13 })}>{tx('✎ Teams')}</div>
      </div>
      {wide && <div style={{ minWidth: 0, gridColumn: 1, gridRow: 2 }}><Schedule T={T} onOpen={onOpen} /></div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0, ...(wide ? { gridColumn: 2, gridRow: 2 } : null) }}>
      <div style={{ display: 'flex', gap: 6 }}>
        {shown.map(([id, label]) => <div key={id} onClick={() => setTab(id)} style={chip(cur === id, { flex: 1 })}>{label}</div>)}
      </div>
      {cur === 'schedule' && <Schedule T={T} onOpen={onOpen} />}
      {cur === 'table' && (ko ? <Bracket T={T} onOpen={onOpen} /> : grp ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {Array.from({ length: T.groups }, (_, g) => <Table key={g} T={T} g={g} title={tx('Group {0}', groupLetter(g))} />)}
          <div style={{ ...cap, color: ACCENT, padding: '6px 2px 0' }}>{tx('Knockout')}</div>
          <Bracket T={T} onOpen={onOpen} />
        </div>
      ) : <Table T={T} />)}
      {cur === 'results' && <Results T={T} onRestart={onRestart} onNew={onNew} />}
      </div>
    </div>
  )
}
