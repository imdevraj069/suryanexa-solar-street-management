import React from "react";
import { VendorShell } from "@/features/vendor/components/VendorShell";

export default function VendorPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <VendorShell>{children}</VendorShell>;
}
