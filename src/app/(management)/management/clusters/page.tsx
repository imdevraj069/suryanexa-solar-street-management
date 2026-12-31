"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Globe,
  Lasso,
  Layers,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Pencil,
  Plus,
  Square,
  Trash2,
  Warehouse,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { ViewerReadOnlyBanner } from "@/features/management/components/ModuleShellCard";
import { useStaff } from "@/features/management/context/StaffContext";
import {
  convexHull,
  padPolygon,
  pointInPolygon,
} from "@/features/management/utils/geoUtils";
import {
  createClusterLabelIcon,
  createDropPointIcon,
  createPinIcon,
} from "@/features/management/utils/mapMarkers";
import { EASE_OUT } from "@/lib/constants";
import { can } from "@/lib/permissions";
import {
  CLUSTER_HEATMAP_COLORS,
  clusterService,
} from "@/services/management/clusterService";
import type { LocationCluster, Project, SiteSurvey } from "@/types";

export default function ClustersPage() {
  const staff = useStaff();
  const prefersReduced = useReducedMotion();
  const canWrite = can(staff.role, "partners:write");
  const isAdmin = can(staff.role, "settings.staff.manage");

  const [loading, setLoading] = useState(true);
  const [clusters, setClusters] = useState<LocationCluster[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [surveys, setSurveys] = useState<SiteSurvey[]>([]);
  const [projectId, setProjectId] = useState("");
  const [satellite, setSatellite] = useState(false);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [selectMode, setSelectMode] = useState(false);
  const [selectTool, setSelectTool] = useState<"box" | "oval" | "lasso">("box");

  // Create form
  const [clusterName, setClusterName] = useState("");
  const [clusterCode, setClusterCode] = useState("");
  const [heatmapColor, setHeatmapColor] = useState<string>("#059669");
  const [warehouseName, setWarehouseName] = useState("");
  const [dropName, setDropName] = useState("");
  const [dropLat, setDropLat] = useState("");
  const [dropLng, setDropLng] = useState("");
  const [showOptional, setShowOptional] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Edit modal
  const [editing, setEditing] = useState<LocationCluster | null>(null);
  const [editName, setEditName] = useState("");
  const [editCode, setEditCode] = useState("");
  const [editColor, setEditColor] = useState("#059669");
  const [editWarehouse, setEditWarehouse] = useState("");
  const [editDropName, setEditDropName] = useState("");
  const [editDropLat, setEditDropLat] = useState("");
  const [editDropLng, setEditDropLng] = useState("");
  const [editIds, setEditIds] = useState<string[]>([]);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<LocationCluster | null>(null);

  // Vanilla Leaflet map refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const tileRef = useRef<import("leaflet").TileLayer | null>(null);
  const groupRef = useRef<import("leaflet").LayerGroup | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const hasFittedRef = useRef(false);

  const loadAll = useCallback(async () => {
    try {
      const res = await clusterService.loadAll();
      setClusters(res.clusters);
      setProjects(res.projects);
      setSurveys(res.surveys);
      setProjectId((prev) => prev || res.projects[0]?.id || "");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load clusters.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadAll(), 0);
    return () => window.clearTimeout(t);
  }, [loadAll]);

  // Init Leaflet map once
  useEffect(() => {
    if (loading || !mapContainerRef.current || mapRef.current) return;
    let cancelled = false;

    async function init() {
      if (!mapContainerRef.current) return;
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !mapContainerRef.current || mapRef.current) return;
      leafletRef.current = L;
      const map = L.map(mapContainerRef.current).setView([25.4358, 81.8463], 7);
      mapRef.current = map;
      groupRef.current = L.layerGroup().addTo(map);
      tileRef.current = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap",
      }).addTo(map);
      window.setTimeout(() => mapRef.current?.invalidateSize(), 120);
    }

    void init();
    return () => {
      cancelled = true;
      groupRef.current = null;
      tileRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [loading]);

  // Swap tile layer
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

  // Draw heatmap cluster polygons, all project poles (highlight selected), and drop pins
  useEffect(() => {
    const map = mapRef.current;
    const group = groupRef.current;
    const L = leafletRef.current;
    if (!map || !group || !L) return;

    group.clearLayers();
    const boundsPoints: [number, number][] = [];

    // 1. Cluster heatmap hulls, per-pole soft heat spots, and floating label pills
    if (showHeatmap) {
      clusters.forEach((c) => {
        const memberCoords: Array<[number, number]> = [];
        c.surveyIds.forEach((sid) => {
          const s = surveys.find((x) => x.id === sid);
          if (s) memberCoords.push([s.latitude, s.longitude]);
        });
        if (memberCoords.length === 0) return;

        const avgLat =
          memberCoords.reduce((sum, pt) => sum + pt[0], 0) / memberCoords.length;
        const avgLng =
          memberCoords.reduce((sum, pt) => sum + pt[1], 0) / memberCoords.length;

        if (memberCoords.length >= 3) {
          const hull = padPolygon(convexHull(memberCoords), 1.16);
          const outer = padPolygon(convexHull(memberCoords), 1.32);
          L.polygon(outer, {
            stroke: false,
            fillColor: c.heatmapColor,
            fillOpacity: 0.08,
          }).addTo(group);
          L.polygon(hull, {
            color: c.heatmapColor,
            weight: 2.2,
            opacity: 0.92,
            dashArray: "7, 5",
            lineJoin: "round",
            fillColor: c.heatmapColor,
            fillOpacity: 0.22,
          }).addTo(group);
        } else {
          const maxDistM = memberCoords.reduce(
            (m, pt) => Math.max(m, map.distance([avgLat, avgLng], pt)),
            0
          );
          L.circle([avgLat, avgLng], {
            radius: Math.max(180, maxDistM + 140),
            color: c.heatmapColor,
            weight: 2.2,
            opacity: 0.92,
            dashArray: "7, 5",
            fillColor: c.heatmapColor,
            fillOpacity: 0.22,
          }).addTo(group);
        }

        // Per-pole soft heat spots so density reflects every location
        memberCoords.forEach((pt) => {
          L.circle(pt, {
            radius: 65,
            stroke: false,
            fillColor: c.heatmapColor,
            fillOpacity: 0.22,
          }).addTo(group);
        });

        // Floating cluster label pill tag (dot + name · count)
        L.marker([avgLat, avgLng], {
          interactive: false,
          zIndexOffset: 500,
          icon: createClusterLabelIcon(L, c.name, memberCoords.length, c.heatmapColor),
        }).addTo(group);
      });
    }

    // 1b. Live preview heatmap zone for currently selected poles
    if (selectedIds.length > 0) {
      const selCoords: Array<[number, number]> = [];
      selectedIds.forEach((sid) => {
        const s = surveys.find((x) => x.id === sid);
        if (s) selCoords.push([s.latitude, s.longitude]);
      });

      if (selCoords.length > 0) {
        const avgLat =
          selCoords.reduce((sum, pt) => sum + pt[0], 0) / selCoords.length;
        const avgLng =
          selCoords.reduce((sum, pt) => sum + pt[1], 0) / selCoords.length;

        if (selCoords.length >= 3) {
          const hull = padPolygon(convexHull(selCoords), 1.18);
          const outer = padPolygon(convexHull(selCoords), 1.34);
          L.polygon(outer, {
            stroke: false,
            fillColor: heatmapColor,
            fillOpacity: 0.1,
          }).addTo(group);
          L.polygon(hull, {
            color: heatmapColor,
            weight: 2.4,
            opacity: 0.95,
            dashArray: "7, 5",
            lineJoin: "round",
            fillColor: heatmapColor,
            fillOpacity: 0.24,
          }).addTo(group);
        } else {
          const maxDistM = selCoords.reduce(
            (m, pt) => Math.max(m, map.distance([avgLat, avgLng], pt)),
            0
          );
          L.circle([avgLat, avgLng], {
            radius: Math.max(180, maxDistM + 140),
            color: heatmapColor,
            weight: 2.4,
            opacity: 0.95,
            dashArray: "7, 5",
            fillColor: heatmapColor,
            fillOpacity: 0.24,
          }).addTo(group);
        }

        selCoords.forEach((pt) => {
          L.circle(pt, {
            radius: 65,
            stroke: false,
            fillColor: heatmapColor,
            fillOpacity: 0.24,
          }).addTo(group);
        });

        const previewLabel = clusterName.trim() || "New cluster";
        L.marker([avgLat, avgLng], {
          interactive: false,
          zIndexOffset: 750,
          icon: createClusterLabelIcon(L, previewLabel, selCoords.length, heatmapColor),
        }).addTo(group);
      }
    }

    // 2. Render all surveyed poles as teardrop SVG pins
    surveys.forEach((s) => {
      boundsPoints.push([s.latitude, s.longitude]);
      const isSelected = selectedIds.includes(s.id);
      const ownerCluster = clusters.find((c) => c.surveyIds.includes(s.id));
      const color = isSelected
        ? heatmapColor
        : ownerCluster?.heatmapColor ?? "#059669";

      const marker = L.marker([s.latitude, s.longitude], {
        icon: createPinIcon(L, color, { selected: isSelected }),
        zIndexOffset: isSelected ? 800 : 100,
      }).bindPopup(
        `<div style="font-family:inherit;font-size:12px;">
          <strong style="font-family:monospace;">${s.poleId}</strong><br/>
          <span style="color:#52525b;">${s.villageName}</span>${
            ownerCluster
              ? `<br/><span style="display:inline-flex;align-items:center;gap:4px;margin-top:2px;font-size:11px;font-weight:600;color:#0f172a;"><span style="width:7px;height:7px;border-radius:9999px;background:${ownerCluster.heatmapColor};display:inline-block;"></span>${ownerCluster.name}</span>`
              : ""
          }
        </div>`,
        { autoPan: false }
      );

      marker.on("click", () => {
        if (!selectMode) return;
        setSelectedIds((prev) =>
          prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
        );
      });

      marker.addTo(group);
    });

    // 3. Drop points
    clusters.forEach((c) => {
      if (c.dropLatitude != null && c.dropLongitude != null) {
        boundsPoints.push([c.dropLatitude, c.dropLongitude]);
        L.marker([c.dropLatitude, c.dropLongitude], {
          icon: createDropPointIcon(L, c.heatmapColor),
          zIndexOffset: 600,
        })
          .bindPopup(`<strong>Drop Point:</strong> ${c.dropLocationName || c.name}`)
          .addTo(group);
      }
    });

    if (boundsPoints.length > 0 && !hasFittedRef.current) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [44, 44], maxZoom: 12 });
      hasFittedRef.current = true;
    }
  }, [clusters, surveys, showHeatmap, selectedIds, selectMode, heatmapColor, clusterName]);

  // Drag-to-Select handler (Box / Oval / Lasso — ported from solar-light-project-main)
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;

    const container = map.getContainer();
    if (!selectMode) {
      map.dragging.enable();
      container.style.cursor = "";
      return;
    }

    map.dragging.disable();
    container.style.cursor = "crosshair";

    let startLatLng: import("leaflet").LatLng | null = null;
    let shape: import("leaflet").Layer | null = null;
    let lassoPts: Array<[number, number]> = [];

    const onMouseDown = (e: import("leaflet").LeafletMouseEvent) => {
      startLatLng = e.latlng;
      lassoPts = [[e.latlng.lat, e.latlng.lng]];
      if (shape) map.removeLayer(shape);

      if (selectTool === "box") {
        shape = L.rectangle(L.latLngBounds(startLatLng, startLatLng), {
          color: "#2563eb",
          weight: 2,
          dashArray: "5,5",
          fillOpacity: 0.15,
        }).addTo(map);
      } else if (selectTool === "oval") {
        shape = L.polygon([[e.latlng.lat, e.latlng.lng]], {
          color: "#2563eb",
          weight: 2,
          dashArray: "5,5",
          fillOpacity: 0.15,
        }).addTo(map);
      } else {
        shape = L.polyline(lassoPts, {
          color: "#2563eb",
          weight: 2.5,
          dashArray: "5,5",
        }).addTo(map);
      }
    };

    const onMouseMove = (e: import("leaflet").LeafletMouseEvent) => {
      if (!startLatLng || !shape) return;
      if (selectTool === "box") {
        (shape as import("leaflet").Rectangle).setBounds(
          L.latLngBounds(startLatLng, e.latlng)
        );
      } else if (selectTool === "oval") {
        const cLat = (startLatLng.lat + e.latlng.lat) / 2;
        const cLng = (startLatLng.lng + e.latlng.lng) / 2;
        const rLat = Math.abs(e.latlng.lat - startLatLng.lat) / 2;
        const rLng = Math.abs(e.latlng.lng - startLatLng.lng) / 2;
        const pts: Array<[number, number]> = [];
        for (let k = 0; k < 36; k++) {
          const t = (k / 36) * Math.PI * 2;
          pts.push([cLat + Math.sin(t) * rLat, cLng + Math.cos(t) * rLng]);
        }
        (shape as import("leaflet").Polygon).setLatLngs(pts);
      } else {
        lassoPts.push([e.latlng.lat, e.latlng.lng]);
        (shape as import("leaflet").Polyline).setLatLngs(lassoPts);
      }
    };

    const onMouseUp = (e: import("leaflet").LeafletMouseEvent) => {
      if (!startLatLng) return;
      let inside: string[] = [];

      if (selectTool === "box") {
        const b = L.latLngBounds(startLatLng, e.latlng);
        inside = surveys
          .filter((s) => b.contains([s.latitude, s.longitude]))
          .map((s) => s.id);
      } else if (selectTool === "oval") {
        const cLat = (startLatLng.lat + e.latlng.lat) / 2;
        const cLng = (startLatLng.lng + e.latlng.lng) / 2;
        const rLat = Math.max(1e-7, Math.abs(e.latlng.lat - startLatLng.lat) / 2);
        const rLng = Math.max(1e-7, Math.abs(e.latlng.lng - startLatLng.lng) / 2);
        inside = surveys
          .filter(
            (s) =>
              ((s.latitude - cLat) / rLat) ** 2 + ((s.longitude - cLng) / rLng) ** 2 <= 1
          )
          .map((s) => s.id);
      } else if (lassoPts.length >= 3) {
        inside = surveys
          .filter((s) => pointInPolygon(s.latitude, s.longitude, lassoPts))
          .map((s) => s.id);
      }

      setSelectedIds(inside);
      if (inside.length > 0) {
        const first = surveys.find((s) => s.id === inside[0]);
        if (first) setProjectId(first.projectId);
      }
      toast.success(`Selected ${inside.length} pole(s) on map.`);

      startLatLng = null;
      lassoPts = [];
      if (shape) {
        map.removeLayer(shape);
        shape = null;
      }
    };

    map.on("mousedown", onMouseDown);
    map.on("mousemove", onMouseMove);
    map.on("mouseup", onMouseUp);

    return () => {
      map.off("mousedown", onMouseDown);
      map.off("mousemove", onMouseMove);
      map.off("mouseup", onMouseUp);
      if (shape) map.removeLayer(shape);
      map.dragging.enable();
      container.style.cursor = "";
    };
  }, [selectMode, selectTool, surveys]);

  const projectSurveys = useMemo(
    () => surveys.filter((s) => s.projectId === projectId),
    [surveys, projectId]
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (selectedIds.length === 0) {
      toast.error("Select at least one survey location.");
      return;
    }
    setSaving(true);
    try {
      const created = await clusterService.create({
        projectId,
        name: clusterName,
        code: clusterCode,
        heatmapColor,
        warehouseName,
        dropLocationName: dropName,
        dropLatitude: dropLat.trim() ? Number(dropLat.trim()) : null,
        dropLongitude: dropLng.trim() ? Number(dropLng.trim()) : null,
        surveyIds: selectedIds,
      });
      setClusters((prev) => [created, ...prev]);
      toast.success(`Cluster "${created.name}" created (demo).`);
      setClusterName("");
      setClusterCode("");
      setWarehouseName("");
      setDropName("");
      setDropLat("");
      setDropLng("");
      setSelectedIds([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create cluster.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const updated = await clusterService.update(editing.id, {
        name: editName,
        code: editCode,
        heatmapColor: editColor,
        warehouseName: editWarehouse,
        dropLocationName: editDropName,
        dropLatitude: editDropLat.trim() ? Number(editDropLat.trim()) : null,
        dropLongitude: editDropLng.trim() ? Number(editDropLng.trim()) : null,
        surveyIds: editIds,
      });
      setClusters((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      toast.success(`Updated cluster "${updated.name}".`);
      setEditing(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update cluster.");
    } finally {
      setSaving(false);
    }
  }

  async function handleFinalize(id: string) {
    try {
      const updated = await clusterService.finalize(id);
      setClusters((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      toast.success(`Cluster "${updated.name}" finalized.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to finalize cluster.");
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await clusterService.remove(deleteTarget.id);
      setClusters((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      toast.success(`Deleted cluster "${deleteTarget.name}".`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete cluster.");
    } finally {
      setSaving(false);
    }
  }

  const stopMapEvent = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const handleFitAll = useCallback(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;
    const pts: [number, number][] = [];
    surveys.forEach((s) => pts.push([s.latitude, s.longitude]));
    clusters.forEach((c) => {
      if (c.dropLatitude != null && c.dropLongitude != null) {
        pts.push([c.dropLatitude, c.dropLongitude]);
      }
    });
    if (pts.length > 0) {
      map.fitBounds(L.latLngBounds(pts), { padding: [44, 44], maxZoom: 12 });
    }
  }, [surveys, clusters]);

  const selectToolItems = [
    {
      id: "box" as const,
      label: "Box select",
      icon: Square,
      active: selectTool === "box",
      onClick: () => setSelectTool("box"),
    },
    {
      id: "oval" as const,
      label: "Oval select",
      icon: Circle,
      active: selectTool === "oval",
      onClick: () => setSelectTool("oval"),
    },
    {
      id: "lasso" as const,
      label: "Lasso select",
      icon: Lasso,
      active: selectTool === "lasso",
      onClick: () => setSelectTool("lasso"),
    },
  ];

  const optionalFilledCount = [clusterCode, warehouseName, dropName, dropLat, dropLng].filter(
    (v) => v.trim().length > 0
  ).length;

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE_OUT }}
      className="space-y-5"
    >
      <ManagementBreadcrumbs
        items={[
          { label: "Dashboard", href: "/management/dashboard" },
          { label: "Location Clusters" },
        ]}
      />

      {!canWrite && <ViewerReadOnlyBanner />}

      {/* Header */}
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
          Location Clusters
        </h1>
        <p className="mt-1 font-sans text-xs text-zinc-600 sm:text-sm">
          Group surveyed poles into installation batches with heatmap colors, warehouse assignments, and drop locations.
        </p>
      </div>

      {/* Heatmap & Drag-to-Select Map (controls overlaid inside map) */}
      <div className="relative isolate overflow-hidden rounded-3xl border border-zinc-200/80 bg-white shadow-sm">
        {/* Top-center floating cluster selector bar (shown only when selection mode is active) */}
        <AnimatePresence>
          {selectMode && (
            <motion.div
              key="cluster-select-bar"
              initial={prefersReduced ? false : { opacity: 0, y: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              onMouseDown={stopMapEvent}
              onPointerDown={stopMapEvent}
              onDoubleClick={stopMapEvent}
              onClick={stopMapEvent}
              role="group"
              aria-label="Cluster selection tools"
              className="absolute left-1/2 top-3 z-[25] inline-flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-zinc-200/90 bg-white/95 p-1 shadow-lg backdrop-blur-sm"
            >
              {selectToolItems.map(({ id, label, icon: Icon, active, onClick }) => (
                <button
                  key={id}
                  type="button"
                  aria-label={label}
                  aria-pressed={active}
                  onClick={onClick}
                  className={`group relative inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer ${
                    active
                      ? "bg-[#16232e] text-emerald-400 shadow-xs"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#16232e] px-3 py-1 font-sans text-[11px] font-bold text-white opacity-0 shadow-lg transition-all duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                  >
                    {label}
                  </span>
                </button>
              ))}
              <span className="mx-1 h-5 w-px bg-zinc-200" aria-hidden="true" />
              <button
                type="button"
                aria-label="Exit selection mode"
                onClick={() => setSelectMode(false)}
                className="group relative inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#16232e] px-3 py-1 font-sans text-[11px] font-bold text-white opacity-0 shadow-lg transition-all duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  Exit selection mode
                </span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Top-right floating icon toolbar */}
        <div
          onMouseDown={stopMapEvent}
          onPointerDown={stopMapEvent}
          onDoubleClick={stopMapEvent}
          onClick={stopMapEvent}
          className="pointer-events-none absolute right-3 top-3 z-[20] flex max-w-[calc(100%-4.5rem)] flex-wrap items-center justify-end gap-2"
        >
          {/* Single icon button to activate/toggle cluster selection */}
          <button
            type="button"
            aria-label={selectMode ? "Exit cluster selection" : "Select poles for cluster"}
            aria-pressed={selectMode}
            onClick={() => setSelectMode((v) => !v)}
            className={`group pointer-events-auto relative inline-flex h-10 w-10 items-center justify-center rounded-full border shadow-md backdrop-blur-sm transition-colors cursor-pointer ${
              selectMode
                ? "border-[#16232e] bg-[#16232e] text-emerald-400"
                : "border-zinc-200/90 bg-white/95 text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5"
              aria-hidden="true"
            >
              {/* Dashed selection oval (optically centered with scissors) */}
              <path
                d="M18.6 12.1A8.1 5.6 -18 1 0 10.6 15.1"
                strokeDasharray="2.4 2.6"
              />
              {/* Scissors handles */}
              <circle cx="13.5" cy="19.1" r="2.05" />
              <circle cx="19.4" cy="16.9" r="2.05" />
              {/* Scissors blades */}
              <path d="M13.2 17.1 11.4 7.7" />
              <path d="M17.7 15.9 9.7 9.9" />
            </svg>
            <span
              role="tooltip"
              className="pointer-events-none absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#16232e] px-3 py-1 font-sans text-[11px] font-bold text-white opacity-0 shadow-lg transition-all duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
            >
              {selectMode ? "Exit selection" : "Select poles for cluster"}
            </span>
          </button>

          {/* Heatmap & Map Style toggles */}
          <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-zinc-200/90 bg-white/95 p-1 shadow-md backdrop-blur-sm">
            <button
              type="button"
              title={showHeatmap ? "Hide cluster heatmap" : "Show cluster heatmap"}
              aria-label={showHeatmap ? "Hide cluster heatmap" : "Show cluster heatmap"}
              aria-pressed={showHeatmap}
              onClick={() => setShowHeatmap((v) => !v)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors cursor-pointer ${
                showHeatmap
                  ? "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-300"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
              }`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Heatmap</span>
            </button>

            <button
              type="button"
              title={satellite ? "Switch to Street Map" : "Switch to Satellite"}
              aria-label={satellite ? "Switch to Street Map" : "Switch to Satellite"}
              aria-pressed={satellite}
              onClick={() => setSatellite((v) => !v)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors cursor-pointer ${
                satellite
                  ? "bg-[#16232e] text-emerald-400 shadow-xs"
                  : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
              }`}
            >
              {satellite ? (
                <MapIcon className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Globe className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline">
                {satellite ? "Street" : "Satellite"}
              </span>
            </button>
          </div>
        </div>

        {/* Bottom-left Fit All control */}
        <div
          onMouseDown={stopMapEvent}
          onPointerDown={stopMapEvent}
          onDoubleClick={stopMapEvent}
          onClick={stopMapEvent}
          className="absolute bottom-4 left-3 z-[20]"
        >
          <button
            type="button"
            onClick={handleFitAll}
            aria-label="Fit all poles and clusters"
            className="group relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200/90 bg-white/95 text-zinc-700 shadow-md backdrop-blur-sm transition-colors hover:bg-zinc-50 hover:text-zinc-950 cursor-pointer"
          >
            <Maximize2 className="h-4 w-4" />
            <span
              role="tooltip"
              className="pointer-events-none absolute bottom-full left-0 mb-2 whitespace-nowrap rounded-full bg-[#16232e] px-3 py-1 font-sans text-[11px] font-bold text-white opacity-0 shadow-lg transition-all duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
            >
              Fit all poles &amp; clusters
            </span>
          </button>
        </div>

        {/* Bottom-center selection status pill */}
        {(selectMode || selectedIds.length > 0) && (
          <div
            onMouseDown={stopMapEvent}
            onPointerDown={stopMapEvent}
            onDoubleClick={stopMapEvent}
            onClick={stopMapEvent}
            className="absolute bottom-4 left-1/2 z-[20] flex max-w-[calc(100%-6rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-zinc-200/90 bg-white/95 px-3.5 py-1.5 text-xs shadow-md backdrop-blur-sm"
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                selectedIds.length > 0
                  ? "bg-blue-600"
                  : "bg-emerald-500 animate-pulse"
              }`}
            />
            <span className="truncate font-semibold text-zinc-900">
              {selectedIds.length > 0
                ? `${selectedIds.length} pole${selectedIds.length === 1 ? "" : "s"} selected`
                : `Drag to draw ${selectTool === "oval" ? "an oval" : `a ${selectTool}`}`}
            </span>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                title="Clear selection"
                aria-label="Clear selection"
                className="inline-flex h-6 items-center gap-1 rounded-full bg-zinc-100 px-2 text-[11px] font-bold text-zinc-700 transition-colors hover:bg-zinc-200 hover:text-zinc-950 cursor-pointer"
              >
                <X className="h-3 w-3" />
                Clear
              </button>
            )}
          </div>
        )}

        <div ref={mapContainerRef} className="h-[500px] sm:h-[600px] lg:h-[640px] w-full z-0" />
      </div>

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Create Cluster Form */}
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-zinc-950">
                Create Cluster ({projectSurveys.length} poles)
              </h2>
              <Select
                aria-label="Select project"
                value={projectId}
                onChange={(v) => {
                  setProjectId(v);
                  setSelectedIds([]);
                }}
                options={projects.map((p) => ({ value: p.id, label: p.code }))}
                triggerClassName="w-40"
              />
            </div>

            <form onSubmit={handleCreate} className="space-y-3.5">
              <Input
                label="Cluster Name"
                required
                placeholder="e.g. North Zone Batch 1"
                value={clusterName}
                onChange={(e) => setClusterName(e.target.value)}
              />

              {/* Heatmap Color Swatches (color only, no labels) */}
              <div>
                <p className="mb-2 font-sans text-xs font-semibold text-zinc-800">
                  Heatmap Color
                </p>
                <div
                  role="radiogroup"
                  aria-label="Heatmap color"
                  className="flex flex-wrap items-center gap-2.5"
                >
                  {CLUSTER_HEATMAP_COLORS.map((c) => {
                    const isSelected = heatmapColor === c.value;
                    return (
                      <button
                        key={c.value}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        aria-label={c.label}
                        title={c.label}
                        onClick={() => setHeatmapColor(c.value)}
                        style={{ backgroundColor: c.value }}
                        className={`relative flex h-7 w-7 items-center justify-center rounded-full border border-white/80 shadow-xs transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 ${
                          isSelected
                            ? "scale-110 ring-2 ring-zinc-900 ring-offset-2"
                            : "hover:scale-105 hover:shadow-sm"
                        }`}
                      >
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)] stroke-[3]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Collapsible Optional Fields */}
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 overflow-hidden">
                <button
                  type="button"
                  aria-expanded={showOptional}
                  onClick={() => setShowOptional((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-zinc-100/70 cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-sans text-xs font-semibold text-zinc-800">
                      Cluster location (optional)
                    </span>
                    <span className="truncate font-sans text-[11px] text-zinc-500">
                      Code, warehouse &amp; drop point
                    </span>
                    {optionalFilledCount > 0 && (
                      <span className="rounded-full bg-[#16232e] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white tabular-nums">
                        {optionalFilledCount}
                      </span>
                    )}
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-200 ${
                      showOptional ? "rotate-180" : ""
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {showOptional && (
                    <motion.div
                      key="optional-fields"
                      initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: EASE_OUT }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-3 border-t border-zinc-200/70 bg-white p-3.5">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <Input
                            label="Code"
                            placeholder="PRY-N2"
                            value={clusterCode}
                            onChange={(e) => setClusterCode(e.target.value.toUpperCase())}
                          />
                          <Input
                            label="Warehouse"
                            placeholder="e.g. Prayagraj Central Depot"
                            value={warehouseName}
                            onChange={(e) => setWarehouseName(e.target.value)}
                          />
                        </div>
                        <Input
                          label="Drop Location Name"
                          placeholder="e.g. Naini Block Yard"
                          value={dropName}
                          onChange={(e) => setDropName(e.target.value)}
                        />
                        <div className="grid grid-cols-2 gap-3">
                          <Input
                            label="Drop Lat"
                            placeholder="25.3892"
                            value={dropLat}
                            onChange={(e) => setDropLat(e.target.value)}
                          />
                          <Input
                            label="Drop Lng"
                            placeholder="81.8640"
                            value={dropLng}
                            onChange={(e) => setDropLng(e.target.value)}
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Pole Checklist */}
              <div className="max-h-52 space-y-1.5 overflow-y-auto surya-scrollbar rounded-xl border border-zinc-100 bg-zinc-50/70 p-2.5">
                {projectSurveys.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">
                    No surveyed poles in this project yet.
                  </p>
                ) : (
                  projectSurveys.map((s) => {
                    const checked = selectedIds.includes(s.id);
                    return (
                      <label
                        key={s.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer transition-colors ${
                          checked
                            ? "border-emerald-500 bg-emerald-50/70"
                            : "border-zinc-200/80 bg-white hover:bg-zinc-50"
                        }`}
                      >
                        <div>
                          <p className="font-mono font-bold text-zinc-900">{s.poleId}</p>
                          <p className="text-[11px] text-zinc-500">
                            {s.villageName} · {s.latitude.toFixed(4)}, {s.longitude.toFixed(4)}
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              checked ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                            )
                          }
                          className="h-4 w-4 accent-emerald-700"
                        />
                      </label>
                    );
                  })
                )}
              </div>

              {canWrite && (
                <button
                  type="submit"
                  disabled={saving || selectedIds.length === 0}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[#16232e] px-5 font-sans text-xs font-bold text-white shadow-md shadow-zinc-950/15 hover:bg-[#1f303e] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-4 w-4 text-emerald-400" />
                  Create Cluster ({selectedIds.length} selected)
                </button>
              )}
            </form>
          </div>

          {/* Created Clusters List */}
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm space-y-4">
            <h2 className="font-display text-base font-bold text-zinc-950">
              Created Clusters ({clusters.length})
            </h2>

            <div className="max-h-[34rem] space-y-3 overflow-y-auto surya-scrollbar pr-1">
              {clusters.length === 0 ? (
                <p className="py-10 text-center text-xs text-zinc-500">
                  No clusters created yet.
                </p>
              ) : (
                clusters.map((c) => {
                  const proj = projects.find((p) => p.id === c.projectId);
                  return (
                    <div
                      key={c.id}
                      className="space-y-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          <span
                            className="mt-1 h-3.5 w-3.5 shrink-0 rounded-full border-2 border-white shadow"
                            style={{ backgroundColor: c.heatmapColor }}
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-sans text-sm font-bold text-zinc-950">{c.name}</p>
                              {c.code && (
                                <span className="font-mono text-[11px] font-semibold text-zinc-500">
                                  ({c.code})
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-zinc-500">
                              {proj?.code ?? "—"} · {c.surveyIds.length} poles
                            </p>
                          </div>
                        </div>
                        <Badge variant={c.status === "finalized" ? "green" : "amber"} dot>
                          {c.status === "finalized" ? "Finalized" : "Draft"}
                        </Badge>
                      </div>

                      {(c.warehouseName || c.dropLocationName) && (
                        <div className="flex flex-wrap gap-2 text-[11px] text-zinc-600">
                          {c.warehouseName && (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-0.5">
                              <Warehouse className="h-3 w-3 text-zinc-400" />
                              {c.warehouseName}
                            </span>
                          )}
                          {c.dropLocationName && (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-0.5">
                              <MapPin className="h-3 w-3 text-emerald-700" />
                              {c.dropLocationName}
                              {c.dropLatitude != null && c.dropLongitude != null
                                ? ` (${c.dropLatitude.toFixed(4)}, ${c.dropLongitude.toFixed(4)})`
                                : ""}
                            </span>
                          )}
                        </div>
                      )}

                      {canWrite && (
                        <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={<Pencil className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setEditing(c);
                              setEditName(c.name);
                              setEditCode(c.code ?? "");
                              setEditColor(c.heatmapColor);
                              setEditWarehouse(c.warehouseName ?? "");
                              setEditDropName(c.dropLocationName ?? "");
                              setEditDropLat(c.dropLatitude != null ? String(c.dropLatitude) : "");
                              setEditDropLng(c.dropLongitude != null ? String(c.dropLongitude) : "");
                              setEditIds(c.surveyIds);
                            }}
                          >
                            Edit
                          </Button>
                          {c.status === "draft" && (
                            <Button
                              variant="primary"
                              size="sm"
                              leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                              onClick={() => void handleFinalize(c.id)}
                            >
                              Finalize
                            </Button>
                          )}
                          {isAdmin && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDeleteTarget(c)}
                              className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Cluster Modal */}
      <Modal
        isOpen={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Edit Cluster: ${editing.name}` : "Edit Cluster"}
        size="md"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Input
                label="Cluster Name"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <Input
              label="Code"
              value={editCode}
              onChange={(e) => setEditCode(e.target.value.toUpperCase())}
            />
          </div>

          <div
            role="radiogroup"
            aria-label="Heatmap color"
            className="flex flex-wrap items-center gap-2.5"
          >
            {CLUSTER_HEATMAP_COLORS.map((c) => {
              const isSelected = editColor === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={c.label}
                  title={c.label}
                  onClick={() => setEditColor(c.value)}
                  style={{ backgroundColor: c.value }}
                  className={`relative flex h-7 w-7 items-center justify-center rounded-full border border-white/80 shadow-xs transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 ${
                    isSelected
                      ? "scale-110 ring-2 ring-zinc-900 ring-offset-2"
                      : "hover:scale-105 hover:shadow-sm"
                  }`}
                >
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)] stroke-[3]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Warehouse"
              value={editWarehouse}
              onChange={(e) => setEditWarehouse(e.target.value)}
            />
            <Input
              label="Drop Location Name"
              value={editDropName}
              onChange={(e) => setEditDropName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Drop Lat"
              value={editDropLat}
              onChange={(e) => setEditDropLat(e.target.value)}
            />
            <Input
              label="Drop Lng"
              value={editDropLng}
              onChange={(e) => setEditDropLng(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" isLoading={saving}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Delete Cluster"
        description={
          deleteTarget ? `Delete cluster "${deleteTarget.name}" from local demo data?` : ""
        }
        confirmLabel="Delete Cluster"
        variant="danger"
        isLoading={saving}
      />
    </motion.div>
  );
}
