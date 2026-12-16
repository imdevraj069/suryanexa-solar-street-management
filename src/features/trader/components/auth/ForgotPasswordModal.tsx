"use client";

import React from "react";
import { Info } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { DEMO_CREDENTIALS } from "@/services/trader/authService";

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ForgotPasswordModal({
  isOpen,
  onClose,
}: ForgotPasswordModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Password Reset (Demo Mode)"
      size="sm"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-amber-900">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <p className="font-sans text-xs sm:text-sm leading-relaxed">
            This is a frontend-only demonstration build with no live email or SMS
            gateway connected. Password recovery emails/OTPs are disabled in
            demo mode.
          </p>
        </div>

        <div className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 space-y-1.5">
          <p className="font-display text-xs font-bold uppercase tracking-wider text-zinc-500">
            Seeded Demo Trader Account
          </p>
          <p className="font-mono text-xs text-zinc-800">
            Email: <span className="font-bold">{DEMO_CREDENTIALS.email}</span>
          </p>
          <p className="font-mono text-xs text-zinc-800">
            Phone: <span className="font-bold">{DEMO_CREDENTIALS.phone}</span>
          </p>
          <p className="font-mono text-xs text-zinc-800">
            Password:{" "}
            <span className="font-bold">{DEMO_CREDENTIALS.password}</span>
          </p>
        </div>

        <div className="flex justify-end pt-1">
          <Button type="button" onClick={onClose}>
            Back to Sign In
          </Button>
        </div>
      </div>
    </Modal>
  );
}
