"use client";

import React from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatDateTime } from "@/lib/formatters";
import { useVendor } from "@/features/vendor/context/VendorContext";

export default function VendorNotificationsPage() {
  const { notifications, unreadCount, markNotificationRead, markAllRead } =
    useVendor();

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            PO updates, agreement alerts, resubmission requests, and discrepancy notices.
          </p>
        </div>
        {unreadCount > 0 && (
          <Button
            type="button"
            variant="outline"
            leftIcon={<CheckCheck className="h-4 w-4" />}
            onClick={() => void markAllRead()}
          >
            Mark all read ({unreadCount})
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center">
          <Bell className="mx-auto h-10 w-10 text-zinc-300" />
          <p className="mt-3 text-sm font-semibold text-zinc-800">
            No notifications yet
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <Link
              key={n.id}
              href={n.linkHref || "/vendor/dashboard"}
              onClick={() => {
                if (!n.read) void markNotificationRead(n.id);
              }}
              className={`block rounded-2xl border p-4 transition-colors ${
                n.read
                  ? "border-zinc-200 bg-white hover:bg-zinc-50"
                  : "border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50/70"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-bold text-zinc-900">{n.title}</p>
                <span className="shrink-0 text-[11px] text-zinc-500">
                  {formatDateTime(n.createdAt)}
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-600">{n.message}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
