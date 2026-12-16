"use client";

import dynamic from "next/dynamic";
import type { FleetLeafletMapProps } from "./FleetLeafletMap";
import { Skeleton } from "@/components/ui/Skeleton";

export const DynamicFleetMap = dynamic<FleetLeafletMapProps>(
  () => import("./FleetLeafletMap").then((mod) => mod.FleetLeafletMap),
  {
    ssr: false,
    loading: () => (
      <Skeleton className="h-[360px] w-full rounded-2xl border border-zinc-200" />
    ),
  }
);
