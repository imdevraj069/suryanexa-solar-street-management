"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ConsignmentDraft } from "@/types";
import { consignmentService } from "@/services/trader/traderConsignmentService";

export type DraftSaveState = "idle" | "saving" | "saved" | "error";

function hasMeaningfulDraftData(draft: ConsignmentDraft | null): boolean {
  if (!draft) return false;
  return (
    draft.items.length > 0 ||
    Boolean(draft.ewayBill?.ewayBillNumber) ||
    Boolean(draft.ewayBill?.fileAssetId) ||
    Boolean(draft.driver?.name) ||
    Boolean(draft.vehicle?.registrationNumber) ||
    Boolean(draft.loadingProof?.videoAssetId)
  );
}

function createEmptyDraft(traderId: string): ConsignmentDraft {
  const now = new Date().toISOString();
  return {
    id: `DRAFT-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 5)
      .toUpperCase()}`,
    traderId,
    currentStep: 1,
    maxReachedStep: 1,
    items: [],
    declarationAccepted: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function useDraft(traderId: string | null, explicitDraftId?: string | null) {
  const [draft, setDraft] = useState<ConsignmentDraft | null>(null);
  const [pendingResumeDraft, setPendingResumeDraft] =
    useState<ConsignmentDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<DraftSaveState>("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const debounceTimerRef = useRef<number | null>(null);
  const latestDraftRef = useRef<ConsignmentDraft | null>(null);

  useEffect(() => {
    let active = true;

    async function initDraft() {
      if (!traderId) return;
      setLoading(true);
      try {
        let existing: ConsignmentDraft | null = null;
        try {
          const url = explicitDraftId
            ? `/api/trader/drafts?draftId=${encodeURIComponent(explicitDraftId)}`
            : "/api/trader/drafts";
          const res = await fetch(url, { cache: "no-store" });
          if (res.ok) {
            const json = await res.json();
            if (json.draft) existing = json.draft as ConsignmentDraft;
          }
        } catch {
          // Fall back to local draft if network fails
        }
        if (!existing) {
          existing = await consignmentService.loadDraft(
            traderId,
            explicitDraftId || undefined
          );
        }
        if (!active) return;

        if (existing && explicitDraftId) {
          latestDraftRef.current = existing;
          setDraft(existing);
          setPendingResumeDraft(null);
          setLastSavedAt(existing.updatedAt);
        } else if (existing && hasMeaningfulDraftData(existing)) {
          setPendingResumeDraft(existing);
          const fresh = createEmptyDraft(traderId);
          latestDraftRef.current = fresh;
          setDraft(fresh);
        } else {
          const initial = existing || createEmptyDraft(traderId);
          latestDraftRef.current = initial;
          setDraft(initial);
          setPendingResumeDraft(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    initDraft();

    return () => {
      active = false;
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [traderId, explicitDraftId]);

  const persistDraftNow = useCallback(
    async (target: ConsignmentDraft) => {
      if (!traderId) return;
      setSaveState("saving");
      try {
        const saved = await consignmentService.saveDraft(traderId, target);
        if (hasMeaningfulDraftData(saved)) {
          await fetch("/api/trader/drafts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(saved),
          });
        }
        latestDraftRef.current = saved;
        setSaveState("saved");
        setLastSavedAt(saved.updatedAt);
      } catch {
        setSaveState("error");
      }
    },
    [traderId]
  );

  const updateDraft = useCallback(
    (
      updater:
        | Partial<ConsignmentDraft>
        | ((prev: ConsignmentDraft) => ConsignmentDraft),
      immediate = false
    ) => {
      setPendingResumeDraft(null);
      setDraft((prev) => {
        if (!prev) return prev;
        const updated =
          typeof updater === "function"
            ? updater(prev)
            : {
                ...prev,
                ...updater,
                updatedAt: new Date().toISOString(),
              };
        latestDraftRef.current = updated;

        if (debounceTimerRef.current) {
          window.clearTimeout(debounceTimerRef.current);
        }

        if (immediate) {
          void persistDraftNow(updated);
        } else {
          setSaveState("saving");
          debounceTimerRef.current = window.setTimeout(() => {
            if (latestDraftRef.current) {
              void persistDraftNow(latestDraftRef.current);
            }
          }, 450);
        }

        return updated;
      });
    },
    [persistDraftNow]
  );

  const resumePendingDraft = useCallback(() => {
    if (!pendingResumeDraft) return;
    latestDraftRef.current = pendingResumeDraft;
    setDraft(pendingResumeDraft);
    setLastSavedAt(pendingResumeDraft.updatedAt);
    setSaveState("saved");
    setPendingResumeDraft(null);
  }, [pendingResumeDraft]);

  const discardDraft = useCallback(
    async (targetDraftId?: string) => {
      if (!traderId) return;
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
      const idToClear = targetDraftId || pendingResumeDraft?.id || draft?.id;
      if (idToClear) {
        const res = await fetch(`/api/trader/drafts?draftId=${encodeURIComponent(idToClear)}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || "Failed to discard draft from database");
        }
      }
      await consignmentService.clearDraft(traderId, idToClear);

      if (!targetDraftId || targetDraftId === draft?.id) {
        const fresh = createEmptyDraft(traderId);
        latestDraftRef.current = fresh;
        setDraft(fresh);
        setSaveState("idle");
        setLastSavedAt(null);
      }
      setPendingResumeDraft(null);
    },
    [traderId, pendingResumeDraft?.id, draft?.id]
  );

  const resetForNewConsignment = useCallback(() => {
    if (!traderId) return;
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
    }
    const fresh = createEmptyDraft(traderId);
    latestDraftRef.current = fresh;
    setDraft(fresh);
    setPendingResumeDraft(null);
    setSaveState("idle");
    setLastSavedAt(null);
  }, [traderId]);

  return {
    draft,
    loading,
    saveState,
    lastSavedAt,
    pendingResumeDraft,
    updateDraft,
    resumePendingDraft,
    discardDraft,
    resetForNewConsignment,
  };
}
