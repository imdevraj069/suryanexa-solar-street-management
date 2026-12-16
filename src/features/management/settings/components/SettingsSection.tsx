"use client";

import React from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

export interface SettingsSectionProps {
  id?: string;
  title: string;
  description?: string;
  icon?: React.ReactNode;
  rightAction?: React.ReactNode;
  onResetDefaults?: () => void;
  resetLabel?: string;
  resetDisabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function SettingsSection({
  id,
  title,
  description,
  icon,
  rightAction,
  onResetDefaults,
  resetLabel = "Reset group to defaults",
  resetDisabled = false,
  danger = false,
  children,
  className,
}: SettingsSectionProps) {
  return (
    <section
      id={id}
      className={cn(
        "scroll-mt-24 rounded-2xl border bg-white p-4 sm:p-6 shadow-xs space-y-4",
        danger ? "border-rose-200 bg-rose-50/30" : "border-[#ece8dc]",
        className
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          {icon && (
            <div
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                danger
                  ? "bg-rose-100 text-rose-700"
                  : "bg-emerald-50 text-emerald-700"
              )}
            >
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <h2
              className={cn(
                "font-display text-base sm:text-lg font-bold",
                danger ? "text-rose-950" : "text-zinc-950"
              )}
            >
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 font-sans text-xs sm:text-sm text-zinc-500">
                {description}
              </p>
            )}
          </div>
        </div>

        {(rightAction || onResetDefaults) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onResetDefaults && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={resetDisabled}
                onClick={onResetDefaults}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              >
                {resetLabel}
              </Button>
            )}
            {rightAction}
          </div>
        )}
      </div>

      {children}
    </section>
  );
}
