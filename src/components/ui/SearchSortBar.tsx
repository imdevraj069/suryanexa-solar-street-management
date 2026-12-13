"use client";

import React from "react";
import { Search, X } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/cn";
import { EASE_OUT } from "@/lib/constants";

export interface SortOption {
  id: string;
  label: string;
}

interface SearchSortBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  sortOptions?: SortOption[];
  sortBy?: string;
  onSortChange?: (id: string) => void;
  sortLayoutId?: string;
  children?: React.ReactNode;
  className?: string;
}

export function SearchSortBar({
  searchQuery,
  onSearchChange,
  searchPlaceholder = "Search...",
  sortOptions = [],
  sortBy,
  onSortChange,
  sortLayoutId = "sortActivePill",
  children,
  className,
}: SearchSortBarProps) {
  return (
    <div className={cn("flex flex-wrap items-center gap-3 sm:gap-4", className)}>
      {/* Search Pill */}
      <div className="relative flex h-10 w-full items-center rounded-full border border-zinc-200 bg-white px-4 shadow-2xs transition-all focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 sm:max-w-sm">
        <Search className="mr-2.5 h-4 w-4 shrink-0 text-zinc-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          className="w-full bg-transparent font-sans text-xs sm:text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            className="shrink-0 rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Middle Controls Slot (toggles / filters) */}
      {children}

      {/* Horizontal Segmented Sort Pill */}
      {sortOptions.length > 0 && onSortChange && (
        <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto select-none">
          <span className="hidden sm:inline font-sans text-xs font-medium text-zinc-500">
            Sort:
          </span>
          <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-zinc-200/80 bg-white p-1 shadow-2xs sm:rounded-full">
            {sortOptions.map((opt) => {
              const isActive = sortBy === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSortChange(opt.id)}
                  className={cn(
                    "relative cursor-pointer rounded-full px-3 py-1.5 font-sans text-xs font-medium transition-colors outline-none select-none",
                    isActive
                      ? "text-white font-semibold"
                      : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950"
                  )}
                >
                  {isActive && (
                    <motion.div
                      layoutId={sortLayoutId}
                      transition={{ duration: 0.22, ease: EASE_OUT }}
                      className="pointer-events-none absolute inset-0 z-0 rounded-full bg-[#16232e] shadow-xs"
                    />
                  )}
                  <span className="relative z-10 whitespace-nowrap">
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
