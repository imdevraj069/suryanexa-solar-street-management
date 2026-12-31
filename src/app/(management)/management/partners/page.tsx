"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Building2,
  Edit3,
  HardHat,
  IndianRupee,
  Link2,
  Plus,
  Star,
  Truck,
  Warehouse as WarehouseIcon,
} from "lucide-react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
} from "recharts";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SearchSortBar } from "@/components/ui/SearchSortBar";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { Toggle } from "@/components/ui/Toggle";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { ViewerReadOnlyBanner } from "@/features/management/components/ModuleShellCard";
import { PartnerOrgsTab } from "@/features/management/components/PartnerOrgsTab";
import { useStaff } from "@/features/management/context/StaffContext";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { EASE_OUT, INDIAN_STATES, VEHICLE_TYPES } from "@/lib/constants";
import { formatINR, formatShortDate } from "@/lib/formatters";
import { can } from "@/lib/permissions";
import {
  partnerService,
  type VendorScorecard,
} from "@/services/management/partnerService";
import type {
  Installer,
  TransporterRate,
  VehicleType,
  VendorPartner,
  Warehouse,
} from "@/types";

type PartnerTab = "VENDORS" | "ORGS" | "INSTALLERS" | "WAREHOUSES" | "RATES";

const TAB_ITEMS: Array<{
  id: PartnerTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "ORGS", label: "Orgs & Supply", icon: Link2 },
  { id: "VENDORS", label: "Traders & Scorecards", icon: Building2 },
  { id: "INSTALLERS", label: "Installers", icon: HardHat },
  { id: "WAREHOUSES", label: "Warehouses", icon: WarehouseIcon },
  { id: "RATES", label: "Transport Rates", icon: Truck },
];

export default function PartnersPage() {
  const staff = useStaff();
  const prefersReduced = useReducedMotion();
  const canWrite = can(staff.role, "partners:write");

  const [tab, setTab] = useState<PartnerTab>("ORGS");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);

  const [vendors, setVendors] = useState<VendorPartner[]>([]);
  const [scorecards, setScorecards] = useState<VendorScorecard[]>([]);
  const [installers, setInstallers] = useState<Installer[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [rates, setRates] = useState<TransporterRate[]>([]);

  const [togglingVendorId, setTogglingVendorId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Vendor modal state
  const [vendorModalOpen, setVendorModalOpen] = useState(false);
  const [vendorForm, setVendorForm] = useState({
    id: "",
    businessName: "",
    contactPerson: "",
    email: "",
    phone: "",
    gstin: "",
    city: "",
    state: "Uttar Pradesh",
    active: true,
  });

  // Installer modal state
  const [installerModalOpen, setInstallerModalOpen] = useState(false);
  const [installerForm, setInstallerForm] = useState({
    id: "",
    companyName: "",
    supervisorName: "",
    phone: "",
    email: "",
    district: "",
    state: "Uttar Pradesh",
    teamSize: "12",
    active: true,
  });

  // Warehouse modal state
  const [warehouseModalOpen, setWarehouseModalOpen] = useState(false);
  const [warehouseForm, setWarehouseForm] = useState({
    id: "",
    name: "",
    city: "",
    district: "",
    state: "Uttar Pradesh",
    capacityUnits: "1500",
    managerName: "",
    phone: "",
    active: true,
  });

  // Rate modal state
  const [rateModalOpen, setRateModalOpen] = useState(false);
  const [rateForm, setRateForm] = useState({
    id: "",
    routeFrom: "",
    routeTo: "",
    vehicleType: "Open Truck" as VehicleType,
    baseRateInr: "14500",
    perKmInr: "34",
    estimatedTatHours: "24",
  });

  const loadAll = useCallback(async () => {
    try {
      const [v, sc, inst, wh, r] = await Promise.all([
        partnerService.listVendors(),
        partnerService.listVendorScorecards(),
        partnerService.listInstallers(),
        partnerService.listWarehouses(),
        partnerService.listRates(),
      ]);
      setVendors(v);
      setScorecards(sc);
      setInstallers(inst);
      setWarehouses(wh);
      setRates(r);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load partners directory."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadAll(), 0);
    return () => window.clearTimeout(t);
  }, [loadAll]);

  const scorecardByVendor = useMemo(() => {
    const map = new Map<string, VendorScorecard>();
    scorecards.forEach((s) => map.set(s.vendorId, s));
    return map;
  }, [scorecards]);

  const query = debouncedSearch.trim().toLowerCase();

  const filteredVendors = useMemo(() => {
    if (!query) return vendors;
    return vendors.filter(
      (v) =>
        v.businessName.toLowerCase().includes(query) ||
        v.contactPerson.toLowerCase().includes(query) ||
        v.city.toLowerCase().includes(query) ||
        v.state.toLowerCase().includes(query) ||
        (v.gstin || "").toLowerCase().includes(query)
    );
  }, [vendors, query]);

  const filteredInstallers = useMemo(() => {
    if (!query) return installers;
    return installers.filter(
      (i) =>
        i.companyName.toLowerCase().includes(query) ||
        i.supervisorName.toLowerCase().includes(query) ||
        i.district.toLowerCase().includes(query) ||
        i.state.toLowerCase().includes(query)
    );
  }, [installers, query]);

  const filteredWarehouses = useMemo(() => {
    if (!query) return warehouses;
    return warehouses.filter(
      (w) =>
        w.name.toLowerCase().includes(query) ||
        w.city.toLowerCase().includes(query) ||
        w.district.toLowerCase().includes(query) ||
        w.managerName.toLowerCase().includes(query)
    );
  }, [warehouses, query]);

  const filteredRates = useMemo(() => {
    if (!query) return rates;
    return rates.filter(
      (r) =>
        r.routeFrom.toLowerCase().includes(query) ||
        r.routeTo.toLowerCase().includes(query) ||
        r.vehicleType.toLowerCase().includes(query)
    );
  }, [rates, query]);

  const openNewModalForTab = () => {
    if (tab === "VENDORS") {
      setVendorForm({
        id: "",
        businessName: "",
        contactPerson: "",
        email: "",
        phone: "",
        gstin: "",
        city: "",
        state: "Uttar Pradesh",
        active: true,
      });
      setVendorModalOpen(true);
    } else if (tab === "INSTALLERS") {
      setInstallerForm({
        id: "",
        companyName: "",
        supervisorName: "",
        phone: "",
        email: "",
        district: "",
        state: "Uttar Pradesh",
        teamSize: "12",
        active: true,
      });
      setInstallerModalOpen(true);
    } else if (tab === "WAREHOUSES") {
      setWarehouseForm({
        id: "",
        name: "",
        city: "",
        district: "",
        state: "Uttar Pradesh",
        capacityUnits: "1500",
        managerName: "",
        phone: "",
        active: true,
      });
      setWarehouseModalOpen(true);
    } else {
      setRateForm({
        id: "",
        routeFrom: "",
        routeTo: "",
        vehicleType: "Open Truck",
        baseRateInr: "14500",
        perKmInr: "34",
        estimatedTatHours: "24",
      });
      setRateModalOpen(true);
    }
  };

  const handleSaveVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorForm.businessName.trim() || !vendorForm.contactPerson.trim()) {
      toast.error("Business name and contact person are required.");
      return;
    }
    setSaving(true);
    try {
      await partnerService.saveVendor({
        id: vendorForm.id || undefined,
        businessName: vendorForm.businessName.trim(),
        contactPerson: vendorForm.contactPerson.trim(),
        email: vendorForm.email.trim(),
        phone: vendorForm.phone.trim(),
        gstin: vendorForm.gstin.trim() || undefined,
        city: vendorForm.city.trim(),
        state: vendorForm.state,
        active: vendorForm.active,
      });
      toast.success(vendorForm.id ? "Vendor updated." : "Vendor added.");
      setVendorModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save vendor.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVendor = async (vendorId: string) => {
    if (!canWrite) return;
    setTogglingVendorId(vendorId);
    try {
      const updated = await partnerService.toggleVendorActive(vendorId);
      setVendors((prev) =>
        prev.map((v) => (v.id === updated.id ? updated : v))
      );
      toast.success(
        `${updated.businessName} marked ${updated.active ? "Active" : "Inactive"}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to toggle vendor.");
    } finally {
      setTogglingVendorId(null);
    }
  };

  const handleSaveInstaller = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!installerForm.companyName.trim() || !installerForm.supervisorName.trim()) {
      toast.error("Company and supervisor names are required.");
      return;
    }
    setSaving(true);
    try {
      await partnerService.saveInstaller({
        id: installerForm.id || undefined,
        companyName: installerForm.companyName.trim(),
        supervisorName: installerForm.supervisorName.trim(),
        phone: installerForm.phone.trim(),
        email: installerForm.email.trim(),
        district: installerForm.district.trim(),
        state: installerForm.state,
        teamSize: Math.max(1, Number(installerForm.teamSize) || 1),
        active: installerForm.active,
      });
      toast.success(installerForm.id ? "Installer updated." : "Installer added.");
      setInstallerModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save installer."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!warehouseForm.name.trim() || !warehouseForm.city.trim()) {
      toast.error("Warehouse name and city are required.");
      return;
    }
    setSaving(true);
    try {
      await partnerService.saveWarehouse({
        id: warehouseForm.id || undefined,
        name: warehouseForm.name.trim(),
        city: warehouseForm.city.trim(),
        district: warehouseForm.district.trim() || warehouseForm.city.trim(),
        state: warehouseForm.state,
        capacityUnits: Math.max(100, Number(warehouseForm.capacityUnits) || 500),
        managerName: warehouseForm.managerName.trim(),
        phone: warehouseForm.phone.trim(),
        active: warehouseForm.active,
      });
      toast.success(warehouseForm.id ? "Warehouse updated." : "Warehouse added.");
      setWarehouseModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save warehouse."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rateForm.routeFrom.trim() || !rateForm.routeTo.trim()) {
      toast.error("Origin and destination cities are required.");
      return;
    }
    setSaving(true);
    try {
      await partnerService.saveRate({
        id: rateForm.id || undefined,
        routeFrom: rateForm.routeFrom.trim(),
        routeTo: rateForm.routeTo.trim(),
        vehicleType: rateForm.vehicleType,
        baseRateInr: Math.max(1000, Number(rateForm.baseRateInr) || 10000),
        perKmInr: Math.max(5, Number(rateForm.perKmInr) || 25),
        estimatedTatHours: Math.max(
          2,
          Number(rateForm.estimatedTatHours) || 18
        ),
      });
      toast.success(rateForm.id ? "Freight rate updated." : "Freight rate added.");
      setRateModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save rate.");
    } finally {
      setSaving(false);
    }
  };

  const stateOptions = INDIAN_STATES.map((s) => ({ value: s, label: s }));
  const vehicleOptions = VEHICLE_TYPES.map((v) => ({ value: v, label: v }));

  const addButtonLabel =
    tab === "VENDORS"
      ? "Add Vendor"
      : tab === "INSTALLERS"
        ? "Add Installer"
        : tab === "WAREHOUSES"
          ? "Add Warehouse"
          : "Add Rate Lane";

  return (
    <div className="space-y-5">
      <ManagementBreadcrumbs
        items={[
          { label: "Dashboard", href: "/management/dashboard" },
          { label: "Partners & Rate Cards" },
        ]}
      />

      <ViewerReadOnlyBanner contextLabel="Partner creation, editing, and deactivation" />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Partners (Traders &amp; Vendors)
          </h1>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-500">
            Onboard Trader &amp; Vendor organizations, assign multiple projects, manage staff, and link Supply Packages.
          </p>
        </div>

        {canWrite && tab !== "ORGS" && (
          <button
            type="button"
            onClick={openNewModalForTab}
            className="inline-flex h-10 shrink-0 items-center gap-2.5 self-start rounded-full bg-[#16232e] px-5 font-sans text-xs font-bold text-white shadow-md shadow-zinc-950/15 transition-colors hover:bg-[#1f303e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 sm:self-auto cursor-pointer"
          >
            <Plus className="h-4 w-4 text-emerald-400" />
            {addButtonLabel}
          </button>
        )}
      </div>

      {/* Tabs + Search Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Partner categories"
          className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-[#ece8dc] bg-white p-1 shadow-xs"
        >
          {TAB_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`relative flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-sans text-xs font-bold transition-colors cursor-pointer ${
                  active ? "text-white" : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={prefersReduced ? undefined : "partnerTabActivePill"}
                    transition={{ duration: 0.22, ease: EASE_OUT }}
                    className="absolute inset-0 rounded-xl bg-[#16232e]"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        <SearchSortBar
          searchQuery={search}
          onSearchChange={setSearch}
          searchPlaceholder="Filter by name, city, district or route..."
          className="w-full lg:w-80"
        />
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <>
          {/* TAB: ORGS & SUPPLY PACKAGES (from solar-light-project) */}
          {tab === "ORGS" && (
            <PartnerOrgsTab canWrite={canWrite} searchQuery={debouncedSearch} />
          )}

          {/* TAB 1: VENDORS + SCORECARDS */}
          {tab === "VENDORS" && (
            <div className="space-y-4">
              {filteredVendors.length === 0 ? (
                <div className="rounded-3xl border border-[#ece8dc] bg-white p-8 text-center">
                  <p className="font-sans text-sm text-zinc-500">
                    No vendors match your search criteria.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  {filteredVendors.map((vendor) => {
                    const card = scorecardByVendor.get(vendor.id);
                    return (
                      <div
                        key={vendor.id}
                        className="flex flex-col justify-between gap-4 rounded-2xl border border-[#ece8dc] bg-white p-5 shadow-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="font-display text-base sm:text-lg font-bold text-zinc-950">
                                {vendor.businessName}
                              </h2>
                              <Badge
                                variant={vendor.active ? "green" : "zinc"}
                                dot
                              >
                                {vendor.active ? "Active" : "Inactive"}
                              </Badge>
                            </div>
                            <p className="mt-1 font-sans text-xs text-zinc-600">
                              {vendor.contactPerson} · {vendor.phone} ·{" "}
                              {vendor.email}
                            </p>
                            <p className="mt-0.5 font-sans text-[11px] text-zinc-500">
                              {vendor.city}, {vendor.state}
                              {vendor.gstin ? ` · GSTIN ${vendor.gstin}` : ""} ·
                              Empanelled {formatShortDate(vendor.empanelledAt)}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 font-sans text-xs font-bold text-amber-800 border border-amber-200">
                              <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                              {vendor.rating.toFixed(1)}
                            </span>
                            {canWrite && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  setVendorForm({
                                    id: vendor.id,
                                    businessName: vendor.businessName,
                                    contactPerson: vendor.contactPerson,
                                    email: vendor.email,
                                    phone: vendor.phone,
                                    gstin: vendor.gstin || "",
                                    city: vendor.city,
                                    state: vendor.state,
                                    active: vendor.active,
                                  });
                                  setVendorModalOpen(true);
                                }}
                              >
                                Edit
                              </Button>
                            )}
                          </div>
                        </div>

                        {/* Scorecard KPI strip + mini trend */}
                        {card && (
                          <div className="rounded-2xl bg-[#FAF8F3] border border-[#ece8dc] p-3.5 space-y-3">
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                              <div>
                                <p className="font-sans text-[10px] uppercase tracking-wider text-zinc-500">
                                  On-Time
                                </p>
                                <p className="font-display text-sm font-bold text-emerald-700">
                                  {card.onTimeDispatchPct}%
                                </p>
                              </div>
                              <div>
                                <p className="font-sans text-[10px] uppercase tracking-wider text-zinc-500">
                                  Resubmit
                                </p>
                                <p className="font-display text-sm font-bold text-amber-700">
                                  {card.resubmissionRatePct}%
                                </p>
                              </div>
                              <div>
                                <p className="font-sans text-[10px] uppercase tracking-wider text-zinc-500">
                                  Mismatch
                                </p>
                                <p className="font-display text-sm font-bold text-rose-600">
                                  {card.mismatchRatePct}%
                                </p>
                              </div>
                              <div>
                                <p className="font-sans text-[10px] uppercase tracking-wider text-zinc-500">
                                  Avg Verify
                                </p>
                                <p className="font-display text-sm font-bold text-zinc-900">
                                  {card.avgVerificationHours}h
                                </p>
                              </div>
                              <div>
                                <p className="font-sans text-[10px] uppercase tracking-wider text-zinc-500">
                                  Disc/100u
                                </p>
                                <p className="font-display text-sm font-bold text-zinc-900">
                                  {card.discrepanciesPer100Items}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-4 border-t border-[#ece8dc] pt-2.5">
                              <span className="font-sans text-[11px] font-semibold text-zinc-600 shrink-0">
                                SLA Score Trend ({card.totalConsignments}{" "}
                                consignments)
                              </span>
                              <div className="h-14 w-44 shrink-0">
                                <ResponsiveContainer width="100%" height="100%">
                                  <BarChart data={card.trend}>
                                    <XAxis
                                      dataKey="month"
                                      tick={{ fontSize: 9, fill: "#71717a" }}
                                      axisLine={false}
                                      tickLine={false}
                                    />
                                    <RechartsTooltip
                                      contentStyle={{
                                        borderRadius: "10px",
                                        fontSize: "11px",
                                        padding: "4px 8px",
                                      }}
                                    />
                                    <Bar
                                      dataKey="score"
                                      fill="#047857"
                                      radius={[4, 4, 0, 0]}
                                      barSize={16}
                                    />
                                  </BarChart>
                                </ResponsiveContainer>
                              </div>
                            </div>
                          </div>
                        )}

                        {canWrite && (
                          <div className="flex items-center justify-between border-t border-zinc-100 pt-3">
                            <span className="font-sans text-xs text-zinc-500">
                              Portal dispatch status
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant={vendor.active ? "outline" : "primary"}
                              isLoading={togglingVendorId === vendor.id}
                              onClick={() => handleToggleVendor(vendor.id)}
                            >
                              {vendor.active ? "Deactivate" : "Reactivate"}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: INSTALLERS */}
          {tab === "INSTALLERS" && (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredInstallers.length === 0 ? (
                <div className="col-span-full rounded-3xl border border-[#ece8dc] bg-white p-8 text-center">
                  <p className="font-sans text-sm text-zinc-500">
                    No installers match your search.
                  </p>
                </div>
              ) : (
                filteredInstallers.map((inst) => (
                  <div
                    key={inst.id}
                    className="rounded-2xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-display text-base font-bold text-zinc-950">
                          {inst.companyName}
                        </h2>
                        <p className="font-sans text-xs text-zinc-500">
                          Lead: {inst.supervisorName}
                        </p>
                      </div>
                      <Badge variant={inst.active ? "green" : "zinc"} dot>
                        {inst.active ? "Active" : "Paused"}
                      </Badge>
                    </div>

                    <div className="rounded-xl bg-[#FAF8F3] p-3 font-sans text-xs text-zinc-700 space-y-1">
                      <p>
                        <span className="font-semibold">Zone:</span>{" "}
                        {inst.district}, {inst.state}
                      </p>
                      <p>
                        <span className="font-semibold">Crew Size:</span>{" "}
                        {inst.teamSize} technicians · Rating{" "}
                        {inst.rating.toFixed(1)}★
                      </p>
                      <p className="truncate">
                        {inst.phone} · {inst.email}
                      </p>
                    </div>

                    {canWrite && (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setInstallerForm({
                              id: inst.id,
                              companyName: inst.companyName,
                              supervisorName: inst.supervisorName,
                              phone: inst.phone,
                              email: inst.email,
                              district: inst.district,
                              state: inst.state,
                              teamSize: String(inst.teamSize),
                              active: inst.active,
                            });
                            setInstallerModalOpen(true);
                          }}
                        >
                          Edit Crew
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 3: WAREHOUSES */}
          {tab === "WAREHOUSES" && (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredWarehouses.length === 0 ? (
                <div className="col-span-full rounded-3xl border border-[#ece8dc] bg-white p-8 text-center">
                  <p className="font-sans text-sm text-zinc-500">
                    No warehouses match your search.
                  </p>
                </div>
              ) : (
                filteredWarehouses.map((wh) => (
                  <div
                    key={wh.id}
                    className="rounded-2xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-display text-base font-bold text-zinc-950">
                          {wh.name}
                        </h2>
                        <p className="font-sans text-xs text-zinc-500">
                          {wh.city}, {wh.district} · {wh.state}
                        </p>
                      </div>
                      <Badge variant={wh.active ? "emerald" : "zinc"} dot>
                        {wh.active ? "Operational" : "Closed"}
                      </Badge>
                    </div>

                    <div className="rounded-xl bg-[#FAF8F3] p-3 font-sans text-xs text-zinc-700 space-y-1">
                      <p>
                        <span className="font-semibold">Capacity:</span>{" "}
                        {wh.capacityUnits.toLocaleString("en-IN")} units
                      </p>
                      <p>
                        <span className="font-semibold">Hub Manager:</span>{" "}
                        {wh.managerName}
                      </p>
                      <p>{wh.phone}</p>
                    </div>

                    {canWrite && (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setWarehouseForm({
                              id: wh.id,
                              name: wh.name,
                              city: wh.city,
                              district: wh.district,
                              state: wh.state,
                              capacityUnits: String(wh.capacityUnits),
                              managerName: wh.managerName,
                              phone: wh.phone,
                              active: wh.active,
                            });
                            setWarehouseModalOpen(true);
                          }}
                        >
                          Edit Hub
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 4: REGIONAL FREIGHT RATES */}
          {tab === "RATES" && (
            <div className="rounded-2xl border border-[#ece8dc] bg-white p-5 shadow-xs">
              {filteredRates.length === 0 ? (
                <p className="py-6 text-center font-sans text-sm text-zinc-500">
                  No transport rate lanes found.
                </p>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-200 font-sans text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                          <th className="py-3 pr-4">Route Corridor</th>
                          <th className="py-3 pr-4">Vehicle Class</th>
                          <th className="py-3 pr-4">Base Freight</th>
                          <th className="py-3 pr-4">Per-km Rate</th>
                          <th className="py-3 pr-4">Contract TAT</th>
                          {canWrite && <th className="py-3 text-right">Action</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 font-sans text-xs sm:text-sm">
                        {filteredRates.map((rate) => (
                          <tr key={rate.id} className="hover:bg-zinc-50/70">
                            <td className="py-3.5 pr-4 font-semibold text-zinc-950">
                              {rate.routeFrom} → {rate.routeTo}
                            </td>
                            <td className="py-3.5 pr-4 text-zinc-700">
                              <Badge variant="slate">{rate.vehicleType}</Badge>
                            </td>
                            <td className="py-3.5 pr-4 font-mono font-semibold text-zinc-900">
                              {formatINR(rate.baseRateInr)}
                            </td>
                            <td className="py-3.5 pr-4 font-mono text-zinc-700">
                              ₹{rate.perKmInr}/km
                            </td>
                            <td className="py-3.5 pr-4 text-zinc-700">
                              {rate.estimatedTatHours} hrs
                            </td>
                            {canWrite && (
                              <td className="py-3.5 text-right">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setRateForm({
                                      id: rate.id,
                                      routeFrom: rate.routeFrom,
                                      routeTo: rate.routeTo,
                                      vehicleType: rate.vehicleType,
                                      baseRateInr: String(rate.baseRateInr),
                                      perKmInr: String(rate.perKmInr),
                                      estimatedTatHours: String(
                                        rate.estimatedTatHours
                                      ),
                                    });
                                    setRateModalOpen(true);
                                  }}
                                >
                                  Edit
                                </Button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className="space-y-3 md:hidden">
                    {filteredRates.map((rate) => (
                      <div
                        key={rate.id}
                        className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-4 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-display text-sm font-bold text-zinc-950">
                            {rate.routeFrom} → {rate.routeTo}
                          </p>
                          <Badge variant="slate">{rate.vehicleType}</Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 font-sans text-xs text-zinc-700">
                          <span className="inline-flex items-center gap-1 font-mono font-semibold">
                            <IndianRupee className="h-3 w-3" />
                            {formatINR(rate.baseRateInr)} base
                          </span>
                          <span>₹{rate.perKmInr}/km</span>
                          <span>{rate.estimatedTatHours}h TAT</span>
                        </div>
                        {canWrite && (
                          <div className="pt-1 flex justify-end">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setRateForm({
                                  id: rate.id,
                                  routeFrom: rate.routeFrom,
                                  routeTo: rate.routeTo,
                                  vehicleType: rate.vehicleType,
                                  baseRateInr: String(rate.baseRateInr),
                                  perKmInr: String(rate.perKmInr),
                                  estimatedTatHours: String(
                                    rate.estimatedTatHours
                                  ),
                                });
                                setRateModalOpen(true);
                              }}
                            >
                              Edit Lane
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}

      {/* VENDOR MODAL */}
      <Modal
        isOpen={vendorModalOpen}
        onClose={() => setVendorModalOpen(false)}
        title={vendorForm.id ? "Edit Vendor Partner" : "Add Vendor Partner"}
        size="md"
      >
        <form onSubmit={handleSaveVendor} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Business Name"
              required
              value={vendorForm.businessName}
              onChange={(e) =>
                setVendorForm((p) => ({ ...p, businessName: e.target.value }))
              }
            />
            <Input
              label="Contact Person"
              required
              value={vendorForm.contactPerson}
              onChange={(e) =>
                setVendorForm((p) => ({ ...p, contactPerson: e.target.value }))
              }
            />
            <Input
              label="Email"
              type="email"
              required
              value={vendorForm.email}
              onChange={(e) =>
                setVendorForm((p) => ({ ...p, email: e.target.value }))
              }
            />
            <Input
              label="Phone"
              required
              value={vendorForm.phone}
              onChange={(e) =>
                setVendorForm((p) => ({ ...p, phone: e.target.value }))
              }
            />
            <Input
              label="GSTIN (optional)"
              value={vendorForm.gstin}
              onChange={(e) =>
                setVendorForm((p) => ({
                  ...p,
                  gstin: e.target.value.toUpperCase(),
                }))
              }
            />
            <Input
              label="City"
              required
              value={vendorForm.city}
              onChange={(e) =>
                setVendorForm((p) => ({ ...p, city: e.target.value }))
              }
            />
          </div>
          <Select
            label="State"
            searchable
            value={vendorForm.state}
            onChange={(val) => setVendorForm((p) => ({ ...p, state: val }))}
            options={stateOptions}
          />
          <Toggle
            label="Active Empanelled Vendor"
            description="Inactive vendors cannot dispatch new consignments."
            checked={vendorForm.active}
            onChange={(checked) =>
              setVendorForm((p) => ({ ...p, active: checked }))
            }
          />
          <div className="flex justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setVendorModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={saving} loadingText="Saving...">
              Save Vendor
            </Button>
          </div>
        </form>
      </Modal>

      {/* INSTALLER MODAL */}
      <Modal
        isOpen={installerModalOpen}
        onClose={() => setInstallerModalOpen(false)}
        title={installerForm.id ? "Edit EPC Installer" : "Add EPC Installer"}
        size="md"
      >
        <form onSubmit={handleSaveInstaller} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Company Name"
              required
              value={installerForm.companyName}
              onChange={(e) =>
                setInstallerForm((p) => ({ ...p, companyName: e.target.value }))
              }
            />
            <Input
              label="Field Supervisor"
              required
              value={installerForm.supervisorName}
              onChange={(e) =>
                setInstallerForm((p) => ({
                  ...p,
                  supervisorName: e.target.value,
                }))
              }
            />
            <Input
              label="Phone"
              required
              value={installerForm.phone}
              onChange={(e) =>
                setInstallerForm((p) => ({ ...p, phone: e.target.value }))
              }
            />
            <Input
              label="Email"
              type="email"
              required
              value={installerForm.email}
              onChange={(e) =>
                setInstallerForm((p) => ({ ...p, email: e.target.value }))
              }
            />
            <Input
              label="District"
              required
              value={installerForm.district}
              onChange={(e) =>
                setInstallerForm((p) => ({ ...p, district: e.target.value }))
              }
            />
            <Input
              label="Crew Team Size"
              type="number"
              min={1}
              required
              value={installerForm.teamSize}
              onChange={(e) =>
                setInstallerForm((p) => ({ ...p, teamSize: e.target.value }))
              }
            />
          </div>
          <Select
            label="State"
            searchable
            value={installerForm.state}
            onChange={(val) => setInstallerForm((p) => ({ ...p, state: val }))}
            options={stateOptions}
          />
          <Toggle
            label="Active Crew"
            checked={installerForm.active}
            onChange={(checked) =>
              setInstallerForm((p) => ({ ...p, active: checked }))
            }
          />
          <div className="flex justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setInstallerModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={saving} loadingText="Saving...">
              Save Installer
            </Button>
          </div>
        </form>
      </Modal>

      {/* WAREHOUSE MODAL */}
      <Modal
        isOpen={warehouseModalOpen}
        onClose={() => setWarehouseModalOpen(false)}
        title={warehouseForm.id ? "Edit Warehouse Hub" : "Add Warehouse Hub"}
        size="md"
      >
        <form onSubmit={handleSaveWarehouse} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Warehouse Name"
              required
              value={warehouseForm.name}
              onChange={(e) =>
                setWarehouseForm((p) => ({ ...p, name: e.target.value }))
              }
            />
            <Input
              label="City"
              required
              value={warehouseForm.city}
              onChange={(e) =>
                setWarehouseForm((p) => ({ ...p, city: e.target.value }))
              }
            />
            <Input
              label="District"
              required
              value={warehouseForm.district}
              onChange={(e) =>
                setWarehouseForm((p) => ({ ...p, district: e.target.value }))
              }
            />
            <Input
              label="Capacity (Units)"
              type="number"
              min={100}
              required
              value={warehouseForm.capacityUnits}
              onChange={(e) =>
                setWarehouseForm((p) => ({
                  ...p,
                  capacityUnits: e.target.value,
                }))
              }
            />
            <Input
              label="Manager Name"
              required
              value={warehouseForm.managerName}
              onChange={(e) =>
                setWarehouseForm((p) => ({ ...p, managerName: e.target.value }))
              }
            />
            <Input
              label="Phone"
              required
              value={warehouseForm.phone}
              onChange={(e) =>
                setWarehouseForm((p) => ({ ...p, phone: e.target.value }))
              }
            />
          </div>
          <Select
            label="State"
            searchable
            value={warehouseForm.state}
            onChange={(val) => setWarehouseForm((p) => ({ ...p, state: val }))}
            options={stateOptions}
          />
          <Toggle
            label="Hub Operational"
            checked={warehouseForm.active}
            onChange={(checked) =>
              setWarehouseForm((p) => ({ ...p, active: checked }))
            }
          />
          <div className="flex justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setWarehouseModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={saving} loadingText="Saving...">
              Save Warehouse
            </Button>
          </div>
        </form>
      </Modal>

      {/* RATE MODAL */}
      <Modal
        isOpen={rateModalOpen}
        onClose={() => setRateModalOpen(false)}
        title={rateForm.id ? "Edit Freight Rate" : "Add Regional Freight Lane"}
        size="sm"
      >
        <form onSubmit={handleSaveRate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Origin City"
              required
              value={rateForm.routeFrom}
              onChange={(e) =>
                setRateForm((p) => ({ ...p, routeFrom: e.target.value }))
              }
            />
            <Input
              label="Destination City"
              required
              value={rateForm.routeTo}
              onChange={(e) =>
                setRateForm((p) => ({ ...p, routeTo: e.target.value }))
              }
            />
          </div>
          <Select
            label="Vehicle Type"
            value={rateForm.vehicleType}
            onChange={(val) =>
              setRateForm((p) => ({ ...p, vehicleType: val as VehicleType }))
            }
            options={vehicleOptions}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Base Rate (INR)"
              type="number"
              min={500}
              required
              value={rateForm.baseRateInr}
              onChange={(e) =>
                setRateForm((p) => ({ ...p, baseRateInr: e.target.value }))
              }
            />
            <Input
              label="Per km (INR)"
              type="number"
              min={5}
              required
              value={rateForm.perKmInr}
              onChange={(e) =>
                setRateForm((p) => ({ ...p, perKmInr: e.target.value }))
              }
            />
            <Input
              label="TAT (hrs)"
              type="number"
              min={2}
              required
              value={rateForm.estimatedTatHours}
              onChange={(e) =>
                setRateForm((p) => ({
                  ...p,
                  estimatedTatHours: e.target.value,
                }))
              }
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRateModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={saving} loadingText="Saving...">
              Save Lane
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
