"use client"

import { useEffect, useState } from "react"

import type { TaxInput, TaxYearId } from "@/lib/tax/input"
import type { ComputeResult } from "@/lib/tax/result"

export type ResultStatus = "idle" | "loading" | "error"

/** Asks the server to calculate both regimes, a moment after the input stops changing. */
export function useTaxResult(year: TaxYearId, input: TaxInput) {
  const [result, setResult] = useState<ComputeResult | null>(null)
  const [status, setStatus] = useState<ResultStatus>("idle")
  const body = JSON.stringify({ year, input })

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setStatus("loading")
      try {
        const response = await fetch("/api/compute", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body,
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        setResult((await response.json()) as ComputeResult)
        setStatus("idle")
      } catch {
        if (!controller.signal.aborted) setStatus("error")
      }
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [body])

  return { result, status }
}
