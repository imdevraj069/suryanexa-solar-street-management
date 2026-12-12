"use client";

import React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

export interface StepItem {
  step: number;
  title: string;
  shortTitle?: string;
}

interface StepperProps {
  steps: readonly StepItem[];
  currentStep: number;
  maxCompletedStep: number;
  onStepClick?: (step: number) => void;
  className?: string;
}

export function Stepper({
  steps,
  currentStep,
  maxCompletedStep,
  onStepClick,
  className,
}: StepperProps) {
  return (
    <nav aria-label="Consignment steps" className={cn("w-full", className)}>
      {/* Mobile Compact Progress Strip (< 640px) */}
      <div className="sm:hidden space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-display font-bold text-zinc-950">
            Step {currentStep} of {steps.length}:{" "}
            <span className="text-emerald-700">
              {steps.find((s) => s.step === currentStep)?.title}
            </span>
          </span>
          <span className="font-mono text-[11px] font-semibold text-zinc-500">
            {Math.round((currentStep / steps.length) * 100)}%
          </span>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {steps.map((s) => {
            const isActive = s.step === currentStep;
            const isCompleted = s.step < currentStep || s.step <= maxCompletedStep;
            const canClick =
              onStepClick && (s.step <= currentStep || s.step <= maxCompletedStep + 1);
            return (
              <button
                key={s.step}
                type="button"
                disabled={!canClick}
                onClick={() => canClick && onStepClick(s.step)}
                aria-label={`Step ${s.step}: ${s.title}`}
                className={cn(
                  "h-2 rounded-full transition-all",
                  isActive
                    ? "bg-emerald-700"
                    : isCompleted
                    ? "bg-emerald-400"
                    : "bg-zinc-200",
                  canClick ? "cursor-pointer" : "cursor-default"
                )}
              />
            );
          })}
        </div>
      </div>

      {/* Desktop / Tablet Full Pill Stepper */}
      <ol className="hidden sm:grid sm:grid-cols-6 gap-2">
        {steps.map((s) => {
          const isActive = s.step === currentStep;
          const isCompleted = s.step < currentStep || s.step <= maxCompletedStep;
          const isClickable =
            Boolean(onStepClick) &&
            (s.step < currentStep || s.step <= maxCompletedStep + 1);

          return (
            <li key={s.step}>
              <button
                type="button"
                disabled={!isClickable}
                onClick={() => isClickable && onStepClick?.(s.step)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-2xl border px-3 py-2.5 text-left transition-all",
                  isActive
                    ? "border-[#16232e] bg-[#16232e] text-white shadow-sm"
                    : isCompleted
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:border-emerald-300"
                    : "border-zinc-200 bg-white text-zinc-400",
                  isClickable ? "cursor-pointer" : "cursor-not-allowed"
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold",
                    isActive
                      ? "bg-emerald-500 text-white"
                      : isCompleted
                      ? "bg-emerald-600 text-white"
                      : "bg-zinc-100 text-zinc-500"
                  )}
                >
                  {isCompleted && !isActive ? (
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  ) : (
                    s.step
                  )}
                </span>
                <span className="truncate font-sans text-xs font-semibold">
                  {s.shortTitle || s.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
