"use client";

import React, { createContext, useContext } from "react";
import type { StaffUser } from "@/types";

const StaffContext = createContext<StaffUser | null>(null);

export function StaffProvider({
  staff,
  children,
}: {
  staff: StaffUser;
  children: React.ReactNode;
}) {
  return (
    <StaffContext.Provider value={staff}>{children}</StaffContext.Provider>
  );
}

export function useStaff(): StaffUser {
  const ctx = useContext(StaffContext);
  if (!ctx) {
    throw new Error("useStaff must be used within ManagementLayout.");
  }
  return ctx;
}
