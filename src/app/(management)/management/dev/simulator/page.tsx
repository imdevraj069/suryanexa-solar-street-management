"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  MapPin,
  Navigation,
  Pause,
  Play,
  ShieldAlert,
  Truck,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import type {
  Consignment,
  InstallationStageKey,
  ReceiptLineItem,
  Site,
  Trip,
} from "@/types";
import { INSTALLATION_STAGES } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { consignmentAdminService } from "@/services/management/consignmentAdminService";
import { installationService } from "@/services/management/installationService";
import { simulationService } from "@/services/management/simulationService";
import { trackingService } from "@/services/management/trackingService";
import { useStaff } from "@/features/management/context/StaffContext";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

function buildLinesForConsignment(
  list: Consignment[],
  id: string
): ReceiptLineItem[] {
  const target = list.find((c) => c.id === id);
  if (!target) return [];
  return target.items.map((item) => {
    const loaded = item.loadedQuantity ?? item.plannedQuantity;
    return {
      productId: item.productId,
      productName: item.productName,
      unit: item.unit,
      serialTracking: item.serialTracking,
      loadedQuantity: loaded,
      receivedQuantity: loaded,
      damagedQuantity: 0,
      serialsMatched: item.serialNumbers,
      serialsMissing: [],
    };
  });
}

export default function FieldSimulatorPage() {
  const staff = useStaff();
  const isDev = process.env.NODE_ENV !== "production";
  const isAllowed = isDev && can(staff.role, "dev:simulator");

  const [trips, setTrips] = useState<Trip[]>([]);
  const [consignments, setConsignments] = useState<Consignment[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Fleet Simulator state
  const [selectedTripId, setSelectedTripId] = useState("");
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 10 | 60>(10);
  const [autoDriving, setAutoDriving] = useState(false);

  // Arrival Simulator state
  const [arrivalInside, setArrivalInside] = useState(true);
  const [arrivalOtp, setArrivalOtp] = useState("4829");

  // Receipt Simulator state
  const [receiptConsId, setReceiptConsId] = useState("");
  const [receiptLines, setReceiptLines] = useState<ReceiptLineItem[]>([]);

  // Stage Report Simulator state
  const [stageSiteId, setStageSiteId] = useState("");
  const [stageKey, setStageKey] = useState<InstallationStageKey>("EXCAVATION");
  const [stageSummary, setStageSummary] = useState(
    "Completed field pit excavation & soil firmness check along village feeder road."
  );
  const [stageWorkers, setStageWorkers] = useState(8);
  const [stagePoles, setStagePoles] = useState(12);

  const loadAll = useCallback(async () => {
    try {
      const [tripList, consRes, siteList] = await Promise.all([
        trackingService.listTrips(),
        consignmentAdminService.list({ pageSize: 50 }),
        installationService.listSites(),
      ]);
      setTrips(tripList);
      setConsignments(consRes.items);
      setSites(siteList);

      const activeTrip =
        tripList.find((t) => t.status !== "COMPLETED") || tripList[0];
      setSelectedTripId((prev) => prev || activeTrip?.id || "");

      const arrivedOrTransit =
        consRes.items.find((c) => c.status === "ARRIVED") ||
        consRes.items.find((c) => c.status === "IN_TRANSIT") ||
        consRes.items[0];
      const nextReceiptId = arrivedOrTransit?.id || "";
      setReceiptConsId((prev) => {
        const chosen = prev || nextReceiptId;
        setReceiptLines(buildLinesForConsignment(consRes.items, chosen));
        return chosen;
      });
      setStageSiteId((prev) => prev || siteList[0]?.id || "");
    } catch {
      toast.error("Failed to load simulator state");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAllowed) return;
    const t = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(t);
  }, [isAllowed, loadAll]);

  // Auto-drive loop
  useEffect(() => {
    if (!autoDriving || !selectedTripId || !isAllowed) return;
    const intervalMs =
      speedMultiplier === 60 ? 1100 : speedMultiplier === 10 ? 2200 : 4500;
    const timer = window.setInterval(async () => {
      try {
        const updated = await simulationService.stepTripRoute(selectedTripId);
        setTrips((prev) =>
          prev.map((t) => (t.id === updated.id ? updated : t))
        );
        if (updated.status === "ARRIVED_PENDING") {
          setAutoDriving(false);
          toast.success(
            `${updated.consignmentId} reached destination geofence!`
          );
          void loadAll();
        }
      } catch {
        setAutoDriving(false);
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [autoDriving, selectedTripId, speedMultiplier, isAllowed, loadAll]);

  if (!isAllowed) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <div className="rounded-3xl border border-rose-200 bg-white p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#C5221F]" />
          <h1 className="mt-3 font-display text-xl font-bold text-zinc-950">
            Field Simulator Restricted
          </h1>
          <p className="mt-1.5 font-sans text-xs sm:text-sm text-zinc-600">
            The Field Simulator is strictly available to{" "}
            <strong>Admin</strong> accounts in non-production environments.
          </p>
          <div className="mt-5">
            <Link href="/management/dashboard">
              <Button type="button" variant="outline">
                Return to Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  const activeTrip = trips.find((t) => t.id === selectedTripId) || null;

  const runSimAction = async (label: string, fn: () => Promise<void>) => {
    setBusyAction(label);
    try {
      await fn();
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `${label} failed`);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge variant="amber" dot className="mb-1.5">
            <Cpu className="h-3 w-3" />
            Dev-Only Admin Tool · Mock Driver &amp; Installer Apps
          </Badge>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Field App Simulator
          </h1>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
            Drives live truck telemetry, triggers SLA anomalies, logs installer
            arrivals/receipts, and submits field work stage reports through the
            production service contracts.
          </p>
        </div>

        <Link href="/management/tracking">
          <Button type="button" size="sm" variant="outline">
            Watch Live Map
          </Button>
        </Link>
      </div>

      {/* 1. Driver App & Telemetry Simulator */}
      <section className="rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-emerald-700" />
            <h2 className="font-display text-base sm:text-lg font-bold text-zinc-950">
              1. Driver App Telemetry &amp; Fault Injector
            </h2>
          </div>
          {activeTrip && (
            <Badge
              variant={
                activeTrip.health === "ALERT"
                  ? "red"
                  : activeTrip.status === "ARRIVED_PENDING"
                  ? "emerald"
                  : "green"
              }
            >
              {activeTrip.consignmentId} · {activeTrip.status} (
              {activeTrip.currentSpeedKmph} km/h)
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Target Trip"
            value={selectedTripId}
            onChange={(id) => {
              setAutoDriving(false);
              setSelectedTripId(id);
            }}
            options={trips.map((t) => ({
              value: t.id,
              label: `${t.consignmentId} (${t.originCity} → ${t.destinationSiteName}) [${t.status}]`,
            }))}
          />

          <div className="space-y-1.5">
            <span className="block font-sans text-xs sm:text-[13px] font-semibold text-zinc-800">
              Drive Speed Multiplier
            </span>
            <div className="flex items-center gap-2">
              {([1, 10, 60] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSpeedMultiplier(m)}
                  className={cn(
                    "flex-1 rounded-xl border py-2.5 font-mono text-xs font-bold transition-colors cursor-pointer",
                    speedMultiplier === m
                      ? "border-[#16232e] bg-[#16232e] text-white"
                      : "border-zinc-200 bg-[#FAF8F3] text-zinc-700 hover:bg-zinc-100"
                  )}
                >
                  x{m}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <Button
            type="button"
            variant={autoDriving ? "danger" : "primary"}
            disabled={!selectedTripId}
            onClick={() => setAutoDriving((d) => !d)}
            leftIcon={
              autoDriving ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )
            }
          >
            {autoDriving
              ? `Stop Auto-Drive (x${speedMultiplier})`
              : `Auto-Drive Route (x${speedMultiplier})`}
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={!selectedTripId}
            isLoading={busyAction === "step"}
            onClick={() =>
              runSimAction("step", async () => {
                await simulationService.stepTripRoute(selectedTripId);
                toast.success("Stepped truck towards destination");
              })
            }
            leftIcon={<Navigation className="h-3.5 w-3.5" />}
          >
            Step Waypoint
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={!selectedTripId}
            isLoading={busyAction === "cp"}
            onClick={() =>
              runSimAction("cp", async () => {
                await simulationService.markCheckpointReached(selectedTripId);
                toast.success("Driver reached next checkpoint");
              })
            }
            leftIcon={<CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />}
          >
            Driver Reached Checkpoint
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={!selectedTripId}
            isLoading={busyAction === "halt"}
            onClick={() =>
              runSimAction("halt", async () => {
                await simulationService.injectLongHalt(selectedTripId);
                toast.warning("Injected 48m Long Halt + Alert");
              })
            }
            leftIcon={<AlertTriangle className="h-3.5 w-3.5 text-amber-600" />}
          >
            Inject Long Halt
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={!selectedTripId}
            isLoading={busyAction === "dev"}
            onClick={() =>
              runSimAction("dev", async () => {
                await simulationService.injectRouteDeviation(selectedTripId);
                toast.warning("Injected 11.4km Route Deviation + Alert");
              })
            }
          >
            Inject Deviation
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={!selectedTripId}
            isLoading={busyAction === "gps"}
            onClick={() =>
              runSimAction("gps", async () => {
                await simulationService.injectGpsLost(selectedTripId);
                toast.warning("Injected GPS Loss + Alert");
              })
            }
          >
            Inject GPS Loss
          </Button>
        </div>
      </section>

      {/* 2. Installer Arrival & Unloading Receipt Simulator */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Arrival & OTP Handshake */}
        <section className="lg:col-span-5 rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-emerald-700" />
            <h2 className="font-display text-base font-bold text-zinc-950">
              2. Installer Marks Arrival &amp; OTP
            </h2>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <span className="block font-sans text-xs font-semibold text-zinc-700">
                Geofence Position
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setArrivalInside(true)}
                  className={cn(
                    "rounded-xl border py-2 font-sans text-xs font-semibold cursor-pointer",
                    arrivalInside
                      ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                      : "border-zinc-200 bg-[#FAF8F3] text-zinc-700"
                  )}
                >
                  Inside Geofence (0m)
                </button>
                <button
                  type="button"
                  onClick={() => setArrivalInside(false)}
                  className={cn(
                    "rounded-xl border py-2 font-sans text-xs font-semibold cursor-pointer",
                    !arrivalInside
                      ? "border-amber-500 bg-amber-50 text-amber-900"
                      : "border-zinc-200 bg-[#FAF8F3] text-zinc-700"
                  )}
                >
                  Outside (~640m)
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="sim-otp"
                className="block font-sans text-xs font-semibold text-zinc-700"
              >
                Installer Handshake OTP
              </label>
              <input
                id="sim-otp"
                type="text"
                maxLength={6}
                value={arrivalOtp}
                onChange={(e) => setArrivalOtp(e.target.value)}
                className="h-10 w-full rounded-xl border border-zinc-200 bg-[#FAF8F3] px-3 font-mono text-sm font-bold text-zinc-950"
              />
            </div>

            <Button
              type="button"
              variant="secondary"
              disabled={!selectedTripId}
              isLoading={busyAction === "arrive"}
              onClick={() =>
                runSimAction("arrive", async () => {
                  const res = await simulationService.simulateArrival({
                    tripId: selectedTripId,
                    insideGeofence: arrivalInside,
                    otpCode: arrivalOtp,
                  });
                  toast.success(
                    `Marked arrival for ${res.consignmentId} (${res.arrivalDistanceMeters}m from center)`
                  );
                })
              }
              className="w-full"
            >
              Simulate Site Arrival
            </Button>
          </div>
        </section>

        {/* Unloading Receipt Simulator */}
        <section className="lg:col-span-7 rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-emerald-700" />
              <h2 className="font-display text-base font-bold text-zinc-950">
                3. Installer Unloading Receipt &amp; Auto-Reconciliation
              </h2>
            </div>
            <div className="flex gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setReceiptLines((prev) =>
                    prev.map((l) => ({
                      ...l,
                      receivedQuantity: l.loadedQuantity,
                      damagedQuantity: 0,
                    }))
                  )
                }
              >
                Preset: All Match
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setReceiptLines((prev) =>
                    prev.map((l, idx) =>
                      idx === 0
                        ? {
                            ...l,
                            receivedQuantity: Math.max(0, l.loadedQuantity - 3),
                            damagedQuantity: 1,
                          }
                        : l
                    )
                  )
                }
              >
                Preset: Shortage
              </Button>
            </div>
          </div>

          <Select
            label="Target Consignment"
            searchable
            value={receiptConsId}
            onChange={(id) => {
              setReceiptConsId(id);
              setReceiptLines(buildLinesForConsignment(consignments, id));
            }}
            options={consignments
              .filter(
                (c) =>
                  c.status !== "DRAFT" &&
                  c.status !== "REJECTED" &&
                  c.status !== "COMPLETED"
              )
              .map((c) => ({
                value: c.id,
                label: `${c.id} · ${c.status} (${c.siteName || c.district || "UP"})`,
              }))}
          />

          {receiptLines.length > 0 && (
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {receiptLines.map((line, idx) => (
                <div
                  key={line.productId}
                  className="grid grid-cols-12 items-center gap-2 rounded-xl border border-[#ece8dc] bg-[#FAF8F3] p-2.5 text-xs"
                >
                  <div className="col-span-6 min-w-0">
                    <p className="truncate font-semibold text-zinc-950">
                      {line.productName}
                    </p>
                    <p className="font-mono text-[10px] text-zinc-500">
                      Loaded: {line.loadedQuantity} {line.unit}
                    </p>
                  </div>
                  <div className="col-span-3">
                    <label className="block text-[10px] text-zinc-500">
                      Received
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={line.receivedQuantity}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value));
                        setReceiptLines((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, receivedQuantity: val } : x
                          )
                        );
                      }}
                      className="h-8 w-full rounded-lg border border-zinc-200 bg-white px-2 font-mono text-xs font-bold"
                    />
                  </div>
                  <div className="col-span-3">
                    <label className="block text-[10px] text-zinc-500">
                      Damaged
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={line.damagedQuantity}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value));
                        setReceiptLines((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, damagedQuantity: val } : x
                          )
                        );
                      }}
                      className="h-8 w-full rounded-lg border border-zinc-200 bg-white px-2 font-mono text-xs font-bold"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <Button
            type="button"
            disabled={!receiptConsId || receiptLines.length === 0}
            isLoading={busyAction === "receipt"}
            onClick={() =>
              runSimAction("receipt", async () => {
                const res = await simulationService.simulateUnloadingReceipt({
                  consignmentId: receiptConsId,
                  items: receiptLines,
                  otpCode: arrivalOtp,
                });
                if (res.discrepancy) {
                  toast.warning(
                    `Discrepancy ${res.discrepancy.id} raised automatically!`
                  );
                } else {
                  toast.success(
                    `Receipt ${res.receipt.id} verified cleanly — payment eligible!`
                  );
                }
              })
            }
          >
            Submit Simulated Unloading Receipt
          </Button>
        </section>
      </div>

      {/* 4. Installer Stage Report Simulator */}
      <section className="rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Wrench className="h-4 w-4 text-emerald-700" />
          <h2 className="font-display text-base sm:text-lg font-bold text-zinc-950">
            4. Installer Stage Work Report Simulator
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            label="Installation Site"
            searchable
            value={stageSiteId}
            onChange={setStageSiteId}
            options={sites.map((s) => ({
              value: s.id,
              label: `${s.code} · ${s.name} (${s.stage})`,
            }))}
          />
          <Select
            label="Stage Reported"
            value={stageKey}
            onChange={(val) => setStageKey(val as InstallationStageKey)}
            options={INSTALLATION_STAGES.filter(
              (s) => s.key !== "HANDOVER_COMPLETE"
            ).map((s) => ({
              value: s.key,
              label: `${s.order}. ${s.label}`,
            }))}
          />
          <div className="space-y-1.5">
            <label
              htmlFor="sim-workers"
              className="block font-sans text-xs font-semibold text-zinc-800"
            >
              Crew Workers
            </label>
            <input
              id="sim-workers"
              type="number"
              min={1}
              value={stageWorkers}
              onChange={(e) => setStageWorkers(Number(e.target.value) || 1)}
              className="h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3 font-mono text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="sim-poles"
              className="block font-sans text-xs font-semibold text-zinc-800"
            >
              Poles Completed Today
            </label>
            <input
              id="sim-poles"
              type="number"
              min={0}
              value={stagePoles}
              onChange={(e) => setStagePoles(Number(e.target.value) || 0)}
              className="h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3 font-mono text-sm"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="sim-stage-summary"
            className="block font-sans text-xs font-semibold text-zinc-800"
          >
            Daily Work Summary
          </label>
          <input
            id="sim-stage-summary"
            type="text"
            value={stageSummary}
            onChange={(e) => setStageSummary(e.target.value)}
            className="h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3.5 font-sans text-xs sm:text-sm"
          />
        </div>

        <Button
          type="button"
          disabled={!stageSiteId || !stageSummary.trim()}
          isLoading={busyAction === "stage"}
          onClick={() =>
            runSimAction("stage", async () => {
              const rep = await simulationService.simulateStageReport({
                siteId: stageSiteId,
                stage: stageKey,
                summary: stageSummary,
                workersCount: stageWorkers,
                polesCompletedToday: stagePoles,
              });
              toast.success(`Submitted Stage Report ${rep.id} for POC approval`);
            })
          }
        >
          Submit Simulated Stage Report
        </Button>
      </section>
    </div>
  );
}
