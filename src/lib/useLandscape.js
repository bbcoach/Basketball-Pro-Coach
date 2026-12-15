import { useEffect, useState } from 'react'

// A screen wide enough for two columns (a tablet, or a phone on its side)
export function useWide(min = 760) {
  const q = '(min-width: ' + min + 'px)'
  const [wide, setWide] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const onChange = () => setWide(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [q])
  return wide
}

// Shared orientation signal — used by the few screens (Tactics Board, Stat
// Tracker) that reflow into a landscape layout; the rest keep their column.
export function useLandscape() {
  const [landscape, setLandscape] = useState(() => window.matchMedia('(orientation: landscape)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(orientation: landscape)')
    const onChange = () => setLandscape(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return landscape
}
