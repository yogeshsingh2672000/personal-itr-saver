import type { ReactNode } from "react"
import { cn } from "cn"
import { CircleAlert, Info, TriangleAlert, type LucideIcon } from "lucide-react"

const TONES: Record<"info" | "warning" | "danger", { className: string; Icon: LucideIcon }> = {
  info: { className: "bg-muted text-foreground", Icon: Info },
  warning: { className: "bg-warning-soft text-foreground [&_svg]:text-warning", Icon: TriangleAlert },
  danger: { className: "bg-destructive/10 text-foreground [&_svg]:text-destructive", Icon: CircleAlert },
}

/** A short note with an icon. Never relies on colour alone: the icon and text carry the meaning. */
export function Callout({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: keyof typeof TONES
  title?: ReactNode
  children: ReactNode
  className?: string
}) {
  const { className: toneClass, Icon } = TONES[tone]
  return (
    <div className={cn("flex gap-3 rounded-lg p-3 text-sm", toneClass, className)}>
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="flex flex-col gap-1">
        {title && <p className="font-medium">{title}</p>}
        <div className="text-muted-foreground">{children}</div>
      </div>
    </div>
  )
}
