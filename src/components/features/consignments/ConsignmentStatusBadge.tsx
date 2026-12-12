import React from "react";
import type { ConsignmentStatus } from "@/types";
import { CONSIGNMENT_STATUS_META } from "@/lib/constants";
import { Badge } from "@/components/ui/Badge";

interface ConsignmentStatusBadgeProps {
  status: ConsignmentStatus;
  short?: boolean;
  className?: string;
}

export function ConsignmentStatusBadge({
  status,
  short = false,
  className,
}: ConsignmentStatusBadgeProps) {
  const meta = CONSIGNMENT_STATUS_META[status];
  return (
    <Badge
      variant={meta.badgeVariant}
      dot={
        status === "LOADED_PENDING_VERIFICATION" ||
        status === "DISPATCH_APPROVED" ||
        status === "IN_TRANSIT"
      }
      pulseDot={status === "LOADED_PENDING_VERIFICATION"}
      className={className}
    >
      {short ? meta.shortLabel : meta.label}
    </Badge>
  );
}
