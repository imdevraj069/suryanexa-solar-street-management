"use client";

import React, { useEffect, useState } from "react";
import { Check, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/Button";

export interface OcrReviewField {
  key: string;
  label: string;
  currentValue: string;
  extractedValue: string;
}

interface OcrReviewModalProps {
  isOpen: boolean;
  title: string;
  durationMs?: number;
  fields: OcrReviewField[];
  onApply: (selectedKeys: string[]) => void;
  onClose: () => void;
}

export function OcrReviewModal({
  isOpen,
  title,
  durationMs,
  fields,
  onApply,
  onClose,
}: OcrReviewModalProps) {
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isOpen) return;
    const init: Record<string, boolean> = {};
    for (const f of fields) {
      init[f.key] = Boolean(f.extractedValue.trim());
    }
    setSelected(init);
  }, [isOpen, fields]);

  if (!isOpen || fields.length === 0) return null;

  const selectedKeys = fields
    .filter((f) => selected[f.key])
    .map((f) => f.key);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-zinc-950">
                {title}
              </h3>
              <p className="text-[11px] text-zinc-500">
                Review extracted details before applying
                {durationMs ? ` · ${(durationMs / 1000).toFixed(1)}s` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto">
          {fields.map((f) => {
            const isChecked = Boolean(selected[f.key]);
            return (
              <label
                key={f.key}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs cursor-pointer transition ${
                  isChecked
                    ? "border-emerald-300 bg-emerald-50/40"
                    : "border-zinc-200 bg-zinc-50/50"
                }`}
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={(e) =>
                    setSelected((prev) => ({
                      ...prev,
                      [f.key]: e.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-emerald-600"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-semibold text-zinc-800">{f.label}</p>
                  <p className="font-mono text-sm font-bold text-zinc-950 break-all">
                    {f.extractedValue}
                  </p>
                  {f.currentValue && f.currentValue !== f.extractedValue && (
                    <p className="text-[10px] text-zinc-500 truncate">
                      Current: {f.currentValue}
                    </p>
                  )}
                </div>
              </label>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Dismiss
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={selectedKeys.length === 0}
            onClick={() => onApply(selectedKeys)}
            leftIcon={<Check className="h-3.5 w-3.5" />}
          >
            Apply Selected ({selectedKeys.length})
          </Button>
        </div>
      </div>
    </div>
  );
}
