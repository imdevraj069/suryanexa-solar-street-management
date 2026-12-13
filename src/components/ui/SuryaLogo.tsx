import React from "react";
import { cn } from "@/lib/cn";

interface SuryaLogoProps {
  className?: string;
  compact?: boolean;
  darkText?: boolean;
  subtitle?: string;
}

export function SuryaLogo({
  className,
  compact = false,
  darkText = true,
  subtitle = "Trader Portal",
}: SuryaLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <img
        src="/suryanexa-logo.png"
        alt="SuryaNEXA Logo"
        className="h-9 w-9 shrink-0 object-contain"
      />
      {!compact && (
        <div className="flex flex-col leading-none">
          <span
            className={cn(
              "font-display text-lg font-extrabold tracking-tight sm:text-xl",
              darkText ? "text-zinc-950" : "text-white"
            )}
          >
            Surya<span className="text-emerald-600">NEXA</span>
          </span>
          <span
            className={cn(
              "mt-0.5 font-sans text-[10px] font-semibold uppercase tracking-wider",
              darkText ? "text-zinc-500" : "text-zinc-400"
            )}
          >
            {subtitle}
          </span>
        </div>
      )}
    </div>
  );
}
