"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertOctagon,
  ArrowLeft,
  CheckCircle2,
  Lock,
  MessageSquare,
  Package,
  RefreshCw,
  Send,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import type { Discrepancy } from "@/types";
import { can } from "@/lib/permissions";
import { formatDateTime } from "@/lib/formatters";
import { mediaService } from "@/services/shared/mediaService";
import { discrepancyService } from "@/services/management/discrepancyService";
import { useStaff } from "@/features/management/context/StaffContext";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { ViewerReadOnlyBanner } from "@/features/management/components/ModuleShellCard";
import { VideoPlayer } from "@/components/ui/VideoPlayer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

export default function DiscrepancyDetailPage() {
  const params = useParams<{ id: string }>();
  const staff = useStaff();
  const discrepancyId = params?.id || "";

  const [discrepancy, setDiscrepancy] = useState<Discrepancy | null>(null);
  const [loading, setLoading] = useState(true);
  const [evidenceItems, setEvidenceItems] = useState<
    Array<{ id: string; url: string; mimeType: string; fileName: string }>
  >([]);

  const [threadMsg, setThreadMsg] = useState("");
  const [postingMsg, setPostingMsg] = useState(false);

  const [explainModalOpen, setExplainModalOpen] = useState(false);
  const [explainNote, setExplainNote] = useState("");
  const [resolveModalOpen, setResolveModalOpen] = useState(false);
  const [resolutionType, setResolutionType] = useState<
    "ACCEPTED_ADJUSTED" | "REPLACEMENT_ORDERED" | "RESOLVED_WITH_NOTES"
  >("ACCEPTED_ADJUSTED");
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [submittingAction, setSubmittingAction] = useState(false);

  const canResolve = can(staff.role, "discrepancy:resolve");

  const loadDetail = useCallback(async () => {
    try {
      const data = await discrepancyService.get(discrepancyId);
      setDiscrepancy(data);
    } catch {
      toast.error("Failed to load discrepancy");
    } finally {
      setLoading(false);
    }
  }, [discrepancyId]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadDetail();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadDetail]);

  useEffect(() => {
    if (!discrepancy) return;
    let active = true;
    const urls: string[] = [];

    async function hydrateEvidence(ids: string[]) {
      const list: Array<{
        id: string;
        url: string;
        mimeType: string;
        fileName: string;
      }> = [];
      for (const id of ids) {
        const rec = await mediaService.getBlob(id);
        if (active && rec) {
          const u = URL.createObjectURL(rec.blob);
          urls.push(u);
          list.push({
            id,
            url: u,
            mimeType: rec.meta.mimeType,
            fileName: rec.meta.fileName,
          });
        }
      }
      if (active) setEvidenceItems(list);
    }

    const allIds = new Set<string>(discrepancy.evidenceAssetIds);
    discrepancy.thread.forEach((m) =>
      m.attachmentAssetIds?.forEach((a) => allIds.add(a))
    );
    void hydrateEvidence(Array.from(allIds));

    return () => {
      active = false;
      urls.forEach((u) => mediaService.revokeObjectUrl(u));
    };
  }, [discrepancy]);

  const handlePostMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!threadMsg.trim()) return;
    setPostingMsg(true);
    try {
      const updated = await discrepancyService.addThreadMessage(
        discrepancyId,
        threadMsg
      );
      setDiscrepancy(updated);
      setThreadMsg("");
      toast.success("Thread note posted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to post note");
    } finally {
      setPostingMsg(false);
    }
  };

  const handleAttachEvidence = async (file: File | undefined) => {
    if (!file) return;
    try {
      const asset = await mediaService.saveBlob(file, {
        kind: "discrepancy_evidence",
        fileName: file.name,
        mimeType: file.type,
      });
      const updated = await discrepancyService.addThreadMessage(
        discrepancyId,
        `Attached evidence file: ${asset.fileName}`,
        [asset.id]
      );
      setDiscrepancy(updated);
      toast.success("Evidence attached to thread");
    } catch {
      toast.error("Failed to store attachment");
    }
  };

  const handleRequestExplanation = async () => {
    setSubmittingAction(true);
    try {
      const updated = await discrepancyService.requestVendorExplanation(
        discrepancyId,
        explainNote
      );
      setDiscrepancy(updated);
      setExplainModalOpen(false);
      setExplainNote("");
      toast.success("Vendor explanation requested & notified");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleResolve = async () => {
    setSubmittingAction(true);
    try {
      const updated = await discrepancyService.resolve(
        discrepancyId,
        resolutionType,
        resolutionNotes
      );
      setDiscrepancy(updated);
      setResolveModalOpen(false);
      setResolutionNotes("");
      toast.success("Discrepancy resolved & payment milestone unlocked!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Resolution failed");
    } finally {
      setSubmittingAction(false);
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

  if (!discrepancy) {
    return (
      <div className="rounded-3xl border border-[#ece8dc] bg-white p-8 text-center">
        <h1 className="font-display text-xl font-bold text-zinc-950">
          Discrepancy Not Found
        </h1>
        <div className="mt-4">
          <Link href="/management/discrepancies">
            <Button type="button" variant="outline">
              Back to Discrepancies
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const isResolved = discrepancy.status === "RESOLVED";

  return (
    <div className="space-y-5">
      <div>
        <ManagementBreadcrumbs
          items={[
            { label: "Discrepancies", href: "/management/discrepancies" },
            { label: discrepancy.id },
          ]}
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/management/discrepancies"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <h1 className="font-mono text-2xl sm:text-3xl font-extrabold text-zinc-950">
                {discrepancy.id}
              </h1>
              <Badge variant={isResolved ? "green" : "red"} dot>
                {discrepancy.status.replace(/_/g, " ")}
              </Badge>
            </div>
            <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
              {discrepancy.vendorName} · Consignment{" "}
              <Link
                href={`/management/consignments/${discrepancy.consignmentId}`}
                className="font-mono font-bold text-emerald-700 hover:underline"
              >
                {discrepancy.consignmentId}
              </Link>{" "}
              · {discrepancy.siteName}
            </p>
          </div>
        </div>
      </div>

      <ViewerReadOnlyBanner contextLabel="Discrepancy resolution and vendor explanation requests" />

      {/* Payment Hold Status Banner */}
      <div
        className={cn(
          "flex items-center gap-3 rounded-2xl border p-4 text-xs sm:text-sm font-medium",
          isResolved
            ? "border-emerald-200 bg-emerald-50 text-emerald-950"
            : "border-rose-200 bg-[#FCE8E6] text-[#C5221F]"
        )}
      >
        {isResolved ? (
          <>
            <Unlock className="h-5 w-5 shrink-0 text-emerald-700" />
            <div>
              <strong>
                Resolved ({discrepancy.resolutionType?.replace(/_/g, " ")})
              </strong>
              {discrepancy.replacementConsignmentId && (
                <span className="ml-1 font-mono font-bold">
                  · Follow-up replacement ref: {discrepancy.replacementConsignmentId}
                </span>
              )}
              <p className="text-xs opacity-90 mt-0.5">
                {discrepancy.resolutionNotes} — Payment milestone is now unlocked
                as Eligible.
              </p>
            </div>
          </>
        ) : (
          <>
            <Lock className="h-5 w-5 shrink-0" />
            <span>
              <strong>Payment Milestone Held:</strong> Consignment{" "}
              {discrepancy.consignmentId} settlement remains locked until this
              discrepancy is resolved.
            </span>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left: Items Table + Evidence Gallery */}
        <div className="lg:col-span-6 space-y-5">
          <section className="rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-3">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-zinc-950">
              <Package className="h-4 w-4 text-emerald-700" />
              Items Sent vs Received
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500">
                    <th className="py-2 pr-3 font-semibold">Equipment</th>
                    <th className="py-2 px-2 font-semibold text-right">Sent</th>
                    <th className="py-2 px-2 font-semibold text-right">Rec</th>
                    <th className="py-2 px-2 font-semibold text-right">Dmg</th>
                    <th className="py-2 pl-2 font-semibold text-right">Var</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {discrepancy.affectedItems.map((it) => (
                    <tr key={it.productId}>
                      <td className="py-2.5 pr-3 font-semibold text-zinc-950">
                        {it.productName}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono">
                        {it.expectedQty}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-bold">
                        {it.receivedQty}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-rose-600 font-bold">
                        {it.damagedQty}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono text-rose-600 font-extrabold">
                        {it.varianceQty}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-zinc-950">
                <AlertOctagon className="h-4 w-4 text-rose-600" />
                Evidence Gallery ({evidenceItems.length})
              </h2>
              {canResolve && !isResolved && (
                <label className="inline-flex h-8 cursor-pointer items-center rounded-xl border border-zinc-200 bg-[#FAF8F3] px-3 font-sans text-xs font-semibold text-zinc-800 hover:bg-zinc-100">
                  <span>Add Evidence</span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="sr-only"
                    onChange={(e) =>
                      void handleAttachEvidence(e.target.files?.[0])
                    }
                  />
                </label>
              )}
            </div>

            {evidenceItems.length === 0 ? (
              <p className="font-sans text-xs text-zinc-500">
                No evidence media attached yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {evidenceItems.map((ev) => (
                  <div
                    key={ev.id}
                    className="overflow-hidden rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-2 space-y-1.5"
                  >
                    {ev.mimeType.startsWith("video/") ? (
                      <VideoPlayer src={ev.url} fileName={ev.fileName} />
                    ) : (
                      <img
                        src={ev.url}
                        alt={ev.fileName}
                        className="h-40 w-full rounded-xl bg-white object-contain"
                      />
                    )}
                    <p className="truncate font-mono text-[10px] text-zinc-500 px-1">
                      {ev.fileName}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right: Resolution Thread & Action Controls */}
        <div className="lg:col-span-6 space-y-5">
          <section className="rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-4">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-zinc-950">
              <MessageSquare className="h-4 w-4 text-emerald-700" />
              Resolution Thread ({discrepancy.thread.length})
            </h2>

            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {discrepancy.thread.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-zinc-950">
                        {msg.authorName}
                      </span>
                      <Badge
                        variant={
                          msg.authorRole === "installer"
                            ? "amber"
                            : msg.authorRole === "trader"
                            ? "slate"
                            : "emerald"
                        }
                        className="px-2 py-0 text-[10px] uppercase"
                      >
                        {msg.authorRole}
                      </Badge>
                    </div>
                    <span className="font-mono text-[10px] text-zinc-400">
                      {formatDateTime(msg.createdAt)}
                    </span>
                  </div>
                  <p className="font-sans text-zinc-700 leading-relaxed">
                    {msg.message}
                  </p>
                </div>
              ))}
            </div>

            {canResolve && (
              <form onSubmit={handlePostMessage} className="flex gap-2">
                <input
                  type="text"
                  value={threadMsg}
                  onChange={(e) => setThreadMsg(e.target.value)}
                  placeholder="Add comment for vendor, installer, or finance team..."
                  className="h-10 flex-1 rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 font-sans text-xs focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  isLoading={postingMsg}
                  disabled={!threadMsg.trim()}
                  leftIcon={<Send className="h-3.5 w-3.5" />}
                >
                  Send
                </Button>
              </form>
            )}

            {/* Resolution Actions */}
            {!isResolved && (
              <div className="border-t border-zinc-200/80 pt-4 space-y-2.5">
                <p className="font-display text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Resolution Actions
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!canResolve}
                    onClick={() => setExplainModalOpen(true)}
                    leftIcon={<RefreshCw className="h-3.5 w-3.5 text-amber-600" />}
                  >
                    Request Vendor Explanation
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!canResolve}
                    onClick={() => {
                      setResolutionType("ACCEPTED_ADJUSTED");
                      setResolveModalOpen(true);
                    }}
                  >
                    Accept Shortage &amp; Adjust
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!canResolve}
                    onClick={() => {
                      setResolutionType("REPLACEMENT_ORDERED");
                      setResolveModalOpen(true);
                    }}
                  >
                    Order Replacement (Stub)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={!canResolve}
                    onClick={() => {
                      setResolutionType("RESOLVED_WITH_NOTES");
                      setResolveModalOpen(true);
                    }}
                    leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  >
                    Mark Resolved with Notes
                  </Button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Request Vendor Explanation Modal */}
      <Modal
        isOpen={explainModalOpen}
        onClose={() => setExplainModalOpen(false)}
        title="Request Vendor Explanation"
        description={`Notifies ${discrepancy.vendorName} to inspect the shortage/damage claim.`}
        size="sm"
      >
        <div className="space-y-4">
          <textarea
            rows={3}
            value={explainNote}
            onChange={(e) => setExplainNote(e.target.value)}
            placeholder="Specify missing serials, damaged packaging, and deadline for response..."
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 font-sans text-xs focus:border-emerald-600 focus:bg-white focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setExplainModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={!explainNote.trim()}
              isLoading={submittingAction}
              onClick={handleRequestExplanation}
            >
              Send Request
            </Button>
          </div>
        </div>
      </Modal>

      {/* Resolve Discrepancy Modal */}
      <Modal
        isOpen={resolveModalOpen}
        onClose={() => setResolveModalOpen(false)}
        title="Resolve Discrepancy & Unlock Payment"
        description={`Outcome: ${resolutionType.replace(/_/g, " ")}`}
        size="sm"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="res-notes"
              className="block font-sans text-xs font-semibold text-zinc-800"
            >
              Settlement &amp; Audit Notes *
            </label>
            <textarea
              id="res-notes"
              rows={3}
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              placeholder="Document credit note, replacement PO stub, or final verification notes..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 font-sans text-xs focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setResolveModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!resolutionNotes.trim()}
              isLoading={submittingAction}
              onClick={handleResolve}
            >
              Confirm Resolution
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
