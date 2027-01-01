"use client";

import React from "react";
import Link from "next/link";
import { BadgeCheck, ChevronRight, ShieldCheck, Wrench } from "lucide-react";
import { cn } from "@/lib/cn";

export type InstallationsQcTab = "stages" | "qc" | "warranty";

interface InstallationsQcNavProps {
  active: InstallationsQcTab;
  inProgressCount?: number;
  readyForQcCount?: number;
  warrantyCount?: number;
  onSelectQcTab?: (next: "qc" | "warranty") => void;
}

export function InstallationsQcNav({
  active,
  inProgressCount,
  readyForQcCount,
  warrantyCount,
  onSelectQcTab,
}: InstallationsQcNavProps) {
  const items: Array<{
    id: InstallationsQcTab;
    step: string;
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
    badgeTone?: string;
  }> = [
    {
      id: "stages",
      step: "1",
      label: "Site Stages",
      href: "/management/installations",
      icon: Wrench,
      count: inProgressCount,
      badgeTone: "bg-zinc-200/80 text-zinc-700",
    },
    {
      id: "qc",
      step: "2",
      label: "QC & Handover",
      href: "/management/qc",
      icon: BadgeCheck,
      count: readyForQcCount,
      badgeTone:
        readyForQcCount && readyForQcCount > 0
          ? "bg-amber-100 text-amber-800"
          : "bg-zinc-200/80 text-zinc-700",
    },
    {
      id: "warranty",
      step: "3",
      label: "Warranty Register",
      href: "/management/qc?tab=warranty",
      icon: ShieldCheck,
      count: warrantyCount,
      badgeTone: "bg-zinc-200/80 text-zinc-700",
    },
  ];

  return (
    <nav
      aria-label="Installations and QC workflow"
      className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-[#ece8dc] bg-white p-1.5 shadow-2xs"
    >
      {items.map((item, idx) => {
        const Icon = item.icon;
        const isActive = active === item.id;
        const content = (
          <>
            <Icon
              className={cn(
                "h-3.5 w-3.5 shrink-0",
                isActive ? "text-emerald-400" : "text-zinc-500"
              )}
            />
            <span className="whitespace-nowrap">
              {item.step}. {item.label}
            </span>
            {typeof item.count === "number" && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums",
                  isActive ? "bg-white/15 text-white" : item.badgeTone
                )}
              >
                {item.count}
              </span>
            )}
          </>
        );

        const cls = cn(
          "inline-flex h-9 items-center gap-2 rounded-xl px-3.5 font-sans text-xs font-bold transition-colors cursor-pointer",
          isActive
            ? "bg-[#16232e] text-white shadow-xs"
            : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950"
        );

        return (
          <React.Fragment key={item.id}>
            {idx > 0 && (
              <ChevronRight
                className="hidden h-3.5 w-3.5 shrink-0 text-zinc-300 sm:block"
                aria-hidden="true"
              />
            )}
            {onSelectQcTab && (item.id === "qc" || item.id === "warranty") ? (
              <button
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => onSelectQcTab(item.id === "warranty" ? "warranty" : "qc")}
                className={cls}
              >
                {content}
              </button>
            ) : (
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cls}
              >
                {content}
              </Link>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
