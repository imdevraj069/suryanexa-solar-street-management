"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { Send, Upload } from "lucide-react";
import type { Discrepancy } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { PortalBreadcrumbs } from "@/components/shell/PortalBreadcrumbs";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { formatDateTime } from "@/lib/formatters";
import { vendorPortalService } from "@/services/vendor/vendorPortalService";

export default function VendorDiscrepancyDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || "";

  const [loading, setLoading] = useState(true);
  const [disc, setDisc] = useState<Discrepancy | null>(null);
  const [message, setMessage] = useState("");
  const [actionType, setActionType] = useState<
    "EXPLANATION" | "ACCEPT_SHORTAGE" | "PROPOSE_REPLACEMENT"
  >("EXPLANATION");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await vendorPortalService.getDiscrepancy(id);
      setDisc(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load discrepancy.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const tid = setTimeout(() => void load(), 0);
    return () => clearTimeout(tid);
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disc || !message.trim()) return;
    setBusy(true);
    try {
      const updated = await vendorPortalService.submitDiscrepancyExplanation({
        discrepancyId: disc.id,
        message,
        actionType,
        attachments: files,
      });
      setDisc(updated);
      setMessage("");
      setFiles([]);
      toast.success("Response submitted to Surya Sangam.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit.");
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
  if (!disc) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
        <p className="text-sm font-semibold text-zinc-700">
          Discrepancy not found.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <PortalBreadcrumbs
          rootLabel="Vendor"
          rootHref="/vendor/dashboard"
          items={[
            { label: "Discrepancies", href: "/vendor/discrepancies" },
            { label: disc.id },
          ]}
        />
        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-extrabold text-zinc-950">
            {disc.id}
          </h1>
          <Badge variant={disc.status === "RESOLVED" ? "green" : "red"}>
            {disc.status.replaceAll("_", " ")}
          </Badge>
        </div>
        <p className="text-sm text-zinc-600">
          Consignment {disc.consignmentId} · {disc.siteName} · {disc.type}
        </p>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="mb-3 font-display text-base font-bold text-zinc-950">
          Affected Items
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-zinc-500">
                <th className="py-2 pr-3">Product</th>
                <th className="py-2 pr-3">Expected</th>
                <th className="py-2 pr-3">Received</th>
                <th className="py-2 pr-3">Damaged</th>
                <th className="py-2 text-right">Variance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {disc.affectedItems.map((item) => (
                <tr key={item.productId}>
                  <td className="py-2.5 pr-3 font-semibold text-zinc-900">
                    {item.productName}
                  </td>
                  <td className="py-2.5 pr-3">{item.expectedQty}</td>
                  <td className="py-2.5 pr-3">{item.receivedQty}</td>
                  <td className="py-2.5 pr-3">{item.damagedQty}</td>
                  <td className="py-2.5 text-right font-bold text-rose-700">
                    {item.varianceQty}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4">
        <h2 className="font-display text-base font-bold text-zinc-950">
          Resolution Thread
        </h2>
        <div className="space-y-2.5">
          {disc.thread.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-xl p-3 text-xs ${
                msg.authorRole === "vendor"
                  ? "bg-emerald-50 border border-emerald-200"
                  : "bg-zinc-50 border border-zinc-200"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-zinc-900">
                  {msg.authorName}{" "}
                  <span className="uppercase text-[10px] text-zinc-500">
                    ({msg.authorRole})
                  </span>
                </span>
                <span className="text-[10px] text-zinc-500">
                  {formatDateTime(msg.createdAt)}
                </span>
              </div>
              <p className="mt-1 text-zinc-800">{msg.message}</p>
            </div>
          ))}
        </div>

        {disc.status !== "RESOLVED" && (
          <form
            onSubmit={handleSubmit}
            className="space-y-3 border-t border-zinc-200 pt-4"
          >
            <div className="max-w-xs">
              <Select
                label="Response Type"
                value={actionType}
                onChange={(val) =>
                  setActionType(
                    val as
                      | "EXPLANATION"
                      | "ACCEPT_SHORTAGE"
                      | "PROPOSE_REPLACEMENT"
                  )
                }
                options={[
                  { value: "EXPLANATION", label: "Submit Explanation" },
                  { value: "ACCEPT_SHORTAGE", label: "Accept Shortage" },
                  {
                    value: "PROPOSE_REPLACEMENT",
                    label: "Propose Replacement Dispatch",
                  },
                ]}
              />
            </div>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your explanation or replacement plan..."
              className="w-full rounded-xl border border-zinc-200 p-3 text-sm outline-none focus:border-emerald-500"
              required
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50">
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {files.length > 0
                    ? `${files.length} attachment(s)`
                    : "Attach evidence"}
                </span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  className="hidden"
                  onChange={(e) =>
                    setFiles(Array.from(e.target.files ?? []).slice(0, 5))
                  }
                />
              </label>
              <Button
                type="submit"
                disabled={busy}
                leftIcon={<Send className="h-4 w-4" />}
              >
                Send Response
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
