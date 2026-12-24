import { useState } from 'react'
import ScrollX from '../ScrollX'
import { useApp } from '../../state/store'
import { ACCENT } from '../../state/config'
import ScreenHeader from '../ScreenHeader'
import Tabs from '../Tabs'
import PlayPreview from './PlayPreview'
import { plural } from '../../lib/dates'
import { raised, keycap, field } from '../../theme'
import { BackHandler } from '../../lib/backNav'
import { tx } from '../../lib/i18n'

function planMeta(app, p) {
  const list = app.planDrills(p)
  const total = list.reduce((a, d) => a + (parseInt(d.min, 10) || 0), 0)
  return tx('{0} {0|drill|drills} · {1} min', list.length, total)
}

function PlansList() {
  const app = useApp()
  const { state, newPlan, openPlan, runPlanCmd, removePlan, askConfirm } = app
  const { plans } = state
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '0 18px' }}>
      <div onClick={newPlan} style={{ padding: 12, borderRadius: 12, ...keycap(), color: '#101012', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', textAlign: 'center', marginBottom: 10 }}>{tx('＋ New session plan')}</div>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {plans.map((p) => (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', borderRadius: 12, ...raised(.05, .08) }}>
            <div onClick={() => openPlan(p.id)} style={{ flex: 1, minWidth: 0, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,.45)' }}>{planMeta(app, p)}</div>
            </div>
            <div onClick={() => runPlanCmd(p.id)} style={{ padding: '7px 11px', borderRadius: 12, background: 'rgba(255,255,255,.10)', color: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', flex: 'none' }}>▶</div>
            <div onClick={() => askConfirm({ title: tx('Delete plan'), message: tx('Delete "{0}"? This can\'t be undone.', p.name), onConfirm: () => removePlan(p.id) })} style={{ padding: '7px 10px', borderRadius: 8, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.5)', fontSize: 12, cursor: 'pointer', flex: 'none' }}>✕</div>
          </div>
        ))}
        {!plans.length && <div style={{ padding: '12px 2px', fontSize: 12, color: 'rgba(255,255,255,.4)', lineHeight: 1.5 }}>{tx('No plans yet — create one and fill it with your own drills.')}</div>}
      </div>
    </div>
  )
}

function PlanOpen() {
  const app = useApp()
  const { state, setPlanName, runPlanCmd, backToPlans, movePlanItem, removePlanItem, addDrillToPlan } = app
  const { plans, openPlan: openId, drills } = state
  const plan = plans.find((x) => x.id === openId)
  if (!plan) return null
  const items = plan.items || []
  const list = app.planDrills(plan)
  const total = list.reduce((a, d) => a + (parseInt(d.min, 10) || 0), 0)

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '0 18px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, paddingBottom: 10 }}>
        <input
          type="text" value={plan.name} onChange={(e) => setPlanName(e.target.value)} placeholder={tx('Session name')}
          style={{ flex: 1, minWidth: 0, ...field() }}
        />
        <div onClick={() => runPlanCmd(plan.id)} style={{ padding: '9px 12px', borderRadius: 12, ...keycap(), color: '#101012', fontSize: 12, fontWeight: 700, cursor: 'pointer', flex: 'none' }}>{tx('Start')}</div>
        <BackHandler onBack={backToPlans} />
        <div onClick={backToPlans} style={{ padding: '9px 12px', borderRadius: 12, background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', flex: 'none' }}>{tx('‹ Back')}</div>
      </div>
      <div style={{ fontSize: 11, color: 'rgba(255,255,255,.45)', paddingBottom: 8 }}>{tx('{0} {0|drill|drills} · {1} min total', list.length, total)}</div>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map((id, i) => {
          const d = drills.find((x) => x.id === id) || { name: tx('Removed drill'), min: 0 }
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 11px', borderRadius: 12, ...raised(.05, .08) }}>
              <div style={{ width: 22, flex: 'none', fontWeight: 700, color: 'rgba(255,255,255,.45)', fontSize: 14 }}>{i + 1}</div>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.name}{d.playId ? ' 🔗' : ''}</div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,.45)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.min || 0} min{d.desc ? ' · ' + d.desc : ''}</div>
              </div>
              <div onClick={() => movePlanItem(plan.id, i, i - 1)} style={{ padding: '6px 8px', borderRadius: 8, background: 'rgba(255,255,255,.06)', color: 'rgba(255,255,255,.6)', fontSize: 11, cursor: 'pointer', flex: 'none' }}>↑</div>
              <div onClick={() => movePlanItem(plan.id, i, i + 1)} style={{ padding: '6px 8px', borderRadius: 8, background: 'rgba(255,255,255,.06)', color: 'rgba(255,255,255,.6)', fontSize: 11, cursor: 'pointer', flex: 'none' }}>↓</div>
              <div onClick={() => removePlanItem(plan.id, i)} style={{ padding: '6px 8px', borderRadius: 8, background: 'rgba(255,255,255,.06)', color: 'rgba(255,255,255,.5)', fontSize: 11, cursor: 'pointer', flex: 'none' }}>✕</div>
            </div>
          )
        })}
        {!items.length && <div style={{ padding: '10px 2px', fontSize: 12, color: 'rgba(255,255,255,.4)', lineHeight: 1.5 }}>{tx('Empty — pick drills below to build the session.')}</div>}
      </div>
      <div style={{ flex: 'none', paddingTop: 10 }}>
        <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.7px', textTransform: 'uppercase', color: 'rgba(255,255,255,.4)', paddingBottom: 6 }}>{tx('Tap a drill to add it to this session')}</div>
        <ScrollX style={{ display: 'flex', gap: 5, overflowX: 'auto', paddingBottom: 2 }}>
          {drills.map((d) => (
            <div key={d.id} onClick={() => addDrillToPlan(plan.id, d.id)} style={{ flex: 'none', padding: '8px 11px', borderRadius: 12, ...raised(.06, .1), color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>＋ {d.name} · {d.min || 0}′</div>
          ))}
          {!drills.length && <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.4)' }}>{tx('Add drills under the “Drills” tab first.')}</div>}
        </ScrollX>
      </div>
    </div>
  )
}

function DrillPlayPicker() {
  const { state, set } = useApp()
  const { plays, dPlayId } = state
  const linked = plays.find((p) => p.id === dPlayId)

  if (linked) {
    return (
      <div style={{ display: 'flex', gap: 8, paddingBottom: 8, padding: '8px', borderRadius: 12, ...raised(.05, .1) }}>
        <div style={{ width: 44, height: 82, flex: 'none', borderRadius: 8, overflow: 'hidden', background: '#8a5e34' }}>
          <PlayPreview play={linked} />
        </div>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 2 }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.7px', textTransform: 'uppercase', color: ACCENT }}>{tx('Linked play')}</div>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{linked.name}</div>
        </div>
        <div onClick={() => set({ dPlayId: null })} style={{ alignSelf: 'center', padding: '6px 9px', borderRadius: 8, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.55)', fontSize: 12, cursor: 'pointer', flex: 'none' }}>✕</div>
      </div>
    )
  }
  return (
    <div style={{ paddingBottom: 8 }}>
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.7px', textTransform: 'uppercase', color: 'rgba(255,255,255,.4)', paddingBottom: 6 }}>{tx('Link a play from the Tactics Board (optional)')}</div>
      {plays.length ? (
        <ScrollX style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
          {plays.map((p) => (
            <div key={p.id} onClick={() => set({ dPlayId: p.id })} style={{ flex: 'none', padding: '7px 11px', borderRadius: 12, ...raised(.06, .1), color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>{p.name}</div>
          ))}
        </ScrollX>
      ) : (
        <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.4)' }}>{tx('No saved plays yet — save one from the Tactics Board first.')}</div>
      )}
    </div>
  )
}

function DrillsTab() {
  const app = useApp()
  const { state, set, addDrill, editDrill, cancelDrill, removeDrill, toggleDrillFavorite, addExampleDrills, askConfirm, shareDrill, openImport } = app
  const { drills, plays, dName, dMin, dDesc, dCategory, dEdit } = state
  const [filterCat, setFilterCat] = useState(null)
  const [favOnly, setFavOnly] = useState(false)
  const categories = Array.from(new Set(drills.map((d) => d.category).filter(Boolean))).sort()
  const visibleDrills = drills.filter((d) => (!filterCat || d.category === filterCat) && (!favOnly || d.fav))

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '0 18px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingBottom: 10 }}>
        <div style={{ flex: 1, minWidth: 0, fontSize: 11, color: 'rgba(255,255,255,.45)' }}>{tx('{0} {0|drill|drills} in your library', drills.length)}</div>
        <div onClick={openImport} style={{ padding: '7px 11px', borderRadius: 12, background: 'rgba(255,255,255,.10)', color: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', flex: 'none' }}>{tx('Import')}</div>
      </div>
      <div style={{ display: 'flex', gap: 6, paddingBottom: 8 }}>
        <input type="text" value={dName} onChange={(e) => set({ dName: e.target.value })} placeholder={tx('Drill name')} style={{ flex: 1, minWidth: 0, ...field() }} />
        <input type="text" value={dMin} onChange={(e) => set({ dMin: e.target.value })} placeholder="min" style={{ width: 58, flex: 'none', ...field(), textAlign: 'center' }} />
      </div>
      <input
        type="text" value={dCategory} onChange={(e) => set({ dCategory: e.target.value })} placeholder={tx('Category (optional)')}
        style={{ ...field(), marginBottom: categories.length ? 6 : 8 }}
      />
      {!!categories.length && (
        <ScrollX style={{ display: 'flex', gap: 5, overflowX: 'auto', paddingBottom: 8 }}>
          {categories.map((c) => (
            <div
              key={c} onClick={() => set({ dCategory: c })}
              style={{ flex: 'none', padding: '6px 10px', borderRadius: 8, background: dCategory === c ? 'rgba(255,255,255,.11)' : 'rgba(255,255,255,.06)', color: dCategory === c ? '#fff' : 'rgba(255,255,255,.6)', border: '1px solid ' + (dCategory === c ? ACCENT : 'transparent'), fontSize: 11.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
            >
              {c}
            </div>
          ))}
        </ScrollX>
      )}
      <textarea
        value={dDesc} onChange={(e) => set({ dDesc: e.target.value })} placeholder={tx('Description — how it runs, what to watch for (optional)')} rows={3}
        style={{ width: '100%', ...field(), marginBottom: 8, resize: 'vertical', fontFamily: 'inherit' }}
      />
      <DrillPlayPicker />
      <div style={{ display: 'flex', gap: 6, paddingBottom: 12 }}>
        <div onClick={addDrill} style={{ flex: 1, textAlign: 'center', padding: 10, borderRadius: 12, ...keycap(), color: '#101012', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{dEdit ? tx('Save drill') : tx('Add drill')}</div>
        {dEdit && <div onClick={cancelDrill} style={{ display: 'flex', alignItems: 'center', padding: '10px 12px', borderRadius: 12, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.7)', fontSize: 13, fontWeight: 600, cursor: 'pointer', flex: 'none' }}>✕</div>}
      </div>
      {(!!categories.length || drills.some((d) => d.fav)) && (
        <ScrollX style={{ display: 'flex', gap: 5, overflowX: 'auto', paddingBottom: 8 }}>
          <div
            onClick={() => setFilterCat(null)}
            style={{ flex: 'none', padding: '6px 10px', borderRadius: 8, background: filterCat === null ? 'rgba(255,255,255,.11)' : 'rgba(255,255,255,.06)', color: filterCat === null ? '#fff' : 'rgba(255,255,255,.6)', border: '1px solid ' + (filterCat === null ? ACCENT : 'transparent'), fontSize: 11.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
          >{tx('All')}</div>
          {categories.map((c) => (
            <div
              key={c} onClick={() => setFilterCat(filterCat === c ? null : c)}
              style={{ flex: 'none', padding: '6px 10px', borderRadius: 8, background: filterCat === c ? 'rgba(255,255,255,.11)' : 'rgba(255,255,255,.06)', color: filterCat === c ? '#fff' : 'rgba(255,255,255,.6)', border: '1px solid ' + (filterCat === c ? ACCENT : 'transparent'), fontSize: 11.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
            >
              {c}
            </div>
          ))}
          <div
            onClick={() => setFavOnly((v) => !v)}
            style={{ flex: 'none', padding: '6px 10px', borderRadius: 8, background: favOnly ? 'rgba(255,255,255,.11)' : 'rgba(255,255,255,.06)', color: favOnly ? '#fff' : 'rgba(255,255,255,.6)', border: '1px solid ' + (favOnly ? ACCENT : 'transparent'), fontSize: 11.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
          >{tx('★ Favorites')}</div>
        </ScrollX>
      )}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {visibleDrills.map((d) => {
          const linkedPlay = d.playId && plays.find((p) => p.id === d.playId)
          return (
            <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 11px', borderRadius: 12, background: dEdit === d.id ? 'rgba(255,255,255,.11)' : 'rgba(255,255,255,.05)', border: '1px solid ' + (dEdit === d.id ? ACCENT : 'rgba(255,255,255,.08)') }}>
              {linkedPlay && (
                <div style={{ width: 22, height: 41, flex: 'none', borderRadius: 8, overflow: 'hidden', background: '#8a5e34' }}>
                  <PlayPreview play={linkedPlay} />
                </div>
              )}
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.name}</div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,.45)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.min || 0} min{d.category ? ' · ' + d.category : ''}{d.desc ? ' · ' + d.desc : ''}</div>
              </div>
              <div onClick={() => toggleDrillFavorite(d)} style={{ padding: '6px 9px', borderRadius: 8, background: 'rgba(255,255,255,.07)', color: d.fav ? ACCENT : 'rgba(255,255,255,.4)', fontSize: 13, cursor: 'pointer', flex: 'none' }}>{d.fav ? '★' : '☆'}</div>
              <div onClick={() => shareDrill(d)} style={{ padding: '6px 9px', borderRadius: 8, background: 'rgba(232,177,60,.14)', color: ACCENT, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', flex: 'none' }}>{tx('Share')}</div>
              <div onClick={() => editDrill(d)} style={{ padding: '6px 9px', borderRadius: 8, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.55)', fontSize: 12, cursor: 'pointer', flex: 'none' }}>✎</div>
              <div onClick={() => askConfirm({ title: tx('Delete drill'), message: tx('Delete "{0}"? It will be removed from any plans that use it.', d.name), onConfirm: () => removeDrill(d) })} style={{ padding: '6px 9px', borderRadius: 8, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.55)', fontSize: 12, cursor: 'pointer', flex: 'none' }}>✕</div>
            </div>
          )
        })}
        {!drills.length && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '10px 2px' }}>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,.4)', lineHeight: 1.5 }}>{tx('Your drills, your words — nothing is preset. Add what you actually run in the gym.')}</div>
            <div onClick={addExampleDrills} style={{ padding: 10, borderRadius: 12, background: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.75)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', textAlign: 'center' }}>{tx('Insert 4 editable examples')}</div>
          </div>
        )}
        {!!drills.length && !visibleDrills.length && (
          <div style={{ padding: '10px 2px', fontSize: 12, color: 'rgba(255,255,255,.4)', lineHeight: 1.5 }}>{tx('No drills match this filter.')}</div>
        )}
      </div>
    </div>
  )
}

export default function Practice() {
  const { state, set, closePractice } = useApp()
  const { practiceTab, openPlan: openId, drills, plans } = state
  const line = plural(drills.length, 'drill') + ' · ' + plural(plans.length, 'session plan')

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 97, background: '#0b0b0d', display: 'flex', flexDirection: 'column', padding: 'var(--safe-top) 0 calc(var(--safe-bottom) + 12px)' }}>
      <ScreenHeader title={tx('Practice')} line={line} onClose={closePractice} />
      <Tabs tabs={[['plans', tx('Session plans')], ['drills', tx('Drills')]]} active={practiceTab} onChange={(k) => set({ practiceTab: k, openPlan: null })} />
      {practiceTab === 'plans' && (openId ? <PlanOpen /> : <PlansList />)}
      {practiceTab === 'drills' && <DrillsTab />}
    </div>
  )
}
