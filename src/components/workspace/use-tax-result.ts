"use client"

import { useEffect, useState } from "react"

import type { TaxInput, TaxYearId } from "@/lib/tax/input"
import type { ComputeResponse } from "@/lib/tax/suggestions"

export type ResultStatus = "idle" | "loading" | "error"

/** Asks the server for both regimes and the savings found, a moment after the input stops changing. */
export function useTaxResult(year: TaxYearId, input: TaxInput, hackerMode: boolean) {
  const [result, setResult] = useState<ComputeResponse | null>(null)
  const [status, setStatus] = useState<ResultStatus>("idle")
  const body = JSON.stringify({ year, input, hackerMode })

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
        setResult((await response.json()) as ComputeResponse)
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
