"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Copy,
  ExternalLink,
  KeyRound,
  MapPin,
  MapPinPlus,
  MoreVertical,
  Navigation,
  Pencil,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Truck,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SearchSortBar } from "@/components/ui/SearchSortBar";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { ViewerReadOnlyBanner } from "@/features/management/components/ModuleShellCard";
import { useStaff } from "@/features/management/context/StaffContext";
import { createPinIcon } from "@/features/management/utils/mapMarkers";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { EASE_OUT } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { driverService } from "@/services/management/driverService";
import type { DriverCheckpoint, DriverCheckpointType, TruckDriver } from "@/types";

function extractCoordsFromMapsUrl(raw: string): { lat: number; lng: number } | null {
  const atMatch = raw.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) return { lat: Number(atMatch[1]), lng: Number(atMatch[2]) };
  const qMatch = raw.match(/[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (qMatch) return { lat: Number(qMatch[1]), lng: Number(qMatch[2]) };
  return null;
}

export default function DriverPage() {
  const staff = useStaff();
  const prefersReduced = useReducedMotion();
  const canWrite = can(staff.role, "partners:write");

  const [loading, setLoading] = useState(true);
  const [drivers, setDrivers] = useState<TruckDriver[]>([]);
  const [checkpoints, setCheckpoints] = useState<DriverCheckpoint[]>([]);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 250);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("newest");

  // Create driver modal
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    vehicleNumber: "",
    password: "",
  });

  // Password reset modal
  const [pwDriver, setPwDriver] = useState<TruckDriver | null>(null);
  const [nextPw, setNextPw] = useState("");

  // Route & checkpoints modal
  const [routeDriver, setRouteDriver] = useState<TruckDriver | null>(null);
  const [cpType, setCpType] = useState<DriverCheckpointType>("origin");
  const [cpName, setCpName] = useState("");
  const [gmapUrl, setGmapUrl] = useState("");
  const [cpLat, setCpLat] = useState("");
  const [cpLng, setCpLng] = useState("");
  const [cpOrder, setCpOrder] = useState("1");
  const [editingCpId, setEditingCpId] = useState<string | null>(null);
  const previewMapRef = useRef<HTMLDivElement | null>(null);
  const previewLeafletRef = useRef<import("leaflet").Map | null>(null);

  // Row actions side popover menu
  const [openMenu, setOpenMenu] = useState<{
    driver: TruckDriver;
    cpCount: number;
    top: number;
    left?: number;
    right?: number;
    side: "left" | "right";
  } | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpenMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);

  const loadData = useCallback(async () => {
    try {
      const res = await driverService.list();
      setDrivers(res.drivers);
      setCheckpoints(res.checkpoints);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load drivers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(t);
  }, [loadData]);

  // Client-only Leaflet preview map inside Route modal
  useEffect(() => {
    let cancelled = false;
    async function renderPreview() {
      const lat = Number(cpLat);
      const lng = Number(cpLng);
      if (
        !routeDriver ||
        !previewMapRef.current ||
        !cpLat.trim() ||
        !cpLng.trim() ||
        Number.isNaN(lat) ||
        Number.isNaN(lng)
      ) {
        return;
      }
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !previewMapRef.current) return;
      if (previewLeafletRef.current) {
        previewLeafletRef.current.remove();
        previewLeafletRef.current = null;
      }
      const map = L.map(previewMapRef.current).setView([lat, lng], 13);
      previewLeafletRef.current = map;
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap",
      }).addTo(map);
      L.marker([lat, lng], {
        icon: createPinIcon(L, "#047857", { size: "md" }),
      }).addTo(map);
      window.setTimeout(() => {
        if (previewLeafletRef.current === map) {
          map.invalidateSize();
        }
      }, 150);
    }
    void renderPreview();
    return () => {
      cancelled = true;
      if (previewLeafletRef.current) {
        previewLeafletRef.current.remove();
        previewLeafletRef.current = null;
      }
    };
  }, [routeDriver, cpLat, cpLng]);

  const filteredDrivers = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = drivers.filter((d) => {
      if (statusFilter === "active" && !d.isActive) return false;
      if (statusFilter === "paused" && d.isActive) return false;
      if (!q) return true;
      return (
        d.fullName.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q) ||
        (d.vehicleNumber ?? "").toLowerCase().includes(q) ||
        (d.phone ?? "").toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === "name") return a.fullName.localeCompare(b.fullName);
      if (sortBy === "vehicle") {
        return (a.vehicleNumber ?? "").localeCompare(b.vehicleNumber ?? "");
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [drivers, debouncedSearch, statusFilter, sortBy]);

  const stats = useMemo(() => {
    const active = drivers.filter((d) => d.isActive).length;
    return {
      total: drivers.length,
      active,
      paused: drivers.length - active,
      checkpoints: checkpoints.length,
    };
  }, [drivers, checkpoints]);

  const routeDriverCheckpoints = useMemo(() => {
    if (!routeDriver) return [];
    const rank = (x: DriverCheckpoint) =>
      x.type === "origin" ? 0 : x.type === "destination" ? 2 : 1;
    return checkpoints
      .filter((c) => c.driverId === routeDriver.id)
      .sort((a, b) => {
        if (rank(a) !== rank(b)) return rank(a) - rank(b);
        return a.sequenceOrder - b.sequenceOrder;
      });
  }, [checkpoints, routeDriver]);

  function resetCheckpointForm() {
    setEditingCpId(null);
    setCpType("origin");
    setCpName("");
    setGmapUrl("");
    setCpLat("");
    setCpLng("");
    setCpOrder("1");
  }

  function handleMapsUrlChange(val: string) {
    setGmapUrl(val);
    const parsed = extractCoordsFromMapsUrl(val);
    if (parsed && !Number.isNaN(parsed.lat) && !Number.isNaN(parsed.lng)) {
      setCpLat(String(parsed.lat));
      setCpLng(String(parsed.lng));
      toast.success(`Coordinates extracted: ${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}`);
    }
  }

  async function handleCreateDriver(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await driverService.create(createForm);
      setDrivers((prev) => [created, ...prev]);
      toast.success(`Driver ${created.fullName} onboarded (demo).`);
      setCreateOpen(false);
      setCreateForm({
        fullName: "",
        email: "",
        phone: "",
        vehicleNumber: "",
        password: "",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create driver.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePasswordReset(e: React.FormEvent) {
    e.preventDefault();
    if (!pwDriver) return;
    setSaving(true);
    try {
      const updated = await driverService.resetPassword(pwDriver.id, nextPw);
      setDrivers((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      toast.success(`Password updated for ${updated.fullName} (demo).`);
      setPwDriver(null);
      setNextPw("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update password.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleTracking(d: TruckDriver) {
    try {
      const updated = await driverService.toggleTracking(d.id);
      setDrivers((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      toast.success(updated.isActive ? "Tracking resumed." : "Tracking paused.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to toggle tracking.");
    }
  }

  async function handleSaveCheckpoint(e: React.FormEvent) {
    e.preventDefault();
    if (!routeDriver) return;
    const lat = Number(cpLat);
    const lng = Number(cpLng);
    if (!cpLat.trim() || !cpLng.trim() || Number.isNaN(lat) || Number.isNaN(lng)) {
      toast.error("Enter valid Latitude & Longitude coordinates.");
      return;
    }
    setSaving(true);
    try {
      if (editingCpId) {
        const updated = await driverService.updateCheckpoint(editingCpId, {
          name: cpName,
          type: cpType,
          latitude: lat,
          longitude: lng,
          sequenceOrder: Number(cpOrder) || 1,
        });
        setCheckpoints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        toast.success("Route point updated.");
      } else {
        const created = await driverService.addCheckpoint({
          driverId: routeDriver.id,
          name: cpName,
          type: cpType,
          latitude: lat,
          longitude: lng,
          sequenceOrder: Number(cpOrder) || routeDriverCheckpoints.length + 1,
        });
        setCheckpoints((prev) => [...prev, created]);
        toast.success(`Added ${cpType} for ${routeDriver.fullName}.`);
      }
      resetCheckpointForm();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save route point.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteCheckpoint(cpId: string) {
    try {
      await driverService.deleteCheckpoint(cpId);
      setCheckpoints((prev) => prev.filter((c) => c.id !== cpId));
      toast.success("Route point removed.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete route point.");
    }
  }

  function copyTrackingLink(token: string) {
    const url = `${window.location.origin}/track/${token}`;
    navigator.clipboard.writeText(url);
    toast.success("Tracking link copied (demo URL).");
  }

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE_OUT }}
      className="space-y-5"
    >
      <ManagementBreadcrumbs items={[{ label: "Truck Drivers" }]} />

      {!canWrite && <ViewerReadOnlyBanner />}

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
            Truck Drivers
          </h1>
          <p className="mt-1 font-sans text-xs text-zinc-600 sm:text-sm">
            Onboard fleet drivers, manage route checkpoints, and copy live-tracking share links.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-10 shrink-0 items-center gap-2.5 self-start rounded-full bg-[#16232e] px-5 font-sans text-xs font-bold text-white shadow-md shadow-zinc-950/15 transition-colors hover:bg-[#1f303e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 sm:self-auto cursor-pointer"
          >
            <UserPlus className="h-4 w-4 text-emerald-400" />
            Onboard Driver
          </button>
        )}
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 stagger-rows">
        {[
          { label: "Total Drivers", value: stats.total, icon: Truck, tone: "text-zinc-900" },
          { label: "Active Tracking", value: stats.active, icon: Navigation, tone: "text-emerald-700" },
          { label: "Paused", value: stats.paused, icon: ShieldOff, tone: "text-amber-700" },
          { label: "Route Points", value: stats.checkpoints, icon: MapPin, tone: "text-zinc-900" },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="font-sans text-xs font-semibold text-zinc-500">{kpi.label}</p>
                <Icon className="h-4 w-4 text-zinc-400" />
              </div>
              <p className={`mt-2 font-display text-2xl font-extrabold tabular-nums ${kpi.tone}`}>
                {kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex-1">
          <SearchSortBar
            searchQuery={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search drivers by name, email, phone, or vehicle plate..."
            sortOptions={[
              { id: "newest", label: "Newest" },
              { id: "name", label: "Name" },
              { id: "vehicle", label: "Vehicle" },
            ]}
            sortBy={sortBy}
            onSortChange={setSortBy}
            sortLayoutId="driversSortPill"
          />
        </div>
        <Select
          aria-label="Filter by tracking status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: "all", label: "All Statuses" },
            { value: "active", label: "Active" },
            { value: "paused", label: "Paused" },
          ]}
          triggerClassName="w-40"
        />
      </div>

      {/* Drivers Table */}
      {loading ? (
        <div className="grid gap-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <div className="rounded-2xl border border-zinc-200/80 bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto surya-scrollbar">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="border-b border-zinc-100 bg-zinc-50/70 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-5 py-3">Driver</th>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Temp Password</th>
                  <th className="px-4 py-3">Last Location</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Route &amp; Tracking</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredDrivers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-zinc-500">
                      No truck drivers match your current filters.
                    </td>
                  </tr>
                ) : (
                  filteredDrivers.map((d) => {
                    const cpCount = checkpoints.filter((c) => c.driverId === d.id).length;
                    return (
                      <tr key={d.id} className="transition-colors hover:bg-zinc-50/60">
                        <td className="px-5 py-3.5">
                          <p className="font-sans text-sm font-semibold text-zinc-950">
                            {d.fullName}
                          </p>
                          <p className="font-sans text-xs text-zinc-500">{d.email}</p>
                          {d.phone && (
                            <p className="font-mono text-[11px] text-zinc-400 tabular-nums">
                              {d.phone}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs font-bold text-zinc-800">
                          {d.vehicleNumber ?? "—"}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-lg bg-zinc-100 px-2 py-0.5 font-mono text-xs text-zinc-700">
                              {d.tempPassword || "—"}
                            </span>
                            {d.tempPassword && (
                              <button
                                type="button"
                                aria-label={`Copy temp password for ${d.fullName}`}
                                onClick={() => {
                                  navigator.clipboard.writeText(d.tempPassword!);
                                  toast.success("Temp password copied.");
                                }}
                                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canWrite && (
                              <button
                                type="button"
                                aria-label={`Reset password for ${d.fullName}`}
                                onClick={() => {
                                  setPwDriver(d);
                                  setNextPw("");
                                }}
                                className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-50"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-zinc-600">
                          {d.lastLatitude != null && d.lastLongitude != null ? (
                            <div>
                              <span className="font-mono tabular-nums text-zinc-800">
                                {d.lastLatitude.toFixed(5)}, {d.lastLongitude.toFixed(5)}
                              </span>
                              <p className="text-[11px] text-zinc-400">
                                {d.lastUpdatedAt
                                  ? new Date(d.lastUpdatedAt).toLocaleString()
                                  : ""}
                              </p>
                            </div>
                          ) : (
                            <span className="text-zinc-400">Waiting for GPS…</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant={d.isActive ? "green" : "amber"} dot pulseDot={d.isActive}>
                            {d.isActive ? "Active" : "Paused"}
                          </Badge>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            aria-label={`Actions for ${d.fullName}`}
                            aria-haspopup="menu"
                            aria-expanded={openMenu?.driver.id === d.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (openMenu?.driver.id === d.id) {
                                setOpenMenu(null);
                                return;
                              }
                              const rect = e.currentTarget.getBoundingClientRect();
                              const menuWidth = 200;
                              const canOpenRight = window.innerWidth - rect.right >= menuWidth + 16;
                              const clampedTop = Math.max(
                                12,
                                Math.min(window.innerHeight - 200, rect.top + rect.height / 2 - 24)
                              );
                              setOpenMenu({
                                driver: d,
                                cpCount,
                                top: clampedTop,
                                left: canOpenRight ? rect.right + 10 : undefined,
                                right: canOpenRight ? undefined : window.innerWidth - rect.left + 10,
                                side: canOpenRight ? "right" : "left",
                              });
                            }}
                            className={`inline-flex h-9 w-9 items-center justify-center rounded-full border bg-white text-zinc-600 shadow-2xs transition-colors hover:bg-zinc-50 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer ${
                              openMenu?.driver.id === d.id
                                ? "border-emerald-500 text-zinc-950"
                                : "border-zinc-200"
                            }`}
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Row Actions Side Popover Menu */}
      <AnimatePresence>
        {openMenu && (
          <motion.div
            key={openMenu.driver.id}
            role="menu"
            aria-label={`Actions for ${openMenu.driver.fullName}`}
            initial={{
              opacity: 0,
              scale: 0.9,
              x: openMenu.side === "right" ? -8 : 8,
            }}
            animate={{
              opacity: 1,
              scale: [0.995, 1.005, 1],
              x: 0,
              transition: {
                duration: 0.22,
                ease: EASE_OUT,
                scale: { duration: 0.26, times: [0, 0.55, 1], ease: EASE_OUT },
              },
            }}
            exit={{
              opacity: 0,
              scale: 0.9,
              x: openMenu.side === "right" ? -8 : 8,
              transition: { duration: 0.16, ease: EASE_OUT },
            }}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              top: openMenu.top,
              ...(openMenu.side === "right"
                ? { left: openMenu.left }
                : { right: openMenu.right }),
              transformOrigin:
                openMenu.side === "right" ? "left center" : "right center",
            }}
            className="z-50 w-52 overflow-hidden rounded-2xl border border-[#e5e1d4] bg-[#FAF8F3] p-1.5 shadow-xl"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const d = openMenu.driver;
                setOpenMenu(null);
                setRouteDriver(d);
                resetCheckpointForm();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-sans text-xs font-semibold text-zinc-800 transition-colors hover:bg-white cursor-pointer"
            >
              <MapPinPlus className="h-3.5 w-3.5 text-emerald-700" />
              Route Points{openMenu.cpCount > 0 ? ` (${openMenu.cpCount})` : ""}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const token = openMenu.driver.trackingToken;
                setOpenMenu(null);
                copyTrackingLink(token);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-sans text-xs font-semibold text-zinc-800 transition-colors hover:bg-white cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5 text-zinc-500" />
              Copy Tracking Link
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const token = openMenu.driver.trackingToken;
                setOpenMenu(null);
                window.open(`/track/${encodeURIComponent(token)}`, "_blank", "noopener,noreferrer");
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-sans text-xs font-semibold text-zinc-800 transition-colors hover:bg-white cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5 text-zinc-500" />
              Open Tracking Page
            </button>
            {canWrite && (
              <>
                <div className="my-1 h-px bg-[#e5e1d4]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const d = openMenu.driver;
                    setOpenMenu(null);
                    void handleToggleTracking(d);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-sans text-xs font-semibold text-zinc-800 transition-colors hover:bg-white cursor-pointer"
                >
                  {openMenu.driver.isActive ? (
                    <>
                      <ShieldOff className="h-3.5 w-3.5 text-rose-600" />
                      Pause Tracking
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                      Resume Tracking
                    </>
                  )}
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Onboard Driver Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Onboard New Truck Driver"
        description="Creates a demo local driver profile with a shareable mock tracking token."
        size="md"
      >
        <form onSubmit={handleCreateDriver} className="space-y-4">
          <Input
            label="Driver Name"
            required
            value={createForm.fullName}
            onChange={(e) => setCreateForm((p) => ({ ...p, fullName: e.target.value }))}
            placeholder="e.g. Mahesh Patel"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Email Address"
              type="email"
              required
              value={createForm.email}
              onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))}
              placeholder="driver@suryanexa-fleet.in"
            />
            <Input
              label="Phone (optional)"
              value={createForm.phone}
              onChange={(e) => setCreateForm((p) => ({ ...p, phone: e.target.value }))}
              placeholder="9838112201"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Vehicle Number"
              value={createForm.vehicleNumber}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, vehicleNumber: e.target.value.toUpperCase() }))
              }
              placeholder="UP70AB1234"
            />
            <Input
              label="Temporary Password"
              type="password"
              required
              minLength={6}
              value={createForm.password}
              onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))}
              placeholder="Min 6 characters"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={saving}>
              Create Driver
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reset Driver Password Modal */}
      <Modal
        isOpen={Boolean(pwDriver)}
        onClose={() => setPwDriver(null)}
        title="Reset Driver Password"
        description={pwDriver ? `Set a new temp password for ${pwDriver.fullName}.` : undefined}
        size="sm"
      >
        <form onSubmit={handlePasswordReset} className="space-y-4">
          <Input
            label="New Password (min 6 chars)"
            type="password"
            required
            minLength={6}
            value={nextPw}
            onChange={(e) => setNextPw(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setPwDriver(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={saving}>
              Update Password
            </Button>
          </div>
        </form>
      </Modal>

      {/* Route & Checkpoints Modal */}
      <Modal
        isOpen={Boolean(routeDriver)}
        onClose={() => {
          setRouteDriver(null);
          resetCheckpointForm();
        }}
        title={routeDriver ? `Route Points: ${routeDriver.fullName}` : "Route Points"}
        description="Configure Origin (1 km start lock), Checkpoints (2 km auto-cross), and Destination (2 km stop lock)."
        size="lg"
      >
        <div className="space-y-5">
          {canWrite && (
            <form onSubmit={handleSaveCheckpoint} className="space-y-3 rounded-xl border border-zinc-100 bg-zinc-50/70 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label="Point Type"
                  value={cpType}
                  onChange={(v) => setCpType(v as DriverCheckpointType)}
                  options={[
                    { value: "origin", label: "Origin (1 km Start Lock)" },
                    { value: "checkpoint", label: "Checkpoint (2 km Auto-Cross)" },
                    { value: "destination", label: "Destination (2 km Stop Lock)" },
                  ]}
                />
                <Input
                  label="Location Name"
                  required
                  placeholder="e.g. Prayagraj Warehouse"
                  value={cpName}
                  onChange={(e) => setCpName(e.target.value)}
                />
              </div>

              <Input
                label="Google Maps URL (optional local parse)"
                placeholder="Paste a full Maps URL with @lat,lng to extract coordinates locally"
                value={gmapUrl}
                onChange={(e) => handleMapsUrlChange(e.target.value)}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Input
                  label="Latitude"
                  required
                  placeholder="25.4358"
                  value={cpLat}
                  onChange={(e) => setCpLat(e.target.value)}
                />
                <Input
                  label="Longitude"
                  required
                  placeholder="81.8463"
                  value={cpLng}
                  onChange={(e) => setCpLng(e.target.value)}
                />
                <Input
                  label="Sequence"
                  type="number"
                  min={1}
                  value={cpOrder}
                  onChange={(e) => setCpOrder(e.target.value)}
                />
              </div>

              {cpLat && cpLng && !Number.isNaN(Number(cpLat)) && !Number.isNaN(Number(cpLng)) && (
                <div
                  ref={previewMapRef}
                  className="relative isolate h-44 w-full rounded-xl border border-zinc-200 overflow-hidden z-0"
                />
              )}

              <div className="flex justify-end gap-2">
                {editingCpId && (
                  <Button variant="outline" size="sm" type="button" onClick={resetCheckpointForm}>
                    Cancel Edit
                  </Button>
                )}
                <Button variant="primary" size="sm" type="submit" isLoading={saving}>
                  {editingCpId ? "Update Route Point" : "Save Route Point"}
                </Button>
              </div>
            </form>
          )}

          <div className="space-y-2">
            <p className="font-sans text-xs font-bold uppercase tracking-wider text-zinc-500">
              Assigned Route Points ({routeDriverCheckpoints.length})
            </p>
            {routeDriverCheckpoints.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-400">
                No route points assigned yet.
              </p>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto surya-scrollbar pr-1">
                {routeDriverCheckpoints.map((cp) => (
                  <div
                    key={cp.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-zinc-900">{cp.name}</p>
                        <Badge
                          variant={
                            cp.type === "origin"
                              ? "emerald"
                              : cp.type === "destination"
                              ? "slate"
                              : "amber"
                          }
                        >
                          {cp.type === "origin"
                            ? "Origin"
                            : cp.type === "destination"
                            ? "Destination"
                            : `Checkpoint #${cp.sequenceOrder}`}
                        </Badge>
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums">
                        {cp.latitude.toFixed(5)}, {cp.longitude.toFixed(5)} ·{" "}
                        {cp.isCrossed ? "Crossed" : "Pending"}
                      </p>
                    </div>
                    {canWrite && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Edit ${cp.name}`}
                          onClick={() => {
                            setEditingCpId(cp.id);
                            setCpType(cp.type);
                            setCpName(cp.name);
                            setCpLat(String(cp.latitude));
                            setCpLng(String(cp.longitude));
                            setCpOrder(String(cp.sequenceOrder));
                          }}
                          className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${cp.name}`}
                          onClick={() => handleDeleteCheckpoint(cp.id)}
                          className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>
    </motion.div>
  );
}
