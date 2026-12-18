"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  PRIMARY_VENDOR_NAV,
  isVendorRouteActive,
} from "./VendorFloatingSidebar";
import { cn } from "@/lib/cn";

const SHORT_LABELS: Record<string, string> = {
  "/vendor/dashboard": "Home",
  "/vendor/receipts": "Receipts",
  "/vendor/warehouse": "Warehouse",
  "/vendor/installations": "Install",
  "/vendor/team": "Team",
};

export function VendorMobileNav() {
  const pathname = usePathname() || "";

  return (
    <nav
      aria-label="Vendor Mobile Navigation"
      className="fixed inset-x-3 bottom-3 z-40 flex items-center justify-around rounded-2xl border border-white/10 bg-[#16232e] px-2 py-2 shadow-xl shadow-zinc-950/25 lg:hidden"
    >
      {PRIMARY_VENDOR_NAV.map((item) => {
        const active = isVendorRouteActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[10px] font-medium transition",
              active
                ? "bg-sky-500/20 text-sky-400"
                : "text-zinc-300 hover:text-white"
            )}
          >
            <Icon className="h-4 w-4" />
            <span>{SHORT_LABELS[item.href] || item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
