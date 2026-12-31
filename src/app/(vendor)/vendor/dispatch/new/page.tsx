"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { PackageCheck, Truck } from "lucide-react";
import type {
  ConsignmentDraft,
  ConsignmentItem,
  Driver,
  EWayBill,
  LoadingProof,
  PurchaseOrder,
  Vehicle,
} from "@/types";
import { WIZARD_STEPS } from "@/lib/constants";
import { Button } from "@/components/ui/Button";
import { Stepper } from "@/components/ui/Stepper";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { Step2EWayBill } from "@/components/wizard/Step2EWayBill";
import { Step3Driver } from "@/components/wizard/Step3Driver";
import { Step4Vehicle } from "@/components/wizard/Step4Vehicle";
import { Step5LoadingVideo } from "@/components/wizard/Step5LoadingVideo";
import { ReviewStep } from "@/components/wizard/ReviewStep";
import { SuccessModal } from "@/components/wizard/SuccessModal";
import { vendorPortalService } from "@/services/vendor/vendorPortalService";

function VendorDispatchInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialPoId = searchParams.get("po") || "";

  const [eligiblePos, setEligiblePos] = useState<PurchaseOrder[]>([]);
  const [selectedPoId, setSelectedPoId] = useState(initialPoId);
  const [po, setPo] = useState<PurchaseOrder | null>(null);
  const [loading, setLoading] = useState(true);

  const [currentStep, setCurrentStep] = useState(1);
  const [maxReachedStep, setMaxReachedStep] = useState(1);
  const [items, setItems] = useState<ConsignmentItem[]>([]);
  const [ewayBill, setEwayBill] = useState<Partial<EWayBill>>({});
  const [driver, setDriver] = useState<Partial<Driver>>({});
  const [vehicle, setVehicle] = useState<Partial<Vehicle>>({});
  const [loadingProof, setLoadingProof] = useState<LoadingProof | undefined>(undefined);
  const [declarationAccepted, setDeclarationAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const loadPos = useCallback(async () => {
    setLoading(true);
    try {
      const res = await vendorPortalService.listPurchaseOrders({ pageSize: 50 });
      const eligible = res.items.filter((p) =>
        [
          "AGREEMENT_SIGNED",
          "IN_PRODUCTION",
          "PARTIALLY_READY",
          "READY_FOR_DISPATCH",
          "DISPATCHED",
          "PARTIALLY_DELIVERED",
        ].includes(p.status)
      );
      setEligiblePos(eligible);
      const chosenId =
        initialPoId && eligible.some((p) => p.id === initialPoId)
          ? initialPoId
          : eligible[0]?.id || "";
      setSelectedPoId(chosenId);
      const found = eligible.find((p) => p.id === chosenId) ?? null;
      setPo(found);
      if (found) {
        setItems(
          found.lines.map((l) => {
            const pending = Math.max(0, l.quantity - l.dispatchedQuantity);
            return {
              productId: l.productId,
              productName: l.productName,
              category: l.category,
              brand: l.brand,
              modelSpec: l.spec,
              unit: l.unit,
              serialTracking: Boolean(l.serialTracking),
              plannedQuantity: pending > 0 ? pending : l.quantity,
              serialNumbers: [],
              loadedQuantity: pending > 0 ? pending : l.quantity,
            };
          })
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load POs.");
    } finally {
      setLoading(false);
    }
  }, [initialPoId]);

  useEffect(() => {
    const id = setTimeout(() => void loadPos(), 0);
    return () => clearTimeout(id);
  }, [loadPos]);

  const handleSelectPo = (nextId: string) => {
    setSelectedPoId(nextId);
    const found = eligiblePos.find((p) => p.id === nextId) ?? null;
    setPo(found);
    if (found) {
      setItems(
        found.lines.map((l) => {
          const pending = Math.max(0, l.quantity - l.dispatchedQuantity);
          return {
            productId: l.productId,
            productName: l.productName,
            category: l.category,
            brand: l.brand,
            modelSpec: l.spec,
            unit: l.unit,
            serialTracking: Boolean(l.serialTracking),
            plannedQuantity: pending > 0 ? pending : l.quantity,
            serialNumbers: [],
            loadedQuantity: pending > 0 ? pending : l.quantity,
          };
        })
      );
    }
  };

  const goToStep = (step: number) => {
    setCurrentStep(step);
    setMaxReachedStep((prev) => Math.max(prev, step));
  };

  const handleSubmit = async () => {
    if (!po) return;
    setSubmitting(true);
    setUploadProgress(25);
    const draft: ConsignmentDraft = {
      id: `VDR-DRAFT-${Date.now()}`,
      traderId: po.vendorId,
      currentStep: 6,
      maxReachedStep: 6,
      items,
      ewayBill,
      driver,
      vehicle,
      loadingProof,
      declarationAccepted: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    try {
      setUploadProgress(65);
      const { consignment } = await vendorPortalService.submitPoDispatch({
        poId: po.id,
        draft,
      });
      setUploadProgress(100);
      setSubmittedId(consignment.id);
      toast.success(`Dispatched ${consignment.id} against ${po.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Dispatch failed.");
      setUploadProgress(0);
    } finally {
      setSubmitting(false);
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

  if (eligiblePos.length === 0) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center">
        <Truck className="mx-auto h-10 w-10 text-zinc-300" />
        <h2 className="mt-3 font-display text-lg font-bold text-zinc-950">
          No POs ready for dispatch
        </h2>
        <p className="mt-1 text-sm text-zinc-600">
          Accept a Purchase Order and sign its agreement before dispatching.
        </p>
        <Link href="/vendor/purchase-orders" className="mt-5 inline-block">
          <Button type="button">View Purchase Orders</Button>
        </Link>
      </div>
    );
  }

  const draftSnapshot: ConsignmentDraft = {
    id: `VDR-DRAFT`,
    traderId: po?.vendorId || "",
    currentStep,
    maxReachedStep,
    items,
    ewayBill,
    driver,
    vehicle,
    loadingProof,
    declarationAccepted,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
            Dispatch Against PO
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Shared 5-step loading & proof wizard pre-filled from your Purchase Order.
          </p>
        </div>
        <div className="w-full sm:w-72">
          <Select
            aria-label="Select Purchase Order"
            value={selectedPoId}
            onChange={handleSelectPo}
            options={eligiblePos.map((p) => ({
              value: p.id,
              label: `${p.id} — ${p.projectName}`,
            }))}
          />
        </div>
      </div>

      <Stepper
        steps={WIZARD_STEPS}
        currentStep={currentStep}
        maxCompletedStep={maxReachedStep}
        onStepClick={(step: number) => {
          if (step <= maxReachedStep) setCurrentStep(step);
        }}
      />

      {currentStep === 1 && po && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <PackageCheck className="h-5 w-5 text-emerald-600" />
            <h2 className="font-display text-lg font-bold text-zinc-950">
              PO Quantities ({po.id})
            </h2>
          </div>
          <p className="text-xs text-zinc-600">
            Quantities are pre-filled and capped at each line item&apos;s remaining pending quantity.
          </p>
          <div className="space-y-2.5">
            {items.map((item, idx) => {
              const poLine = po.lines.find((l) => l.productId === item.productId);
              const maxQty = poLine
                ? Math.max(1, poLine.quantity - poLine.dispatchedQuantity)
                : item.plannedQuantity;
              return (
                <div
                  key={item.productId}
                  className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-bold text-zinc-900">
                      {item.productName}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {item.brand} · {item.modelSpec} · Max pending: {maxQty}{" "}
                      {item.unit}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-semibold text-zinc-700">
                      Dispatch Qty
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={maxQty}
                      value={item.plannedQuantity}
                      onChange={(e) => {
                        const qty = Math.max(
                          1,
                          Math.min(maxQty, Number(e.target.value) || 1)
                        );
                        setItems((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, plannedQuantity: qty, loadedQuantity: qty }
                              : x
                          )
                        );
                      }}
                      className="h-9 w-24 rounded-xl border border-zinc-200 bg-white px-3 text-sm font-bold text-zinc-900"
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex justify-end pt-2">
            <Button type="button" onClick={() => goToStep(2)}>
              Continue to E-Way Bill →
            </Button>
          </div>
        </div>
      )}

      {currentStep === 2 && (
        <Step2EWayBill
          value={ewayBill}
          onChange={setEwayBill}
          onNext={() => goToStep(3)}
          onBack={() => setCurrentStep(1)}
        />
      )}

      {currentStep === 3 && (
        <Step3Driver
          value={driver}
          onChange={setDriver}
          onNext={() => goToStep(4)}
          onBack={() => setCurrentStep(2)}
        />
      )}

      {currentStep === 4 && (
        <Step4Vehicle
          value={vehicle}
          onChange={setVehicle}
          onNext={() => goToStep(5)}
          onBack={() => setCurrentStep(3)}
        />
      )}

      {currentStep === 5 && (
        <Step5LoadingVideo
          items={items}
          loadingProof={loadingProof}
          onChangeItems={setItems}
          onChangeProof={setLoadingProof}
          onNext={() => goToStep(6)}
          onBack={() => setCurrentStep(4)}
        />
      )}

      {currentStep === 6 && (
        <ReviewStep
          draft={draftSnapshot}
          onToggleDeclaration={setDeclarationAccepted}
          onEditStep={(step) => setCurrentStep(step)}
          onBack={() => setCurrentStep(5)}
          onSubmit={handleSubmit}
          submitting={submitting}
          uploadProgress={uploadProgress}
        />
      )}

      <SuccessModal
        isOpen={Boolean(submittedId)}
        consignmentId={submittedId || ""}
        onViewConsignment={() => {
          if (submittedId) {
            router.push(`/vendor/consignments/${submittedId}`);
          }
        }}
        onCreateAnother={() => {
          setSubmittedId(null);
          setCurrentStep(1);
          setUploadProgress(0);
          setDeclarationAccepted(false);
          void loadPos();
        }}
      />
    </div>
  );
}

export default function VendorDispatchPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <CardSkeleton />
        </div>
      }
    >
      <VendorDispatchInner />
    </Suspense>
  );
}
