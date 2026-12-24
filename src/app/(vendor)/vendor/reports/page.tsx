"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";

interface ReportPayload {
  consignments: Array<Record<string, unknown>>;
  receipts: Array<Record<string, unknown>>;
  discrepancies: Array<Record<string, unknown>>;
  installations: Array<Record<string, unknown>>;
  qcInspections: Array<Record<string, unknown>>;
}

function downloadCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (rows.length === 0) {
    toast.error("No rows to export");
    return;
  }
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.join(","),
    ...rows.map((r) =>
      headers
        .map((h) => {
          const val = r[h];
          const str = typeof val === "object" && val !== null ? JSON.stringify(val) : String(val ?? "");
          return `"${str.replace(/"/g, '""')}"`;
        })
        .join(",")
    ),
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function VendorReportsPage() {
  const [data, setData] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch("/api/vendor/ops?section=reports", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load reports");
      setData(json as ReportPayload);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load reports");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  if (loading) return <CardSkeleton />;

  const cards: Array<{ label: string; key: keyof ReportPayload; filename: string }> = [
    { label: "Consignments", key: "consignments", filename: "vendor-consignments.csv" },
    { label: "Delivery Receipts", key: "receipts", filename: "vendor-receipts.csv" },
    { label: "Discrepancies", key: "discrepancies", filename: "vendor-discrepancies.csv" },
    { label: "Installation Tasks", key: "installations", filename: "vendor-installations.csv" },
    { label: "QC Inspections", key: "qcInspections", filename: "vendor-qc.csv" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Reports &amp; CSV Export</h1>
          <p className="text-sm text-slate-500">Live exports queried directly from Supabase.</p>
        </div>
        <Button type="button" variant="outline" size="sm" isLoading={refreshing} loadingText="Refreshing..." onClick={() => void loadData(true)} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const rows = data?.[c.key] ?? [];
          return (
            <div key={c.key} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{c.label}</p>
                <p className="mt-1 font-display text-3xl font-bold text-slate-900">{rows.length}</p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={rows.length === 0}
                onClick={() => downloadCsv(c.filename, rows)}
                leftIcon={<Download className="h-3.5 w-3.5" />}
              >
                Export CSV
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
