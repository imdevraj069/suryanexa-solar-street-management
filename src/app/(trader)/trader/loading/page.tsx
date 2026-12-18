"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowRight, RefreshCw, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";
import {
  ShipmentLoadingBoard,
  type ConsignmentItemMapRow,
  type LoadingTaskItem,
  type OrgMemberOption,
  type ShipmentTripRow,
} from "@/features/trader/components/ShipmentLoadingBoard";

interface ConsignmentRow {
  id: string;
  consignment_number: string;
  status: string;
  vehicle_number: string | null;
  project_manager_id: string | null;
  supply_packages: {
    id: string;
    projects: { id: string; name: string; code: string } | null;
  } | null;
  consignment_items: ConsignmentItemMapRow[];
  consignment_steps?: Array<{ step_key: string; status: string }>;
  trips: ShipmentTripRow[];
  loading_tasks: LoadingTaskItem[];
}

interface LoadingPayload {
  currentUserId: string;
  orgRole: "owner" | "manager" | "staff";
  consignments: ConsignmentRow[];
  members: OrgMemberOption[];
}

export default function TraderLoadingPage() {
  const [data, setData] = useState<LoadingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/trader/loading", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load loading workspace");
      setData(json as LoadingPayload);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load workspace");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const postAction = async (payload: Record<string, unknown>, key: string, okMsg: string) => {
    setBusyId(key);
    try {
      const res = await fetch("/api/trader/loading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Operation failed");
      toast.success(okMsg);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  const membersById = new Map<string, OrgMemberOption>();
  for (const m of data?.members ?? []) {
    membersById.set(m.user_id, m);
  }

  const isOwner = data?.orgRole === "owner";

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-sans text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Warehouse Loading &amp; Video Verification
            </p>
            <h1 className="font-display text-2xl font-bold text-zinc-900">
              Shipment Loading Tasks &amp; Delegation
            </h1>
            <p className="mt-1 font-sans text-sm text-zinc-600">
              Synchronized with each consignment&apos;s Shipments step. Delegate loading to staff, check item quantities per vehicle, and record loading video.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadData}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        </div>
      </section>

      {(data?.consignments ?? []).length === 0 ? (
        <div className="rounded-3xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">
          No consignments found for your Trader organization yet.
        </div>
      ) : (
        (data?.consignments ?? []).map((c) => {
          const steps = c.consignment_steps ?? [];
          const shipStep = steps.find((s) => s.step_key === "shipments");
          const needsShipmentSetup = Boolean(shipStep && shipStep.status !== "completed");
          const allStepsDone = steps.length > 0 && steps.every((s) => s.status === "completed");
          const canManage =
            isOwner || data?.orgRole === "manager" || c.project_manager_id === data?.currentUserId;

          return (
            <section
              key={c.id}
              className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm space-y-5"
            >
              <div className="flex flex-col gap-3 border-b border-zinc-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/trader/consignments/${c.consignment_number}`}
                      className="font-display text-lg font-bold text-zinc-900 hover:text-emerald-700"
                    >
                      {c.consignment_number}
                    </Link>
                    <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-zinc-700">
                      {c.status}
                    </span>
                    {c.supply_packages?.projects && (
                      <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                        {c.supply_packages.projects.name}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    PM:{" "}
                    {c.project_manager_id
                      ? membersById.get(c.project_manager_id)?.profiles?.full_name ||
                        membersById.get(c.project_manager_id)?.profiles?.email ||
                        c.project_manager_id
                      : "Unassigned"}
                    {" · "}
                    Shipments: {c.trips.length}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isOwner && (
                    <select
                      value={c.project_manager_id || ""}
                      onChange={(e) =>
                        void postAction(
                          {
                            action: "assign_pm",
                            consignment_id: c.id,
                            project_manager_id: e.target.value || null,
                          },
                          `pm-${c.id}`,
                          "Project Manager updated"
                        )
                      }
                      className="rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium"
                    >
                      <option value="">Assign PM...</option>
                      {(data?.members ?? [])
                        .filter((m) => m.org_role === "manager" || m.org_role === "owner")
                        .map((m) => (
                          <option key={m.user_id} value={m.user_id}>
                            {m.profiles?.full_name || m.profiles?.email} ({m.org_role})
                          </option>
                        ))}
                    </select>
                  )}

                  <Link href={`/trader/consignments/${c.consignment_number}`}>
                    <Button type="button" size="sm" variant="outline" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                      Open Steps
                    </Button>
                  </Link>

                  {canManage &&
                    ["in_progress", "resubmission_requested"].includes(c.status) &&
                    allStepsDone && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === `sub-${c.id}`}
                        onClick={() =>
                          void postAction(
                            { action: "submit_consignment", consignment_id: c.id },
                            `sub-${c.id}`,
                            "Consignment submitted for Admin Dispatch Verification"
                          )
                        }
                        leftIcon={<Send className="h-3.5 w-3.5" />}
                      >
                        Submit for Verification
                      </Button>
                    )}
                </div>
              </div>

              {needsShipmentSetup ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-amber-950">
                  <span>
                    Complete <strong>Step 2 (Shipments, Vehicles &amp; Drivers)</strong> on this consignment first so loading tasks reflect exact vehicle splits and driver allocations.
                  </span>
                  <Link href={`/trader/consignments/${c.consignment_number}?step=shipments`}>
                    <Button type="button" size="sm" variant="secondary">
                      Configure Shipments
                    </Button>
                  </Link>
                </div>
              ) : (
                <ShipmentLoadingBoard
                  consignmentId={c.id}
                  consignmentNumber={c.consignment_number}
                  consignmentStatus={c.status}
                  trips={c.trips}
                  items={c.consignment_items}
                  tasks={c.loading_tasks}
                  members={data?.members ?? []}
                  currentUserId={data?.currentUserId || ""}
                  orgRole={data?.orgRole || "staff"}
                  projectManagerId={c.project_manager_id}
                  onUpdated={() => void loadData()}
                />
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
