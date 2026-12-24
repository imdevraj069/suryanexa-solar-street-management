"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";

interface DiscrepancyRow {
  id: string;
  consignment_id: string;
  item_name: string;
  expected_qty: number;
  received_qty: number;
  shortage_qty: number;
  damage_qty: number;
  status: string;
  resolution_notes: string | null;
  created_at: string;
}

interface ConsignmentRef {
  id: string;
  consignment_number: string;
}

export default function VendorDiscrepanciesPage() {
  const [rows, setRows] = useState<DiscrepancyRow[]>([]);
  const [consMap, setConsMap] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch("/api/vendor/ops?section=discrepancies", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load discrepancies");
      setRows((json.discrepancies ?? []) as DiscrepancyRow[]);
      const map = new Map<string, string>();
      for (const c of (json.consignments ?? []) as ConsignmentRef[]) {
        map.set(c.id, c.consignment_number);
      }
      setConsMap(map);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load discrepancies");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const handleSubmitNote = async (id: string) => {
    const notes = (notesMap[id] ?? "").trim();
    if (!notes) {
      toast.error("Enter resolution notes before submitting");
      return;
    }
    setBusyId(id);
    try {
      const res = await fetch("/api/vendor/ops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_discrepancy", id, resolution_notes: notes }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update discrepancy");
      toast.success("Resolution notes submitted");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Discrepancies</h1>
          <p className="text-sm text-slate-500">
            Shortages and damaged goods flagged during physical unloading receipts.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" isLoading={refreshing} loadingText="Refreshing..." onClick={() => void loadData(true)} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
          Refresh
        </Button>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
          <p className="mt-2 font-display text-base font-bold text-slate-900">No discrepancies recorded</p>
          <p className="mt-1 text-xs text-slate-500">
            All recorded unloading receipts match expected quantities.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((d) => (
            <div key={d.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <span className="font-display text-base font-bold text-slate-900">{d.item_name}</span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    {consMap.get(d.consignment_id) || "Consignment"}
                  </span>
                </div>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-800">
                  {d.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-500">Expected</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-slate-900">{d.expected_qty}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-500">Received</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-sky-700">{d.received_qty}</p>
                </div>
                <div className="rounded-xl bg-rose-50 p-3">
                  <p className="text-rose-700">Shortage</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-rose-800">{d.shortage_qty}</p>
                </div>
                <div className="rounded-xl bg-amber-50 p-3">
                  <p className="text-amber-700">Damaged</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-amber-800">{d.damage_qty}</p>
                </div>
              </div>

              {d.resolution_notes && (
                <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  <span className="font-semibold">Latest Note:</span> {d.resolution_notes}
                </p>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={notesMap[d.id] ?? ""}
                  onChange={(e) => setNotesMap((p) => ({ ...p, [d.id]: e.target.value }))}
                  placeholder="Add explanation or replacement plan..."
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  isLoading={busyId === d.id}
                  loadingText="Saving..."
                  onClick={() => void handleSubmitNote(d.id)}
                >
                  Save Note
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
