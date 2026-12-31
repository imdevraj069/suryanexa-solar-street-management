"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSignature,
  Package,
  Truck,
  Upload,
} from "lucide-react";
import type {
  AgreementTemplate,
  DispatchLink,
  PoChangeRequest,
  ProcurementStage,
  ProcurementUpdate,
  PurchaseOrder,
  SignedAgreement,
  WarrantyHandover,
} from "@/types";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { PortalBreadcrumbs } from "@/components/shell/PortalBreadcrumbs";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { formatDateTime } from "@/lib/formatters";
import { vendorPortalService } from "@/services/vendor/vendorPortalService";
import { PO_STATUS_META } from "@/services/shared/poCore";
import { downloadSignedAgreementPdf } from "@/features/vendor/utils/agreementPdf";

const STAGES: Array<{ value: ProcurementStage; label: string }> = [
  { value: "MATERIALS_SOURCED", label: "Materials Sourced" },
  { value: "IN_MANUFACTURING", label: "In Manufacturing" },
  { value: "QC_AT_FACTORY", label: "QC at Factory" },
  { value: "READY", label: "Ready for Dispatch" },
];

export default function VendorPurchaseOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const poId = params?.id || "";

  const [loading, setLoading] = useState(true);
  const [po, setPo] = useState<PurchaseOrder | null>(null);
  const [changeRequests, setChangeRequests] = useState<PoChangeRequest[]>([]);
  const [template, setTemplate] = useState<AgreementTemplate | null>(null);
  const [signedAgreement, setSignedAgreement] = useState<SignedAgreement | null>(null);
  const [updates, setUpdates] = useState<ProcurementUpdate[]>([]);
  const [dispatchLinks, setDispatchLinks] = useState<DispatchLink[]>([]);
  const [warranties, setWarranties] = useState<WarrantyHandover[]>([]);
  const [isOverdue, setIsOverdue] = useState(false);
  const [slaInterval, setSlaInterval] = useState(48);

  // Action modals
  const [declineOpen, setDeclineOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState("");

  const [crOpen, setCrOpen] = useState(false);
  const [crDate, setCrDate] = useState("");
  const [crReason, setCrReason] = useState("");

  const [signOpen, setSignOpen] = useState(false);
  const [scrolledEnd, setScrolledEnd] = useState(false);
  const [typedName, setTypedName] = useState("");
  const [agreeChecked, setAgreeChecked] = useState(false);

  // Procurement update form
  const [stage, setStage] = useState<ProcurementStage>("IN_MANUFACTURING");
  const [percent, setPercent] = useState(60);
  const [expectedDate, setExpectedDate] = useState("2027-01-10");
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const detail = await vendorPortalService.getPurchaseOrderDetail(poId);
      setPo(detail.po);
      setChangeRequests(detail.changeRequests);
      setTemplate(detail.agreementTemplate);
      setSignedAgreement(detail.signedAgreement);
      setUpdates(detail.procurementUpdates);
      setDispatchLinks(detail.dispatchLinks);
      setWarranties(detail.warranties);
      setIsOverdue(detail.isUpdateOverdue);
      setSlaInterval(detail.slaUpdateIntervalHours);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load PO.");
    } finally {
      setLoading(false);
    }
  }, [poId]);

  useEffect(() => {
    const id = setTimeout(() => void load(), 0);
    return () => clearTimeout(id);
  }, [load]);

  const handleAccept = async () => {
    if (!po) return;
    setBusy(true);
    try {
      await vendorPortalService.acceptPurchaseOrder(po.id);
      toast.success("Purchase Order accepted. Please sign the agreement.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Accept failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleDecline = async () => {
    if (!po) return;
    setBusy(true);
    try {
      await vendorPortalService.declinePurchaseOrder(po.id, declineReason);
      toast.success("Purchase Order declined.");
      setDeclineOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Decline failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRequestChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!po) return;
    setBusy(true);
    try {
      await vendorPortalService.requestPoChange({
        poId: po.id,
        proposedChanges: [
          {
            field: "requiredByDate",
            label: "Required By Date",
            oldValue: po.requiredByDate.slice(0, 10),
            newValue: crDate || po.requiredByDate.slice(0, 10),
          },
        ],
        reason: crReason,
      });
      toast.success("Change request submitted to Surya Sangam.");
      setCrOpen(false);
      setCrReason("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleSignAgreement = async () => {
    if (!po || !template) return;
    setBusy(true);
    try {
      const res = await vendorPortalService.signAgreement({
        poId: po.id,
        templateId: template.id,
        typedSignatureName: typedName,
      });
      toast.success("Agreement signed! Download your PDF copy below.");
      setSignOpen(false);
      await downloadSignedAgreementPdf(res.po, template, res.signedAgreement);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Signing failed.");
    } finally {
      setBusy(false);
    }
  };

  const handlePostUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!po || !note.trim()) return;
    setBusy(true);
    try {
      await vendorPortalService.postProcurementUpdate({
        poId: po.id,
        stage,
        percentComplete: percent,
        expectedReadyDate: new Date(`${expectedDate}T18:00:00.000Z`).toISOString(),
        note,
        photos,
      });
      toast.success("Procurement update logged.");
      setNote("");
      setPhotos([]);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleMarkLineReady = async (lineId: string) => {
    if (!po) return;
    setBusy(true);
    try {
      await vendorPortalService.markLineReady(po.id, lineId);
      toast.success("Line marked ready for dispatch.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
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
  if (!po) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
        <p className="text-sm font-semibold text-zinc-700">
          Purchase order not found.
        </p>
      </div>
    );
  }

  const meta = PO_STATUS_META[po.status];
  const canDispatch = [
    "AGREEMENT_SIGNED",
    "IN_PRODUCTION",
    "PARTIALLY_READY",
    "READY_FOR_DISPATCH",
    "DISPATCHED",
    "PARTIALLY_DELIVERED",
  ].includes(po.status);

  const canPostUpdate = [
    "AGREEMENT_SIGNED",
    "IN_PRODUCTION",
    "PARTIALLY_READY",
    "READY_FOR_DISPATCH",
  ].includes(po.status);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <PortalBreadcrumbs
            rootLabel="Vendor"
            rootHref="/vendor/dashboard"
            items={[
              { label: "Purchase Orders", href: "/vendor/purchase-orders" },
              { label: po.id },
            ]}
          />
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-extrabold text-zinc-950">
              {po.id}
            </h1>
            <Badge
              variant={
                meta.variant === "green" || meta.variant === "emerald"
                  ? "green"
                  : meta.variant === "amber"
                    ? "amber"
                    : meta.variant === "red"
                      ? "red"
                      : "zinc"
              }
            >
              {meta.label}
            </Badge>
          </div>
          <p className="text-sm text-zinc-600">
            {po.projectName} · Total ₹{po.totalInr.toLocaleString("en-IN")} · Due{" "}
            {formatDateTime(po.requiredByDate)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {po.status === "ISSUED" && (
            <>
              <Button
                type="button"
                disabled={busy}
                leftIcon={<CheckCircle2 className="h-4 w-4" />}
                onClick={() => void handleAccept()}
              >
                Accept PO
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setCrDate(po.requiredByDate.slice(0, 10));
                  setCrOpen(true);
                }}
              >
                Request Change
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={busy}
                onClick={() => setDeclineOpen(true)}
              >
                Decline
              </Button>
            </>
          )}
          {(po.status === "ACCEPTED" || po.status === "AGREEMENT_PENDING") && (
            <Button
              type="button"
              leftIcon={<FileSignature className="h-4 w-4" />}
              onClick={() => setSignOpen(true)}
            >
              Sign Agreement
            </Button>
          )}
          {canDispatch && (
            <Link href={`/vendor/dispatch/new?po=${encodeURIComponent(po.id)}`}>
              <Button type="button" leftIcon={<Truck className="h-4 w-4" />}>
                Dispatch Now
              </Button>
            </Link>
          )}
        </div>
      </div>

      {isOverdue && (
        <div className="flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600" />
          <p>
            <strong>Procurement update overdue:</strong> No factory progress
            logged within the {slaInterval}-hour SLA window. Please post an update below.
          </p>
        </div>
      )}

      {/* Line items */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-zinc-950">
          <Package className="h-4 w-4 text-emerald-600" />
          Line Items
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-zinc-500">
                <th className="py-2 pr-3">Item</th>
                <th className="py-2 pr-3">Ordered</th>
                <th className="py-2 pr-3">Ready</th>
                <th className="py-2 pr-3">Dispatched</th>
                <th className="py-2 pr-3">Delivered</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {po.lines.map((l) => (
                <tr key={l.lineId}>
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold text-zinc-900">{l.productName}</p>
                    <p className="text-[11px] text-zinc-500">
                      {l.deliverySiteName} · Label {l.consignmentLabel}
                    </p>
                  </td>
                  <td className="py-2.5 pr-3 font-medium">
                    {l.quantity} {l.unit}
                  </td>
                  <td className="py-2.5 pr-3">{l.readyQuantity}</td>
                  <td className="py-2.5 pr-3">{l.dispatchedQuantity}</td>
                  <td className="py-2.5 pr-3">{l.deliveredQuantity}</td>
                  <td className="py-2.5 text-right">
                    {canPostUpdate && l.readyQuantity < l.quantity ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void handleMarkLineReady(l.lineId)}
                      >
                        Mark Ready
                      </Button>
                    ) : (
                      <span className="text-[11px] font-semibold text-emerald-700">
                        {l.readyQuantity >= l.quantity ? "Ready" : "—"}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Agreement section */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-zinc-950">
            <FileSignature className="h-4 w-4 text-emerald-600" />
            Terms & Agreement {template ? `(v${template.version})` : ""}
          </h2>
          {signedAgreement && template && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={() =>
                void downloadSignedAgreementPdf(po, template, signedAgreement)
              }
            >
              Download PDF
            </Button>
          )}
        </div>
        {signedAgreement ? (
          <p className="mt-2 text-sm text-emerald-800">
            Signed by <strong>{signedAgreement.typedSignatureName}</strong> on{" "}
            {formatDateTime(signedAgreement.acceptedAt)}.
          </p>
        ) : (
          <p className="mt-2 text-sm text-zinc-600">
            Agreement must be signed before dispatching any consignment against
            this PO.
          </p>
        )}
      </div>

      {/* Procurement updates */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4">
        <h2 className="font-display text-base font-bold text-zinc-950">
          Procurement Updates (Append-Only)
        </h2>

        {canPostUpdate && (
          <form
            onSubmit={handlePostUpdate}
            className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Select
                label="Stage"
                value={stage}
                onChange={(val) => setStage(val as ProcurementStage)}
                options={STAGES}
              />
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Progress: {percent}%
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={percent}
                  onChange={(e) => setPercent(Number(e.target.value))}
                  className="mt-2 w-full accent-emerald-600"
                />
              </div>
              <Input
                label="Expected Ready Date"
                type="date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                required
              />
            </div>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Factory progress note (batch status, QC notes, packing status)..."
              className="w-full rounded-xl border border-zinc-200 bg-white p-3 text-sm outline-none focus:border-emerald-500"
              required
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50">
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {photos.length > 0
                    ? `${photos.length} photo(s) selected`
                    : "Attach photos (max 5)"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const list = Array.from(e.target.files ?? []).slice(0, 5);
                    setPhotos(list);
                  }}
                />
              </label>
              <Button type="submit" size="sm" disabled={busy}>
                Post Update
              </Button>
            </div>
          </form>
        )}

        {updates.length === 0 ? (
          <p className="text-sm text-zinc-500">No procurement updates posted yet.</p>
        ) : (
          <div className="space-y-2.5">
            {updates.map((u) => (
              <div
                key={u.id}
                className="rounded-xl border border-zinc-100 bg-zinc-50 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-900">
                    {u.stage.replaceAll("_", " ")} · {u.percentComplete}%
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    {formatDateTime(u.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-700">{u.note}</p>
                {u.photoAssetIds.length > 0 && (
                  <p className="mt-1 text-[11px] font-medium text-emerald-700">
                    {u.photoAssetIds.length} factory photo(s) attached
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Change requests & dispatches */}
      {(changeRequests.length > 0 || dispatchLinks.length > 0 || warranties.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {changeRequests.length > 0 && (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-2">
              <h3 className="font-display text-sm font-bold text-zinc-950">
                Change Request Thread
              </h3>
              {changeRequests.map((cr) => (
                <div
                  key={cr.id}
                  className="rounded-xl bg-zinc-50 p-3 text-xs space-y-1"
                >
                  <div className="flex justify-between">
                    <span className="font-bold">{cr.status}</span>
                    <span className="text-zinc-500">
                      {formatDateTime(cr.createdAt)}
                    </span>
                  </div>
                  <p className="text-zinc-700">{cr.reason}</p>
                  {cr.managementReply && (
                    <p className="text-emerald-800 font-medium">
                      Surya Sangam: {cr.managementReply}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {dispatchLinks.length > 0 && (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-2">
              <h3 className="font-display text-sm font-bold text-zinc-950">
                Dispatched Consignments
              </h3>
              {dispatchLinks.map((dl) => (
                <Link
                  key={dl.id}
                  href={`/vendor/consignments/${dl.consignmentId}`}
                  className="block rounded-xl border border-zinc-100 bg-zinc-50 p-3 text-xs hover:border-emerald-300"
                >
                  <p className="font-bold text-zinc-900">{dl.consignmentId}</p>
                  <p className="text-zinc-500">{formatDateTime(dl.createdAt)}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Decline Modal */}
      <Modal
        isOpen={declineOpen}
        onClose={() => setDeclineOpen(false)}
        title={`Decline ${po.id}`}
      >
        <div className="space-y-4">
          <textarea
            rows={3}
            value={declineReason}
            onChange={(e) => setDeclineReason(e.target.value)}
            placeholder="Reason for declining this PO..."
            className="w-full rounded-xl border border-zinc-200 p-3 text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeclineOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => void handleDecline()}>
              Confirm Decline
            </Button>
          </div>
        </div>
      </Modal>

      {/* Request Change Modal */}
      <Modal
        isOpen={crOpen}
        onClose={() => setCrOpen(false)}
        title={`Request Change · ${po.id}`}
      >
        <form onSubmit={handleRequestChange} className="space-y-4">
          <Input
            label="Proposed Required-By Date"
            type="date"
            value={crDate}
            onChange={(e) => setCrDate(e.target.value)}
            required
          />
          <textarea
            rows={3}
            value={crReason}
            onChange={(e) => setCrReason(e.target.value)}
            placeholder="Explain why you need a schedule/price/qty adjustment..."
            className="w-full rounded-xl border border-zinc-200 p-3 text-sm"
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCrOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Submit Request
            </Button>
          </div>
        </form>
      </Modal>

      {/* Sign Agreement Modal with scroll-to-end gate */}
      <Modal
        isOpen={signOpen}
        onClose={() => setSignOpen(false)}
        title={template ? `${template.title} (v${template.version})` : "Sign Agreement"}
        size="lg"
      >
        <div className="space-y-4">
          <div
            onScroll={(e) => {
              const el = e.currentTarget;
              if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) {
                setScrolledEnd(true);
              }
            }}
            className="max-h-56 overflow-y-auto rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-700 whitespace-pre-line surya-scrollbar"
          >
            {template?.bodyText ||
              "Standard SuryaNEXA Supply Terms & Warranty Conditions."}
          </div>
          {!scrolledEnd && (
            <p className="text-[11px] font-medium text-amber-700">
              Scroll to the bottom of the agreement to enable signing.
            </p>
          )}
          <Input
            label="Type Full Legal Name (Digital Signature)"
            placeholder="e.g. Raghavendra Mishra"
            value={typedName}
            onChange={(e) => setTypedName(e.target.value)}
            disabled={!scrolledEnd}
          />
          <label className="flex items-start gap-2.5 text-xs text-zinc-700">
            <input
              type="checkbox"
              checked={agreeChecked}
              onChange={(e) => setAgreeChecked(e.target.checked)}
              disabled={!scrolledEnd}
              className="mt-0.5 accent-emerald-600"
            />
            <span>
              I accept all terms, delivery SLAs, and warranty clauses for{" "}
              <strong>{po.id}</strong>.
            </span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSignOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={busy || !scrolledEnd || !agreeChecked || typedName.trim().length < 3}
              onClick={() => void handleSignAgreement()}
            >
              Sign & Download PDF
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
