"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { useStaff } from "@/features/management/context/StaffContext";
import { ManagementBreadcrumbs } from "@/features/management/components/ManagementBreadcrumbs";
import { SettingsDirtyProvider } from "./SettingsDirtyContext";
import { SETTINGS_NAV_ITEMS, SettingsNav } from "./SettingsNav";

export function SettingsLayout({ children }: { children: React.ReactNode }) {
  const staff = useStaff();
  const pathname = usePathname() || "";
  const activeItem = SETTINGS_NAV_ITEMS.find((i) => i.href === pathname);

  return (
    <SettingsDirtyProvider>
      <div className="pt-2 space-y-5">
        <div>
          <ManagementBreadcrumbs
            items={[
              { label: "Settings", href: "/management/settings/alerts-sla" },
              ...(activeItem ? [{ label: activeItem.label }] : []),
            ]}
          />
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
            Console Settings
          </h1>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-500">
            Configure operational SLAs, staff governance, projects &amp; sites,
            personal preferences, and console data.
          </p>
        </div>

        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-6">
          <SettingsNav role={staff.role} />
          <div className="min-w-0 flex-1 max-w-[900px] space-y-5">
            {children}
          </div>
        </div>
      </div>
    </SettingsDirtyProvider>
  );
}
