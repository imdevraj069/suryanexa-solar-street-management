"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { LogOut, X } from "lucide-react";
import type { StaffUser } from "@/types";
import { cn } from "@/lib/cn";
import { EASE_OUT, MOTION_DURATION } from "@/lib/constants";
import { STAFF_ROLE_META } from "@/lib/permissions";
import {
  getManagementNavGroups,
  isMgmtRouteActive,
} from "./ManagementPillSidebar";
import { Badge } from "@/components/ui/Badge";

interface ManagementMobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  staff: StaffUser;
  verificationCount: number;
  openDiscrepanciesCount: number;
  onLogout: () => void;
  loggingOut?: boolean;
}

export function ManagementMobileDrawer({
  isOpen,
  onClose,
  staff,
  verificationCount,
  openDiscrepanciesCount,
  onLogout,
  loggingOut = false,
}: ManagementMobileDrawerProps) {
  const pathname = usePathname() || "";
  const { primary, ecosystem, system } = getManagementNavGroups(staff.role, {
    verificationQueue: verificationCount,
    openDiscrepancies: openDiscrepanciesCount,
  });

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen, onClose]);

  const roleMeta = STAFF_ROLE_META[staff.role];

  const renderGroup = (items: typeof primary) => (
    <div className="space-y-1">
      {items.map((item) => {
        const active = isMgmtRouteActive(pathname, item.href);
        const Icon = item.icon;
        const badge = item.badgeCount ?? 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onClose}
            className={cn(
              "flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 font-sans text-sm font-semibold transition-colors",
              active
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-zinc-200 hover:bg-white/10 hover:text-white"
            )}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
            {badge > 0 && (
              <span className="rounded-full bg-[#F43F5E] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                {badge}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[999990] lg:hidden">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{
              opacity: 0,
              transition: { duration: MOTION_DURATION.drawerOut, ease: EASE_OUT },
            }}
            transition={{ duration: MOTION_DURATION.drawerIn, ease: EASE_OUT }}
            onClick={onClose}
            className="fixed inset-0 bg-zinc-950/60 backdrop-blur-sm"
            aria-hidden="true"
          />

          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Management navigation drawer"
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{
              x: "-100%",
              transition: { duration: MOTION_DURATION.drawerOut, ease: EASE_OUT },
            }}
            transition={{ duration: MOTION_DURATION.drawerIn, ease: EASE_OUT }}
            className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-[#16232e] p-4 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
              <div>
                <p className="font-display text-sm font-bold text-white">
                  Surya Sangam Console
                </p>
                <div className="mt-1 flex items-center gap-1.5">
                  <Badge variant={roleMeta.badgeVariant} className="px-2 py-0 text-[10px]">
                    {roleMeta.shortLabel}
                  </Badge>
                  <span className="truncate font-sans text-xs text-zinc-300">
                    {staff.name}
                  </span>
                  <span className="hidden xs:inline font-mono text-[10px] text-emerald-300">
                    · {staff.sangamId}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close navigation menu"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-zinc-200 hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1">
              {renderGroup(primary)}
              <div className="h-px bg-white/10" />
              {renderGroup(ecosystem)}
              {system.length > 0 && (
                <>
                  <div className="h-px bg-white/10" />
                  {renderGroup(system)}
                </>
              )}
            </nav>

            <div className="border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                disabled={loggingOut}
                className="flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-2.5 font-sans text-sm font-semibold text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>{loggingOut ? "Signing out..." : "Logout"}</span>
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
