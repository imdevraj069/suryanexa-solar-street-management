"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ClipboardCheck, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";

interface QcRow {
  id: string;
  survey_id: string;
  status: string;
  notes: string | null;
  created_at: string;
  survey: { pole_id: string; village_name: string | null } | null;
}

export default function VendorQcPage() {
  const [rows, setRows] = useState<QcRow[]>([]);
  const [totalSurveys, setTotalSurveys] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch("/api/vendor/ops?section=qc", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load QC inspections");
      setRows((json.inspections ?? []) as QcRow[]);
      setTotalSurveys(Number(json.totalSurveys ?? 0));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load QC inspections");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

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
          <h1 className="font-display text-2xl font-bold text-slate-900">QC Inspections</h1>
          <p className="text-sm text-slate-500">
            Admin quality-check outcomes across your {totalSurveys} assigned project site(s).
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" isLoading={refreshing} loadingText="Refreshing..." onClick={() => void loadData(true)} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
          Refresh
        </Button>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
          <ClipboardCheck className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-2 font-display text-base font-bold text-slate-900">No QC inspections logged yet</p>
          <p className="mt-1 text-xs text-slate-500">
            QC records logged by Admin will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-3 font-bold">Site / Pole</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold">Notes</th>
                  <th className="px-4 py-3 font-bold">Logged At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {r.survey?.pole_id || r.survey_id}
                      {r.survey?.village_name ? ` · ${r.survey.village_name}` : ""}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-sky-100 px-2.5 py-0.5 font-bold uppercase text-sky-800">
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{r.notes || "—"}</td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(r.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
