/**
 * Normalize an Indian phone number string to 10 digits (e.g. "+91 98765-43210" -> "9876543210").
 */
export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

/**
 * Format 10-digit Indian phone for UI display (+91 98765 43210).
 */
export function formatIndianPhone(phone?: string): string {
  if (!phone) return "—";
  const clean = normalizeIndianPhone(phone);
  if (clean.length === 10) {
    return `+91 ${clean.slice(0, 5)} ${clean.slice(5)}`;
  }
  return phone;
}

/**
 * Detect whether a single login identifier looks like an email or an Indian phone number.
 */
export function detectIdentifierType(value: string): "email" | "phone" | "unknown" {
  const trimmed = value.trim();
  if (!trimmed) return "unknown";
  if (trimmed.includes("@") || /[a-zA-Z]/.test(trimmed)) {
    return "email";
  }
  const digits = trimmed.replace(/[\s\-+()]/g, "");
  if (/^\d+$/.test(digits)) {
    return "phone";
  }
  return "unknown";
}

/**
 * Format INR currency cleanly using Indian numbering system.
 */
export function formatINR(amount?: number | null): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Format bytes to readable MB / KB string.
 */
export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Format seconds into MM:SS timer string.
 */
export function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(Math.max(0, totalSeconds) / 60);
  const secs = Math.floor(Math.max(0, totalSeconds) % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/**
 * Compute calendar day key in Asia/Kolkata (YYYY-MM-DD).
 */
function getIstDayKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Format ISO timestamp to a date section label in Asia/Kolkata: Today, Yesterday, or "12 Dec 2026".
 */
export function getDateSectionLabel(
  isoString: string,
  referenceNowMs?: number
): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Earlier";
  const now = referenceNowMs ? new Date(referenceNowMs) : new Date();

  const todayKey = getIstDayKey(now);
  const targetKey = getIstDayKey(date);
  if (todayKey === targetKey) return "Today";

  const yest = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  if (getIstDayKey(yest) === targetKey) return "Yesterday";

  return date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Format ISO date/datetime explicitly in Asia/Kolkata timezone.
 */
export function formatDateTime(isoString?: string): string {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatShortDate(isoString?: string): string {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Format elapsed age from an ISO timestamp vs a client clock reference (no SSR Date.now).
 */
export function formatElapsedAge(
  isoString: string | undefined,
  nowMs: number
): string {
  if (!isoString) return "—";
  const targetMs = new Date(isoString).getTime();
  if (Number.isNaN(targetMs)) return "—";
  const diffMins = Math.max(0, Math.floor((nowMs - targetMs) / 60000));
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const hrs = Math.floor(diffMins / 60);
  const remMins = diffMins % 60;
  if (hrs < 24) return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return remHrs > 0 ? `${days}d ${remHrs}h` : `${days}d`;
}

/**
 * Compute hours elapsed from ISO timestamp using client clock ms.
 */
export function getElapsedHours(
  isoString: string | undefined,
  nowMs: number
): number {
  if (!isoString) return 0;
  const targetMs = new Date(isoString).getTime();
  if (Number.isNaN(targetMs)) return 0;
  return Math.max(0, (nowMs - targetMs) / (1000 * 60 * 60));
}

/**
 * Uppercase & compact a vehicle registration plate (keeps alphanumeric only).
 */
export function normalizeVehiclePlate(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * Parse newline or comma-separated serial numbers into trimmed non-empty entries.
 */
export function parseSerialNumbers(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Haversine distance between two WGS84 points in meters.
 */
export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Browser-only RFC-4180 CSV download helper.
 */
export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | undefined | null>>
): void {
  if (typeof window === "undefined") return;
  const escape = (val: string | number | boolean | undefined | null) => {
    const raw = val === undefined || val === null ? "" : String(val);
    // Neutralize CSV formula injection (Excel/Sheets interpret leading = + - @ \t \r as formulas)
    const str = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.map(escape).join(","),
    ...rows.map((row) => row.map(escape).join(",")),
  ];
  const blob = new Blob([csvLines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
