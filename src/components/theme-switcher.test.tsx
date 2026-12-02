// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { THEME_STORAGE_KEY } from "@/lib/theme"

import { ThemeSwitcher } from "./theme-switcher"

afterEach(() => {
  cleanup()
  localStorage.clear()
  document.documentElement.className = ""
})

describe("ThemeSwitcher", () => {
  it("offers light, dark and system, with system selected by default", () => {
    render(<ThemeSwitcher />)

    const group = screen.getByRole("radiogroup", { name: "Colour theme" })
    expect(group).toBeDefined()
    expect(screen.getAllByRole("radio")).toHaveLength(3)
    expect(screen.getByRole("radio", { name: "Use system theme" }).getAttribute("aria-checked")).toBe("true")
  })

  it("switches to dark and remembers the choice", () => {
    render(<ThemeSwitcher />)

    fireEvent.click(screen.getByRole("radio", { name: "Dark theme" }))

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark")
    expect(document.documentElement.classList.contains("dark")).toBe(true)
    expect(screen.getByRole("radio", { name: "Dark theme" }).getAttribute("aria-checked")).toBe("true")
  })
})
