"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  Lock,
  Send,
  UserCheck,
} from "lucide-react";
import type { ConsignmentItem, Driver, EWayBill, LoadingProof, Vehicle } from "@/types";
import { Button } from "@/components/ui/Button";
import {
  Step2Shipments,
  type ConsignmentItemLite,
  type ExistingTripRecord,
  type ProvisionedDriverOption,
} from "./Step2Shipments";
import {
  ShipmentLoadingBoard,
  type ConsignmentItemMapRow,
  type LoadingTaskItem,
  type OrgMemberOption,
  type ShipmentTripRow,
} from "./ShipmentLoadingBoard";
import {
  DispatchChecklistUploader,
  type DispatchChecklistEntry,
  type ProjectChecklistItem,
} from "./DispatchChecklistUploader";
import { Step2EWayBill } from "./wizard/Step2EWayBill";
import { Step3Driver } from "./wizard/Step3Driver";
import { Step4Vehicle } from "./wizard/Step4Vehicle";
import { Step5LoadingVideo } from "./wizard/Step5LoadingVideo";

interface StepRow {
  id: string;
  consignment_id: string;
  step_key:
    | "products"
    | "shipments"
    | "loading"
    | "checklist"
    | "eway_bill"
    | "driver"
    | "vehicle"
    | "loading_video";
  step_label: string;
  status: "pending" | "in_progress" | "completed";
  assigned_to: string | null;
  completed_by: string | null;
  completed_at: string | null;
  step_data: Record<string, unknown>;
}

interface Props {
  consignmentIdOrNumber: string;
  onUpdated?: () => void;
}

export function ConsignmentStepsWorkspace({ consignmentIdOrNumber, onUpdated }: Props) {
  const searchParams = useSearchParams();
  const initialStep = searchParams.get("step");

  const [loading, setLoading] = useState(true);
  const [consignmentUuid, setConsignmentUuid] = useState<string | null>(null);
  const [consignmentNumber, setConsignmentNumber] = useState<string>("");
  const [consStatus, setConsStatus] = useState<string>("in_progress");
  const [dispatchChecklist, setDispatchChecklist] = useState<DispatchChecklistEntry[]>([]);
  const [projectChecklistConfig, setProjectChecklistConfig] = useState<ProjectChecklistItem[]>([]);
  const [projectManagerId, setProjectManagerId] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [orgRole, setOrgRole] = useState<"owner" | "manager" | "staff">("staff");
  const [steps, setSteps] = useState<StepRow[]>([]);
  const [members, setMembers] = useState<OrgMemberOption[]>([]);
  const [drivers, setDrivers] = useState<ProvisionedDriverOption[]>([]);
  const [consItems, setConsItems] = useState<ConsignmentItemLite[]>([]);
  const [trips, setTrips] = useState<ExistingTripRecord[]>([]);
  const [loadingTasks, setLoadingTasks] = useState<LoadingTaskItem[]>([]);
  const [activeStepKey, setActiveStepKey] = useState<string | null>(initialStep);
  const [busy, setBusy] = useState(false);
  const [productEdits, setProductEdits] = useState<
    Record<string, { item_name: string; unit: string; requested_qty: number }>
  >({});

  // E-Way Bill optional per-shipment selector
  const [ewayTargetTripId, setEwayTargetTripId] = useState<string>("");
  const [ewayVal, setEwayVal] = useState<Partial<EWayBill>>({});

  // Legacy editors for old pre-unified consignments
  const [driverVal, setDriverVal] = useState<Partial<Driver>>({});
  const [vehicleVal, setVehicleVal] = useState<Partial<Vehicle>>({});
  const [loadingVal, setLoadingVal] = useState<LoadingProof | undefined>(undefined);
  const [stepItems, setStepItems] = useState<ConsignmentItem[]>([]);

  const loadSteps = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/trader/consignments?consignmentId=${encodeURIComponent(consignmentIdOrNumber)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const json = await res.json();
      if (json.consignment) {
        setConsignmentUuid(json.consignment.id);
        setConsignmentNumber(json.consignment.consignment_number || "");
        setConsStatus(json.consignment.status);
        setDispatchChecklist(
          Array.isArray(json.consignment.dispatch_checklist)
            ? (json.consignment.dispatch_checklist as DispatchChecklistEntry[])
            : []
        );
        const projCfg = json.consignment.supply_packages?.projects?.dispatch_checklist_config;
        setProjectChecklistConfig(
          Array.isArray(projCfg) ? (projCfg as ProjectChecklistItem[]) : []
        );
        setProjectManagerId(json.consignment.project_manager_id || null);
        setCurrentUserId(json.currentUserId || "");
        setOrgRole(json.orgRole || "staff");
        setMembers(json.members || []);
        setDrivers(json.drivers || []);
        setConsItems((json.consignment.consignment_items || []) as ConsignmentItemLite[]);
        setTrips((json.consignment.trips || []) as ExistingTripRecord[]);
        setLoadingTasks((json.consignment.loading_tasks || []) as LoadingTaskItem[]);

        const STEP_ORDER: Record<string, number> = {
          products: 1,
          shipments: 2,
          loading: 3,
          checklist: 4,
          eway_bill: 5,
          driver: 6,
          vehicle: 7,
          loading_video: 8,
        };
        const stepList = [...((json.steps || []) as StepRow[])].sort(
          (a, b) => (STEP_ORDER[a.step_key] ?? 99) - (STEP_ORDER[b.step_key] ?? 99)
        );
        setSteps(stepList);

        const ewayStep = stepList.find((s) => s.step_key === "eway_bill");
        const drvStep = stepList.find((s) => s.step_key === "driver");
        const vehStep = stepList.find((s) => s.step_key === "vehicle");
        const loadStep = stepList.find((s) => s.step_key === "loading_video");
        if (ewayStep?.step_data) {
          const sd = ewayStep.step_data as Record<string, unknown>;
          const firstBill = Array.isArray(sd.ewayBills)
            ? (sd.ewayBills[0] as Partial<EWayBill>)
            : (sd as Partial<EWayBill>);
          setEwayVal(firstBill || {});
        }
        if (drvStep?.step_data) setDriverVal(drvStep.step_data as Partial<Driver>);
        if (vehStep?.step_data) setVehicleVal(vehStep.step_data as Partial<Vehicle>);
        if (loadStep?.step_data && Object.keys(loadStep.step_data).length > 0) {
          setLoadingVal(loadStep.step_data as unknown as LoadingProof);
        }

        const rawItems = (json.consignment.consignment_items || []) as Array<Record<string, unknown>>;
        setStepItems(
          rawItems.map((it) => ({
            productId: String(it.product_id || it.id),
            productName: String(it.item_name),
            category: "Solar Panel",
            brand: "",
            modelSpec: "",
            unit: String(it.unit || "Nos"),
            serialTracking: false,
            plannedQuantity: Number(it.requested_qty ?? 0),
            serialNumbers: [],
            loadedQuantity: Number(it.loaded_qty ?? it.requested_qty ?? 0),
          }))
        );
      }
    } finally {
      setLoading(false);
    }
  }, [consignmentIdOrNumber]);

  useEffect(() => {
    void loadSteps();
  }, [loadSteps]);

  if (loading || !consignmentUuid || steps.length === 0) {
    return null;
  }

  const canAssign =
    orgRole === "owner" || orgRole === "manager" || projectManagerId === currentUserId;
  const stepOrder = [
    "products",
    "shipments",
    "loading",
    "checklist",
    "eway_bill",
    "driver",
    "vehicle",
    "loading_video",
  ];
  const orderedSteps = [...steps].sort(
    (a, b) => stepOrder.indexOf(a.step_key) - stepOrder.indexOf(b.step_key)
  );

  const shipmentsStep = orderedSteps.find((s) => s.step_key === "shipments");
  const shipmentsReady = !shipmentsStep || shipmentsStep.status === "completed";

  const handleAssignStep = async (stepKey: StepRow["step_key"], userId: string | null) => {
    setBusy(true);
    try {
      const res = await fetch("/api/trader/consignments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign_step",
          consignment_id: consignmentUuid,
          step_key: stepKey,
          assigned_to: userId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to assign step");
      toast.success("Step assignment updated");
      await loadSteps();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to assign step");
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteStep = async (
    stepKey: "eway_bill" | "driver" | "vehicle" | "loading_video",
    stepData: Record<string, unknown>
  ) => {
    setBusy(true);
    try {
      const res = await fetch("/api/trader/consignments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "complete_step",
          consignment_id: consignmentUuid,
          step_key: stepKey,
          step_data: stepData,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save step");
      toast.success(`Step "${stepKey.replace("_", " ")}" completed!`);
      setActiveStepKey(null);
      await loadSteps();
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save step");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitConsignment = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/trader/consignments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_consignment",
          consignment_id: consignmentUuid,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to submit consignment");
      toast.success("Consignment submitted for Admin Dispatch Verification!");
      await loadSteps();
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit consignment");
    } finally {
      setBusy(false);
    }
  };

  const allCompleted = orderedSteps.every((s) => s.status === "completed");
  const isEditable = ["in_progress", "resubmission_requested"].includes(consStatus);

  return (
    <section className="rounded-3xl border border-zinc-200/90 bg-white p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-100 pb-4">
        <div>
          <p className="font-sans text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Sequential Consignment Workflow
          </p>
          <h2 className="font-display text-lg font-bold text-zinc-950">
            Consignment Execution Steps
          </h2>
          <p className="text-xs text-zinc-500">
            Define shipments &amp; drivers first, then delegate loading &amp; video capture per shipment across Web or Flutter, and attach E-Way Bill.
          </p>
        </div>

        {isEditable && (
          <Button
            type="button"
            size="sm"
            disabled={busy || !allCompleted}
            onClick={() => void handleSubmitConsignment()}
            leftIcon={<Send className="h-3.5 w-3.5" />}
          >
            {allCompleted ? "Submit for Admin Verification" : "Complete All Steps to Submit"}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {orderedSteps.map((step, idx) => {
          const assignee = members.find((m) => m.user_id === step.assigned_to);
          const isDone = step.status === "completed";
          const isOpen = activeStepKey === step.step_key;
          const prevStep = idx > 0 ? orderedSteps[idx - 1] : null;
          const isLocked =
            step.step_key === "eway_bill"
              ? false // TEMP: unlocked per urgent request (revert to sequential check later)
              : Boolean(prevStep && prevStep.status !== "completed");

          return (
            <div
              key={step.id}
              className={`rounded-2xl border p-4 space-y-3 transition ${
                isDone
                  ? "border-emerald-200 bg-emerald-50/40"
                  : isLocked
                  ? "border-zinc-200 bg-zinc-100/70 opacity-80"
                  : "border-zinc-200 bg-zinc-50/50"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    {isDone ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : isLocked ? (
                      <Lock className="h-4 w-4 text-zinc-400 shrink-0" />
                    ) : (
                      <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                    )}
                    <span className="font-display text-sm font-bold text-zinc-900">
                      {step.step_label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    {isLocked ? (
                      `Unlocks after ${prevStep?.step_label || "previous step"} is completed`
                    ) : (
                      <>
                        Assigned:{" "}
                        <strong>
                          {assignee?.profiles?.full_name ||
                            assignee?.profiles?.email ||
                            "Anyone in Org"}
                        </strong>
                      </>
                    )}
                  </p>
                </div>

                {isEditable && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={isLocked}
                    variant={isOpen ? "outline" : "secondary"}
                    onClick={() => {
                      if (!isOpen && step.step_key === "products") {
                        const initial: Record<
                          string,
                          { item_name: string; unit: string; requested_qty: number }
                        > = {};
                        for (const it of consItems) {
                          initial[it.id] = {
                            item_name: it.item_name,
                            unit: it.unit || "Nos",
                            requested_qty: Number(it.requested_qty || 1),
                          };
                        }
                        setProductEdits(initial);
                      }
                      setActiveStepKey(isOpen ? null : step.step_key);
                    }}
                  >
                    {isOpen ? "Close" : isDone ? "Edit Step" : "Open Step"}
                  </Button>
                )}
              </div>

              {canAssign && step.step_key !== "products" && isEditable && (
                <div className="flex items-center gap-2">
                  <UserCheck className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                  <select
                    disabled={busy}
                    value={step.assigned_to || ""}
                    onChange={(e) =>
                      void handleAssignStep(step.step_key, e.target.value || null)
                    }
                    className="w-full rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Unassigned (Any team member)</option>
                    {members.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.profiles?.full_name || m.profiles?.email} ({m.org_role})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Step 1: Inline Edit Products & Quantities */}
      {activeStepKey === "products" && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-zinc-950">
                Edit Products &amp; Quantities
              </h3>
              <p className="text-xs text-zinc-500">
                Update product names, units, or requested quantities before submitting for dispatch.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setActiveStepKey(null)}
            >
              Close
            </Button>
          </div>

          <div className="space-y-3">
            {consItems.map((it) => {
              const edit = productEdits[it.id] ?? {
                item_name: it.item_name,
                unit: it.unit || "Nos",
                requested_qty: Number(it.requested_qty || 1),
              };
              return (
                <div
                  key={it.id}
                  className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 sm:grid-cols-12"
                >
                  <div className="sm:col-span-6">
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-600">
                      Product Name
                    </label>
                    <input
                      value={edit.item_name}
                      onChange={(e) =>
                        setProductEdits((p) => ({
                          ...p,
                          [it.id]: { ...edit, item_name: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-600">
                      Unit
                    </label>
                    <input
                      value={edit.unit}
                      onChange={(e) =>
                        setProductEdits((p) => ({
                          ...p,
                          [it.id]: { ...edit, unit: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-600">
                      Requested Qty
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={edit.requested_qty}
                      onChange={(e) =>
                        setProductEdits((p) => ({
                          ...p,
                          [it.id]: {
                            ...edit,
                            requested_qty: Math.max(1, Number(e.target.value) || 1),
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setActiveStepKey(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              isLoading={busy}
              loadingText="Saving..."
              onClick={async () => {
                if (!consignmentUuid) return;
                setBusy(true);
                try {
                  const payload = consItems.map((it) => {
                    const e = productEdits[it.id] ?? {
                      item_name: it.item_name,
                      unit: it.unit || "Nos",
                      requested_qty: Number(it.requested_qty || 1),
                    };
                    return { id: it.id, ...e };
                  });
                  const res = await fetch("/api/trader/consignments", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "update_items",
                      consignment_id: consignmentUuid,
                      items: payload,
                    }),
                  });
                  const json = await res.json();
                  if (!res.ok) throw new Error(json.error || "Failed to update products");
                  toast.success("Consignment products updated");
                  setActiveStepKey(null);
                  await loadSteps();
                  onUpdated?.();
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Update failed");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Save Products
            </Button>
          </div>
        </div>
      )}

      {/* Unified Step 2: Shipments, Item Split, Vehicle & Driver */}
      {activeStepKey === "shipments" && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <Step2Shipments
            consignmentId={consignmentUuid}
            items={consItems}
            existingTrips={trips}
            drivers={drivers}
            onCancel={() => setActiveStepKey(null)}
            onSaved={() => {
              setActiveStepKey("loading");
              void loadSteps();
              onUpdated?.();
            }}
          />
        </div>
      )}

      {/* Unified Step 3: Per-Shipment Loading Assignment, Item Match & Video */}
      {activeStepKey === "loading" && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-zinc-950">
                Warehouse Loading &amp; Video Capture
              </h3>
              <p className="text-xs text-zinc-500">
                Assign tasks per shipment, check loaded item quantities, and record/upload loading video.
              </p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => setActiveStepKey(null)}>
              Close
            </Button>
          </div>
            <ShipmentLoadingBoard
            consignmentId={consignmentUuid}
            consignmentNumber={consignmentNumber}
            consignmentStatus={consStatus}
            trips={trips as unknown as ShipmentTripRow[]}
            items={consItems as unknown as ConsignmentItemMapRow[]}
            tasks={loadingTasks}
            members={members}
            currentUserId={currentUserId}
            orgRole={orgRole}
            projectManagerId={projectManagerId}
            onUpdated={() => {
              void loadSteps();
              onUpdated?.();
            }}
          />
        </div>
      )}

      {/* Step 4: Dedicated Pre-Dispatch Photo Checklist (before E-Way Bill) */}
      {activeStepKey === "checklist" && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-zinc-950">
                4. Pre-Dispatch Photo Checklist
              </h3>
              <p className="text-xs text-zinc-500">
                {projectChecklistConfig.length === 0
                  ? "No checklist configured for this project — optional and not required to proceed."
                  : "Upload the project-configured verification photos before moving to E-Way Bill and submission."}
              </p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => setActiveStepKey(null)}>
              Close
            </Button>
          </div>
          <DispatchChecklistUploader
            consignmentId={consignmentUuid}
            configItems={projectChecklistConfig}
            initialChecklist={dispatchChecklist}
            editable={isEditable}
            onUpdated={() => {
              void loadSteps();
              onUpdated?.();
            }}
          />
        </div>
      )}

      {/* Step 4: E-Way Bill (Whole Consignment or Linked to Shipment) */}
      {activeStepKey === "eway_bill" && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4">
          {trips.length > 0 && (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs">
              <label className="font-semibold text-zinc-700 block mb-1">
                Applies to Shipment (Optional — leave All for consignment-wide E-Way Bill)
              </label>
              <select
                value={ewayTargetTripId}
                onChange={(e) => setEwayTargetTripId(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">All Shipments / Consignment-Wide</option>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.vehicle_label || `Shipment #${t.shipment_number ?? 1}`} ({t.vehicle_number})
                  </option>
                ))}
              </select>
            </div>
          )}
          <Step2EWayBill
            value={ewayVal}
            onChange={setEwayVal}
            onBack={() => setActiveStepKey(null)}
            onNext={() =>
              void handleCompleteStep("eway_bill", {
                ...ewayVal,
                ewayBills: [
                  {
                    ...ewayVal,
                    tripId: ewayTargetTripId || null,
                  },
                ],
              } as Record<string, unknown>)
            }
          />
        </div>
      )}

      {/* Legacy Steps Support for Pre-Migration Consignments */}
      {activeStepKey === "driver" && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <Step3Driver
            value={driverVal}
            onChange={setDriverVal}
            onBack={() => setActiveStepKey(null)}
            onNext={() =>
              void handleCompleteStep("driver", driverVal as Record<string, unknown>)
            }
          />
        </div>
      )}

      {activeStepKey === "vehicle" && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <Step4Vehicle
            value={vehicleVal}
            onChange={setVehicleVal}
            onBack={() => setActiveStepKey(null)}
            onNext={() =>
              void handleCompleteStep("vehicle", vehicleVal as Record<string, unknown>)
            }
          />
        </div>
      )}

      {activeStepKey === "loading_video" && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <Step5LoadingVideo
            items={stepItems}
            loadingProof={loadingVal}
            onChangeItems={setStepItems}
            onChangeProof={setLoadingVal}
            onBack={() => setActiveStepKey(null)}
            onNext={() =>
              void handleCompleteStep(
                "loading_video",
                (loadingVal ?? {}) as unknown as Record<string, unknown>
              )
            }
          />
        </div>
      )}
    </section>
  );
}
