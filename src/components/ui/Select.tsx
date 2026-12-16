"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { EASE_OUT, MOTION_DURATION } from "@/lib/constants";

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface SelectProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  searchable?: boolean;
  disabled?: boolean;
  containerClassName?: string;
  triggerClassName?: string;
  menuClassName?: string;
  "aria-label"?: string;
}

export function Select({
  label,
  value,
  onChange,
  options,
  placeholder = "Select an option",
  error,
  hint,
  required,
  searchable = false,
  disabled = false,
  containerClassName,
  triggerClassName,
  menuClassName,
  "aria-label": ariaLabel,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerId = useId();
  const listboxId = useId();

  const selectedOption = options.find((opt) => opt.value === value);

  const filteredOptions = searchable && search.trim()
    ? options.filter(
        (opt) =>
          opt.label.toLowerCase().includes(search.trim().toLowerCase()) ||
          opt.value.toLowerCase().includes(search.trim().toLowerCase())
      )
    : options;

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
        setSearch("");
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setSearch("");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={cn("relative space-y-1.5", containerClassName)}>
      {label && (
        <label
          htmlFor={triggerId}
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

      <button
        id={triggerId}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => {
          setOpen((prev) => {
            if (prev) setSearch("");
            return !prev;
          });
        }}
        className={cn(
          "flex h-11 w-full items-center justify-between gap-2 rounded-xl border bg-zinc-50/50 px-3.5 text-left font-sans text-xs sm:text-sm transition-all cursor-pointer",
          "focus:bg-white focus:outline-none focus:ring-2",
          error
            ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
            : open
            ? "border-emerald-600 bg-white ring-2 ring-emerald-500/20"
            : "border-zinc-200 hover:border-zinc-300 focus:border-emerald-600 focus:ring-emerald-500/20",
          disabled && "cursor-not-allowed bg-zinc-100 text-zinc-400",
          triggerClassName
        )}
      >
        <span
          className={cn(
            "truncate",
            selectedOption ? "text-zinc-900 font-medium" : "text-zinc-400"
          )}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200",
            open && "rotate-180 text-emerald-700"
          )}
        />
      </button>

      {/* Trigger-Anchored Dropdown */}
      <AnimatePresence>
        {open && (
          <motion.div
            id={listboxId}
            role="listbox"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: -4,
              scale: 0.97,
              transition: {
                duration: MOTION_DURATION.dropdownOut * 0.85,
                ease: EASE_OUT,
              },
            }}
            transition={{
              duration: MOTION_DURATION.dropdownIn * 0.85,
              ease: EASE_OUT,
            }}
            style={{ transformOrigin: "top center" }}
            className={cn(
              "absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-2xl border border-[#e5e1d4] bg-[#faf8f3] p-1.5 shadow-xl will-change-transform",
              menuClassName
            )}
          >
            {searchable && (
              <div className="mb-1.5 flex items-center gap-2 rounded-xl border border-[#e5e1d4] bg-white px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter options..."
                  autoFocus
                  className="w-full bg-transparent font-sans text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
                />
              </div>
            )}

            <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
              {filteredOptions.length === 0 ? (
                <p className="px-3 py-2.5 text-center font-sans text-xs text-zinc-500">
                  No matching options
                </p>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                        setSearch("");
                      }}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left font-sans text-xs sm:text-sm transition-colors cursor-pointer",
                        isSelected
                          ? "bg-emerald-700 text-white font-semibold"
                          : "text-zinc-800 hover:bg-white hover:text-zinc-950"
                      )}
                    >
                      <span className="truncate">
                        {opt.label}
                        {opt.hint && (
                          <span
                            className={cn(
                              "ml-1.5 text-[11px]",
                              isSelected ? "text-emerald-100" : "text-zinc-400"
                            )}
                          >
                            {opt.hint}
                          </span>
                        )}
                      </span>
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {error ? (
        <p role="alert" className="font-sans text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <p className="font-sans text-xs text-zinc-500">{hint}</p>
      ) : null}
    </div>
  );
}
