"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, ChevronUp, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EASE_OUT } from "@/lib/constants";
import type { FieldDiff } from "../hooks/useDirtyForm";

export interface UnsavedChangesBarProps<T extends Record<string, unknown>> {
  dirty: boolean;
  diffs: FieldDiff<T>[];
  hasErrors?: boolean;
  saving?: boolean;
  onDiscard: () => void;
  onSave: () => void;
  saveLabel?: string;
}

export function UnsavedChangesBar<T extends Record<string, unknown>>({
  dirty,
  diffs,
  hasErrors = false,
  saving = false,
  onDiscard,
  onSave,
  saveLabel = "Save Changes",
}: UnsavedChangesBarProps<T>) {
  const [expanded, setExpanded] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {dirty && (
        <motion.div
          role="region"
          aria-live="polite"
          aria-label="Unsaved changes bar"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={
            prefersReducedMotion
              ? undefined
              : {
                  opacity: 0,
                  y: 12,
                  transition: { duration: 0.16, ease: EASE_OUT },
                }
          }
          transition={{ duration: 0.2, ease: EASE_OUT }}
          className="sticky bottom-3 z-40 pb-[env(safe-area-inset-bottom)]"
        >
          <div className="rounded-2xl border border-[#16232e]/15 bg-[#16232e] p-3.5 text-white shadow-2xl">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400" />
                <p className="font-sans text-xs sm:text-sm font-semibold">
                  {diffs.length} unsaved{" "}
                  {diffs.length === 1 ? "change" : "changes"}
                </p>
                <button
                  type="button"
                  onClick={() => setExpanded((e) => !e)}
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 font-sans text-[11px] font-medium text-zinc-200 hover:bg-white/20 cursor-pointer"
                >
                  <span>{expanded ? "Hide diff" : "Review diff"}</span>
                  {expanded ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronUp className="h-3 w-3" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={onDiscard}
                  disabled={saving}
                  className="text-zinc-200 hover:bg-white/10 hover:text-white"
                  leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                >
                  Discard
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={onSave}
                  disabled={hasErrors || saving}
                  isLoading={saving}
                  loadingText="Saving..."
                  leftIcon={<Save className="h-3.5 w-3.5" />}
                >
                  {saveLabel}
                </Button>
              </div>
            </div>

            {expanded && (
              <div className="mt-3 max-h-40 overflow-y-auto rounded-xl bg-white/10 p-2.5 space-y-1.5">
                {diffs.map((d) => (
                  <div
                    key={String(d.key)}
                    className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]"
                  >
                    <span className="font-sans font-medium text-zinc-200">
                      {d.label}
                    </span>
                    <span className="text-zinc-300">
                      <span className="line-through text-rose-300">
                        {String(d.oldValue)}
                      </span>{" "}
                      →{" "}
                      <span className="font-bold text-emerald-300">
                        {String(d.newValue)}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
