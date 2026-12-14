"use client";

import React from "react";
import { Lock } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";

export function PermissionLockBadge({
  label = "Read-only · Admin required",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span title="Only Admin accounts can modify these governance settings.">
      <Badge
        variant="amber"
        className={cn("inline-flex items-center gap-1 text-[11px]", className)}
      >
        <Lock className="h-3 w-3" />
        <span>{label}</span>
      </Badge>
    </span>
  );
}

export function ReadOnlyField({
  locked,
  tooltip = "Only Admin accounts can modify this setting.",
  children,
  className,
}: {
  locked: boolean;
  tooltip?: string;
  children: React.ReactNode;
  className?: string;
}) {
  if (!locked) return <>{children}</>;
  return (
    <div
      title={tooltip}
      aria-disabled="true"
      className={cn("relative opacity-75 select-none", className)}
    >
      <div className="pointer-events-none">{children}</div>
    </div>
  );
}
