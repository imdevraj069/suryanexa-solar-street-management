"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  ClipboardList,
  LayoutDashboard,
  PackageCheck,
  PlusCircle,
  Settings,
  Truck,
  Users,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { EASE_OUT } from "@/lib/constants";

export interface TraderNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const PRIMARY_TRADER_NAV: TraderNavItem[] = [
  { label: "Dashboard", href: "/trader/dashboard", icon: LayoutDashboard },
  { label: "Consignments", href: "/trader/consignments", icon: ClipboardList },
  { label: "Loading Tasks", href: "/trader/loading", icon: PackageCheck },
  { label: "Drivers & Trips", href: "/trader/drivers", icon: Truck },
  { label: "Team & Projects", href: "/trader/team", icon: Users },
  {
    label: "New Consignment",
    href: "/trader/consignments/new",
    icon: PlusCircle,
  },
];

export const ACCOUNT_TRADER_NAV: TraderNavItem = {
  label: "Profile & Settings",
  href: "/trader/profile",
  icon: Settings,
};

export function isTraderRouteActive(pathname: string, href: string): boolean {
  if (href === "/trader/dashboard") {
    return pathname === "/trader/dashboard";
  }
  if (href === "/trader/consignments/new") {
    return pathname.startsWith("/trader/consignments/new");
  }
  if (href === "/trader/consignments") {
    return (
      pathname === "/trader/consignments" ||
      (pathname.startsWith("/trader/consignments/") &&
        !pathname.startsWith("/trader/consignments/new"))
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function FloatingPillSidebar() {
  const pathname = usePathname() || "";

  const renderLink = (item: TraderNavItem) => {
    const active = isTraderRouteActive(pathname, item.href);
    const Icon = item.icon;

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group relative flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400",
          active
            ? "text-emerald-400"
            : "text-zinc-300 hover:bg-white/10 hover:text-white"
        )}
      >
        {active && (
          <motion.div
            layoutId="floatingSidebarActivePill"
            transition={{ duration: 0.24, ease: EASE_OUT }}
            className="pointer-events-none absolute inset-0 z-0 rounded-full border border-emerald-500/30 bg-emerald-500/20"
          />
        )}
        <Icon className="relative z-10 h-[18px] w-[18px] shrink-0 stroke-[1.8]" />

        {/* Hover Tooltip */}
        <span className="pointer-events-none absolute left-full z-50 ml-3.5 -translate-x-1 whitespace-nowrap rounded-lg border border-white/10 bg-[#16232e] px-2.5 py-1 font-sans text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
          {item.label}
        </span>
      </Link>
    );
  };

  return (
    <aside
      aria-label="Trader Navigation Dock"
      className="fixed left-4 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-center gap-1.5 rounded-full border border-white/10 bg-[#16232e] px-2 py-3 shadow-xl shadow-zinc-950/15 select-none lg:flex"
    >
      <nav
        className="flex flex-col items-center gap-1"
        aria-label="Primary Trader Tools"
      >
        {PRIMARY_TRADER_NAV.map(renderLink)}
      </nav>

      <div className="my-1 h-px w-5 bg-white/15" role="separator" />

      <nav
        className="flex flex-col items-center gap-1"
        aria-label="Account & Settings"
      >
        {renderLink(ACCOUNT_TRADER_NAV)}
      </nav>
    </aside>
  );
}
