"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

interface SettingsDirtyContextValue {
  dirty: boolean;
  setDirty: (dirty: boolean) => void;
  navigateGuarded: (href: string) => void;
}

const SettingsDirtyContext = createContext<SettingsDirtyContextValue>({
  dirty: false,
  setDirty: () => {},
  navigateGuarded: () => {},
});

export function SettingsDirtyProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [dirty, setDirty] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const navigateGuarded = useCallback(
    (href: string) => {
      if (!dirty) {
        router.push(href);
        return;
      }
      setPendingHref(href);
    },
    [dirty, router]
  );

  return (
    <SettingsDirtyContext.Provider value={{ dirty, setDirty, navigateGuarded }}>
      {children}
      <ConfirmModal
        isOpen={Boolean(pendingHref)}
        onClose={() => setPendingHref(null)}
        onConfirm={() => {
          const target = pendingHref;
          setDirty(false);
          setPendingHref(null);
          if (target) router.push(target);
        }}
        title="Discard unsaved changes?"
        description="You have unsaved changes on this settings page. Leaving now will discard them."
        confirmLabel="Discard & Leave"
        cancelLabel="Stay Here"
        variant="danger"
      />
    </SettingsDirtyContext.Provider>
  );
}

export function useSettingsDirtyGuard(isDirty: boolean) {
  const ctx = useContext(SettingsDirtyContext);
  const { setDirty } = ctx;

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  return ctx;
}

export function useSettingsNavigation() {
  return useContext(SettingsDirtyContext);
}
