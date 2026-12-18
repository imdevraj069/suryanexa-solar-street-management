"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  Send,
  UserCheck,
} from "lucide-react";
import type { ConsignmentItem, Driver, EWayBill, LoadingProof, Vehicle } from "@/types";
import { Button } from "@/components/ui/Button";
import { Step2EWayBill } from "./wizard/Step2EWayBill";
import { Step3Driver } from "./wizard/Step3Driver";
import { Step4Vehicle } from "./wizard/Step4Vehicle";
import { Step5LoadingVideo } from "./wizard/Step5LoadingVideo";

interface StepRow {
  id: string;
  consignment_id: string;
  step_key: "products" | "eway_bill" | "driver" | "vehicle" | "loading_video";
  step_label: string;
  status: "pending" | "in_progress" | "completed";
  assigned_to: string | null;
  completed_by: string | null;
  completed_at: string | null;
  step_data: Record<string, unknown>;
}

interface OrgMember {
  user_id: string;
  org_role: "owner" | "manager" | "staff";
  profiles: { id: string; full_name: string | null; email: string | null } | null;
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
  const [consStatus, setConsStatus] = useState<string>("in_progress");
  const [orgRole, setOrgRole] = useState<"owner" | "manager" | "staff">("staff");
  const [steps, setSteps] = useState<StepRow[]>([]);
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [activeStepKey, setActiveStepKey] = useState<string | null>(initialStep);
  const [busy, setBusy] = useState(false);

  // Local editor state for whichever step is open
  const [ewayVal, setEwayVal] = useState<Partial<EWayBill>>({});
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
        setConsStatus(json.consignment.status);
        setOrgRole(json.orgRole || "staff");
        setMembers(json.members || []);
        const stepList = (json.steps || []) as StepRow[];
        setSteps(stepList);

        const ewayStep = stepList.find((s) => s.step_key === "eway_bill");
        const drvStep = stepList.find((s) => s.step_key === "driver");
        const vehStep = stepList.find((s) => s.step_key === "vehicle");
        const loadStep = stepList.find((s) => s.step_key === "loading_video");
        if (ewayStep?.step_data) setEwayVal(ewayStep.step_data as Partial<EWayBill>);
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

  const canAssign = orgRole === "owner" || orgRole === "manager";
  const stepOrder = ["products", "eway_bill", "driver", "vehicle", "loading_video"];
  const orderedSteps = [...steps].sort(
    (a, b) => stepOrder.indexOf(a.step_key) - stepOrder.indexOf(b.step_key)
  );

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
      toast.success("Consignment submitted for Trader approval!");
      await loadSteps();
      onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit consignment");
    } finally {
      setBusy(false);
    }
  };

  const allCompleted = orderedSteps.every((s) => s.status === "completed");

  return (
    <section className="rounded-3xl border border-zinc-200/90 bg-white p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-100 pb-4">
        <div>
          <p className="font-sans text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Parallel Step Delegation
          </p>
          <h2 className="font-display text-lg font-bold text-zinc-950">
            Consignment Execution Steps
          </h2>
          <p className="text-xs text-zinc-500">
            Assign any step to a team member. Assigned members can complete their step in parallel on Web or Mobile.
          </p>
        </div>

        {consStatus === "in_progress" && (
          <Button
            type="button"
            size="sm"
            disabled={busy || !allCompleted}
            onClick={() => void handleSubmitConsignment()}
            leftIcon={<Send className="h-3.5 w-3.5" />}
          >
            {allCompleted ? "Submit Consignment" : "Complete All Steps to Submit"}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {orderedSteps.map((step) => {
          const assignee = members.find((m) => m.user_id === step.assigned_to);
          const isDone = step.status === "completed";
          const isOpen = activeStepKey === step.step_key;

          return (
            <div
              key={step.id}
              className={`rounded-2xl border p-4 space-y-3 transition ${
                isDone
                  ? "border-emerald-200 bg-emerald-50/40"
                  : "border-zinc-200 bg-zinc-50/50"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    {isDone ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                    )}
                    <span className="font-display text-sm font-bold text-zinc-900">
                      {step.step_label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    Assigned:{" "}
                    <strong>
                      {assignee?.profiles?.full_name ||
                        assignee?.profiles?.email ||
                        "Anyone in Org"}
                    </strong>
                  </p>
                </div>

                {step.step_key !== "products" && consStatus === "in_progress" && (
                  <Button
                    type="button"
                    size="sm"
                    variant={isOpen ? "outline" : "secondary"}
                    onClick={() => setActiveStepKey(isOpen ? null : step.step_key)}
                  >
                    {isOpen ? "Close" : isDone ? "Edit Step" : "Complete Step"}
                  </Button>
                )}
              </div>

              {canAssign && step.step_key !== "products" && consStatus === "in_progress" && (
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

      {/* Active Parallel Step Editor */}
      {activeStepKey === "eway_bill" && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <Step2EWayBill
            value={ewayVal}
            onChange={setEwayVal}
            onBack={() => setActiveStepKey(null)}
            onNext={() =>
              void handleCompleteStep("eway_bill", ewayVal as Record<string, unknown>)
            }
          />
        </div>
      )}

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
