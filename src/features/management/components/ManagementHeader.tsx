"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Menu,
  Search,
  Truck,
  X,
} from "lucide-react";
import type { AppNotification, Consignment, StaffUser } from "@/types";
import { EASE_OUT, MOTION_DURATION } from "@/lib/constants";
import { formatDateTime } from "@/lib/formatters";
import { STAFF_ROLE_META } from "@/lib/permissions";
import { useNow } from "@/hooks/useNow";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { consignmentAdminService } from "@/services/management/consignmentAdminService";
import { notificationService } from "@/services/management/notificationService";
import { settingsService } from "@/services/management/settingsService";
import { SuryaLogo } from "@/components/ui/SuryaLogo";
import { Badge } from "@/components/ui/Badge";
import { ConsignmentStatusBadge } from "@/components/ui/ConsignmentStatusBadge";
import { cn } from "@/lib/cn";

interface ManagementHeaderProps {
  staff: StaffUser;
  openDiscrepanciesCount?: number;
  onOpenMobileDrawer: () => void;
}

export function ManagementHeader({
  staff,
  openDiscrepanciesCount = 0,
  onOpenMobileDrawer,
}: ManagementHeaderProps) {
  const router = useRouter();
  const pathname = usePathname() || "";
  const isDiscrepanciesActive =
    pathname === "/management/discrepancies" ||
    pathname.startsWith("/management/discrepancies/");
  const nowMs = useNow(15000);
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedQuery = useDebouncedValue(searchQuery, 300);
  const [searchResults, setSearchResults] = useState<Consignment[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const [items, prefs] = await Promise.all([
        notificationService.list(),
        settingsService.getPrefs().catch(() => null),
      ]);
      const minSev = prefs?.notifications.minSeverity ?? "LOW";
      const sevRank = (s: AppNotification["severity"]) =>
        s === "error" ? 3 : s === "warning" ? 2 : 1;
      const minRank =
        minSev === "CRITICAL"
          ? 4
          : minSev === "HIGH"
          ? 3
          : minSev === "MEDIUM"
          ? 2
          : 1;
      setNotifications(items.filter((n) => sevRank(n.severity) >= minRank));
    } catch {
      // ignore initial auth transition
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadNotifications();
    }, 0);

    const onSync = () => void loadNotifications();
    window.addEventListener("suryanexa:notifications-updated", onSync);
    window.addEventListener("suryanexa:prefs-updated", onSync);
    window.addEventListener("storage", onSync);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("suryanexa:notifications-updated", onSync);
      window.removeEventListener("suryanexa:prefs-updated", onSync);
      window.removeEventListener("storage", onSync);
    };
  }, [loadNotifications]);

  useEffect(() => {
    let active = true;
    async function runSearch() {
      if (!debouncedQuery.trim()) {
        setSearchResults([]);
        return;
      }
      const res = await consignmentAdminService.globalSearch(debouncedQuery);
      if (active) setSearchResults(res);
    }
    void runSearch();
    return () => {
      active = false;
    };
  }, [debouncedQuery]);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    const initTimer = window.requestAnimationFrame(onScroll);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(initTimer);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const roleMeta = STAFF_ROLE_META[staff.role];
  const liveTimeLabel = nowMs
    ? new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Kolkata",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(nowMs)
    : "--:--";

  const handleMarkRead = async (id: string) => {
    await notificationService.markRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const handleMarkAllRead = async () => {
    await notificationService.markAllRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <header
      className={cn(
        "sticky top-0 z-30 transition-colors duration-200",
        scrolled
          ? "border-b border-zinc-200/70 bg-white/80 backdrop-blur-md shadow-2xs"
          : "border-b border-transparent bg-[#ECEFF0]"
      )}
    >
      <div className="flex h-16 w-full items-center justify-between gap-2.5 px-2.5 sm:px-5 md:grid md:grid-cols-[1fr_minmax(0,26rem)_1fr] md:items-center md:gap-4 lg:grid-cols-[1fr_minmax(0,30rem)_1fr] lg:pl-8 lg:pr-6">
        {/* Left: Mobile Hamburger + Logo */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 min-w-0 md:justify-self-start">
          <button
            type="button"
            onClick={onOpenMobileDrawer}
            aria-label="Open navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200/75 bg-white text-zinc-800 shadow-2xs hover:bg-zinc-50 lg:hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <Menu className="h-4 w-4" />
          </button>

          <Link
            href="/management/dashboard"
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-xl"
          >
            <SuryaLogo subtitle="SANGAM CONSOLE" />
          </Link>
        </div>

        {/* Center: Global Search (ID, PO, Vehicle, Site) */}
        <div ref={searchRef} className="relative hidden md:block w-full md:justify-self-center">
          <div className="flex h-10 items-center rounded-full border border-zinc-200/75 bg-white px-4 shadow-2xs transition-all hover:border-zinc-300 focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/20">
            <Search className="mr-2.5 h-4 w-4 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search ID, PO, vehicle plate, or site..."
              aria-label="Global consignment and site search"
              className="w-full bg-transparent font-sans text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSearchResults([]);
                }}
                aria-label="Clear global search"
                className="ml-1.5 rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <AnimatePresence>
            {searchOpen && debouncedQuery.trim() && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: 6,
                  scale: 0.96,
                  transition: {
                    duration: MOTION_DURATION.dropdownOut,
                    ease: EASE_OUT,
                  },
                }}
                transition={{
                  duration: MOTION_DURATION.dropdownIn,
                  ease: EASE_OUT,
                }}
                className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-[#e5e1d4] bg-[#FAF8F3] p-1.5 shadow-xl"
              >
                {searchResults.length === 0 ? (
                  <p className="px-3 py-3 text-center font-sans text-xs text-zinc-500">
                    No matching consignments or sites for &ldquo;{debouncedQuery}&rdquo;
                  </p>
                ) : (
                  <div className="max-h-72 overflow-y-auto space-y-1">
                    {searchResults.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchQuery("");
                          router.push(`/management/consignments/${c.id}`);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-left hover:bg-emerald-50/70 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-extrabold text-zinc-950">
                              {c.id}
                            </span>
                            {c.poNumber && (
                              <span className="font-mono text-[10px] text-zinc-500">
                                {c.poNumber}
                              </span>
                            )}
                          </div>
                          <p className="truncate font-sans text-[11px] text-zinc-600">
                            {c.traderBusinessName} ·{" "}
                            {c.vehicle?.registrationNumber || "No vehicle"} ·{" "}
                            {c.siteName || c.district || "Prayagraj"}
                          </p>
                        </div>
                        <ConsignmentStatusBadge status={c.status} short />
                      </button>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right: Live Clock Pill + Notification Bell + Role & Name Chip */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 md:justify-self-end">
          {/* Live IST Time Pill */}
          <div
            aria-label={`Live console time ${liveTimeLabel}`}
            className="inline-flex h-9 sm:h-10 items-center gap-1.5 sm:gap-2 rounded-full border border-zinc-200/75 bg-white py-1 pl-1.5 pr-2.5 sm:pl-2 sm:pr-3.5 shadow-2xs whitespace-nowrap"
          >
            <span className="flex h-5 w-5 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-full bg-[#DCF6E8]">
              <span className="h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full bg-[#0E6A41]" />
            </span>
            <span className="font-sans text-[11px] sm:text-[13px] font-semibold text-zinc-950 tabular-nums">
              {liveTimeLabel}
            </span>
            <span className="hidden min-[400px]:inline font-sans text-[11px] sm:text-[13px] font-normal text-zinc-500">
              Live
            </span>
          </div>

          {/* Discrepancies Icon Button */}
          <Link
            href="/management/discrepancies"
            aria-label={`Discrepancies (${openDiscrepanciesCount} open)`}
            aria-current={isDiscrepanciesActive ? "page" : undefined}
            className={cn(
              "relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border bg-white text-zinc-700 shadow-2xs transition-colors hover:text-zinc-950 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600",
              isDiscrepanciesActive
                ? "border-emerald-500 text-zinc-950"
                : "border-zinc-200/75"
            )}
          >
            <AlertOctagon className="h-[17px] w-[17px] sm:h-[18px] sm:w-[18px]" />
            {openDiscrepanciesCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#F43F5E] px-1 font-sans text-[10px] font-bold text-white ring-2 ring-[#ECEFF0]">
                {openDiscrepanciesCount > 9 ? "9+" : openDiscrepanciesCount}
              </span>
            )}
          </Link>

          {/* Notification Bell */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label={`Notifications (${unreadCount} unread)`}
              aria-expanded={notifOpen}
              className={cn(
                "relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border bg-white text-zinc-700 shadow-2xs transition-colors hover:text-zinc-950 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600",
                notifOpen ? "border-emerald-500 text-zinc-950" : "border-zinc-200/75"
              )}
            >
              <Bell className="h-[17px] w-[17px] sm:h-[18px] sm:w-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#F43F5E] px-1 font-sans text-[10px] font-bold text-white ring-2 ring-[#ECEFF0]">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {notifOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{
                    opacity: 0,
                    y: 8,
                    scale: 0.95,
                    transition: {
                      duration: MOTION_DURATION.dropdownOut,
                      ease: EASE_OUT,
                    },
                  }}
                  transition={{
                    duration: MOTION_DURATION.dropdownIn,
                    ease: EASE_OUT,
                  }}
                  style={{ transformOrigin: "top right" }}
                  className="absolute right-0 top-full z-50 mt-2 w-[21rem] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-[#e5e1d4] bg-[#FAF8F3] shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-[#e5e1d4] bg-white px-4 py-2.5">
                    <span className="font-display text-xs font-bold text-zinc-950">
                      Console Notifications
                    </span>
                    <div className="flex items-center gap-2">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-sans text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                        >
                          <CheckCheck className="h-3 w-3" /> Mark all read
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-72 overflow-y-auto p-1.5 space-y-1">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-6 text-center">
                        <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-600" />
                        <p className="mt-1.5 font-sans text-xs font-semibold text-zinc-700">
                          All clear — no alerts right now
                        </p>
                      </div>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={async () => {
                            if (!n.read) await handleMarkRead(n.id);
                            setNotifOpen(false);
                            if (n.linkHref) router.push(n.linkHref);
                          }}
                          className={cn(
                            "flex w-full items-start gap-2.5 rounded-xl p-2.5 text-left transition-colors cursor-pointer",
                            n.read
                              ? "bg-white/60 hover:bg-white"
                              : "bg-white border border-emerald-200/70 hover:bg-emerald-50/40"
                          )}
                        >
                          <span
                            className={cn(
                              "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg",
                              n.severity === "error"
                                ? "bg-[#FCE8E6] text-[#C5221F]"
                                : n.severity === "warning"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-100 text-emerald-800"
                            )}
                          >
                            {n.severity === "error" || n.severity === "warning" ? (
                              <AlertTriangle className="h-3.5 w-3.5" />
                            ) : (
                              <Truck className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-sans text-xs font-bold text-zinc-950 truncate">
                              {n.title}
                            </p>
                            <p className="mt-0.5 line-clamp-2 font-sans text-[11px] text-zinc-600">
                              {n.message}
                            </p>
                            <p className="mt-1 font-mono text-[10px] text-zinc-400">
                              {formatDateTime(n.createdAt)}
                            </p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>

                  <div className="border-t border-[#e5e1d4] bg-white px-4 py-2 text-center">
                    <Link
                      href="/management/notifications"
                      onClick={() => setNotifOpen(false)}
                      className="font-sans text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      View all notifications
                    </Link>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Role + Name Chip -> Settings */}
          <Link
            href="/management/settings"
            aria-label="Open user settings"
            className={cn(
              "hidden lg:flex h-10 items-center gap-2 rounded-full border bg-white py-1.5 pl-2 pr-3.5 shadow-2xs transition-colors hover:border-emerald-400 hover:bg-emerald-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer",
              pathname.startsWith("/management/settings")
                ? "border-emerald-500"
                : "border-zinc-200/75"
            )}
          >
            <Badge
              variant={roleMeta.badgeVariant}
              className="px-2 py-0.5 text-[10px]"
            >
              {roleMeta.shortLabel}
            </Badge>
            <span className="max-w-[130px] truncate font-sans text-xs font-semibold text-zinc-900">
              {staff.name}
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
