"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { createPinIcon, createWarehouseIcon } from "@/features/management/utils/mapMarkers";
import { motion, useReducedMotion } from "framer-motion";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  Crosshair,
  ExternalLink,
  Gauge,
  Layers,
  MapPin,
  Navigation,
  Package,
  Phone,
  Route,
  Share2,
  Truck,
  User,
  Warehouse,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { SuryaLogo } from "@/components/ui/SuryaLogo";
import { EASE_OUT } from "@/lib/constants";
import { STORAGE_KEYS, readJsonStorage } from "@/services/shared/localStore";
import type { DriverCheckpoint, TruckDriver } from "@/types";

interface TrackLogPoint {
  id: string;
  lat: number;
  lng: number;
  speedKmh: number;
  accuracyM: number;
  recordedAt: string;
}

interface TrackSnapshot {
  vehicleNumber: string;
  vehicleType: string;
  driverName: string;
  driverPhone: string;
  consignmentId: string;
  projectName: string;
  ewayBillNumber: string;
  cargoSummary: string;
  totalUnits: number;
  isActive: boolean;
  speedKmh: number;
  distanceKm: number;
  accuracyM: number;
  etaLabel: string;
  checkpoints: Array<{
    id: string;
    name: string;
    type: "origin" | "checkpoint" | "destination";
    lat: number;
    lng: number;
    isCrossed: boolean;
    crossedAt?: string;
  }>;
  points: TrackLogPoint[];
}

function buildFallbackSnapshot(token: string): TrackSnapshot {
  const drivers = readJsonStorage<TruckDriver[]>(STORAGE_KEYS.TRUCK_DRIVERS, []);
  const checkpoints = readJsonStorage<DriverCheckpoint[]>(
    STORAGE_KEYS.DRIVER_CHECKPOINTS,
    []
  );
  const matched = drivers.find((d) => d.trackingToken === token);
  const matchedCps = matched
    ? checkpoints
        .filter((c) => c.driverId === matched.id)
        .sort((a, b) => a.sequenceOrder - b.sequenceOrder)
    : [];

  if (matched && matchedCps.length >= 2) {
    const start = matchedCps[0];
    const end = matchedCps[matchedCps.length - 1];
    const midLat = (start.latitude + end.latitude) / 2;
    const midLng = (start.longitude + end.longitude) / 2;
    const now = Date.now();
    return {
      vehicleNumber: matched.vehicleNumber || "UP70AB4821",
      vehicleType: "Open Truck · 14 ft",
      driverName: matched.fullName,
      driverPhone: matched.phone || "+91 98381 12201",
      consignmentId: "NX-C-482104",
      projectName: "UPEDA-SSL-2026-IV · Prayagraj Phase IV",
      ewayBillNumber: "4810 9274 3312",
      cargoSummary: "24W Solar LED Luminaires, LiFePO4 Batteries & Poles",
      totalUnits: 120,
      isActive: matched.isActive,
      speedKmh: matched.isActive ? 48.6 : 0,
      distanceKm: 42.4,
      accuracyM: 4,
      etaLabel: matched.isActive ? "1h 25m" : "Paused",
      checkpoints: matchedCps.map((c, idx) => ({
        id: c.id,
        name: c.name,
        type: c.type,
        lat: c.latitude,
        lng: c.longitude,
        isCrossed: c.isCrossed || idx === 0,
        crossedAt: c.isCrossed || idx === 0 ? new Date(now - 54 * 60000).toISOString() : undefined,
      })),
      points: [
        { id: "p-1", lat: start.latitude, lng: start.longitude, speedKmh: 0, accuracyM: 3, recordedAt: new Date(now - 54 * 60000).toISOString() },
        { id: "p-2", lat: (start.latitude + midLat) / 2, lng: (start.longitude + midLng) / 2, speedKmh: 52.1, accuracyM: 4, recordedAt: new Date(now - 32 * 60000).toISOString() },
        { id: "p-3", lat: midLat, lng: midLng, speedKmh: 48.6, accuracyM: 4, recordedAt: new Date(now - 2 * 60000).toISOString() },
      ],
    };
  }

  // Realistic Prayagraj corridor fallback for any direct demo token
  const now = Date.now();
  return {
    vehicleNumber: matched?.vehicleNumber || "UP82BT3441",
    vehicleType: "Container Truck · 20 ft",
    driverName: matched?.fullName || "Mahesh Patel",
    driverPhone: matched?.phone || "+91 98381 12201",
    consignmentId: "NX-C-344108",
    projectName: "UPEDA-SSL-2026-IV · Prayagraj Phase IV",
    ewayBillNumber: "7310 5589 1420",
    cargoSummary: "Solar Street-Light Kits (Panels, Luminaires, Poles)",
    totalUnits: 240,
    isActive: matched?.isActive ?? true,
    speedKmh: 51.2,
    distanceKm: 163.18,
    accuracyM: 2,
    etaLabel: "3h 40m",
    checkpoints: [
      {
        id: "fb-origin",
        name: "Dispatch Warehouse",
        type: "origin",
        lat: 28.6139,
        lng: 77.209,
        isCrossed: true,
        crossedAt: new Date(now - 140 * 60000).toISOString(),
      },
      {
        id: "fb-mid",
        name: "Aligarh Bypass Toll",
        type: "checkpoint",
        lat: 27.8974,
        lng: 78.088,
        isCrossed: false,
      },
      {
        id: "fb-dest",
        name: "Prayagraj Project Site",
        type: "destination",
        lat: 25.4358,
        lng: 81.8463,
        isCrossed: false,
      },
    ],
    points: [
      { id: "fp-1", lat: 28.6139, lng: 77.209, speedKmh: 0, accuracyM: 3, recordedAt: new Date(now - 140 * 60000).toISOString() },
      { id: "fp-2", lat: 28.4089, lng: 77.527, speedKmh: 58.4, accuracyM: 2, recordedAt: new Date(now - 95 * 60000).toISOString() },
      { id: "fp-3", lat: 28.145, lng: 77.845, speedKmh: 55.0, accuracyM: 3, recordedAt: new Date(now - 52 * 60000).toISOString() },
      { id: "fp-4", lat: 27.83511, lng: 78.20111, speedKmh: 51.2, accuracyM: 2, recordedAt: new Date(now - 1 * 60000).toISOString() },
    ],
  };
}

function formatDurationShort(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return "—";
  const mins = Math.round(totalSeconds / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}

export default function PublicTrackPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? "demo";
  const prefersReduced = useReducedMotion();

  const [snapshot, setSnapshot] = useState<TrackSnapshot | null>(null);
  const [activeTab, setActiveTab] = useState<"checkpoints" | "details">("checkpoints");
  const [satellite, setSatellite] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedPoint, setSelectedPoint] = useState<{ lat: number; lng: number; label: string } | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const tileRef = useRef<import("leaflet").TileLayer | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const osrmCacheRef = useRef<
    Map<string, { coords: [number, number][]; distanceKm: number; durationSec: number }>
  >(new Map());
  const didInitialFitRef = useRef(false);

  const [coveredRoute, setCoveredRoute] = useState<[number, number][]>([]);
  const [uncoveredRoute, setUncoveredRoute] = useState<[number, number][]>([]);
  const [roadDistanceKm, setRoadDistanceKm] = useState<number | null>(null);
  const [remainingDistanceKm, setRemainingDistanceKm] = useState<number | null>(null);
  const [remainingDurationSec, setRemainingDurationSec] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setNowMs(Date.now());
      setSnapshot(buildFallbackSnapshot(token));
    }, 0);
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(interval);
    };
  }, [token]);

  const completedCheckpoints = useMemo(
    () => (snapshot ? snapshot.checkpoints.filter((c) => c.isCrossed).length : 0),
    [snapshot]
  );
  const totalCheckpoints = snapshot?.checkpoints.length ?? 0;
  const progressPct =
    totalCheckpoints > 0 ? Math.round((completedCheckpoints / totalCheckpoints) * 100) : 0;
  const latestPoint = snapshot?.points[snapshot.points.length - 1] ?? null;

  const googleMapsRouteUrl = useMemo(() => {
    if (!snapshot || !latestPoint || snapshot.checkpoints.length === 0) return "";
    const originCp = snapshot.checkpoints[0];
    const destCp = snapshot.checkpoints[snapshot.checkpoints.length - 1];
    const midStops: string[] = [
      ...snapshot.checkpoints
        .slice(1, -1)
        .map((c) => `${c.lat},${c.lng}`),
    ];

    const params = new URLSearchParams({
      api: "1",
      origin: `${originCp.lat},${originCp.lng}`,
      destination: `${destCp.lat},${destCp.lng}`,
      travelmode: "driving",
    });

    // Include truck current position & intermediate checkpoints as route waypoints
    const allWaypoints = [`${latestPoint.lat},${latestPoint.lng}`, ...midStops];
    if (allWaypoints.length > 0) {
      params.set("waypoints", allWaypoints.join("|"));
    }

    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }, [snapshot, latestPoint]);

  const telemetry = useMemo(() => {
    if (!snapshot || !latestPoint) return null;
    const speed = latestPoint.speedKmh;

    let remSec = remainingDurationSec ?? 0;
    if (remainingDistanceKm != null && speed > 5) {
      remSec = (remainingDistanceKm / speed) * 3600;
    }

    const timeToReach = remSec > 0 ? formatDurationShort(remSec) : "Arriving";
    const arrivalClock =
      nowMs > 0 && remSec > 0
        ? new Intl.DateTimeFormat("en-IN", {
            timeZone: "Asia/Kolkata",
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
          }).format(nowMs + remSec * 1000)
        : snapshot.etaLabel;

    const firstMs = snapshot.points[0]
      ? new Date(snapshot.points[0].recordedAt).getTime()
      : nowMs;
    const elapsedSec = nowMs > firstMs ? (nowMs - firstMs) / 1000 : 0;

    return {
      timeToReach,
      arrivalClock,
      elapsedLabel: formatDurationShort(elapsedSec),
      remainingKmLabel:
        remainingDistanceKm != null
          ? `${Math.round(remainingDistanceKm)} km`
          : `${Math.round(snapshot.distanceKm)} km`,
      speedValue: Math.round(speed),
      speedLabel: `${speed.toFixed(1)} km/h`,
    };
  }, [snapshot, latestPoint, remainingDistanceKm, remainingDurationSec, nowMs]);

  // Initialize vanilla Leaflet map once
  useEffect(() => {
    if (!snapshot || !mapContainerRef.current || mapRef.current) return;
    let cancelled = false;

    async function init() {
      if (!mapContainerRef.current) return;
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !mapContainerRef.current || mapRef.current) return;

      leafletRef.current = L;
      const map = L.map(mapContainerRef.current, { zoomControl: false }).setView(
        [27.83511, 78.20111],
        7
      );
      L.control.zoom({ position: "topleft" }).addTo(map);
      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
      tileRef.current = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap",
      }).addTo(map);

      window.setTimeout(() => mapRef.current?.invalidateSize(), 150);
    }

    void init();
    return () => {
      cancelled = true;
      layerRef.current = null;
      tileRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [snapshot]);

  // Swap Street vs Google Satellite
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;
    if (tileRef.current) map.removeLayer(tileRef.current);
    tileRef.current = L.tileLayer(
      satellite
        ? "https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}"
        : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      { maxZoom: 19, attribution: satellite ? "Google Satellite" : "&copy; OpenStreetMap" }
    ).addTo(map);
  }, [satellite]);

  // Fetch real OSRM driving route geometry (covered: origin -> truck, uncovered: truck -> destination)
  useEffect(() => {
    if (!snapshot || snapshot.checkpoints.length === 0) return;
    const lastPt = snapshot.points[snapshot.points.length - 1];
    if (!lastPt) return;

    let cancelled = false;

    async function fetchOsrmSegment(waypoints: [number, number][]) {
      if (waypoints.length < 2) return null;
      const cacheKey = waypoints
        .map(([la, ln]) => `${la.toFixed(4)},${ln.toFixed(4)}`)
        .join("|");
      const cached = osrmCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const query = waypoints.map(([la, ln]) => `${ln},${la}`).join(";");
      try {
        const res = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${query}?overview=full&geometries=geojson`
        );
        if (!res.ok) return null;
        const data = (await res.json()) as {
          routes?: Array<{
            distance?: number;
            duration?: number;
            geometry?: { coordinates?: [number, number][] };
          }>;
        };
        const route = data?.routes?.[0];
        const coords = route?.geometry?.coordinates?.map(
          ([ln, la]) => [la, ln] as [number, number]
        );
        if (!coords || coords.length < 2) return null;
        const result = {
          coords,
          distanceKm: Number(((route?.distance ?? 0) / 1000).toFixed(2)),
          durationSec: Math.round(route?.duration ?? 0),
        };
        osrmCacheRef.current.set(cacheKey, result);
        return result;
      } catch {
        return null;
      }
    }

    async function computeRoutes() {
      if (!snapshot) return;
      const originCp = snapshot.checkpoints[0];
      const crossedWaypoints = snapshot.checkpoints
        .slice(1)
        .filter((c) => c.isCrossed)
        .map((c) => [c.lat, c.lng] as [number, number]);
      const pendingWaypoints = snapshot.checkpoints
        .filter((c) => !c.isCrossed)
        .map((c) => [c.lat, c.lng] as [number, number]);

      const coveredWaypoints: [number, number][] = [
        [originCp.lat, originCp.lng],
        ...crossedWaypoints,
        [lastPt.lat, lastPt.lng],
      ];
      const uncoveredWaypoints: [number, number][] = [
        [lastPt.lat, lastPt.lng],
        ...pendingWaypoints,
      ];

      const [covRes, uncovRes] = await Promise.all([
        fetchOsrmSegment(coveredWaypoints),
        fetchOsrmSegment(uncoveredWaypoints),
      ]);

      if (cancelled) return;

      if (covRes) {
        setCoveredRoute(covRes.coords);
        setRoadDistanceKm(covRes.distanceKm);
      } else {
        setCoveredRoute(coveredWaypoints);
      }

      if (uncovRes) {
        setUncoveredRoute(uncovRes.coords);
        setRemainingDistanceKm(uncovRes.distanceKm);
        setRemainingDurationSec(uncovRes.durationSec);
      } else if (uncoveredWaypoints.length >= 2) {
        setUncoveredRoute(uncoveredWaypoints);
      } else {
        setUncoveredRoute([]);
        setRemainingDistanceKm(0);
        setRemainingDurationSec(0);
      }
    }

    void computeRoutes();

    return () => {
      cancelled = true;
    };
  }, [snapshot]);

  // Draw covered (emerald green) & uncovered (#EBEEEF) road routes, checkpoints & truck marker
  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    const L = leafletRef.current;
    if (!map || !group || !L || !snapshot) return;

    group.clearLayers();
    const allBounds: [number, number][] = [];

    // Uncovered intended route (#297AA0 with subtle white casing)
    if (uncoveredRoute.length >= 2) {
      L.polyline(uncoveredRoute, {
        color: "#ffffff",
        weight: 8,
        opacity: 0.85,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(group);
      L.polyline(uncoveredRoute, {
        color: "#297AA0",
        weight: 5,
        opacity: 1,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(group);
      allBounds.push(...uncoveredRoute);
    }

    // Covered route (solid emerald green with subtle white casing)
    if (coveredRoute.length >= 2) {
      L.polyline(coveredRoute, {
        color: "#ffffff",
        weight: 8,
        opacity: 0.85,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(group);
      L.polyline(coveredRoute, {
        color: "#059669",
        weight: 5,
        opacity: 1,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(group);
      allBounds.push(...coveredRoute);
    }

    const lastPt = snapshot.points[snapshot.points.length - 1];

    // Checkpoint markers (matching public-track-map.tsx: warehouse destination + teardrop pins)
    snapshot.checkpoints.forEach((cp) => {
      allBounds.push([cp.lat, cp.lng]);
      const popupHtml = `<div style="font-family:sans-serif;font-size:12px;">
        <strong>${cp.name}</strong><br/>
        <span style="color:#52525b;text-transform:capitalize;">${cp.type} · ${cp.isCrossed ? "Crossed" : "Pending"}</span><br/>
        <span style="font-family:monospace;font-size:11px;">${cp.lat.toFixed(5)}, ${cp.lng.toFixed(5)}</span>
      </div>`;

      if (cp.type === "destination") {
        L.marker([cp.lat, cp.lng], {
          icon: createWarehouseIcon(L, 32),
          zIndexOffset: 700,
        })
          .bindPopup(popupHtml)
          .addTo(group);
        return;
      }

      if (cp.type === "origin") {
        L.marker([cp.lat, cp.lng], {
          icon: createPinIcon(L, "#059669", { size: "md" }),
          zIndexOffset: 650,
        })
          .bindPopup(popupHtml)
          .addTo(group);
        return;
      }

      L.circleMarker([cp.lat, cp.lng], {
        radius: 7,
        fillColor: cp.isCrossed ? "#059669" : "#d97706",
        color: "#ffffff",
        weight: 2.5,
        fillOpacity: 1,
      })
        .bindPopup(popupHtml)
        .addTo(group);
    });

    // Truck marker at latest GPS coordinate (32px, -20% size with pulsing ring)
    if (lastPt) {
      const truckIcon = L.divIcon({
        className: "",
        iconSize: [32, 32],
        iconAnchor: [16, 16],
        html: `<div style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;">
          <span class="animate-ping" style="position:absolute;inset:-4px;border-radius:9999px;background:rgba(245,158,11,0.45);animation-duration:1.8s;"></span>
          <div style="position:relative;width:32px;height:32px;border-radius:9999px;background:#f59e0b;border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.25);display:flex;align-items:center;justify-content:center;color:#16232e;">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/>
              <path d="M15 18H9"/>
              <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/>
              <circle cx="17" cy="18" r="2"/>
              <circle cx="7" cy="18" r="2"/>
            </svg>
          </div>
        </div>`,
      });
      L.marker([lastPt.lat, lastPt.lng], { icon: truckIcon, zIndexOffset: 1000 })
        .bindPopup(
          `<div style="font-family:sans-serif;font-size:12px;">
            <strong>${snapshot.vehicleNumber}</strong><br/>
            <span>${snapshot.driverName} · ${lastPt.speedKmh.toFixed(1)} km/h</span><br/>
            <span style="font-family:monospace;font-size:11px;">${lastPt.lat.toFixed(5)}, ${lastPt.lng.toFixed(5)}</span>
          </div>`
        )
        .addTo(group);
    }

    if (allBounds.length > 0 && !selectedPoint && !didInitialFitRef.current) {
      map.fitBounds(L.latLngBounds(allBounds), { padding: [48, 48], maxZoom: 14 });
      didInitialFitRef.current = true;
    }
  }, [snapshot, coveredRoute, uncoveredRoute, selectedPoint]);

  const fitRoute = () => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L || !snapshot) return;
    const pts: [number, number][] = [
      ...snapshot.checkpoints.map((c) => [c.lat, c.lng] as [number, number]),
      ...snapshot.points.map((p) => [p.lat, p.lng] as [number, number]),
    ];
    if (pts.length > 0) {
      setSelectedPoint(null);
      map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 14 });
    }
  };

  const centerOnTruck = () => {
    const map = mapRef.current;
    if (!map || !latestPoint) return;
    setSelectedPoint({ lat: latestPoint.lat, lng: latestPoint.lng, label: snapshot?.vehicleNumber ?? "Truck" });
    map.flyTo([latestPoint.lat, latestPoint.lng], 14, { duration: 0.65 });
  };

  const focusCoord = (lat: number, lng: number, label: string) => {
    const map = mapRef.current;
    if (!map) return;
    setSelectedPoint({ lat, lng, label });
    map.flyTo([lat, lng], 14, { duration: 0.6 });
    setSheetOpen(false);
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    const shareTitle = snapshot
      ? `Live Tracking · ${snapshot.vehicleNumber}`
      : "SuryaNexa Live Tracking";
    const shareText = snapshot
      ? `Track ${snapshot.vehicleNumber} (${snapshot.consignmentId}) live on SuryaNexa.`
      : "Track this solar consignment delivery live.";

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Share not supported on this browser — link copied instead.");
    } catch {
      toast.error("Unable to share link.");
    }
  };

  const renderPanelContent = () => (
    <div className="flex h-full flex-col">
      {/* Tabs */}
      <div className="grid grid-cols-2 border-b border-zinc-200/80 px-2 pt-1">
        <button
          type="button"
          onClick={() => setActiveTab("checkpoints")}
          className={`border-b-2 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
            activeTab === "checkpoints"
              ? "border-emerald-600 text-zinc-950"
              : "border-transparent text-zinc-500 hover:text-zinc-800"
          }`}
        >
          Checkpoints ({completedCheckpoints}/{totalCheckpoints})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("details")}
          className={`border-b-2 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
            activeTab === "details"
              ? "border-emerald-600 text-zinc-950"
              : "border-transparent text-zinc-500 hover:text-zinc-800"
          }`}
        >
          Trip Details
        </button>
      </div>

      {/* Scrollable Tab Content */}
      <div className="flex-1 overflow-y-auto surya-scrollbar p-4 space-y-4">
        {activeTab === "checkpoints" ? (
          <>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-zinc-600">
                  {completedCheckpoints} of {totalCheckpoints} checkpoints completed
                </span>
                <span className="font-mono font-bold text-emerald-700 tabular-nums">
                  {progressPct}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-2.5">
              {snapshot?.checkpoints.map((cp) => (
                <button
                  key={cp.id}
                  type="button"
                  onClick={() => focusCoord(cp.lat, cp.lng, cp.name)}
                  className="flex w-full items-start gap-3 rounded-xl border border-zinc-200/70 bg-zinc-50/70 p-3 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50/50 cursor-pointer"
                >
                  <span className="mt-0.5 shrink-0">
                    {cp.isCrossed ? (
                      <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
                    ) : cp.type === "destination" ? (
                      <Warehouse className="h-4.5 w-4.5 text-[#16232e]" />
                    ) : (
                      <Circle className="h-4.5 w-4.5 text-zinc-400" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-sans text-xs font-bold text-zinc-950">{cp.name}</p>
                      <Badge
                        variant={
                          cp.type === "origin"
                            ? "green"
                            : cp.type === "destination"
                            ? "slate"
                            : "amber"
                        }
                        className="px-1.5 py-0 text-[10px] uppercase"
                      >
                        {cp.type}
                      </Badge>
                    </div>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-500">
                      <Clock className="h-3 w-3" />
                      {cp.isCrossed && cp.crossedAt
                        ? `Crossed at ${new Date(cp.crossedAt).toLocaleTimeString("en-IN")}`
                        : "Pending arrival"}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </>
        ) : (
          snapshot && (
            <div className="space-y-3">
              {/* Truck & Driver Card */}
              <div className="space-y-3 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200/70">
                      <Truck className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-mono text-xs font-extrabold text-zinc-950">
                        {snapshot.vehicleNumber}
                      </p>
                      <p className="font-sans text-[11px] text-zinc-500">
                        {snapshot.vehicleType}
                      </p>
                    </div>
                  </div>
                  <Badge variant={snapshot.isActive ? "green" : "amber"} dot>
                    {snapshot.isActive ? "In Transit" : "Paused"}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-xl border border-zinc-200/70 bg-white px-2.5 py-2">
                    <p className="flex items-center gap-1 text-zinc-500">
                      <User className="h-3 w-3" /> Driver
                    </p>
                    <p className="mt-0.5 font-semibold text-zinc-900 truncate">
                      {snapshot.driverName}
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-200/70 bg-white px-2.5 py-2">
                    <p className="flex items-center gap-1 text-zinc-500">
                      <Phone className="h-3 w-3" /> Contact
                    </p>
                    <p className="mt-0.5 font-mono font-semibold text-zinc-900 tabular-nums truncate">
                      {snapshot.driverPhone}
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-200/70 bg-white px-2.5 py-2">
                    <p className="text-zinc-500">Speed</p>
                    <p className="mt-0.5 font-mono font-bold text-emerald-700 tabular-nums">
                      {snapshot.speedKmh.toFixed(1)} km/h
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-200/70 bg-white px-2.5 py-2">
                    <p className="text-zinc-500">Covered / ETA</p>
                    <p className="mt-0.5 font-mono font-bold text-zinc-900 tabular-nums">
                      {(roadDistanceKm ?? snapshot.distanceKm).toFixed(1)} km · {snapshot.etaLabel}
                    </p>
                  </div>
                </div>
              </div>

              {/* Consignment Info Card */}
              <div className="space-y-2.5 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                    <Package className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-sans text-[11px] font-semibold text-zinc-500">
                      Consignment
                    </p>
                    <p className="font-mono text-xs font-extrabold text-zinc-950">
                      {snapshot.consignmentId}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pt-1 text-[11px]">
                  <div className="flex items-start justify-between gap-2 border-b border-zinc-200/60 pb-1.5">
                    <span className="text-zinc-500">Project</span>
                    <span className="text-right font-semibold text-zinc-900">
                      {snapshot.projectName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-200/60 pb-1.5">
                    <span className="text-zinc-500">E-Way Bill</span>
                    <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                      {snapshot.ewayBillNumber}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-200/60 pb-1.5">
                    <span className="text-zinc-500">Quantity</span>
                    <span className="font-mono font-bold text-emerald-700 tabular-nums">
                      {snapshot.totalUnits} units
                    </span>
                  </div>
                  <div>
                    <p className="text-zinc-500">Cargo Summary</p>
                    <p className="mt-0.5 font-medium text-zinc-800 leading-relaxed">
                      {snapshot.cargoSummary}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );

  if (!snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#ECEFF0] text-sm font-medium text-zinc-500">
        Loading live tracking link…
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#ECEFF0] lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-[340px] lg:shrink-0 lg:flex-col border-r border-zinc-200/90 bg-white shadow-sm z-20">
        <div className="border-b border-zinc-200/80 px-5 py-4">
          <SuryaLogo subtitle="LIVE TRACKING" />
          <p className="mt-2 font-mono text-[11px] font-semibold text-zinc-500">
            Stream · {snapshot.vehicleNumber}
          </p>
        </div>
        <div className="flex-1 overflow-hidden">{renderPanelContent()}</div>
      </aside>

      {/* Main Column: Top Bar + Map */}
      <div className="relative flex flex-1 flex-col min-w-0">
        {/* Header Bar */}
        <header className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 bg-white px-3.5 py-2.5 shadow-2xs sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200/80">
              <Truck className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-extrabold text-zinc-950 sm:text-base">
                  {snapshot.vehicleNumber}
                </span>
                <Badge variant={snapshot.isActive ? "green" : "red"} dot pulseDot={snapshot.isActive}>
                  {snapshot.isActive ? "LIVE" : "PAUSED"}
                </Badge>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[11px] text-zinc-500 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Gauge className="h-3 w-3" /> {snapshot.speedKmh.toFixed(1)} km/h
                </span>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline-flex items-center gap-1">
                  <Route className="h-3 w-3" />{" "}
                  {(roadDistanceKm ?? snapshot.distanceKm).toFixed(1)} km
                </span>
                <span className="hidden md:inline">·</span>
                <span className="hidden md:inline">ETA {snapshot.etaLabel}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => void handleShare()}
              aria-label="Share live tracking link"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5 text-emerald-700" />
              <span className="hidden sm:inline">Share</span>
            </button>
            {googleMapsRouteUrl && (
              <a
                href={googleMapsRouteUrl}
                target="_blank"
                rel="noreferrer"
                className="hidden lg:inline-flex h-9 items-center gap-1.5 rounded-full bg-[#16232e] px-3.5 text-xs font-bold text-white shadow-sm hover:bg-[#1f303e]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-emerald-400" />
                <span>Google Maps</span>
              </a>
            )}
            <button
              type="button"
              onClick={fitRoute}
              className="hidden lg:inline-flex h-9 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <MapPin className="h-3.5 w-3.5" />
              Fit Route
            </button>
            <button
              type="button"
              onClick={centerOnTruck}
              className="hidden lg:inline-flex h-9 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <Crosshair className="h-3.5 w-3.5 text-emerald-700" />
              <span>Center</span>
            </button>
          </div>
        </header>

        {/* Map Canvas */}
        <div className="relative isolate flex-1 min-h-0 overflow-hidden">
          <div ref={mapContainerRef} className="h-full w-full z-0" />

          {/* Floating Map Mode Toggle (Top Right) */}
          <div className="absolute right-3 top-3 z-[20]">
            <button
              type="button"
              onClick={() => setSatellite((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white/95 px-3 py-1.5 font-sans text-xs font-semibold text-zinc-800 shadow-md backdrop-blur-sm hover:bg-white cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5 text-emerald-700" />
              {satellite ? "Street" : "Satellite"}
            </button>
          </div>

          {/* Mobile Bottom-Right Vertical Map Controls (Center, Fit Route, Google Maps) */}
          <div className="absolute bottom-4 right-3 z-[20] flex flex-col items-end gap-2 lg:hidden">
            <button
              type="button"
              onClick={centerOnTruck}
              aria-label="Center on truck"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200/90 bg-white/95 text-emerald-700 shadow-lg backdrop-blur-md transition-transform active:scale-95 cursor-pointer"
            >
              <Crosshair className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={fitRoute}
              aria-label="Fit entire route"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200/90 bg-white/95 text-zinc-800 shadow-lg backdrop-blur-md transition-transform active:scale-95 cursor-pointer"
            >
              <Navigation className="h-4 w-4" />
            </button>
            {googleMapsRouteUrl && (
              <a
                href={googleMapsRouteUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="Open full route in Google Maps"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200/90 bg-white shadow-lg transition-transform active:scale-95"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M12 2C8.13 2 5 5.13 5 9c0 1.74.5 3.37 1.41 4.84.95 1.54 2.2 2.86 3.16 4.4.47.75.81 1.45 1.17 2.26.26.55.47 1.5 1.26 1.5s1-.95 1.25-1.5c.37-.81.7-1.51 1.17-2.26.96-1.53 2.21-2.85 3.16-4.4C18.5 12.37 19 10.74 19 9c0-3.87-3.13-7-7-7z"
                  />
                  <path
                    fill="#4285F4"
                    d="M12 2c-.76 0-1.49.12-2.18.35L14.5 7.03c.31.58.5 1.25.5 1.97 0 1.13-.49 2.15-1.27 2.86l4.66 1.38C18.78 11.96 19 10.52 19 9c0-3.87-3.13-7-7-7z"
                  />
                  <path
                    fill="#34A853"
                    d="M13.73 11.86A3.48 3.48 0 0 1 12 12.5c-1.93 0-3.5-1.57-3.5-3.5 0-.7.21-1.35.56-1.9L5.89 4.93A6.96 6.96 0 0 0 5 9c0 1.74.5 3.37 1.41 4.84.95 1.54 2.2 2.86 3.16 4.4.47.75.81 1.45 1.17 2.26.26.55.47 1.5 1.26 1.5s1-.95 1.25-1.5c.37-.81.7-1.51 1.17-2.26.67-1.08 1.49-2.06 2.24-3.14l-2.93-3.24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M9.06 7.1A3.49 3.49 0 0 1 12 5.5c1.05 0 1.99.46 2.63 1.2L9.82 2.35A7.01 7.01 0 0 0 5.89 4.93L9.06 7.1z"
                  />
                  <circle cx="12" cy="9" r="2.6" fill="#FFFFFF" />
                </svg>
              </a>
            )}
          </div>

          {/* Bottom-Left Circular Speed Indicator (Phone + Desktop) */}
          {latestPoint && telemetry && (
            <div
              aria-label={`Truck speed ${telemetry.speedLabel}`}
              className="pointer-events-none absolute bottom-4 left-3 z-[20] flex h-14 w-14 flex-col items-center justify-center gap-0.5 rounded-full border border-zinc-200/90 bg-white/95 text-center shadow-xl backdrop-blur-md lg:bottom-5 lg:left-4 lg:h-16 lg:w-16"
            >
              <span className="font-display text-lg font-extrabold leading-none tracking-tight text-zinc-950 tabular-nums lg:text-xl">
                {telemetry.speedValue}
              </span>
              <span className="font-sans text-[8px] font-bold uppercase leading-none tracking-wider text-zinc-500 lg:text-[9px]">
                km/h
              </span>
            </div>
          )}

          {/* Floating Centered ETA Pill (Desktop + Tablet) */}
          {latestPoint && telemetry && (
            <div className="pointer-events-none absolute bottom-5 left-1/2 z-[20] hidden -translate-x-1/2 flex-col items-center justify-center rounded-2xl border border-zinc-200/90 bg-white/95 px-6 py-2.5 text-center shadow-xl backdrop-blur-md lg:flex">
              <p className="w-full text-center font-display text-xl font-extrabold leading-tight tracking-tight text-emerald-700 tabular-nums whitespace-nowrap">
                {telemetry.timeToReach}
              </p>
              <p className="mt-0.5 w-full text-center font-sans text-xs font-medium text-zinc-500 tabular-nums whitespace-nowrap">
                {telemetry.arrivalClock} · {telemetry.remainingKmLabel}
              </p>
            </div>
          )}
        </div>

        {/* Mobile Bottom Sheet Drawer */}
        <motion.div
          animate={
            prefersReduced
              ? undefined
              : { height: sheetOpen ? "62dvh" : "68px" }
          }
          transition={{ duration: 0.25, ease: EASE_OUT }}
          className="flex flex-col overflow-hidden rounded-t-3xl border-t border-zinc-200 bg-white shadow-[0_-8px_30px_rgba(0,0,0,0.08)] z-30 lg:hidden"
        >
          <button
            type="button"
            onClick={() => setSheetOpen((v) => !v)}
            className="flex h-[68px] w-full shrink-0 flex-col justify-center bg-white px-5 text-left cursor-pointer"
          >
            <span className="mx-auto mb-1.5 h-1 w-10 rounded-full bg-zinc-200" aria-hidden="true" />
            <div className="flex w-full items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 shrink-0" />
                <div className="min-w-0">
                  <p className="font-sans text-xs font-extrabold text-zinc-950 tabular-nums">
                    {telemetry ? telemetry.timeToReach : `${completedCheckpoints}/${totalCheckpoints} checkpoints`}
                  </p>
                  <p className="truncate font-sans text-[11px] font-medium text-zinc-500 tabular-nums">
                    {telemetry
                      ? `${telemetry.arrivalClock} · ${telemetry.remainingKmLabel} · ${completedCheckpoints}/${totalCheckpoints} stops`
                      : "Tap to view trip details"}
                  </p>
                </div>
              </div>
              {sheetOpen ? (
                <ChevronDown className="h-4.5 w-4.5 text-zinc-500 shrink-0" />
              ) : (
                <ChevronUp className="h-4.5 w-4.5 text-zinc-500 shrink-0" />
              )}
            </div>
          </button>
          <div className="flex-1 overflow-hidden border-t border-zinc-100">
            {renderPanelContent()}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
