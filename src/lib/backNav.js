import { useEffect, useRef } from 'react'

// The system back gesture (Android, a browser's back button) used to leave
// the app, because the whole app is one page and never told the browser it
// had moved anywhere. Now every place with a way back (a screen's header, a
// detail view inside a screen, an open dialog) registers that way back here
// while it is shown. The most recent one is on top, and back runs it — the
// same thing as tapping that place's own Back, Close or Cancel.
//
// While anything is registered, one extra history entry is kept, for the
// gesture to consume. When the last one goes (the coach is home again), that
// entry is taken back, so the next back gesture leaves the app as usual.

const stack = [] // { ref }: ref.current is the way back
let pushed = false // whether our history entry is there
let skipPop = false // a popstate we caused ourselves (removing our entry)
let tidyTimer = null

function ensureEntry() {
  if (pushed) return
  try { history.pushState({ bpcBack: true }, '') } catch { return }
  pushed = true
}

// Waits a moment before removing the entry: going from one screen to the next
// unregisters the old header and registers the new one in the same update.
function tidy() {
  clearTimeout(tidyTimer)
  tidyTimer = setTimeout(() => {
    if (stack.length || !pushed) return
    pushed = false
    skipPop = true
    history.back()
  }, 60)
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (skipPop) { skipPop = false; return }
    pushed = false // the gesture used up our entry
    const top = stack[stack.length - 1]
    if (top) {
      if (top.ref.current) top.ref.current()
      // still somewhere with a way back: be ready for the next gesture
      setTimeout(() => { if (stack.length) ensureEntry() }, 0)
    }
  })
}

function register(entry) {
  stack.push(entry)
  ensureEntry()
  return () => {
    const i = stack.lastIndexOf(entry)
    if (i >= 0) stack.splice(i, 1)
    if (!stack.length) tidy()
  }
}

// `onBack` may change from render to render; the latest one runs.
export function useBackHandler(onBack, active = true) {
  const ref = useRef(onBack)
  useEffect(() => { ref.current = onBack })
  useEffect(() => {
    if (!active) return undefined
    return register({ ref })
  }, [active])
}

// For places that return early before their hooks (dialogs that render
// nothing while closed): rendered inside the open dialog.
export function BackHandler({ onBack }) {
  useBackHandler(onBack)
  return null
}
