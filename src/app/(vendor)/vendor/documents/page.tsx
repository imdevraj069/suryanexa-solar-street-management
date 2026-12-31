"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, FileCheck2, Upload } from "lucide-react";
import type { WarrantyHandover, WarrantyHandoverDoc } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { vendorPortalService } from "@/services/vendor/vendorPortalService";

export default function VendorDocumentsPage() {
  const [items, setItems] = useState<WarrantyHandover[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<WarrantyHandover | null>(null);
  const [serialText, setSerialText] = useState("");
  const [warrantyMonths, setWarrantyMonths] = useState(60);
  const [warrantyCard, setWarrantyCard] = useState<File | null>(null);
  const [testReport, setTestReport] = useState<File | null>(null);
  const [datasheet, setDatasheet] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await vendorPortalService.listWarrantyHandovers();
      setItems(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load warranty records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => void load(), 0);
    return () => clearTimeout(id);
  }, [load]);

  const openEditor = (w: WarrantyHandover) => {
    setActive(w);
    setSerialText(w.serialNumbers.join("\n"));
    setWarrantyMonths(w.warrantyMonths);
    setWarrantyCard(null);
    setTestReport(null);
    setDatasheet(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active) return;
    setBusy(true);
    try {
      const files: Array<{ kind: WarrantyHandoverDoc["kind"]; file: File }> = [];
      if (warrantyCard) files.push({ kind: "WARRANTY_CARD", file: warrantyCard });
      if (testReport) files.push({ kind: "TEST_REPORT", file: testReport });
      if (datasheet) files.push({ kind: "DATASHEET", file: datasheet });

      await vendorPortalService.submitWarrantyHandover({
        handoverId: active.id,
        serialNumbers: serialText.split(/[\n,]+/),
        warrantyMonths,
        files,
      });
      toast.success("Warranty documents submitted for Surya Sangam review.");
      setActive(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
          Warranty & Documents
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Submit serial numbers, warranty cards, test reports, and datasheets (PDF/JPG/PNG, max 10 MB) for delivered consignments.
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center">
          <FileCheck2 className="mx-auto h-10 w-10 text-zinc-300" />
          <p className="mt-3 text-sm font-semibold text-zinc-800">
            No warranty handovers pending
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((w) => (
            <div
              key={w.id}
              className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-base font-bold text-zinc-950">
                    {w.productName}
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
                <p className="mt-1 text-xs text-zinc-600">
                  Consignment {w.consignmentId}
                  {w.poId ? ` · PO ${w.poId}` : ""} · Serials:{" "}
                  {w.serialNumbers.length}/{w.quantity} · Warranty:{" "}
                  {w.warrantyMonths} months · Docs: {w.documents.length}
                </p>
                {w.rejectionReason && (
                  <p className="mt-1 text-xs font-semibold text-rose-700">
                    Rejected: {w.rejectionReason}
                  </p>
                )}
              </div>
              {w.status !== "ACCEPTED" ? (
                <Button
                  type="button"
                  size="sm"
                  leftIcon={<Upload className="h-3.5 w-3.5" />}
                  onClick={() => openEditor(w)}
                >
                  {w.status === "SUBMITTED" ? "Update Docs" : "Upload Docs"}
                </Button>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Verified
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={Boolean(active)}
        onClose={() => setActive(null)}
        title={active ? `Warranty Handover · ${active.productName}` : "Warranty"}
        size="lg"
      >
        {active && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Warranty Period (Months)"
              type="number"
              min={6}
              max={300}
              value={String(warrantyMonths)}
              onChange={(e) => setWarrantyMonths(Number(e.target.value) || 60)}
              required
            />
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">
                Serial Numbers (one per line or comma-separated — target{" "}
                {active.quantity})
              </label>
              <textarea
                rows={4}
                value={serialText}
                onChange={(e) => setSerialText(e.target.value)}
                placeholder="SN-2026-0001&#10;SN-2026-0002"
                className="w-full rounded-xl border border-zinc-200 p-3 font-mono text-xs outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                {
                  label: "Warranty Card",
                  file: warrantyCard,
                  set: setWarrantyCard,
                },
                { label: "Test Report", file: testReport, set: setTestReport },
                { label: "Datasheet", file: datasheet, set: setDatasheet },
              ].map((doc) => (
                <label
                  key={doc.label}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-3 text-center text-xs hover:border-emerald-400"
                >
                  <Upload className="mb-1 h-4 w-4 text-zinc-500" />
                  <span className="font-bold text-zinc-800">{doc.label}</span>
                  <span className="mt-0.5 max-w-full truncate text-[11px] text-emerald-700">
                    {doc.file ? doc.file.name : "PDF / JPG / PNG"}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png"
                    className="hidden"
                    onChange={(e) => doc.set(e.target.files?.[0] ?? null)}
                  />
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setActive(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Uploading..." : "Submit Warranty Package"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
