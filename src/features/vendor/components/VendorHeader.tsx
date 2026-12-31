"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, CheckCheck, CheckCircle2, Menu } from "lucide-react";
import { EASE_OUT, MOTION_DURATION } from "@/lib/constants";
import { formatDateTime } from "@/lib/formatters";
import { SuryaLogo } from "@/components/ui/SuryaLogo";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { useVendor } from "../context/VendorContext";

export function VendorHeader({
  onOpenMobileMenu,
}: {
  onOpenMobileMenu: () => void;
}) {
  const {
    vendor,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllRead,
  } = useVendor();
  const [bellOpen, setBellOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    const raf = window.requestAnimationFrame(onScroll);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    if (!bellOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBellOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [bellOpen]);

  return (
    <header
      className={cn(
        "sticky top-0 z-30 transition-colors duration-200",
        scrolled
          ? "border-b border-zinc-200/70 bg-white/80 backdrop-blur-md shadow-2xs"
          : "border-b border-transparent bg-[#ECEFF0]"
      )}
    >
      <div className="flex h-16 w-full items-center justify-between gap-2.5 px-3 sm:px-5 lg:pl-8 lg:pr-6">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200/75 bg-white text-zinc-800 shadow-2xs hover:bg-zinc-50 lg:hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <Menu className="h-4 w-4" />
          </button>

          <Link
            href="/vendor/dashboard"
            className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <SuryaLogo subtitle="VENDOR PORTAL" />
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <div ref={bellRef} className="relative">
            <button
              type="button"
              onClick={() => setBellOpen((o) => !o)}
              aria-label={`Notifications (${unreadCount} unread)`}
              aria-expanded={bellOpen}
              className={cn(
                "relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border bg-white text-zinc-700 shadow-2xs transition-colors hover:text-zinc-950 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600",
                bellOpen ? "border-emerald-500 text-zinc-950" : "border-zinc-200/75"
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
              {bellOpen && (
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
                      Alerts &amp; Updates
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllRead()}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-sans text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                      >
                        <CheckCheck className="h-3 w-3" />
                        Clear
                      </button>
                    )}
                  </div>

                  <div className="max-h-72 overflow-y-auto p-1.5 space-y-1 surya-scrollbar">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-6 text-center">
                        <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-600" />
                        <p className="mt-1.5 font-sans text-xs font-semibold text-zinc-700">
                          All clear — you are caught up
                        </p>
                      </div>
                    ) : (
                      notifications.slice(0, 6).map((n) => (
                        <Link
                          key={n.id}
                          href={n.linkHref || "/vendor/notifications"}
                          onClick={() => {
                            if (!n.read) void markNotificationRead(n.id);
                            setBellOpen(false);
                          }}
                          className={cn(
                            "block rounded-xl p-2.5 transition-colors",
                            n.read
                              ? "bg-white/60 hover:bg-white"
                              : "border border-emerald-200/70 bg-white hover:bg-emerald-50/40"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-sans text-xs font-bold text-zinc-950">
                              {n.title}
                            </p>
                            {!n.read && (
                              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#F43F5E]" />
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-2 font-sans text-[11px] text-zinc-600">
                            {n.message}
                          </p>
                          <p className="mt-1 font-mono text-[10px] text-zinc-400">
                            {formatDateTime(n.createdAt)}
                          </p>
                        </Link>
                      ))
                    )}
                  </div>

                  <div className="border-t border-[#e5e1d4] bg-white px-4 py-2 text-center">
                    <Link
                      href="/vendor/notifications"
                      onClick={() => setBellOpen(false)}
                      className="font-sans text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      View all notifications
                    </Link>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {vendor && (
            <Link
              href="/vendor/profile"
              className="hidden sm:flex h-10 items-center gap-2 rounded-full border border-zinc-200/75 bg-white py-1.5 pl-2 pr-3.5 shadow-2xs hover:bg-zinc-50 transition-colors"
            >
              <Badge variant="emerald" className="px-2 py-0.5 text-[10px]">
                {vendor.vendorCode}
              </Badge>
              <span className="max-w-[150px] truncate font-sans text-xs font-semibold text-zinc-900">
                {vendor.company}
              </span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
