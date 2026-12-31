import React from "react";
import type { ConsignmentStatus } from "@/types";
import { CONSIGNMENT_STATUS_META } from "@/lib/constants";
import { Badge } from "@/components/ui/Badge";

interface ConsignmentStatusBadgeProps {
  status: ConsignmentStatus;
  short?: boolean;
  className?: string;
}

const DOT_STATUSES = new Set<ConsignmentStatus>([
  "LOADED_PENDING_VERIFICATION",
  "RESUBMISSION_REQUESTED",
  "DISPATCH_APPROVED",
  "IN_TRANSIT",
  "ARRIVED",
  "DISCREPANCY_RAISED",
  "DELIVERY_VERIFIED",
  "COMPLETED",
]);

export function ConsignmentStatusBadge({
  status,
  short = false,
  className,
}: ConsignmentStatusBadgeProps) {
  const meta = CONSIGNMENT_STATUS_META[status];
  if (!meta) {
    return (
      <Badge variant="zinc" className={className}>
        {short ? "Unknown" : `Unknown (${String(status || "—")})`}
      </Badge>
    );
  }
  return (
    <Badge
      variant={meta.badgeVariant}
      dot={DOT_STATUSES.has(status)}
      pulseDot={
        status === "LOADED_PENDING_VERIFICATION" ||
        status === "DISCREPANCY_RAISED"
      }
      className={className}
    >
      {short ? meta.shortLabel : meta.label}
    </Badge>
  );
}
