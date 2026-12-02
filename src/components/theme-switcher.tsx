"use client"

import { useEffect, useLayoutEffect, useSyncExternalStore } from "react"
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  applyTheme,
  DEFAULT_THEME,
  isTheme,
  THEME_STORAGE_KEY,
  watchSystemTheme,
  type Theme,
} from "@/lib/theme"

const OPTIONS: { id: Theme; label: string; Icon: LucideIcon }[] = [
  { id: "light", label: "Light theme", Icon: Sun },
  { id: "dark", label: "Dark theme", Icon: Moon },
  { id: "system", label: "Use system theme", Icon: Monitor },
]

// A tiny store over localStorage, so every switcher (and other tabs) stay in sync.
const listeners = new Set<() => void>()
let current: Theme | null = null

function readStoredTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    return isTheme(stored) ? stored : DEFAULT_THEME
  } catch {
    return DEFAULT_THEME
  }
}

function getSnapshot(): Theme {
  current ??= readStoredTheme()
  return current
}

function getServerSnapshot(): Theme | null {
  return null
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange)
  const onStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY) return
    current = readStoredTheme()
    applyTheme(current)
    onChange()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener("storage", onStorage)
  }
}

function setTheme(theme: Theme): void {
  current = theme
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Storage blocked: the theme still applies for this visit.
  }
  applyTheme(theme)
  listeners.forEach((listener) => listener())
}

export function ThemeSwitcher() {
  // null during server render and hydration, so the markup matches; real value right after.
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  // In development React's remount resets <html> attributes set by the inline script.
  // Re-apply before paint. In production this changes nothing.
  useLayoutEffect(() => {
    applyTheme(getSnapshot())
  }, [])

  useEffect(() => {
    if (theme !== "system") return
    return watchSystemTheme(() => applyTheme("system"))
  }, [theme])

  return (
    <ToggleGroup
      aria-label="Colour theme"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={theme ? [theme] : []}
      onSelectionChange={(keys) => {
        const [next] = keys
        if (isTheme(next)) setTheme(next)
      }}
      variant="outline"
      size="sm"
      spacing={0}
    >
      {OPTIONS.map(({ id, label, Icon }) => (
        <ToggleGroupItem key={id} id={id} aria-label={label}>
          <Icon aria-hidden="true" />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
