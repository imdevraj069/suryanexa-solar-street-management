"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  ExternalLink,
  Navigation,
  RefreshCw,
  Send,
  Truck,
  UserPlus,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";

interface DriverMember {
  user_id: string;
  profiles: { id: string; full_name: string | null; email: string | null; phone: string | null } | null;
  tracking: { vehicle_number: string | null; is_active: boolean; tracking_token: string | null } | null;
}

interface TripRow {
  id: string;
  driver_id: string | null;
  vehicle_number: string;
  vehicle_label: string | null;
  status: string;
  tracking_token: string | null;
  stream_channel_id: string | null;
  external_tracking_provider: string | null;
  external_tracking_url: string | null;
  origin_name: string | null;
  destination_name: string | null;
}

interface ConsignmentRow {
  id: string;
  consignment_number: string;
  status: string;
  supply_packages: {
    id: string;
    projects: { id: string; name: string; code: string } | null;
  } | null;
  trips: TripRow[];
}

interface DriversPayload {
  orgRole: "owner" | "manager" | "staff";
  drivers: DriverMember[];
  consignments: ConsignmentRow[];
}

export default function TraderDriversPage() {
  const [data, setData] = useState<DriversPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Driver creation form
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [vehicleNo, setVehicleNo] = useState("");
  const [password, setPassword] = useState("");

  // Per-trip dispatch edits
  const [tripEdits, setTripEdits] = useState<
    Record<
      string,
      {
        driver_id: string;
        vehicle_number: string;
        origin_name: string;
        destination_name: string;
        external_tracking_provider: string;
        external_tracking_url: string;
      }
    >
  >({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/trader/drivers", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load drivers");
      setData(json as DriversPayload);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load drivers");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const canManage = data?.orgRole === "owner" || data?.orgRole === "manager";

  const handleCreateDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setBusy(true);
    try {
      const res = await fetch("/api/trader/drivers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_driver",
          name,
          email,
          phone: phone || undefined,
          vehicle_number: vehicleNo || undefined,
          password,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create driver");
      toast.success("Driver account provisioned for Flutter app");
      setName("");
      setEmail("");
      setPhone("");
      setVehicleNo("");
      setPassword("");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create driver");
    } finally {
      setBusy(false);
    }
  };

  const handleDispatchConsignment = async (c: ConsignmentRow) => {
    if (!canManage) return;
    const tripsPayload = c.trips.map((tr) => {
      const edit = tripEdits[tr.id];
      return {
        trip_id: tr.id,
        driver_id: edit?.driver_id || tr.driver_id || "",
        vehicle_number: edit?.vehicle_number || tr.vehicle_number,
        vehicle_label: tr.vehicle_label,
        origin_name: edit?.origin_name || tr.origin_name || "Trader Warehouse",
        origin_lat: 25.4358,
        origin_lng: 81.8463,
        destination_name: edit?.destination_name || tr.destination_name || "Prayagraj Site",
        destination_lat: 25.45,
        destination_lng: 81.86,
        external_tracking_provider:
          edit?.external_tracking_provider ?? tr.external_tracking_provider ?? null,
        external_tracking_url: edit?.external_tracking_url ?? tr.external_tracking_url ?? null,
      };
    });

    if (tripsPayload.some((t) => !t.driver_id)) {
      toast.error("Assign a Driver to every vehicle before dispatching");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/trader/drivers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "dispatch_trips",
          consignment_id: c.id,
          trips: tripsPayload,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Dispatch failed");
      toast.success(`Dispatched ${tripsPayload.length} vehicle trip(s)`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Dispatch failed");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-sans text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Fleet &amp; Multi-Vehicle Dispatch
            </p>
            <h1 className="font-display text-2xl font-bold text-zinc-900">
              Driver Provisioning &amp; Vehicle Trips
            </h1>
            <p className="mt-1 font-sans text-sm text-zinc-600">
              Onboard drivers for the Flutter Field App and dispatch approved vehicle splits with optional external tracking links.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadData}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        </div>
      </section>

      {canManage && (
        <section className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-emerald-600" />
            <h2 className="font-display text-lg font-bold text-zinc-900">
              Onboard Trader Driver
            </h2>
          </div>
          <form onSubmit={handleCreateDriver} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <input
              required
              placeholder="Driver Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-xl border border-zinc-300 px-3 py-2 text-sm"
            />
            <input
              required
              type="email"
              placeholder="driver@trader.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-xl border border-zinc-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Phone (+91...)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="rounded-xl border border-zinc-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Default Vehicle No."
              value={vehicleNo}
              onChange={(e) => setVehicleNo(e.target.value)}
              className="rounded-xl border border-zinc-300 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <input
                required
                type="password"
                minLength={6}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-zinc-300 px-3 py-2 text-sm"
              />
              <Button type="submit" disabled={busy}>
                Add
              </Button>
            </div>
          </form>

          {(data?.drivers ?? []).length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {(data?.drivers ?? []).map((d) => (
                <div
                  key={d.user_id}
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-zinc-900">
                    {d.profiles?.full_name || d.profiles?.email}
                  </span>{" "}
                  <span className="text-zinc-500">
                    · {d.tracking?.vehicle_number || "No default vehicle"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-zinc-800">
          <Navigation className="h-4 w-4 text-sky-600" />
          Trader-Approved Consignments Ready for Multi-Vehicle Dispatch ({data?.consignments.length ?? 0})
        </div>

        {(data?.consignments ?? []).length === 0 ? (
          <div className="rounded-3xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
            No Trader-approved (`cleared`) consignments available for dispatch yet.
          </div>
        ) : (
          (data?.consignments ?? []).map((c) => (
            <div key={c.id} className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-sm space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-zinc-900">
                      {c.consignment_number}
                    </h3>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-emerald-800">
                      {c.status}
                    </span>
                    {c.supply_packages?.projects && (
                      <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                        {c.supply_packages.projects.name}
                      </span>
                    )}
                  </div>
                </div>

                {canManage && c.trips.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleDispatchConsignment(c)}
                    leftIcon={<Send className="h-3.5 w-3.5" />}
                  >
                    Dispatch All Vehicles ({c.trips.length})
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {c.trips.map((tr) => {
                  const edit = tripEdits[tr.id] ?? {
                    driver_id: tr.driver_id || "",
                    vehicle_number: tr.vehicle_number,
                    origin_name: tr.origin_name || "Trader Warehouse",
                    destination_name: tr.destination_name || "Prayagraj Site",
                    external_tracking_provider: tr.external_tracking_provider || "",
                    external_tracking_url: tr.external_tracking_url || "",
                  };

                  return (
                    <div key={tr.id} className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Truck className="h-4 w-4 text-emerald-600" />
                          <span className="font-display text-sm font-bold text-zinc-900">
                            {tr.vehicle_label || tr.vehicle_number}
                          </span>
                        </div>
                        <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-semibold uppercase text-zinc-700">
                          {tr.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <select
                          disabled={!canManage}
                          value={edit.driver_id}
                          onChange={(e) =>
                            setTripEdits((p) => ({
                              ...p,
                              [tr.id]: { ...edit, driver_id: e.target.value },
                            }))
                          }
                          className="rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="">Assign Driver...</option>
                          {(data?.drivers ?? []).map((d) => (
                            <option key={d.user_id} value={d.user_id}>
                              {d.profiles?.full_name || d.profiles?.email}
                            </option>
                          ))}
                        </select>
                        <input
                          disabled={!canManage}
                          placeholder="Vehicle Number"
                          value={edit.vehicle_number}
                          onChange={(e) =>
                            setTripEdits((p) => ({
                              ...p,
                              [tr.id]: { ...edit, vehicle_number: e.target.value },
                            }))
                          }
                          className="rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          disabled={!canManage}
                          placeholder="External Provider (optional)"
                          value={edit.external_tracking_provider}
                          onChange={(e) =>
                            setTripEdits((p) => ({
                              ...p,
                              [tr.id]: { ...edit, external_tracking_provider: e.target.value },
                            }))
                          }
                          className="rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          disabled={!canManage}
                          placeholder="https://external-gps.example/..."
                          value={edit.external_tracking_url}
                          onChange={(e) =>
                            setTripEdits((p) => ({
                              ...p,
                              [tr.id]: { ...edit, external_tracking_url: e.target.value },
                            }))
                          }
                          className="rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>

                      {tr.external_tracking_url && (
                        <a
                          href={tr.external_tracking_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open {tr.external_tracking_provider || "External"} Tracking
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
