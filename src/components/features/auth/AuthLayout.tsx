"use client";

import React from "react";
import { motion } from "framer-motion";
import { ShieldCheck, SunMedium, Video } from "lucide-react";
import { EASE_OUT, MOTION_DURATION } from "@/lib/constants";
import { SuryaLogo } from "@/components/ui/SuryaLogo";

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
    <div className="relative flex min-h-screen flex-col justify-center overflow-x-hidden bg-[#ECEFF0] px-3.5 py-8 sm:px-6 lg:px-8">
      {/* Subtle Solar Glow & Dot Grid */}
      <div
        className="pointer-events-none absolute inset-0 subtle-dot-grid opacity-70"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -top-28 left-1/2 h-72 w-[38rem] -translate-x-1/2 rounded-full bg-gradient-to-r from-emerald-500/12 via-amber-400/12 to-emerald-500/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto w-full max-w-[460px]">
        <div className="mb-5 flex flex-col items-center text-center">
          <SuryaLogo />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: MOTION_DURATION.pageIn, ease: EASE_OUT }}
          className="rounded-3xl border border-zinc-200/90 bg-white p-5 sm:p-8 shadow-xl shadow-zinc-950/5"
        >
          <div className="mb-6">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-zinc-950">
              {title}
            </h1>
            <p className="mt-1 font-sans text-xs sm:text-sm text-zinc-600">
              {subtitle}
            </p>
          </div>

          {children}

          {footer && (
            <div className="mt-6 border-t border-zinc-200/80 pt-5 text-center">
              {footer}
            </div>
          )}
        </motion.div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11px] font-medium text-zinc-500">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
            E-Way Bill Verified
          </span>
          <span className="inline-flex items-center gap-1">
            <Video className="h-3.5 w-3.5 text-emerald-700" />
            180s Yard Proof
          </span>
          <span className="inline-flex items-center gap-1">
            <SunMedium className="h-3.5 w-3.5 text-amber-600" />
            Surya Sangam Ready
          </span>
        </div>
      </div>
    </div>
  );
}
