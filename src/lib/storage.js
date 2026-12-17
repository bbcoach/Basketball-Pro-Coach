// Every write of the coach's data to this device goes through here, so a
// failed one is never silent. The browser gives a site a few MB of
// localStorage; once that is full, setItem throws, and swallowing that (as
// the app used to) meant the screen showed a change that was gone after the
// next reload. Now the failure is reported to whoever listens — the app shows
// a warning with a way to save a backup — and the caller gets false back.

const listeners = new Set()
let lastFailure = null

export function saveItem(key, value) {
  try {
    localStorage.setItem(key, value)
    return true
  } catch (err) {
    lastFailure = { key, err, at: Date.now() }
    listeners.forEach((fn) => fn(lastFailure))
    return false
  }
}

export const saveJsonItem = (key, val) => saveItem(key, JSON.stringify(val))

// A listener added after a failure (the app mounts after the first loads and
// saves) still hears about it.
export function onSaveFailure(fn) {
  listeners.add(fn)
  if (lastFailure) fn(lastFailure)
  return () => listeners.delete(fn)
}

// Roughly how much of the browser's localStorage the app uses: it counts
// UTF-16 code units, two bytes each, which is how browsers measure the limit.
export function storageUsage() {
  let bytes = 0
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      bytes += (k.length + (localStorage.getItem(k) || '').length) * 2
    }
  } catch { /* storage not readable */ }
  return bytes
}
// most browsers allow about 5 MB per site
export const STORAGE_LIMIT = 5 * 1024 * 1024

// Asks the browser not to delete this site's data when space runs low (and,
// in Safari, after a week without a visit). Chrome, Edge and Safari answer
// without asking the coach; Firefox shows a prompt, so it is only asked there
// when the coach taps the button for it.
export async function persistenceState() {
  try {
    if (!navigator.storage || !navigator.storage.persisted) return 'unsupported'
    return (await navigator.storage.persisted()) ? 'persisted' : 'not'
  } catch {
    return 'unsupported'
  }
}
export async function requestPersistence() {
  try {
    if (!navigator.storage || !navigator.storage.persist) return false
    return await navigator.storage.persist()
  } catch {
    return false
  }
}
export const asksBeforePersisting = () => /Firefox\//.test(navigator.userAgent)
