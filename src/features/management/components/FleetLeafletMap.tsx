"use client";

import React, { useEffect } from "react";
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
  const ring = selected ? "box-shadow:0 0 0 5px rgba(22,35,46,0.35);" : "";
  return L.divIcon({
    className: "",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:${bg};border:3px solid #ffffff;${ring}display:flex;align-items:center;justify-content:center;color:#ffffff;font-weight:800;font-size:11px;font-family:monospace;">T</div>`,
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
      className={`relative isolate z-0 w-full overflow-hidden rounded-2xl bg-zinc-100 ${heightClassName}`}
    >
      <MapContainer
        center={defaultCenter}
        zoom={selectedTrip ? 9 : 7}
        scrollWheelZoom={true}
        className="h-full w-full"
      >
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
    </div>
  );
}
