"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import type { VendorAccount, VendorNotification } from "@/types";
import { vendorAuthService } from "@/services/vendor/vendorAuthService";
import { vendorPortalService } from "@/services/vendor/vendorPortalService";

interface VendorContextValue {
  vendor: VendorAccount | null;
  loading: boolean;
  notifications: VendorNotification[];
  unreadCount: number;
  refreshVendor: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  logout: () => Promise<void>;
}

const VendorContext = createContext<VendorContextValue | null>(null);

export function VendorProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [vendor, setVendor] = useState<VendorAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<VendorNotification[]>([]);

  const refreshNotifications = useCallback(async () => {
    try {
      const list = await vendorPortalService.listNotifications();
      setNotifications(list);
    } catch {
      // silent when unauthenticated
    }
  }, []);

  const refreshVendor = useCallback(async () => {
    try {
      const current = await vendorAuthService.getCurrentVendor();
      setVendor(current);
      if (!current) {
        router.replace(`/vendor/login?next=${encodeURIComponent(pathname || "/vendor/dashboard")}`);
        return;
      }
      if (current.mustChangePassword && pathname !== "/vendor/change-password") {
        router.replace("/vendor/change-password");
        return;
      }
      await refreshNotifications();
    } catch {
      setVendor(null);
      router.replace("/vendor/login");
    } finally {
      setLoading(false);
    }
  }, [pathname, refreshNotifications, router]);

  useEffect(() => {
    let active = true;
    const id = setTimeout(() => {
      if (active) {
        void refreshVendor();
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [refreshVendor]);

  const markNotificationRead = useCallback(async (id: string) => {
    await vendorPortalService.markNotificationRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  }, []);

  const markAllRead = useCallback(async () => {
    await vendorPortalService.markAllNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    toast.success("All notifications marked as read.");
  }, []);

  const logout = useCallback(async () => {
    await vendorAuthService.logout();
    setVendor(null);
    setNotifications([]);
    toast.success("Signed out from Vendor Portal.");
    router.replace("/vendor/login");
  }, [router]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <VendorContext.Provider
      value={{
        vendor,
        loading,
        notifications,
        unreadCount,
        refreshVendor,
        refreshNotifications,
        markNotificationRead,
        markAllRead,
        logout,
      }}
    >
      {children}
    </VendorContext.Provider>
  );
}

export function useVendor(): VendorContextValue {
  const ctx = useContext(VendorContext);
  if (!ctx) {
    throw new Error("useVendor must be used within VendorProvider.");
  }
  return ctx;
}
