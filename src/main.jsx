import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/barlow/400.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow/700.css'
import '@fontsource/barlow-condensed/600.css'
import '@fontsource/barlow-condensed/700.css'
import '@fontsource/barlow-condensed/700-italic.css'
import '@fontsource/barlow-condensed/800-italic.css'
import './index.css'
import App from './App.jsx'
import CrashScreen from './components/CrashScreen'
import { asksBeforePersisting, requestPersistence } from './lib/storage'
import { installA11y } from './lib/a11y'
import { registerSW } from 'virtual:pwa-register'
// Side-effect import: attaches the `beforeinstallprompt` listener as early
// as possible, before React even mounts, so the event isn't missed.
import './lib/installPrompt'
import { markUpdateReady, setUpdateApplier } from './lib/appUpdate'

// iOS keeps a standalone (Home Screen) PWA's process suspended instead of
// reloading it when it's reopened, so the browser's normal "a fresh page
// load checks for a new service worker" update path doesn't reliably fire —
// a device can stay on a stale build indefinitely. Force a real update
// check (registration.update()) whenever the app returns to the
// foreground.
//
// A newer build is downloaded in the background and then waits for the
// coach: onNeedRefresh raises the "New version ready" bar (UpdateBanner), and
// its Update button hands the waiting worker control and reloads the page.
// (Closing the app completely and opening it again also picks it up.)
let swRegistration
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh: markUpdateReady,
  onRegisteredSW(_swUrl, registration) {
    swRegistration = registration
  },
})
setUpdateApplier(updateSW)
const checkForUpdate = () => swRegistration && swRegistration.update().catch(() => {})
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkForUpdate()
})
window.addEventListener('focus', checkForUpdate)
// …and while the app simply stays open (a tablet on the bench all evening)
setInterval(checkForUpdate, 20 * 60 * 1000)

// iOS misreports 100dvh in a standalone (Home Screen) PWA — it can settle on
// a value noticeably shorter than the real visible viewport. Measure the
// actual height with JS and expose it as a CSS var so layout can use that
// instead, with 100dvh only as a fallback before this runs.

// env() values are only readable through a real element's computed style.
let insetProbe
function safeAreaTop() {
  if (!insetProbe) {
    insetProbe = document.createElement('div')
    insetProbe.style.cssText =
      'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding-top:env(safe-area-inset-top)'
    document.body.appendChild(insetProbe)
  }
  return parseInt(getComputedStyle(insetProbe).paddingTop, 10) || 0
}

// In an iOS Home Screen PWA with viewport-fit=cover the page paints from the
// very top of the screen, but innerHeight and visualViewport.height both
// intermittently report a height short by exactly the status-bar strip
// (measured on device: 793 instead of 852, with a 59px top inset), leaving a
// black gap along the bottom. Which of the two states you get is a coin flip
// — a rotation flips it either way — and while it's wrong, *every* one of
// those properties is wrong, so no amount of re-measuring or picking the
// largest of them recovers the real height.
//
// The layout viewport is the stable one: documentElement.clientHeight reads
// 793 in both states, i.e. it consistently excludes the status-bar strip. So
// clientHeight plus the top inset is the full paintable height, in either
// state. This correction — and the whole measure-with-JS approach below —
// is confined to iOS standalone (navigator.standalone is iOS-only).
// Elsewhere, in an ordinary Safari tab, native `100dvh` already tracks
// Safari's address bar/toolbar show-hide animation correctly and stays
// compositor-synced throughout it. Running this JS on every resize (the
// ResizeObserver in particular fires continuously as the toolbar
// animates, since it watches documentElement's size) fights that native
// behavior instead of complementing it — main-thread layout writes racing
// a live compositor animation is a good way to produce exactly the kind
// of transient overlap/mispaint glitch this was seen causing in a plain
// browser tab. So: only touch --app-height at all when standalone.
function measureAppHeight() {
  const visual = (window.visualViewport && window.visualViewport.height) || 0
  const layout = document.documentElement.clientHeight || 0
  const reported = Math.max(visual, layout, window.innerHeight || 0)
  return Math.max(reported, layout + safeAreaTop())
}
function setAppHeight() {
  const h = measureAppHeight()
  if (!h) return
  const next = h + 'px'
  // Writing unconditionally would re-trigger the ResizeObserver below.
  if (document.documentElement.style.getPropertyValue('--app-height') === next) return
  document.documentElement.style.setProperty('--app-height', next)
}
if (window.navigator.standalone === true) {
  setAppHeight()
  // Re-measure shortly after launch, in case the viewport is still settling.
  requestAnimationFrame(() => requestAnimationFrame(setAppHeight))
  setTimeout(setAppHeight, 300)
  window.addEventListener('resize', setAppHeight)
  window.addEventListener('orientationchange', setAppHeight)
  if (window.visualViewport) window.visualViewport.addEventListener('resize', setAppHeight)
  // A ResizeObserver catches viewport changes that never fire a window
  // resize event.
  if (window.ResizeObserver) new ResizeObserver(setAppHeight).observe(document.documentElement)
}

// Pinch-zoom. index.html keeps maximum-scale=1 for iOS only: there it stops
// Safari zooming into every input field on focus, and iOS lets people pinch
// to zoom anyway. Android respects the setting and would lock zooming out
// completely, so everywhere else it is dropped.
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
if (!isIOS) {
  const vp = document.querySelector('meta[name="viewport"]')
  if (vp) vp.setAttribute('content', vp.getAttribute('content').replace(/,\s*maximum-scale=1(\.0)?/, ''))
}

// Ask the browser to keep this site's data when space runs low (see
// lib/storage.js). Chrome, Edge and Safari decide silently; Firefox would
// interrupt with a prompt, so there it waits for the button in Backup.
if (!asksBeforePersisting()) requestPersistence()

// keyboard and screen-reader access for the app's tap targets (lib/a11y.js)
installA11y()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <CrashScreen>
      <App />
    </CrashScreen>
  </StrictMode>,
)
