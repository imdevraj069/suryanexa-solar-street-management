"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  FileEdit,
  Plus,
} from "lucide-react";
import type { Consignment, User } from "@/types";
import { EASE_OUT, MOTION_DURATION } from "@/lib/constants";
import { formatDateTime } from "@/lib/formatters";
import { getEwayValidityStatus } from "@/lib/validators";
import { consignmentService } from "@/services/trader/traderConsignmentService";
import { SuryaLogo } from "@/components/ui/SuryaLogo";
import { cn } from "@/lib/cn";

interface TraderHeaderProps {
  user: User | null;
}

interface TraderAlertItem {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  href: string;
  severity: "alert" | "warning" | "success" | "info";
}

function buildAlertsFromConsignments(
  consignments: Consignment[]
): TraderAlertItem[] {
  const alerts: TraderAlertItem[] = [];

  for (const item of consignments) {
    if (item.status === "REJECTED") {
      alerts.push({
        id: `rej-${item.id}`,
        title: `${item.id} Verification Rejected`,
        detail:
          item.rejectionReason ||
          "Review QA feedback and re-submit updated proof.",
        timestamp: item.updatedAt,
        href: `/trader/consignments/${item.id}`,
        severity: "alert",
      });
    } else if (item.status === "RESUBMISSION_REQUESTED") {
      alerts.push({
        id: `resub-${item.id}`,
        title: `${item.id} Resubmission Requested`,
        detail:
          item.resubmissionReason ||
          "Edit the requested proof and resubmit for verification.",
        timestamp: item.updatedAt,
        href: `/trader/consignments/new?draftId=${item.id}`,
        severity: "warning",
      });
    } else if (item.status === "DISCREPANCY_RAISED") {
      alerts.push({
        id: `disc-${item.id}`,
        title: `${item.id} Discrepancy Flagged`,
        detail: "Site unloading reported variance; awaiting reconciliation.",
        timestamp: item.updatedAt,
        href: `/trader/consignments/${item.id}`,
        severity: "alert",
      });
    }

    if (
      item.ewayBill?.validityDate &&
      item.status !== "DELIVERED" &&
      item.status !== "REJECTED"
    ) {
      const ewb = getEwayValidityStatus(item.ewayBill.validityDate);
      if (ewb.isExpired) {
        alerts.push({
          id: `ewb-exp-${item.id}`,
          title: `E-Way Bill Expired · ${item.id}`,
          detail: "Update E-Way Bill validity before dispatch.",
          timestamp: item.updatedAt,
          href:
            item.status === "DRAFT"
              ? `/trader/consignments/new?draftId=${item.id}`
              : `/trader/consignments/${item.id}`,
          severity: "alert",
        });
      } else if (ewb.isExpiringSoon) {
        alerts.push({
          id: `ewb-soon-${item.id}`,
          title: `E-Way Bill Expiring Soon · ${item.id}`,
          detail: `Less than ${Math.max(
            1,
            Math.round(ewb.hoursRemaining || 1)
          )}h remaining on E-Way Bill.`,
          timestamp: item.updatedAt,
          href:
            item.status === "DRAFT"
              ? `/trader/consignments/new?draftId=${item.id}`
              : `/trader/consignments/${item.id}`,
          severity: "warning",
        });
      }
    }

    if (item.status === "LOADED_PENDING_VERIFICATION") {
      alerts.push({
        id: `pend-${item.id}`,
        title: `${item.id} Pending Verification`,
        detail: `Awaiting Surya Sangam review${
          item.ewayBill?.toState ? ` · ${item.ewayBill.toState}` : ""
        }.`,
        timestamp: item.updatedAt,
        href: `/trader/consignments/${item.id}`,
        severity: "warning",
      });
    } else if (item.status === "DISPATCH_APPROVED") {
      alerts.push({
        id: `appr-${item.id}`,
        title: `${item.id} Dispatch Approved`,
        detail: `Cleared for gate-out${
          item.vehicle?.registrationNumber
            ? ` · ${item.vehicle.registrationNumber}`
            : ""
        }.`,
        timestamp: item.updatedAt,
        href: `/trader/consignments/${item.id}`,
        severity: "success",
      });
    } else if (item.status === "DRAFT") {
      alerts.push({
        id: `draft-${item.id}`,
        title: `Unfinished Draft · ${item.id}`,
        detail: `${item.items.length} products staged · Resume loading wizard.`,
        timestamp: item.updatedAt,
        href: `/trader/consignments/new?draftId=${item.id}`,
        severity: "info",
      });
    }
  }

  return alerts.slice(0, 6);
}

export function TraderHeader({ user }: TraderHeaderProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [consignments, setConsignments] = useState<Consignment[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  const userId = user?.id;

  const loadConsignments = useCallback(async () => {
    if (!userId) return;
    try {
      const list = await consignmentService.list(userId);
      setConsignments(list);
    } catch {
      // keep existing alerts on transient failure
    }
  }, [userId]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadConsignments();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadConsignments, pathname]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const alerts = useMemo(
    () => buildAlertsFromConsignments(consignments),
    [consignments]
  );

  const unreadAlerts = useMemo(
    () => alerts.filter((a) => !dismissedIds.includes(a.id)),
    [alerts, dismissedIds]
  );

  const markAllRead = () => {
    setDismissedIds(alerts.map((a) => a.id));
  };

  const severityStyles: Record<
    TraderAlertItem["severity"],
    { iconBg: string; icon: React.ComponentType<{ className?: string }> }
  > = {
    alert: {
      iconBg: "bg-[#FCE8E6] text-[#C5221F]",
      icon: AlertTriangle,
    },
    warning: {
      iconBg: "bg-amber-100 text-amber-700",
      icon: Clock,
    },
    success: {
      iconBg: "bg-[#CEEAD6] text-[#137333]",
      icon: CheckCircle2,
    },
    info: {
      iconBg: "bg-zinc-100 text-zinc-700",
      icon: FileEdit,
    },
  };

  return (
    <header className="relative z-30 bg-[#ECEFF0]">
      <div className="flex h-16 w-full items-center justify-between gap-3 px-3.5 sm:px-5 lg:pl-3 lg:pr-6">
        <div className="flex items-center min-w-0">
          <Link
            href="/trader/dashboard"
            className="flex items-center min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-xl"
          >
            <SuryaLogo />
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/trader/consignments/new"
            className="btn-press hidden sm:inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-700 px-3.5 font-sans text-xs font-semibold text-white shadow-xs hover:bg-emerald-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Consignment</span>
          </Link>

          {/* Notifications & Alerts Bell */}
          <div ref={containerRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setOpen((prev) => {
                  const next = !prev;
                  if (next) void loadConsignments();
                  return next;
                });
              }}
              aria-label="Notifications and Alerts"
              aria-haspopup="true"
              aria-expanded={open}
              className={cn(
                "relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border bg-white/90 text-zinc-700 shadow-2xs transition-colors hover:bg-white hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600",
                open ? "border-emerald-500 bg-white text-zinc-950" : "border-[#e5e1d4]"
              )}
            >
              <Bell className="h-4 w-4" />
              {unreadAlerts.length > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F43F5E] px-1 font-mono text-[9px] font-bold text-white ring-2 ring-[#ECEFF0]">
                  {unreadAlerts.length}
                </span>
              )}
            </button>

            <AnimatePresence>
              {open && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{
                    opacity: 0,
                    y: 8,
                    scale: 0.95,
                    transition: {
                      duration: MOTION_DURATION.dropdownOut,
                      ease: EASE_OUT,
                    },
                  }}
                  transition={{
                    duration: MOTION_DURATION.dropdownIn,
                    ease: EASE_OUT,
                  }}
                  style={{ transformOrigin: "top right" }}
                  className="absolute right-0 top-full z-50 mt-2 w-[calc(100vw-1.75rem)] max-w-xs sm:w-80 rounded-2xl border border-[#e5e1d4] bg-[#faf8f3] p-3.5 shadow-xl"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#ece8dc] pb-2.5">
                    <span className="flex items-center gap-1.5 font-display text-xs font-bold text-zinc-950">
                      <Activity className="h-3.5 w-3.5 text-emerald-700" />
                      <span>Notifications &amp; Alerts</span>
                    </span>

                    {unreadAlerts.length > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        title="Clear notifications"
                        className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        <span>Clear</span>
                      </button>
                    )}
                  </div>

                  <div className="mt-2.5 max-h-80 space-y-2 overflow-y-auto pr-0.5">
                    {unreadAlerts.length === 0 ? (
                      <div className="rounded-xl border border-[#ece8dc] bg-white px-3 py-5 text-center">
                        <p className="font-sans text-xs font-semibold text-zinc-800">
                          All clear at the loading yard
                        </p>
                        <p className="mt-0.5 font-sans text-[11px] text-zinc-500">
                          Consignment approvals and E-Way alerts will show here.
                        </p>
                      </div>
                    ) : (
                      unreadAlerts.map((alert) => {
                        const style = severityStyles[alert.severity];
                        const Icon = style.icon;

                        return (
                          <Link
                            key={alert.id}
                            href={alert.href}
                            onClick={() => {
                              setDismissedIds((prev) =>
                                prev.includes(alert.id)
                                  ? prev
                                  : [...prev, alert.id]
                              );
                              setOpen(false);
                            }}
                            className="flex items-start gap-2.5 rounded-xl border border-[#e5e1d4] bg-white p-2.5 transition-colors hover:border-zinc-300"
                          >
                            <div
                              className={cn(
                                "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                                style.iconBg
                              )}
                            >
                              <Icon className="h-3.5 w-3.5" />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-sans text-xs font-bold text-zinc-900 leading-snug">
                                  {alert.title}
                                </p>
                                <span
                                  className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#F43F5E]"
                                  aria-hidden="true"
                                />
                              </div>
                              <p className="mt-0.5 font-sans text-[11px] text-zinc-600 line-clamp-2">
                                {alert.detail}
                              </p>
                              <p className="mt-1 font-mono text-[10px] text-zinc-400">
                                {formatDateTime(alert.timestamp)}
                              </p>
                            </div>
                          </Link>
                        );
                      })
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
}
