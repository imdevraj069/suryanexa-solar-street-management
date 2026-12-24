import type { Metadata, Viewport } from "next";
import { Onest, Poppins } from "next/font/google";
import { Toaster } from "@/components/ui/Toaster";
import { MotionProvider } from "@/components/ui/MotionProvider";
import { NavigationProgressBar } from "@/components/ui/NavigationProgressBar";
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
  title: "SuryaNEXA Trader Portal — Solar Street-Light Dispatch & Proof",
  description:
    "Trader portal for Surya NEXA solar street-light consignments: catalogue management, e-way bill verification, driver & vehicle check-in, and 180s loading proof.",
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
        <NavigationProgressBar />
        <MotionProvider>{children}</MotionProvider>
        <Toaster />
        <div className="noise-overlay" aria-hidden="true" />
      </body>
    </html>
  );
}
