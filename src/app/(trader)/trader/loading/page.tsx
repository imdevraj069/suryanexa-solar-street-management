"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  ClipboardCheck,
  PackageCheck,
  Plus,
  RefreshCw,
  Send,
  Truck,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";

interface ConsignmentItemRow {
  id: string;
  item_name: string;
  unit: string;
  requested_qty: number;
  loaded_qty: number;
}

interface TripAllocRow {
  id: string;
  consignment_item_id: string;
  allocated_qty: number;
  loaded_qty: number;
}

interface TripRow {
  id: string;
  vehicle_number: string;
  vehicle_label: string | null;
  status: string;
  driver_id: string | null;
  trip_item_allocations: TripAllocRow[];
}

interface LoadingTaskRow {
  id: string;
  consignment_id: string;
  assigned_to: string | null;
  title: string;
  status: string;
  loaded_qty: number | null;
  drive_file_id: string | null;
  remarks: string | null;
  vehicle_label: string | null;
  trip_id: string | null;
  consignment_item_id: string | null;
}

interface ConsignmentRow {
  id: string;
  consignment_number: string;
  status: string;
  vehicle_number: string | null;
  project_manager_id: string | null;
  trader_approved_by: string | null;
  trader_approved_at: string | null;
  supply_packages: {
    id: string;
    projects: { id: string; name: string; code: string } | null;
  } | null;
  consignment_items: ConsignmentItemRow[];
  trips: TripRow[];
  loading_tasks: LoadingTaskRow[];
}

interface OrgMember {
  user_id: string;
  org_role: "owner" | "manager" | "staff";
  profiles: { id: string; full_name: string | null; email: string | null } | null;
}

interface LoadingPayload {
  currentUserId: string;
  orgRole: "owner" | "manager" | "staff";
  consignments: ConsignmentRow[];
  members: OrgMember[];
}

export default function TraderLoadingPage() {
  const [data, setData] = useState<LoadingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Per-consignment vehicle split form state
  const [vehicleLabel, setVehicleLabel] = useState<Record<string, string>>({});
  const [vehicleNumber, setVehicleNumber] = useState<Record<string, string>>({});
  const [splitQty, setSplitQty] = useState<Record<string, Record<string, number>>>({});

  // Per-consignment task delegation form state
  const [taskTitle, setTaskTitle] = useState<Record<string, string>>({});
  const [taskAssignee, setTaskAssignee] = useState<Record<string, string>>({});
  const [taskTripId, setTaskTripId] = useState<Record<string, string>>({});
  const [taskItemId, setTaskItemId] = useState<Record<string, string>>({});

  // Per-task employee submission state
  const [empLoadedQty, setEmpLoadedQty] = useState<Record<string, number>>({});
  const [empDriveId, setEmpDriveId] = useState<Record<string, string>>({});
  const [empRemarks, setEmpRemarks] = useState<Record<string, string>>({});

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

  const membersById = new Map<string, OrgMember>();
  for (const m of data?.members ?? []) {
    membersById.set(m.user_id, m);
  }

  const isOwner = data?.orgRole === "owner";
  const isStaffOnly = data?.orgRole === "staff";

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-sans text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Warehouse Loading &amp; Delegation
            </p>
            <h1 className="font-display text-2xl font-bold text-zinc-900">
              PM Splits, Employee Tasks &amp; Trader Approval
            </h1>
            <p className="mt-1 font-sans text-sm text-zinc-600">
              Split items across vehicles, delegate loading tasks to employees, and give one final Trader approval.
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
          const canManagePm = isOwner || data?.orgRole === "manager" || c.project_manager_id === data?.currentUserId;
          const visibleTasks = isStaffOnly
            ? c.loading_tasks.filter((t) => t.assigned_to === data?.currentUserId)
            : c.loading_tasks;

          const allocatedByItem = new Map<string, number>();
          for (const tr of c.trips) {
            if (tr.status === "aborted") continue;
            for (const al of tr.trip_item_allocations) {
              allocatedByItem.set(
                al.consignment_item_id,
                (allocatedByItem.get(al.consignment_item_id) ?? 0) + al.allocated_qty
              );
            }
          }

          return (
            <section
              key={c.id}
              className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm space-y-5"
            >
              {/* Header */}
              <div className="flex flex-col gap-3 border-b border-zinc-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg font-bold text-zinc-900">
                      {c.consignment_number}
                    </h2>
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
                    {c.trader_approved_at ? " · Trader Final Approved" : ""}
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

                  {canManagePm && c.status !== "cleared" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === `submit-${c.id}`}
                      onClick={() =>
                        void postAction(
                          { action: "pm_submit_loading", consignment_id: c.id },
                          `submit-${c.id}`,
                          "Loading submitted for Trader Owner approval"
                        )
                      }
                      leftIcon={<Send className="h-3.5 w-3.5" />}
                    >
                      PM Submit Loading
                    </Button>
                  )}

                  {isOwner && c.status === "submitted" && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={busyId === `approve-${c.id}`}
                      onClick={() =>
                        void postAction(
                          { action: "trader_approve_loading", consignment_id: c.id },
                          `approve-${c.id}`,
                          "Trader Owner final loading approval recorded"
                        )
                      }
                      leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                    >
                      Trader Final Approve
                    </Button>
                  )}
                </div>
              </div>

              {/* Vehicle Splits */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-zinc-800">
                  <Truck className="h-4 w-4 text-emerald-600" />
                  Vehicle Allocations ({c.trips.length})
                </div>

                {c.trips.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {c.trips.map((tr) => (
                      <div key={tr.id} className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5">
                        <div className="flex items-center justify-between">
                          <span className="font-display text-sm font-bold text-zinc-900">
                            {tr.vehicle_label || tr.vehicle_number}
                          </span>
                          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold uppercase text-zinc-700 border border-zinc-200">
                            {tr.status}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 mt-0.5">Reg: {tr.vehicle_number}</p>
                        <ul className="mt-2 space-y-1 text-xs text-zinc-700">
                          {tr.trip_item_allocations.map((al) => {
                            const item = c.consignment_items.find((i) => i.id === al.consignment_item_id);
                            return (
                              <li key={al.id} className="flex justify-between">
                                <span>{item?.item_name || al.consignment_item_id}</span>
                                <span className="font-semibold">
                                  {al.loaded_qty}/{al.allocated_qty} {item?.unit || "Nos"}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}

                {canManagePm && c.consignment_items.length > 0 && c.status !== "cleared" && (
                  <div className="rounded-2xl border border-dashed border-zinc-300 p-4 space-y-3">
                    <p className="text-xs font-semibold text-zinc-700">
                      Add Vehicle Split (DB blocks over-allocation beyond requested qty)
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        placeholder="Vehicle Label (e.g. Truck 1)"
                        value={vehicleLabel[c.id] || ""}
                        onChange={(e) => setVehicleLabel((p) => ({ ...p, [c.id]: e.target.value }))}
                        className="rounded-xl border border-zinc-300 px-3 py-1.5 text-xs"
                      />
                      <input
                        placeholder="Vehicle Number (e.g. UP70-AB-1001)"
                        value={vehicleNumber[c.id] || ""}
                        onChange={(e) => setVehicleNumber((p) => ({ ...p, [c.id]: e.target.value }))}
                        className="rounded-xl border border-zinc-300 px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {c.consignment_items.map((item) => {
                        const already = allocatedByItem.get(item.id) ?? 0;
                        const remaining = Math.max(0, item.requested_qty - already);
                        return (
                          <div key={item.id} className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-xs">
                            <p className="font-semibold text-zinc-800">{item.item_name}</p>
                            <p className="text-[11px] text-zinc-500">
                              Remaining: {remaining} / {item.requested_qty} {item.unit}
                            </p>
                            <input
                              type="number"
                              min={0}
                              placeholder="Alloc qty"
                              value={splitQty[c.id]?.[item.id] ?? ""}
                              onChange={(e) =>
                                setSplitQty((p) => ({
                                  ...p,
                                  [c.id]: {
                                    ...(p[c.id] ?? {}),
                                    [item.id]: Number(e.target.value) || 0,
                                  },
                                }))
                              }
                              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs"
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === `split-${c.id}`}
                        onClick={() => {
                          const allocs = Object.entries(splitQty[c.id] ?? {})
                            .filter(([, qty]) => qty > 0)
                            .map(([consignment_item_id, allocated_qty]) => ({
                              consignment_item_id,
                              allocated_qty,
                            }));
                          void postAction(
                            {
                              action: "create_vehicle_split",
                              consignment_id: c.id,
                              vehicle_label: vehicleLabel[c.id] || "Truck 1",
                              vehicle_number: vehicleNumber[c.id] || `PENDING-${c.trips.length + 1}`,
                              allocations: allocs,
                            },
                            `split-${c.id}`,
                            "Vehicle allocation saved"
                          );
                        }}
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                      >
                        Create Vehicle Split
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Delegated Loading Tasks */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-zinc-800">
                  <PackageCheck className="h-4 w-4 text-sky-600" />
                  Delegated Loading Tasks ({visibleTasks.length})
                </div>

                <div className="space-y-2">
                  {visibleTasks.map((t) => {
                    const assignee = t.assigned_to ? membersById.get(t.assigned_to) : null;
                    const isMine = t.assigned_to === data?.currentUserId;
                    const canSubmitTask = (isMine || canManagePm) && t.status !== "verified";
                    return (
                      <div
                        key={t.id}
                        className="rounded-2xl border border-zinc-200 p-3.5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-zinc-900">{t.title}</span>
                            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-zinc-700">
                              {t.status}
                            </span>
                            {t.vehicle_label && (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                {t.vehicle_label}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            Assigned to:{" "}
                            {assignee?.profiles?.full_name || assignee?.profiles?.email || "Unassigned"}
                            {t.loaded_qty !== null ? ` · Loaded Qty: ${t.loaded_qty}` : ""}
                            {t.remarks ? ` · Remarks: ${t.remarks}` : ""}
                          </p>
                        </div>

                        {canSubmitTask && (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              placeholder="Loaded qty"
                              value={empLoadedQty[t.id] ?? t.loaded_qty ?? ""}
                              onChange={(e) =>
                                setEmpLoadedQty((p) => ({ ...p, [t.id]: Number(e.target.value) }))
                              }
                              className="w-24 rounded-lg border border-zinc-300 px-2 py-1 text-xs"
                            />
                            <input
                              placeholder="Drive proof ID (optional)"
                              value={empDriveId[t.id] ?? t.drive_file_id ?? ""}
                              onChange={(e) =>
                                setEmpDriveId((p) => ({ ...p, [t.id]: e.target.value }))
                              }
                              className="w-36 rounded-lg border border-zinc-300 px-2 py-1 text-xs"
                            />
                            <input
                              placeholder="Remarks"
                              value={empRemarks[t.id] ?? t.remarks ?? ""}
                              onChange={(e) =>
                                setEmpRemarks((p) => ({ ...p, [t.id]: e.target.value }))
                              }
                              className="w-36 rounded-lg border border-zinc-300 px-2 py-1 text-xs"
                            />
                            <Button
                              type="button"
                              size="sm"
                              disabled={busyId === `task-${t.id}`}
                              onClick={() =>
                                void postAction(
                                  {
                                    action: "submit_employee_loading",
                                    task_id: t.id,
                                    loaded_qty: empLoadedQty[t.id] ?? t.loaded_qty ?? 0,
                                    drive_file_id: empDriveId[t.id] ?? t.drive_file_id ?? null,
                                    remarks: empRemarks[t.id] ?? t.remarks ?? null,
                                  },
                                  `task-${t.id}`,
                                  "Loading task marked loaded"
                                )
                              }
                              leftIcon={<ClipboardCheck className="h-3.5 w-3.5" />}
                            >
                              Mark Loaded
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {canManagePm && c.status !== "cleared" && (
                  <div className="rounded-2xl border border-dashed border-zinc-300 p-4 grid grid-cols-1 gap-2 sm:grid-cols-5">
                    <input
                      placeholder="Task title (e.g. Load 120 panels)"
                      value={taskTitle[c.id] || ""}
                      onChange={(e) => setTaskTitle((p) => ({ ...p, [c.id]: e.target.value }))}
                      className="rounded-xl border border-zinc-300 px-3 py-1.5 text-xs sm:col-span-2"
                    />
                    <select
                      value={taskAssignee[c.id] || ""}
                      onChange={(e) => setTaskAssignee((p) => ({ ...p, [c.id]: e.target.value }))}
                      className="rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs"
                    >
                      <option value="">Select Employee...</option>
                      {(data?.members ?? []).map((m) => (
                        <option key={m.user_id} value={m.user_id}>
                          {m.profiles?.full_name || m.profiles?.email} ({m.org_role})
                        </option>
                      ))}
                    </select>
                    <select
                      value={taskTripId[c.id] || ""}
                      onChange={(e) => setTaskTripId((p) => ({ ...p, [c.id]: e.target.value }))}
                      className="rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs"
                    >
                      <option value="">Vehicle (optional)...</option>
                      {c.trips.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.vehicle_label || tr.vehicle_number}
                        </option>
                      ))}
                    </select>
                    <div className="flex gap-2">
                      <select
                        value={taskItemId[c.id] || ""}
                        onChange={(e) => setTaskItemId((p) => ({ ...p, [c.id]: e.target.value }))}
                        className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="">Item (opt)...</option>
                        {c.consignment_items.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.item_name}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === `addtask-${c.id}` || !taskAssignee[c.id]}
                        onClick={() => {
                          const selectedTrip = c.trips.find((tr) => tr.id === taskTripId[c.id]);
                          void postAction(
                            {
                              action: "create_loading_task",
                              consignment_id: c.id,
                              assigned_to: taskAssignee[c.id],
                              trip_id: taskTripId[c.id] || null,
                              vehicle_label:
                                selectedTrip?.vehicle_label || selectedTrip?.vehicle_number || null,
                              consignment_item_id: taskItemId[c.id] || null,
                              title: taskTitle[c.id] || "Warehouse Loading Task",
                            },
                            `addtask-${c.id}`,
                            "Loading task delegated"
                          );
                        }}
                        leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                      >
                        Assign
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
