"use client";

import React from "react";
import { CheckCircle2, Eye, PlusCircle } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

interface SuccessModalProps {
  isOpen: boolean;
  consignmentId: string | null;
  onViewConsignment: () => void;
  onCreateAnother: () => void;
}

export function SuccessModal({
  isOpen,
  consignmentId,
  onViewConsignment,
  onCreateAnother,
}: SuccessModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onCreateAnother}
      closeOnBackdropClick={false}
      hideCloseButton
      size="sm"
    >
      <div className="text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#CEEAD6] text-[#137333]">
          <CheckCircle2 className="h-8 w-8" />
        </div>

        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-700">
            Consignment Submitted
          </p>
          <h2 className="mt-1 font-display text-2xl font-extrabold text-zinc-950">
            {consignmentId || "NX-C-000001"}
          </h2>
        </div>

        <div className="flex justify-center">
          <Badge variant="amber" dot>
            Loaded, Pending Surya Sangam Verification
          </Badge>
        </div>

        <p className="font-sans text-xs sm:text-sm text-zinc-600 leading-relaxed">
          Your E-Way Bill, vehicle plate photo, driver verification, and loading
          video proof have been submitted.
        </p>

        <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            onClick={onCreateAnother}
            leftIcon={<PlusCircle className="h-4 w-4" />}
            className="flex-1"
          >
            Create another
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={onViewConsignment}
            leftIcon={<Eye className="h-4 w-4" />}
            className="flex-1"
          >
            View consignment
          </Button>
        </div>
      </div>
    </Modal>
  );
}
