"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Wallet } from "lucide-react";
import type { PaymentMilestone } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { CardSkeleton } from "@/components/ui/Skeleton";
import {
  vendorPortalService,
  type VendorScorecard,
} from "@/services/vendor/vendorPortalService";

export default function VendorPaymentsPage() {
  const [milestones, setMilestones] = useState<PaymentMilestone[]>([]);
  const [scorecard, setScorecard] = useState<VendorScorecard | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await vendorPortalService.listPayments();
      setMilestones(res.milestones);
      setScorecard(res.scorecard);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load payments.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => void load(), 0);
    return () => clearTimeout(id);
  }, [load]);

  if (loading || !scorecard) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
          Payments & Performance
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Read-only payment milestone tracker and vendor fulfilment scorecard.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium text-zinc-500">On-Time Dispatch</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-emerald-700">
            {scorecard.onTimeDispatchPct}%
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium text-zinc-500">Resubmission Rate</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-zinc-950">
            {scorecard.resubmissionRatePct}%
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium text-zinc-500">Mismatch Rate</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-amber-700">
            {scorecard.mismatchRatePct}%
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium text-zinc-500">Avg Response Time</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-zinc-950">
            {scorecard.avgResponseHours}h
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="mb-3 font-display text-base font-bold text-zinc-950">
          On-Time Dispatch Trend (%)
        </h2>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={scorecard.trend}>
              <XAxis dataKey="month" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis domain={[0, 100]} fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip />
              <Bar dataKey="onTimePct" fill="#059669" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-zinc-950">
          <Wallet className="h-4 w-4 text-emerald-600" />
          Payment Milestones ({milestones.length})
        </h2>
        {milestones.length === 0 ? (
          <p className="text-sm text-zinc-500">
            Payment milestones will appear here once consignments are linked and verified.
          </p>
        ) : (
          <div className="space-y-2.5">
            {milestones.map((m) => (
              <div
                key={m.id}
                className="flex flex-col gap-2 rounded-xl border border-zinc-100 bg-zinc-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-bold text-zinc-900">
                    {m.consignmentId} · {m.eligibilityReason}
                  </p>
                  <p className="text-xs text-zinc-500">
                    {m.referenceNumber ? `Ref: ${m.referenceNumber}` : "Awaiting Surya Sangam release"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-display text-base font-extrabold text-zinc-950">
                    ₹{m.amountInr.toLocaleString("en-IN")}
                  </span>
                  <Badge
                    variant={
                      m.status === "RELEASED"
                        ? "green"
                        : m.status === "ELIGIBLE"
                          ? "amber"
                          : "zinc"
                    }
                  >
                    {m.status}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
