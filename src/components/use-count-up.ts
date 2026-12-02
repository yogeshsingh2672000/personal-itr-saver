"use client"

import { useEffect, useRef, useState } from "react"

/** Animates a number towards `target`. Instant when the user prefers reduced motion. */
export function useCountUp(target: number, durationMs = 250): number {
  const [value, setValue] = useState(target)
  const fromRef = useRef(target)

  useEffect(() => {
    const from = fromRef.current
    if (from === target) return
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
    const duration = reduce ? 0 : durationMs
    const start = performance.now()
    let frame = 0

    const tick = (now: number) => {
      const t = duration === 0 ? 1 : Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - t) ** 3
      const next = Math.round(from + (target - from) * eased)
      fromRef.current = next
      setValue(next)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, durationMs])

  return value
}
