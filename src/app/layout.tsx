import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/toaster";
import { GreenhouseBackgroundCanvas } from "@/components/ui/greenhouse-background";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "HarvestAIQ — Smart Greenhouse & Agricultural Intelligence",
  description:
    "Precision greenhouse operations, agronomy intelligence, and direct buyer procurement for HarvestAIQ.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col overflow-x-hidden bg-[#F3F6F4] text-slate-900 dark:bg-slate-950 dark:text-slate-100 font-sans">
        <ThemeProvider>
          <GreenhouseBackgroundCanvas />
          <div className="relative z-10 flex min-h-full flex-1 flex-col">
            {children}
          </div>
          <Toaster
            position="top-right"
            richColors
            closeButton
            expand={false}
            duration={4000}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
