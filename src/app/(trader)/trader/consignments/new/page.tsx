"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Clock, CheckCircle2, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { ConsignmentItem, ConsignmentShipment, User } from "@/types";
import { EASE_OUT, WIZARD_STEPS } from "@/lib/constants";
import { formatDateTime } from "@/lib/formatters";
import {
  buildAutoSplitShipments,
  canSubmitSingleShipment,
  getShipmentProgress,
  isAssetReferencedByOtherShipment,
  isShipmentStepComplete,
  isSplitConsignment,
  syncShipmentItemsWithConsignment,
} from "@/lib/shipments";
import { authService } from "@/services/trader/authService";
import { consignmentService } from "@/services/trader/traderConsignmentService";
import { useDraft } from "@/features/trader/hooks/useDraft";
import { Stepper } from "@/components/ui/Stepper";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Modal } from "@/components/ui/Modal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { Step1Products } from "@/components/wizard/Step1Products";
import { Step2EWayBill } from "@/components/wizard/Step2EWayBill";
import { Step3Driver } from "@/components/wizard/Step3Driver";
import { Step4Vehicle } from "@/components/wizard/Step4Vehicle";
import { Step5LoadingVideo } from "@/components/wizard/Step5LoadingVideo";
import { ShipmentStepShell } from "@/components/wizard/ShipmentStepShell";
import { ReviewStep } from "@/components/wizard/ReviewStep";
import { SuccessModal } from "@/components/wizard/SuccessModal";

function NewConsignmentWizardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const explicitDraftId = searchParams.get("draftId");
  const explicitShipmentId = searchParams.get("shipmentId");

  const [user, setUser] = useState<User | null>(null);
  const [discardModalOpen, setDiscardModalOpen] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submittingShipmentId, setSubmittingShipmentId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [partialSubmitInfo, setPartialSubmitInfo] = useState<{
    consignmentId: string;
    sentLabel: string;
    nextShipmentId?: string;
    nextShipmentLabel?: string;
    submittedCount: number;
    totalCount: number;
  } | null>(null);
  const [activeShipmentId, setActiveShipmentId] = useState<string>(
    explicitShipmentId || ""
  );

  useEffect(() => {
    let active = true;
    authService.getCurrentUser().then((u) => {
      if (active) setUser(u);
    });
    return () => {
      active = false;
    };
  }, []);

  const {
    draft,
    loading,
    saveState,
    lastSavedAt,
    pendingResumeDraft,
    updateDraft,
    resumePendingDraft,
    discardDraft,
    resetForNewConsignment,
  } = useDraft(user?.id || null, explicitDraftId);

  const isSplit = isSplitConsignment(draft);
  const shipments = draft?.shipments || [];
  const splitProgress = getShipmentProgress(draft);
  const activeShipment =
    isSplit && shipments.length > 0
      ? shipments.find((s) => s.id === activeShipmentId) ||
        shipments.find((s) => s.id === splitProgress.nextPendingShipmentId) ||
        shipments[0]
      : null;

  const goToStep = (step: number, shipmentId?: string) => {
    if (!draft) return;
    const bounded = Math.max(1, Math.min(6, step));
    if (shipmentId) {
      setActiveShipmentId(shipmentId);
    } else if (isSplit && shipments.length > 0 && bounded >= 2 && bounded <= 5) {
      setActiveShipmentId(shipments[0].id);
    }
    updateDraft(
      (prev) => ({
        ...prev,
        currentStep: bounded,
        maxReachedStep: Math.max(prev.maxReachedStep, bounded),
        updatedAt: new Date().toISOString(),
      }),
      true
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStep1ItemsChange = (nextItems: ConsignmentItem[]) => {
    updateDraft((prev) => {
      if (!prev.isSplitShipment || !prev.shipments?.length) {
        return {
          ...prev,
          items: nextItems,
          updatedAt: new Date().toISOString(),
        };
      }
      return {
        ...prev,
        items: nextItems,
        shipments: syncShipmentItemsWithConsignment(nextItems, prev.shipments),
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleToggleSplit = (split: boolean) => {
    updateDraft((prev) => {
      if (split) {
        const nextShipments =
          prev.shipments && prev.shipments.length >= 2
            ? syncShipmentItemsWithConsignment(prev.items, prev.shipments)
            : buildAutoSplitShipments(prev.items, 2, [], {
                ewayBill: prev.ewayBill,
                driver: prev.driver,
                vehicle: prev.vehicle,
                loadingProof: prev.loadingProof,
              });
        setActiveShipmentId(nextShipments[0]?.id || "SHP-1");
        return {
          ...prev,
          isSplitShipment: true,
          shipments: nextShipments,
          updatedAt: new Date().toISOString(),
        };
      }
      const first = prev.shipments?.[0];
      return {
        ...prev,
        isSplitShipment: false,
        ewayBill: first?.ewayBill ?? prev.ewayBill,
        driver: first?.driver ?? prev.driver,
        vehicle: first?.vehicle ?? prev.vehicle,
        loadingProof: first?.loadingProof ?? prev.loadingProof,
        updatedAt: new Date().toISOString(),
      };
    }, true);
  };

  const handleChangeShipments = (nextShipments: ConsignmentShipment[]) => {
    updateDraft((prev) => ({
      ...prev,
      shipments: nextShipments,
      updatedAt: new Date().toISOString(),
    }));
  };

  const updateActiveShipment = useCallback(
    (
      shipmentId: string,
      updater: (shp: ConsignmentShipment) => ConsignmentShipment,
      immediate = false
    ) => {
      updateDraft((prev) => {
        if (!prev.shipments) return prev;
        const nextShipments = prev.shipments.map((s) =>
          s.id === shipmentId
            ? { ...updater(s), updatedAt: new Date().toISOString() }
            : s
        );
        const first = nextShipments[0];
        return {
          ...prev,
          shipments: nextShipments,
          ewayBill: first?.ewayBill ?? prev.ewayBill,
          driver: first?.driver ?? prev.driver,
          vehicle: first?.vehicle ?? prev.vehicle,
          loadingProof: first?.loadingProof ?? prev.loadingProof,
          updatedAt: new Date().toISOString(),
        };
      }, immediate);
    },
    [updateDraft]
  );

  const handleShipmentStepNext = (step: 2 | 3 | 4 | 5) => {
    if (!activeShipment) {
      goToStep(step + 1);
      return;
    }
    const idx = shipments.findIndex((s) => s.id === activeShipment.id);
    // Find next shipment after current (or any other incomplete shipment)
    const nextAfter = shipments
      .slice(idx + 1)
      .find((s) => !isShipmentStepComplete(step, s, shipments));
    const anyIncomplete =
      nextAfter ||
      shipments.find(
        (s) => s.id !== activeShipment.id && !isShipmentStepComplete(step, s, shipments)
      );

    if (anyIncomplete) {
      setActiveShipmentId(anyIncomplete.id);
      toast.success(
        `${activeShipment.label} saved — now complete ${anyIncomplete.label}`
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    goToStep(step + 1);
  };

  const getShipmentNextLabel = (step: 2 | 3 | 4 | 5, defaultLabel: string) => {
    if (!activeShipment) return defaultLabel;
    const otherIncomplete = shipments.find(
      (s) => s.id !== activeShipment.id && !isShipmentStepComplete(step, s, shipments)
    );
    if (otherIncomplete) {
      return `Save & Configure ${otherIncomplete.label}`;
    }
    return defaultLabel;
  };

  const getCanDeleteShipmentAsset = (shipmentId: string) => (assetId: string) => {
    return !isAssetReferencedByOtherShipment(assetId, shipmentId, shipments);
  };

  const handleConfirmDiscard = async () => {
    setDiscarding(true);
    try {
      await discardDraft();
      setDiscardModalOpen(false);
      toast.success("Draft discarded");
    } catch {
      toast.error("Failed to discard draft");
    } finally {
      setDiscarding(false);
    }
  };

  const handleSubmitSingleShipment = async (shipmentId: string) => {
    if (!user || !draft) return;
    const target = draft.shipments?.find((s) => s.id === shipmentId);
    if (!target) return;

    if (!canSubmitSingleShipment(target, draft.shipments || [])) {
      toast.error(
        `Complete E-Way Bill, Driver, Vehicle, and Loading Video for ${target.label} first.`
      );
      return;
    }

    setSubmittingShipmentId(shipmentId);
    try {
      const updated = await consignmentService.submitSingleShipment(
        user.id,
        draft,
        shipmentId,
        user.contactPerson
      );
      const progress = getShipmentProgress(updated);

      // Sync draft ID (in case DRAFT-* became NX-C-XXXXXX) and updated shipment statuses
      updateDraft(
        (prev) => ({
          ...prev,
          id: updated.id,
          shipments: updated.shipments,
          items: updated.items,
          ewayBill: updated.ewayBill,
          driver: updated.driver,
          vehicle: updated.vehicle,
          loadingProof: updated.loadingProof,
          updatedAt: updated.updatedAt,
        }),
        false
      );

      if (updated.id !== draft.id) {
        router.replace(
          `/trader/consignments/new?draftId=${updated.id}${
            progress.nextPendingShipmentId
              ? `&shipmentId=${progress.nextPendingShipmentId}`
              : ""
          }`
        );
      }

      if (progress.allSubmitted) {
        setSubmittedId(updated.id);
        toast.success(
          `All ${progress.total} shipments of ${updated.id} sent for verification!`
        );
      } else {
        const nextShp = progress.pendingShipments[0];
        setPartialSubmitInfo({
          consignmentId: updated.id,
          sentLabel: target.label,
          nextShipmentId: nextShp?.id,
          nextShipmentLabel: nextShp?.label,
          submittedCount: progress.submitted,
          totalCount: progress.total,
        });
        toast.success(
          `${target.label} sent for verification (${progress.submitted}/${progress.total})`
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : `Failed to submit ${target.label}`
      );
    } finally {
      setSubmittingShipmentId(null);
    }
  };

  const handleSubmitConsignment = async () => {
    if (!user || !draft) return;
    setSubmitting(true);
    setUploadProgress(12);

    const timer = window.setInterval(() => {
      setUploadProgress((prev) => (prev < 88 ? prev + 14 : prev));
    }, 180);

    try {
      const submitted = await consignmentService.submit(
        user.id,
        draft,
        user.contactPerson
      );
      window.clearInterval(timer);
      setUploadProgress(100);
      await new Promise((resolve) => setTimeout(resolve, 260));
      setSubmittedId(submitted.id);
      toast.success(`Consignment ${submitted.id} submitted for verification`);
    } catch (err) {
      window.clearInterval(timer);
      toast.error(
        err instanceof Error ? err.message : "Failed to submit consignment"
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !draft || !user) {
    return (
      <div className="w-full space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="w-full space-y-5">
      {/* Header & Autosave Status */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            New Consignment
          </h1>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
            Complete all 5 steps to record loading proof and submit for Surya
            Sangam verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={
              saveState === "error"
                ? "red"
                : saveState === "saving"
                ? "amber"
                : saveState === "saved"
                ? "green"
                : "zinc"
            }
            dot
            pulseDot={saveState === "saving"}
          >
            {saveState === "saving"
              ? "Saving draft..."
              : saveState === "saved"
              ? `Saved ${
                  lastSavedAt
                    ? new Date(lastSavedAt).toLocaleTimeString("en-IN", {
                        hour: "numeric",
                        minute: "2-digit",
                      })
                    : ""
                }`
              : saveState === "error"
              ? "Save failed"
              : "Autosave ready"}
          </Badge>

          {splitProgress.submitted === 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setDiscardModalOpen(true)}
              className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            >
              Discard Draft
            </Button>
          )}
        </div>
      </div>

      {/* Resubmission Requested Banner */}
      {draft.resubmissionReason && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-1.5"
        >
          <p className="font-display text-sm font-bold">
            Resubmission Instructions ({draft.id})
          </p>
          <p className="font-sans text-xs sm:text-sm">
            {draft.resubmissionReason}
          </p>
          {draft.resubmissionRequestedFields &&
            draft.resubmissionRequestedFields.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {draft.resubmissionRequestedFields.map((fld) => (
                  <Badge key={fld} variant="amber" className="text-[11px]">
                    {fld}
                  </Badge>
                ))}
              </div>
            )}
        </div>
      )}

      {/* Resume Draft Banner */}
      {pendingResumeDraft && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-display text-sm font-bold text-amber-950">
                Resume your unfinished draft?
              </p>
              <p className="mt-0.5 font-sans text-xs text-amber-900/80">
                Saved at {formatDateTime(pendingResumeDraft.updatedAt)} ·{" "}
                {pendingResumeDraft.items.length} products · Step{" "}
                {pendingResumeDraft.currentStep} of 6
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void discardDraft(pendingResumeDraft.id)}
            >
              Discard Draft
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={resumePendingDraft}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              Resume Draft
            </Button>
          </div>
        </div>
      )}

      {/* Stepper */}
      <Stepper
        steps={WIZARD_STEPS}
        currentStep={draft.currentStep}
        maxCompletedStep={draft.maxReachedStep}
        onStepClick={(step) => {
          if (step <= draft.currentStep || step <= draft.maxReachedStep) {
            goToStep(step);
          }
        }}
      />

      {/* Active Step Card */}
      <div className="rounded-3xl border border-zinc-200/90 bg-white p-4 sm:p-8 shadow-xl shadow-zinc-950/5">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={draft.currentStep}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{
              opacity: 0,
              y: -6,
              transition: { duration: 0.14, ease: EASE_OUT },
            }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
          >
            {draft.currentStep === 1 && (
              <Step1Products
                traderId={user.id}
                items={draft.items}
                onChangeItems={handleStep1ItemsChange}
                onNext={() => goToStep(2)}
                isSplitShipment={Boolean(draft.isSplitShipment)}
                shipments={shipments}
                onToggleSplit={handleToggleSplit}
                onChangeShipments={handleChangeShipments}
              />
            )}

            {draft.currentStep === 2 &&
              (isSplit && activeShipment ? (
                <ShipmentStepShell
                  step={2}
                  shipments={shipments}
                  activeShipmentId={activeShipment.id}
                  onSelectShipment={setActiveShipmentId}
                  sameAsId={activeShipment.sameEwayBillAs}
                  onChangeSameAs={(sourceId) =>
                    updateActiveShipment(
                      activeShipment.id,
                      (shp) => ({
                        ...shp,
                        sameEwayBillAs: sourceId,
                      }),
                      true
                    )
                  }
                  onBack={() => goToStep(1)}
                  onNext={() => handleShipmentStepNext(2)}
                  backLabel="Back to Products"
                  nextLabel={getShipmentNextLabel(2, "Continue to Driver")}
                >
                  <Step2EWayBill
                    key={`step2-${activeShipment.id}`}
                    value={activeShipment.ewayBill}
                    onChange={(ewayBill) =>
                      updateActiveShipment(activeShipment.id, (shp) => ({
                        ...shp,
                        ewayBill,
                      }))
                    }
                    onBack={() => goToStep(1)}
                    onNext={() => handleShipmentStepNext(2)}
                    backLabel="Back to Products"
                    nextLabel={getShipmentNextLabel(2, "Continue to Driver")}
                    canDeleteAsset={getCanDeleteShipmentAsset(activeShipment.id)}
                  />
                </ShipmentStepShell>
              ) : (
                <Step2EWayBill
                  value={draft.ewayBill}
                  onChange={(ewayBill) => updateDraft({ ewayBill })}
                  onBack={() => goToStep(1)}
                  onNext={() => goToStep(3)}
                />
              ))}

            {draft.currentStep === 3 &&
              (isSplit && activeShipment ? (
                <ShipmentStepShell
                  step={3}
                  shipments={shipments}
                  activeShipmentId={activeShipment.id}
                  onSelectShipment={setActiveShipmentId}
                  sameAsId={activeShipment.sameDriverAs}
                  onChangeSameAs={(sourceId) =>
                    updateActiveShipment(
                      activeShipment.id,
                      (shp) => ({
                        ...shp,
                        sameDriverAs: sourceId,
                      }),
                      true
                    )
                  }
                  onBack={() => goToStep(2)}
                  onNext={() => handleShipmentStepNext(3)}
                  backLabel="Back to E-Way Bill"
                  nextLabel={getShipmentNextLabel(3, "Continue to Vehicle")}
                >
                  <Step3Driver
                    key={`step3-${activeShipment.id}`}
                    value={activeShipment.driver}
                    onChange={(driver) =>
                      updateActiveShipment(activeShipment.id, (shp) => ({
                        ...shp,
                        driver,
                      }))
                    }
                    onBack={() => goToStep(2)}
                    onNext={() => handleShipmentStepNext(3)}
                    backLabel="Back to E-Way Bill"
                    nextLabel={getShipmentNextLabel(3, "Continue to Vehicle")}
                    canDeleteAsset={getCanDeleteShipmentAsset(activeShipment.id)}
                  />
                </ShipmentStepShell>
              ) : (
                <Step3Driver
                  value={draft.driver}
                  onChange={(driver) => updateDraft({ driver })}
                  onBack={() => goToStep(2)}
                  onNext={() => goToStep(4)}
                />
              ))}

            {draft.currentStep === 4 &&
              (isSplit && activeShipment ? (
                <ShipmentStepShell
                  step={4}
                  shipments={shipments}
                  activeShipmentId={activeShipment.id}
                  onSelectShipment={setActiveShipmentId}
                  sameAsId={activeShipment.sameVehicleAs}
                  onChangeSameAs={(sourceId) =>
                    updateActiveShipment(
                      activeShipment.id,
                      (shp) => ({
                        ...shp,
                        sameVehicleAs: sourceId,
                      }),
                      true
                    )
                  }
                  onBack={() => goToStep(3)}
                  onNext={() => handleShipmentStepNext(4)}
                  backLabel="Back to Driver"
                  nextLabel={getShipmentNextLabel(
                    4,
                    "Continue to Loading Video"
                  )}
                >
                  <Step4Vehicle
                    key={`step4-${activeShipment.id}`}
                    value={activeShipment.vehicle}
                    onChange={(vehicle) =>
                      updateActiveShipment(activeShipment.id, (shp) => ({
                        ...shp,
                        vehicle,
                      }))
                    }
                    onBack={() => goToStep(3)}
                    onNext={() => handleShipmentStepNext(4)}
                    backLabel="Back to Driver"
                    nextLabel={getShipmentNextLabel(
                      4,
                      "Continue to Loading Video"
                    )}
                    canDeleteAsset={getCanDeleteShipmentAsset(activeShipment.id)}
                  />
                </ShipmentStepShell>
              ) : (
                <Step4Vehicle
                  value={draft.vehicle}
                  onChange={(vehicle) => updateDraft({ vehicle })}
                  onBack={() => goToStep(3)}
                  onNext={() => goToStep(5)}
                />
              ))}

            {draft.currentStep === 5 &&
              (isSplit && activeShipment ? (
                <ShipmentStepShell
                  step={5}
                  shipments={shipments}
                  activeShipmentId={activeShipment.id}
                  onSelectShipment={setActiveShipmentId}
                  onChangeSameAs={() => {}}
                  onBack={() => goToStep(4)}
                  onNext={() => handleShipmentStepNext(5)}
                  backLabel="Back to Vehicle"
                  nextLabel={getShipmentNextLabel(5, "Continue to Review")}
                >
                  <Step5LoadingVideo
                    key={`step5-${activeShipment.id}`}
                    items={activeShipment.items}
                    loadingProof={activeShipment.loadingProof}
                    onChangeItems={(items) =>
                      updateActiveShipment(activeShipment.id, (shp) => ({
                        ...shp,
                        items,
                      }))
                    }
                    onChangeProof={(loadingProof) =>
                      updateActiveShipment(
                        activeShipment.id,
                        (shp) => ({
                          ...shp,
                          loadingProof,
                        }),
                        true
                      )
                    }
                    onBack={() => goToStep(4)}
                    onNext={() => handleShipmentStepNext(5)}
                    backLabel="Back to Vehicle"
                    nextLabel={getShipmentNextLabel(5, "Continue to Review")}
                    canDeleteAsset={getCanDeleteShipmentAsset(activeShipment.id)}
                    onSubmitShipmentNow={() =>
                      void handleSubmitSingleShipment(activeShipment.id)
                    }
                    submitShipmentLabel={`Send ${activeShipment.label} for Verification`}
                    submittingShipment={
                      submittingShipmentId === activeShipment.id
                    }
                    canSubmitShipmentNow={canSubmitSingleShipment(
                      activeShipment,
                      shipments
                    )}
                  />
                </ShipmentStepShell>
              ) : (
                <Step5LoadingVideo
                  items={draft.items}
                  loadingProof={draft.loadingProof}
                  onChangeItems={(items) => updateDraft({ items })}
                  onChangeProof={(loadingProof) =>
                    updateDraft({ loadingProof }, true)
                  }
                  onBack={() => goToStep(4)}
                  onNext={() => goToStep(6)}
                />
              ))}

            {draft.currentStep === 6 && (
              <ReviewStep
                draft={draft}
                onEditStep={goToStep}
                onToggleDeclaration={(declarationAccepted) =>
                  updateDraft({ declarationAccepted })
                }
                onBack={() => goToStep(5)}
                onSubmit={handleSubmitConsignment}
                onSubmitSingleShipment={handleSubmitSingleShipment}
                submittingShipmentId={submittingShipmentId}
                submitting={submitting}
                uploadProgress={uploadProgress}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <ConfirmModal
        isOpen={discardModalOpen}
        onClose={() => setDiscardModalOpen(false)}
        onConfirm={handleConfirmDiscard}
        isLoading={discarding}
        title="Discard current consignment draft?"
        description="All unsaved step data in this draft will be cleared. Your product catalogue remains untouched."
        confirmLabel="Discard Draft"
      />

      <Modal
        isOpen={Boolean(partialSubmitInfo)}
        onClose={() => setPartialSubmitInfo(null)}
        closeOnBackdropClick={false}
        size="sm"
        title={
          partialSubmitInfo
            ? `${partialSubmitInfo.sentLabel} sent for verification`
            : "Shipment submitted"
        }
        description={
          partialSubmitInfo
            ? `Consignment ${partialSubmitInfo.consignmentId} · ${partialSubmitInfo.submittedCount} of ${partialSubmitInfo.totalCount} shipments submitted.`
            : undefined
        }
      >
        {partialSubmitInfo && (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <p>
                <strong>{partialSubmitInfo.sentLabel}</strong> is now in the
                Surya Sangam verification queue. You can prepare{" "}
                <strong>
                  {partialSubmitInfo.nextShipmentLabel || "the next shipment"}
                </strong>{" "}
                now or return anytime from your dashboard to upload its video.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              {partialSubmitInfo.nextShipmentId && (
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => {
                    const nextId = partialSubmitInfo.nextShipmentId!;
                    setPartialSubmitInfo(null);
                    setActiveShipmentId(nextId);
                    goToStep(2, nextId);
                  }}
                >
                  Prepare {partialSubmitInfo.nextShipmentLabel} Now
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setPartialSubmitInfo(null);
                  router.push("/trader/dashboard");
                }}
              >
                Go to Dashboard (Come Back Later)
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const cid = partialSubmitInfo.consignmentId;
                  setPartialSubmitInfo(null);
                  router.push(`/trader/consignments/${cid}`);
                }}
              >
                View Consignment ({partialSubmitInfo.consignmentId})
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <SuccessModal
        isOpen={Boolean(submittedId)}
        consignmentId={submittedId}
        onViewConsignment={() => {
          const targetId = submittedId;
          setSubmittedId(null);
          router.push(`/trader/consignments/${targetId}`);
        }}
        onCreateAnother={() => {
          setSubmittedId(null);
          resetForNewConsignment();
          router.replace("/trader/consignments/new");
        }}
      />
    </div>
  );
}

export default function NewConsignmentPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full space-y-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      }
    >
      <NewConsignmentWizardContent />
    </Suspense>
  );
}
