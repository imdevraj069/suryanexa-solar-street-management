function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Teardrop SVG location pin matching solar-light-project-main/locations-map-client.tsx.
 */
export function createPinIcon(
  L: typeof import("leaflet"),
  color: string,
  options?: { selected?: boolean; size?: "sm" | "md" | "lg" }
): import("leaflet").DivIcon {
  const selected = options?.selected ?? false;
  const size = options?.size ?? (selected ? "lg" : "md");
  const w = size === "lg" ? 32 : size === "sm" ? 22 : 26;
  const h = size === "lg" ? 42 : size === "sm" ? 29 : 34;
  const stroke = selected ? "#16232e" : "#ffffff";
  const strokeWidth = selected ? 2.4 : 2;
  const shadow = selected
    ? `filter:drop-shadow(0 3px 6px rgba(15,23,42,0.4)) drop-shadow(0 0 6px ${color}88);`
    : "filter:drop-shadow(0 2px 3px rgba(0,0,0,0.35));";

  return L.divIcon({
    className: "",
    html: `<svg width="${w}" height="${h}" viewBox="0 0 26 34" fill="none" xmlns="http://www.w3.org/2000/svg" style="${shadow}cursor:pointer;transition:transform 150ms ease;">
      <path d="M13 0C5.82 0 0 5.82 0 13C0 22.75 13 34 13 34C13 34 26 22.75 26 13C26 5.82 20.18 0 13 0Z" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
      <circle cx="13" cy="13" r="4.5" fill="#ffffff"/>
    </svg>`,
    iconSize: [w, h],
    iconAnchor: [w / 2, h],
    popupAnchor: [0, -Math.round(h * 0.85)],
  });
}

/**
 * Floating cluster label pill tag matching solar-light-project-main/locations-map-client.tsx.
 */
export function createClusterLabelIcon(
  L: typeof import("leaflet"),
  name: string,
  count: number,
  color: string
): import("leaflet").DivIcon {
  const safeName = escapeHtml(name);
  return L.divIcon({
    className: "",
    html: `<div style="transform:translate(-50%,-50%);white-space:nowrap;background:rgba(255,255,255,0.95);border:1.5px solid ${color};color:#0f172a;padding:3px 9px;border-radius:9999px;font-family:inherit;font-size:11px;font-weight:700;box-shadow:0 2px 8px rgba(15,23,42,0.18);display:inline-flex;align-items:center;gap:5px;pointer-events:none;">
      <span style="width:8px;height:8px;border-radius:9999px;background:${color};display:inline-block;flex-shrink:0;"></span>
      <span>${safeName} · ${count}</span>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

/**
 * Warehouse destination marker matching solar-light-project-main/public-track-map.tsx.
 */
export function createWarehouseIcon(
  L: typeof import("leaflet"),
  px = 32
): import("leaflet").DivIcon {
  const svgPx = Math.round(px * 0.58);
  return L.divIcon({
    className: "",
    html: `<div style="width:${px}px;height:${px}px;display:flex;align-items:center;justify-content:center;background:#16232e;color:#ffffff;border:2px solid #ffffff;border-radius:8px;box-shadow:0 3px 8px rgba(15,23,42,0.4);cursor:pointer;">
      <svg width="${svgPx}" height="${svgPx}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/>
        <path d="M6 18h12"/>
        <path d="M6 14h12"/>
      </svg>
    </div>`,
    iconSize: [px, px],
    iconAnchor: [px / 2, px / 2],
    popupAnchor: [0, -Math.round(px * 0.55)],
  });
}

/**
 * Drop point marker for cluster hubs.
 */
export function createDropPointIcon(
  L: typeof import("leaflet"),
  accentColor: string
): import("leaflet").DivIcon {
  return L.divIcon({
    className: "",
    html: `<div style="width:26px;height:26px;border-radius:8px;background:#16232e;color:#ffffff;border:2.5px solid ${accentColor};box-shadow:0 3px 10px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;cursor:pointer;">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/>
        <path d="M6 18h12"/>
        <path d="M6 14h12"/>
      </svg>
    </div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -14],
  });
}

/**
 * Pulsing live GPS marker matching solar-light-project-main/agent-detail-client.tsx.
 */
export function createPulsingAgentIcon(
  L: typeof import("leaflet")
): import("leaflet").DivIcon {
  return L.divIcon({
    className: "",
    html: `<div style="position:relative;width:20px;height:20px;display:flex;align-items:center;justify-content:center;">
      <span class="animate-ping" style="position:absolute;inset:-4px;border-radius:9999px;background:rgba(16,185,129,0.45);animation-duration:1.8s;"></span>
      <div style="position:relative;width:18px;height:18px;border-radius:9999px;background:#16232e;border:3px solid #10b981;box-shadow:0 2px 8px rgba(15,23,42,0.35);"></div>
    </div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    popupAnchor: [0, -12],
  });
}
