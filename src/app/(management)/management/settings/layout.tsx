import React from "react";
import { SettingsLayout } from "@/features/management/settings/components/SettingsLayout";

export default function ManagementSettingsNestedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <SettingsLayout>{children}</SettingsLayout>;
}
