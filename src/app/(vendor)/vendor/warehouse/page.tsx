"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft,
  Boxes,
  CheckCircle2,
  FileText,
  MapPin,
  Plus,
  RefreshCw,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";

interface StockSummaryRow {
  item_name: string;
  dispatched: number;
  receipt_in: number;
  cluster_out: number;
  available: number;
}

interface DistItemRow {
  id: string;
  item_name: string;
  unit: string;
  planned_qty: number;
  actual_arrived_qty: number | null;
  remarks: string | null;
}

interface DistRow {
  id: string;
  project_id: string;
  cluster_name: string;
  assigned_to: string | null;
  status: string;
  created_at: string;
  cluster_distribution_items: DistItemRow[];
}

interface EwayDocRow {
  id: string;
  project_id: string;
  consignment_id: string | null;
  document_number: string | null;
  drive_file_id: string;
  file_name: string;
  created_at: string;
  profiles: { full_name: string | null; email: string | null } | null;
}

interface ConsignmentRow {
  id: string;
  consignment_number: string;
  supply_packages: {
    project_id: string;
    projects: { id: string; name: string; code: string } | null;
  } | null;
}

interface MemberRow {
  user_id: string;
  org_role: string;
  profiles: { full_name: string | null; email: string | null } | null;
}

interface WarehousePayload {
  stockSummary: StockSummaryRow[];
  distributions: DistRow[];
  consignments: ConsignmentRow[];
  members: MemberRow[];
}

export default function VendorWarehousePage() {
  const [data, setData] = useState<WarehousePayload | null>(null);
  const [ewayDocs, setEwayDocs] = useState<EwayDocRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // E-Way Bill upload state
  const [ewayProjectId, setEwayProjectId] = useState("");
  const [ewayConsignmentId, setEwayConsignmentId] = useState("");
  const [ewayDocNo, setEwayDocNo] = useState("");
  const [ewayFileName, setEwayFileName] = useState("");
  const [ewayDriveId, setEwayDriveId] = useState("");

  // Cluster distribution creation state
  const [distProjectId, setDistProjectId] = useState("");
  const [clusterName, setClusterName] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [distItemName, setDistItemName] = useState("");
  const [distQty, setDistQty] = useState(10);

  // Arrival confirmation state
  const [arrivedMap, setArrivedMap] = useState<Record<string, number>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [whRes, ewRes] = await Promise.all([
        fetch("/api/vendor/warehouse", { cache: "no-store" }),
        fetch("/api/eway-bills", { cache: "no-store" }),
      ]);
      const whJson = await whRes.json();
      if (!whRes.ok) throw new Error(whJson.error || "Failed to load warehouse");
      setData(whJson as WarehousePayload);

      if (ewRes.ok) {
        const ewJson = await ewRes.json();
        setEwayDocs((ewJson.documents ?? []) as EwayDocRow[]);
      }

      const firstProj = whJson.consignments?.[0]?.supply_packages?.project_id;
      if (firstProj) {
        setEwayProjectId((p) => p || firstProj);
        setDistProjectId((p) => p || firstProj);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load warehouse");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const uniqueProjects = React.useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const c of data?.consignments ?? []) {
      const p = c.supply_packages?.projects;
      if (p && !map.has(p.id)) map.set(p.id, { id: p.id, name: p.name });
    }
    return Array.from(map.values());
  }, [data]);

  const handleAddEwayBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ewayProjectId) {
      toast.error("Select a project first");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/eway-bills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_id: ewayProjectId,
          consignment_id: ewayConsignmentId || null,
          document_number: ewayDocNo,
          file_name: ewayFileName || `${ewayDocNo}.pdf`,
          drive_file_id: ewayDriveId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save E-Way Bill");
      toast.success("E-Way Bill document saved");
      setEwayDocNo("");
      setEwayFileName("");
      setEwayDriveId("");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save E-Way Bill");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDistribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!distProjectId) {
      toast.error("Select a project first");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/vendor/warehouse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_distribution",
          project_id: distProjectId,
          cluster_name: clusterName,
          assigned_to: assignedTo || null,
          items: [
            {
              item_name: distItemName,
              unit: "Nos",
              planned_qty: distQty,
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create cluster distribution");
      toast.success("Cluster distribution created and deducted from warehouse ledger");
      setClusterName("");
      setDistItemName("");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create distribution");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmArrival = async (dist: DistRow) => {
    setBusy(true);
    try {
      const itemsPayload = dist.cluster_distribution_items.map((it) => ({
        distribution_item_id: it.id,
        actual_arrived_qty: arrivedMap[it.id] ?? it.actual_arrived_qty ?? it.planned_qty,
      }));
      const res = await fetch("/api/vendor/warehouse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "record_arrival",
          distribution_id: dist.id,
          items: itemsPayload,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to record cluster arrival");
      toast.success(`Cluster arrival recorded (${json.status})`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to record arrival");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 p-6 space-y-6">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <div>
            <Link
              href="/vendor/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:underline mb-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Vendor Portal
            </Link>
            <h1 className="text-2xl font-bold text-slate-900">
              Central Warehouse, E-Way Bills &amp; Cluster Distribution
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Auditable warehouse ledger, unlimited E-Way Bill archive, and cluster dispatch with arrival variance.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadAll}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        </div>

        {/* 1. Central Warehouse Stock Summary */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Boxes className="h-5 w-5 text-emerald-600" />
            <h2 className="text-lg font-bold text-slate-900">Central Warehouse Stock Ledger</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2 pr-4">Product / Item</th>
                  <th className="py-2 px-4">Dispatched</th>
                  <th className="py-2 px-4">Warehouse Received</th>
                  <th className="py-2 px-4">Cluster Out</th>
                  <th className="py-2 pl-4">Available in Warehouse</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.stockSummary ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      No warehouse ledger movements yet. Submit a Delivery Receipt on the Vendor Portal to credit stock.
                    </td>
                  </tr>
                ) : (
                  (data?.stockSummary ?? []).map((row) => (
                    <tr key={row.item_name}>
                      <td className="py-2.5 pr-4 font-semibold text-slate-900">{row.item_name}</td>
                      <td className="py-2.5 px-4 text-slate-600">{row.dispatched}</td>
                      <td className="py-2.5 px-4 font-semibold text-emerald-700">+{row.receipt_in}</td>
                      <td className="py-2.5 px-4 text-amber-700">-{row.cluster_out}</td>
                      <td className="py-2.5 pl-4 font-bold text-slate-900">{row.available}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* 2. Unlimited Multi-Document E-Way Bills */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-sky-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Unlimited E-Way Bills &amp; Transport Documents ({ewayDocs.length})
            </h2>
          </div>

          <form onSubmit={handleAddEwayBill} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
            <select
              required
              value={ewayProjectId}
              onChange={(e) => setEwayProjectId(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
            >
              <option value="">Select Project...</option>
              {uniqueProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              value={ewayConsignmentId}
              onChange={(e) => setEwayConsignmentId(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
            >
              <option value="">Consignment (optional)...</option>
              {(data?.consignments ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.consignment_number}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="E-Way Bill No."
              value={ewayDocNo}
              onChange={(e) => setEwayDocNo(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="Private Drive File ID"
              value={ewayDriveId}
              onChange={(e) => setEwayDriveId(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <Button type="submit" size="sm" disabled={busy} leftIcon={<Upload className="h-3.5 w-3.5" />}>
              Add E-Way Bill
            </Button>
          </form>

          <div className="space-y-2">
            {ewayDocs.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-slate-200 p-3 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900">
                    {doc.document_number || doc.file_name}
                  </span>{" "}
                  <span className="text-slate-500">· Drive ID: {doc.drive_file_id}</span>
                </div>
                <div className="text-slate-500">
                  Uploaded by {doc.profiles?.full_name || doc.profiles?.email || "User"} ·{" "}
                  {new Date(doc.created_at).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Warehouse-to-Cluster Distribution */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-indigo-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Warehouse-to-Cluster Distributions ({data?.distributions.length ?? 0})
            </h2>
          </div>

          <form onSubmit={handleCreateDistribution} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
            <select
              required
              value={distProjectId}
              onChange={(e) => setDistProjectId(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
            >
              <option value="">Select Project...</option>
              {uniqueProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Cluster Name (e.g. Cluster A)"
              value={clusterName}
              onChange={(e) => setClusterName(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="Item Name (e.g. Solar Panel)"
              value={distItemName}
              onChange={(e) => setDistItemName(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="flex gap-2">
              <input
                required
                type="number"
                min={1}
                placeholder="Qty"
                value={distQty}
                onChange={(e) => setDistQty(Number(e.target.value) || 1)}
                className="w-20 rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
              />
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-slate-300 px-2 py-2 text-xs bg-white"
              >
                <option value="">Assign Installer...</option>
                {(data?.members ?? []).map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.profiles?.full_name || m.profiles?.email}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" size="sm" disabled={busy} leftIcon={<Plus className="h-3.5 w-3.5" />}>
              Create Distribution
            </Button>
          </form>

          <div className="space-y-3">
            {(data?.distributions ?? []).map((dist) => (
              <div key={dist.id} className="rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">{dist.cluster_name}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                      {dist.status}
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void handleConfirmArrival(dist)}
                    leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  >
                    Record Arrival
                  </Button>
                </div>

                <div className="space-y-2">
                  {dist.cluster_distribution_items.map((it) => {
                    const arrived = arrivedMap[it.id] ?? it.actual_arrived_qty ?? it.planned_qty;
                    const variance =
                      it.actual_arrived_qty !== null ? it.actual_arrived_qty - it.planned_qty : null;
                    return (
                      <div
                        key={it.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{it.item_name}</span>
                          <span className="text-slate-500"> · Planned: {it.planned_qty} {it.unit}</span>
                          {variance !== null && (
                            <span
                              className={`ml-2 font-semibold ${
                                variance === 0 ? "text-emerald-700" : "text-rose-700"
                              }`}
                            >
                              Variance: {variance >= 0 ? `+${variance}` : variance}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-slate-600">Actual Arrived:</span>
                          <input
                            type="number"
                            min={0}
                            value={arrived}
                            onChange={(e) =>
                              setArrivedMap((p) => ({ ...p, [it.id]: Number(e.target.value) || 0 }))
                            }
                            className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
