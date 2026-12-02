import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] whitespace-nowrap [&_svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-line bg-surface-2 text-ink-2",
        accent: "border-accent/30 bg-accent/10 text-accent",
        violet: "border-violet/30 bg-violet/10 text-violet",
        blue: "border-blue/30 bg-blue/10 text-blue",
        amber: "border-amber/30 bg-amber/10 text-amber",
        red: "border-red/30 bg-red/10 text-red",
        ghost: "border-transparent bg-transparent text-ink-3",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
