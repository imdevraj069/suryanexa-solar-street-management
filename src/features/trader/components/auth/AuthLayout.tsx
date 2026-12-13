"use client";

import React from "react";
import { motion } from "framer-motion";
import { ShieldCheck, SunMedium, Video } from "lucide-react";
import { EASE_OUT, MOTION_DURATION } from "@/lib/constants";
import { AuthSplitShell } from "@/components/ui/AuthSplitShell";

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: AuthLayoutProps) {
  return (
    <AuthSplitShell
      portalSubtitle="Trader Portal"
      headlineLine1="Empowering Solar"
      headlineLine2="Suppliers"
      subheadline="Manage solar street-light stock, verify dispatch paperwork, and record loading proof seamlessly on one platform."
      features={[
        "Live 60–180s loading yard video proof with GPS stamping",
        "GST E-Way Bill, driver DL & plate verification workflows",
        "Real-time Surya Sangam clearances & milestone tracking",
      ]}
      badges={[
        {
          icon: <ShieldCheck className="h-2.5 w-2.5" />,
          label: "E-Way Bill Verified",
        },
        {
          icon: <Video className="h-2.5 w-2.5" />,
          label: "180s Yard Proof",
        },
        {
          icon: <SunMedium className="h-2.5 w-2.5" />,
          label: "Surya Sangam Ready",
        },
      ]}
      cardMaxWidthClass="max-w-[460px]"
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: MOTION_DURATION.pageIn, ease: EASE_OUT }}
        className="relative overflow-hidden rounded-3xl border border-white/75 bg-white/90 backdrop-blur-sm sm:backdrop-blur-md p-5 sm:p-8 text-zinc-900 shadow-[0_28px_70px_rgba(0,0,0,0.45)]"
      >
        <div
          className="pointer-events-none absolute top-0 left-1/2 h-[2px] w-40 -translate-x-1/2 bg-gradient-to-r from-transparent via-emerald-500 to-transparent"
          aria-hidden="true"
        />

        <div className="mb-5 sm:mb-6">
          <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-950">
            {title}
          </h1>
          <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
            {subtitle}
          </p>
        </div>

        {children}

        {footer && (
          <div className="mt-5 sm:mt-6 border-t border-zinc-200/80 pt-4 sm:pt-5 text-center">
            {footer}
          </div>
        )}
      </motion.div>
    </AuthSplitShell>
  );
}
