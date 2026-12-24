"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Bell, Check, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";

interface NotificationRow {
  id: string;
  title: string;
  body: string;
  entity_type: string | null;
  read_at: string | null;
  created_at: string;
}

export default function VendorNotificationsPage() {
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch("/api/vendor/ops?section=notifications", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load notifications");
      setRows((json.notifications ?? []) as NotificationRow[]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load notifications");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const markRead = async (id: string) => {
    if (busyId === id) return;
    setBusyId(id);
    try {
      const res = await fetch("/api/vendor/ops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_notification_read", id }),
      });
      if (!res.ok) throw new Error("Failed to mark read");
      setRows((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n))
      );
    } catch {
      toast.error("Could not mark notification read");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <CardSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-500">Live operational updates for your organization.</p>
        </div>
        <Button type="button" variant="outline" size="sm" isLoading={refreshing} loadingText="Refreshing..." onClick={() => void loadData(true)} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
          Refresh
        </Button>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
          <Bell className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-2 font-display text-base font-bold text-slate-900">No notifications yet</p>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border p-4 flex items-start justify-between gap-3 ${
                n.read_at ? "border-slate-200 bg-white" : "border-sky-200 bg-sky-50/50"
              }`}
            >
              <div>
                <p className="font-display text-sm font-bold text-slate-900">{n.title}</p>
                <p className="mt-0.5 text-xs text-slate-600">{n.body}</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {new Date(n.created_at).toLocaleString()}
                </p>
              </div>
              {!n.read_at && (
                <Button type="button" size="sm" variant="outline" isLoading={busyId === n.id} loadingText="Saving..." onClick={() => void markRead(n.id)} leftIcon={<Check className="h-3.5 w-3.5" />}>
                  Mark Read
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
