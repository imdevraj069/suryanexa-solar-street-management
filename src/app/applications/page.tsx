import React from "react";
import Link from "next/link";
import {
  Apple,
  ArrowLeft,
  CheckCircle2,
  Download,
  Info,
  ShieldAlert,
  Smartphone,
  Sparkles,
} from "lucide-react";

export const revalidate = 300;

const APK_URL = "https://ssprojectmanagementhub.vercel.app/solar-field-survey.apk";
const VERSION_URL = "https://ssprojectmanagementhub.vercel.app/app-version.json";

interface AppVersionPayload {
  latestVersion?: string;
  downloadUrl?: string;
  releaseNotes?: string;
}

async function getAppVersionInfo(): Promise<AppVersionPayload> {
  try {
    const res = await fetch(VERSION_URL, { next: { revalidate: 300 } });
    if (!res.ok) return {};
    return (await res.json()) as AppVersionPayload;
  } catch {
    return {};
  }
}

export default async function ApplicationsPage() {
  const versionInfo = await getAppVersionInfo();
  const latestVersion = versionInfo.latestVersion || "1.0.0";
  const downloadUrl = versionInfo.downloadUrl || APK_URL;
  const releaseNotes =
    versionInfo.releaseNotes ||
    "Solar Street Management field app with Survey, 50s Driver tracking, and Offline Installer evidence.";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Portal Login
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 border border-emerald-200">
            <Sparkles className="h-3.5 w-3.5" />
            Official SuryaNexa Field Distribution
          </span>
        </div>

        {/* Hero */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            SuryaNexa Mobile Applications
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-900">
            Download Field &amp; Operations Apps
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Our mobile applications are distributed directly for authorized field teams (Agents, Drivers, and Installers) rather than via public app stores. Follow the platform instructions below to install safely.
          </p>
        </section>

        {/* Platform Cards */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Android Card */}
          <section className="flex flex-col justify-between rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm space-y-6">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
                    <Smartphone className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900">
                      Android Field App
                    </h2>
                    <p className="text-xs font-medium text-slate-500">
                      Version {latestVersion} · Direct APK (~57 MB)
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold uppercase text-emerald-800">
                  Available
                </span>
              </div>

              <p className="text-sm text-slate-600">{releaseNotes}</p>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs text-slate-700">
                <p className="font-bold text-slate-900 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Included Role Workflows
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    <strong>Field Agent:</strong> Geotagged site surveys, offline queue &amp; shifting resubmission.
                  </li>
                  <li>
                    <strong>Driver:</strong> Assigned multi-vehicle trips, 50s background GPS &amp; checkpoints.
                  </li>
                  <li>
                    <strong>Installer:</strong> Cluster material arrival confirmation &amp; dynamic stage tasks.
                  </li>
                </ul>
              </div>

              {/* Installation Instructions */}
              <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-2.5 text-xs text-slate-800">
                <p className="font-bold text-amber-900 flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-amber-600" />
                  How to Install on Android (Not on Play Store)
                </p>
                <ol className="list-decimal pl-5 space-y-1.5">
                  <li>
                    Tap <strong>Download Android APK</strong> below to download{" "}
                    <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">
                      solar-field-survey.apk
                    </code>
                    .
                  </li>
                  <li>
                    Open the downloaded file from your browser notifications or{" "}
                    <strong>Files / Downloads</strong> app.
                  </li>
                  <li>
                    If Android prompts <em>&ldquo;For your security, your phone is not allowed to install unknown apps&rdquo;</em>, tap <strong>Settings</strong> and toggle <strong>Allow from this source</strong>.
                  </li>
                  <li>
                    Tap <strong>Install</strong>, then open <strong>Solar Field Survey</strong> and sign in with your provisioned credentials.
                  </li>
                </ol>
              </div>
            </div>

            <a
              href={downloadUrl}
              download="solar-field-survey.apk"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <Download className="h-4 w-4" />
              Download Android APK (v{latestVersion})
            </a>
          </section>

          {/* iOS Card (Coming Soon) */}
          <section className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm">
                    <Apple className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900">
                      iOS Field App
                    </h2>
                    <p className="text-xs font-medium text-slate-500">
                      iPhone &amp; iPad · Private Distribution
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold uppercase text-slate-700">
                  Coming Soon
                </span>
              </div>

              <p className="text-sm text-slate-600">
                The iOS build will be distributed privately via Apple TestFlight / Enterprise IPA without requiring public App Store listing.
              </p>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs text-slate-700">
                <p className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Info className="h-4 w-4 text-sky-600" />
                  Planned iOS Installation Flow
                </p>
                <ol className="list-decimal pl-5 space-y-1.5">
                  <li>Install Apple <strong>TestFlight</strong> or open the signed Enterprise profile link.</li>
                  <li>Trust the Surya Sangam enterprise developer certificate in <strong>Settings → General → VPN &amp; Device Management</strong>.</li>
                  <li>Sign in with your existing Supabase Field / Driver / Installer account.</li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              disabled
              className="inline-flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-100 px-5 py-3.5 text-sm font-bold text-slate-400"
            >
              iOS Build Coming Soon
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
