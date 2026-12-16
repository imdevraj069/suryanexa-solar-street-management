import React from "react";
import { cn } from "@/lib/cn";

export type BadgeVariant =
  | "green"
  | "red"
  | "amber"
  | "zinc"
  | "slate"
  | "emerald";

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  dot?: boolean;
  pulseDot?: boolean;
  className?: string;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  green: "bg-[#CEEAD6] text-[#137333]",
  red: "bg-[#FCE8E6] text-[#C5221F]",
  amber: "bg-amber-100 text-amber-800 border border-amber-200/80",
  zinc: "bg-zinc-100 text-zinc-700 border border-zinc-200/80",
  slate: "bg-[#16232e]/10 text-[#16232e] border border-[#16232e]/15",
  emerald: "bg-emerald-100/80 text-emerald-800 border border-emerald-200/70",
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  green: "bg-[#137333]",
  red: "bg-[#C5221F]",
  amber: "bg-amber-600",
  zinc: "bg-zinc-500",
  slate: "bg-[#16232e]",
  emerald: "bg-emerald-600",
};

export function Badge({
  children,
  variant = "zinc",
  dot = false,
  pulseDot = false,
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-sans text-xs font-bold select-none whitespace-nowrap",
        BADGE_CLASSES[variant],
        className
      )}
    >
      {dot && (
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full shrink-0",
            DOT_CLASSES[variant],
            pulseDot && "animate-pulse"
          )}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
