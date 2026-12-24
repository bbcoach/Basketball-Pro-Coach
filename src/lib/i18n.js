// The app's language. Every text on screen goes through tx(): the English text
// is the key, and the German table (i18n-de.js) says what to show instead.
// Anything missing from the table simply stays English, so a new text never
// breaks the German app; it only waits for its translation.
//
// Texts with values in them use numbered places: tx('{0} of {1} games played', 3, 8).
// The translation may put the places in another order.
//
// The language is chosen once per device (the device's own language by default)
// and switching reloads the app, so every screen, list and default picks it up
// in one go.
import DE from './i18n-de'

const KEY = 'tb.lang.v1'
export const LANGS = [['en', 'English'], ['de', 'Deutsch']]

function initial() {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'de' || v === 'en') return v
  } catch { /* storage not available */ }
  return typeof navigator !== 'undefined' && /^de\b/i.test(navigator.language || '') ? 'de' : 'en'
}

export const lang = initial()
// for dates and numbers (toLocaleDateString etc.)
export const locale = lang === 'de' ? 'de-DE' : undefined
if (typeof document !== 'undefined') document.documentElement.lang = lang

export function setLang(l) {
  try { localStorage.setItem(KEY, l) } catch { /* storage not available */ }
  location.reload()
}

// {0|game|games}: the word for one or for many, by the number in place 0
export function tx(text, ...args) {
  let out = lang === 'de' && DE[text] != null ? DE[text] : text
  if (args.length) {
    out = out.replace(/\{(\d+)\|([^|}]*)\|([^}]*)\}/g, (m, i, one, many) => (Number(args[i]) === 1 ? one : many))
    out = out.replace(/\{(\d+)\}/g, (m, i) => (args[i] == null ? '' : String(args[i])))
  }
  return out
}

// The same English word can need a different German one: txc('tournament',
// 'Schedule') looks up "tournament|Schedule" first, then "Schedule".
export function txc(context, text, ...args) {
  return lang === 'de' && DE[context + '|' + text] != null ? tx(DE[context + '|' + text], ...args) : tx(text, ...args)
}

// 1st, 2nd, 3rd … / 1., 2., 3. …
export const ordinal = (n) => (lang === 'de' ? n + '.' : n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'))
