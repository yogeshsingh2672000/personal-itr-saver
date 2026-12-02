// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"

import { THEME_STORAGE_KEY, themeInitScript } from "./theme"

function mockSystemDark(dark: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: dark && query === "(prefers-color-scheme: dark)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
}

function runInitScript() {
  new Function(themeInitScript)()
}

const root = () => document.documentElement

afterEach(() => {
  localStorage.clear()
  root().className = ""
  root().style.colorScheme = ""
  vi.unstubAllGlobals()
})

describe("themeInitScript", () => {
  it("follows the system when nothing is saved", () => {
    mockSystemDark(true)
    runInitScript()
    expect(root().classList.contains("dark")).toBe(true)
    expect(root().style.colorScheme).toBe("dark")
  })

  it("uses a saved light theme even when the system is dark", () => {
    mockSystemDark(true)
    localStorage.setItem(THEME_STORAGE_KEY, "light")
    runInitScript()
    expect(root().classList.contains("dark")).toBe(false)
  })

  it("uses a saved dark theme even when the system is light", () => {
    mockSystemDark(false)
    localStorage.setItem(THEME_STORAGE_KEY, "dark")
    runInitScript()
    expect(root().classList.contains("dark")).toBe(true)
  })

  it("falls back to light when matchMedia is missing", () => {
    runInitScript()
    expect(root().classList.contains("dark")).toBe(false)
  })
})
