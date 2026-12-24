import { tx } from './i18n'
// Keyboard and screen-reader access for the app's tap targets.
//
// Almost every button in the app is a styled <div onClick> with cursor:
// pointer: fine for a finger, invisible to a keyboard (no Tab stop, Enter does
// nothing) and to VoiceOver / TalkBack (read as plain text, not as a button).
// Rewriting 250-odd of them as <button> would risk the look of every screen,
// so this fills the gap from the outside instead, without changing how
// anything looks:
//   - an element shown with cursor: pointer becomes a Tab stop and is
//     announced as a button (unless it already says what it is, e.g.
//     role="checkbox"); one that stops being clickable (cursor back to
//     default, a disabled button) is marked disabled and leaves the Tab order
//   - Enter or Space on such an element taps it
//   - a keyboard focus ring (index.css, :focus-visible only, so taps and
//     clicks never show it)
// New code should still use real roles and labels; this catches the rest.

const NATIVE = new Set(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA', 'LABEL', 'SUMMARY', 'OPTION'])
const ICON_LABELS = { '✕': tx('Close'), '×': tx('Close'), '‹': tx('Back'), '›': tx('Next') }
const AUTO = 'data-a11y'

function fix(el) {
  if (!(el instanceof HTMLElement) || NATIVE.has(el.tagName)) return
  const clickable = el.style.cursor === 'pointer'
  const auto = el.hasAttribute(AUTO)
  if (!clickable) {
    if (!auto) return
    if (el.style.cursor) {
      // was a button and is now switched off (e.g. "Create schedule" before the draw)
      el.setAttribute('aria-disabled', 'true'); el.tabIndex = -1
    } else {
      // no cursor at all: React reused the element for something that is no
      // button (e.g. a "+ Player" chip turned into the row with the name field)
      if (el.getAttribute(AUTO) === 'role') el.removeAttribute('role')
      el.removeAttribute(AUTO); el.removeAttribute('aria-disabled'); el.removeAttribute('tabindex')
    }
    return
  }
  if (auto) {
    if (el.getAttribute('aria-disabled') === 'true') { el.removeAttribute('aria-disabled'); el.tabIndex = 0 }
    return
  }
  el.setAttribute(AUTO, el.hasAttribute('role') ? '' : 'role')
  if (!el.hasAttribute('role')) el.setAttribute('role', 'button')
  if (!el.hasAttribute('tabindex')) el.tabIndex = 0
  if (!el.hasAttribute('aria-label')) {
    const label = ICON_LABELS[(el.textContent || '').trim()]
    if (label) el.setAttribute('aria-label', label)
  }
}

function scan(root) {
  if (!(root instanceof HTMLElement)) return
  fix(root)
  root.querySelectorAll('[style*="cursor"]').forEach(fix)
}

const ACTIVATE = new Set(['button', 'checkbox', 'tab', 'radio', 'switch', 'menuitem', 'option'])

export function installA11y() {
  if (typeof document === 'undefined' || !window.MutationObserver) return
  const obs = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'childList') r.addedNodes.forEach(scan)
      else fix(r.target)
    }
  })
  const start = () => {
    scan(document.body)
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] })
  }
  if (document.body) start()
  else document.addEventListener('DOMContentLoaded', start)

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    const el = e.target
    if (!(el instanceof HTMLElement) || NATIVE.has(el.tagName) || el.isContentEditable) return
    if (!ACTIVATE.has(el.getAttribute('role'))) return
    if (el.getAttribute('aria-disabled') === 'true') return
    e.preventDefault()
    el.click()
  })
}
