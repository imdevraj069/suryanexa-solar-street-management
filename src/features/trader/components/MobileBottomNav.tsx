"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { cn } from "@/lib/cn";
import { EASE_OUT } from "@/lib/constants";
import {
  ACCOUNT_TRADER_NAV,
  isTraderRouteActive,
  PRIMARY_TRADER_NAV,
} from "./FloatingPillSidebar";

const MOBILE_SHORT_LABELS: Record<string, string> = {
  "/trader/dashboard": "Dashboard",
  "/trader/consignments": "Consignments",
  "/trader/loading": "Loading",
  "/trader/drivers": "Drivers",
  "/trader/team": "Team",
  "/trader/consignments/new": "New",
  "/trader/profile": "Settings",
};

export function MobileBottomNav() {
  const pathname = usePathname() || "";

  const renderItem = (item: {
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
  }) => {
    const active = isTraderRouteActive(pathname, item.href);
    const Icon = item.icon;
    const shortLabel = MOBILE_SHORT_LABELS[item.href] || item.label;

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 px-1 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400",
          active
            ? "text-emerald-400"
            : "text-zinc-300 hover:bg-white/10 hover:text-white"
        )}
      >
        {active && (
          <motion.div
            layoutId="mobileBottomNavActivePill"
            transition={{ duration: 0.24, ease: EASE_OUT }}
            className="pointer-events-none absolute inset-0 z-0 rounded-full border border-emerald-500/30 bg-emerald-500/20"
          />
        )}
        <Icon className="relative z-10 h-[17px] w-[17px] shrink-0 stroke-[1.8]" />
        <span className="relative z-10 truncate font-sans text-[10px] font-medium leading-none">
          {shortLabel}
        </span>
      </Link>
    );
  };

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="fixed bottom-3 left-3 right-3 z-40 mx-auto max-w-md lg:hidden select-none"
    >
      <div className="flex items-center gap-1 rounded-full border border-white/10 bg-[#16232e] px-2 py-1.5 shadow-xl shadow-zinc-950/25">
        {PRIMARY_TRADER_NAV.map(renderItem)}

        <div className="mx-0.5 h-6 w-px shrink-0 bg-white/15" role="separator" />

        {renderItem(ACCOUNT_TRADER_NAV)}
      </div>
    </nav>
  );
}
