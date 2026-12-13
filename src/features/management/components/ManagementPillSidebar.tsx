"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertOctagon,
  BadgeCheck,
  BarChart3,
  ClipboardList,
  Cpu,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  MapPinned,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  Wrench,
} from "lucide-react";
import type { StaffRole } from "@/types";
import { cn } from "@/lib/cn";
import { EASE_OUT } from "@/lib/constants";
import { can } from "@/lib/permissions";

export interface MgmtNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
  adminOnly?: boolean;
  devOnly?: boolean;
}

export function getManagementNavGroups(
  role: StaffRole,
  counts: { verificationQueue: number; openDiscrepancies: number }
): {
  primary: MgmtNavItem[];
  ecosystem: MgmtNavItem[];
  system: MgmtNavItem[];
} {
  const isDev = process.env.NODE_ENV !== "production";

  const primary: MgmtNavItem[] = [
    { label: "Dashboard", href: "/management/dashboard", icon: LayoutDashboard },
    {
      label: "Verification Queue",
      href: "/management/verification",
      icon: ShieldCheck,
      badgeCount: counts.verificationQueue,
    },
    { label: "Consignments", href: "/management/consignments", icon: ClipboardList },
    { label: "Live Tracking", href: "/management/tracking", icon: MapPinned },
    {
      label: "Discrepancies",
      href: "/management/discrepancies",
      icon: AlertOctagon,
      badgeCount: counts.openDiscrepancies,
    },
    { label: "Installations", href: "/management/installations", icon: Wrench },
    { label: "QC & Handover", href: "/management/qc", icon: BadgeCheck },
  ];

  const ecosystem: MgmtNavItem[] = [
    { label: "Partners", href: "/management/partners", icon: Users },
    ...(can(role, "payments:view")
      ? [
          {
            label: "Payments",
            href: "/management/payments",
            icon: IndianRupee,
            adminOnly: true,
          },
        ]
      : []),
    { label: "Reports", href: "/management/reports", icon: BarChart3 },
  ];

  const system: MgmtNavItem[] = [
    ...(can(role, "audit:view")
      ? [
          {
            label: "Audit Log",
            href: "/management/audit",
            icon: ScrollText,
            adminOnly: true,
          },
        ]
      : []),
    ...(can(role, "settings:write")
      ? [
          {
            label: "Settings",
            href: "/management/settings",
            icon: Settings,
            adminOnly: true,
          },
        ]
      : []),
    ...(isDev && can(role, "dev:simulator")
      ? [
          {
            label: "Field Simulator",
            href: "/management/dev/simulator",
            icon: Cpu,
            adminOnly: true,
            devOnly: true,
          },
        ]
      : []),
  ];

  return { primary, ecosystem, system };
}

export function isMgmtRouteActive(pathname: string, href: string): boolean {
  if (href === "/management/dashboard") {
    return pathname === "/management/dashboard";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

interface ManagementPillSidebarProps {
  role: StaffRole;
  verificationCount: number;
  openDiscrepanciesCount: number;
  onLogout: () => void;
  loggingOut?: boolean;
}

export function ManagementPillSidebar({
  role,
  verificationCount,
  openDiscrepanciesCount,
  onLogout,
  loggingOut = false,
}: ManagementPillSidebarProps) {
  const pathname = usePathname() || "";
  const { primary, ecosystem, system } = getManagementNavGroups(role, {
    verificationQueue: verificationCount,
    openDiscrepancies: openDiscrepanciesCount,
  });

  const renderDockItem = (item: MgmtNavItem) => {
    const active = isMgmtRouteActive(pathname, item.href);
    const Icon = item.icon;
    const badgeVal = item.badgeCount ?? 0;

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group relative flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400",
          active ? "text-white" : "text-zinc-300 hover:bg-white/10 hover:text-white"
        )}
      >
        {active && (
          <motion.div
            layoutId="mgmtSidebarActivePill"
            transition={{ duration: 0.24, ease: EASE_OUT }}
            className="pointer-events-none absolute inset-0 rounded-full bg-emerald-600 shadow-lg shadow-emerald-600/35"
          />
        )}
        <Icon className="relative z-10 h-[17px] w-[17px]" />

        {badgeVal > 0 && (
          <span className="absolute -right-1 -top-1 z-20 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#F43F5E] px-1 font-mono text-[9px] font-extrabold text-white shadow">
            {badgeVal > 9 ? "9+" : badgeVal}
          </span>
        )}

        <span className="pointer-events-none absolute left-full ml-3.5 hidden whitespace-nowrap rounded-lg bg-[#16232e] px-2.5 py-1 font-sans text-xs font-semibold text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 lg:block">
          {item.label}
          {badgeVal > 0 ? ` (${badgeVal})` : ""}
        </span>
      </Link>
    );
  };

  return (
    <aside
      aria-label="Management console navigation"
      className="fixed left-4 top-1/2 z-[55] hidden -translate-y-1/2 lg:flex flex-col items-center rounded-full bg-[#16232e] px-2 py-2.5 shadow-2xl shadow-zinc-950/25 border border-white/10"
    >
      <nav className="flex flex-col items-center space-y-1">
        {primary.map(renderDockItem)}

        <div className="my-1 h-px w-6 bg-white/15" aria-hidden="true" />
        {ecosystem.map(renderDockItem)}

        <div className="my-1 h-px w-6 bg-white/15" aria-hidden="true" />
        {system.map(renderDockItem)}

        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          aria-label="Logout"
          className="group relative flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
        >
          <LogOut className="h-[17px] w-[17px]" />
          <span className="pointer-events-none absolute left-full ml-3.5 hidden whitespace-nowrap rounded-lg bg-[#16232e] px-2.5 py-1 font-sans text-xs font-semibold text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 lg:block">
            {loggingOut ? "Signing out..." : "Logout"}
          </span>
        </button>
      </nav>
    </aside>
  );
}
