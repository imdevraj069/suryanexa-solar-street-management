import { SESSION_COOKIE_NAMES } from "@/lib/constants";
import type { StaffRole } from "@/types";

export const STORAGE_KEYS = {
  // Trader keys (versioned v1, unchanged for backward compatibility)
  USERS: "suryanexa_trader_users_v1",
  SESSION: "suryanexa_trader_session_v1",
  PRODUCTS: "suryanexa_trader_products_v1",
  CONSIGNMENTS: "suryanexa_trader_consignments_v1",
  ACTIVE_DRAFT: "suryanexa_trader_active_draft_v1",
  COUNTERS: "suryanexa_trader_counters_v1",

  // Management console keys (strictly namespaced suryanexa_mgmt_*_v1)
  STAFF_USERS: "suryanexa_mgmt_staff_users_v1",
  MGMT_SESSION: "suryanexa_mgmt_session_v1",
  MGMT_SEED_VERSION: "suryanexa_mgmt_seed_version_v1",
  PROJECTS: "suryanexa_mgmt_projects_v1",
  SITES: "suryanexa_mgmt_sites_v1",
  VENDORS: "suryanexa_mgmt_vendors_v1",
  INSTALLERS: "suryanexa_mgmt_installers_v1",
  WAREHOUSES: "suryanexa_mgmt_warehouses_v1",
  RATES: "suryanexa_mgmt_rates_v1",
  TRIPS: "suryanexa_mgmt_trips_v1",
  ALERTS: "suryanexa_mgmt_alerts_v1",
  VERIFICATION_REVIEWS: "suryanexa_mgmt_reviews_v1",
  RECEIPTS: "suryanexa_mgmt_receipts_v1",
  DISCREPANCIES: "suryanexa_mgmt_discrepancies_v1",
  STAGE_REPORTS: "suryanexa_mgmt_stage_reports_v1",
  QC_RESULTS: "suryanexa_mgmt_qc_results_v1",
  WARRANTIES: "suryanexa_mgmt_warranties_v1",
  PAYMENTS: "suryanexa_mgmt_payments_v1",
  AUDIT_LOG: "suryanexa_mgmt_audit_log_v1",
  NOTIFICATIONS: "suryanexa_mgmt_notifications_v1",
  SLA_CONFIG: "suryanexa_mgmt_sla_config_v1",
  ROUTE_TAT_OVERRIDES: "suryanexa_mgmt_route_overrides_v1",
  USER_PREFS: "suryanexa_mgmt_user_prefs_v1",
  SECURITY_POLICY: "suryanexa_mgmt_security_policy_v1",
  LAST_RESET_AT: "suryanexa_mgmt_last_reset_at_v1",

  // Vendor portal keys (strictly namespaced suryanexa_vendor_*_v1)
  VENDOR_ACCOUNTS: "suryanexa_vendor_accounts_v1",
  VENDOR_SESSION: "suryanexa_vendor_session_v1",
  VENDOR_SEED_VERSION: "suryanexa_vendor_seed_version_v1",
  PURCHASE_ORDERS: "suryanexa_vendor_purchase_orders_v1",
  PO_CHANGE_REQUESTS: "suryanexa_vendor_po_change_requests_v1",
  AGREEMENT_TEMPLATES: "suryanexa_vendor_agreement_templates_v1",
  SIGNED_AGREEMENTS: "suryanexa_vendor_signed_agreements_v1",
  PROCUREMENT_UPDATES: "suryanexa_vendor_procurement_updates_v1",
  DISPATCH_LINKS: "suryanexa_vendor_dispatch_links_v1",
  WARRANTY_HANDOVERS: "suryanexa_vendor_warranty_handovers_v1",
  VENDOR_NOTIFICATIONS: "suryanexa_vendor_notifications_v1",
  VENDOR_COUNTERS: "suryanexa_vendor_counters_v1",
  // Field operations keys (agents, drivers, surveys)
  FIELD_AGENTS: "suryanexa_mgmt_field_agents_v1",
  TRUCK_DRIVERS: "suryanexa_mgmt_truck_drivers_v1",
  DRIVER_CHECKPOINTS: "suryanexa_mgmt_driver_checkpoints_v1",
  SITE_SURVEYS: "suryanexa_mgmt_site_surveys_v1",
  PARTNER_ORGS: "suryanexa_mgmt_partner_orgs_v1",
  PARTNER_ORG_MEMBERS: "suryanexa_mgmt_partner_org_members_v1",
  PARTNER_PROJECT_LINKS: "suryanexa_mgmt_partner_project_links_v1",
  SUPPLY_PACKAGE_LINKS: "suryanexa_mgmt_supply_package_links_v1",
  LOCATION_CLUSTERS: "suryanexa_mgmt_location_clusters_v1",
} as const;

export const MANAGEMENT_STORAGE_KEYS: readonly string[] = [
  STORAGE_KEYS.STAFF_USERS,
  STORAGE_KEYS.MGMT_SESSION,
  STORAGE_KEYS.MGMT_SEED_VERSION,
  STORAGE_KEYS.PROJECTS,
  STORAGE_KEYS.SITES,
  STORAGE_KEYS.VENDORS,
  STORAGE_KEYS.INSTALLERS,
  STORAGE_KEYS.WAREHOUSES,
  STORAGE_KEYS.RATES,
  STORAGE_KEYS.TRIPS,
  STORAGE_KEYS.ALERTS,
  STORAGE_KEYS.VERIFICATION_REVIEWS,
  STORAGE_KEYS.RECEIPTS,
  STORAGE_KEYS.DISCREPANCIES,
  STORAGE_KEYS.STAGE_REPORTS,
  STORAGE_KEYS.QC_RESULTS,
  STORAGE_KEYS.WARRANTIES,
  STORAGE_KEYS.PAYMENTS,
  STORAGE_KEYS.AUDIT_LOG,
  STORAGE_KEYS.NOTIFICATIONS,
  STORAGE_KEYS.SLA_CONFIG,
  STORAGE_KEYS.ROUTE_TAT_OVERRIDES,
  STORAGE_KEYS.USER_PREFS,
  STORAGE_KEYS.SECURITY_POLICY,
  STORAGE_KEYS.VENDOR_ACCOUNTS,
  STORAGE_KEYS.VENDOR_SESSION,
  STORAGE_KEYS.VENDOR_SEED_VERSION,
  STORAGE_KEYS.PURCHASE_ORDERS,
  STORAGE_KEYS.PO_CHANGE_REQUESTS,
  STORAGE_KEYS.AGREEMENT_TEMPLATES,
  STORAGE_KEYS.SIGNED_AGREEMENTS,
  STORAGE_KEYS.PROCUREMENT_UPDATES,
  STORAGE_KEYS.DISPATCH_LINKS,
  STORAGE_KEYS.WARRANTY_HANDOVERS,
  STORAGE_KEYS.VENDOR_NOTIFICATIONS,
  STORAGE_KEYS.VENDOR_COUNTERS,
  STORAGE_KEYS.FIELD_AGENTS,
  STORAGE_KEYS.TRUCK_DRIVERS,
  STORAGE_KEYS.DRIVER_CHECKPOINTS,
  STORAGE_KEYS.SITE_SURVEYS,
  STORAGE_KEYS.PARTNER_ORGS,
  STORAGE_KEYS.PARTNER_ORG_MEMBERS,
  STORAGE_KEYS.PARTNER_PROJECT_LINKS,
  STORAGE_KEYS.SUPPLY_PACKAGE_LINKS,
  STORAGE_KEYS.LOCATION_CLUSTERS,
];

export function isBrowser(): boolean {
  return typeof window !== "undefined";
}

/**
 * Simulate realistic REST API latency (300–700ms).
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

function cookieSecurityFlag(): string {
  if (typeof window === "undefined") return "";
  return window.location.protocol === "https:" ? "; Secure" : "";
}

export function setTraderSessionCookie(userId: string): void {
  if (typeof document === "undefined") return;
  const maxAge = 60 * 60 * 24 * 7; // 7 days
  document.cookie = `${SESSION_COOKIE_NAMES.TRADER}=${encodeURIComponent(
    userId
  )}; Path=/; Max-Age=${maxAge}; SameSite=Lax${cookieSecurityFlag()}`;
}

export function clearTraderSessionCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${SESSION_COOKIE_NAMES.TRADER}=; Path=/; Max-Age=0; SameSite=Lax${cookieSecurityFlag()}`;
}

export function setMgmtSessionCookie(userId: string, role: StaffRole): void {
  if (typeof document === "undefined") return;
  const maxAge = 60 * 60 * 24 * 7; // 7 days
  const value = `mgmt:${role}:${userId}`;
  document.cookie = `${SESSION_COOKIE_NAMES.MANAGEMENT}=${encodeURIComponent(
    value
  )}; Path=/; Max-Age=${maxAge}; SameSite=Lax${cookieSecurityFlag()}`;
}

export function clearMgmtSessionCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${SESSION_COOKIE_NAMES.MANAGEMENT}=; Path=/; Max-Age=0; SameSite=Lax${cookieSecurityFlag()}`;
}

export function setVendorSessionCookie(vendorId: string): void {
  if (typeof document === "undefined") return;
  const maxAge = 60 * 60 * 24 * 7;
  const value = `vendor:${vendorId}`;
  document.cookie = `${SESSION_COOKIE_NAMES.VENDOR}=${encodeURIComponent(
    value
  )}; Path=/; Max-Age=${maxAge}; SameSite=Lax${cookieSecurityFlag()}`;
}

export function clearVendorSessionCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${SESSION_COOKIE_NAMES.VENDOR}=; Path=/; Max-Age=0; SameSite=Lax${cookieSecurityFlag()}`;
}

// Legacy aliases preserved for backward compatibility
export const setSessionCookie = setTraderSessionCookie;
export const clearSessionCookie = clearTraderSessionCookie;

export function emitAppSyncEvent(
  eventName = "suryanexa:data-updated",
  detail?: Record<string, unknown>
): void {
  if (!isBrowser()) return;
  window.dispatchEvent(new CustomEvent(eventName, { detail }));
}
