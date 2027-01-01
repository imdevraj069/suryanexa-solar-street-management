"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ClipboardList,
  FileCheck2,
  LayoutDashboard,
  PackageCheck,
  Truck,
  UserCircle,
  // Wallet, // Deferred for future development (Payments & UTR)
} from "lucide-react";
import { cn } from "@/lib/cn";
import { EASE_OUT } from "@/lib/constants";

export interface VendorNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPrefix?: boolean;
}

export const VENDOR_PRIMARY_NAV: VendorNavItem[] = [
  { label: "Dashboard", href: "/vendor/dashboard", icon: LayoutDashboard },
  {
    label: "Purchase Orders",
    href: "/vendor/purchase-orders",
    icon: ClipboardList,
    matchPrefix: true,
  },
  {
    label: "Dispatch",
    href: "/vendor/dispatch/new",
    icon: Truck,
    matchPrefix: true,
  },
  {
    label: "Consignments",
    href: "/vendor/consignments",
    icon: PackageCheck,
    matchPrefix: true,
  },
  {
    label: "Discrepancies",
    href: "/vendor/discrepancies",
    icon: AlertTriangle,
    matchPrefix: true,
  },
  { label: "Documents", href: "/vendor/documents", icon: FileCheck2 },
  // Deferred for future development: Payments & UTR
  // { label: "Payments", href: "/vendor/payments", icon: Wallet },
];

export const VENDOR_SECONDARY_NAV: VendorNavItem[] = [
  { label: "Profile & Settings", href: "/vendor/profile", icon: UserCircle },
];

export function isVendorRouteActive(
  pathname: string,
  item: VendorNavItem
): boolean {
  return item.matchPrefix
    ? pathname === item.href || pathname.startsWith(`${item.href}/`)
    : pathname === item.href;
}

export function VendorPillSidebar() {
  const pathname = usePathname() || "";

  const renderDockItem = (item: VendorNavItem) => {
    const active = isVendorRouteActive(pathname, item);
    const Icon = item.icon;

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group relative flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400",
          active
            ? "text-white"
            : "text-zinc-300 hover:bg-white/10 hover:text-white"
        )}
      >
        {active && (
          <motion.div
            layoutId="vendorSidebarActivePill"
            transition={{ duration: 0.24, ease: EASE_OUT }}
            className="pointer-events-none absolute inset-0 rounded-full bg-emerald-600 shadow-lg shadow-emerald-600/35"
          />
        )}
        <Icon className="relative z-10 h-[17px] w-[17px]" />

        <span className="pointer-events-none absolute left-full ml-3.5 hidden whitespace-nowrap rounded-lg bg-[#16232e] px-2.5 py-1 font-sans text-xs font-semibold text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 lg:block">
          {item.label}
        </span>
      </Link>
    );
  };

  return (
    <aside
      aria-label="Vendor portal navigation"
      className="fixed left-7 top-1/2 z-[55] hidden -translate-y-1/2 lg:flex flex-col items-center rounded-full bg-[#16232e] px-2 py-2.5 shadow-2xl shadow-zinc-950/25 border border-white/10 select-none"
    >
      <nav className="flex flex-col items-center space-y-1">
        {VENDOR_PRIMARY_NAV.map(renderDockItem)}

        <div className="my-1 h-px w-6 bg-white/15" aria-hidden="true" />
        {VENDOR_SECONDARY_NAV.map(renderDockItem)}
      </nav>
    </aside>
  );
}
