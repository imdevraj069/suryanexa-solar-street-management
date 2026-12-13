"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  MapPinned,
  Pause,
  Phone,
  Play,
  RotateCcw,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import type { Alert, Consignment, Trip } from "@/types";
import { can } from "@/lib/permissions";
import {
  formatDateTime,
  formatElapsedAge,
  formatIndianPhone,
} from "@/lib/formatters";
import { useNow } from "@/hooks/useNow";
import { trackingService } from "@/services/management/trackingService";
import { alertService } from "@/services/management/alertService";
import { useStaff } from "@/features/management/context/StaffContext";
import { DynamicFleetMap } from "@/features/management/components/DynamicFleetMap";
import { ViewerReadOnlyBanner } from "@/features/management/components/ModuleShellCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CardSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

function LiveTrackingContent() {
  const searchParams = useSearchParams();
  const initialTripId = searchParams.get("tripId");
  const staff = useStaff();
  const nowMs = useNow(15000);

  const [trips, setTrips] = useState<Trip[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(
    initialTripId
  );
  const [selectedConsignment, setSelectedConsignment] =
    useState<Consignment | null>(null);
  const [focusCenter, setFocusCenter] = useState<[number, number] | undefined>(
    undefined
  );
  const [loading, setLoading] = useState(true);

  // Route playback state
  const [playbackCount, setPlaybackCount] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // Alert actions
  const [alertNotes, setAlertNotes] = useState<Record<string, string>>({});
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);

  const canManageAlerts = can(staff.role, "tracking:manage_alerts");

  const loadData = useCallback(async () => {
    try {
      const [tripList, alertList] = await Promise.all([
        trackingService.listTrips(),
        alertService.list(),
      ]);
      setTrips(tripList);
      setAlerts(alertList);
      setSelectedTripId((prev) => prev || tripList[0]?.id || null);
    } catch {
      toast.error("Failed to load tracking telemetry");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadData();
    }, 0);

    // 60s background alert rule evaluator
    const evalTimer = window.setInterval(async () => {
      try {
        await alertService.evaluateTelemetryRules();
        const refreshedAlerts = await alertService.list();
        setAlerts(refreshedAlerts);
      } catch {
        // ignore transient background error
      }
    }, 60000);

    const onSync = () => void loadData();
    window.addEventListener("suryanexa:trips-updated", onSync);
    window.addEventListener("suryanexa:alerts-updated", onSync);
    window.addEventListener("storage", onSync);

    return () => {
      window.clearTimeout(t);
      window.clearInterval(evalTimer);
      window.removeEventListener("suryanexa:trips-updated", onSync);
      window.removeEventListener("suryanexa:alerts-updated", onSync);
      window.removeEventListener("storage", onSync);
    };
  }, [loadData]);

  // Fetch linked consignment when selectedTripId changes
  useEffect(() => {
    if (!selectedTripId) return;
    let active = true;
    void trackingService.getTrip(selectedTripId).then((res) => {
      if (active) setSelectedConsignment(res.consignment);
    });
    return () => {
      active = false;
    };
  }, [selectedTripId]);

  const selectedTrip = trips.find((t) => t.id === selectedTripId) || null;

  // Playback interval driver
  useEffect(() => {
    if (!isPlaying || !selectedTrip) return;
    const totalPts = selectedTrip.trail.length;
    if (totalPts <= 1) {
      return;
    }
    const timer = window.setInterval(() => {
      setPlaybackCount((prev) => {
        const cur = prev ?? 1;
        if (cur >= totalPts) {
          setIsPlaying(false);
          return totalPts;
        }
        return cur + 1;
      });
    }, 900);
    return () => window.clearInterval(timer);
  }, [isPlaying, selectedTrip]);

  const handleSelectTrip = (trip: Trip) => {
    setSelectedTripId(trip.id);
    setFocusCenter([trip.currentLat, trip.currentLng]);
    setIsPlaying(false);
    setPlaybackCount(null);
  };

  const handleAlertAction = async (
    alertId: string,
    action: "ack" | "resolve"
  ) => {
    setBusyAlertId(alertId);
    try {
      const note = alertNotes[alertId];
      if (action === "ack") {
        await alertService.acknowledge(alertId, note);
        toast.success("Alert acknowledged");
      } else {
        await alertService.resolve(alertId, note);
        toast.success("Alert resolved");
      }
      const next = await alertService.list();
      setAlerts(next);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Alert update failed");
    } finally {
      setBusyAlertId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-64 rounded-2xl" />
        <Skeleton className="h-[420px] w-full rounded-3xl" />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            <MapPinned className="h-3.5 w-3.5" />
            Live Telemetry · OpenStreetMap &amp; Geofencing
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Live Fleet Tracking &amp; Alerts
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {process.env.NODE_ENV !== "production" &&
            can(staff.role, "dev:simulator") && (
              <Link href="/management/dev/simulator">
                <Button type="button" size="sm" variant="secondary">
                  Open Field Simulator
                </Button>
              </Link>
            )}
        </div>
      </div>

      <ViewerReadOnlyBanner contextLabel="Acknowledging or resolving telemetry alerts" />

      {/* Main Split: Sidebar Trips + Interactive Map */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Trip Sidebar List */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-sm font-bold text-zinc-950">
              Tracked Trips ({trips.length})
            </h2>
            <span className="font-sans text-[11px] text-zinc-500">
              Click trip to focus
            </span>
          </div>

          <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
            {trips.map((trip) => {
              const active = trip.id === selectedTripId;
              const nextCp = trip.checkpoints.find(
                (cp) => cp.status === "PENDING"
              );
              const healthVariant =
                trip.health === "ALERT"
                  ? "red"
                  : trip.health === "DELAYED"
                  ? "amber"
                  : "green";

              return (
                <button
                  key={trip.id}
                  type="button"
                  onClick={() => handleSelectTrip(trip)}
                  className={cn(
                    "w-full rounded-2xl border p-3.5 text-left transition-all cursor-pointer space-y-2",
                    active
                      ? "border-[#16232e] bg-[#16232e] text-white shadow-md"
                      : "border-[#ece8dc] bg-white hover:border-emerald-400"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-extrabold">
                      {trip.consignmentId}
                    </span>
                    <Badge
                      variant={healthVariant}
                      dot
                      pulseDot={trip.health === "ALERT"}
                      className="px-2 py-0.5 text-[10px]"
                    >
                      {trip.status === "COMPLETED" ? "Completed" : trip.health}
                    </Badge>
                  </div>

                  <p
                    className={cn(
                      "truncate font-display text-xs font-bold",
                      active ? "text-emerald-300" : "text-zinc-900"
                    )}
                  >
                    {trip.originCity} → {trip.destinationSiteName}
                  </p>

                  <div
                    className={cn(
                      "grid grid-cols-2 gap-1.5 text-[11px] font-mono",
                      active ? "text-zinc-300" : "text-zinc-500"
                    )}
                  >
                    <span>Speed: {trip.currentSpeedKmph} km/h</span>
                    <span>
                      Ping:{" "}
                      {nowMs ? formatElapsedAge(trip.lastPingAt, nowMs) : "—"}
                    </span>
                    <span className="col-span-2 truncate font-sans">
                      {nextCp
                        ? `Next CP: ${nextCp.name}`
                        : trip.arrivalInsideGeofence
                        ? "Inside destination geofence"
                        : "Final approach"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Leaflet Map + Playback Controls */}
        <div className="lg:col-span-8 space-y-3.5">
          <DynamicFleetMap
            trips={trips}
            selectedTripId={selectedTripId}
            focusCenter={focusCenter}
            playbackTrailCount={playbackCount}
            onSelectTrip={(id) => {
              const found = trips.find((t) => t.id === id);
              if (found) handleSelectTrip(found);
            }}
            heightClassName="h-[340px] sm:h-[420px]"
          />

          {/* Trail Playback Strip */}
          {selectedTrip && selectedTrip.trail.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ece8dc] bg-white px-4 py-3 shadow-xs">
              <div className="flex items-center gap-2.5">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    if (!isPlaying && (playbackCount ?? 0) >= selectedTrip.trail.length) {
                      setPlaybackCount(1);
                    } else if (playbackCount === null) {
                      setPlaybackCount(1);
                    }
                    setIsPlaying((p) => !p);
                  }}
                  leftIcon={
                    isPlaying ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )
                  }
                >
                  {isPlaying ? "Pause Playback" : "Route Playback"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setIsPlaying(false);
                    setPlaybackCount(null);
                  }}
                  leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                >
                  Live Position
                </Button>
              </div>

              <div className="flex flex-1 items-center gap-3 min-w-[200px]">
                <input
                  type="range"
                  min={1}
                  max={selectedTrip.trail.length}
                  value={playbackCount ?? selectedTrip.trail.length}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setPlaybackCount(Number(e.target.value));
                  }}
                  aria-label="Route playback frame"
                  className="w-full accent-emerald-700"
                />
                <span className="font-mono text-xs text-zinc-600 whitespace-nowrap">
                  {playbackCount ?? selectedTrip.trail.length}/
                  {selectedTrip.trail.length} pts
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Selected Trip Drawer / Details + Checkpoint Timeline + Alerts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Trip Drawer */}
        <section className="lg:col-span-6 rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-4">
          {selectedTrip ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-emerald-700">
                    {selectedTrip.id}
                  </span>
                  <h2 className="font-display text-base sm:text-lg font-bold text-zinc-950">
                    Trip Inspector · {selectedTrip.consignmentId}
                  </h2>
                </div>
                <Link
                  href={`/management/consignments/${selectedTrip.consignmentId}`}
                >
                  <Button type="button" size="sm" variant="outline">
                    Open Consignment
                  </Button>
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 text-xs">
                <div className="space-y-1">
                  <span className="text-zinc-500">Driver &amp; Contact</span>
                  <p className="font-bold text-zinc-950">
                    {selectedConsignment?.driver?.name || "Assigned Driver"}
                  </p>
                  {selectedConsignment?.driver?.phone && (
                    <a
                      href={`tel:+91${selectedConsignment.driver.phone}`}
                      className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700 hover:underline"
                    >
                      <Phone className="h-3 w-3" />
                      {formatIndianPhone(selectedConsignment.driver.phone)}
                    </a>
                  )}
                </div>
                <div className="space-y-1">
                  <span className="text-zinc-500">Vehicle &amp; ETA</span>
                  <p className="inline-flex items-center gap-1 font-mono font-bold text-zinc-950">
                    <Truck className="h-3.5 w-3.5 text-emerald-700" />
                    {selectedConsignment?.vehicle?.registrationNumber || "—"}
                  </p>
                  <p className="font-mono text-[11px] text-zinc-600">
                    ETA: {formatDateTime(selectedTrip.etaIso)}
                  </p>
                </div>
              </div>

              {/* Checkpoints Timeline */}
              <div className="space-y-2">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Route Checkpoints ({selectedTrip.checkpoints.length})
                </h3>
                {selectedTrip.checkpoints.map((cp) => (
                  <div
                    key={cp.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#ece8dc] bg-[#FAF8F3] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {cp.status === "REACHED" ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                      ) : (
                        <Clock className="h-4 w-4 shrink-0 text-zinc-400" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-zinc-900">
                          {cp.name} ({cp.kmFromOrigin} km)
                        </p>
                        <p className="font-mono text-[10px] text-zinc-500">
                          {cp.reachedAt
                            ? `Reached ${formatDateTime(cp.reachedAt)}`
                            : cp.etaIso
                            ? `ETA ${formatDateTime(cp.etaIso)}`
                            : "Pending"}
                        </p>
                      </div>
                    </div>
                    <Badge variant={cp.status === "REACHED" ? "green" : "zinc"}>
                      {cp.status}
                    </Badge>
                  </div>
                ))}
              </div>

              {/* Ping History */}
              <div className="space-y-2">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Recent GPS Ping History ({selectedTrip.trail.length})
                </h3>
                <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                  {[...selectedTrip.trail].reverse().map((pt, i) => (
                    <div
                      key={`${pt.timestamp}-${i}`}
                      className="flex items-center justify-between rounded-lg bg-zinc-50 px-2.5 py-1.5 font-mono text-[11px] text-zinc-700"
                    >
                      <span>
                        <MapPin className="mr-1 inline h-3 w-3 text-emerald-700" />
                        {pt.lat.toFixed(4)}, {pt.lng.toFixed(4)}
                      </span>
                      <span>{pt.speedKmph} km/h</span>
                      <span className="text-zinc-500">
                        {formatDateTime(pt.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs text-zinc-500">
              Select a trip to inspect telemetry details.
            </p>
          )}
        </section>

        {/* Live Telemetry Alerts Engine */}
        <section className="lg:col-span-6 rounded-3xl border border-[#ece8dc] bg-white p-5 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base sm:text-lg font-bold text-zinc-950">
              Telemetry &amp; Corridor Alerts ({alerts.length})
            </h2>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={async () => {
                await alertService.evaluateTelemetryRules();
                setAlerts(await alertService.list());
                toast.info("Alert rules evaluated against SLA thresholds");
              }}
            >
              Run SLA Check
            </Button>
          </div>

          <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
            {alerts.map((alrt) => (
              <div
                key={alrt.id}
                className="rounded-2xl border border-[#ece8dc] bg-[#FAF8F3] p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertTriangle
                      className={cn(
                        "mt-0.5 h-4 w-4 shrink-0",
                        alrt.severity === "CRITICAL"
                          ? "text-[#C5221F]"
                          : "text-amber-600"
                      )}
                    />
                    <div className="min-w-0">
                      <p className="font-display text-xs sm:text-sm font-bold text-zinc-950">
                        {alrt.title}
                      </p>
                      <p className="font-sans text-xs text-zinc-600">
                        {alrt.message}
                      </p>
                      {alrt.note && (
                        <p className="mt-1 font-sans text-[11px] font-medium text-emerald-800">
                          Note: {alrt.note}
                        </p>
                      )}
                    </div>
                  </div>
                  <Badge
                    variant={
                      alrt.status === "RESOLVED"
                        ? "green"
                        : alrt.status === "ACKNOWLEDGED"
                        ? "slate"
                        : "red"
                    }
                    className="shrink-0 text-[10px]"
                  >
                    {alrt.status}
                  </Badge>
                </div>

                {alrt.status !== "RESOLVED" && canManageAlerts && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={alertNotes[alrt.id] || ""}
                      onChange={(e) =>
                        setAlertNotes((prev) => ({
                          ...prev,
                          [alrt.id]: e.target.value,
                        }))
                      }
                      placeholder="Add resolution / dispatch note..."
                      className="h-8 flex-1 min-w-[140px] rounded-xl border border-zinc-200 bg-white px-2.5 font-sans text-xs focus:border-emerald-600 focus:outline-none"
                    />
                    {alrt.status === "OPEN" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        isLoading={busyAlertId === alrt.id}
                        onClick={() => handleAlertAction(alrt.id, "ack")}
                        leftIcon={<Check className="h-3 w-3" />}
                      >
                        Ack
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      isLoading={busyAlertId === alrt.id}
                      onClick={() => handleAlertAction(alrt.id, "resolve")}
                    >
                      Resolve
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export default function LiveTrackingPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-12 w-64 rounded-2xl" />
          <Skeleton className="h-[420px] w-full rounded-3xl" />
        </div>
      }
    >
      <LiveTrackingContent />
    </Suspense>
  );
}
