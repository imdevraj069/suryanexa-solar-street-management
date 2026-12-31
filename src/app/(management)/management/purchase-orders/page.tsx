"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ClipboardList,
  FileText,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type {
  AgreementTemplate,
  ProductCategory,
  PurchaseOrder,
  PurchaseOrderStatus,
  VendorAccount,
} from "@/types";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { formatDateTime } from "@/lib/formatters";
import { can } from "@/lib/permissions";
import { useStaff } from "@/features/management/context/StaffContext";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { poAdminService } from "@/services/management/poAdminService";
import { computePoTatHealth, PO_STATUS_META } from "@/services/shared/poCore";

const CATEGORIES: ProductCategory[] = [
  "Solar Panel",
  "Battery",
  "LED Luminaire",
  "Pole",
  "Controller",
  "Wiring/Accessories",
  "Other",
];

function badgeTone(variant: string): "green" | "amber" | "red" | "zinc" {
  if (variant === "green" || variant === "emerald") return "green";
  if (variant === "amber") return "amber";
  if (variant === "red") return "red";
  return "zinc";
}

export default function ManagementPurchaseOrdersPage() {
  const staff = useStaff();
  const canCreate = staff ? can(staff.role, "po.create") : false;

  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [vendors, setVendors] = useState<VendorAccount[]>([]);
  const [templates, setTemplates] = useState<AgreementTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<PurchaseOrderStatus | "ALL">("ALL");

  const [createOpen, setCreateOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Create PO form
  const [projectName, setProjectName] = useState("UP East Solar Street Lighting Phase 2");
  const [vendorId, setVendorId] = useState("");
  const [requiredByDate, setRequiredByDate] = useState("2027-01-20");
  const [lines, setLines] = useState([
    {
      productName: "120W Mono-PERC Solar Panel",
      category: "Solar Panel" as ProductCategory,
      spec: "120W 12V ALMM",
      brand: "SuryaGrid",
      quantity: 50,
      unit: "pcs",
      unitPriceInr: 4200,
      deliverySiteName: "Koraon Block Cluster, Prayagraj",
      consignmentLabel: "A",
    },
  ]);

  // New template form
  const [tplTitle, setTplTitle] = useState("");
  const [tplBody, setTplBody] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [poRes, vList, tList] = await Promise.all([
        poAdminService.listPurchaseOrders({
          search,
          status: statusFilter,
        }),
        poAdminService.listVendorAccounts(),
        poAdminService.listAgreementTemplates(),
      ]);
      setPos(poRes.items);
      setVendors(vList);
      setTemplates(tList);
      setVendorId((prev) => prev || vList.find((v) => v.status === "ACTIVE")?.id || "");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load POs.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const id = setTimeout(() => void loadData(), 200);
    return () => clearTimeout(id);
  }, [loadData]);

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorId) {
      toast.error("Select a vendor.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await poAdminService.createAndIssuePo({
        projectId: "proj-up-east-2",
        projectName,
        vendorId,
        requiredByDate: new Date(`${requiredByDate}T18:00:00.000Z`).toISOString(),
        standardTermsTemplateId: templates[0]?.id,
        lines: lines.map((l, idx) => ({
          ...l,
          productId: `prod-po-${idx + 1}`,
          serialTracking: l.category === "Solar Panel" || l.category === "Battery",
          warrantyMonths: l.category === "Solar Panel" ? 120 : 60,
        })),
      });
      toast.success(`Issued ${created.id} to ${created.vendorCompany}`);
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to issue PO.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplTitle.trim() || !tplBody.trim()) return;
    setSubmitting(true);
    try {
      const tpl = await poAdminService.createAgreementTemplate({
        title: tplTitle,
        bodyText: tplBody,
      });
      toast.success(`Published agreement template v${tpl.version}`);
      setTplTitle("");
      setTplBody("");
      setTplOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to publish template.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <ManagementBreadcrumbs
            items={[
              { label: "Console", href: "/management/dashboard" },
              { label: "Purchase Orders" },
            ]}
          />
          <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
            Purchase Orders
          </h1>
          <p className="text-sm text-zinc-600">
            Issue POs to onboarded vendors, review change requests, and monitor factory progress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            leftIcon={<FileText className="h-4 w-4" />}
            onClick={() => setTplOpen(true)}
          >
            Terms ({templates.length})
          </Button>
          {canCreate && (
            <Button
              type="button"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setCreateOpen(true)}
            >
              Create & Issue PO
            </Button>
          )}
        </div>
      </div>

      {/* Unwrapped toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PO ID, vendor, or project..."
            className="h-10 w-full rounded-full border border-zinc-200 bg-white pl-10 pr-4 text-sm text-zinc-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>
        <div className="w-full sm:w-56">
          <Select
            aria-label="Filter by PO status"
            value={statusFilter}
            onChange={(val) => setStatusFilter(val as PurchaseOrderStatus | "ALL")}
            options={[
              { value: "ALL", label: "All Statuses" },
              ...Object.entries(PO_STATUS_META).map(([value, meta]) => ({
                value,
                label: meta.label,
              })),
            ]}
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-white/80" />
          ))}
        </div>
      ) : pos.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center">
          <ClipboardList className="mx-auto h-10 w-10 text-zinc-300" />
          <p className="mt-3 text-sm font-semibold text-zinc-800">
            No purchase orders found
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {pos.map((po) => {
            const meta = PO_STATUS_META[po.status];
            const tat = computePoTatHealth(po, 1797772800000);
            return (
              <Link
                key={po.id}
                href={`/management/purchase-orders/${po.id}`}
                className="block rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm transition-all hover:border-emerald-300 hover:shadow-md"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-extrabold text-zinc-950">
                        {po.id}
                      </span>
                      <Badge variant={badgeTone(meta.variant)}>{meta.label}</Badge>
                      {tat.health === "DELAYED" && (
                        <Badge variant="red">Overdue TAT</Badge>
                      )}
                      {tat.health === "AT_RISK" && (
                        <Badge variant="amber">At Risk</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-medium text-zinc-800">
                      {po.vendorCompany} · <span className="text-zinc-500">{po.projectName}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {po.lines.length} line item(s) · Issued {formatDateTime(po.issueDate)} · Due{" "}
                      {formatDateTime(po.requiredByDate)}
                    </p>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <p className="font-display text-lg font-extrabold text-zinc-950">
                      ₹{po.totalInr.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[11px] font-medium text-emerald-700">
                      Terms v{po.standardTermsVersion}
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Create PO Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create & Issue Purchase Order"
        size="lg"
      >
        <form onSubmit={handleCreatePo} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Project Name"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              required
            />
            <Input
              label="Required By Date"
              type="date"
              value={requiredByDate}
              onChange={(e) => setRequiredByDate(e.target.value)}
              required
            />
          </div>
          <Select
            label="Vendor / Supplier"
            value={vendorId}
            onChange={setVendorId}
            options={vendors.map((v) => ({
              value: v.id,
              label: `${v.company} (${v.vendorCode})${v.status === "SUSPENDED" ? " — SUSPENDED" : ""}`,
            }))}
          />

          <div className="space-y-2 rounded-2xl border border-zinc-200 bg-zinc-50/60 p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                Line Items
              </p>
              <button
                type="button"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    {
                      productName: "",
                      category: "LED Luminaire",
                      spec: "",
                      brand: "",
                      quantity: 20,
                      unit: "pcs",
                      unitPriceInr: 1800,
                      deliverySiteName: "Prayagraj Depot",
                      consignmentLabel: String.fromCharCode(65 + prev.length),
                    },
                  ])
                }
                className="text-xs font-bold text-emerald-700 hover:underline"
              >
                + Add line
              </button>
            </div>
            {lines.map((line, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-xl bg-white p-3 border border-zinc-200 sm:grid-cols-6"
              >
                <div className="sm:col-span-2">
                  <Input
                    label="Product"
                    value={line.productName}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, productName: e.target.value } : x
                        )
                      )
                    }
                    required
                  />
                </div>
                <Select
                  label="Category"
                  value={line.category}
                  onChange={(val) =>
                    setLines((prev) =>
                      prev.map((x, i) =>
                        i === idx ? { ...x, category: val as ProductCategory } : x
                      )
                    )
                  }
                  options={CATEGORIES.map((c) => ({ value: c, label: c }))}
                />
                <Input
                  label="Qty"
                  type="number"
                  min={1}
                  value={String(line.quantity)}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((x, i) =>
                        i === idx
                          ? { ...x, quantity: Number(e.target.value) || 1 }
                          : x
                      )
                    )
                  }
                  required
                />
                <Input
                  label="Unit ₹"
                  type="number"
                  min={1}
                  value={String(line.unitPriceInr)}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((x, i) =>
                        i === idx
                          ? { ...x, unitPriceInr: Number(e.target.value) || 1 }
                          : x
                      )
                    )
                  }
                  required
                />
                <div className="flex items-end justify-end">
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setLines((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                      aria-label="Remove line"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Issuing..." : "Issue Purchase Order"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Agreement Templates Modal */}
      <Modal
        isOpen={tplOpen}
        onClose={() => setTplOpen(false)}
        title="Agreement Templates"
        size="lg"
      >
        <div className="space-y-4">
          <div className="space-y-2 max-h-60 overflow-y-auto surya-scrollbar">
            {templates.map((t) => (
              <div
                key={t.id}
                className="rounded-xl border border-zinc-200 bg-zinc-50 p-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-zinc-900">
                    {t.title} <span className="text-emerald-700">v{t.version}</span>
                  </p>
                  <span className="text-[11px] text-zinc-500">
                    {formatDateTime(t.createdAt)}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-zinc-600">
                  {t.bodyText}
                </p>
              </div>
            ))}
          </div>

          {canCreate && (
            <form
              onSubmit={handleCreateTemplate}
              className="space-y-3 border-t border-zinc-200 pt-4"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                Publish New Version (existing signed agreements keep their version)
              </p>
              <Input
                label="Template Title"
                placeholder="Standard Solar Supply Agreement 2027"
                value={tplTitle}
                onChange={(e) => setTplTitle(e.target.value)}
                required
              />
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Terms & Conditions Body
                </label>
                <textarea
                  rows={4}
                  value={tplBody}
                  onChange={(e) => setTplBody(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 p-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  placeholder="Enter full terms and warranty clauses..."
                  required
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={submitting}>
                  Publish Template
                </Button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </div>
  );
}
