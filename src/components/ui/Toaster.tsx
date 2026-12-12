"use client";

import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      theme="light"
      position="bottom-right"
      mobileOffset={{ bottom: 84 }}
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "font-sans rounded-2xl border border-[#e5e1d4] bg-white text-zinc-900 shadow-xl shadow-zinc-950/10",
          description: "text-zinc-600 text-xs",
          actionButton:
            "!bg-emerald-700 !text-white !rounded-full !font-semibold !px-3 !py-1.5",
          cancelButton:
            "!bg-zinc-100 !text-zinc-700 !rounded-full !px-3 !py-1.5",
        },
      }}
    />
  );
}
