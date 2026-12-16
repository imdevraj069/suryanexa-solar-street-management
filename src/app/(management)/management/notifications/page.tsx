"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { formatDateTime } from "@/lib/formatters";
import { notificationService } from "@/services/management/notificationService";
import type { AppNotification } from "@/types";

const SEVERITY_META: Record<
  AppNotification["severity"],
  {
    icon: React.ComponentType<{ className?: string }>;
    ring: string;
    iconBg: string;
  }
> = {
  info: {
    icon: Info,
    ring: "border-zinc-200",
    iconBg: "bg-zinc-100 text-zinc-700",
  },
  warning: {
    icon: AlertTriangle,
    ring: "border-amber-200",
    iconBg: "bg-amber-100 text-amber-700",
  },
  error: {
    icon: XCircle,
    ring: "border-rose-200",
    iconBg: "bg-rose-100 text-rose-700",
  },
  success: {
    icon: CheckCircle2,
    ring: "border-emerald-200",
    iconBg: "bg-emerald-100 text-emerald-700",
  },
};

export default function ManagementNotificationsPage() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [filter, setFilter] = useState<"ALL" | "UNREAD">("ALL");
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await notificationService.list();
      setItems(list);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load notifications."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    const onSync = () => void load();
    window.addEventListener("suryanexa:notifications-updated", onSync);
    window.addEventListener("storage", onSync);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("suryanexa:notifications-updated", onSync);
      window.removeEventListener("storage", onSync);
    };
  }, [load]);

  const unreadCount = useMemo(
    () => items.filter((n) => !n.read).length,
    [items]
  );

  const visibleItems = useMemo(() => {
    if (filter === "UNREAD") return items.filter((n) => !n.read);
    return items;
  }, [items, filter]);

  const handleMarkRead = async (id: string) => {
    try {
      await notificationService.markRead(id);
      setItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to mark notification read."
      );
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await notificationService.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      toast.success("All management notifications marked read.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to mark all notifications read."
      );
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="space-y-5">
      <ManagementBreadcrumbs
        items={[
          { label: "Dashboard", href: "/management/dashboard" },
          { label: "Notifications" },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Operations Notifications
          </h1>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-500">
            Geofence arrivals, new trader submissions, receipt discrepancies,
            and escalated transit alerts.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          leftIcon={<CheckCheck className="h-4 w-4" />}
          isLoading={markingAll}
          disabled={unreadCount === 0}
          onClick={handleMarkAllRead}
        >
          Mark All Read
        </Button>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFilter("ALL")}
          className={`rounded-full px-3.5 py-1.5 font-sans text-xs font-bold transition-colors cursor-pointer ${
            filter === "ALL"
              ? "bg-[#16232e] text-white"
              : "bg-white text-zinc-600 border border-[#ece8dc]"
          }`}
        >
          All ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter("UNREAD")}
          className={`rounded-full px-3.5 py-1.5 font-sans text-xs font-bold transition-colors cursor-pointer ${
            filter === "UNREAD"
              ? "bg-[#16232e] text-white"
              : "bg-white text-zinc-600 border border-[#ece8dc]"
          }`}
        >
          Unread ({unreadCount})
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-3xl border border-[#ece8dc] bg-white p-10 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-500">
            <Bell className="h-5 w-5" />
          </div>
          <p className="mt-3 font-display text-base font-bold text-zinc-900">
            {filter === "UNREAD"
              ? "Zero unread notifications"
              : "No notifications yet"}
          </p>
          <p className="mt-1 font-sans text-xs text-zinc-500">
            Live workflow events across verification, transit, and installation
            stages will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3" aria-live="polite">
          {visibleItems.map((n) => {
            const meta = SEVERITY_META[n.severity];
            const Icon = meta.icon;
            return (
              <div
                key={n.id}
                className={`flex flex-col gap-3 rounded-2xl border bg-white p-4 sm:p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between ${
                  n.read ? "border-[#ece8dc]" : `${meta.ring} ring-1 ring-emerald-500/10`
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.iconBg}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-sm sm:text-base font-bold text-zinc-950">
                        {n.title}
                      </h2>
                      {!n.read && <Badge variant="emerald">Unread</Badge>}
                    </div>
                    <p className="font-sans text-xs sm:text-sm text-zinc-600">
                      {n.message}
                    </p>
                    <p className="font-sans text-[11px] text-zinc-400">
                      {formatDateTime(n.createdAt)} IST
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 justify-end">
                  {!n.read && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleMarkRead(n.id)}
                    >
                      Mark read
                    </Button>
                  )}
                  {n.linkHref && (
                    <Link href={n.linkHref}>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                        onClick={() => {
                          if (!n.read) void handleMarkRead(n.id);
                        }}
                      >
                        Open
                      </Button>
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
