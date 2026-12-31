"use client";

import React, { useEffect, useRef, useState } from "react";
import { Layers } from "lucide-react";
import { createPinIcon } from "@/features/management/utils/mapMarkers";
import type { SiteSurvey, SurveyReviewStatus } from "@/types";

const MARKER_COLORS: Record<SurveyReviewStatus, string> = {
  submitted: "#D97706",
  under_review: "#475569",
  approved: "#059669",
  rejected: "#E11D48",
  shifting_requested: "#EA580C",
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface SurveyPolesMapProps {
  surveys: SiteSurvey[];
  selectedSurvey: SiteSurvey | null;
  focusSeq: number;
  fitTrigger: number;
  onSelectSurvey: (survey: SiteSurvey) => void;
  onReviewSurvey: (survey: SiteSurvey) => void;
}

export function SurveyPolesMap({
  surveys,
  selectedSurvey,
  focusSeq,
  fitTrigger,
  onSelectSurvey,
  onReviewSurvey,
}: SurveyPolesMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const tileLayerRef = useRef<import("leaflet").TileLayer | null>(null);
  const layerGroupRef = useRef<import("leaflet").LayerGroup | null>(null);
  const markersRef = useRef<Map<string, import("leaflet").Marker>>(new Map());
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const hasFittedRef = useRef(false);

  const onSelectRef = useRef(onSelectSurvey);
  const onReviewRef = useRef(onReviewSurvey);

  useEffect(() => {
    onSelectRef.current = onSelectSurvey;
    onReviewRef.current = onReviewSurvey;
  }, [onSelectSurvey, onReviewSurvey]);

  const [satellite, setSatellite] = useState(false);

  // Initialize vanilla Leaflet map once
  useEffect(() => {
    let cancelled = false;
    const markers = markersRef.current;

    async function init() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");

      if (cancelled || !containerRef.current) return;
      leafletRef.current = L;

      const defaultCenter: [number, number] =
        surveys.length > 0
          ? [surveys[0].latitude, surveys[0].longitude]
          : [25.4358, 81.8463];

      const map = L.map(containerRef.current, {
        center: defaultCenter,
        zoom: 9,
        scrollWheelZoom: true,
      });

      mapRef.current = map;
      layerGroupRef.current = L.layerGroup().addTo(map);

      tileLayerRef.current = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          maxZoom: 19,
          attribution: "&copy; OpenStreetMap",
        }
      ).addTo(map);

      window.setTimeout(() => {
        if (mapRef.current) {
          mapRef.current.invalidateSize();
        }
      }, 120);
    }

    void init();

    return () => {
      cancelled = true;
      markers.clear();
      layerGroupRef.current = null;
      tileLayerRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch between OpenStreetMap and Google Satellite tiles (same as solar-light-project)
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const tileUrl = satellite
      ? "https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}"
      : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

    tileLayerRef.current = L.tileLayer(tileUrl, {
      maxZoom: 19,
      attribution: satellite ? "Google Satellite" : "&copy; OpenStreetMap",
    }).addTo(map);
  }, [satellite]);

  // Render/update circle markers whenever surveys or selection changes
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    const L = leafletRef.current;
    if (!map || !group || !L) return;

    group.clearLayers();
    markersRef.current.clear();

    surveys.forEach((s) => {
      if (!Number.isFinite(s.latitude) || !Number.isFinite(s.longitude)) return;

      const isSelected = selectedSurvey?.id === s.id;
      const color = MARKER_COLORS[s.reviewStatus] ?? "#059669";

      const marker = L.marker([s.latitude, s.longitude], {
        icon: createPinIcon(L, color, { selected: isSelected }),
        zIndexOffset: isSelected ? 800 : 100,
      });

      const popupEl = document.createElement("div");
      popupEl.className = "min-w-[190px] space-y-1.5 font-sans text-zinc-900";
      const safePoleId = escapeHtml(s.poleId);
      const safeSiteName = escapeHtml(s.siteName ?? s.villageName);
      popupEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span style="font-family:monospace;font-size:12px;font-weight:700;color:#09090b;">${safePoleId}</span>
          <span style="display:inline-block;width:8px;height:8px;border-radius:9999px;background:${color};"></span>
        </div>
        <p style="font-size:11px;font-weight:500;color:#3f3f46;margin:4px 0;">${safeSiteName}</p>
        <div style="border:1px solid #e4e4e7;background:#fafafa;border-radius:8px;padding:4px 8px;font-family:monospace;font-size:10px;font-weight:600;color:#3f3f46;">
          ${s.latitude.toFixed(5)}, ${s.longitude.toFixed(5)}
        </div>
      `;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "Open Review Card";
      btn.style.cssText =
        "margin-top:6px;width:100%;border-radius:8px;background:#16232e;color:#fff;font-size:11px;font-weight:600;padding:6px 10px;border:none;cursor:pointer;";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        onReviewRef.current(s);
      });
      popupEl.appendChild(btn);

      marker.bindPopup(popupEl, { autoPan: false });

      marker.on("click", () => {
        onSelectRef.current(s);
      });

      marker.addTo(group);
      markersRef.current.set(s.id, marker);

      // Draw dashed shift vector when shifting is requested (matches solar-light-project)
      if (
        s.reviewStatus === "shifting_requested" &&
        s.suggestedLatitude != null &&
        s.suggestedLongitude != null
      ) {
        L.polyline(
          [
            [s.latitude, s.longitude],
            [s.suggestedLatitude, s.suggestedLongitude],
          ],
          {
            color: "#7c3aed",
            weight: 2.5,
            dashArray: "6, 6",
          }
        ).addTo(group);

        L.circleMarker([s.suggestedLatitude, s.suggestedLongitude], {
          radius: 7,
          fillColor: "#7c3aed",
          color: "#ffffff",
          weight: 2,
          fillOpacity: 0.9,
        }).addTo(group);
      }
    });

    if ((!hasFittedRef.current || fitTrigger > 0) && surveys.length > 0 && !selectedSurvey) {
      const bounds = L.latLngBounds(
        surveys.map((s) => [s.latitude, s.longitude] as [number, number])
      );
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 14 });
      hasFittedRef.current = true;
    }
  }, [surveys, selectedSurvey, fitTrigger]);

  // Smooth zoom & open popup when a pole is selected from table OR map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedSurvey) return;

    map.flyTo([selectedSurvey.latitude, selectedSurvey.longitude], 16, {
      animate: true,
      duration: 0.65,
    });

    const timer = window.setTimeout(() => {
      const marker = markersRef.current.get(selectedSurvey.id);
      if (marker && mapRef.current) {
        marker.openPopup();
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [selectedSurvey, focusSeq]);

  return (
    <div className="relative isolate z-0 overflow-hidden h-[320px] sm:h-[360px] w-full">
      <div ref={containerRef} className="h-full w-full z-0" />
      <button
        type="button"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setSatellite((v) => !v);
        }}
        className="absolute right-3 top-3 z-[20] inline-flex items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white/95 px-3 py-1.5 font-sans text-xs font-semibold text-zinc-800 shadow-sm backdrop-blur-sm transition-colors hover:bg-zinc-50 cursor-pointer"
      >
        <Layers className="h-3.5 w-3.5 text-emerald-700" />
        {satellite ? "Street Map" : "Satellite"}
      </button>
    </div>
  );
}
