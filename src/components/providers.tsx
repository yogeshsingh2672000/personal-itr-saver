"use client"

import type { ReactNode } from "react"
import { I18nProvider } from "react-aria-components"

import { VaultProvider } from "@/components/vault/vault-provider"

/** Indian English everywhere, so number fields show ₹1,23,456 whatever the browser language. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale="en-IN">
      <VaultProvider>{children}</VaultProvider>
    </I18nProvider>
  )
}
