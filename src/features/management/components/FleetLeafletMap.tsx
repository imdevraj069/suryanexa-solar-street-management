"use client";

import React, { useEffect } from "react";
import { RefreshCw } from "lucide-react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Site, Trip } from "@/types";
import { INSTALLATION_STAGES } from "@/lib/constants";

function createTruckIcon(health: Trip["health"], selected: boolean) {
  const bg =
    health === "ALERT"
      ? "#F43F5E"
      : health === "DELAYED"
      ? "#F59E0B"
      : "#10B981";
  const size = selected ? 34 : 30;
  const anchor = size / 2;
  const ring = selected
    ? "box-shadow:0 0 0 5px rgba(22,35,46,0.35), 0 4px 10px rgba(0,0,0,0.22);"
    : "box-shadow:0 2px 6px rgba(0,0,0,0.22);";
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [anchor, anchor],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2.5px solid #ffffff;${ring}display:flex;align-items:center;justify-content:center;color:#ffffff;cursor:pointer;">
      <svg xmlns="http://www.w3.org/2000/svg" width="${selected ? 17 : 15}" height="${selected ? 17 : 15}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/>
        <path d="M15 18H9"/>
        <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/>
        <circle cx="17" cy="18" r="2"/>
        <circle cx="7" cy="18" r="2"/>
      </svg>
    </div>`,
  });
}

function createCheckpointIcon(reached: boolean) {
  const bg = reached ? "#059669" : "#16232e";
  return L.divIcon({
    className: "",
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    html: `<div style="width:14px;height:14px;border-radius:9999px;background:${bg};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.35);"></div>`,
  });
}

function GoogleMapsMobileGestures() {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    let lastTapTime = 0;
    let lastTapX = 0;
    let lastTapY = 0;
    let doubleTapHold = false;
    let didDragZoom = false;
    let startY = 0;
    let startZoom = map.getZoom();
    let restoreTimer: number | null = null;

    const isInteractiveChild = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      return Boolean(
        target.closest(".leaflet-popup, .leaflet-control-container, button, a")
      );
    };

    const restoreInteractions = (delayMs = 0) => {
      if (restoreTimer !== null) {
        window.clearTimeout(restoreTimer);
        restoreTimer = null;
      }
      if (delayMs > 0) {
        restoreTimer = window.setTimeout(() => {
          map.dragging.enable();
          map.doubleClickZoom.enable();
          restoreTimer = null;
        }, delayMs);
      } else {
        map.dragging.enable();
        map.doubleClickZoom.enable();
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (isInteractiveChild(e.target)) return;

      if (e.touches.length > 1) {
        if (doubleTapHold || didDragZoom) {
          doubleTapHold = false;
          didDragZoom = false;
          restoreInteractions(0);
        }
        return;
      }

      if (e.touches.length === 1) {
        const touch = e.touches[0];
        const now = Date.now();
        const dist = Math.hypot(touch.clientX - lastTapX, touch.clientY - lastTapY);

        if (now - lastTapTime < 340 && dist < 36) {
          doubleTapHold = true;
          didDragZoom = false;
          startY = touch.clientY;
          startZoom = map.getZoom();
        } else {
          doubleTapHold = false;
          didDragZoom = false;
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!doubleTapHold) return;
      if (e.touches.length !== 1) {
        doubleTapHold = false;
        didDragZoom = false;
        restoreInteractions(0);
        return;
      }

      const touch = e.touches[0];
      const dy = touch.clientY - startY;

      if (!didDragZoom && Math.abs(dy) > 8) {
        didDragZoom = true;
        map.dragging.disable();
        map.doubleClickZoom.disable();
      }

      if (didDragZoom) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        const minZ = map.getMinZoom();
        const maxZ = map.getMaxZoom();
        const nextZoom = Math.max(minZ, Math.min(maxZ, startZoom + dy / 85));
        map.setZoom(nextZoom, { animate: false });
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (isInteractiveChild(e.target)) return;

      if (doubleTapHold) {
        if (didDragZoom) {
          if (e.cancelable) e.preventDefault();
          const snapped = Math.round(map.getZoom() * 4) / 4;
          map.setZoom(snapped, { animate: true });
          restoreInteractions(90);
          lastTapTime = 0;
        } else if (e.changedTouches.length === 1) {
          if (e.cancelable) e.preventDefault();
          map.zoomIn(1, { animate: true });
          lastTapTime = 0;
        }
        doubleTapHold = false;
        didDragZoom = false;
        return;
      }

      if (e.touches.length === 0 && e.changedTouches.length === 1) {
        const touch = e.changedTouches[0];
        lastTapTime = Date.now();
        lastTapX = touch.clientX;
        lastTapY = touch.clientY;
      }
    };

    const onTouchCancel = () => {
      if (doubleTapHold || didDragZoom) {
        doubleTapHold = false;
        didDragZoom = false;
        restoreInteractions(0);
      }
    };

    container.addEventListener("touchstart", onTouchStart, { passive: true });
    container.addEventListener("touchmove", onTouchMove, { passive: false });
    container.addEventListener("touchend", onTouchEnd, { passive: false });
    container.addEventListener("touchcancel", onTouchCancel, { passive: true });

    return () => {
      if (restoreTimer !== null) window.clearTimeout(restoreTimer);
      container.removeEventListener("touchstart", onTouchStart);
      container.removeEventListener("touchmove", onTouchMove);
      container.removeEventListener("touchend", onTouchEnd);
      container.removeEventListener("touchcancel", onTouchCancel);
      restoreInteractions(0);
    };
  }, [map]);

  return null;
}

function MapCameraFocus({
  center,
  zoom,
}: {
  center?: [number, number];
  zoom?: number;
}) {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.flyTo(center, zoom ?? map.getZoom(), { duration: 0.6 });
    }
  }, [center, zoom, map]);
  return null;
}

export interface FleetLeafletMapProps {
  trips?: Trip[];
  sites?: Site[];
  selectedTripId?: string | null;
  focusCenter?: [number, number];
  focusZoom?: number;
  playbackTrailCount?: number | null;
  onSelectTrip?: (tripId: string) => void;
  onSelectSite?: (siteId: string) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  heightClassName?: string;
}

export function FleetLeafletMap({
  trips = [],
  sites = [],
  selectedTripId,
  focusCenter,
  focusZoom,
  playbackTrailCount = null,
  onSelectTrip,
  onSelectSite,
  onRefresh,
  refreshing = false,
  heightClassName = "h-[360px] sm:h-[440px]",
}: FleetLeafletMapProps) {
  const selectedTrip = trips.find((t) => t.id === selectedTripId) || null;
  const defaultCenter: [number, number] = selectedTrip
    ? [selectedTrip.currentLat, selectedTrip.currentLng]
    : trips[0]
    ? [trips[0].currentLat, trips[0].currentLng]
    : sites[0]
    ? [sites[0].latitude, sites[0].longitude]
    : [25.68, 81.95];

  return (
    <div
      style={{ touchAction: "none" }}
      className={`relative isolate z-0 w-full touch-none overflow-hidden rounded-2xl bg-zinc-100 ${heightClassName}`}
    >
      <MapContainer
        center={defaultCenter}
        zoom={selectedTrip ? 9 : 7}
        dragging={true}
        touchZoom={true}
        doubleClickZoom={true}
        scrollWheelZoom={true}
        zoomSnap={0.25}
        zoomDelta={0.5}
        inertia={true}
        inertiaDeceleration={2500}
        bounceAtZoomLimits={false}
        style={{ touchAction: "none" }}
        className="h-full w-full touch-none"
      >
        <GoogleMapsMobileGestures />
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {focusCenter && (
          <MapCameraFocus center={focusCenter} zoom={focusZoom ?? 9} />
        )}

        {/* Sites markers (used in Installations / overview) */}
        {sites.map((site) => {
          const stageLabel =
            INSTALLATION_STAGES.find((s) => s.key === site.stage)?.shortLabel ||
            site.stage;
          const color = site.handoverComplete
            ? "#137333"
            : site.progressPercent >= 70
            ? "#10B981"
            : site.progressPercent >= 40
            ? "#F59E0B"
            : "#64748B";
          return (
            <CircleMarker
              key={site.id}
              center={[site.latitude, site.longitude]}
              radius={8}
              pathOptions={{
                color: "#ffffff",
                weight: 2,
                fillColor: color,
                fillOpacity: 0.9,
              }}
              eventHandlers={{
                click: () => onSelectSite?.(site.id),
              }}
            >
              <Popup>
                <div className="text-xs space-y-1">
                  <p className="font-bold text-zinc-950">{site.name}</p>
                  <p className="text-zinc-600">
                    {site.district} · {stageLabel} ({site.progressPercent}%)
                  </p>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}

        {/* Selected trip planned route, geofence, checkpoints & trail */}
        {selectedTrip && (
          <>
            <Polyline
              positions={selectedTrip.plannedRoute}
              pathOptions={{
                color: "#16232e",
                weight: 3,
                dashArray: "6 6",
                opacity: 0.65,
              }}
            />

            {selectedTrip.trail.length > 0 && (
              <Polyline
                positions={(playbackTrailCount !== null
                  ? selectedTrip.trail.slice(0, playbackTrailCount)
                  : selectedTrip.trail
                ).map((p) => [p.lat, p.lng] as [number, number])}
                pathOptions={{
                  color: "#059669",
                  weight: 4,
                  opacity: 0.95,
                }}
              />
            )}

            <Circle
              center={[
                selectedTrip.destinationLat,
                selectedTrip.destinationLng,
              ]}
              radius={selectedTrip.geofenceRadiusMeters}
              pathOptions={{
                color: "#059669",
                fillColor: "#10B981",
                fillOpacity: 0.2,
                weight: 2,
              }}
            >
              <Popup>
                <div className="text-xs">
                  <p className="font-bold">{selectedTrip.destinationSiteName}</p>
                  <p>Geofence Radius: {selectedTrip.geofenceRadiusMeters}m</p>
                </div>
              </Popup>
            </Circle>

            {selectedTrip.checkpoints.map((cp) => (
              <Marker
                key={cp.id}
                position={[cp.lat, cp.lng]}
                icon={createCheckpointIcon(cp.status === "REACHED")}
              >
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold">{cp.name}</p>
                    <p>
                      {cp.kmFromOrigin} km · {cp.status}
                    </p>
                  </div>
                </Popup>
              </Marker>
            ))}
          </>
        )}

        {/* Active truck markers */}
        {trips.map((trip) => {
          const activeTrail =
            selectedTrip?.id === trip.id &&
            playbackTrailCount !== null &&
            trip.trail.length > 0
              ? trip.trail[
                  Math.max(
                    0,
                    Math.min(trip.trail.length - 1, playbackTrailCount - 1)
                  )
                ]
              : null;

          const pos: [number, number] = activeTrail
            ? [activeTrail.lat, activeTrail.lng]
            : [trip.currentLat, trip.currentLng];

          return (
            <Marker
              key={trip.id}
              position={pos}
              icon={createTruckIcon(trip.health, trip.id === selectedTripId)}
              eventHandlers={{
                click: () => onSelectTrip?.(trip.id),
              }}
            >
              <Popup>
                <div className="text-xs space-y-1">
                  <p className="font-mono font-bold text-zinc-950">
                    {trip.consignmentId}
                  </p>
                  <p className="text-zinc-700">
                    → {trip.destinationSiteName}
                  </p>
                  <p className="font-mono text-zinc-500">
                    Speed: {activeTrail ? activeTrail.speedKmph : trip.currentSpeedKmph} km/h ·{" "}
                    {trip.health}
                  </p>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {onRefresh && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRefresh();
          }}
          disabled={refreshing}
          aria-label="Refresh map telemetry"
          title="Refresh telemetry"
          className="btn-press absolute bottom-7 right-3 z-[400] flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200/80 bg-white/95 text-zinc-700 shadow-md backdrop-blur-xs transition-colors hover:bg-white hover:text-emerald-700 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin text-emerald-700" : ""}`}
          />
        </button>
      )}
    </div>
  );
}
