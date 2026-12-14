"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { EASE_OUT } from "@/lib/constants";
import { SuryaLogo } from "./SuryaLogo";

export interface AuthHeroStat {
  value: string;
  label: string;
}

interface AuthSplitShellProps {
  portalSubtitle: string;
  headlineLine1: string;
  headlineLine2: string;
  subheadline: string;
  features: string[];
  stats: AuthHeroStat[];
  cardMaxWidthClass?: string;
  children: React.ReactNode;
}

interface NavigatorWithConnection extends Navigator {
  connection?: {
    saveData?: boolean;
  };
}

export function AuthSplitShell({
  portalSubtitle,
  headlineLine1,
  headlineLine2,
  subheadline,
  features,
  stats,
  cardMaxWidthClass = "max-w-[480px]",
  children,
}: AuthSplitShellProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoEnabled, setVideoEnabled] = useState(false);

  // Defer video activation until after first paint and disable for reduced motion or Data Saver
  useEffect(() => {
    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const navConn = (navigator as NavigatorWithConnection).connection;

    const evaluatePlayback = () => {
      const saveData = Boolean(navConn?.saveData);
      setVideoEnabled(!motionMq.matches && !saveData);
    };

    const rafId = window.requestAnimationFrame(evaluatePlayback);
    motionMq.addEventListener("change", evaluatePlayback);

    return () => {
      window.cancelAnimationFrame(rafId);
      motionMq.removeEventListener("change", evaluatePlayback);
    };
  }, []);

  // Imperatively enforce muted + start autoplay when video element mounts
  useEffect(() => {
    if (!videoEnabled) return;
    const el = videoRef.current;
    if (!el) return;
    el.muted = true;
    el.defaultMuted = true;
    el.play().catch(() => {
      // Autoplay prevented by browser policy; poster remains visible cleanly.
    });
  }, [videoEnabled]);

  return (
    <div className="relative isolate flex min-h-screen w-full flex-col justify-between overflow-x-hidden font-sans text-white selection:bg-emerald-500 selection:text-zinc-950">
      {/* Fallback Solid Base (-z-20) so body background never obscures -z-10 video */}
      <div
        className="pointer-events-none fixed inset-0 -z-20 bg-[#04170f]"
        aria-hidden="true"
      />

      {/* Poster stays painted behind deferred video so there is never a black flash */}
      <img
        src="/login-poster.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 h-full w-full object-cover"
      />

      {/* Full-Viewport Background Video (mounted after first paint when motion/data allows) */}
      {videoEnabled && (
        <video
          ref={videoRef}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          poster="/login-poster.jpg"
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 h-full w-full object-cover"
        >
          <source src="/solarWork.mp4" type="video/mp4" />
        </video>
      )}

      {/* Left-weighted Gradient Overlay so video stays clearly visible on the right */}
      <div
        className="pointer-events-none fixed inset-0 -z-10 bg-gradient-to-r from-[#04170f]/90 via-[#04170f]/60 to-[#04170f]/30"
        aria-hidden="true"
      />

      {/* Subtle Vignette */}
      <div
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(2,10,7,0.65)_100%)]"
        aria-hidden="true"
      />

      {/* Faint Tech Grid */}
      <div
        className="pointer-events-none fixed inset-0 -z-10 opacity-[0.025]"
        aria-hidden="true"
        style={{
          backgroundImage:
            "linear-gradient(#10b981 1px, transparent 1px), linear-gradient(90deg, #10b981 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      />

      {/* Faded Concentric Rings tucked at bottom-left corner so headline remains crisp */}
      <div
        className="pointer-events-none fixed -bottom-44 -left-44 -z-10 hidden h-[520px] w-[520px] select-none opacity-20 lg:block"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 500 500"
          fill="none"
          className="h-full w-full text-emerald-400"
        >
          <circle
            cx="250"
            cy="250"
            r="220"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="6 8"
            opacity="0.45"
          />
          <circle
            cx="250"
            cy="250"
            r="165"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.55"
          />
          <circle
            cx="250"
            cy="250"
            r="110"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="4 6"
            opacity="0.45"
          />
        </svg>
      </div>

      {/* Single Top-Left Brand Header (no duplicate logo in hero, no Back to Home button) */}
      <header className="relative z-10 flex w-full items-center justify-between px-4 py-4 sm:px-8 sm:py-5 lg:px-14">
        <SuryaLogo darkText={false} subtitle={portalSubtitle} />
      </header>

      {/* Main Split Container — vertically centered; mobile shows Card first, Desktop shows Hero left / Card right */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-3.5 pt-2 pb-6 sm:px-8 sm:py-6 lg:px-14 lg:py-8">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12 xl:gap-16">
          {/* Left Hero Column (order-2 on mobile below card, order-1 on desktop) */}
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, ease: EASE_OUT }}
            className="order-2 space-y-6 lg:order-1 lg:col-span-6 lg:pr-4 xl:col-span-7"
          >
            <div className="space-y-3 text-center lg:text-left">
              <h1 className="font-display text-3xl sm:text-4xl xl:text-5xl 2xl:text-[3.4rem] font-extrabold leading-[1.12] tracking-tight text-white">
                {headlineLine1}{" "}
                <span className="hidden lg:inline">
                  <br />
                </span>
                <span className="text-emerald-300">{headlineLine2}</span>
              </h1>

              <p className="mx-auto max-w-xl font-sans text-sm sm:text-base xl:text-lg leading-relaxed text-zinc-200 lg:mx-0">
                {subheadline}
              </p>
            </div>

            {/* Feature Checklist (hidden on mobile for fast above-the-fold sign-in) */}
            <div className="hidden space-y-3.5 pt-1 lg:block">
              {features.map((feat) => (
                <div key={feat} className="flex items-center gap-3">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-500/20 text-emerald-300">
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  </div>
                  <span className="font-sans text-sm xl:text-base font-medium text-zinc-100">
                    {feat}
                  </span>
                </div>
              ))}
            </div>

            {/* 3 Compact Operational Stats */}
            <div className="mx-auto grid max-w-lg grid-cols-3 gap-2.5 pt-1 sm:gap-3 lg:mx-0">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-white/15 bg-[#04170f]/75 px-3 py-2.5 backdrop-blur-sm sm:px-4 sm:py-3"
                >
                  <p className="font-display text-sm sm:text-base font-extrabold text-emerald-300">
                    {stat.value}
                  </p>
                  <p className="mt-0.5 font-sans text-[11px] font-medium text-zinc-200">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Right Auth Card Column (order-1 on mobile so users sign in immediately) */}
          <div className="order-1 flex w-full justify-center lg:order-2 lg:col-span-6 lg:justify-end xl:col-span-5">
            <div className={`w-full ${cardMaxWidthClass}`}>{children}</div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 hidden border-t border-white/10 py-3.5 text-center font-sans text-xs text-zinc-300/80 sm:block">
        © 2026 SuryaNEXA Solar Street-Light Intelligence. All rights reserved.
      </footer>
    </div>
  );
}
