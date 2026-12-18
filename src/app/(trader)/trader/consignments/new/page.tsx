"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Clock, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { User } from "@/types";
import { EASE_OUT, WIZARD_STEPS } from "@/lib/constants";
import { formatDateTime } from "@/lib/formatters";
import { authService } from "@/services/trader/authService";
import { consignmentService } from "@/services/trader/traderConsignmentService";
import { useDraft } from "@/features/trader/hooks/useDraft";
import { Stepper } from "@/components/ui/Stepper";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { Step1Products } from "@/features/trader/components/wizard/Step1Products";
import { Step2EWayBill } from "@/features/trader/components/wizard/Step2EWayBill";
import { Step3Driver } from "@/features/trader/components/wizard/Step3Driver";
import { Step4Vehicle } from "@/features/trader/components/wizard/Step4Vehicle";
import { Step5LoadingVideo } from "@/features/trader/components/wizard/Step5LoadingVideo";
import { ReviewStep } from "@/features/trader/components/wizard/ReviewStep";
import { SuccessModal } from "@/features/trader/components/wizard/SuccessModal";

function NewConsignmentWizardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const explicitDraftId = searchParams.get("draftId");

  const [user, setUser] = useState<User | null>(null);
  const [discardModalOpen, setDiscardModalOpen] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [supplyPackages, setSupplyPackages] = useState<
    Array<{ id: string; project_id: string; projects: { id: string; name: string; code: string } | null }>
  >([]);
  const [managers, setManagers] = useState<
    Array<{ user_id: string; org_role: string; profiles: { full_name: string | null; email: string | null } | null }>
  >([]);

  useEffect(() => {
    let active = true;
    authService.getCurrentUser().then((u) => {
      if (active) setUser(u);
    });
    fetch("/api/trader/team", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json) return;
        setSupplyPackages(json.supplyPackages ?? []);
        setManagers(
          (json.members ?? []).filter(
            (m: { status: string; org_role: string }) =>
              m.status === "active" && (m.org_role === "manager" || m.org_role === "owner")
          )
        );
      })
      .catch(() => {});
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

  const goToStep = (step: number) => {
    if (!draft) return;
    const bounded = Math.max(1, Math.min(6, step));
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

  const handleCreateConsignmentFromStep1 = async () => {
    if (!draft) return;
    if (supplyPackages.length > 1 && !draft.supplyPackageId) {
      toast.error("Please select a Target Project & Supply Package first");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/trader/consignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supply_package_id: draft.supplyPackageId || supplyPackages[0]?.id,
          project_id: draft.projectId || supplyPackages[0]?.project_id,
          project_manager_id: draft.projectManagerId || null,
          items: draft.items.map((it) => ({
            productId: it.productId,
            productName: it.productName,
            unit: it.unit || "Nos",
            plannedQuantity: it.plannedQuantity,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create consignment");
      await discardDraft();
      toast.success(`Consignment ${json.consignment_number} created! Next: configure Shipments & Drivers.`);
      router.push(`/trader/consignments/${json.consignment_number}?step=shipments`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create consignment");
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
            Select target project and products to start consignment execution, then configure Shipments, Loading, and E-Way Bill in sequence.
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

      {/* Project, Supply Package & Project Manager Selector */}
      {supplyPackages.length > 0 && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block font-sans text-xs font-semibold text-zinc-700">
              Target Project &amp; Supply Package {supplyPackages.length > 1 ? "*" : ""}
            </label>
            <select
              value={draft.supplyPackageId || (supplyPackages.length === 1 ? supplyPackages[0].id : "")}
              onChange={(e) => {
                const chosen = supplyPackages.find((p) => p.id === e.target.value);
                updateDraft({
                  supplyPackageId: chosen?.id,
                  projectId: chosen?.project_id,
                });
              }}
              className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            >
              {supplyPackages.length > 1 && <option value="">Select target project...</option>}
              {supplyPackages.map((pkg) => (
                <option key={pkg.id} value={pkg.id}>
                  {pkg.projects?.name || pkg.project_id} ({pkg.projects?.code || "PKG"})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-sans text-xs font-semibold text-zinc-700">
              Assigned Project Manager (PM Delegation)
            </label>
            <select
              value={draft.projectManagerId || ""}
              onChange={(e) => updateDraft({ projectManagerId: e.target.value || undefined })}
              className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            >
              <option value="">Assign later / Trader Owner handles</option>
              {managers.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.profiles?.full_name || m.profiles?.email || m.user_id} ({m.org_role})
                </option>
              ))}
            </select>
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
                onChangeItems={(items) => updateDraft({ items })}
                onNext={() => void handleCreateConsignmentFromStep1()}
              />
            )}

            {draft.currentStep === 2 && (
              <Step2EWayBill
                value={draft.ewayBill}
                onChange={(ewayBill) => updateDraft({ ewayBill })}
                onBack={() => goToStep(1)}
                onNext={() => goToStep(3)}
              />
            )}

            {draft.currentStep === 3 && (
              <Step3Driver
                value={draft.driver}
                onChange={(driver) => updateDraft({ driver })}
                onBack={() => goToStep(2)}
                onNext={() => goToStep(4)}
              />
            )}

            {draft.currentStep === 4 && (
              <Step4Vehicle
                value={draft.vehicle}
                onChange={(vehicle) => updateDraft({ vehicle })}
                onBack={() => goToStep(3)}
                onNext={() => goToStep(5)}
              />
            )}

            {draft.currentStep === 5 && (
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
            )}

            {draft.currentStep === 6 && (
              <ReviewStep
                draft={draft}
                onEditStep={goToStep}
                onToggleDeclaration={(declarationAccepted) =>
                  updateDraft({ declarationAccepted })
                }
                onBack={() => goToStep(5)}
                onSubmit={handleSubmitConsignment}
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
