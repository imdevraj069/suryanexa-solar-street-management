import { SESSION_COOKIE_NAME } from "@/lib/constants";

export const STORAGE_KEYS = {
  USERS: "suryanexa_trader_users_v1",
  SESSION: "suryanexa_trader_session_v1",
  PRODUCTS: "suryanexa_trader_products_v1",
  CONSIGNMENTS: "suryanexa_trader_consignments_v1",
  ACTIVE_DRAFT: "suryanexa_trader_active_draft_v1",
  COUNTERS: "suryanexa_trader_counters_v1",
} as const;

export function isBrowser(): boolean {
  return typeof window !== "undefined";
}

/**
 * Simulate realistic REST API latency (300–800ms).
 */
export function simulateLatency(minMs = 300, maxMs = 700): Promise<void> {
  const duration = Math.floor(minMs + Math.random() * (maxMs - minMs));
  return new Promise((resolve) => setTimeout(resolve, duration));
}

export function readJsonStorage<T>(key: string, fallback: T): T {
  if (!isBrowser()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJsonStorage<T>(key: string, value: T): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Failed writing localStorage key "${key}":`, error);
  }
}

export function removeStorageKey(key: string): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function setSessionCookie(userId: string): void {
  if (typeof document === "undefined") return;
  const maxAge = 60 * 60 * 24 * 7; // 7 days
  document.cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(
    userId
  )}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
}

export function clearSessionCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
}
