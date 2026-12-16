"use client";

import React, { useId } from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";

export interface FieldWithUnitProps {
  label: string;
  value: number;
  defaultValue: number;
  unit: string;
  min?: number;
  max?: number;
  step?: number;
  helperText?: string;
  error?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export function FieldWithUnit({
  label,
  value,
  defaultValue,
  unit,
  min = 0,
  max = 99999,
  step = 1,
  helperText,
  error,
  disabled = false,
  onChange,
}: FieldWithUnitProps) {
  const inputId = useId();
  const isEdited = Number.isFinite(value) && value !== defaultValue;

  const clampAndSet = (next: number) => {
    if (!Number.isFinite(next)) return;
    const clamped = Math.max(min, Math.min(max, next));
    onChange(clamped);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="inline-flex items-center gap-1.5 font-sans text-xs sm:text-[13px] font-semibold text-zinc-800"
        >
          <span>{label}</span>
          {isEdited && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800"
              title={`Modified from default (${defaultValue} ${unit})`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
              Edited
            </span>
          )}
        </label>
        {isEdited && (
          <span className="font-mono text-[10px] text-zinc-500">
            Default: {defaultValue} {unit}
          </span>
        )}
      </div>

      <div
        className={cn(
          "flex h-11 items-center overflow-hidden rounded-xl border bg-zinc-50/50 transition-all",
          error
            ? "border-rose-400 focus-within:border-rose-500 focus-within:ring-2 focus-within:ring-rose-500/20"
            : "border-zinc-200 focus-within:border-emerald-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-emerald-500/20",
          disabled && "bg-zinc-100 opacity-75"
        )}
      >
        <input
          id={inputId}
          type="number"
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          value={Number.isFinite(value) ? value : ""}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (!Number.isNaN(parsed)) onChange(parsed);
          }}
          aria-invalid={Boolean(error)}
          className="h-full min-w-0 flex-1 bg-transparent px-3 font-mono text-sm font-bold text-zinc-950 focus:outline-none disabled:cursor-not-allowed"
        />

        <span className="shrink-0 px-2 font-mono text-xs font-semibold text-zinc-500 select-none">
          {unit}
        </span>

        {!disabled && (
          <div className="flex h-full shrink-0 border-l border-zinc-200/80">
            <button
              type="button"
              onClick={() => clampAndSet((Number.isFinite(value) ? value : 0) - step)}
              disabled={value <= min}
              aria-label={`Decrease ${label}`}
              className="flex h-full w-9 items-center justify-center text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 disabled:opacity-40 cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => clampAndSet((Number.isFinite(value) ? value : 0) + step)}
              disabled={value >= max}
              aria-label={`Increase ${label}`}
              className="flex h-full w-9 items-center justify-center border-l border-zinc-200/80 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {error ? (
        <p className="font-sans text-[11px] font-medium text-rose-600" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p className="font-sans text-[11px] text-zinc-500 leading-snug">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
