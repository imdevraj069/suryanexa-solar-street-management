"use client";

import React from "react";
import { ShieldAlert } from "lucide-react";
import { useStaff } from "../context/StaffContext";

export function ViewerReadOnlyBanner({
  contextLabel = "actions and state transitions",
}: {
  contextLabel?: string;
}) {
  const staff = useStaff();
  if (staff.role !== "viewer") return null;
  return (
    <div
      role="status"
      className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-amber-950"
    >
      <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
      <p className="font-sans text-xs font-medium">
        <span className="font-bold">Read-Only Session (Viewer):</span>{" "}
        {contextLabel} are disabled for Observer accounts.
      </p>
    </div>
  );
}
