import type { Metadata, Viewport } from "next";
import { Onest, Poppins } from "next/font/google";
import { Toaster } from "@/components/ui/Toaster";
import { MotionProvider } from "@/components/ui/MotionProvider";
import { OfflineBanner } from "@/components/ui/OfflineBanner";
import "./globals.css";

const onest = Onest({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-onest",
  display: "swap",
});

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SuryaNEXA — Solar Street-Light Operations Portal",
  description:
    "Operations portal for Surya NEXA solar street-light consignments: catalogue management, e-way bill verification, driver & vehicle tracking, and field proof.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ECEFF0",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${onest.variable} ${poppins.variable}`}>
      <body className="min-h-screen bg-[#ECEFF0] font-sans text-zinc-900 antialiased">
        <OfflineBanner />
        <MotionProvider>{children}</MotionProvider>
        <Toaster />
        <div className="noise-overlay" aria-hidden="true" />
      </body>
    </html>
  );
}
