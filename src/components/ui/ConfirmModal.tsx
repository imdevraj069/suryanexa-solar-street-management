"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Modal } from "./Modal";
import { Button } from "./Button";

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "primary";
  isLoading?: boolean;
  typedPhrase?: string;
  typedPhraseLabel?: string;
  children?: React.ReactNode;
}

export function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  isLoading = false,
  typedPhrase,
  typedPhraseLabel,
  children,
}: ConfirmModalProps) {
  const [typedValue, setTypedValue] = useState("");

  useEffect(() => {
    if (!isOpen) {
      const t = window.setTimeout(() => setTypedValue(""), 0);
      return () => window.clearTimeout(t);
    }
  }, [isOpen]);

  const phraseMatched =
    !typedPhrase || typedValue.trim() === typedPhrase.trim();

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="sm" hideCloseButton>
      <div className="flex items-start gap-3.5">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
            variant === "danger"
              ? "bg-rose-100 text-rose-600"
              : "bg-emerald-100 text-emerald-700"
          }`}
        >
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-base sm:text-lg font-bold text-zinc-950">
            {title}
          </h3>
          <p className="mt-1.5 font-sans text-xs sm:text-sm text-zinc-600 leading-relaxed">
            {description}
          </p>
        </div>
      </div>

      {children && <div className="mt-4">{children}</div>}

      {typedPhrase && (
        <div className="mt-4 space-y-1.5">
          <label
            htmlFor="confirm-typed-phrase"
            className="block font-sans text-xs font-semibold text-zinc-700"
          >
            {typedPhraseLabel || `Type "${typedPhrase}" to confirm`}
          </label>
          <input
            id="confirm-typed-phrase"
            type="text"
            value={typedValue}
            onChange={(e) => setTypedValue(e.target.value)}
            placeholder={typedPhrase}
            autoComplete="off"
            className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm font-semibold text-zinc-950 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20"
          />
        </div>
      )}

      <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={isLoading}
        >
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={variant === "danger" ? "danger" : "primary"}
          onClick={onConfirm}
          disabled={!phraseMatched || isLoading}
          isLoading={isLoading}
          loadingText="Processing..."
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
