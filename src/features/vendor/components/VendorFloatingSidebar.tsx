"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Bell,
  Boxes,
  ClipboardCheck,
  FileBarChart2,
  LayoutDashboard,
  MapPin,
  PackageCheck,
  Settings,
  Users,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { EASE_OUT } from "@/lib/constants";

export interface VendorNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const PRIMARY_VENDOR_NAV: VendorNavItem[] = [
  { label: "Dashboard", href: "/vendor/dashboard", icon: LayoutDashboard },
  { label: "Receipts & Unloading", href: "/vendor/receipts", icon: PackageCheck },
  { label: "Live Fleet Tracking", href: "/vendor/tracking", icon: MapPin },
  { label: "Discrepancies", href: "/vendor/discrepancies", icon: AlertTriangle },
  { label: "Warehouse & Clusters", href: "/vendor/warehouse", icon: Boxes },
  { label: "Installations", href: "/vendor/installations", icon: Wrench },
  { label: "QC Inspections", href: "/vendor/qc", icon: ClipboardCheck },
  { label: "Reports & Export", href: "/vendor/reports", icon: FileBarChart2 },
  { label: "Team & Installers", href: "/vendor/team", icon: Users },
  { label: "Notifications", href: "/vendor/notifications", icon: Bell },
];

export const ACCOUNT_VENDOR_NAV: VendorNavItem = {
  label: "Profile & Settings",
  href: "/vendor/profile",
  icon: Settings,
};

export function isVendorRouteActive(pathname: string, href: string): boolean {
  if (href === "/vendor/dashboard") {
    return pathname === "/vendor/dashboard" || pathname === "/vendor";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function VendorFloatingSidebar() {
  const pathname = usePathname() || "";

  const renderLink = (item: VendorNavItem) => {
    const active = isVendorRouteActive(pathname, item.href);
    const Icon = item.icon;

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group relative flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400",
          active
            ? "text-sky-400"
            : "text-zinc-300 hover:bg-white/10 hover:text-white"
        )}
      >
        {active && (
          <motion.div
            layoutId="vendorFloatingSidebarActivePill"
            transition={{ duration: 0.24, ease: EASE_OUT }}
            className="pointer-events-none absolute inset-0 z-0 rounded-full border border-sky-500/30 bg-sky-500/20"
          />
        )}
        <Icon className="relative z-10 h-[18px] w-[18px] shrink-0 stroke-[1.8]" />

        <span className="pointer-events-none absolute left-full z-50 ml-3.5 -translate-x-1 whitespace-nowrap rounded-lg border border-white/10 bg-[#16232e] px-2.5 py-1 font-sans text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
          {item.label}
        </span>
      </Link>
    );
  };

  return (
    <aside
      aria-label="Vendor Navigation Dock"
      className="fixed left-4 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-center gap-1.5 rounded-full border border-white/10 bg-[#16232e] px-2 py-3 shadow-xl shadow-zinc-950/15 select-none lg:flex"
    >
      <nav
        className="flex flex-col items-center gap-1"
        aria-label="Primary Vendor Tools"
      >
        {PRIMARY_VENDOR_NAV.map(renderLink)}
      </nav>

      <div className="my-1 h-px w-5 bg-white/15" role="separator" />

      <nav
        className="flex flex-col items-center gap-1"
        aria-label="Account & Settings"
      >
        {renderLink(ACCOUNT_VENDOR_NAV)}
      </nav>
    </aside>
  );
}
