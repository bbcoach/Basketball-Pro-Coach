import { useEffect } from 'react'

// Keeps the device from dimming and locking itself on the screens meant to
// be *watched* rather than tapped — live stat tracking, a running drill
// timer, a play propped up in full screen during a timeout. All three go
// minutes at a time without a touch, which is exactly when a tablet decides
// nobody is there and locks itself mid-game.
//
// Deliberately not app-wide: holding a wake lock while someone is browsing
// their play library at home is just battery drain with nothing to show for
// it. Callers pass `active` so the lock exists only for as long as the
// situation actually calls for it.
// A 2-second black 16×16 video without sound. On an iPhone or iPad a playing
// video keeps the screen on, which is the fallback where the Wake Lock API is
// missing (iOS before 16.4) or does nothing (a Home Screen app before iOS 18.4,
// where the request succeeds but the screen still sleeps).
const BLANK_MP4 = 'data:video/mp4;base64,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'
const IOS = typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

function startVideo() {
  const v = document.createElement('video')
  v.setAttribute('playsinline', '')
  v.setAttribute('muted', '')
  v.muted = true
  v.loop = true
  v.src = BLANK_MP4
  v.setAttribute('aria-hidden', 'true')
  v.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:.01;pointer-events:none;z-index:-1'
  // some iOS versions stop a looping video after a while; jump back before the end
  v.addEventListener('timeupdate', () => { if (v.currentTime > 1.5) v.currentTime = 0.1 })
  document.body.appendChild(v)
  const play = () => { const p = v.play(); if (p && p.catch) p.catch(() => {}) }
  play()
  return { video: v, play, stop: () => { v.pause(); v.removeAttribute('src'); v.load(); v.remove() } }
}

export function useWakeLock(active) {
  useEffect(() => {
    if (!active) return undefined
    const api = 'wakeLock' in navigator
    // the video: always on iOS (see above), elsewhere only without the API
    let video = IOS || !api ? startVideo() : null

    let sentinel = null
    let cancelled = false
    let pending = false

    const acquire = async () => {
      // The browser rejects the request outright while the page is hidden,
      // which is a normal thing to hit on the way back from a locked
      // screen, not a failure worth reporting anywhere.
      if (!api || pending || document.visibilityState !== 'visible') return
      pending = true
      try {
        const lock = await navigator.wakeLock.request('screen')
        if (cancelled) { lock.release().catch(() => {}); return }
        sentinel = lock
        // The browser hands the lock back on its own whenever the document
        // stops being visible; nothing tells us except this event, and
        // without clearing the reference here the re-acquire below would
        // see a stale sentinel and decide there was nothing to do.
        lock.addEventListener('release', () => { if (sentinel === lock) sentinel = null })
      } catch {
        // Denied, unsupported in this context, or the page lost visibility
        // mid-request: the video takes over.
        if (!video && !cancelled) video = startVideo()
      } finally {
        pending = false
      }
    }

    // Coming back to the app (tab switch, unlocking the device by hand)
    // needs the lock asked for again — a released one never revives itself,
    // so without this the screen quietly starts sleeping again from the
    // first interruption onward.
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return
      if (!sentinel) acquire()
      if (video) video.play()
    }
    // A tap counts as the user's go-ahead: where the browser wanted one (or
    // Low Power Mode held the video back), the next tap on the score starts it.
    const onTap = () => {
      if (api && !sentinel) acquire()
      if (video && video.video.paused) video.play()
    }

    acquire()
    document.addEventListener('visibilitychange', onVisibilityChange)
    document.addEventListener('pointerdown', onTap, true)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibilityChange)
      document.removeEventListener('pointerdown', onTap, true)
      if (sentinel) { sentinel.release().catch(() => {}); sentinel = null }
      if (video) { video.stop(); video = null }
    }
  }, [active])
}
