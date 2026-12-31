"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import {
  CheckCircle2,
  FileSignature,
  Package,
  XCircle,
} from "lucide-react";
import type {
  AgreementTemplate,
  PoChangeRequest,
  ProcurementUpdate,
  PurchaseOrder,
  SignedAgreement,
  WarrantyHandover,
} from "@/types";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { formatDateTime } from "@/lib/formatters";
import { can } from "@/lib/permissions";
import { useStaff } from "@/features/management/context/StaffContext";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { poAdminService } from "@/services/management/poAdminService";
import { PO_STATUS_META } from "@/services/shared/poCore";

export default function ManagementPurchaseOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const poId = params?.id || "";
  const staff = useStaff();
  const canCancel = staff ? can(staff.role, "po.cancel") : false;
  const canReviewCr = staff ? can(staff.role, "po.change.review") : false;
  const canReviewWar = staff ? can(staff.role, "warranty.review") : false;

  const [loading, setLoading] = useState(true);
  const [po, setPo] = useState<PurchaseOrder | null>(null);
  const [changeRequests, setChangeRequests] = useState<PoChangeRequest[]>([]);
  const [signedAgreement, setSignedAgreement] = useState<SignedAgreement | null>(null);
  const [template, setTemplate] = useState<AgreementTemplate | null>(null);
  const [updates, setUpdates] = useState<ProcurementUpdate[]>([]);
  const [warranties, setWarranties] = useState<WarrantyHandover[]>([]);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [crReply, setCrReply] = useState("");
  const [warRejectReason, setWarRejectReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const detail = await poAdminService.getPurchaseOrderDetail(poId);
      setPo(detail.po);
      setChangeRequests(detail.changeRequests);
      setSignedAgreement(detail.signedAgreement);
      setTemplate(detail.agreementTemplate);
      setUpdates(detail.procurementUpdates);
      setWarranties(detail.warranties);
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

  const handleCancel = async () => {
    if (!po) return;
    try {
      await poAdminService.cancelPo(po.id, cancelReason);
      toast.success(`Cancelled ${po.id}`);
      setCancelOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to cancel.");
    }
  };

  const handleCrDecision = async (
    requestId: string,
    decision: "ACCEPTED" | "REJECTED"
  ) => {
    try {
      await poAdminService.reviewChangeRequest({
        requestId,
        decision,
        reply: crReply || `Change request ${decision.toLowerCase()}.`,
      });
      toast.success(`Change request ${decision.toLowerCase()}`);
      setCrReply("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    }
  };

  const handleWarrantyDecision = async (
    handoverId: string,
    decision: "ACCEPTED" | "REJECTED"
  ) => {
    try {
      await poAdminService.reviewWarrantyHandover({
        handoverId,
        decision,
        rejectionReason: decision === "REJECTED" ? warRejectReason : undefined,
      });
      toast.success(`Warranty docs ${decision.toLowerCase()}`);
      setWarRejectReason("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Review failed.");
    }
  };

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-white/80" />;
  }
  if (!po) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
        <p className="text-sm font-semibold text-zinc-700">PO not found.</p>
      </div>
    );
  }

  const meta = PO_STATUS_META[po.status];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <ManagementBreadcrumbs
            items={[
              { label: "Console", href: "/management/dashboard" },
              { label: "Purchase Orders", href: "/management/purchase-orders" },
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
            {po.vendorCompany} · {po.projectName} · Total ₹
            {po.totalInr.toLocaleString("en-IN")}
          </p>
        </div>

        {canCancel &&
          !["CLOSED", "CANCELLED", "DECLINED"].includes(po.status) && (
            <Button
              type="button"
              variant="danger"
              onClick={() => setCancelOpen(true)}
            >
              Cancel PO
            </Button>
          )}
      </div>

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
                <th className="py-2 pr-3">Product</th>
                <th className="py-2 pr-3">Qty</th>
                <th className="py-2 pr-3">Ready</th>
                <th className="py-2 pr-3">Dispatched</th>
                <th className="py-2 pr-3">Delivered</th>
                <th className="py-2 text-right">Amount</th>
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
                  <td className="py-2.5 text-right font-bold">
                    ₹{(l.quantity * l.unitPriceInr).toLocaleString("en-IN")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Change requests */}
      {changeRequests.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-zinc-950">
            Vendor Change Requests
          </h2>
          {changeRequests.map((cr) => (
            <div
              key={cr.id}
              className="rounded-xl border border-amber-200 bg-white p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-900">
                  {cr.vendorCompany} · {formatDateTime(cr.createdAt)}
                </span>
                <Badge
                  variant={
                    cr.status === "ACCEPTED"
                      ? "green"
                      : cr.status === "REJECTED"
                        ? "red"
                        : "amber"
                  }
                >
                  {cr.status}
                </Badge>
              </div>
              <p className="text-sm text-zinc-700">{cr.reason}</p>
              <ul className="space-y-1 text-xs text-zinc-600">
                {cr.proposedChanges.map((ch, idx) => (
                  <li key={idx}>
                    • <strong>{ch.label}:</strong> {ch.oldValue} →{" "}
                    <span className="font-bold text-emerald-700">
                      {ch.newValue}
                    </span>
                  </li>
                ))}
              </ul>
              {cr.status === "PENDING" && canReviewCr && (
                <div className="pt-2 space-y-2">
                  <input
                    value={crReply}
                    onChange={(e) => setCrReply(e.target.value)}
                    placeholder="Management reply note..."
                    className="h-9 w-full rounded-xl border border-zinc-200 px-3 text-xs outline-none focus:border-emerald-500"
                  />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      onClick={() => void handleCrDecision(cr.id, "ACCEPTED")}
                    >
                      Accept Change
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      leftIcon={<XCircle className="h-3.5 w-3.5" />}
                      onClick={() => void handleCrDecision(cr.id, "REJECTED")}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Agreement status */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="mb-2 flex items-center gap-2 font-display text-base font-bold text-zinc-950">
          <FileSignature className="h-4 w-4 text-emerald-600" />
          Supply Agreement ({template ? `v${template.version}` : "Standard"})
        </h2>
        {signedAgreement ? (
          <p className="text-sm text-emerald-800">
            Signed by <strong>{signedAgreement.typedSignatureName}</strong> on{" "}
            {formatDateTime(signedAgreement.acceptedAt)} (v
            {signedAgreement.templateVersion}).
          </p>
        ) : (
          <p className="text-sm text-zinc-500">
            Awaiting vendor signature before dispatch.
          </p>
        )}
      </div>

      {/* Procurement updates */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="mb-3 font-display text-base font-bold text-zinc-950">
          Procurement Updates ({updates.length})
        </h2>
        {updates.length === 0 ? (
          <p className="text-sm text-zinc-500">No factory updates yet.</p>
        ) : (
          <div className="space-y-3">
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
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Warranty reviews */}
      {warranties.length > 0 && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-zinc-950">
            Warranty Handovers ({warranties.length})
          </h2>
          {warranties.map((w) => (
            <div
              key={w.id}
              className="rounded-xl border border-zinc-200 p-3 space-y-2"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-zinc-900">
                  {w.productName} ({w.quantity} units · {w.warrantyMonths}m)
                </p>
                <Badge
                  variant={
                    w.status === "ACCEPTED"
                      ? "green"
                      : w.status === "REJECTED"
                        ? "red"
                        : "amber"
                  }
                >
                  {w.status}
                </Badge>
              </div>
              <p className="text-xs text-zinc-600">
                Serials: {w.serialNumbers.length}/{w.quantity} · Docs:{" "}
                {w.documents.length}
              </p>
              {w.status === "SUBMITTED" && canReviewWar && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    value={warRejectReason}
                    onChange={(e) => setWarRejectReason(e.target.value)}
                    placeholder="Reason if rejecting..."
                    className="h-9 flex-1 rounded-xl border border-zinc-200 px-3 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleWarrantyDecision(w.id, "ACCEPTED")}
                  >
                    Accept Docs
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    onClick={() => void handleWarrantyDecision(w.id, "REJECTED")}
                  >
                    Reject
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={`Cancel ${po.id}`}
      >
        <div className="space-y-4">
          <textarea
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Reason for cancelling this Purchase Order..."
            className="w-full rounded-xl border border-zinc-200 p-3 text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCancelOpen(false)}
            >
              Keep PO
            </Button>
            <Button type="button" variant="danger" onClick={() => void handleCancel()}>
              Confirm Cancel
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
