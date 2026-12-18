"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Clock, ExternalLink, MapPin, Navigation, RefreshCw, Truck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CardSkeleton } from "@/components/ui/Skeleton";

interface CheckpointRow {
  id: string;
  name: string;
  is_origin: boolean;
  is_destination: boolean;
  is_crossed: boolean;
  crossed_at: string | null;
}

interface TripRow {
  id: string;
  vehicle_number: string;
  vehicle_label: string | null;
  status: string;
  origin_name: string | null;
  destination_name: string | null;
  external_tracking_provider: string | null;
  external_tracking_url: string | null;
  web_tracking_url: string | null;
  driver: { full_name: string | null; email: string | null; phone: string | null } | null;
  consignment: { consignment_number: string; status: string } | null;
  checkpoints: CheckpointRow[];
}

export default function VendorTrackingPage() {
  const [trips, setTrips] = useState<TripRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/vendor/ops?section=tracking", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load tracking");
      setTrips((json.trips ?? []) as TripRow[]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load tracking");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (loading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Live Fleet Tracking</h1>
          <p className="text-sm text-slate-500">
            Track assigned incoming vehicle trips, checkpoint progress, and live GPS links.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void loadData()} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
          Refresh
        </Button>
      </div>

      {trips.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No vehicle trips assigned to your projects yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {trips.map((t) => {
            const crossedCount = t.checkpoints.filter((c) => c.is_crossed).length;
            return (
              <div key={t.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="rounded-xl bg-sky-50 p-2 text-sky-700">
                      <Truck className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-display text-base font-bold text-slate-900">
                        {t.vehicle_label || t.vehicle_number}
                      </p>
                      <p className="text-xs text-slate-500">
                        {t.consignment?.consignment_number || "Consignment"} ·{" "}
                        {t.driver?.full_name || t.driver?.email || "Driver assigned"}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-sky-800">
                    {t.status}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {t.web_tracking_url && (
                    <a
                      href={t.web_tracking_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                    >
                      <Navigation className="h-3.5 w-3.5" /> Open Live Web Map
                    </a>
                  )}
                  {t.external_tracking_url && (
                    <a
                      href={t.external_tracking_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />{" "}
                      {t.external_tracking_provider || "External GPS"}
                    </a>
                  )}
                </div>

                <div className="space-y-1.5 border-t border-slate-100 pt-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Checkpoints ({crossedCount} / {t.checkpoints.length} Crossed)
                  </p>
                  {t.checkpoints.length === 0 ? (
                    <p className="text-xs text-slate-400">No checkpoints configured yet.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {t.checkpoints.map((cp) => (
                        <li key={cp.id} className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 text-slate-800">
                            <MapPin
                              className={`h-3.5 w-3.5 ${
                                cp.is_origin
                                  ? "text-rose-500"
                                  : cp.is_destination
                                  ? "text-emerald-600"
                                  : "text-slate-400"
                              }`}
                            />
                            {cp.name}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              cp.is_crossed ? "text-emerald-700" : "text-slate-500"
                            }`}
                          >
                            {cp.is_crossed ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" /> Crossed
                              </>
                            ) : (
                              <>
                                <Clock className="h-3.5 w-3.5" /> Pending
                              </>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
