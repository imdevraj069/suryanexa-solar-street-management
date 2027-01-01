"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { EASE_OUT, MOTION_DURATION } from "@/lib/constants";
import { SuryaLogo } from "@/components/ui/SuryaLogo";
import { cn } from "@/lib/cn";
import {
  isVendorRouteActive,
  VENDOR_PRIMARY_NAV,
  VENDOR_SECONDARY_NAV,
} from "./VendorPillSidebar";
import { useVendor } from "../context/VendorContext";

export function VendorMobileDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname() || "";
  const { vendor } = useVendor();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{
              opacity: 0,
              transition: { duration: MOTION_DURATION.drawerOut, ease: EASE_OUT },
            }}
            transition={{ duration: MOTION_DURATION.drawerIn, ease: EASE_OUT }}
            onClick={onClose}
            className="absolute inset-0 bg-zinc-950/50 backdrop-blur-sm"
          />
          <motion.aside
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{
              x: "-100%",
              transition: { duration: MOTION_DURATION.drawerOut, ease: EASE_OUT },
            }}
            transition={{ duration: MOTION_DURATION.drawerIn, ease: EASE_OUT }}
            className="relative flex h-full w-72 max-w-[85vw] flex-col bg-[#16232e] p-4 text-zinc-100 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between px-1">
              <SuryaLogo subtitle="VENDOR PORTAL" darkText={false} />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close navigation menu"
                className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-300 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {vendor && (
              <div className="mb-4 rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5">
                <p className="truncate font-sans text-xs font-bold text-white">
                  {vendor.company}
                </p>
                <p className="truncate font-sans text-[11px] text-zinc-400">
                  {vendor.vendorCode} · {vendor.contact}
                </p>
              </div>
            )}

            <nav className="space-y-1">
              {VENDOR_PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                const active = isVendorRouteActive(pathname, item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    className={cn(
                      "flex min-h-[44px] items-center gap-3 rounded-full px-3.5 py-2.5 font-sans text-sm font-semibold transition-colors",
                      active
                        ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/25"
                        : "text-zinc-300 hover:bg-white/10 hover:text-white"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              <div className="my-2 h-px bg-white/10" aria-hidden="true" />

              {VENDOR_SECONDARY_NAV.map((item) => {
                const Icon = item.icon;
                const active = isVendorRouteActive(pathname, item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    className={cn(
                      "flex min-h-[44px] items-center gap-3 rounded-full px-3.5 py-2.5 font-sans text-sm font-semibold transition-colors",
                      active
                        ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/25"
                        : "text-zinc-300 hover:bg-white/10 hover:text-white"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
