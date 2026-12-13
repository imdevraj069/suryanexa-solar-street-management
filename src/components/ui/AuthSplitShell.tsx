"use client";

import React from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { EASE_OUT } from "@/lib/constants";
import { SuryaLogo } from "./SuryaLogo";

export interface AuthTrustBadge {
  icon: React.ReactNode;
  label: string;
}

interface AuthSplitShellProps {
  portalSubtitle: string;
  headlineLine1: string;
  headlineLine2: string;
  subheadline: string;
  features: string[];
  badges: AuthTrustBadge[];
  cardMaxWidthClass?: string;
  children: React.ReactNode;
}

export function AuthSplitShell({
  portalSubtitle,
  headlineLine1,
  headlineLine2,
  subheadline,
  features,
  badges,
  cardMaxWidthClass = "max-w-[480px]",
  children,
}: AuthSplitShellProps) {
  return (
    <div className="relative flex min-h-screen w-full flex-col justify-between overflow-x-hidden bg-[#071311] font-sans text-white selection:bg-emerald-500 selection:text-zinc-950">
      {/* Looping Background Video + Deep Emerald Atmosphere */}
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        aria-hidden="true"
      >
        <video
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          className="h-full w-full object-cover brightness-[0.4] contrast-[1.12] saturate-[1.15]"
        >
          <source src="/solarWork.mp4" type="video/mp4" />
        </video>

        <div className="absolute inset-0 bg-[#071311]/80" />
        <div className="absolute inset-0 bg-emerald-950/25" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#071311]/95 via-[#071311]/40 to-[#071311]/75" />

        {/* Subtle ambient emerald glows (desktop only to keep mobile scrolling fast) */}
        <div className="hidden lg:block absolute -top-32 -left-32 h-[540px] w-[540px] rounded-full bg-emerald-600/15 blur-[140px]" />
        <div className="hidden lg:block absolute -bottom-32 right-1/4 h-[460px] w-[460px] rounded-full bg-emerald-500/15 blur-[140px]" />

        {/* Subtle tech grid */}
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              "linear-gradient(#10b981 1px, transparent 1px), linear-gradient(90deg, #10b981 1px, transparent 1px)",
            backgroundSize: "64px 64px",
          }}
        />
      </div>

      {/* Minimal Top Bar — Brand Logo Only (no Back to Home button) */}
      <header className="relative z-20 flex w-full items-center justify-between px-4 py-3.5 sm:px-8 sm:py-5 lg:px-14">
        <SuryaLogo darkText={false} subtitle={portalSubtitle} />
      </header>

      {/* Main Split Body */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-3.5 pt-1 pb-6 sm:px-8 sm:py-6 lg:px-14 lg:py-8">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12 xl:gap-16">
          {/* Left Column: Showcase & Value Proposition (desktop lg+ only so mobile stays compact) */}
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, ease: EASE_OUT }}
            className="relative hidden space-y-7 lg:col-span-6 lg:block lg:pr-4 xl:col-span-7"
          >
            {/* Static Radar HUD Graphic */}
            <div
              className="pointer-events-none absolute -top-24 -left-20 -z-10 h-[480px] w-[480px] select-none opacity-30"
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 500 500"
                fill="none"
                className="h-full w-full text-emerald-500"
              >
                <circle
                  cx="250"
                  cy="250"
                  r="220"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeDasharray="6 8"
                  opacity="0.4"
                />
                <circle
                  cx="250"
                  cy="250"
                  r="170"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  opacity="0.6"
                />
                <circle
                  cx="250"
                  cy="250"
                  r="120"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeDasharray="4 6"
                  opacity="0.5"
                />
                <path
                  d="M 250 30 A 220 220 0 0 1 470 250"
                  stroke="currentColor"
                  strokeWidth="3"
                  opacity="0.7"
                />
                <path
                  d="M 250 470 A 220 220 0 0 1 30 250"
                  stroke="currentColor"
                  strokeWidth="3"
                  opacity="0.7"
                />
              </svg>
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
                  <img
                    src="/suryanexa-logo.png"
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-contain drop-shadow-[0_0_22px_rgba(16,185,129,0.65)]"
                  />
                </div>
                <span className="font-display text-3xl xl:text-4xl font-black tracking-tight text-white">
                  Surya<span className="text-[#10b981]">NEXA</span>
                </span>
              </div>

              <h1 className="font-display text-4xl xl:text-5xl 2xl:text-[3.4rem] font-extrabold leading-[1.12] tracking-tight text-white">
                {headlineLine1} <br />
                {headlineLine2}
              </h1>

              <p className="max-w-xl font-sans text-base xl:text-lg leading-relaxed text-zinc-300">
                {subheadline}
              </p>
            </div>

            {/* 3 Key Operational Highlights */}
            <div className="space-y-3.5 pt-1">
              {features.map((feat) => (
                <div key={feat} className="flex items-center gap-3">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-emerald-500/35 bg-emerald-500/20 text-emerald-400">
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  </div>
                  <span className="font-sans text-sm xl:text-base font-medium text-zinc-200">
                    {feat}
                  </span>
                </div>
              ))}
            </div>

            {/* Trust Badge Pills */}
            <div className="flex flex-wrap items-center gap-3 pt-4">
              {badges.map((badge) => (
                <div
                  key={badge.label}
                  className="inline-flex items-center gap-2 rounded-full border border-[#173831] bg-[#0a1815]/90 px-3 py-1.5 font-mono text-xs text-zinc-300 shadow-xs"
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                    {badge.icon}
                  </span>
                  <span>{badge.label}</span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Right Column: Existing Crisp Auth Card */}
          <div className="flex w-full justify-center lg:col-span-6 lg:justify-end xl:col-span-5">
            <div className={`w-full ${cardMaxWidthClass}`}>{children}</div>
          </div>
        </div>
      </main>

      {/* Footer hidden on tiny phones to maximize card visibility */}
      <footer className="relative z-20 hidden border-t border-[#132824] py-3.5 text-center font-sans text-xs text-zinc-500 sm:block">
        © 2026 SuryaNEXA Solar Street-Light Intelligence. All rights reserved.
      </footer>
    </div>
  );
}
