"use client";

import React, { useId } from "react";
import { cn } from "@/lib/cn";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  leftAddon?: React.ReactNode;
  rightAddon?: React.ReactNode;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      hint,
      leftAddon,
      rightAddon,
      className,
      containerClassName,
      id,
      required,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id || generatedId;
    const errorId = `${inputId}-error`;
    const hintId = `${inputId}-hint`;

    return (
      <div className={cn("space-y-1.5", containerClassName)}>
        {label && (
          <label
            htmlFor={inputId}
            className="flex items-center gap-1 font-sans text-xs sm:text-[13px] font-semibold text-zinc-800"
          >
            <span>{label}</span>
            {required && (
              <span className="text-rose-500" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}

        <div className="relative flex items-center">
          {leftAddon && (
            <div className="pointer-events-none absolute left-3.5 flex items-center text-zinc-500">
              {leftAddon}
            </div>
          )}

          <input
            ref={ref}
            id={inputId}
            required={required}
            aria-invalid={Boolean(error)}
            aria-describedby={
              error ? errorId : hint ? hintId : undefined
            }
            className={cn(
              "w-full h-11 rounded-xl border bg-zinc-50/50 px-3.5 font-sans text-xs sm:text-sm text-zinc-900 placeholder:text-zinc-400 transition-all",
              "focus:bg-white focus:outline-none focus:ring-2",
              error
                ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                : "border-zinc-200 focus:border-emerald-600 focus:ring-emerald-500/20",
              "disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-400",
              leftAddon ? "pl-11" : "",
              rightAddon ? "pr-11" : "",
              className
            )}
            {...props}
          />

          {rightAddon && (
            <div className="absolute right-2.5 flex items-center">
              {rightAddon}
            </div>
          )}
        </div>

        {error ? (
          <p
            id={errorId}
            role="alert"
            className="font-sans text-xs font-medium text-rose-600"
          >
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="font-sans text-xs text-zinc-500">
            {hint}
          </p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = "Input";
