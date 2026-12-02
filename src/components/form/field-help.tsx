"use client"

import type { ReactNode } from "react"
import { Lightbulb } from "lucide-react"
import { Text } from "react-aria-components"

export type HelpProps = {
  /** What the field means, in plain words, and where to find the number. */
  description?: ReactNode
  /** A worked example with real-looking numbers. */
  example?: ReactNode
}

function HelpContent({ description, example }: HelpProps) {
  return (
    <>
      {description && <span className="block">{description}</span>}
      {example && (
        <span className="flex gap-1.5">
          <Lightbulb aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-warning" />
          <span>
            <span className="font-medium text-foreground">Example: </span>
            {example}
          </span>
        </span>
      )}
    </>
  )
}

const HELP_CLASS = "flex flex-col gap-1 text-sm text-muted-foreground"

/**
 * Help text under a field. Uses React Aria's description slot, so screen readers read it
 * with the field. Only for fields that provide that slot (TextField, Select, RadioGroup).
 */
export function FieldHelp(props: HelpProps) {
  if (!props.description && !props.example) return null
  return (
    <Text slot="description" elementType="div" className={HELP_CLASS}>
      <HelpContent {...props} />
    </Text>
  )
}

/** The same help, for fields without a description slot. Link it with aria-describedby. */
export function FieldHelpById({ id, ...props }: HelpProps & { id: string }) {
  if (!props.description && !props.example) return null
  return (
    <div id={id} className={HELP_CLASS}>
      <HelpContent {...props} />
    </div>
  )
}
