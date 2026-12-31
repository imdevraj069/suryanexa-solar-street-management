"use client";

import React, { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  BarChart3,
  Bell,
  Database,
  FolderKanban,
  History,
  Lock,
  Monitor,
  Search,
  ShieldCheck,
  Sliders,
  Users,
  X,
} from "lucide-react";
import type { StaffRole } from "@/types";
import { can, type PermissionAction } from "@/lib/permissions";
import { EASE_OUT } from "@/lib/constants";
import { cn } from "@/lib/cn";
import { useSettingsNavigation } from "./SettingsDirtyContext";

export interface SettingsNavItem {
  id: string;
  label: string;
  href: string;
  group: "Operations" | "Access & Org" | "Personal" | "System";
  icon: React.ComponentType<{ className?: string }>;
  keywords: string[];
  /** Hidden from roles that lack this permission (when set). */
  visibleIf?: PermissionAction;
  /** Shown with lock badge when role lacks this edit permission. */
  editAction?: PermissionAction;
}

export const SETTINGS_NAV_ITEMS: SettingsNavItem[] = [
  {
    id: "alerts-sla",
    label: "Alerts & SLA",
    href: "/management/settings/alerts-sla",
    group: "Operations",
    icon: Sliders,
    keywords: [
      "sla",
      "amber",
      "rose",
      "halt",
      "gps",
      "deviation",
      "geofence",
      "tat",
      "eway",
      "verification",
      "checkpoint",
      "route override",
    ],
    editAction: "settings.sla.edit",
  },
  {
    id: "projects",
    label: "Projects & Sites",
    href: "/management/settings/projects",
    group: "Operations",
    icon: FolderKanban,
    keywords: ["project", "site", "csv", "import", "bulk", "lat", "lng", "archive", "district"],
    visibleIf: "settings.projects.manage",
  },
  {
    id: "reports",
    label: "Reports & MIS",
    href: "/management/reports",
    group: "Operations",
    icon: BarChart3,
    keywords: ["report", "reports", "mis", "export", "csv", "pdf", "analytics", "summary"],
    visibleIf: "management:view",
  },
  {
    id: "staff",
    label: "Staff & Roles",
    href: "/management/settings/staff",
    group: "Access & Org",
    icon: Users,
    keywords: ["staff", "role", "admin", "poc", "viewer", "invite", "permissions", "password", "disable"],
    visibleIf: "settings.staff.manage",
  },
  {
    id: "notifications",
    label: "Notifications",
    href: "/management/settings/notifications",
    group: "Personal",
    icon: Bell,
    keywords: ["notifications", "alerts", "in-app", "email", "sms", "whatsapp", "quiet hours", "digest", "severity"],
    visibleIf: "prefs.edit.self",
  },
  {
    id: "display",
    label: "Display",
    href: "/management/settings/display",
    group: "Personal",
    icon: Monitor,
    keywords: ["display", "density", "compact", "comfortable", "clock", "12h", "24h", "date", "motion", "landing"],
    visibleIf: "prefs.edit.self",
  },
  {
    id: "security",
    label: "Security",
    href: "/management/settings/security",
    group: "Personal",
    icon: ShieldCheck,
    keywords: ["security", "password", "timeout", "session", "strong password", "active sessions"],
    visibleIf: "prefs.edit.self",
  },
  {
    id: "data",
    label: "Data & Environment",
    href: "/management/settings/data",
    group: "System",
    icon: Database,
    keywords: ["data", "export", "import", "json", "storage", "reset", "demo", "seed", "api", "mock"],
    visibleIf: "settings.data.manage",
  },
  {
    id: "history",
    label: "Change History",
    href: "/management/settings/history",
    group: "System",
    icon: History,
    keywords: ["history", "audit", "revert", "diff", "log", "changes"],
    visibleIf: "audit:view",
  },
];

const GROUPS: SettingsNavItem["group"][] = [
  "Operations",
  "Access & Org",
  "Personal",
  "System",
];

export function SettingsNav({ role }: { role: StaffRole }) {
  const pathname = usePathname() || "";
  const { navigateGuarded } = useSettingsNavigation();
  const [search, setSearch] = useState("");

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SETTINGS_NAV_ITEMS.filter((item) => {
      if (item.visibleIf && !can(role, item.visibleIf)) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.includes(q))
      );
    });
  }, [role, search]);

  return (
    <>
      {/* Mobile / Tablet: Horizontal scrollable tab bar */}
      <div className="lg:hidden space-y-2.5">
        <div className="flex h-10 items-center rounded-full border border-zinc-200/80 bg-white px-3.5 shadow-2xs">
          <Search className="mr-2 h-3.5 w-3.5 text-zinc-400 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search settings..."
            aria-label="Search settings sections"
            className="w-full bg-transparent font-sans text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear settings search"
              className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <nav
          aria-label="Settings sections"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
        >
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            const readOnly = item.editAction && !can(role, item.editAction);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateGuarded(item.href)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 font-sans text-xs font-semibold transition-colors cursor-pointer",
                  active
                    ? "bg-[#16232e] text-white shadow-xs"
                    : "border border-zinc-200/80 bg-white text-zinc-700 hover:bg-zinc-50"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                {readOnly && <Lock className="h-3 w-3 opacity-70" />}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Desktop: Sticky left sub-nav */}
      <aside
        aria-label="Settings navigation"
        className="hidden lg:block lg:w-64 lg:shrink-0"
      >
        <div className="sticky top-20 space-y-4 rounded-2xl border border-[#ece8dc] bg-white p-3.5 shadow-xs">
          <div className="flex h-9 items-center rounded-xl border border-zinc-200 bg-[#FAF8F3] px-3 focus-within:border-emerald-600 focus-within:bg-white">
            <Search className="mr-2 h-3.5 w-3.5 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search settings..."
              aria-label="Search settings sections"
              className="w-full bg-transparent font-sans text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear settings search"
                className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {visibleItems.length === 0 ? (
            <p className="px-2 py-4 text-center font-sans text-xs text-zinc-400">
              No matching settings
            </p>
          ) : (
            <nav className="space-y-4">
              {GROUPS.map((group) => {
                const items = visibleItems.filter((i) => i.group === group);
                if (items.length === 0) return null;
                return (
                  <div key={group} className="space-y-1">
                    <p className="px-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      {group}
                    </p>
                    <div className="space-y-0.5">
                      {items.map((item) => {
                        const Icon = item.icon;
                        const active = pathname === item.href;
                        const readOnly =
                          item.editAction && !can(role, item.editAction);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => navigateGuarded(item.href)}
                            className={cn(
                              "relative flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left font-sans text-xs font-semibold transition-colors cursor-pointer",
                              active
                                ? "text-white"
                                : "text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950"
                            )}
                          >
                            {active && (
                              <motion.div
                                layoutId="mgmtSettingsSubnavPill"
                                transition={{ duration: 0.2, ease: EASE_OUT }}
                                className="pointer-events-none absolute inset-0 rounded-xl bg-[#16232e] shadow-xs"
                              />
                            )}
                            <span className="relative z-10 flex items-center gap-2 min-w-0">
                              <Icon className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {readOnly && (
                              <Lock
                                className={cn(
                                  "relative z-10 h-3 w-3 shrink-0",
                                  active ? "text-zinc-300" : "text-zinc-400"
                                )}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </nav>
          )}
        </div>
      </aside>
    </>
  );
}
